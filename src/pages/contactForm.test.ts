import { describe, expect, it, vi } from 'vitest';
import {
  errorField,
  exclusive,
  failedTwin,
  NEW_DRAFT,
  postContact,
  prepareContact,
} from './contactForm';

const valid = { name: 'Ada', email: 'ada@example.com', phone: '', message: 'Hello' };

describe('errorField', () => {
  it('maps each error to its field', () => {
    expect(errorField('missingName', valid)).toBe('name');
    expect(errorField('missingContact', valid)).toBe('email');
    expect(errorField('invalidEmail', valid)).toBe('email');
    expect(errorField('missingMessage', valid)).toBe('message');
  });

  it('points tooLong at the field over its limit', () => {
    expect(errorField('tooLong', { ...valid, name: 'a'.repeat(101) })).toBe('name');
    expect(errorField('tooLong', { ...valid, email: `${'a'.repeat(200)}@b.co` })).toBe('email');
    expect(errorField('tooLong', { ...valid, message: 'a'.repeat(1501) })).toBe('message');
  });
});

describe('prepareContact', () => {
  it('keeps the subject in its own field and the message as typed', () => {
    expect(prepareContact({ ...valid, subject: 'hello' })).toEqual({
      input: { ...valid, subject: 'hello' },
    });
  });

  it('does not count a subject alone as a message', () => {
    expect(prepareContact({ ...valid, message: '  ', subject: 'hello' })).toEqual({
      error: 'missingMessage',
      field: 'message',
    });
  });

  it('requires an email now that there is no phone field', () => {
    expect(prepareContact({ ...valid, email: '' })).toEqual({
      error: 'missingContact',
      field: 'email',
    });
  });

  it('counts the message alone against its limit, not the subject', () => {
    expect(prepareContact({ ...valid, message: 'a'.repeat(1500), subject: 'mission' })).toEqual({
      input: { ...valid, message: 'a'.repeat(1500), subject: 'mission' },
    });
    expect(prepareContact({ ...valid, message: 'a'.repeat(1501), subject: 'mission' })).toEqual({
      error: 'tooLong',
      field: 'message',
    });
  });
});

describe('NEW_DRAFT', () => {
  it('clears the subject along with the message after a send', () => {
    expect(NEW_DRAFT).toEqual({ message: '', subject: null });
  });
});

describe('exclusive', () => {
  it('sends once when the form is submitted again during a send', async () => {
    let finish = () => {};
    const fetch = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const busy = { current: false };
    const first = exclusive(busy, fetch);
    await exclusive(busy, fetch);
    await exclusive(busy, fetch);
    expect(fetch).toHaveBeenCalledTimes(1);
    finish();
    await first;
    await exclusive(busy, fetch.mockResolvedValueOnce());
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('frees the form after a failed send', async () => {
    const busy = { current: false };
    await expect(exclusive(busy, () => Promise.reject(new Error('network')))).rejects.toThrow();
    expect(busy.current).toBe(false);
  });
});

describe('postContact', () => {
  const reply = (status: number) => vi.fn(() => Promise.resolve(new Response(null, { status })));

  it('reports a delivered message and sends the token when signed in', async () => {
    const fetch = reply(200);
    vi.stubGlobal('fetch', fetch);
    await expect(postContact({ message: 'Hi' }, 'Bearer t')).resolves.toBe('sent');
    const init = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(init[1].headers).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer t',
    });
    expect(init[1].signal).toBeInstanceOf(AbortSignal);
    vi.unstubAllGlobals();
  });

  it('tells the rate limit and a refused message apart from other failures', async () => {
    vi.stubGlobal('fetch', reply(400));
    await expect(postContact({}, null)).resolves.toBe('invalid');
    vi.stubGlobal('fetch', reply(429));
    await expect(postContact({}, null)).resolves.toBe('tooMany');
    vi.stubGlobal('fetch', reply(500));
    await expect(postContact({}, null)).resolves.toBe('failed');
    vi.stubGlobal('fetch', reply(403));
    await expect(postContact({}, null)).resolves.toBe('failed');
    vi.unstubAllGlobals();
  });

  it('turns a network error into a failed send', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );
    await expect(postContact({}, null)).resolves.toBe('failed');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('turns a timeout into a failed send instead of throwing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new DOMException('timed out', 'TimeoutError'))),
    );
    await expect(postContact({}, null)).resolves.toBe('failed');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
});

describe('failedTwin', () => {
  const bubble = (id: number, status: string, message: string, subject?: 'hello' | 'job') => ({
    id,
    status,
    body: { message, subject },
  });

  it('finds the failed bubble with the same subject and message', () => {
    const thread = [bubble(1, 'sent', 'Hi', 'hello'), bubble(2, 'failed', 'Hi', 'hello')];
    expect(failedTwin(thread, { message: 'Hi', subject: 'hello' })?.id).toBe(2);
  });

  it('sends a new bubble when the text or the subject differs, or nothing failed', () => {
    const thread = [bubble(1, 'failed', 'Hi', 'hello'), bubble(2, 'sent', 'Hello')];
    expect(failedTwin(thread, { message: 'Hi' })).toBeUndefined();
    expect(failedTwin(thread, { message: 'Hi', subject: 'job' })).toBeUndefined();
    expect(failedTwin(thread, { message: 'Hello' })).toBeUndefined();
    expect(failedTwin([{ id: 3, status: 'failed' }], { message: 'Hi' })).toBeUndefined();
  });
});
