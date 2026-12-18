import { describe, expect, it, vi } from 'vitest';
import { errorField, exclusive, NEW_DRAFT, prepareContact } from './contactForm';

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
  it('puts the subject line at the top of the message', () => {
    expect(prepareContact(valid, 'Subject: Hello')).toEqual({
      input: { ...valid, message: 'Subject: Hello\n\nHello' },
    });
  });

  it('leaves the message alone without a subject', () => {
    expect(prepareContact(valid, '')).toEqual({ input: valid });
  });

  it('does not count a subject alone as a message', () => {
    expect(prepareContact({ ...valid, message: '  ' }, 'Subject: Hello')).toEqual({
      error: 'missingMessage',
      field: 'message',
    });
  });

  it('requires an email now that there is no phone field', () => {
    expect(prepareContact({ ...valid, email: '' }, '')).toEqual({
      error: 'missingContact',
      field: 'email',
    });
  });

  it('counts the subject line in the message length', () => {
    expect(prepareContact({ ...valid, message: 'a'.repeat(1490) }, 'Subject: Hello')).toEqual({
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
