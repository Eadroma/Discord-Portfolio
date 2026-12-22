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

/** Sends a message that the server answers with a 500, and returns the error box. */
async function failSend() {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(null, { status: 500 }))),
  );
  vi.spyOn(console, 'error').mockImplementation(() => {});
  act(() => {
    type('#contact-name', 'Ada');
    type('#contact-email', 'ada@example.com');
    type('#contact-message', 'Bonjour');
  });
  await act(async () => {
    container.querySelector('form')?.requestSubmit();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const box = [...container.querySelectorAll('[role="alert"]')].map((a) => a.parentElement)[0];
  if (!box) throw new Error('no error box');
  return box;
}

const live = '[aria-live], [role="log"], [role="status"], [role="alert"]';

describe('Contact error box', () => {
  it('stays out of every live region, buttons included; only its explanation is the alert', async () => {
    const box = await failSend();
    expect(box.textContent).toContain(fr.contact.fallback.title);
    const buttons = box.querySelectorAll('a, button');
    expect(buttons.length).toBe(3);
    for (const button of buttons) expect(button.closest(live)).toBeNull();
    expect(box.parentElement?.closest(live)).toBeNull();
    expect(box.querySelector('[role="alert"]')?.textContent).toContain(fr.contact.fallback.text);
  });

  it('announces "Message copié" once, in a single polite region', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    const box = await failSend();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const copy = [...box.querySelectorAll('button')].find(
      (b) => b.textContent === fr.contact.fallback.copy,
    );
    await act(async () => {
      copy?.click();
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith('Bonjour');
    const regions = box.querySelectorAll('[aria-live]');
    expect(regions.length).toBe(1);
    expect(regions[0].getAttribute('aria-live')).toBe('polite');
    expect(regions[0].textContent).toBe(fr.contact.fallback.copied);
  });

  it('announces the manual-copy hint once when copying fails', async () => {
    const box = await failSend();
    vi.stubGlobal('navigator', {});
    const copy = [...box.querySelectorAll('button')].find(
      (b) => b.textContent === fr.contact.fallback.copy,
    );
    await act(async () => {
      copy?.click();
      await Promise.resolve();
    });
    const regions = box.querySelectorAll('[aria-live]');
    expect(regions.length).toBe(1);
    expect(regions[0].textContent).toBe(fr.contact.fallback.copyFailed);
  });
});
