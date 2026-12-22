// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import i18n from '@/i18n';
import fr from '@/locales/fr.json';
import { SITE_HEADER_ID } from '@/components/Navbar';
import Contact from './Contact';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const container = document.createElement('div');
document.body.append(container);
let root: ReturnType<typeof createRoot>;

beforeEach(async () => {
  await i18n.changeLanguage('fr');
  // Node's own localStorage shadows happy-dom's: a visitor who never signed in.
  vi.stubGlobal('localStorage', { getItem: () => null, removeItem: () => {} });
  root = createRoot(container);
  act(() => {
    root.render(<Contact />);
  });
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// React tracks the value it set: go through the native setter so onChange sees the new text.
function type(selector: string, value: string) {
  const el = container.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
  if (!el) throw new Error(selector);
  const proto = Object.getPrototypeOf(el) as object;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Sends `text`, which the server answers with `status`. */
async function send(text: string, status = 500) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(null, { status }))),
  );
  vi.spyOn(console, 'error').mockImplementation(() => {});
  act(() => {
    type('#contact-name', 'Ada');
    type('#contact-email', 'ada@example.com');
    type('#contact-message', text);
  });
  await act(async () => {
    container.querySelector('form')?.requestSubmit();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function click(button: Element | undefined) {
  if (!(button instanceof HTMLElement)) throw new Error('no button');
  await act(async () => {
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** The error box: there is at most one. */
function errorBox() {
  const boxes = container.querySelectorAll('#contact-error-box');
  expect(boxes.length).toBeLessThanOrEqual(1);
  return boxes.length ? boxes[0] : null;
}

async function failSend() {
  await send('Bonjour');
  const box = errorBox();
  if (!box) throw new Error('no error box');
  return box;
}

const button = (scope: Element, label: string) =>
  [...scope.querySelectorAll('button')].find((b) => b.textContent === label);
const bubbles = () => [...container.querySelectorAll('[id^="contact-sent-"]')];
/** The bubble's list item, which holds its short status line. */
const item = (bubble: Element) => bubble.closest('li') ?? bubble;
const copyRegion = () => container.querySelector('#contact-copy-status');

const live = '[aria-live], [role="log"], [role="status"], [role="alert"]';

describe('Contact error box', () => {
  it('is no alert and stays out of every live region: focus announces it, named by its title', async () => {
    const box = await failSend();
    expect(box.textContent).toContain(fr.contact.fallback.title);
    const buttons = box.querySelectorAll('a, button');
    expect(buttons.length).toBe(3);
    expect(box.closest(live)).toBeNull();
    expect(box.querySelector(live)).toBeNull();
    expect(container.querySelector('[role="alert"]')).toBeNull();
    const ref = (attr: string) =>
      document.getElementById(box.getAttribute(attr) ?? '')?.textContent;
    expect(ref('aria-labelledby')).toBe(fr.contact.fallback.title);
    expect(ref('aria-describedby')).toContain(fr.contact.fallback.text);
  });

  it('takes focus after a failed send from the composer; Shift+Tab goes back to the kept text', async () => {
    const box = await failSend();
    expect(document.activeElement).toBe(box);
    expect(box.getAttribute('tabindex')).toBe('-1');
    const back = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true });
    act(() => {
      box.dispatchEvent(back);
    });
    expect(back.defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('contact-message');
    expect(container.querySelector<HTMLTextAreaElement>('#contact-message')?.value).toBe('Bonjour');
  });

  it('leaves Shift+Tab alone on the box buttons', async () => {
    const box = await failSend();
    const first = box.querySelector('a');
    if (!first) throw new Error('no link');
    first.focus();
    const back = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    first.dispatchEvent(back);
    expect(back.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(first);
  });

  it('announces "Message copié" once, in a single polite region', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    const box = await failSend();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await click(button(box, fr.contact.fallback.copy));
    expect(writeText).toHaveBeenCalledWith('Bonjour');
    // Said by one live region only: the button label and the visible note are not live.
    const saying = [...container.querySelectorAll(live)].filter((r) =>
      r.textContent?.includes(fr.contact.fallback.copied),
    );
    expect(saying).toEqual([copyRegion()]);
    expect(copyRegion()?.getAttribute('aria-live')).toBe('polite');
    expect(copyRegion()?.textContent).toBe(fr.contact.fallback.copied);
  });

  it('announces the manual-copy hint once when copying fails', async () => {
    const box = await failSend();
    vi.stubGlobal('navigator', {});
    await click(button(box, fr.contact.fallback.copy));
    expect(copyRegion()?.textContent).toBe(fr.contact.fallback.copyFailed);
  });
});

describe('Contact short line', () => {
  it('offers Retry and Copy on a refused message (400), outside its status', async () => {
    await send('Bonjour', 400);
    expect(errorBox()).toBeNull();
    const line = item(bubbles()[0]);
    expect(line.textContent).toContain(fr.contact.delivery.failed);
    const copy = button(line, fr.contact.delivery.copy);
    expect(button(line, fr.contact.delivery.retry)).toBeDefined();
    for (const b of line.querySelectorAll('button')) {
      expect(b.closest('[role="status"]')).toBeNull();
      expect(b.className).toContain('min-h-11');
    }

    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await click(copy);
    expect(writeText).toHaveBeenCalledWith('Bonjour');
    expect(copy?.textContent).toBe(fr.contact.fallback.copied);
    expect(copyRegion()?.textContent).toBe(fr.contact.fallback.copied);
  });

  it('selects the bubble and announces the hint when Copy fails', async () => {
    await send('Bonjour', 400);
    vi.stubGlobal('navigator', {});
    await click(button(item(bubbles()[0]), fr.contact.delivery.copy));
    expect(getSelection()?.toString()).toBe('Bonjour');
    expect(copyRegion()?.textContent).toBe(fr.contact.fallback.copyFailed);
  });

  it('shows the manual-copy hint under the line, unannounced, until the next action', async () => {
    await send('Bonjour', 400);
    vi.stubGlobal('navigator', {});
    await click(button(item(bubbles()[0]), fr.contact.delivery.copy));
    const hint = [...item(bubbles()[0]).querySelectorAll('p')].find(
      (p) => p.textContent === fr.contact.fallback.copyFailed,
    );
    expect(hint?.getAttribute('aria-hidden')).toBe('true');
    expect(hint?.className).toContain('text-destructive-text');

    // Retrying is the next action on this message: the hint goes.
    await click(button(item(bubbles()[0]), fr.contact.delivery.retry));
    expect(item(bubbles()[0]).textContent).not.toContain(fr.contact.fallback.copyFailed);
  });

  it('moves focus to the retried bubble, or to its box when one opens', async () => {
    await send('Bonjour', 400);
    await click(button(item(bubbles()[0]), fr.contact.delivery.retry));
    // Refused again (400): no box, focus on the bubble itself.
    expect(document.activeElement).toBe(bubbles()[0]);

    await send('Second');
    // From the composer too, the box that opens takes focus.
    expect(document.activeElement?.id).toBe('contact-error-box');
    const [first] = bubbles();
    expect(first.textContent).toBe('Bonjour');
    await click(button(item(first), fr.contact.delivery.retry));
    // Failed again on the server side: it is the last message, and its box takes focus.
    expect(document.activeElement?.id).toBe('contact-error-box');
  });

  it('keeps focus in the field when the same text is sent again from it', async () => {
    await send('Bonjour', 400);
    await send('Bonjour', 400);
    expect(bubbles()).toHaveLength(1);
    expect(document.activeElement?.id).toBe('contact-message');
  });

  it('gives the box back to an older message retried and failed again, still one box', async () => {
    await send('Premier');
    await send('Second');
    // The newer failure has the box; the older one keeps the short line.
    expect(errorBox()).not.toBeNull();
    const [first] = bubbles();
    expect(first.textContent).toBe('Premier');
    await click(button(item(first), fr.contact.delivery.retry));

    // Sent again, it moved to the end: the last bubble, and the only box is under it.
    expect(bubbles().map((b) => b.textContent)).toEqual(['Second', 'Premier']);
    const box = errorBox();
    expect(box).not.toBeNull();
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await click(box ? button(box, fr.contact.fallback.copy) : undefined);
    expect(writeText).toHaveBeenCalledWith('Premier');
    // "Second" is now an older failure, with the short line.
    expect(button(item(bubbles()[0]), fr.contact.delivery.retry)).toBeDefined();
  });

  // happy-dom has no layout, so the rects are set by hand; the navbar ends at 101 px and the
  // composer is 329 px tall. A 390x844 phone has it sticky from 311 px: 194 px of space once the
  // 8 px gaps are off, so a box under the composer lands with its bottom 8 px above it, and a box
  // under the navbar with its top 8 px below it. A 360x640 phone keeps the composer in the flow,
  // after the thread: the box only has to clear the window bottom (640 - 8), and the page goes
  // on toward the whole composer only as long as the box stays whole (its top at 109 px).
  it.each([
    ['390x844, retried, under the composer', true, 844, true, 311, 420, 600, 600 - 303],
    ['390x844, retried, under the navbar', true, 844, true, 311, 50, 150, 50 - 109],
    ['390x844, from the composer', false, 844, true, 311, 420, 600, 600 - 303],
    ['360x640, retried, below the window', true, 640, false, 720, 500, 700, 500 - 109],
    ['360x640, retried, under the navbar', true, 640, false, 720, 50, 150, 50 - 109],
    ['360x640, from the composer', false, 640, false, 720, 500, 700, 500 - 109],
    // 1440x900: the box is short and the composer comes whole on screen, 84 px down.
    ['1440x900, from the composer', false, 900, false, 655, 377, 551, 655 + 329 - 900],
    // Only the computed position counts: a composer in the flow covers nothing, wherever it is.
    ['360x640, composer in the flow on screen', true, 640, false, 311, 500, 700, 700 - 632],
  ])(
    'scrolls the error box clear of the navbar and of a sticky composer (%s)',
    async (_case, retried, height, sticky, formTop, boxTop, boxBottom, expected) => {
      const navbar = document.createElement('header');
      navbar.id = SITE_HEADER_ID;
      document.body.prepend(navbar);
      onTestFinished(() => {
        navbar.remove();
      });
      vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(height);
      const rect = (top: number, bottom: number) => ({ top, bottom }) as DOMRect;
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
      ) {
        if (this === navbar) return rect(0, 101);
        if (this.tagName === 'FORM') return rect(formTop, formTop + 329);
        if (this.id === 'contact-error-box') return rect(boxTop, boxBottom);
        return rect(0, 0);
      });
      // No stylesheet either: the media query's answer is the form's computed position.
      const realStyle = window.getComputedStyle.bind(window);
      vi.stubGlobal('getComputedStyle', (el: Element) =>
        el.tagName === 'FORM'
          ? ({ position: sticky ? 'sticky' : 'static' } as CSSStyleDeclaration)
          : realStyle(el),
      );
      const scrollBy = vi.fn();
      vi.stubGlobal('scrollBy', scrollBy);

      if (retried) {
        await send('Premier');
        await send('Second');
        scrollBy.mockClear();
        await click(button(item(bubbles()[0]), fr.contact.delivery.retry));
      } else {
        await send('Premier');
      }
      // Wherever the send came from, the box that opened holds the focus.
      expect(document.activeElement?.id).toBe('contact-error-box');
      expect(scrollBy).toHaveBeenLastCalledWith({ top: expected, behavior: 'smooth' });
    },
  );
});
