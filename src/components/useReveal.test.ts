import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reveal, revealDelay } from './useReveal';

type Callback = (entries: { isIntersecting: boolean; target: Element }[]) => void;

let callback: Callback | undefined;
let options: IntersectionObserverInit | undefined;
let onScroll: (() => void) | undefined;
let reducedMotion = false;
const cleanups: (() => void)[] = [];

function element(top: number) {
  const listeners = new Map<string, (event: unknown) => void>();
  const el = {
    dataset: {} as DOMStringMap,
    style: { transition: '', transitionDelay: '', opacity: '', transform: '' },
    getBoundingClientRect: () => ({ top }),
    addEventListener: (type: string, fn: (event: unknown) => void) => listeners.set(type, fn),
    removeEventListener: (type: string) => listeners.delete(type),
    end: () => listeners.get('transitionend')?.({ target: el, propertyName: 'opacity' }),
  };
  return el as unknown as HTMLElement & { end: () => void };
}

function watch(el: HTMLElement) {
  cleanups.push(reveal(el));
}

const win = {
  innerHeight: 800,
  scrollY: 0,
  matchMedia: () => ({ matches: reducedMotion }),
  addEventListener: (_: string, fn: () => void) => (onScroll = fn),
  removeEventListener: () => (onScroll = undefined),
};

beforeEach(() => {
  callback = undefined;
  onScroll = undefined;
  reducedMotion = false;
  win.scrollY = 0;
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', { documentElement: { scrollHeight: 3000 } });
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: Callback, opts: IntersectionObserverInit) {
        callback = cb;
        options = opts;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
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
    watch(el);
    expect(callback).toBeUndefined();
    expect(el.style.opacity).toBe('');
    expect(el.dataset.reveal).toBeUndefined();
  });

  it('leaves everything visible with reduced motion', () => {
    reducedMotion = true;
    const el = element(2000);
    watch(el);
    expect(callback).toBeUndefined();
    expect(el.style.opacity).toBe('');
  });

  it('leaves everything visible without IntersectionObserver', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const el = element(2000);
    watch(el);
    expect(el.style.opacity).toBe('');
  });

  it('hides below the fold with tokens, then shows once on intersection', () => {
    const el = element(2000);
    watch(el);
    expect(options?.rootMargin).toBe('0px 0px -8% 0px');
    expect(el.dataset.reveal).toBe('hidden');
    expect(el.style.opacity).toBe('0');
    expect(el.style.transform).toBe('translateY(var(--dist-lg))');

    callback?.([{ isIntersecting: false, target: el }]);
    expect(el.dataset.reveal).toBe('hidden');

    callback?.([{ isIntersecting: true, target: el }]);
    expect(el.dataset.reveal).toBe('shown');
    expect(el.style.opacity).toBe('');
    expect(el.style.transform).toBe('');
    expect(el.style.transition).toContain('var(--dur-slow) var(--ease-out)');

    el.end();
    expect(el.style.transition).toBe('');
  });

  it('only transitions opacity and transform', () => {
    const el = element(2000);
    watch(el);
    callback?.([{ isIntersecting: true, target: el }]);
    const properties = el.style.transition.split(',').map((part) => part.trim().split(' ')[0]);
    expect(properties).toEqual(['opacity', 'transform']);
  });

  it('staggers by position in the batch that enters together, not by mount order', () => {
    const els = [2000, 2100, 2200, 2300, 2400].map(element);
    els.forEach(watch);
    const [first, ...rest] = els;

    callback?.([{ isIntersecting: true, target: first }]);
    expect(first.style.transitionDelay).toBe('0ms');

    callback?.(rest.map((target) => ({ isIntersecting: true, target })));
    expect(rest.map((el) => el.style.transitionDelay)).toEqual(['0ms', '60ms', '120ms', '180ms']);
  });

  it('shows an element that never intersects once scrolling reaches the end', () => {
    const el = element(2980);
    watch(el);
    win.scrollY = 1000;
    onScroll?.();
    expect(el.dataset.reveal).toBe('hidden');

    win.scrollY = 2200;
    onScroll?.();
    expect(el.dataset.reveal).toBe('shown');
    expect(el.style.opacity).toBe('');
    expect(onScroll).toBeUndefined();
  });

  it('running again on a shown element does not hide it', () => {
    const el = element(2000);
    const cleanup = reveal(el);
    callback?.([{ isIntersecting: true, target: el }]);
    // A re-run (e.g. new props) happens after scrolling: the element is now on screen.
    cleanup();
    (el as unknown as { getBoundingClientRect: () => { top: number } }).getBoundingClientRect =
      () => ({ top: 300 });
    watch(el);
    expect(el.style.opacity).toBe('');
    expect(el.dataset.reveal).toBeUndefined();
  });

  it('cleanup leaves a hidden element visible', () => {
    const el = element(2000);
    reveal(el)();
    expect(el.style.opacity).toBe('');
    expect(el.style.transform).toBe('');
    expect(el.dataset.reveal).toBeUndefined();
    expect(onScroll).toBeUndefined();
  });
});
