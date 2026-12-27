// Which rows a level that the patron withholds covers, on the Magic tab and on the pinned spells (review of PR 2182,
// nits 5 and 6): one table for both, so they cannot differ. The light ring's rows are in
// player/lightSpellsWithheld.test.tsx, for the ring is a screen's file. Invented names only (hard rule 2). Purposes, each a plain sentence:
//   1. A spell of a withheld level is held back, with a casting left or with none; a spell of another level is not.
//   2. A power is not the patron's to withhold, at a withheld level too, and while the standing is not known.
//   3. While the standing is not known, every spell with a casting left says so, and one with none left is spent.
//   4. With no patron, or in its favour, nothing is held back.
//   5. The words tell a standing that is still read from one that could not be read, in the pack's word for the patron.
import { describe, expect, it } from 'vitest';
import { magicTabView, withheldLevels, type MagicTabViewInput } from '../modules/characters/magicTabView.ts';
import type { TabCantrips } from '../modules/characters/magicView.ts';
import { pinnedSpellBlocks } from '../modules/characters/pinnedSpellBlocks.ts';
import { unreadCastWords } from './withheldWords.ts';

const play = {
  prepared: [{ spell: 'mend-wounds', level: 1 }, { spell: 'old-song', level: 1 }, { spell: 'lamp-of-the-saint', level: 2 }],
  spellsCast: { '1:old-song': 1 },
  chosen: null,
};
// Its powers stand at level 3, withheld too: a class's powers are the whole of their level.
const POWERS: TabCantrips = { group: { level: 3, ready: 'always', size: 2, usesPerDay: null }, book: ['kindle'], limits: new Map([['kindle', { times: 2, per: 'day' }]]) };
const klass = { id: 'lamp-priest', spellcasting: { listId: 'lamp-list', type: 'divine', castingType: 'divine', recover: 'prayer' } };
const saint = { packEntryId: 'lantern-saint', name: 'The Lantern Saint', data: { id: 'lantern-saint', name: 'The Lantern Saint' } };
const creation = { patron: { id: 'lantern-saint', name: 'The Lantern Saint' } };

type Standing = MagicTabViewInput['standing'];
const harsh: Standing = { favoured: false, spellsADay: [{ level: 1, count: 0 }, { level: 2, count: 1 }, { level: 3, count: 0 }] };

/** What each place makes of each row: null casts. */
function answers(standing: Standing, serves = true) {
  const input: MagicTabViewInput = { klass, filled: { spellSlots: [2, 1] }, play, cantrips: POWERS, spellBook: [], creation: serves ? creation : {}, patrons: [saint], standing, spellData: () => null, classKeys: [], turns: false, activities: false };
  const view = magicTabView(input);
  const tab = Object.fromEntries(view.rows.map((r) => [r.spell, r.blocked]));
  const patron = view.tiles.find((t) => t.kind === 'patron')?.patron ?? null;
  const pins = ['mend-wounds', 'old-song', 'lamp-of-the-saint', 'kindle'].map((key) => ({ kind: 'spell' as const, key }));
  const blocks = pinnedSpellBlocks(pins, play, () => true, POWERS, withheldLevels(patron, standing));
  const pinned = Object.fromEntries(blocks.map((b) => [b.spell, !b.ready ? 'not ready' : b.castLevel !== null ? null : b.withheld !== undefined ? 'withheld' : b.unread ? 'unread' : 'spent']));
  return { tab, pinned };
}

describe('the rows a withheld level covers', () => {
  it('1, 2. the spells of that level, never a power', () => {
    const rows = { 'mend-wounds': 'withheld', 'old-song': 'withheld', 'lamp-of-the-saint': null, kindle: null };
    expect(answers(harsh)).toEqual({ tab: rows, pinned: rows });
  });

  it('2, 3. a standing not known: every spell with a casting left, never a power', () => {
    const rows = { 'mend-wounds': 'unread', 'old-song': 'spent', 'lamp-of-the-saint': 'unread', kindle: null };
    for (const standing of [undefined, null]) expect(answers(standing)).toEqual({ tab: rows, pinned: rows });
  });

  it('4. with no patron, or in its favour, nothing', () => {
    const rows = { 'mend-wounds': null, 'old-song': 'spent', 'lamp-of-the-saint': null, kindle: null };
    expect(answers(undefined, false)).toEqual({ tab: rows, pinned: rows });
    expect(answers({ favoured: true, spellsADay: [{ level: 1, count: 0 }] })).toEqual({ tab: rows, pinned: rows });
  });

  it('5. the words: still read, or could not be read', () => {
    const setting = { rulesSets: [], all: [] } as never;
    expect(unreadCastWords(setting, null, undefined)).toEqual(['Still reading your patron’s favour.', 'Try again in a moment.']);
    expect(unreadCastWords(setting, null, null)).toEqual(['Couldn’t read your patron’s favour.', 'Check your connection and try again.']);
  });
});
