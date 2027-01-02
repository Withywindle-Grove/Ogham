// A kindred whose class takes its place (cs-4; #2645): its own entry and its page in Details say what the character has,
// so the words agree with the figures. Invented content only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { detailPages } from './detailPages.ts';
import { fieldEntries, raceEntry, type EntryContext, type ListedEntry } from './listEntries.ts';
import type { FieldDefinition } from './fields.ts';
import { wholeEntry } from './detailPages.ts';

const KIN = { blurb: 'Slow and sure.', description: 'They live under the hill.', source: 'p. 6', languages: ['Fen common'], saveBonus: { bonus: 4, vs: 'venom' }, scoreAdjustments: { MUS: 1 }, abilities: [{ name: 'Stone sense', note: 'Feels the rock.' }] };
const SPREAD = { blocks: [{ p: 'Stone sense: they feel the rock.' }, { source: 'p. 6' }] };
const contextOf = (kin: object, warden: object): EntryContext => ({
  all: [
    { kind: 'race', packEntryId: 'stone-kin', name: 'Stone kin', packId: 'fen', data: { ...KIN, ...kin } },
    { kind: 'class', packEntryId: 'hill-warden', name: 'Hill Warden', packId: 'fen', data: { hitDie: 'd8', ...warden } },
  ] as ListedEntry[],
  rulesSets: [{ saveCategories: [{ key: 'D', name: 'Doom' }] }],
  packName: () => 'Fen rules',
  scores: {},
  label: (k) => k,
  raceRef: 'stone-kin',
  classRef: 'hill-warden',
  level: 1,
});
const pageOf = (ctx: EntryContext) =>
  JSON.stringify(
    detailPages<string>({ ctx, fieldDefs: [], values: {}, race: { label: 'Kindred', name: '' }, klass: { label: 'Calling', name: '' }, alignment: null, patron: { label: 'Patron', names: {} as never, found: null, gone: '' }, languages: null, weaponSkills: null, fields: [], own: [], hidden: [] }).who.find((p) => p.key === 'race'),
  );
const TRAITS = /Stone sense|venom|MUS/;

describe('a kindred whose class replaces its traits', () => {
  // Purpose: the fault itself: the kindred's entry and page list no trait, save bonus or score change that the class has
  // taken away; who they are stays.
  it('names none of the traits replaced, and keeps who they are', () => {
    const ctx = contextOf({}, { race: 'stone-kin' });
    const said = JSON.stringify(raceEntry(ctx, 'stone-kin'));
    expect(said).not.toMatch(TRAITS);
    expect(said).toMatch(/Slow and sure.*They live under the hill/);
    expect(pageOf(ctx)).not.toMatch(TRAITS);
    expect(pageOf(ctx)).toMatch(/Slow and sure.*They live under the hill/);
    const field = { id: 'race', key: 'race', label: 'Kindred', type: 'text', choices: [], from: null } as unknown as FieldDefinition;
    expect(JSON.stringify(fieldEntries(ctx, field, 'Stone kin', [field]))).not.toMatch(TRAITS);
  });

  // Purpose: the book's page holds the traits in its own words, so it gives way to the kindred's own fields; Reference,
  // which is the book and not the character, keeps it whole.
  it('leaves the book’s page to Reference', () => {
    const ctx = contextOf({ spread: SPREAD }, { race: 'stone-kin' });
    expect(pageOf(ctx)).not.toMatch(TRAITS);
    expect(raceEntry(ctx, 'stone-kin')?.spread).toBeUndefined();
    expect(JSON.stringify(wholeEntry(ctx, 'Hill Warden', 'race', ctx.all[0]!))).toMatch(/Stone sense/);
  });

  // Purpose: nothing changes for a class that stands beside the kindred: one that names no kindred, or keeps its traits.
  it('shows them all when the class keeps them', () => {
    for (const klass of [{}, { race: 'stone-kin', replacesRaceTraits: false }]) {
      const ctx = contextOf({}, klass);
      expect(JSON.stringify(raceEntry(ctx, 'stone-kin'))).toMatch(/Stone sense/);
      expect(pageOf(ctx)).toMatch(/Stone sense/);
    }
  });
});
