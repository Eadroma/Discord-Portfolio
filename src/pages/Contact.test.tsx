// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import fr from '@/locales/fr.json';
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

/** The error box: there is at most one, and its explanation is the only alert. */
function errorBox() {
  const alerts = container.querySelectorAll('[role="alert"]');
  expect(alerts.length).toBeLessThanOrEqual(1);
  return alerts.length ? alerts[0].parentElement : null;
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
  it('stays out of every live region, buttons included; only its explanation is the alert', async () => {
    const box = await failSend();
    expect(box.textContent).toContain(fr.contact.fallback.title);
    const buttons = box.querySelectorAll('a, button');
    expect(buttons.length).toBe(3);
    for (const b of buttons) expect(b.closest(live)).toBeNull();
    expect(box.parentElement?.closest(live)).toBeNull();
    expect(box.querySelector('[role="alert"]')?.textContent).toContain(fr.contact.fallback.text);
    expect(box.querySelector('[aria-live]')).toBeNull();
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

  it('gives the box back to an older message retried and failed again, still one box', async () => {
    await send('Premier');
    await send('Second');
    // The newer failure has the box; the older one keeps the short line.
    expect(errorBox()?.querySelector('[role="alert"]')).not.toBeNull();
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
});
