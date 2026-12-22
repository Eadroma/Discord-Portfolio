// @vitest-environment happy-dom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ProfileTabs from './ProfileTabs';

const animate = vi.fn();
const cancel = vi.fn();
let reducedMotion = false;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  reducedMotion = false;
  animate.mockReset();
  cancel.mockReset();
  vi.stubGlobal('matchMedia', () => ({ matches: reducedMotion }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  // happy-dom has no FontFaceSet.
  Object.defineProperty(document, 'fonts', {
    value: { ready: Promise.resolve() },
    configurable: true,
  });
  HTMLElement.prototype.animate = animate;
  HTMLElement.prototype.getAnimations = () => [{ cancel } as unknown as Animation];
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.unstubAllGlobals();
});

const Harness = () => {
  const [selected, setSelected] = useState('a');
  return (
    <ProfileTabs
      label="Profile"
      selected={selected}
      onSelect={setSelected}
      tabs={[
        { id: 'a', label: 'A', panel: 'Panel A' },
        { id: 'b', label: 'B', panel: 'Panel B' },
        { id: 'c', label: 'C', panel: 'Panel C' },
      ]}
    />
  );
};

const render = () => {
  act(() => {
    root.render(<Harness />);
  });
};
const tabs = () => [...container.querySelectorAll<HTMLButtonElement>('[role=tab]')];
const selectedId = () => container.querySelector('[aria-selected=true]')?.id;
const press = (key: string) => {
  act(() => {
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
};

it('follows the ARIA tabs pattern', () => {
  render();
  expect(container.querySelector('[role=tablist]')?.getAttribute('aria-label')).toBe('Profile');
  expect(tabs().map((tab) => [tab.id, tab.getAttribute('aria-controls'), tab.tabIndex])).toEqual([
    ['a-tab', 'a-panel', 0],
    ['b-tab', 'b-panel', -1],
    ['c-tab', 'c-panel', -1],
  ]);
  const panels = [...container.querySelectorAll<HTMLElement>('[role=tabpanel]')];
  expect(panels.map((panel) => [panel.getAttribute('aria-labelledby'), panel.hidden])).toEqual([
    ['a-tab', false],
    ['b-tab', true],
    ['c-tab', true],
  ]);
  // No entrance on first render: the page transition already fades the page in.
  expect(animate).not.toHaveBeenCalled();
});

it("marks the active tab by its text too, keeping each tab's width", () => {
  render();
  const marks = () =>
    tabs().map((tab) =>
      ['font-semibold', 'text-foreground', 'font-medium', 'text-muted-foreground'].filter((name) =>
        tab.classList.contains(name),
      ),
    );
  expect(marks()).toEqual([
    ['font-semibold', 'text-foreground'],
    ['font-medium', 'text-muted-foreground'],
    ['font-medium', 'text-muted-foreground'],
  ]);
  // The width is reserved by a semibold copy of the label, in every state.
  expect(tabs().map((tab) => tab.dataset.label)).toEqual(['A', 'B', 'C']);
  for (const tab of tabs()) {
    expect(tab.className).toContain('after:font-semibold');
    // Empty alt text: the copy never doubles the accessible name.
    expect(tab.className).toContain('after:content-[attr(data-label)_/_""]');
  }
  act(() => {
    tabs()[1].click();
  });
  expect(marks()[0]).toEqual(['font-medium', 'text-muted-foreground']);
  expect(marks()[1]).toEqual(['font-semibold', 'text-foreground']);
  expect(container.querySelector('[role=tablist] > span')?.className).toContain('bg-primary');
});

it('keeps the height of the panel it leaves, so the tab list does not move', () => {
  render();
  const panels = () => [...container.querySelectorAll<HTMLElement>('[role=tabpanel]')];
  const area = () => panels()[0].parentElement as HTMLElement;
  const heights = new Map([
    ['a-panel', 900],
    ['b-panel', 300],
    ['c-panel', 500],
  ]);
  for (const panel of panels()) {
    Object.defineProperty(panel, 'offsetHeight', {
      configurable: true,
      get: () => heights.get(panel.id) ?? 0,
    });
  }
  expect(area().style.minHeight).toBe('');
  act(() => {
    tabs()[1].click();
  });
  expect(area().style.minHeight).toBe('900px');
  tabs()[1].focus();
  press('ArrowRight');
  expect(selectedId()).toBe('c-tab');
  expect(area().style.minHeight).toBe('300px');
  // Clicking the open tab leaves it as it is; no focus is moved by any of this.
  act(() => {
    tabs()[2].click();
  });
  expect(area().style.minHeight).toBe('300px');
  expect(document.activeElement?.id).toBe('c-tab');
});

it('narrows the tabs below sm so three labels fit at 360 px, keeping 44 px targets', () => {
  render();
  const list = container.querySelector('[role=tablist]');
  expect(list?.className).toContain('px-1.5');
  expect(list?.className).toContain('gap-0.5');
  expect(list?.className).toContain('sm:px-4');
  for (const tab of tabs()) {
    expect(tab.classList.contains('px-2.5')).toBe(true);
    expect(tab.classList.contains('sm:px-3.5')).toBe(true);
    expect(tab.classList.contains('min-h-13')).toBe(true);
  }
});

it('moves selection and focus with the arrows, Home and End, wrapping', () => {
  render();
  tabs()[0].focus();
  press('ArrowRight');
  expect(selectedId()).toBe('b-tab');
  expect(document.activeElement?.id).toBe('b-tab');
  expect(tabs().map((tab) => tab.tabIndex)).toEqual([-1, 0, -1]);
  press('End');
  expect(selectedId()).toBe('c-tab');
  press('ArrowRight');
  expect(selectedId()).toBe('a-tab');
  press('ArrowLeft');
  expect(selectedId()).toBe('c-tab');
  press('Home');
  expect(document.activeElement?.id).toBe('a-tab');
  press('a');
  expect(selectedId()).toBe('a-tab');
});

it('fades the new panel in, cancelling the running entrance', () => {
  render();
  act(() => {
    tabs()[1].click();
  });
  expect(cancel).toHaveBeenCalled();
  expect(animate).toHaveBeenCalledTimes(1);
  const [keyframes, options] = animate.mock.calls[0] as [Keyframe[], KeyframeAnimationOptions];
  expect(keyframes[0]).toEqual({ opacity: 0, transform: 'translateY(4px)' });
  expect(options.duration).toBe(240);
  expect(animate.mock.contexts[0]).toBe(container.querySelector('#b-panel'));
});

it('only fades, 150 ms, with reduced motion', () => {
  reducedMotion = true;
  render();
  act(() => {
    tabs()[2].click();
  });
  expect(animate).toHaveBeenCalledWith([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
});
