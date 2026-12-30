// @vitest-environment jsdom
// The magic rules as an open book, as a person reads it (specs/magic-tab.md, MGT13; mgt-39, mgt-45; page 104, frames
// 104-G1, G2, Q18, Q19; seam B). Invented packs only (hard rule 2): the Saltmere setting and the Fen zine.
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
          sections: [
            { heading: 'Arcane magic', castingTypes: ['arcane'] },
            { heading: 'Turning the restless', castingTypes: ['divine'] },
          ],
          text: {
            blocks: [
              { h: 'Casting spells' },
              { p: 'A caster speaks and gestures.' },
              // No words of its own: it opens at its first sub-heading (#1453).
              { h: 'Arcane magic' },
              { h: 'Memorising spells', sub: true },
              { lead: 'Rest and time', text: 'A caster memorises after a night of sleep.' },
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
const LISTS = { sections: [{ id: 'spell-list|fen', title: 'Fen spells' }], page: (id: string) => <p>The page of {id}.</p> };

/** A tablet's window: two pages from 700 px. */
function tablet() {
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    const matches = (!min || 1180 >= Number(min[1])) && (!max || 1180 <= Number(max[1])) && Boolean(min || max);
    return { matches, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false };
  }) as typeof window.matchMedia;
}

const titles = () => within(screen.getByRole('navigation', { name: 'Contents' })).getAllByRole('button').map((b) => b.textContent);
const article = (name: string) => screen.getByRole('article', { name });

afterEach(() => {
  cleanup();
  delete (window as { matchMedia?: unknown }).matchMedia;
});

describe('Magic rules, two pages (104-G1, G2)', () => {
  // Purpose: the setting's sections come first, then the spell lists, then the zine's under its own name (#1286), and
  // the caster's own first section is open beside them with its source line.
  it('the contents in order, and the caster’s own section open beside them', () => {
    tablet();
    render(<MagicRulesSheet chapter={CHAPTER} castingType="divine" lists={LISTS} onClose={() => {}} />);
    expect(titles()).toEqual(['Casting spells', 'Turning the restless', 'Fen spells', 'Casting options']);
    expect(within(screen.getByRole('list', { name: 'Spell lists' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Fen spells']);
    expect(within(screen.getByRole('list', { name: 'The Fen zine' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Casting options']);
    const open = article('Turning the restless');
    expect(open.textContent).toContain('A warden raises the lantern.');
    expect(open.textContent).toContain('Saltmere, p. 6');
    expect(screen.getByRole('button', { name: 'Turning the restless' }).getAttribute('aria-current')).toBe('true');
  });

  // Purpose: a section marked for the other kind of caster does not show, nor its sub-headings; an unmarked one shows
  // to all; a class with no kind reads every section.
  it('shows each kind of caster its own sections', () => {
    tablet();
    const { rerender } = render(<MagicRulesSheet chapter={CHAPTER} castingType="arcane" onClose={() => {}} />);
    expect(titles()).toEqual(['Casting spells', 'Arcane magic', 'Memorising spells', 'Casting options']);
    rerender(<MagicRulesSheet chapter={CHAPTER} onClose={() => {}} />);
    expect(titles()).toEqual(['Casting spells', 'Arcane magic', 'Memorising spells', 'Turning the restless', 'Casting options']);
  });

  // Purpose (#1453): a heading with no words of its own opens its first sub-heading, never a blank page.
  it('a heading with no words opens at its first sub-heading', async () => {
    tablet();
    const user = userEvent.setup();
    render(<MagicRulesSheet chapter={CHAPTER} castingType="arcane" at={chapterSection(CHAPTER, 'casting')} onClose={() => {}} />);
    expect(article('Casting spells')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Arcane magic' }));
    expect(article('Memorising spells').textContent).toContain('A caster memorises after a night of sleep.');
    expect(screen.getByRole('button', { name: 'Memorising spells' }).getAttribute('aria-current')).toBe('true');
  });

  // Purpose: a section named by the caller is the one open; a tap opens another, and a list draws the caller's page.
  it('opens at a named section, and the contents change it', async () => {
    tablet();
    const user = userEvent.setup();
    render(<MagicRulesSheet chapter={CHAPTER} lists={LISTS} at={chapterSection(CHAPTER, 'turning')} onClose={() => {}} />);
    expect(article('Turning the restless')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Fen spells' }));
    expect(article('Fen spells').textContent).toContain('The page of spell-list|fen.');
    expect(screen.queryByRole('article', { name: 'Turning the restless' })).toBeNull();
  });

  // Purpose: with nothing the character may use there is no "Spell lists" part (mgt-45).
  it('no lists: no Spell lists part', () => {
    tablet();
    render(<MagicRulesSheet chapter={CHAPTER} lists={{ ...LISTS, sections: [] }} onClose={() => {}} />);
    expect(screen.queryByText('Spell lists')).toBeNull();
  });

  // Purpose: ✕ closes the book.
  it('✕ closes it', async () => {
    tablet();
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<MagicRulesSheet chapter={CHAPTER} onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  // Purpose: with no magic rules and no lists the book says so, never an empty frame.
  it('no magic rules: says so', () => {
    render(<MagicRulesSheet chapter={[]} onClose={() => {}} />);
    expect(screen.getByRole('dialog', { name: 'Magic rules' }).textContent).toContain('Your setting has no magic rules to read here.');
  });
});

describe('Magic rules on a phone (104-Q18, Q19)', () => {
  // Purpose: the sections come first; one opens in their place, "Back to Spells" returns, and the focus goes to the way
  // back and then to the section that was read, never lost with the button that went away.
  it('the sections first, then one with a way back, the focus kept', async () => {
    const user = userEvent.setup();
    render(<MagicRulesSheet chapter={CHAPTER} onClose={() => {}} />);
    expect(screen.queryByRole('article')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Casting spells' }));
    expect(article('Casting spells').textContent).toContain('A caster speaks and gestures.');
    expect(screen.queryByRole('navigation', { name: 'Contents' })).toBeNull();
    const back = screen.getByRole('button', { name: 'Back to Spells' });
    expect(document.activeElement).toBe(back);
    await user.click(back);
    expect(screen.getByRole('navigation', { name: 'Contents' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Casting spells' }));
  });

  // Purpose: a phone opened at a section shows it at once.
  it('opened at a section', () => {
    render(<MagicRulesSheet chapter={CHAPTER} at={chapterSection(CHAPTER, 'casting')} onClose={() => {}} />);
    expect(article('Casting spells')).toBeTruthy();
  });
});
