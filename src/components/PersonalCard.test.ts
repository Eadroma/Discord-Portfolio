import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import PersonalCard from './PersonalCard';

// No i18n init: t() returns the key, enough to find the presence label.
const render = (presence?: 'online' | 'idle') =>
  renderToStaticMarkup(
    createElement(MemoryRouter, null, createElement(PersonalCard, { presence })),
  );

describe('PersonalCard presence', () => {
  it('shows neither dot nor bubble without a real status', () => {
    const html = render();
    expect(html).not.toContain('bg-online');
    expect(html).not.toContain('bg-idle');
    expect(html).not.toContain('profileHeader.online');
    expect(html).not.toContain('profileHeader.statusSlot');
  });

  it('shows the dot and the bubble for a real status', () => {
    const html = render('idle');
    expect(html.match(/bg-idle/g)).toHaveLength(2);
    expect(html).toContain('profileHeader.idle');
    expect(html).not.toContain('profileHeader.online');
  });
});
