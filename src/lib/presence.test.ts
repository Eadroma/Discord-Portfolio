import { describe, expect, it } from 'vitest';
import { parsePresence, presenceUrl } from './presence';

// Trimmed real Lanyard response, with a game, Spotify and VS Code running.
const lanyard = {
  success: true,
  data: {
    discord_status: 'online',
    discord_user: { id: '94490510688792576', username: 'someone', global_name: 'Someone' },
    active_on_discord_desktop: true,
    listening_to_spotify: true,
    spotify: { song: 'Song', artist: 'Artist', album: 'Album', track_id: 'abc' },
    activities: [
      { type: 4, name: 'Custom Status', state: 'Do not read this' },
      { type: 0, name: 'Some Game', details: 'In a match' },
      { type: 2, name: 'Spotify', details: 'Song', state: 'Artist' },
      { type: 0, name: 'Visual Studio Code', details: 'Editing secret.ts' },
    ],
  },
};

describe('parsePresence', () => {
  it('keeps only the status of a response full of activities', () => {
    const status = parsePresence(lanyard);
    expect(status).toBe('online');
    expect(typeof status).toBe('string');
  });

  it('accepts the four known statuses', () => {
    for (const s of ['online', 'idle', 'dnd', 'offline'] as const) {
      expect(parsePresence({ success: true, data: { discord_status: s } })).toBe(s);
    }
  });

  it('reads an unknown or missing status as offline', () => {
    expect(parsePresence({ success: true, data: { discord_status: 'invisible' } })).toBe('offline');
    expect(parsePresence({ success: true, data: { discord_status: 3 } })).toBe('offline');
    expect(parsePresence({ success: true, data: {} })).toBe('offline');
  });

  it('gives null for a failed or unreadable response', () => {
    expect(parsePresence({ success: false, error: { code: 'user_not_monitored' } })).toBeNull();
    expect(parsePresence({ success: true, data: null })).toBeNull();
    expect(parsePresence(null)).toBeNull();
    expect(parsePresence('online')).toBeNull();
  });
});

describe('presenceUrl', () => {
  it('builds the url for a numeric id', () => {
    expect(presenceUrl('94490510688792576')).toBe(
      'https://api.lanyard.rest/v1/users/94490510688792576',
    );
  });

  it('refuses anything else', () => {
    for (const id of [
      undefined,
      '',
      '123',
      '9449051068879257a',
      '94490510688792576/../x',
      ' 94490510688792576',
    ]) {
      expect(presenceUrl(id)).toBeNull();
    }
  });
});
