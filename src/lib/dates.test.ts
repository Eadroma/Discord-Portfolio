import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatMonthYear, monthsBetween } from './dates';

describe('dates', () => {
  it('counts the start and end months', () => {
    expect(monthsBetween('2019-07-01', '2019-07-31')).toBe(1);
    expect(monthsBetween('2020-03-01', '2021-02-01')).toBe(12);
    expect(monthsBetween('2021-04-01', '2022-04-01')).toBe(13);
  });

  it('counts the current month for a current job', () => {
    expect(monthsBetween('2022-11-01', null, new Date('2026-10-28'))).toBe(48);
  });

  describe('west of UTC', () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    // In New York, UTC midnight on January 1st is still December 31st: local months would give 13.
    it('reads month boundaries in UTC', () => {
      vi.stubEnv('TZ', 'America/New_York');
      expect(new Date('2020-01-01').getMonth()).toBe(11);
      expect(monthsBetween('2020-01-01', '2020-12-31')).toBe(12);
      expect(monthsBetween('2022-11-01', null, new Date('2026-11-01T02:00:00Z'))).toBe(49);
    });
  });

  it('reads dates in UTC so January 1st stays in its own year', () => {
    expect(formatMonthYear('2020-01-01', 'en-US')).toBe('Jan 2020');
  });
});
