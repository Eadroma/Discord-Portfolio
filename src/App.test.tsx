// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { toast } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';

// Only the toaster is under test: the pages stay empty.
vi.mock('@/pages/Home.tsx', () => ({ default: () => null }));
vi.mock('@/pages/Contact.tsx', () => ({ default: () => null }));
vi.mock('@/pages/Admin.tsx', () => ({ default: () => null }));
vi.mock('@/components', async (original) => ({
  ...(await original<typeof import('@/components')>()),
  Navbar: () => null,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const container = document.createElement('div');
document.body.append(container);
let root: ReturnType<typeof createRoot> | null = null;

afterEach(() => {
  act(() => {
    toast.dismiss();
    root?.unmount();
  });
  root = null;
});

async function toasterAt(path: string) {
  window.history.replaceState(null, '', path);
  root = createRoot(container);
  act(() => {
    root?.render(<App />);
  });
  await act(async () => {
    toast('Bonjour');
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const list = document.querySelector<HTMLElement>('[data-sonner-toaster]');
  if (!list) throw new Error('no toaster');
  return list.style;
}

describe('ThemedToaster', () => {
  it('lifts the toasts above the publish bar on /admin (#85)', async () => {
    const style = await toasterAt('/admin');
    expect(style.getPropertyValue('--offset-bottom')).toBe(
      'calc(var(--admin-bar-height, 0px) + 24px)',
    );
    expect(style.getPropertyValue('--mobile-offset-bottom')).toBe(
      'calc(var(--admin-bar-height, 0px) + 16px)',
    );
  });

  it('keeps Sonner’s offsets elsewhere', async () => {
    const style = await toasterAt('/contact');
    expect(style.getPropertyValue('--offset-bottom')).toBe('24px');
    expect(style.getPropertyValue('--mobile-offset-bottom')).toBe('16px');
  });
});
