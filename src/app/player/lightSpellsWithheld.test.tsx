// @vitest-environment jsdom
// Which light spells the light ring lists for a caster whose patron withholds a level (review of PR 2182, nits 5 and 6):
// the third place that offers a Cast, by the same rule (`heldBack`) as the two in withheldRows.test.ts. Invented names
// only (hard rule 2). Purposes, each a plain sentence:
//   1. A spell of a withheld level is not listed; one of another level is, and one with no casting left never is.
//   2. While the standing is not known, each spell with a casting left is listed and marked, so its Cast says why.
//   3. A rune whose rules make light is never listed, for a rune has no Cast (#2521), nor is a power whose limit is words
//      alone, also where the class gives a count (#2661); a power of the class's own with no words is.
import { expect, it, vi } from 'vitest';
import type { Withheld } from '../../modules/characters/magicTabView.ts';
import { lightSpellsOf } from './LightCasts.tsx';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const prepared = [{ spell: 'mend-wounds', level: 1 }, { spell: 'old-song', level: 1 }, { spell: 'lamp-of-the-saint', level: 2 }];

/** Each spell the ring lists: null casts. */
function listed(withheld: Withheld) {
  const facts = { packSpells: new Set(prepared.map((p) => p.spell)), lightOf: () => ({ light: 'a lamp' }), choiceOf: (spell: string) => ({ name: spell }) } as never;
  const play = { prepared, spellsCast: { '1:old-song': 1 }, chosen: null, pins: [] } as never;
  const character = { spellBook: [], level: 1, creation: {}, classRef: null } as never;
  const input = { setting: { all: [] } as never, figures: { klass: null } as never, character, play, lightUnits: { turn: 10 } as never, served: { withheld } as never };
  return Object.fromEntries(lightSpellsOf(input, facts).map((s) => [s.spell, s.unread ? 'unread' : null]));
}

it('1. lists no spell of a withheld level', () => {
  expect(listed(new Set([1]))).toEqual({ 'lamp-of-the-saint': null });
  expect(listed(new Set())).toEqual({ 'mend-wounds': null, 'lamp-of-the-saint': null });
});

it('3. never lists a rune, nor a power whose limit is words alone', () => {
  const entry = (kind: string, id: string, data: Record<string, unknown>) => ({ kind, packId: 'fen', packEntryId: id, name: id, data: { id, name: id, ...data } });
  const list = (id: string, ...spells: string[]) => entry('spellList', id, { levels: [{ level: 1, spells }] });
  const book = ['glow-moss', 'moon-skin', 'rune-of-the-lamp'];
  const all = [list('moss-knacks', 'glow-moss', 'moon-skin'), list('eel-runes', 'rune-of-the-lamp'), entry('spell', 'glow-moss', {}), entry('spell', 'moon-skin', { usage: { text: 'Always active' } }), entry('spell', 'rune-of-the-lamp', {})];
  const facts = { packSpells: new Set(book), lightOf: () => ({ light: 'a lamp' }), choiceOf: (spell: string) => ({ name: spell }) } as never;
  for (const usesPerDay of [undefined, 2]) {
    const klass = { spellcasting: { listId: 'moss-knacks', runesListId: 'eel-runes', known: { listLevel: 1, memorise: 'all', usesPerDay, byLevel: [{ level: 1, count: 2 }] } }, progression: [{ level: 1, spellSlots: [] }] };
    const input = { setting: { all, packs: [], choices: {} } as never, figures: { klass } as never, character: { spellBook: book, level: 1, creation: {}, classRef: 'marsh-keeper' } as never, play: { prepared: [], spellsCast: {}, chosen: null, pins: [] } as never, lightUnits: { turn: 10 } as never, served: { withheld: new Set() } as never };
    expect(lightSpellsOf(input, facts).map((s) => s.spell), String(usesPerDay)).toEqual(['glow-moss']);
  }
});

it('2. marks each spell while the standing is not known', () => {
  expect(listed('unread')).toEqual({ 'mend-wounds': 'unread', 'lamp-of-the-saint': 'unread' });
});
