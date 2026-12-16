import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reveal, revealDelay } from './useReveal';

type Callback = (entries: { isIntersecting: boolean }[]) => void;

let callback: Callback | undefined;
let options: IntersectionObserverInit | undefined;
const disconnect = vi.fn();
let reducedMotion = false;

function element(top: number) {
  return {
    dataset: {} as DOMStringMap,
    style: { transition: '', transitionDelay: '', opacity: '', transform: '' },
    getBoundingClientRect: () => ({ top }),
  } as unknown as HTMLElement;
}

beforeEach(() => {
  callback = undefined;
  reducedMotion = false;
  disconnect.mockClear();
  vi.useFakeTimers();
  vi.stubGlobal('window', {
    innerHeight: 800,
    matchMedia: () => ({ matches: reducedMotion }),
  });
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: Callback, opts: IntersectionObserverInit) {
        callback = cb;
        options = opts;
      }
      observe() {}
      disconnect = disconnect;
    },
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('revealDelay', () => {
  it('staggers by 60 ms and caps at 180 ms', () => {
    expect([-1, 0, 1, 2, 3, 10].map(revealDelay)).toEqual([0, 0, 60, 120, 180, 180]);
  });
});

describe('reveal', () => {
  it('leaves an element already on screen untouched', () => {
    const el = element(100);
    reveal(el);
    expect(callback).toBeUndefined();
    expect(el.style.opacity).toBe('');
    expect(el.dataset.reveal).toBeUndefined();
  });

  it('leaves everything visible with reduced motion', () => {
    reducedMotion = true;
    const el = element(2000);
    reveal(el);
    expect(callback).toBeUndefined();
    expect(el.style.opacity).toBe('');
  });

  it('leaves everything visible without IntersectionObserver', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const el = element(2000);
    reveal(el);
    expect(el.style.opacity).toBe('');
  });

  it('hides below the fold, then shows once on intersection', () => {
    const el = element(2000);
    reveal(el, 2);
    expect(options?.rootMargin).toBe('0px 0px -8% 0px');
    expect(el.dataset.reveal).toBe('hidden');
    expect(el.style.opacity).toBe('0');
    expect(el.style.transform).toBe('translateY(12px)');

    callback?.([{ isIntersecting: false }]);
    expect(el.dataset.reveal).toBe('hidden');

    callback?.([{ isIntersecting: true }]);
    expect(disconnect).toHaveBeenCalled();
    expect(el.dataset.reveal).toBe('shown');
    expect(el.style.opacity).toBe('');
    expect(el.style.transform).toBe('');
    expect(el.style.transitionDelay).toBe('120ms');
    expect(el.style.transition).toContain('var(--ease-out)');

    vi.advanceTimersByTime(320 + 120);
    expect(el.style.transition).toBe('');
  });

  it('cleanup leaves a hidden element visible', () => {
    const el = element(2000);
    const cleanup = reveal(el);
    cleanup();
    expect(disconnect).toHaveBeenCalled();
    expect(el.style.opacity).toBe('');
    expect(el.style.transform).toBe('');
    expect(el.dataset.reveal).toBeUndefined();
  });
});
