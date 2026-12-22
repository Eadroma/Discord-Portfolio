// @vitest-environment happy-dom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Field, ListField } from './fields';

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

it('keeps the typed text when the draft is cloned with the same items', () => {
  typeAt(input().value.length, ',');
  act(() => {
    replace(['dotfiles', 'Arkan', 'eadroma-vault', '']);
  });
  expect(input().value).toBe('dotfiles, Arkan, eadroma-vault,');
});

it('shows a list replaced from outside', () => {
  act(() => {
    replace(['React', 'Vite']);
  });
  expect(input().value).toBe('React, Vite');
});

// Items that do not survive join(', ') then split(','): the field must show them, not loop.
it.each([
  [['a,b'], 'a,b'],
  [[' a'], ' a'],
])('shows %j without re-rendering forever', (start, shown) => {
  act(() => {
    root.render(<Harness key="other" start={start} />);
  });
  expect(input().value).toBe(shown);
  typeAt(shown.length, ', c');
  expect(input().value).toBe(`${shown}, c`);
  expect(input().selectionStart).toBe(shown.length + 3);
});

describe('Field with maxLength', () => {
  const render = (value: string, error?: string) =>
    renderToStaticMarkup(
      <Field
        id="s"
        label="Status"
        value={value}
        onChange={() => undefined}
        error={error}
        maxLength={120}
      />,
    );
  const input = (html: string) => /<input[^>]*>/.exec(html)?.[0] ?? '';

  it('is neutral at 120 characters', () => {
    const html = render('a'.repeat(120));
    expect(html).toContain(
      '<p id="s-count" class="text-sm tabular-nums text-muted-foreground">adminStatus.count</p>',
    );
    expect(input(html)).not.toContain('aria-invalid=');
    expect(input(html)).toContain('aria-describedby="s-count"');
  });

  it('is too long at 121 characters', () => {
    const html = render('a'.repeat(121));
    expect(html).toContain(
      '<p id="s-count" class="text-sm tabular-nums text-destructive-text">adminStatus.tooLong</p>',
    );
    expect(input(html)).toContain('aria-invalid="true"');
  });

  it('does not count leading and trailing spaces, like validateProfile', () => {
    const html = render(`  ${'a'.repeat(120)} \n`);
    expect(html).toContain('adminStatus.count');
    expect(input(html)).not.toContain('aria-invalid=');
  });

  it('says "Too long" once when the error is shown', () => {
    const html = render('a'.repeat(121), 'tooLong');
    expect(input(html)).toContain('aria-describedby="s-error s-count"');
    expect(html).toContain(
      '<p id="s-count" class="text-sm tabular-nums text-destructive-text">adminStatus.count</p>',
    );
    expect(html).not.toContain('adminStatus.tooLong');
  });
});
