// @vitest-environment jsdom
// The spell lists in the open book (specs/magic-tab.md, MGT13; mgt-45; page 104, frame 104-G3; seam B). Invented packs,
// lists and spells only (hard rule 2): Wenna Rook, an arcane caster of the Fen Almanac with the Salt Zine attached.
// Each test's purpose is written over it.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { magicChapter } from '../modules/characters/magicChapter.ts';
import type { CharacterPlay } from '../modules/characters/playState.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { SpellcastingBook } from './SpellcastingBook.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

/** A tablet's window: two pages from 700 px. */
beforeEach(() => {
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    const matches = (!min || 1180 >= Number(min[1])) && (!max || 1180 <= Number(max[1])) && Boolean(min || max);
    return { matches, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false };
  }) as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  delete (window as { matchMedia?: unknown }).matchMedia;
});

const entry = (kind: string, packId: string, id: string, name: string, data: Record<string, unknown> = {}) => ({ kind, packId, packEntryId: id, name, data: { id, name, ...data } });

const ALL = [
  entry('spell', 'almanac', 'glimmer', 'Glimmer', { range: '30 ft', duration: { value: 5, unit: 'turn' }, notes: 'A small cold light.' }),
  entry('spell', 'almanac', 'reed-whisper', 'Reed whisper', { range: 'touch', duration: 'instant' }),
  entry('spell', 'almanac', 'ward-of-the-fen', 'Ward of the fen', { range: { 'fen-list': 'the caster', 'lamp-list': '10 ft' } }),
  entry('spell', 'almanac', 'murmur-of-moths', 'Murmur of moths', { range: '60 ft' }),
  entry('spell', 'almanac', 'mend-wounds', 'Mend wounds', { range: 'touch' }),
  entry('spell', 'salt-zine', 'salt-circle', 'Salt circle', { range: '10 ft', lists: { 'fen-list': 1 } }),
  entry('spellList', 'almanac', 'lamp-list', 'Divine spells', { levels: [{ level: 1, spells: ['mend-wounds'] }, { level: 2, spells: ['ward-of-the-fen'] }] }),
  entry('spellList', 'almanac', 'fen-list', 'Arcane spells', {
    source: 'p. 40',
    levelNames: { '2': { one: 'deep spell', many: 'deep spells' } },
    levels: [
      { level: 1, spells: ['glimmer', 'reed-whisper', 'ward-of-the-fen'] },
      { level: 2, spells: ['murmur-of-moths'] },
    ],
  }),
];
/** A spell of both lists that each list writes in its own words. */
const byList = (fen: unknown, lamp: unknown) => ({ 'fen-list': fen, 'lamp-list': lamp });

const setting = (all: unknown[] = ALL) =>
  ({
    packs: [
      { packId: 'almanac', name: 'The Fen Almanac', shortName: 'Fen Almanac' },
      { packId: 'salt-zine', name: 'The Salt Zine', shortName: 'Salt Zine' },
    ],
    all,
    rulesSets: [],
  }) as unknown as CampaignSetting;

const CHAPTER = magicChapter(
  [{ packId: 'almanac', name: 'The Fen Almanac', shortName: 'Fen Almanac', kind: 'setting' }],
  [{ packId: 'almanac', kind: 'rulesSet', data: { magic: { sections: [{ heading: 'Praying', castingTypes: ['divine'] }], text: { blocks: [{ h: 'Casting spells' }, { p: 'Speak aloud.' }, { h: 'Praying' }, { p: 'Kneel at dawn.' }] } } } }],
);

const MAGE = { id: 'fen-mage', spellcasting: { listId: 'fen-list', castingType: 'arcane' } };
const PLAY: CharacterPlay = { pins: [], prepared: [], usesSpent: {}, acOverride: null, formId: null, chosen: null, spellsCast: {}, restedOnce: true };
const USER: CurrentUser = { id: 'sam', roles: { camp: 'player' } };

function open({ all, book = ['glimmer', 'mend-wounds'], klass = MAGE as Record<string, unknown>, ready = ['glimmer'], list = null as string | null, chapter = CHAPTER }: { all?: unknown[]; book?: string[]; klass?: Record<string, unknown>; ready?: string[]; list?: string | null; chapter?: typeof CHAPTER } = {}) {
  const onClose = vi.fn();
  render(
    <ToastHost>
      <SpellcastingBook
        db={{} as Db}
        user={USER}
        character={{ id: 'wenna', campaignId: 'camp', name: 'Wenna Rook', level: 5, classRef: 'fen-mage', creation: {}, spellBook: book } as unknown as MyCharacter}
        setting={setting(all)}
        figures={{ klass, race: null }}
        play={PLAY}
        chapter={chapter}
        ready={ready}
        at={null}
        onChanged={() => undefined}
        onClose={onClose}
      />
    </ToastHost>,
  );
  const sheet = within(screen.getByRole('dialog', { name: 'Spellcasting' }));
  if (list) fireEvent.click(sheet.getByRole('button', { name: list }));
  return { user: userEvent.setup(), sheet, onClose };
}

const page = () => screen.getByRole('article');
/** The open page's bands, each with its names and their small lines. */
const bands = () =>
  [...page().querySelectorAll('h4')].map((band) => ({
    band: band.textContent,
    names: within(band.parentElement!).getAllByRole('button').map((b) => [b.getAttribute('aria-label'), document.getElementById(b.getAttribute('aria-describedby') ?? '')?.textContent ?? '']),
  }));
const listNames = () => within(screen.getByRole('list', { name: 'Spell lists' })).getAllByRole('button').map((b) => b.textContent);

describe('the spell lists of the open book (104-G3)', () => {
  // Purpose: the caster's own list has a band for each level in the list's own words for it, each name with its duration
  // and range, then the list's source.
  it('the caster’s own list, a band for each level', () => {
    open({ list: 'Arcane spells' });
    expect(page().querySelector('h3')!.textContent).toBe('Arcane spells');
    expect(bands()).toEqual([
      {
        band: 'Level 1',
        names: [
          ['Glimmer', '5 turns, 30 ft'],
          ['Reed whisper', 'instant, touch'],
          ['Ward of the fen', 'the caster'],
          ['Salt circle', '10 ft'],
        ],
      },
      { band: 'Deep spells', names: [['Murmur of moths', '60 ft']] },
    ]);
    expect(page().textContent).toContain('Fen Almanac, p. 40');
  });

  // Purpose (mgt-45): the part has only the lists the character may use: its class's, then one that alone explains a
  // spell it holds; a list it has nothing from is not there, and the rules for the other kind of caster are not either.
  it('has only the lists the character may use', () => {
    open({ all: [...ALL, entry('spellList', 'almanac', 'moss-list', 'Moss knacks', { levels: [{ level: 1, spells: ['murmur-of-moths'] }] })] });
    expect(listNames()).toEqual(['Arcane spells', 'Divine spells']);
    expect(screen.getByRole('button', { name: 'Casting spells' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Praying' })).toBeNull();
  });

  // Purpose: a mage with a spell that the priests' list has too does not get the priests' list.
  it('leaves out another caster’s list that only shares a spell', () => {
    open({ book: ['glimmer', 'ward-of-the-fen'] });
    expect(listNames()).toEqual(['Arcane spells']);
  });

  // Purpose (cl-4): while the class offers a choice of lists and none is picked, each offered one shows.
  it('shows each list the class offers while none is picked', () => {
    open({
      book: [],
      ready: [],
      klass: { id: 'fen-mage', spellcasting: { listId: ['lamp-list', 'fen-list'], castingType: 'arcane' } },
      all: [...ALL, entry('class', 'almanac', 'fen-mage', 'Fen mage', { spellcasting: { listId: ['lamp-list', 'fen-list'] } })],
    });
    expect(listNames()).toEqual(['Divine spells', 'Arcane spells']);
  });

  // Purpose: with no list it may use there is no Spell lists part, and the book has the rules alone.
  it('no list: the rules alone', () => {
    open({ all: [entry('spell', 'almanac', 'glimmer', 'Glimmer')] });
    expect(screen.queryByText('Spell lists')).toBeNull();
    expect(page().textContent).toContain('Speak aloud.');
  });

  // Purpose (#2141): the Spellcasting tile opens one book at the caster's rules, with the lists beside them.
  it('opens at the rules, with the lists beside them', () => {
    open();
    expect(page().textContent).toContain('Speak aloud.');
    expect(listNames()).toEqual(['Arcane spells', 'Divine spells']);
  });

  // Purpose (MGT5, #2132): from a list a spell is only to read. Glimmer is ready today, and still has no embers, no
  // count in its spoken name and no Cast; closing it leaves the book open at its page.
  it('opens the spell’s pop-up from a name, with no embers and no Cast, a ready spell too', async () => {
    const { user, sheet } = open({ list: 'Arcane spells' });
    await user.click(sheet.getByRole('button', { name: 'Glimmer' }));
    const dialog = await screen.findByRole('dialog', { name: 'Glimmer' });
    const spell = within(dialog);
    expect([...dialog.querySelectorAll('.cast-sheet__fact')].map((l) => l.textContent)).toEqual(['Duration 5 turns', 'Range 30 ft']);
    expect(dialog.querySelector('.embers')).toBeNull();
    expect(spell.queryByRole('button', { name: /^Cast/ })).toBeNull();
    await user.click(spell.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Glimmer' })).toBeNull();
    expect(page().querySelector('h3')!.textContent).toBe('Arcane spells');
  });

  // Purpose (#1503, MGT5): a spell that two lists write differently has, in each list, that list's range and duration
  // under its name, and opens with that list's words: its text, and its reversed form with its own words (#1293).
  it('shows and opens a spell with the words of the list it was tapped in', async () => {
    const stillWaters = entry('spell', 'almanac', 'still-waters', 'Still waters', {
      lists: byList(1, 1),
      range: byList('30 ft', 'touch'),
      duration: byList({ value: 2, unit: 'turn' }, { value: 3, unit: 'hour' }),
      notes: byList('A pool lies flat as slate.', 'A fevered sleeper grows calm.'),
      reversible: byList(false, true),
      reversed: byList({}, { name: 'Troubled sleep', range: '10 ft', text: 'The sleeper wakes weeping.' }),
    });
    const { user, sheet } = open({ all: [...ALL, stillWaters] });
    const wordsFrom = async (list: string) => {
      await user.click(sheet.getByRole('button', { name: list }));
      const line = bands()[0]!.names.find(([name]) => name === 'Still waters')![1];
      await user.click(sheet.getByRole('button', { name: 'Still waters' }));
      const dialog = await screen.findByRole('dialog', { name: 'Still waters' });
      const words = dialog.textContent ?? '';
      await user.click(within(dialog).getByRole('button', { name: 'Close' }));
      return { line, words };
    };
    const arcane = await wordsFrom('Arcane spells');
    expect(arcane.line).toBe('2 turns, 30 ft');
    for (const words of ['Duration 2 turns', 'Range 30 ft', 'A pool lies flat as slate.']) expect(arcane.words).toContain(words);
    expect(arcane.words).not.toContain('Reversed');
    const divine = await wordsFrom('Divine spells');
    expect(divine.line).toBe('3 hours, touch');
    for (const words of ['Duration 3 hours', 'Range touch', 'A fevered sleeper grows calm.', 'Reversed: Troubled sleep', 'Range 10 ft', 'The sleeper wakes weeping.']) expect(divine.words).toContain(words);
  });

  // Purpose (#1503): the pack format keys a differing field by class id (07), so another list's words are also found by
  // the class that casts from that list.
  it('finds a list’s words by the class that casts from it', async () => {
    const stillWaters = entry('spell', 'almanac', 'still-waters', 'Still waters', {
      lists: byList(1, 1),
      notes: { 'fen-mage': 'A pool lies flat as slate.', 'lamp-priest': 'A fevered sleeper grows calm.' },
    });
    const lampPriest = entry('class', 'almanac', 'lamp-priest', 'Lamp priest', { spellcasting: { listId: ['moss-list', 'lamp-list'] } });
    const { user, sheet } = open({ all: [...ALL, stillWaters, lampPriest], list: 'Arcane spells' });
    await user.click(sheet.getByRole('button', { name: 'Still waters' }));
    const own = await screen.findByRole('dialog', { name: 'Still waters' });
    expect(own.textContent).toContain('A pool lies flat as slate.');
    await user.click(within(own).getByRole('button', { name: 'Close' }));
    await user.click(sheet.getByRole('button', { name: 'Divine spells' }));
    await user.click(sheet.getByRole('button', { name: 'Still waters' }));
    expect((await screen.findByRole('dialog', { name: 'Still waters' })).textContent).toContain('A fevered sleeper grows calm.');
  });

  // Purpose: ✕ closes the book.
  it('closes with its plain ✕', async () => {
    const { user, sheet, onClose } = open();
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });
});
