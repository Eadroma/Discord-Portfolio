// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import fr from '@/locales/fr.json';
import AdminNav from './AdminNav';

const IDS = [
  'admin-profile',
  'admin-contact',
  'admin-theme',
  'admin-skills',
  'admin-experiences',
  'admin-projects',
];

/** A screen: its height, the headings' scroll-margin, their page positions and the page height. */
interface Layout {
  height: number;
  margin: number;
  tops: number[];
  page: number;
}

// Positions measured on the admin form with the real profile (rounded).
const PHONE: Layout = {
  height: 700,
  margin: 176, // scroll-mt-44
  tops: [300, 1350, 2250, 2600, 3150, 4500],
  page: 5000,
};
const DESKTOP: Layout = {
  height: 900,
  margin: 80, // md:scroll-mt-20
  tops: [170, 900, 1500, 1750, 2150, 3100],
  page: 3500, // Projets cannot reach its scroll-margin: the page ends first.
};

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const container = document.createElement('div');
document.body.append(container);
let root: ReturnType<typeof createRoot> | null = null;
let layout = PHONE;

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'fr', resources: { fr: { translation: fr } } });
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  root = null;
});

const define = (target: object, key: string, value: number) => {
  Object.defineProperty(target, key, { value, configurable: true });
};

function render(l: Layout) {
  layout = l;
  define(window, 'innerHeight', l.height);
  define(window, 'scrollY', 0);
  define(document.documentElement, 'scrollHeight', l.page);
  root = createRoot(container);
  act(() => {
    root?.render(
      <MemoryRouter>
        <AdminNav hasErrorsUnder={() => false} onLogout={() => undefined} />
        {IDS.map((id, i) => (
          <section key={id} aria-labelledby={id}>
            <h2
              id={id}
              style={{ scrollMarginTop: `${String(l.margin)}px` }}
              ref={(h) => {
                if (h)
                  h.getBoundingClientRect = () => new DOMRect(0, l.tops[i] - window.scrollY, 0, 40);
              }}
            >
              {id}
            </h2>
          </section>
        ))}
      </MemoryRouter>,
    );
  });
}

const maxScroll = () => layout.page - layout.height;
const current = () => container.querySelector('a[aria-current]')?.getAttribute('href')?.slice(1);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Scrolls like a smooth scroll does: several scroll events on the way. */
async function scrollTo(y: number) {
  const from = window.scrollY;
  for (let step = 1; step <= 5; step++) {
    await act(async () => {
      define(window, 'scrollY', from + ((y - from) * step) / 5);
      window.dispatchEvent(new Event('scroll'));
      await wait(10);
    });
  }
}

/** Clicks an anchor and plays the scroll the browser would do, then lets it settle. */
async function clickAnchor(id: string) {
  const link = container.querySelector<HTMLAnchorElement>(`a[href="#${id}"]`);
  if (!link) throw new Error(`no link to ${id}`);
  link.addEventListener('click', (e) => e.preventDefault(), { once: true });
  act(() => {
    link.click();
  });
  const top = layout.tops[IDS.indexOf(id)];
  await scrollTo(Math.min(top - layout.margin, maxScroll()));
  await act(() => wait(250));
}

describe.each([
  ['360×700', PHONE],
  // Real phones: the same page, shorter screens.
  ['360×640', { ...PHONE, height: 640 }],
  ['375×667', { ...PHONE, height: 667 }],
  ['1440×900', DESKTOP],
])('AdminNav at %s', (_size, l) => {
  it.each(IDS)('keeps %s current after a click on its anchor, from the top', async (id) => {
    render(l);
    await clickAnchor(id);
    expect(current()).toBe(id);
  });

  it('keeps each clicked anchor current, one after the other', async () => {
    render(l);
    for (const id of [...IDS].reverse()) {
      await clickAnchor(id);
      expect(current()).toBe(id);
    }
  });

  it('follows the page when scrolled by hand, the last section at the bottom', async () => {
    render(l);
    expect(current()).toBe('admin-profile');
    await scrollTo(l.tops[2] - l.margin + 10);
    expect(current()).toBe('admin-theme');
    await scrollTo(maxScroll());
    expect(current()).toBe('admin-projects');
  });

  it('lets a wheel during a click scroll hand back to the page', async () => {
    render(l);
    await clickAnchor('admin-skills');
    window.dispatchEvent(new Event('wheel'));
    await scrollTo(l.tops[1] - l.margin + 10);
    expect(current()).toBe('admin-contact');
  });
});

it('marks Projets after a click on it from the top at 1440×900, though it stops below its margin', async () => {
  render(DESKTOP);
  expect(current()).toBe('admin-profile');
  await clickAnchor('admin-projects');
  // The page ends first: the heading stays below where an anchor would put it.
  expect(DESKTOP.tops[5] - window.scrollY).toBeGreaterThan(DESKTOP.margin);
  expect(current()).toBe('admin-projects');
});
