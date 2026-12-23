// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import i18n from '@/i18n';
import fr from '@/locales/fr.json';
import { SITE_HEADER_ID } from '@/components/Navbar';
import { profile } from '@/content/profile';
import { CONTACT_LIMITS } from '@/lib/contact';
import { discordSignIn } from '@/lib/discord';
import Contact from './Contact';
import { AUTO_REPLY_DELAY, CONTACT_DRAFT_KEY, TYPING_DELAY } from './contactForm';

// Signing in leaves the page: the test only checks where it asks to come back.
vi.mock('@/lib/discord', async (original) => ({
  ...(await original<typeof import('@/lib/discord')>()),
  discordSignIn: vi.fn(),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const container = document.createElement('div');
document.body.append(container);
let root: ReturnType<typeof createRoot>;

beforeEach(async () => {
  await i18n.changeLanguage('fr');
  // Node's own localStorage shadows happy-dom's: a visitor who never signed in.
  vi.stubGlobal('localStorage', { getItem: () => null, removeItem: () => {} });
  root = createRoot(container);
  render();
});

function render() {
  act(() => {
    root.render(
      <MemoryRouter>
        <Contact />
      </MemoryRouter>,
    );
  });
}

afterEach(() => {
  act(() => {
    root.unmount();
  });
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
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

  it('takes focus after a failed send from the composer, with the typed text kept', async () => {
    const box = await failSend();
    expect(document.activeElement).toBe(box);
    expect(box.getAttribute('tabindex')).toBe('-1');
    expect(container.querySelector<HTMLTextAreaElement>('#contact-message')?.value).toBe('Bonjour');
  });

  // happy-dom does not move focus on Tab: the order is the DOM order of what Tab can reach.
  it('leads Tab from the box through its buttons, then down the form to the message field', async () => {
    const box = await failSend();
    const tabbable = [
      ...container.querySelectorAll<HTMLElement>('a[href], button, input, textarea, [tabindex]'),
    ].filter((el) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled);
    const after = tabbable.filter(
      (el) => box.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
    const buttons = [...box.querySelectorAll('a, button')];
    expect(after.slice(0, 3)).toEqual(buttons);
    expect(buttons.map((b) => b.textContent)).toEqual([
      fr.contact.fallback.button,
      fr.contact.fallback.copy,
      fr.contact.delivery.retry,
    ]);
    // Then the form, in order, with nothing outside it in between: name, email, phone, message.
    const message = after.findIndex((el) => el.id === 'contact-message');
    expect(message).toBeGreaterThan(2);
    const between = after.slice(3, message + 1);
    for (const el of between) expect(el.closest('form')).not.toBeNull();
    expect(between.map((el) => el.id)).toEqual([
      'contact-name',
      'contact-email',
      'contact-phone',
      'contact-message',
    ]);
  });
});

describe('Contact error box and the auto reply', () => {
  // The auto reply comes AUTO_REPLY_DELAY after a sent message: a second message that fails
  // before then must keep its box, and the focus, once the reply lands.
  it('keeps the box and its focus when an earlier auto reply lands', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    await send('Premier', 200);
    await send('Second');
    const box = errorBox();
    expect(document.activeElement).toBe(box);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTO_REPLY_DELAY + 100);
    });
    // The reply to "Premier" is in, before "Second": the failed message stays the last one.
    const items = [...container.querySelectorAll('ol > li')];
    // The greeting, "Premier", its reply, then "Second".
    expect(items).toHaveLength(4);
    expect(items[1].textContent).toContain('Premier');
    expect(items[2].textContent).toContain(fr.contact.conversation.auto);
    expect(items[3].textContent).toContain('Second');
    expect(errorBox()).toBe(box);
    expect(document.activeElement).toBe(box);
  });

  it('shows no typing dots under the box while an earlier reply is on its way', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const typing = () => container.textContent?.includes(fr.contact.delivery.typing);
    await send('Premier', 200);
    await send('Second');
    expect(errorBox()).not.toBeNull();
    // Past TYPING_DELAY, before AUTO_REPLY_DELAY: the dots would be on.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(TYPING_DELAY + 100);
    });
    expect(typing()).toBe(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTO_REPLY_DELAY);
    });
    expect(typing()).toBe(false);
    expect(errorBox()).not.toBeNull();
  });

  it('still shows the typing dots after a sent message', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    await send('Premier', 200);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(TYPING_DELAY + 100);
    });
    expect(container.textContent).toContain(fr.contact.delivery.typing);
  });

  it('never drops focus to <body> when the box goes while focused', async () => {
    const box = await failSend();
    const [failed] = bubbles();
    expect(document.activeElement).toBe(box);
    // A new message from the composer (submitted from elsewhere) takes the last place: the box
    // goes with focus inside. The send stays pending, so nothing else moves focus yet.
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );
    act(() => {
      type('#contact-message', 'Autre chose');
    });
    await act(async () => {
      container.querySelector('form')?.requestSubmit();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(errorBox()).toBeNull();
    expect(document.activeElement).toBe(failed);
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

describe('Contact visitor panel', () => {
  const panel = () => container.querySelector(`aside[aria-label="${fr.contact.visitor.label}"]`);
  const owner = profile.name.split(' ')[0];

  it('shows a visitor, with a quiet sign-in, and the form asks for a name', () => {
    vi.stubEnv('VITE_DISCORD_CLIENT_ID', 'client');
    render();
    const aside = panel();
    expect(aside?.querySelector('h2')?.textContent).toBe(fr.contact.visitor.guest);
    expect(aside?.textContent).toContain(fr.contact.visitor.signIn.replace('{{name}}', owner));
    const signIn = aside && button(aside, fr.header.CTA.login);
    expect(signIn).toBeDefined();
    expect(signIn?.className).not.toContain('bg-primary');
    expect(container.querySelector('#contact-name')).not.toBeNull();
    // The send button is the only primary one.
    expect(container.querySelectorAll('button.bg-primary')).toHaveLength(1);
  });

  it('shows the signed-in account, verified by the server, and signs out on the spot', async () => {
    const user = { id: '1', username: 'ada_l', globalName: 'Ada', avatar: null, badge: null };
    const removed: string[] = [];
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => (key === 'discordUser' ? JSON.stringify(user) : null),
      removeItem: (key: string) => removed.push(key),
    });
    act(() => {
      root.unmount();
    });
    root = createRoot(container);
    render();
    const aside = panel();
    expect(aside?.querySelector('h2')?.textContent).toBe('Ada');
    expect(aside?.textContent).toContain('@ada_l');
    expect(aside?.textContent).toContain(fr.contact.visitor.verified.replace('{{name}}', owner));
    // The name is the account's: no field for it.
    expect(container.querySelector('#contact-name')).toBeNull();

    const changed = vi.fn();
    window.addEventListener('discord-auth-change', changed);
    onTestFinished(() => {
      window.removeEventListener('discord-auth-change', changed);
    });
    await click(aside ? button(aside, fr.header.CTA.logout) : undefined);
    expect(removed).toContain('discordUser');
    expect(changed).toHaveBeenCalled();
    expect(panel()?.querySelector('h2')?.textContent).toBe(fr.contact.visitor.guest);
    expect(document.activeElement).toBe(panel()?.querySelector('h2'));
    expect(container.querySelector('#contact-name')).not.toBeNull();
  });
});

describe('Contact phone', () => {
  it('sends with a phone and no email, and the auto reply names the phone', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const fetch = vi.fn(() => Promise.resolve(new Response(null, { status: 200 })));
    vi.stubGlobal('fetch', fetch);
    act(() => {
      type('#contact-name', 'Ada');
      type('#contact-phone', '06 12 34 56 78');
      type('#contact-message', 'Bonjour');
    });
    await act(async () => {
      container.querySelector('form')?.requestSubmit();
      await vi.advanceTimersByTimeAsync(AUTO_REPLY_DELAY + 100);
    });
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({ email: '', phone: '06 12 34 56 78' });
    expect(container.textContent).toContain(
      fr.contact.delivery.autoReplyPhone
        .replace('{{name}}', 'Ada')
        .replace('{{phone}}', '06 12 34 56 78'),
    );
  });

  it('asks for an email or a phone when both are empty', async () => {
    act(() => {
      type('#contact-name', 'Ada');
      type('#contact-message', 'Bonjour');
    });
    await act(async () => {
      container.querySelector('form')?.requestSubmit();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(container.querySelector('#contact-email-error')?.textContent).toBe(
      fr.contact.conversation.errors.missingContact,
    );
    act(() => {
      type('#contact-phone', '0612345678');
    });
    expect(container.querySelector('#contact-email-error')).toBeNull();
  });

  it('marks an invalid phone, focuses it, and clears the error as the visitor types', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    act(() => {
      type('#contact-name', 'Ada');
      type('#contact-phone', 'abc');
      type('#contact-message', 'Bonjour');
    });
    await act(async () => {
      container.querySelector('form')?.requestSubmit();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const phone = container.querySelector('#contact-phone');
    expect(phone?.getAttribute('aria-invalid')).toBe('true');
    expect(phone?.getAttribute('aria-describedby')).toBe('contact-phone-error');
    expect(document.activeElement).toBe(phone);
    expect(container.querySelector('#contact-phone-error')?.textContent).toBe(
      fr.contact.conversation.errors.invalidPhone,
    );
    expect(fetchMock).not.toHaveBeenCalled();
    act(() => {
      type('#contact-phone', '06 12 34 56 78');
    });
    expect(container.querySelector('#contact-phone-error')).toBeNull();
    expect(phone?.hasAttribute('aria-invalid')).toBe(false);
    expect(phone?.hasAttribute('aria-describedby')).toBe(false);
  });
});

describe('Contact while sending', () => {
  const field = () => container.querySelector<HTMLTextAreaElement>('#contact-message');
  const submit = () => container.querySelector<HTMLButtonElement>('button[type="submit"]');
  const form = () => container.querySelector('form');

  async function enter() {
    await act(async () => {
      field()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }

  /** Starts a send that stays pending until `answer(status)`. */
  async function pendingSend(text: string) {
    let answer: (status: number) => void = () => {};
    const fetch = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          answer = (status) => {
            resolve(new Response(null, { status }));
          };
        }),
    );
    vi.stubGlobal('fetch', fetch);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    act(() => {
      type('#contact-name', 'Ada');
      type('#contact-email', 'ada@example.com');
      type('#contact-message', text);
    });
    field()?.focus();
    await enter();
    return {
      fetch,
      answer: async (status: number) => {
        await act(async () => {
          answer(status);
          await new Promise((resolve) => setTimeout(resolve, 0));
        });
      },
    };
  }

  function expectIdle() {
    expect(submit()?.getAttribute('aria-label')).toBe(fr.contact.form.submit);
    expect(submit()?.hasAttribute('aria-disabled')).toBe(false);
    expect(form()?.hasAttribute('aria-busy')).toBe(false);
  }

  it('says "Envoi…" on an aria-disabled button, still focusable, and marks the form busy', async () => {
    expectIdle();
    await pendingSend('Bonjour');
    const b = submit();
    expect(b?.getAttribute('aria-label')).toBe(fr.contact.delivery.sending);
    expect(b?.getAttribute('aria-disabled')).toBe('true');
    expect(b?.disabled).toBe(false);
    // No hover or press feedback while sending, but no pointer-events-none: a click still focuses it.
    expect(b?.className).toContain('aria-disabled:hover:bg-primary');
    expect(b?.className).toContain('aria-disabled:active:scale-100');
    expect(b?.className).not.toContain('pointer-events-none');
    expect(form()?.getAttribute('aria-busy')).toBe('true');
    b?.focus();
    expect(document.activeElement).toBe(b);
  });

  it('keeps the field focused and editable, and a second Enter or click sends nothing', async () => {
    const { fetch } = await pendingSend('Bonjour');
    expect(document.activeElement).toBe(field());
    expect(field()?.disabled).toBe(false);
    expect(field()?.readOnly).toBe(false);
    act(() => {
      type('#contact-message', 'Suite du message');
    });
    await enter();
    await click(submit() ?? undefined);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(field()?.value).toBe('Suite du message');
    expect(bubbles()).toHaveLength(1);
  });

  it('is back to normal after a success, and Enter then sends the field', async () => {
    const { fetch, answer } = await pendingSend('Bonjour');
    await answer(200);
    expectIdle();
    expect(document.activeElement).toBe(field());
    act(() => {
      type('#contact-message', 'Autre chose');
    });
    await enter();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(bubbles().map((b) => b.textContent)).toEqual(['Bonjour', 'Autre chose']);
  });

  it('is back to normal after a failure, and Enter then sends the field', async () => {
    const { fetch, answer } = await pendingSend('Bonjour');
    await answer(500);
    expectIdle();
    expect(errorBox()).not.toBeNull();
    act(() => {
      type('#contact-message', 'Autre chose');
    });
    field()?.focus();
    await enter();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(bubbles().map((b) => b.textContent)).toEqual(['Bonjour', 'Autre chose']);
  });
});

describe('Contact typing dots', () => {
  const typing = () => container.textContent?.includes(fr.contact.delivery.typing);

  it('show under no refused message (400) while an earlier reply is on its way', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    await send('Premier', 200);
    await send('Second', 400);
    expect(errorBox()).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(TYPING_DELAY + 100);
    });
    expect(typing()).toBe(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTO_REPLY_DELAY);
    });
    // The reply landed after "Premier", above the refused message.
    const items = [...container.querySelectorAll('ol > li')];
    expect(items[2].textContent).toContain(fr.contact.conversation.auto);
    expect(items[3].textContent).toContain('Second');
  });

  it('show under no message being sent', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    await send('Premier', 200);
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );
    act(() => {
      type('#contact-message', 'Second');
    });
    await act(async () => {
      container.querySelector('form')?.requestSubmit();
      await vi.advanceTimersByTimeAsync(TYPING_DELAY + 100);
    });
    expect(typing()).toBe(false);
  });
});

describe('Contact limits', () => {
  it('caps the name and the email at the server limits, like the phone', () => {
    const max = (id: string) => container.querySelector<HTMLInputElement>(id)?.maxLength;
    expect(max('#contact-name')).toBe(CONTACT_LIMITS.name);
    expect(max('#contact-email')).toBe(CONTACT_LIMITS.email);
    expect(max('#contact-phone')).toBe(CONTACT_LIMITS.phone);
  });
});

describe('Contact draft across a Discord sign-in', () => {
  const draft = {
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    phone: '+33 6 12 34 56 78',
    message: 'Bonjour',
    subject: 'mission',
  };
  const user = { id: '1', username: 'ada_l', globalName: 'Ada', avatar: null, badge: null };

  /** A sessionStorage holding `saved` as the draft, then mounts the page again. */
  function remount(saved?: string, signedIn = false) {
    const stored = new Map<string, string>();
    if (saved !== undefined) stored.set(CONTACT_DRAFT_KEY, saved);
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => stored.get(k) ?? null,
      setItem: (k: string, v: string) => stored.set(k, v),
      removeItem: (k: string) => stored.delete(k),
    });
    if (signedIn) {
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => (key === 'discordUser' ? JSON.stringify(user) : null),
        removeItem: () => {},
      });
    }
    act(() => {
      root.unmount();
    });
    root = createRoot(container);
    render();
    return stored;
  }
  const value = (selector: string) =>
    container.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)?.value;
  const pressed = () =>
    [...container.querySelectorAll('button[aria-pressed="true"]')].map((b) => b.textContent);

  it('saves the five fields and asks to come back to /contact', async () => {
    vi.stubEnv('VITE_DISCORD_CLIENT_ID', 'client');
    const stored = remount();
    act(() => {
      type('#contact-name', draft.name);
      type('#contact-email', draft.email);
      type('#contact-phone', draft.phone);
      type('#contact-message', draft.message);
    });
    await click(button(container, fr.contact.conversation.subject.mission.label));
    await click(button(container, fr.header.CTA.login));
    expect(JSON.parse(stored.get(CONTACT_DRAFT_KEY) ?? 'null')).toEqual(draft);
    expect(vi.mocked(discordSignIn)).toHaveBeenCalledWith('client', undefined, '/contact');
  });

  it('restores the five fields once, as a visitor (failed or refused login)', () => {
    const stored = remount(JSON.stringify(draft));
    expect(value('#contact-name')).toBe(draft.name);
    expect(value('#contact-email')).toBe(draft.email);
    expect(value('#contact-phone')).toBe(draft.phone);
    expect(value('#contact-message')).toBe(draft.message);
    expect(pressed()).toEqual([fr.contact.conversation.subject.mission.label]);
    expect(stored.has(CONTACT_DRAFT_KEY)).toBe(false);

    // A reload finds nothing more to restore.
    act(() => {
      root.unmount();
    });
    root = createRoot(container);
    render();
    expect(value('#contact-name')).toBe('');
    expect(value('#contact-message')).toBe('');
    expect(pressed()).toEqual([]);
  });

  it('signed in, restores all but the name: the Discord one wins', async () => {
    remount(JSON.stringify(draft), true);
    expect(container.querySelector('#contact-name')).toBeNull();
    expect(container.querySelector('aside h2')?.textContent).toBe('Ada');
    expect(value('#contact-email')).toBe(draft.email);
    expect(value('#contact-phone')).toBe(draft.phone);
    expect(value('#contact-message')).toBe(draft.message);
    const fetch = vi.fn(() => Promise.resolve(new Response(null, { status: 200 })));
    vi.stubGlobal('fetch', fetch);
    await act(async () => {
      container.querySelector('form')?.requestSubmit();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({ name: 'Ada', email: draft.email });
  });

  it('restores a name over its limit whole, and the send refuses it as before the sign-in', async () => {
    const name = 'a'.repeat(120);
    remount(JSON.stringify({ ...draft, name }));
    expect(value('#contact-name')).toBe(name);
    const fetch = vi.fn(() => Promise.resolve(new Response(null, { status: 200 })));
    vi.stubGlobal('fetch', fetch);
    await act(async () => {
      container.querySelector('form')?.requestSubmit();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(fetch).not.toHaveBeenCalled();
    expect(container.querySelector('#contact-name')?.getAttribute('aria-invalid')).toBe('true');
    expect(container.querySelector('#contact-name-error')?.textContent).toBe(
      fr.contact.conversation.errors.tooLong,
    );
  });

  it('focuses the message, caret at the end, when a draft comes back', () => {
    remount(JSON.stringify(draft));
    const message = container.querySelector<HTMLTextAreaElement>('#contact-message');
    expect(document.activeElement).toBe(message);
    expect(message?.selectionStart).toBe(draft.message.length);
    expect(message?.selectionEnd).toBe(draft.message.length);
  });

  it('focuses the empty name first, when a draft comes back without one', () => {
    remount(JSON.stringify({ ...draft, name: '' }));
    expect(document.activeElement).toBe(container.querySelector('#contact-name'));
  });

  it('focuses the email when a draft comes back with neither email nor phone', () => {
    remount(JSON.stringify({ ...draft, email: '', phone: '' }));
    expect(document.activeElement).toBe(container.querySelector('#contact-email'));
  });

  it('focuses the name when the draft name is only spaces', () => {
    remount(JSON.stringify({ ...draft, name: '   ' }));
    expect(document.activeElement).toBe(container.querySelector('#contact-name'));
  });

  it('focuses the message when the draft has a phone and no email', () => {
    remount(JSON.stringify({ ...draft, email: '' }));
    expect(document.activeElement).toBe(container.querySelector('#contact-message'));
  });

  it('signed in, skips the name (Discord gives it) and focuses the message', () => {
    remount(JSON.stringify({ ...draft, name: '' }), true);
    expect(document.activeElement).toBe(container.querySelector('#contact-message'));
  });

  it('takes no focus on a plain visit', () => {
    remount();
    expect(document.activeElement).not.toBe(container.querySelector('#contact-message'));
    expect(document.activeElement).toBe(document.body);
  });

  it('ignores a corrupt draft, and does without storage that throws', () => {
    remount('{oops');
    expect(value('#contact-email')).toBe('');
    vi.stubGlobal('sessionStorage', {
      getItem: () => {
        throw new Error('SecurityError');
      },
    });
    act(() => {
      root.unmount();
    });
    root = createRoot(container);
    expect(() => {
      render();
    }).not.toThrow();
    expect(value('#contact-email')).toBe('');
  });

  it('is cleared after a sent message', async () => {
    const stored = remount();
    stored.set(CONTACT_DRAFT_KEY, JSON.stringify(draft));
    await send('Premier', 200);
    expect(stored.has(CONTACT_DRAFT_KEY)).toBe(false);
  });
});
