import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { profile } from '@/content/profile';
import en from '@/locales/en.json';
import fr from '@/locales/fr.json';
import ExperienceCard from './ExperienceCard';

// profile.json has no experience stack yet: these cards show the empty case.
const render = () => renderToStaticMarkup(createElement(ExperienceCard));

describe('ExperienceCard', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('leaves out the empty stack wrapper in production', () => {
    expect(profile.experiences.some((e) => 'stack' in e)).toBe(false);
    vi.stubEnv('DEV', false);
    expect(render()).not.toContain('<div></div>');
  });

  it('keeps the stack hint in development', () => {
    vi.stubEnv('DEV', true);
    expect(render()).toContain('<div><span');
  });
});

describe('ExperienceCard timeline', () => {
  beforeAll(async () => {
    await i18n.use(initReactI18next).init({ lng: 'fr', resources: { fr: { translation: fr } } });
  });

  const items = () =>
    render()
      .split(/<li class="[^"]*grid-cols-\[1rem/)
      .slice(1);

  it('marks the current job with the online dot and says "aujourd’hui"', () => {
    const current = profile.experiences.find((e) => e.endDate === null);
    expect(current).toBeDefined();
    const item = items().find((li) => li.includes(`>${current?.company ?? ''}</h3>`));
    expect(item).toContain('bg-online');
    expect(item).not.toContain('bg-primary');
    expect(item).toContain(
      `<time dateTime="${current?.startDate ?? ''}">nov. 2022</time> — aujourd’hui`,
    );
  });

  it('marks past jobs with the accent dot and an end date', () => {
    const past = items().filter((li) => !li.includes('aujourd’hui'));
    expect(past.length).toBe(profile.experiences.filter((e) => e.endDate !== null).length);
    for (const li of past) {
      expect(li).toContain('bg-primary');
      expect(li).not.toContain('bg-online');
      expect(li.match(/<time /g)).toHaveLength(2);
    }
  });

  it('names the timeline with a heading for screen readers only', () => {
    expect(render()).toContain('<h2 class="sr-only">Parcours</h2>');
  });

  it('hides the decorative dot from screen readers', () => {
    expect(render()).toContain('<span class="flex flex-col items-center" aria-hidden="true">');
  });

  it('stops the line at the last dot', () => {
    expect(render()).toContain('<li class="group grid');
    for (const li of items()) expect(li).toContain('bg-border group-last:hidden');
  });

  it('counts the end month, so March to February shows "1 an"', () => {
    const [first] = profile.experiences;
    const { startDate, endDate } = first;
    first.startDate = '2020-03-01';
    first.endDate = '2021-02-01';
    try {
      const item = items().find((li) => li.includes(`>${first.company}</h3>`));
      expect(item).toContain('<span aria-hidden="true"> · </span>1 an</p>');
    } finally {
      first.startDate = startDate;
      first.endDate = endDate;
    }
  });

  describe('a job starting after the current month', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    const durationOf = (startDate: string, endDate: string | null) => {
      const [first] = profile.experiences;
      const saved = { startDate: first.startDate, endDate: first.endDate };
      first.startDate = startDate;
      first.endDate = endDate;
      try {
        const item = items().find((li) => li.includes(`>${first.company}</h3>`));
        return /<span aria-hidden="true"> · <\/span>([^<]*)<\/p>/.exec(item ?? '')?.[1];
      } finally {
        Object.assign(first, saved);
      }
    };

    it('says "À venir" instead of a duration', () => {
      vi.useFakeTimers({ now: new Date('2026-12-31T23:00:00Z') });
      expect(durationOf('2027-01-01', null)).toBe('À venir');
      expect(durationOf('2027-03-01', '2027-08-31')).toBe('À venir');
    });

    const itemOf = (startDate: string, endDate: string | null) => {
      const [first] = profile.experiences;
      const saved = { startDate: first.startDate, endDate: first.endDate };
      first.startDate = startDate;
      first.endDate = endDate;
      try {
        return items().find((li) => li.includes(`>${first.company}</h3>`)) ?? '';
      } finally {
        Object.assign(first, saved);
      }
    };
    const outlineDot = 'border-2 border-muted-foreground bg-transparent';

    it('shows only the start month when there is no end date, without "aujourd’hui"', () => {
      vi.useFakeTimers({ now: new Date('2026-12-31T23:00:00Z') });
      const item = itemOf('2027-02-01', null);
      expect(item).toContain(
        '<time dateTime="2027-02-01">févr. 2027</time><span aria-hidden="true"> · </span>À venir</p>',
      );
      expect(item).not.toContain('aujourd’hui');
      expect(item).not.toContain(' — ');
    });

    it('keeps both dates when it has an end date', () => {
      vi.useFakeTimers({ now: new Date('2026-12-31T23:00:00Z') });
      expect(itemOf('2027-02-01', '2027-06-30')).toContain(
        '<time dateTime="2027-02-01">févr. 2027</time> — <time dateTime="2027-06-30">juin 2027</time><span aria-hidden="true"> · </span>À venir</p>',
      );
    });

    it('draws an outline dot, not the current job’s green one', () => {
      vi.useFakeTimers({ now: new Date('2026-12-31T23:00:00Z') });
      for (const item of [itemOf('2027-02-01', null), itemOf('2027-02-01', '2027-06-30')]) {
        expect(item).toContain(`size-3 shrink-0 rounded-full ${outlineDot}`);
        expect(item).not.toContain('bg-online');
        expect(item).not.toContain('bg-primary');
      }
    });

    it('gives the current job back "aujourd’hui" and the green dot once it has started', () => {
      vi.useFakeTimers({ now: new Date('2027-02-01T00:00:00Z') });
      const item = itemOf('2027-02-01', null);
      expect(item).toContain('<time dateTime="2027-02-01">févr. 2027</time> — aujourd’hui');
      expect(item).toContain('bg-online');
      expect(item).not.toContain(outlineDot);
    });

    it('switches to "1 mois" by itself when the start month arrives', () => {
      vi.useFakeTimers({ now: new Date('2027-01-01T00:00:00Z') });
      expect(durationOf('2027-01-01', null)).toBe('1 mois');
    });

    it('says "Upcoming" in English', async () => {
      vi.useFakeTimers({ now: new Date('2026-12-15') });
      i18n.addResourceBundle('en', 'translation', en);
      await i18n.changeLanguage('en');
      try {
        expect(durationOf('2027-01-01', null)).toBe('Upcoming');
      } finally {
        await i18n.changeLanguage('fr');
      }
    });
  });

  it('shows stack chips in monospace, without a color dot', () => {
    const [first] = profile.experiences;
    first.stack = ['TypeScript'];
    try {
      expect(render()).toContain(
        '<li class="rounded-md bg-secondary px-2 py-0.5 font-mono text-sm">TypeScript</li>',
      );
    } finally {
      delete first.stack;
    }
  });
});
