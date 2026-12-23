// @vitest-environment happy-dom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

describe('bringing the tab list back after a tab change', () => {
  const scrollIntoView = vi.fn();
  let top = 0;
  const setup = () => {
    scrollIntoView.mockReset();
    render();
    const list = container.querySelector<HTMLElement>('[role=tablist]');
    if (!list) throw new Error('no tab list');
    // 68 px of scroll margin: a 56 px navbar plus the 12 px gap.
    list.style.scrollMarginTop = '68px';
    list.getBoundingClientRect = () => ({ top }) as DOMRect;
    list.scrollIntoView = scrollIntoView;
  };

  it('leaves a visible tab list alone', () => {
    top = 56;
    setup();
    act(() => {
      tabs()[1].click();
    });
    expect(selectedId()).toBe('b-tab');
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('scrolls smoothly to a tab list that went above the screen, keeping the focus on the tab', () => {
    top = -300;
    setup();
    tabs()[0].focus();
    press('ArrowRight');
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' });
    expect(document.activeElement?.id).toBe('b-tab');
    // Clicking the open tab changes nothing.
    act(() => {
      tabs()[1].click();
    });
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('jumps with reduced motion', () => {
    reducedMotion = true;
    top = 20;
    setup();
    act(() => {
      tabs()[2].click();
    });
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'auto' });
  });

  it('does not scroll when the selection comes from outside (a link)', () => {
    const controlled = (selected: string) => (
      <ProfileTabs
        label="Profile"
        selected={selected}
        onSelect={() => undefined}
        tabs={[
          { id: 'a', label: 'A', panel: 'Panel A' },
          { id: 'b', label: 'B', panel: 'Panel B' },
        ]}
      />
    );
    scrollIntoView.mockReset();
    act(() => {
      root.render(controlled('a'));
    });
    const list = container.querySelector<HTMLElement>('[role=tablist]');
    if (!list) throw new Error('no tab list');
    list.style.scrollMarginTop = '68px';
    list.getBoundingClientRect = () => ({ top: -300 }) as DOMRect;
    list.scrollIntoView = scrollIntoView;
    act(() => {
      root.render(controlled('b'));
    });
    expect(selectedId()).toBe('b-tab');
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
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
