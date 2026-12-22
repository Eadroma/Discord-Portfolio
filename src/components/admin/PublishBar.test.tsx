// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import fr from '@/locales/fr.json';
import PublishBar, { type PublishState } from './PublishBar';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const container = document.createElement('div');
document.body.append(container);
let root: ReturnType<typeof createRoot> | null = null;

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'fr', resources: { fr: { translation: fr } } });
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  root = null;
});

function render(state: PublishState, blocked: boolean, onPublish = vi.fn()) {
  root = createRoot(container);
  act(() => {
    root?.render(
      <PublishBar
        state={state}
        dirty
        message=""
        onMessage={() => undefined}
        publishing={false}
        blocked={blocked}
        onPublish={onPublish}
      />,
    );
  });
  const button = container.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (!button) throw new Error('no Publier button');
  return { button, onPublish, title: container.querySelector('p')?.textContent };
}

describe('PublishBar', () => {
  it('publishes unpublished changes', () => {
    const { button, onPublish, title } = render('dirty', false);
    expect(title).toBe('Modifications non publiées');
    expect(button.getAttribute('aria-disabled')).toBeNull();
    act(() => {
      button.click();
    });
    expect(onPublish).toHaveBeenCalledOnce();
  });

  it.each([
    ['errors', 'Certains champs sont à corriger avant de publier.'],
    ['conflict', 'Publication bloquée'],
  ] as const)('disables Publier in the %s state', (state, expected) => {
    const { button, onPublish, title } = render(state, true);
    expect(title).toBe(expected);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    act(() => {
      button.click();
      container.querySelector('form')?.requestSubmit();
    });
    expect(onPublish).not.toHaveBeenCalled();
  });

  it('labels the commit message field and keeps Publier 44 px high', () => {
    render('dirty', false);
    const input = container.querySelector('#commit-message');
    expect(container.querySelector('label[for="commit-message"]')?.textContent).toBe(
      'Résumé du changement (message du commit)',
    );
    expect(input).not.toBeNull();
    expect(container.querySelector('button[type="submit"]')?.className).toContain('h-11');
  });
});
