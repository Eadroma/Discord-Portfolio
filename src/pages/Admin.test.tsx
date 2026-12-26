// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import fr from '@/locales/fr.json';
import { profile } from '@/content/profile';
import Admin from './Admin';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const container = document.createElement('div');
document.body.append(container);
let root: ReturnType<typeof createRoot> | null = null;

/** The answer to the next PUT; `null` for a network failure. */
let put: Response | null = null;

/**
 * One per test, bumped in beforeEach. A test that Vitest abandons at its timeout keeps running,
 * and its next steps would land in the page the following test just rendered. `type()` and
 * `publish()` keep the value they started with and throw once it changed, so the abandoned
 * test stops there instead.
 */
let run = 0;
function stillRunning(mine: number) {
  if (run !== mine) throw new Error('test abandonné');
}

async function mount() {
  vi.stubGlobal(
    'fetch',
    vi.fn((_url: string, init?: RequestInit) => {
      if (init?.method !== 'PUT') {
        return Promise.resolve(Response.json({ profile, sha: 'abc', branch: 'v3' }));
      }
      return put ? Promise.resolve(put) : Promise.reject(new TypeError('offline'));
    }),
  );
  root = createRoot(container);
  await act(async () => {
    root?.render(
      <MemoryRouter initialEntries={['/admin']}>
        <Admin />
      </MemoryRouter>,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function unmount() {
  act(() => {
    root?.unmount();
  });
  root = null;
  vi.unstubAllGlobals();
}

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'fr', resources: { fr: { translation: fr } } });
  // Warm-up: the first render of the page costs 2.5 times the later ones (258 ms CPU against 101,
  // code not yet compiled). Pay it here, not in the first test's beforeEach and reported time.
  await mount();
  unmount();
});

beforeEach(async () => {
  run++;
  await mount();
});

afterEach(unmount);

const publishButton = () => {
  const button = container.querySelector('button[type="submit"]');
  if (!button) throw new Error('no Publier button');
  return button;
};
const blocked = () => publishButton().getAttribute('aria-disabled') === 'true';
const barTitle = () => container.querySelector('form p')?.textContent;

async function type(id: string, value: string) {
  const mine = run;
  const input = container.querySelector<HTMLInputElement>(`#${id}`);
  if (!input) throw new Error(`no #${id}`);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
  });
  stillRunning(mine);
}

async function publish(response: Response | null) {
  const mine = run;
  put = response;
  await act(async () => {
    container.querySelector('form')?.requestSubmit();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  stillRunning(mine);
}

const refused = () =>
  Response.json({ error: 'invalid', issues: [{ path: 'name', code: 'tooLong' }] }, { status: 400 });

describe('Admin publish after a server refusal', () => {
  it('blocks Publier after a 400 that lists fields, until a field is edited', async () => {
    await type('name', 'Saif B.');
    await publish(refused());
    expect(blocked()).toBe(true);
    expect(barTitle()).toBe('Certains champs sont à corriger avant de publier.');
    expect(container.querySelector('#name-error')?.textContent).toBe('Trop long.');

    await type('name', 'Saif');
    expect(blocked()).toBe(false);
  });

  it('keeps Publier blocked when the edited field is invalid locally', async () => {
    await type('name', 'Saif B.');
    await publish(refused());
    await type('name', '');
    expect(blocked()).toBe(true);
  });

  it('goes back to the unpublished title after an edit, server errors kept until the next try', async () => {
    const badged = () =>
      [...container.querySelectorAll('nav a')]
        .filter((a) => a.textContent?.includes('À corriger'))
        .map((a) => a.getAttribute('href'));
    await type('name', 'Saif B.');
    await publish(refused());
    expect(badged()).toEqual(['#admin-profile']);

    await type('phone', '+33 6 00 00 00 00');
    expect(barTitle()).toBe('Modifications non publiées');
    expect(blocked()).toBe(false);
    expect(container.querySelector('#name-error')?.textContent).toBe('Trop long.');
    expect(badged()).toEqual(['#admin-profile']);

    await publish(
      Response.json(
        { error: 'invalid', issues: [{ path: 'phone', code: 'tooLong' }] },
        { status: 400 },
      ),
    );
    expect(container.querySelector('#name-error')).toBeNull();
    expect(container.querySelector('#phone-error')?.textContent).toBe('Trop long.');
    expect(badged()).toEqual(['#admin-contact']);
    expect(barTitle()).toBe('Certains champs sont à corriger avant de publier.');
  });

  it('drops the server errors once the form is back to the saved profile', async () => {
    const badges = () => container.querySelectorAll('nav a span').length;
    await type('name', 'Saif B.');
    await publish(refused());
    expect(badges()).toBe(1);

    await type('name', profile.name);
    expect(barTitle()).toBe('À jour');
    expect(publishButton().hasAttribute('disabled')).toBe(true);
    expect(container.querySelector('#name-error')).toBeNull();
    expect(badges()).toBe(0);

    await type('name', 'Saif B.');
    expect(barTitle()).toBe('Modifications non publiées');
    expect(container.querySelector('#name-error')).toBeNull();
    expect(badges()).toBe(0);
  });

  // A 15 s timeout: 18 full-page renders, 490 ms CPU at rest, twice any other test here. On a
  // loaded machine (one core shared with npm test) wall time reached 11 times the CPU time (7.4 s).
  it('keeps server errors gone after a keyboard return to the saved profile, then a new edit', async () => {
    const badges = () => container.querySelectorAll('nav a span').length;
    const invalid = () => container.querySelectorAll('[aria-invalid="true"]').length;
    await type('name', `${profile.name}!`);
    await publish(refused());
    expect(badges()).toBe(1);
    expect(invalid()).toBe(1);

    // Erase the field, then type the saved name back one key at a time.
    await type('name', '');
    for (let i = 1; i <= profile.name.length; i++) await type('name', profile.name.slice(0, i));
    expect(barTitle()).toBe('À jour');

    await type('name', `${profile.name} B.`);
    expect(barTitle()).toBe('Modifications non publiées');
    expect(badges()).toBe(0);
    expect(invalid()).toBe(0);
  }, 15_000);

  it('is up to date again after adding then removing a skill', async () => {
    const skills = () => container.querySelector('#admin-skills')?.closest('section');
    const click = async (button: Element | null | undefined) => {
      if (!(button instanceof HTMLElement)) throw new Error('no button');
      await act(async () => {
        button.click();
        await Promise.resolve();
      });
    };
    const count = profile.skills.length;
    await click(
      [...(skills()?.querySelectorAll('button') ?? [])].find(
        (b) => b.textContent === 'Ajouter une compétence',
      ),
    );
    expect(skills()?.querySelectorAll('li')).toHaveLength(count + 1);
    expect(barTitle()).toBe('Modifications non publiées');

    const removes = skills()?.querySelectorAll('button[aria-label^="Retirer"]');
    await click(removes?.[removes.length - 1]);
    expect(skills()?.querySelectorAll('li')).toHaveLength(count);
    expect(barTitle()).toBe('À jour');
    expect(publishButton().hasAttribute('disabled')).toBe(true);
  });

  it.each([
    ['a 500', () => Response.json({ error: 'upstream' }, { status: 500 })],
    ['a network failure', () => null],
  ])('leaves Publier active after %s', async (_label, response) => {
    await type('name', 'Saif B.');
    await publish(response());
    expect(blocked()).toBe(false);
    expect(publishButton().hasAttribute('disabled')).toBe(false);
  });
});

describe('Admin test helpers after a timeout', () => {
  it('stop the abandoned test before its next step touches the page', async () => {
    const input = () => container.querySelector<HTMLInputElement>('#name');
    // A test cut off in the middle of type(), then the next test starts.
    const abandoned = (async () => {
      await type('name', 'Saif B.');
      await type('name', 'Saif C.');
    })();
    run++;
    await expect(abandoned).rejects.toThrow('test abandonné');
    expect(input()?.value).toBe('Saif B.');
  });
});

describe('Admin counters past their limit', () => {
  it('blocks Publier as soon as the status passes 120 characters, and lets it go back at 120', async () => {
    await type('status-fr', 'a'.repeat(121));
    expect(blocked()).toBe(true);
    expect(barTitle()).toBe('Certains champs sont à corriger avant de publier.');

    await type('status-fr', 'a'.repeat(120));
    expect(blocked()).toBe(false);
    expect(barTitle()).toBe('Modifications non publiées');
  });

  it('lights the Profil badge in the nav at 121 characters, and turns it off at 120', async () => {
    const badged = () =>
      [...container.querySelectorAll('nav a')]
        .filter((a) => a.textContent?.includes('À corriger'))
        .map((a) => a.getAttribute('href'));
    expect(badged()).toEqual([]);
    await type('status-fr', 'a'.repeat(121));
    expect(badged()).toEqual(['#admin-profile']);
    await type('status-fr', 'a'.repeat(120));
    expect(badged()).toEqual([]);
  });

  it('accepts exactly 120 characters', async () => {
    await type('status-en', 'b'.repeat(120));
    expect(blocked()).toBe(false);
    expect(barTitle()).toBe('Modifications non publiées');
  });

  it('stays blocked while one language is still too long', async () => {
    await type('status-fr', 'a'.repeat(121));
    await type('status-en', 'b'.repeat(121));
    await type('status-fr', 'a');
    expect(blocked()).toBe(true);
    await type('status-en', 'b');
    expect(blocked()).toBe(false);
  });
});

describe('Admin project summary past 140 characters', () => {
  const SUMMARY = 'projects.0-summary';
  const typeSummary = async (lang: 'fr' | 'en', value: string) => {
    const area = container.querySelector<HTMLTextAreaElement>(`[id="${SUMMARY}-${lang}"]`);
    if (!area) throw new Error(`no ${SUMMARY}-${lang}`);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(
        area,
        value,
      );
      area.dispatchEvent(new Event('input', { bubbles: true }));
      await Promise.resolve();
    });
  };
  const badged = () =>
    [...container.querySelectorAll('nav a')]
      .filter((a) => a.textContent?.includes('À corriger'))
      .map((a) => a.getAttribute('href'));

  it('blocks Publier, shows « à corriger » and lights the Projets badge at 141, without a click', async () => {
    await typeSummary('fr', 'a'.repeat(141));
    expect(blocked()).toBe(true);
    expect(barTitle()).toBe('Certains champs sont à corriger avant de publier.');
    expect(badged()).toEqual(['#admin-projects']);

    await typeSummary('fr', 'a'.repeat(140));
    expect(blocked()).toBe(false);
    expect(barTitle()).toBe('Modifications non publiées');
    expect(badged()).toEqual([]);
  });

  it('accepts exactly 140 characters', async () => {
    await typeSummary('en', 'b'.repeat(140));
    expect(blocked()).toBe(false);
    expect(barTitle()).toBe('Modifications non publiées');
    expect(badged()).toEqual([]);
  });

  it('flags the folded project holding the summary that is too long', async () => {
    const row = () => container.querySelector(`[id="${SUMMARY}-fr"]`)?.closest('details');
    expect(row()?.open).toBe(false);
    await typeSummary('fr', 'a'.repeat(141));
    expect(row()?.querySelector('summary')?.textContent).toContain('À corriger');
    expect(row()?.open).toBe(false);
  });
});
