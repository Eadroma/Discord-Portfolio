import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { CONTACT_LIMITS } from '../lib/contact';
import {
  clearContactDraft,
  CONTACT_DRAFT_KEY,
  COUNTER_FROM,
  errorField,
  exclusive,
  failedTwin,
  failureBox,
  formatCount,
  MAX_DRAFT_LENGTH,
  messageCounter,
  NEW_DRAFT,
  postContact,
  prepareContact,
  saveContactDraft,
  takeContactDraft,
  insertReply,
  revealDelta,
  revealView,
} from './contactForm';

const valid = { name: 'Ada', email: 'ada@example.com', phone: '', message: 'Hello' };

describe('errorField', () => {
  it('maps each error to its field', () => {
    expect(errorField('missingName', valid)).toBe('name');
    expect(errorField('missingContact', valid)).toBe('email');
    expect(errorField('invalidEmail', valid)).toBe('email');
    expect(errorField('invalidPhone', valid)).toBe('phone');
    expect(errorField('missingMessage', valid)).toBe('message');
  });

  it('points tooLong at the field over its limit', () => {
    expect(errorField('tooLong', { ...valid, name: 'a'.repeat(101) })).toBe('name');
    expect(errorField('tooLong', { ...valid, email: `${'a'.repeat(200)}@b.co` })).toBe('email');
    expect(errorField('tooLong', { ...valid, phone: '1'.repeat(41) })).toBe('phone');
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

describe('messageCounter', () => {
  it('shows from 80 % of the 1500 limit', () => {
    expect(COUNTER_FROM).toBe(1200);
    expect(messageCounter(0)).toEqual({ show: false, full: false });
    expect(messageCounter(1199)).toEqual({ show: false, full: false });
    expect(messageCounter(1200)).toEqual({ show: true, full: false });
    expect(messageCounter(1499)).toEqual({ show: true, full: false });
  });

  it('is full at the limit', () => {
    expect(messageCounter(1500)).toEqual({ show: true, full: true });
  });
});

describe('formatCount', () => {
  it('groups digits as the language does', () => {
    expect(formatCount(1500, 'en')).toBe('1,500');
    // French groups with a narrow no-break space, so the number never wraps.
    expect(formatCount(1500, 'fr')).toBe('1\u202f500');
    expect(formatCount(42, 'fr')).toBe('42');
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

describe('failureBox', () => {
  it('has no box when sent, nor for refused fields (400)', () => {
    expect(failureBox('sent')).toBeNull();
    expect(failureBox('invalid')).toBeNull();
  });

  it('picks the text from the status', () => {
    expect(failureBox('failed')).toEqual({ text: 'contact.fallback.text', retry: true });
    expect(failureBox('refused')).toEqual({ text: 'contact.fallback.refused', retry: true });
  });

  it('hides Retry on the rate limit (429)', () => {
    expect(failureBox('tooMany')).toEqual({ text: 'contact.fallback.tooMany', retry: false });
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
    vi.stubGlobal('fetch', reply(502));
    await expect(postContact({}, null)).resolves.toBe('failed');
    vi.stubGlobal('fetch', reply(403));
    await expect(postContact({}, null)).resolves.toBe('refused');
    vi.stubGlobal('fetch', reply(404));
    await expect(postContact({}, null)).resolves.toBe('refused');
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

describe('revealDelta', () => {
  // A 360x640 phone: navbar down to 101 px, sticky composer from 311 px.
  const phone = { top: 101, bottom: 311 };

  it('leaves an element already between the bars alone', () => {
    expect(revealDelta({ top: 150, bottom: 250 }, phone)).toBe(0);
  });

  it('lifts an element hidden under the composer above it', () => {
    expect(revealDelta({ top: 400, bottom: 550 }, phone)).toBe(550 - (311 - 8));
  });

  it('brings an element under the navbar down below it', () => {
    expect(revealDelta({ top: 0, bottom: 101 }, phone)).toBe(0 - (101 + 8));
  });

  it('puts the top of an element taller than the space under the navbar', () => {
    expect(revealDelta({ top: 400, bottom: 700 }, phone)).toBe(400 - 109);
    expect(revealDelta({ top: 20, bottom: 320 }, phone)).toBe(20 - 109);
  });

  it('keeps a wanted scroll only as far as the element stays whole', () => {
    // 360x640, composer in the flow: the band runs from 109 to 632 once the gaps are off.
    const view = { top: 101, bottom: 640 };
    expect(revealDelta({ top: 300, bottom: 500 }, view, 100)).toBe(100);
    expect(revealDelta({ top: 300, bottom: 500 }, view, 400)).toBe(300 - 109);
    expect(revealDelta({ top: 500, bottom: 700 }, view, 20)).toBe(700 - 632);
    expect(revealDelta({ top: 50, bottom: 150 }, view, 400)).toBe(50 - 109);
  });

  it('uses the window bottom when the composer is off screen (desktop)', () => {
    expect(revealDelta({ top: 600, bottom: 950 }, { top: 57, bottom: 900 })).toBe(950 - 892);
  });
});

describe('revealView', () => {
  it('stops above a sticky composer', () => {
    expect(revealView(101, 311, 844)).toEqual({ top: 101, bottom: 311 });
  });

  it('uses the window bottom when the composer sits in the flow (360x640)', () => {
    expect(revealView(101, null, 640)).toEqual({ top: 101, bottom: 640 });
  });

  it('never goes past the window, nor above it when the navbar scrolled away', () => {
    expect(revealView(-20, 900, 640)).toEqual({ top: 0, bottom: 640 });
  });

  it('lets revealDelta use the whole height under the navbar when the composer is not sticky', () => {
    // A 300 px error box ending at 700 px on a 360x640 phone: its bottom lands 8 px above 640.
    const view = revealView(101, null, 640);
    expect(revealDelta({ top: 400, bottom: 700 }, view)).toBe(700 - 632);
    // Already whole between the navbar and the window bottom: no scroll, though a sticky
    // composer from 311 px would have covered it.
    expect(revealDelta({ top: 350, bottom: 600 }, view)).toBe(0);
  });
});

describe('insertReply', () => {
  const reply = { id: 9 };

  it('puts the reply right after its message, before messages sent since', () => {
    expect(insertReply([{ id: 1 }, { id: 2 }], 1, reply)).toEqual([{ id: 1 }, reply, { id: 2 }]);
  });

  it('appends after the last message, or when its message is gone', () => {
    expect(insertReply([{ id: 1 }], 1, reply)).toEqual([{ id: 1 }, reply]);
    expect(insertReply([{ id: 1 }], 5, reply)).toEqual([{ id: 1 }, reply]);
  });
});

describe('contact draft', () => {
  function storage(initial?: string) {
    const stored = new Map<string, string>();
    if (initial !== undefined) stored.set(CONTACT_DRAFT_KEY, initial);
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => stored.get(k) ?? null,
      setItem: (k: string, v: string) => stored.set(k, v),
      removeItem: (k: string) => stored.delete(k),
    });
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    return stored;
  }
  const full = {
    name: 'Ada',
    email: 'ada@example.com',
    phone: '+33 6 12 34 56 78',
    message: 'Bonjour',
    subject: 'job' as const,
  };

  it('is saved, restored once, then gone', () => {
    const stored = storage();
    saveContactDraft(full);
    expect(takeContactDraft()).toEqual(full);
    expect(stored.has(CONTACT_DRAFT_KEY)).toBe(false);
    expect(takeContactDraft()).toBeNull();
    saveContactDraft(full);
    clearContactDraft();
    expect(stored.size).toBe(0);
  });

  it('ignores corrupt or mistyped data, and removes it', () => {
    for (const raw of ['{oops', 'null', '"text"', '42', '[]', '']) {
      const stored = storage(raw);
      expect(takeContactDraft(), raw).toBeNull();
      expect(stored.size).toBe(0);
    }
    storage(JSON.stringify({ name: 1, email: null, phone: {}, message: ['x'], subject: 'admin' }));
    expect(takeContactDraft()).toEqual({ ...NEW_DRAFT, name: '', email: '', phone: '' });
  });

  it('restores a field over its limit as typed, for the send to refuse it', () => {
    const name = 'a'.repeat(CONTACT_LIMITS.name + 20);
    const email = `${'e'.repeat(CONTACT_LIMITS.email)}@example.com`;
    storage(JSON.stringify({ ...full, name, email }));
    expect(takeContactDraft()).toEqual({ ...full, name, email });
  });

  it('ignores a draft longer than any the form can produce, and removes it', () => {
    const long = JSON.stringify({ ...full, message: 'm'.repeat(MAX_DRAFT_LENGTH) });
    const stored = storage(long);
    expect(takeContactDraft()).toBeNull();
    expect(stored.size).toBe(0);
    // The longest real draft, every field at its limit and a message of newlines, still fits.
    const max = JSON.stringify({
      name: 'n'.repeat(CONTACT_LIMITS.name),
      email: 'e'.repeat(CONTACT_LIMITS.email),
      phone: '1'.repeat(CONTACT_LIMITS.phone),
      message: '\n'.repeat(CONTACT_LIMITS.message),
      subject: 'mission',
    });
    expect(max.length).toBeLessThan(MAX_DRAFT_LENGTH);
    storage(max);
    expect(takeContactDraft()).not.toBeNull();
  });

  it('does without storage that throws', () => {
    const boom = () => {
      throw new Error('SecurityError');
    };
    vi.stubGlobal('sessionStorage', { getItem: boom, setItem: boom, removeItem: boom });
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    expect(() => {
      saveContactDraft(full);
      clearContactDraft();
    }).not.toThrow();
    expect(takeContactDraft()).toBeNull();
  });
});
