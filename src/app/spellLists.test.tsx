// @vitest-environment jsdom
// Spell lists (loop 9a, RC-4 #982; specs/magic-tab-read-and-cast.md, Solution: Spell lists; page 84, frame 84-H1;
// seam B). Invented packs, lists and spells only (hard rule 2): Wenna Rook, an arcane caster of the Fen Almanac with
// the Salt Zine attached. Purposes, each a plain sentence:
//   The sheet opens on the caster's own list, a book table a level, each captioned with the list and the level, the
//   rows' marks saying what is in memory (with how many times) and what is in the book.
//   The filters' choices come from the rows: the lists, the list's levels, and the packs as a pick with "All packs".
//   Picking a level, a pack, another list or typing part of a name narrows the rows; nothing left says so.
//   A row opens the spell's sheet, read for that row's list; Cast is at its foot only where the caller says it is ready.
//   Packs with no spell lists say so, with no filters.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import type { CharacterPlay } from '../modules/characters/playState.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { SpellLists } from './SpellLists.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(() => cleanup());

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
    levels: [
      { level: 1, spells: ['glimmer', 'reed-whisper', 'ward-of-the-fen'] },
      { level: 2, spells: ['murmur-of-moths'] },
    ],
  }),
];

const setting = (all: unknown[] = ALL) =>
  ({
    packs: [
      { packId: 'almanac', name: 'The Fen Almanac', shortName: 'Fen Almanac' },
      { packId: 'salt-zine', name: 'The Salt Zine', shortName: 'Salt Zine' },
    ],
    all,
    rulesSets: [],
  }) as unknown as CampaignSetting;

const wenna = { id: 'wenna', campaignId: 'camp', name: 'Wenna Rook', level: 5, classRef: 'fen-mage', creation: {}, spellBook: ['glimmer', 'ward-of-the-fen'] } as unknown as MyCharacter;
const play: CharacterPlay = { pins: [], prepared: [], usesSpent: {}, acOverride: null, formId: null, chosen: null, spellsCast: {}, restedOnce: true };
const user: CurrentUser = { id: 'sam', roles: { camp: 'player' } };

function open(all?: unknown[], castOf?: (spell: string) => (() => void) | null) {
  const onClose = vi.fn();
  render(
    <ToastHost>
      <SpellLists
        db={{} as Db}
        user={user}
        character={wenna}
        setting={setting(all)}
        figures={{ klass: { id: 'fen-mage', spellcasting: { listId: 'fen-list', castingType: 'arcane' } } }}
        play={play}
        inMemory={new Map([
          ['glimmer', 2],
          ['reed-whisper', 1],
        ])}
        {...(castOf ? { castOf } : {})}
        onChanged={() => undefined}
        onClose={onClose}
      />
    </ToastHost>,
  );
  return { user: userEvent.setup(), sheet: within(screen.getByRole('dialog', { name: 'Spell lists' })), onClose };
}

/** Each table's caption and its rows' cells, as words. */
const tables = (sheet: ReturnType<typeof within>): { caption: string | null | undefined; rows: (string | null)[][] }[] =>
  sheet.queryAllByRole('table').map((t: HTMLElement) => ({
    caption: t.querySelector('caption')?.textContent,
    rows: [...t.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent)),
  }));

describe('Spell lists (84-H1)', () => {
  it('opens on the caster’s own list, a table a level, with the in-memory and in-book marks', () => {
    const { sheet } = open();
    expect(tables(sheet)).toEqual([
      {
        caption: 'Arcane spells, level 1',
        rows: [
          ['Glimmer', '30 ft', '5 turns', 'In memory ×2', 'Fen Almanac'],
          ['Reed whisper', 'touch', 'instant', 'In memory', 'Fen Almanac'],
          ['Ward of the fen', 'the caster', '', 'In your book', 'Fen Almanac'],
          ['Salt circle', '10 ft', '', '', 'Salt Zine'],
        ],
      },
      { caption: 'Arcane spells, level 2', rows: [['Murmur of moths', '60 ft', '', '', 'Fen Almanac']] },
    ]);
    expect(sheet.getAllByRole('columnheader', { name: 'Yours' })).toHaveLength(2);
  });

  it('takes the filters’ choices from the rows', () => {
    const { sheet } = open();
    const names = (label: string) => within(sheet.getByRole('group', { name: label })).getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')]);
    // The character's own lists (F-045): its class's list first, then a list it holds a spell from (Ward of the fen, in
    // its book, is on the divine list too); no other list, so no More lists.
    expect(names('Spell list')).toEqual([
      ['Arcane spells', 'true'],
      ['Divine spells', 'false'],
    ]);
    expect(sheet.queryByRole('button', { name: /More lists|Fewer lists/ })).toBeNull();
    expect(names('Spell level')).toEqual([
      ['All', 'true'],
      ['1', 'false'],
      ['2', 'false'],
    ]);
    expect(within(sheet.getByRole('combobox', { name: 'Pack' })).getAllByRole('option').map((o) => o.textContent)).toEqual(['All packs', 'Fen Almanac', 'Salt Zine']);
    expect(sheet.getByRole('searchbox', { name: 'Find a spell' })).toBeTruthy();
  });

  it('narrows the rows by level, pack, list and name, and says when nothing is left', async () => {
    const { user, sheet } = open();
    const spellNames = () => tables(sheet).flatMap((t) => t.rows.map((r) => r[0]));
    await user.click(within(sheet.getByRole('group', { name: 'Spell level' })).getByRole('button', { name: '2' }));
    expect(spellNames()).toEqual(['Murmur of moths']);
    await user.click(within(sheet.getByRole('group', { name: 'Spell level' })).getByRole('button', { name: 'All' }));
    await user.selectOptions(sheet.getByRole('combobox', { name: 'Pack' }), 'Salt Zine');
    expect(spellNames()).toEqual(['Salt circle']);
    await user.selectOptions(sheet.getByRole('combobox', { name: 'Pack' }), 'All packs');
    await user.type(sheet.getByRole('searchbox', { name: 'Find a spell' }), 'whisp');
    expect(spellNames()).toEqual(['Reed whisper']);
    await user.type(sheet.getByRole('searchbox', { name: 'Find a spell' }), 'zzz');
    expect(sheet.getByText('No spell on this list by that name.')).toBeTruthy();
    await user.clear(sheet.getByRole('searchbox', { name: 'Find a spell' }));
    await user.click(within(sheet.getByRole('group', { name: 'Spell list' })).getByRole('button', { name: 'Divine spells' }));
    expect(tables(sheet).map((t) => t.caption)).toEqual(['Divine spells, level 1', 'Divine spells, level 2']);
    // A spell on two lists is two rows: here on the divine list at level 2, with that list's range.
    expect(tables(sheet)[1]!.rows).toEqual([['Ward of the fen', '10 ft', '', 'In your book', 'Fen Almanac']]);
    // One pack on this list: no pack pick.
    expect(sheet.queryByRole('combobox', { name: 'Pack' })).toBeNull();
  });

  it('opens the spell’s sheet from a row, without Cast unless the caller says it is ready', async () => {
    const { user, sheet } = open();
    await user.click(sheet.getByRole('button', { name: 'Murmur of moths' }));
    const spell = within(await screen.findByRole('dialog', { name: 'Murmur of moths' }));
    expect(spell.getByText((_, el) => !!el?.classList.contains('spell-sheet__facts')).textContent).toContain('Range 60 ft');
    expect(spell.queryByRole('button', { name: /^Cast/ })).toBeNull();
    await user.click(spell.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Murmur of moths' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Spell lists' })).toBeTruthy();
  });

  // Review of PR 1009, Important 1: a spell on another kind's list never takes the caster's own kind after its level.
  it('gives the caster’s kind after the level on the caster’s own list only, never on another list', async () => {
    const { user, sheet } = open();
    const factsOf = async (name: string) => {
      await user.click(sheet.getByRole('button', { name }));
      const spell = within(await screen.findByRole('dialog', { name }));
      const line = spell.getByText((_, el) => !!el?.classList.contains('spell-sheet__facts')).textContent;
      await user.click(spell.getByRole('button', { name: 'Close' }));
      return line;
    };
    expect(await factsOf('Glimmer')).toContain('Level 1, arcane');
    await user.click(within(sheet.getByRole('group', { name: 'Spell list' })).getByRole('button', { name: 'Divine spells' }));
    const divine = await factsOf('Mend wounds');
    expect(divine).toContain('Level 1');
    expect(divine).not.toContain('arcane');
  });

  // Purpose (#1503, MGT5): a spell that two lists write differently opens with the words of the list it was tapped in:
  // its text and page, its range and duration, and its reversed form. A cast stays the character's own: the divine list's
  // reversed way is not offered to a class whose own spell has none.
  it.fails('opens a spell with the words of the list it was tapped in', async () => {
    const byList = (fen: unknown, lamp: unknown) => ({ 'fen-list': fen, 'lamp-list': lamp });
    const stillWaters = entry('spell', 'almanac', 'still-waters', 'Still waters', {
      lists: byList(1, 1),
      range: byList('30 ft', 'touch'),
      duration: byList({ value: 2, unit: 'turn' }, { value: 3, unit: 'hour' }),
      notes: byList('A pool lies flat as slate.', 'A fevered sleeper grows calm.'),
      reversible: byList(false, true),
      reversed: byList({}, { name: 'Troubled sleep', range: '10 ft' }),
    });
    const { user, sheet } = open([...ALL, stillWaters], () => () => undefined);
    const wordsFrom = async (list: string) => {
      await user.click(within(sheet.getByRole('group', { name: 'Spell list' })).getByRole('button', { name: list }));
      await user.click(sheet.getByRole('button', { name: 'Still waters' }));
      const dialog = await screen.findByRole('dialog', { name: 'Still waters' });
      const words = dialog.textContent ?? '';
      await user.click(within(dialog).getByRole('button', { name: 'Close' }));
      return words;
    };
    const arcane = await wordsFrom('Arcane spells');
    for (const words of ['Range 30 ft, Duration 2 turns', 'A pool lies flat as slate.']) expect(arcane).toContain(words);
    expect(arcane).not.toContain('Reversed');
    const divine = await wordsFrom('Divine spells');
    // The page is not checked: a sheet draws it only inside the book's type, which this test does not draw.
    for (const words of ['Range touch, Duration 3 hours', 'A fevered sleeper grows calm.', 'Reversed: Troubled sleep', 'Range 10 ft']) expect(divine).toContain(words);
    expect(divine).not.toContain('Cast Troubled sleep');
  });

  // Purpose (#1503): the pack format keys a differing field by class id (07), so another list's words are also found by
  // the class that casts from that list.
  it.fails('finds a list’s words by the class that casts from it', async () => {
    const stillWaters = entry('spell', 'almanac', 'still-waters', 'Still waters', {
      lists: { 'fen-list': 1, 'lamp-list': 1 },
      notes: { 'fen-mage': 'A pool lies flat as slate.', 'lamp-priest': 'A fevered sleeper grows calm.' },
    });
    const lampPriest = entry('class', 'almanac', 'lamp-priest', 'Lamp priest', { spellcasting: { listId: ['moss-list', 'lamp-list'] } });
    const { user, sheet } = open([...ALL, stillWaters, lampPriest]);
    await user.click(sheet.getByRole('button', { name: 'Still waters' }));
    const own = await screen.findByRole('dialog', { name: 'Still waters' });
    expect(own.textContent).toContain('A pool lies flat as slate.');
    await user.click(within(own).getByRole('button', { name: 'Close' }));
    await user.click(within(sheet.getByRole('group', { name: 'Spell list' })).getByRole('button', { name: 'Divine spells' }));
    await user.click(sheet.getByRole('button', { name: 'Still waters' }));
    expect((await screen.findByRole('dialog', { name: 'Still waters' })).textContent).toContain('A fevered sleeper grows calm.');
  });

  it('casts from the spell’s sheet where the caller gives Cast, and closes the spell', async () => {
    const cast = vi.fn();
    const { user, sheet } = open(undefined, (spell) => (spell === 'glimmer' ? cast : null));
    await user.click(sheet.getByRole('button', { name: 'Glimmer' }));
    const spell = within(await screen.findByRole('dialog', { name: 'Glimmer' }));
    await user.click(spell.getByRole('button', { name: 'Cast Glimmer' }));
    expect(cast).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog', { name: 'Glimmer' })).toBeNull();
  });

  // Purpose (F-045; 84-R4, 84-R4b): a list the character casts nothing from waits behind More lists ▾; a tap shows it
  // after the own lists and the button reads Fewer lists ▴; a list picked from More stays shown once More is closed.
  it('keeps other lists behind More lists, and a list picked from it shown after Fewer lists', async () => {
    const { user, sheet } = open([...ALL, entry('spellList', 'almanac', 'moss-list', 'Moss knacks', { levels: [{ level: 1, spells: ['murmur-of-moths'] }] })]);
    const listNames = () => within(sheet.getByRole('group', { name: 'Spell list' })).getAllByRole('button').map((b) => b.textContent);
    expect(listNames()).toEqual(['Arcane spells', 'Divine spells']);
    await user.click(sheet.getByRole('button', { name: 'More lists ▾' }));
    expect(listNames()).toEqual(['Arcane spells', 'Divine spells', 'Moss knacks']);
    await user.click(within(sheet.getByRole('group', { name: 'Spell list' })).getByRole('button', { name: 'Moss knacks' }));
    expect(tables(sheet).map((t) => t.caption)).toEqual(['Moss knacks, level 1']);
    await user.click(sheet.getByRole('button', { name: 'Fewer lists ▴' }));
    expect(listNames()).toEqual(['Arcane spells', 'Divine spells', 'Moss knacks']);
    expect(sheet.getByRole('button', { name: 'More lists ▾' })).toBeTruthy();
  });

  // Purpose (F-045): a caster whose list the pack does not name, holding no spell, sees every list, with no More.
  it('shows every list, with no More, when the character has no own list', () => {
    render(
      <ToastHost>
        <SpellLists
          db={{} as Db}
          user={user}
          character={{ ...wenna, spellBook: [] } as MyCharacter}
          setting={setting()}
          figures={{ klass: { id: 'fen-mage', spellcasting: { castingType: 'arcane' } } }}
          play={play}
          inMemory={new Map()}
          onChanged={() => undefined}
          onClose={() => undefined}
        />
      </ToastHost>,
    );
    const sheet = within(screen.getByRole('dialog', { name: 'Spell lists' }));
    expect(within(sheet.getByRole('group', { name: 'Spell list' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Divine spells', 'Arcane spells']);
    expect(sheet.queryByRole('button', { name: /More lists/ })).toBeNull();
  });

  it('says so when the packs have no spell lists, with no filters', () => {
    const { sheet } = open([entry('spell', 'almanac', 'glimmer', 'Glimmer')]);
    expect(sheet.getByText('Your packs have no spell lists.')).toBeTruthy();
    expect(sheet.queryByRole('searchbox')).toBeNull();
  });

  it('closes with its plain ✕', async () => {
    const { user, sheet, onClose } = open();
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });
});
