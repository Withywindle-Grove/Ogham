// @vitest-environment jsdom
// The pack walk on the app's own screens (`npm run pack:walk`, #2867). Invented packs only.
// Purpose:
//   1. A sound pack gives no fault: every class and every kindred is made and taken to its highest level.
//   2. The report holds no name and no other text of the pack.
//   3. What a character lost after the app's work is found: coin, gear, a spell, a language, and a wrong attack figure.
//   4. A pack whose table never reaches the sheet, and a list that no character is asked, are found.
//   5. A class that the level page cannot take up is a fault of that class, and the walk goes on.
import { describe, expect, it, vi } from 'vitest';
import fen from '../../../scripts/fixtures/m5b-creation.fixture.json';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { reportLines } from './report.ts';
import { walkPacks } from './walk.tsx';

vi.mock('../../app/services.ts', async () => {
  const { createAppRegistry } = await import('../../app/commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const packOf = (file: object): ReadPack => {
  const read = readPackJson(JSON.stringify(file));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};
/** Every text a pack holds under a name, an id, a blurb or a note. */
const textsOf = (value: unknown, key = ''): string[] =>
  typeof value === 'string'
    ? ['name', 'id', 'blurb', 'note', 'result', 'description'].includes(key) ? [value] : []
    : typeof value === 'object' && value !== null
      ? Object.entries(value).flatMap(([k, v]) => textsOf(v, Array.isArray(value) ? key : k))
      : [];

// A slow machine takes some times longer than the seconds each needs here.
const LONG = 60_000;

describe('a pack walk', () => {
  it(
    'finds no fault in a sound pack, and names nothing of it',
    async () => {
      const report = await walkPacks([packOf(fen)]);
      expect(report.faults).toEqual([]);
      expect(report.notWalked).toEqual([]);
      expect(report.counts).toMatchObject({ classes: fen.classes.length, kindreds: fen.races.length });
      expect(report.counts.levels).toBeGreaterThan(30);
      const said = [...reportLines(report), JSON.stringify(report)].join('\n').toLowerCase();
      expect(textsOf(fen).filter((text) => text.length > 3 && said.includes(text.toLowerCase()))).toEqual([]);
    },
    LONG,
  );

  it(
    'finds what the character lost',
    async () => {
      const { faults } = await walkPacks([packOf(fen)], {
        only: ['reed-witch'],
        spoil: {
          made: ({ world }, id) => {
            const actor = world.tables.actors.find((a) => a.id === id)!;
            world.tables.purses.find((p) => p.actor_id === id)!.coins = {};
            world.tables.inventory_lines.splice(0);
            actor.spell_book = (actor.spell_book as string[]).slice(0, 1);
            actor.fields = { ...(actor.fields as object), languages: 'Fen common' };
          },
          level: ({ world }, id, level) => {
            const actor = world.tables.actors.find((a) => a.id === id)!;
            if (level === 3) Object.assign(actor, { fields: { ...(actor.fields as object), attack: 20 }, edited_fields: ['attack'] });
          },
        },
      });
      const said = faults.map(({ kind, about, level }) => [kind, about, level]);
      expect(said).toContainEqual(['starting coin', undefined, 1]);
      expect(said).toContainEqual(['not on the character', 'gear', 1]);
      expect(said).toContainEqual(['not on the character', 'spell', 1]);
      expect(said).toContainEqual(['not on the character', 'language', 1]);
      expect(said).not.toContainEqual(['attack', undefined, 2]);
      expect(said).toContainEqual(['attack', undefined, 3]);
    },
    LONG,
  );

  it(
    'finds figures that never reach the sheet and a list that nobody is asked',
    async () => {
      const level = (n: number) => ({ level: n, hitDice: `${n}d8`, attackBonus: n, saves: { mire: 12 - n }, spellSlots: [n] });
      const pack = packOf({
        format: 'tabletop-pack',
        formatVersion: 2,
        meta: { name: 'Tarn Wardens of the Salt Stair', version: '1.0.0' },
        rulesSets: [{ id: 'tarn-rules', name: 'Tarn rules', abilities: [{ key: 'GRT', name: 'Grit' }] }],
        classes: [{ id: 'tarn-warden', name: 'Tarn warden', maxLevel: 2, progression: [level(1), level(2)] }],
        traitLists: [{ id: 'tarn-oaths', name: 'Tarn oaths', entries: [{ id: 'salt-oath', name: 'Salt oath' }] }],
      });
      const report = await walkPacks([pack]);
      for (const kind of ['hit dice', 'save', 'spells a day']) expect(report.faults.filter((f) => f.kind === kind).map((f) => f.level)).toEqual([1, 2]);
      expect(report.faults).toContainEqual({ kind: 'never asked', list: { pack: 1, at: 1 } });
      expect(reportLines(report).join('\n')).not.toMatch(/tarn|salt|oath/i);
    },
    LONG,
  );

  it(
    'says which class the level page cannot take up, and walks the next one',
    async () => {
      const spellcasting = (fromLevel: number) => ({ listId: 'tarn-songs', fromLevel, learnByLevel: [{ level: 2, count: 1 }] });
      const singer = (id: string, fromLevel: number) => ({ id, name: id, maxLevel: 2, progression: [{ level: 1 }], spellcasting: spellcasting(fromLevel) });
      const pack = packOf({
        format: 'tabletop-pack',
        formatVersion: 2,
        meta: { name: 'Tarn singers', version: '1.0.0' },
        rulesSets: [{ id: 'tarn-rules', name: 'Tarn rules', abilities: [{ key: 'GRT', name: 'Grit' }] }],
        // The first learns a spell at level 2 and casts from level 3 only: its level page has nothing to pick from.
        classes: [singer('late-singer', 3), singer('tarn-singer', 1)],
        spells: [{ id: 'low-hum', name: 'Low hum' }, { id: 'long-note', name: 'Long note' }],
        spellLists: [{ id: 'tarn-songs', name: 'Tarn songs', levels: [{ level: 1, spells: ['low-hum', 'long-note'] }] }],
      });
      const { faults, counts } = await walkPacks([pack]);
      expect(faults).toEqual([{ kind: 'not taken', about: 'pop-up', klass: { pack: 1, at: 1 }, level: 2 }]);
      expect(counts).toMatchObject({ characters: 2, levels: 1, picks: 1 });
    },
    LONG,
  );
});
