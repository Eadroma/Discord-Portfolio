/**
 * Copies text with the async Clipboard API. Resolves false instead of throwing when the API is
 * missing (insecure context, old browser) or the browser refuses, so the caller can show the value.
 */
export async function copyText(text: string): Promise<boolean> {
  // navigator.clipboard is undefined outside a secure context, despite its non-optional type.
  const clipboard = navigator.clipboard as Clipboard | undefined;
  if (!clipboard) return false;
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
