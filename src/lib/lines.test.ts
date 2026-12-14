import { describe, expect, it } from 'vitest';
import { firstHiddenIndex } from './lines';

describe('firstHiddenIndex', () => {
  it('returns the first item of the line after the limit', () => {
    expect(firstHiddenIndex([0, 0, 0, 34, 34, 68, 68, 102], 2)).toBe(5);
  });

  it('returns the length when everything fits', () => {
    expect(firstHiddenIndex([0, 0, 34, 34], 2)).toBe(4);
    expect(firstHiddenIndex([], 2)).toBe(0);
  });

  it('handles one item per line', () => {
    expect(firstHiddenIndex([0, 30, 60], 1)).toBe(1);
  });
});
