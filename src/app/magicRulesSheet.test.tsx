// @vitest-environment jsdom
// The Magic rules sheet as a person reads it (loop 9a, spec magic-tab-read-and-cast, seam B; mt-9, mt-37; frame
// 84-G1). Invented packs only (hard rule 2): the Saltmere setting and the Fen zine.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chapterSection, magicChapter } from '../modules/characters/magicChapter.ts';
import { MagicRulesSheet } from './MagicRulesSheet.tsx';

const SETTING = { packId: 'saltmere', name: 'Saltmere Fen', shortName: 'Saltmere', kind: 'setting' as const };
const ZINE = { packId: 'fen-zine', name: 'The Fen zine', shortName: 'Zine', kind: 'homebrew' as const };
const CHAPTER = magicChapter(
  [ZINE, SETTING],
  [
    {
      packId: 'saltmere',
      kind: 'rulesSet',
      data: {
        magic: {
          source: 'p. 6',
          text: {
            blocks: [
              { h: 'Memorising spells' },
              { lead: 'Rest and time', text: 'A caster memorises after a night of sleep.' },
              { h: 'Casting spells' },
              { p: 'A caster speaks and gestures.' },
              { h: 'Turning the restless' },
              { p: 'A warden raises the lantern.' },
            ],
          },
        },
      },
    },
    { packId: 'fen-zine', kind: 'rulesSet', data: { magic: { text: { blocks: [{ h: 'Casting options' }, { p: 'Cast from a scroll.' }] } } } },
  ],
);

/** A tablet's window: two columns from 700 px. */
function tablet() {
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    const matches = (!min || 1180 >= Number(min[1])) && (!max || 1180 <= Number(max[1])) && Boolean(min || max);
    return { matches, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false };
  }) as typeof window.matchMedia;
}

afterEach(() => {
  cleanup();
  delete (window as { matchMedia?: unknown }).matchMedia;
});

describe('Magic rules (84-G1)', () => {
  // Purpose: on a tablet the contents list every heading, the setting's under "Your setting" first and the zine's
  // under its own name, and the first section is open beside them, word for word with its source line.
  it('the contents, the setting first, and the first section open beside them', () => {
    tablet();
    render(<MagicRulesSheet chapter={CHAPTER} onClose={() => {}} />);
    const sheet = screen.getByRole('dialog', { name: 'Magic rules' });
    const contents = within(sheet).getByRole('navigation', { name: 'Contents' });
    expect(within(contents).getAllByText(/^(Your setting|The Fen zine)$/).map((el) => el.textContent)).toEqual(['Your setting', 'The Fen zine']);
    expect(within(contents).getAllByRole('button').map((b) => b.textContent)).toEqual(['Memorising spells', 'Casting spells', 'Turning the restless', 'Casting options']);
    const open = within(sheet).getByRole('article', { name: 'Memorising spells' });
    expect(open.textContent).toContain('Rest and time. A caster memorises after a night of sleep.');
    expect(open.textContent).toContain('From your setting: Saltmere, p. 6');
    expect(within(contents).getByRole('button', { name: 'Memorising spells' }).getAttribute('aria-current')).toBe('true');
  });

  // Purpose: a tile opens the sheet at its section (Turn the undead at turning), and a tap in the contents opens another.
  it('opens at a named section, and the contents change it', async () => {
    tablet();
    const user = userEvent.setup();
    render(<MagicRulesSheet chapter={CHAPTER} at={chapterSection(CHAPTER, 'turning')} onClose={() => {}} />);
    expect(screen.getByRole('article', { name: 'Turning the restless' }).textContent).toContain('A warden raises the lantern.');
    await user.click(screen.getByRole('button', { name: 'Casting options' }));
    expect(screen.getByRole('article', { name: 'Casting options' }).textContent).toContain('Cast from a scroll.');
    expect(screen.queryByRole('article', { name: 'Turning the restless' })).toBeNull();
  });

  // Purpose: on a phone the contents come first; a section opens over them, and "Back to Contents" returns.
  it('on a phone, the contents first, then a section with a way back', async () => {
    const user = userEvent.setup();
    render(<MagicRulesSheet chapter={CHAPTER} onClose={() => {}} />);
    expect(screen.queryByRole('article')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Casting spells' }));
    expect(screen.getByRole('article', { name: 'Casting spells' }).textContent).toContain('A caster speaks and gestures.');
    expect(screen.queryByRole('navigation', { name: 'Contents' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Back to Contents' }));
    expect(screen.getByRole('navigation', { name: 'Contents' })).toBeTruthy();
  });

  // Purpose: a phone opened at a section shows it at once.
  it('on a phone, opened at a section', () => {
    render(<MagicRulesSheet chapter={CHAPTER} at={chapterSection(CHAPTER, 'casting')} onClose={() => {}} />);
    expect(screen.getByRole('article', { name: 'Casting spells' })).toBeTruthy();
  });

  // Purpose: a plain ✕ closes it (mt-37), and it is the sheet's only way out besides Escape.
  it('✕ closes it', async () => {
    tablet();
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<MagicRulesSheet chapter={CHAPTER} onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  // Purpose: with no magic rules in any pack the sheet says so, never an empty frame.
  it('no magic rules: says so', () => {
    render(<MagicRulesSheet chapter={[]} onClose={() => {}} />);
    expect(screen.getByRole('dialog', { name: 'Magic rules' }).textContent).toContain('Your setting has no magic rules to read here.');
  });
});
