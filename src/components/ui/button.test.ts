import { describe, expect, it, vi } from 'vitest';
import type { MouseEvent } from 'react';
import { Button } from './button';

type ClickProps = { onClick?: (event: MouseEvent<HTMLButtonElement>) => void };
const click = (props: Parameters<typeof Button>[0]) => {
  const { onClick } = Button(props).props as ClickProps;
  const preventDefault = vi.fn();
  onClick?.({ preventDefault } as unknown as MouseEvent<HTMLButtonElement>);
  return preventDefault;
};

describe('Button', () => {
  it('runs onClick normally', () => {
    const onClick = vi.fn();
    click({ onClick });
    expect(onClick).toHaveBeenCalledOnce();
  });

  it.each([true, 'true'] as const)('ignores clicks when aria-disabled is %s', (value) => {
    const onClick = vi.fn();
    const preventDefault = click({ onClick, 'aria-disabled': value });
    expect(onClick).not.toHaveBeenCalled();
    expect(preventDefault).toHaveBeenCalled();
  });

  it('acts again when aria-disabled is false', () => {
    const onClick = vi.fn();
    click({ onClick, 'aria-disabled': false });
    expect(onClick).toHaveBeenCalledOnce();
  });
});
