import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText } from './clipboard';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('copyText', () => {
  it('writes the text and resolves true', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await expect(copyText('+33 6 00 00 00 00')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('+33 6 00 00 00 00');
  });

  it('resolves false when the browser refuses', async () => {
    const writeText = vi.fn().mockRejectedValue(new DOMException('denied', 'NotAllowedError'));
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await expect(copyText('a@b.c')).resolves.toBe(false);
  });

  it('resolves false when the API is missing (insecure context)', async () => {
    vi.stubGlobal('navigator', {});
    await expect(copyText('a@b.c')).resolves.toBe(false);
  });
});
