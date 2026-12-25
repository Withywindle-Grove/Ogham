// PF2 of spec pack-format-for-the-scene (#1559; G-305 to G-307; srp-9): the levels the GM's Region sheets read, through
// the import (the test seam, pfs-1): the invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json is
// read by the importer's own reader, and levelsAt reads the place entries it keeps. Every name is invented.
import { describe, expect, it } from 'vitest';
import type { PackEntry } from '../library/packFile.ts';
import { readPackFile } from '../library/packMarkdown.ts';
import fixture from '../../../scripts/fixtures/pack-format-for-the-scene.fixture.json?raw';
import { readCheck } from './modes.ts';
import { chainOf, ownCheckOf, type ChainEntry } from './placeRules.ts';
import { knowledgeLevels, levelsAt, ruleLevels, type Level } from './placeLevels.ts';
import { ENCOUNTER_RULE_CASES, encounterCaseEntry } from '../../testing/encounterRuleCases.ts';

const PACK = 'pack-format-for-the-scene';
const SETTING_CHECK = readCheck({ id: 'wandering', name: 'Wandering monsters', every: { value: 2, unit: 'turn' }, chance: { die: 'd6', on: [1] } })!;

function places(): ChainEntry[] {
  const read = readPackFile('pack-format-for-the-scene.pack.json', fixture);
  if (!read.ok) throw new Error(read.message);
  return read.pack.entries
    .filter((e: PackEntry) => e.kind === 'location')
    .map((e: PackEntry) => ({ packId: PACK, entryId: e.packEntryId, name: e.name, data: e.data as Record<string, unknown> }));
}
const chainAt = (entries: ChainEntry[], id: string) => chainOf(entries, PACK, id);

describe('the levels at a place', () => {
  // Purpose: from the arrival, the levels run place, area, region, then the setting last, each with its own Knowledge,
  // rules and check as the import keeps them.
  it('lists the place, the area, the region and the setting, narrowest first', () => {
    const levels = levelsAt(chainAt(places(), 'sl-arrival'), { name: 'The setting', check: SETTING_CHECK });
    expect(levels.map((l) => l.name)).toEqual(['Arrival', 'The Slate Hut', 'The Grey Fen', 'The setting']);
    expect(levels.map((l) => l.sections.map((s) => s.heading))).toEqual([[], ['The hut'], ['The fen'], []]);
    expect(levels.map((l) => l.rules.map((r) => r.rule.id))).toEqual([['sl-slick'], ['sl-hut-noise', 'sl-hut-damp'], ['sl-fen-wander'], []]);
    expect(levels.map((l) => l.check?.every)).toEqual([undefined, { value: 2, unit: 'turn' }, { value: 1, unit: 'day' }, { value: 2, unit: 'turn' }]);
    expect(levels[3]!.owner).toBeNull();
    expect(levels[1]!.sections[0]!.text).toBe("A warden's hut on a stone island.");
  });

  // Purpose: the area's encounter rule is in force and the region's is superseded, so only the narrowest is rolled
  // (story 14); a rule with no mark is neither.
  it("marks the area's encounter rule in force and the region's superseded", () => {
    const levels = levelsAt(chainAt(places(), 'sl-arrival'));
    const marks = Object.fromEntries(levels.flatMap((l) => l.rules.map((r) => [r.rule.id, r.encounter])));
    expect(marks).toEqual({ 'sl-slick': null, 'sl-hut-noise': 'inForce', 'sl-hut-damp': null, 'sl-fen-wander': 'superseded' });
  });

  // Purpose: the rules are tried narrowest first: with the area's mark and check taken away, the region's encounter
  // rule is in force instead, so the order decides, not the rule itself ("rules tried in order").
  it("puts the region's encounter rule in force when the area has none", () => {
    const entries = places().map((e) =>
      e.entryId === 'sl-hut' ? { ...e, data: { ...e.data, encounterCheck: undefined, rules: (e.data.rules as Record<string, unknown>[]).map((r) => ({ ...r, encounter: undefined })) } } : e,
    );
    const levels = levelsAt(chainAt(entries, 'sl-arrival'));
    const marks = Object.fromEntries(levels.flatMap((l) => l.rules.map((r) => [r.rule.id, r.encounter])));
    expect(marks['sl-fen-wander']).toBe('inForce');
    expect(marks['sl-hut-noise']).toBeNull();
  });

  // Purpose: a level with no Knowledge, no rules and no check is left out, and the setting's level is left out when
  // its mode gives no check: the GM reads no empty headings (story 16).
  it('leaves out a level with nothing, and the setting with no check', () => {
    const levels = levelsAt(chainAt(places(), 'sl-reedbed'), { name: 'The setting', check: null });
    expect(levels.map((l) => l.name)).toEqual(['The Grey Fen']);
  });

  // Purpose: an encounter rule on a place with no check still wins over a wider level's, as the checker's note says.
  it("supersedes the wider levels' encounter rules from a place whose rule has no check", () => {
    const levels = levelsAt(chainAt(places(), 'sl-loft'));
    const marks = Object.fromEntries(levels.flatMap((l) => l.rules.map((r) => [r.rule.id, r.encounter])));
    expect(marks).toEqual({ 'sl-loft-creak': 'inForce', 'sl-loft-owl': 'inForce', 'sl-loft-draught': null, 'sl-hut-noise': 'superseded', 'sl-hut-damp': null, 'sl-fen-wander': 'superseded' });
  });
});

describe("the Region sheet's two tabs (#1742)", () => {
  const read = (levels: ReturnType<typeof ruleLevels>) => levels.map((l) => [l.name, l.rules.map((r) => r.rule.id)]);

  // Purpose (97-G68): Knowledge shows the levels that have some of their own, narrowest first, and never a level's name
  // with nothing under it (the arrival and the setting have none).
  it('gives Knowledge the levels with some of their own, narrowest first', () => {
    const levels = knowledgeLevels(levelsAt(chainAt(places(), 'sl-arrival'), { name: 'The setting', check: SETTING_CHECK }));
    expect(levels.map((l) => [l.name, l.sections.map((s) => s.heading)])).toEqual([['The Slate Hut', ['The hut']], ['The Grey Fen', ['The fen']]]);
  });

  // Purpose (rgs-1): a level keeps its place's own short facts, and one with facts alone, no section, still shows on
  // Knowledge, for they have no other home on the GM's Scene.
  it('gives Knowledge a level that has short facts alone', () => {
    const entries = places().map((e) => (e.entryId === 'sl-arrival' ? { ...e, data: { ...e.data, facts: [{ lead: 'Tides', text: 'Two a day.' }] } } : e));
    const levels = knowledgeLevels(levelsAt(chainAt(entries, 'sl-arrival')));
    expect(levels.map((l) => [l.name, l.facts.map((f) => `${f.lead}: ${f.text}`), l.sections.length])).toEqual([
      ['Arrival', ['Tides: Two a day.'], 0],
      ['The Slate Hut', [], 1],
      ['The Grey Fen', [], 1],
    ]);
  });

  // Purpose (97-G24): of several encounter rules Rules shows the narrowest only; a level left with no rule that holds, or
  // with a check and no words (the setting), is left out, and every other rule stays.
  it('gives Rules the narrowest encounter rule only, and leaves out a level left with nothing', () => {
    expect(read(ruleLevels(levelsAt(chainAt(places(), 'sl-arrival'), { name: 'The setting', check: SETTING_CHECK })))).toEqual([
      ['Arrival', ['sl-slick']],
      ['The Slate Hut', ['sl-hut-noise', 'sl-hut-damp']],
    ]);
  });

  // Purpose (#1924): the GM's reader keeps and replaces encounter rules as the players' read does, on the one case table
  // both run; the GM reads the kept rules too, so those a player may not are left out here before the two are compared.
  it.each(ENCOUNTER_RULE_CASES)('leaves the same rules as the players\' read: $what', ({ chain, open }) => {
    const entries = chain.map((place, depth): ChainEntry => ({ packId: PACK, entryId: `level-${depth}`, name: `Level ${depth}`, data: encounterCaseEntry(place) }));
    const kept = (level: Level, id: string) => {
      const data = level.owner!.data as { gmOnly?: string[]; rules?: { id: string; gmOnly?: boolean }[] };
      return data.gmOnly?.includes('rules') || data.rules?.find((r) => r.id === id)?.gmOnly === true;
    };
    expect(ruleLevels(levelsAt(entries)).flatMap((l) => l.rules.filter((r) => !kept(l, r.rule.id)).map((r) => r.rule.name))).toEqual(open);
  });

  // Purpose (#1970): the GM's own check in force is the one players read, on the same case table; where the pack keeps it
  // for the GM, players read none.
  it.each(ENCOUNTER_RULE_CASES)("finds the check of the players' read: $what", ({ chain, check }) => {
    const entries = chain.map((place, depth): ChainEntry => ({ packId: PACK, entryId: `level-${depth}`, name: `Level ${depth}`, data: encounterCaseEntry(place) }));
    const own = ownCheckOf(entries, []);
    const forGm = (own?.owner.data as { gmOnly?: string[] } | undefined)?.gmOnly?.includes('encounterCheck');
    expect(!own?.inForce || forGm ? null : own.none ? 'none' : own.check.chance?.on[0]).toBe(check);
  });

  // Purpose: with no narrower encounter rule or check, the region's own encounter rule holds, so it shows.
  it("shows the region's encounter rule where nothing narrower has one", () => {
    expect(read(ruleLevels(levelsAt(chainAt(places(), 'sl-reedbed'))))).toEqual([['The Grey Fen', ['sl-fen-wander']]]);
  });
});
