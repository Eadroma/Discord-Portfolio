// @vitest-environment happy-dom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { ListField } from './fields';

/** Holds the list like the admin draft does, and lets a test replace it from outside. */
let lists: string[][] = [];
let replace: (value: string[]) => void = () => undefined;
const Harness: React.FC<{ start: string[] }> = ({ start }) => {
  const [value, setValue] = useState(start);
  replace = setValue;
  return (
    <ListField
      id="hiddenRepos"
      label="Hidden"
      value={value}
      onChange={(next) => {
        lists.push(next);
        setValue(next);
      }}
    />
  );
};

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const container = document.createElement('div');
document.body.append(container);
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  lists = [];
  root = createRoot(container);
  act(() => {
    root.render(<Harness start={['dotfiles', 'Arkan', 'eadroma-vault']} />);
  });
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
});

const input = () => {
  const el = container.querySelector<HTMLInputElement>('#hiddenRepos');
  if (!el) throw new Error('no input');
  return el;
};

/** What the browser does when a key inserts `text` at the cursor. */
const typeAt = (position: number, text: string) => {
  const el = input();
  const next = el.value.slice(0, position) + text + el.value.slice(position);
  act(() => {
    // React tracks the value it set: go through the native setter so it sees a change.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, next);
    el.setSelectionRange(position + text.length, position + text.length);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

it('keeps the text and the cursor when a comma is typed in the middle', () => {
  expect(input().value).toBe('dotfiles, Arkan, eadroma-vault');
  const before = 'dotfiles, Arkan, '.length;
  typeAt(before, ',');

  expect(input().value).toBe('dotfiles, Arkan, ,eadroma-vault');
  expect(input().selectionStart).toBe(before + 1);
  expect(lists.at(-1)).toEqual(['dotfiles', 'Arkan', '', 'eadroma-vault']);

  // The next key lands at the cursor, not at the end.
  typeAt(before + 1, 'x');
  expect(input().value).toBe('dotfiles, Arkan, ,xeadroma-vault');
  expect(input().selectionStart).toBe(before + 2);
});

it('shows a list replaced from outside', () => {
  act(() => {
    replace(['React', 'Vite']);
  });
  expect(input().value).toBe('React, Vite');
});
