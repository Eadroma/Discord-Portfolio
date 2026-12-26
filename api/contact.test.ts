import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONTACT_RATE, POST } from './contact.js';
import { resetMemoryLimits } from './_lib/rateLimit.js';

const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(
    new Request('http://localhost/api/contact', {
      method: 'POST',
      headers: { 'x-real-ip': '203.0.113.7', ...headers },
      body: JSON.stringify(body),
    }),
  );
const valid = { name: 'Ada', email: 'ada@example.com', phone: '', message: 'Hi @everyone' };

describe('POST /api/contact', () => {
  const fetchMock = vi.fn();
  const webhookCalls = () =>
    fetchMock.mock.calls.filter(([url]) => url === 'https://discord.test/webhook');
  const sentContent = () =>
    (JSON.parse((webhookCalls()[0] as [string, { body: string }])[1].body) as { content: string })
      .content;

  beforeEach(() => {
    resetMemoryLimits();
    vi.stubEnv('DISCORD_WEBHOOK_URL', 'https://discord.test/webhook');
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
    fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('forwards a valid message without allowing mentions', async () => {
    const res = await post(valid);
    expect(res.status).toBe(204);
    const sent = JSON.parse((webhookCalls()[0] as [string, { body: string }])[1].body) as {
      allowed_mentions: unknown;
      content: string;
    };
    expect(sent.allowed_mentions).toEqual({ parse: [] });
    expect(sent.content).toContain('ada@example.com');
    expect(sent.content).toContain('name not verified');
  });

  it('keeps the name on one line so it cannot fake other fields', async () => {
    await post({ ...valid, name: 'Bob\n**Email:** boss@corp.com', phone: '06 12 34 56 78' });
    const lines = sentContent().split('\n');
    expect(lines.filter((l) => l.startsWith('**Email:**'))).toEqual(['**Email:** ada@example.com']);
    expect(lines.filter((l) => l.startsWith('**Phone:**'))).toEqual(['**Phone:** 06 12 34 56 78']);
  });

  it('refuses a phone that is not a number, line breaks included, without calling Discord', async () => {
    for (const phone of ['abc', '12', '+33 6 12\n34', '1\r\n**Phone:** 2', '1 '.repeat(20) + '1']) {
      const res = await post({ ...valid, phone });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: phone.length > 40 ? 'tooLong' : 'invalidPhone',
      });
    }
    expect(webhookCalls()).toHaveLength(0);
  });

  it('trims a valid phone so a trailing line break cannot add a line', async () => {
    expect((await post({ ...valid, phone: '0612345678\n' })).status).toBe(204);
    const lines = sentContent().split('\n');
    expect(lines.filter((l) => l.includes('Phone'))).toEqual(['**Phone:** 0612345678']);
    expect(lines[lines.indexOf('**Phone:** 0612345678') + 1]).toBe('');
  });

  it('trims a valid email so a line break or tab cannot add a line', async () => {
    for (const email of ['a@b.co\n', '\ta@b.co']) {
      fetchMock.mockClear();
      expect((await post({ ...valid, email })).status).toBe(204);
      const lines = sentContent().split('\n');
      expect(lines.filter((l) => l.includes('Email'))).toEqual(['**Email:** a@b.co']);
      expect(lines[lines.indexOf('**Email:** a@b.co') + 1]).toBe('**Phone:** -');
    }
  });

  it('keeps an email with U+0085 on one line; U+2028 and U+2029 are refused (#157)', async () => {
    expect((await post({ ...valid, email: `a@b.co\u0085**Phone:**07` })).status).toBe(204);
    // Split on every break Discord may render, not only \n.
    let lines = sentContent().split(/[\n\u0085\u2028\u2029]/);
    expect(lines.filter((l) => l.startsWith('**Email:**'))).toEqual([
      '**Email:** a@b.co \\*\\*Phone:\\*\\*07',
    ]);
    expect(lines.filter((l) => l.startsWith('**Phone:**'))).toEqual(['**Phone:** -']);
    // \s already holds U+2028 and U+2029: the email check refuses them, and oneLine would join them.
    for (const sep of ['\u2028', '\u2029']) {
      const res = await post({ ...valid, email: `a@b.co${sep}x` });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalidEmail' });
    }
    expect(webhookCalls()).toHaveLength(1);
    // Same oneLine for the typed name, where the email check does not apply.
    for (const sep of ['\u0085', '\u2028', '\u2029']) {
      fetchMock.mockClear();
      expect((await post({ ...valid, name: `Bob${sep}**Email:** boss@corp.com` })).status).toBe(
        204,
      );
      lines = sentContent().split(/[\n\u0085\u2028\u2029]/);
      expect(lines.filter((l) => l.startsWith('**Name:**'))).toEqual([
        '**Name:** Bob \\*\\*Email:\\*\\* boss@corp.com',
      ]);
      expect(lines.filter((l) => l.startsWith('**Email:**'))).toEqual([
        '**Email:** ada@example.com',
      ]);
    }
  });

  it('drops a U+0085 at either end of the email (#157)', async () => {
    expect((await post({ ...valid, email: '\u0085a@b.co\u0085' })).status).toBe(204);
    const lines = sentContent().split(/[\n\u0085\u2028\u2029]/);
    expect(lines.filter((l) => l.includes('Email'))).toEqual(['**Email:** a@b.co']);
    expect(lines[lines.indexOf('**Email:** a@b.co') + 1]).toBe('**Phone:** -');
  });

  it('escapes Markdown in the email but leaves a plain address as typed (#157)', async () => {
    expect((await post({ ...valid, email: 'a*b_c@x.co' })).status).toBe(204);
    expect(sentContent().split('\n')).toContain('**Email:** a\\*b\\_c@x.co');
    fetchMock.mockClear();
    expect((await post({ ...valid, email: '\\~`|>[]()#@x.co' })).status).toBe(204);
    expect(sentContent().split('\n')).toContain('**Email:** \\\\\\~\\`\\|\\>\\[\\]\\(\\)\\#@x.co');
    fetchMock.mockClear();
    expect((await post({ ...valid, email: 'zoe.test@exemple.fr' })).status).toBe(204);
    expect(sentContent().split('\n')).toContain('**Email:** zoe.test@exemple.fr');
  });

  it('refuses a phone with U+0085 as invalidPhone (#157)', async () => {
    const res = await post({ ...valid, phone: '0612\u0085345678' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalidPhone' });
    expect(webhookCalls()).toHaveLength(0);
  });

  it('shows a dash for an empty email', async () => {
    expect((await post({ ...valid, email: '', phone: '0612345678' })).status).toBe(204);
    expect(sentContent().split('\n')).toContain('**Email:** -');
  });

  it('forwards a valid phone as typed', async () => {
    expect((await post({ ...valid, email: '', phone: '(555) 123-4567' })).status).toBe(204);
    expect(sentContent()).toContain('**Phone:** (555) 123-4567');
  });

  it('signs a message with the Discord account that owns the token, not the typed name', async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        url === 'https://discord.com/api/users/@me'
          ? Response.json({ id: '42', username: 'ada', global_name: 'Ada Lovelace' })
          : new Response(null, { status: 204 }),
      ),
    );
    await post({ ...valid, name: 'Someone Else' }, { authorization: 'Bearer real-token' });
    const content = sentContent();
    expect(content).toContain('**Name:** Ada Lovelace');
    expect(content).toContain('<@42> (@ada, verified)');
    expect(content).not.toContain('Someone Else');
  });

  it('escapes Markdown in a verified Discord name (#157)', async () => {
    for (const [globalName, username, shown] of [
      ['*Ada* _L_', 'ada', '\\*Ada\\* \\_L\\_'],
      [null, '__ada__', '\\_\\_ada\\_\\_'],
    ] as const) {
      fetchMock
        .mockReset()
        .mockImplementation((url: string) =>
          Promise.resolve(
            url === 'https://discord.com/api/users/@me'
              ? Response.json({ id: '42', username, global_name: globalName })
              : new Response(null, { status: 204 }),
          ),
        );
      await post(valid, { authorization: 'Bearer real-token' });
      expect(sentContent().split('\n')).toContain(`**Name:** ${shown}`);
    }
  });

  it('treats a token Discord refuses as not signed in', async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(new Response(null, { status: url.includes('@me') ? 401 : 204 })),
    );
    const res = await post(valid, { authorization: 'Bearer expired' });
    expect(res.status).toBe(204);
    expect(sentContent()).toContain('**Name:** Ada');
    expect(sentContent()).toContain('name not verified');
  });

  it('refuses the sixth message from one IP within the window', async () => {
    for (let i = 0; i < CONTACT_RATE.limit; i++) expect((await post(valid)).status).toBe(204);
    const res = await post(valid);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'tooManyRequests' });
    expect(res.headers.get('retry-after')).toBe('600');
    expect(webhookCalls()).toHaveLength(CONTACT_RATE.limit);
    // Another visitor is not affected.
    expect((await post(valid, { 'x-real-ip': '198.51.100.1' })).status).toBe(204);
  });

  it('does not count refused or honeypot requests against the limit', async () => {
    for (let i = 0; i <= CONTACT_RATE.limit; i++) {
      expect((await post({ ...valid, email: 'not-an-email' })).status).toBe(400);
    }
    expect((await post(null)).status).toBe(400);
    expect((await post({ ...valid, website: 'http://spam.example' })).status).toBe(204);
    expect(webhookCalls()).toHaveLength(0);
    expect((await post(valid)).status).toBe(204);
    expect(webhookCalls()).toHaveLength(1);
  });

  it('uses the shared Upstash count when it is configured', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.test');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'token');
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        url === 'https://redis.test/pipeline'
          ? Response.json([{ result: CONTACT_RATE.limit + 1 }, { result: 0 }])
          : new Response(null, { status: 204 }),
      ),
    );
    expect((await post(valid)).status).toBe(429);
    expect(webhookCalls()).toHaveLength(0);
  });

  it('rejects invalid input without calling Discord', async () => {
    const res = await post({ ...valid, email: '', phone: '' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'missingContact' });
    expect(webhookCalls()).toHaveLength(0);
  });

  it('writes the subject on its own line, from the server labels', async () => {
    expect((await post({ ...valid, subject: 'mission' })).status).toBe(204);
    const lines = sentContent().split('\n');
    expect(lines).toContain('**Subject:** Freelance project');
    expect(lines.indexOf('**Subject:** Freelance project')).toBeLessThan(
      lines.indexOf('Hi @everyone'),
    );
  });

  it('sends no subject line without a subject', async () => {
    for (const subject of [undefined, '', null]) {
      fetchMock.mockClear();
      expect((await post({ ...valid, subject })).status).toBe(204);
      expect(sentContent()).not.toContain('**Subject:**');
    }
  });

  it('refuses a subject outside the list without calling Discord', async () => {
    for (const subject of ['Hello\n**Email:** boss@corp.com', 'Job offer', 'toString', 42, {}]) {
      const res = await post({ ...valid, subject });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalidSubject' });
    }
    expect(webhookCalls()).toHaveLength(0);
  });

  it("applies the 1500 limit to the message alone and stays under Discord's 2000", async () => {
    const longest = {
      name: 'n'.repeat(100),
      email: `${'e'.repeat(190)}@email.com`,
      // 40 characters, the longest phone allowed, still a valid number (13 digits).
      phone: `${'(1) '.repeat(9)}1234`,
      message: 'm'.repeat(1500),
      subject: 'mission',
    };
    expect((await post(longest)).status).toBe(204);
    expect(sentContent().length).toBeLessThanOrEqual(2000);
    expect((await post({ ...longest, message: 'm'.repeat(1501) })).status).toBe(400);
  });

  it('refuses with tooLong, before allow() and Discord, a message escaping pushes past 2000 (#157)', async () => {
    const worst = {
      name: '*'.repeat(100),
      email: `${'*'.repeat(195)}@x.co`,
      phone: `${'(1) '.repeat(9)}1234`,
      message: 'm'.repeat(1500),
      subject: 'mission',
    };
    for (let i = 0; i <= CONTACT_RATE.limit; i++) {
      const res = await post(worst);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'tooLong' });
    }
    expect(fetchMock).not.toHaveBeenCalled();
    // The quota is untouched.
    expect((await post(valid)).status).toBe(204);
  });

  it('refuses with tooLong a verified Discord name that pushes past 2000 (#157)', async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        url === 'https://discord.com/api/users/@me'
          ? Response.json({ id: '42', username: 'ada', global_name: '*'.repeat(300) })
          : new Response(null, { status: 204 }),
      ),
    );
    const res = await post(
      { ...valid, message: 'm'.repeat(1500) },
      { authorization: 'Bearer real-token' },
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'tooLong' });
    expect(webhookCalls()).toHaveLength(0);
  });

  it('rejects a body that is not a JSON object', async () => {
    expect((await post(null)).status).toBe(400);
    expect((await post(42)).status).toBe(400);
  });

  it('silently drops bot submissions that fill the honeypot', async () => {
    const res = await post({ ...valid, website: 'http://spam.example' });
    expect(res.status).toBe(204);
    expect(webhookCalls()).toHaveLength(0);
  });

  it('reports a Discord failure as 502', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 404 }));
    expect((await post(valid)).status).toBe(502);
  });

  it('gives up on a webhook that never answers with 502', async () => {
    // Node's AbortSignal.timeout ignores fake timers: hand out signals the test fires itself.
    const timeouts = new Map<number, AbortController>();
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const controller = new AbortController();
      timeouts.set(ms, controller);
      return controller.signal;
    });
    // Like fetch: settles only when its signal aborts.
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            reject(new DOMException('timed out', 'TimeoutError'));
          });
        }),
    );
    const res = post(valid);
    await vi.waitFor(() => {
      expect(timeouts.has(8000)).toBe(true);
    });
    timeouts.get(8000)?.abort();
    expect((await res).status).toBe(502);
    vi.restoreAllMocks();
  });

  it('fails closed when the webhook is not configured', async () => {
    vi.stubEnv('DISCORD_WEBHOOK_URL', '');
    expect((await post(valid)).status).toBe(500);
  });
});
