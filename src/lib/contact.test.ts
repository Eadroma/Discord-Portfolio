import { describe, expect, it } from 'vitest';
import {
  isContactSubject,
  isPhone,
  MAILTO_MAX,
  mailtoLink,
  mailtoTruncates,
  validateContact,
} from './contact';

const ok = { name: 'Ada', email: 'ada@example.com', phone: '', message: 'Hello' };

describe('validateContact', () => {
  it('accepts a name, one way to reply and a message', () => {
    expect(validateContact(ok)).toBeNull();
    expect(validateContact({ ...ok, email: '', phone: '+33 6 00 00 00 00' })).toBeNull();
  });

  it('rejects a message with no way to reply', () => {
    expect(validateContact({ ...ok, email: '', phone: '  ' })).toBe('missingContact');
  });

  it('rejects blank name or message', () => {
    expect(validateContact({ ...ok, name: ' ' })).toBe('missingName');
    expect(validateContact({ ...ok, message: '' })).toBe('missingMessage');
  });

  it('rejects a malformed email and over-long fields', () => {
    expect(validateContact({ ...ok, email: 'ada@' })).toBe('invalidEmail');
    expect(validateContact({ ...ok, message: 'x'.repeat(1501) })).toBe('tooLong');
  });

  it('accepts common phone formats', () => {
    for (const phone of ['+33 6 12 34 56 78', '06.12.34.56.78', '(555) 123-4567']) {
      expect(validateContact({ ...ok, email: '', phone })).toBeNull();
      expect(isPhone(phone)).toBe(true);
    }
  });

  it('accepts a pasted phone with no-break spaces between the groups', () => {
    for (const space of ['\u00a0', '\u202f']) {
      expect(isPhone(['06', '12', '34', '56', '78'].join(space))).toBe(true);
    }
  });

  it('rejects a phone that is not a number, even with an email given', () => {
    for (const phone of ['abc', '12', '+33 6 12\n34', '+33 6 <b>12</b>', '1234567890123456']) {
      expect(validateContact({ ...ok, phone })).toBe('invalidPhone');
      expect(validateContact({ ...ok, email: '', phone })).toBe('invalidPhone');
    }
  });

  it('keeps tooLong for a phone over 40 characters', () => {
    expect('1 '.repeat(20) + '1').toHaveLength(41);
    expect(validateContact({ ...ok, phone: '1 '.repeat(20) + '1' })).toBe('tooLong');
    expect(validateContact({ ...ok, phone: '1'.repeat(41) })).toBe('tooLong');
  });
});

describe('mailtoTruncates', () => {
  const subject = 'Contact portfolio : Ada';

  it('flags a full-length message, ASCII prose or accented', () => {
    // Spaces and punctuation take 3 characters once encoded, as real text does.
    const prose = 'Hello, I saw your portfolio. '.repeat(60).slice(0, 1500);
    expect(prose).toHaveLength(1500);
    expect(mailtoTruncates('me@example.com', subject, prose)).toBe(true);
    expect(mailtoTruncates('me@example.com', subject, 'é'.repeat(1500))).toBe(true);
  });

  it('does not flag a short message', () => {
    expect(mailtoTruncates('me@example.com', subject, 'Hello, I have a job offer for you.')).toBe(
      false,
    );
  });

  it('agrees with mailtoLink at the limit', () => {
    for (const length of [1000, 1700, 1750, 1760, 1800]) {
      const message = 'a'.repeat(length);
      const cut = mailtoLink('me@example.com', subject, message).endsWith(encodeURIComponent('…'));
      expect(mailtoTruncates('me@example.com', subject, message), String(length)).toBe(cut);
    }
  });
});

describe('mailtoLink', () => {
  const parts = (link: string) => {
    const url = new URL(link);
    return {
      to: url.pathname,
      subject: url.searchParams.get('subject'),
      body: url.searchParams.get('body'),
    };
  };

  it('fills in the subject and keeps a short message intact', () => {
    const link = mailtoLink('me@example.com', 'Contact portfolio : Ada', 'Hello');
    expect(link).toBe('mailto:me@example.com?subject=Contact%20portfolio%20%3A%20Ada&body=Hello');
  });

  it('encodes accents and line breaks so they come back unchanged', () => {
    const message = 'Bonjour Saif,\n\nÉtude d’un projet & café ? 100 % sûr.\r\nÀ bientôt';
    const link = mailtoLink('me@example.com', 'Contact portfolio : Zoé', message);
    expect(link).toContain('%0A');
    expect(link).not.toMatch(/[\sé]/);
    expect(parts(link)).toEqual({
      to: 'me@example.com',
      subject: 'Contact portfolio : Zoé',
      body: message,
    });
  });

  it('cuts a long accented message to fit and ends it with an ellipsis', () => {
    const message = 'é'.repeat(1500);
    const link = mailtoLink('me@example.com', 'Contact portfolio : Ada', message);
    expect(link.length).toBeLessThanOrEqual(MAILTO_MAX);
    expect(link.endsWith(encodeURIComponent('…'))).toBe(true);
    const { body } = parts(link);
    expect(body).toMatch(/^é+…$/);
    // As long as it can be: one more character would not fit.
    const kept = Array.from(body ?? '').length - 1;
    const longer = link.replace(
      /&body=.*/,
      `&body=${encodeURIComponent(`${'é'.repeat(kept + 1)}…`)}`,
    );
    expect(longer.length).toBeGreaterThan(MAILTO_MAX);
  });

  it('encodes "?", "&" and "#" in the address so they do not break the link', () => {
    const link = mailtoLink('a?b&c#d@exemple.fr', 'Hi', 'Hello');
    expect(link).toBe('mailto:a%3Fb%26c%23d@exemple.fr?subject=Hi&body=Hello');
    expect(parts(link)).toEqual({ to: 'a%3Fb%26c%23d@exemple.fr', subject: 'Hi', body: 'Hello' });
    expect(decodeURIComponent(parts(link).to)).toBe('a?b&c#d@exemple.fr');
  });

  it('never splits an emoji when cutting', () => {
    const link = mailtoLink('me@example.com', 'Hi', '👋'.repeat(600));
    expect(parts(link).body).toMatch(/^(👋)+…$/u);
  });
});

describe('isContactSubject', () => {
  it('accepts only the listed keys', () => {
    expect(isContactSubject('job')).toBe(true);
    expect(isContactSubject('mission')).toBe(true);
    expect(isContactSubject('hello')).toBe(true);
    for (const value of ['', 'Job', 'job ', 'toString', '__proto__', 42, null, undefined, {}]) {
      expect(isContactSubject(value), JSON.stringify(value)).toBe(false);
    }
  });
});
