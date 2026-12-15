/**
 * Index of the first item that wraps past `lines` lines, given each item's offsetTop in order,
 * or `tops.length` when everything fits.
 */
export function firstHiddenIndex(tops: number[], lines: number): number {
  let line = 0;
  for (let i = 1; i < tops.length; i++) {
    if (tops[i] > tops[i - 1] && ++line >= lines) return i;
  }
  return tops.length;
}
