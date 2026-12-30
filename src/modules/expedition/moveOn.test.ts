// Moving on's words (plan dec-7-linked-spots-screens.md piece 4a; mc-41; mockup december/01 frames 11, 12, 13, F2, F2b). An invented harbour of linked spots.
import { describe, expect, it } from 'vitest';
import { inSentence, obstacleExtraWords, obstacleNameOf, takesWords, thenWords, throughCheckOf, timeWords } from './moveOn.ts';
import { chainOf, placeCheckOf, type ChainEntry, type RuleSwitch } from './placeRules.ts';

const entry = (entryId: string, name: string, data: Record<string, unknown> = {}): ChainEntry => ({ packId: 'pack-reed', entryId, name, data });
const harbour = entry('harbour', 'The Drowned Harbour', { encounterCheck: { when: 'eachMove', replacesScheduled: true, chance: { die: 'd6', on: [1] }, tableId: 'harbour-encounters' } });
const breakwater = entry('breakwater', 'The breakwater', { parentId: 'harbour', encounterCheck: { chance: { die: 'd6', on: [1, 2] }, tableId: 'harbour-encounters' } });
const wreck = entry('wreck', 'The wreck', { parentId: 'harbour' });
const jetty = entry('jetty', 'The jetty', { parentId: 'harbour' });
const ALL = [harbour, breakwater, wreck, jetty];

describe('the sheet’s words', () => {
  // Purpose: an amount reads as words, one turn singular and any other count plural, 999 included.
  it('says a time in words', () => {
    expect([timeWords(1, 'turn'), timeWords(3, 'turn'), timeWords(0, 'turn'), timeWords(999, 'turns'), timeWords(2, 'hour')]).toEqual(['1 turn', '3 turns', '0 turns', '999 turns', '2 hours']);
  });

  // Purpose: the Takes line adds an obstacle's extra turns and gives the whole; a way in hours adds the turns without a sum.
  it('says how long a move takes, with an obstacle’s extra turns', () => {
    expect(takesWords({ value: 1, unit: 'turn' }, null)).toBe('1 turn.');
    expect(takesWords({ value: 2, unit: 'turn' }, { extraTurns: 2 })).toBe('2 turns, and 2 more for the obstacle: 4 turns.');
    expect(takesWords({ value: 2, unit: 'turn' }, { extraTurns: 0 })).toBe('2 turns.');
    expect(takesWords({ value: 2, unit: 'hour' }, { extraTurns: 1 })).toBe('2 hours, and 1 turn more for the obstacle.');
  });

  // Purpose: the block's first line is the obstacle's extra time alone, and nothing where it takes none.
  it('says an obstacle’s extra time in its block', () => {
    expect([obstacleExtraWords({ extraTurns: 2 }), obstacleExtraWords({ extraTurns: 0 })]).toEqual(['2 turns more.', '']);
  });

  // Purpose (pf-12f): an obstacle is named by its own name, else by the place its crossing passes, else not at all
  // (the heading is "Obstacle" alone).
  it('names an obstacle: its own name, else the place it passes, else none', () => {
    expect(obstacleNameOf({ name: 'the breakwater’s gap' }, 'The breakwater')).toBe('the breakwater’s gap');
    expect(obstacleNameOf({ name: null }, 'The breakwater')).toBe('The breakwater');
    expect(obstacleNameOf({ name: null }, null)).toBeNull();
    expect(obstacleNameOf({ name: null })).toBeNull();
  });

  // Purpose: a place's name inside a sentence loses only a leading capital "The".
  it('puts a place’s name inside a sentence', () => {
    expect([inSentence('The breakwater'), inSentence('Saltwick Island'), inSentence('Theodora’s steps')]).toEqual(['the breakwater', 'Saltwick Island', 'Theodora’s steps']);
  });
});

describe('the check a move asks for', () => {
  // Purpose: a move that asks for no check has no Then line.
  it('has no Then line with no check', () => {
    expect(thenWords(null)).toBeNull();
  });

  // Purpose (G-27, dg-4): a crossing through a place whose "none" is in force lends no chance.
  it('lends no chance from a place with "none"', () => {
    const quay = entry('quay', '1. The Quay', { encounterCheck: { none: true, note: 'The harbour watch keeps the quay quiet.' } });
    expect(throughCheckOf([quay], 'pack-reed', 'quay', [])).toBeNull();
  });

  // Purpose (#1663; SB8): with the Region's Encounters switch off a crossing lends no chance.
  it('lends no chance where encounters are switched off up the chain', () => {
    const noEncounters: RuleSwitch = { packId: 'pack-reed', entryId: 'harbour', ruleId: 'encounters', which: 'encounters', value: false };
    expect(throughCheckOf(ALL, 'pack-reed', 'breakwater', [])).not.toBeNull();
    expect(throughCheckOf(ALL, 'pack-reed', 'breakwater', [noEncounters])).toBeNull();
  });

  // Purpose (B9; p2p-19, page 24 WY1a): a check that is a roll on its table reads "a roll on Encounters in the harbour."
  // by the table's own name.
  it('says a roll on the table for a check with a table and no chance', () => {
    expect(thenWords({ name: 'Encounters in the harbour', chance: null, roll: 'Encounters in the harbour' })).toBe('a roll on Encounters in the harbour.');
  });

  // Purpose: the Then line names the check and its chance; a way through a place with its own check takes that place's
  // chance, read by placeCheckOf ("with the breakwater's chance", frame 13).
  it('says the check, and the chance of a place the crossing passes', () => {
    const check = { name: 'Encounter check', chance: { die: 'd6', on: [1] } };
    expect(thenWords(check)).toBe('Encounter check, 1 in 6.');
    const through = throughCheckOf(ALL, 'pack-reed', 'breakwater', []);
    expect(through).toEqual({ placeName: 'The breakwater', chance: { die: 'd6', on: [1, 2] } });
    expect(thenWords(check, through)).toBe('Encounter check, with the breakwater’s chance: 2 in 6.');
    expect(thenWords({ name: 'Encounter check', chance: null })).toBe('Encounter check.');
  });

  // Purpose: a place with no check of its own lends no chance (the harbour's above it is the move's check already), and
  // a place not in the entries lends none.
  it('lends no chance from a place without its own check', () => {
    expect(throughCheckOf(ALL, 'pack-reed', 'wreck', [])).toBeNull();
    expect(throughCheckOf(ALL, 'pack-reed', 'nowhere', [])).toBeNull();
    expect(throughCheckOf(ALL, 'pack-reed', null, [])).toBeNull();
  });

  // Purpose (#555; spec reader-faults, "The crossing reads through the rename"): an obstacle's `through` stored before an
  // Update renamed the place still finds that place, by its old id, through the one rename reader ways and `opensAfter`
  // use; the Then line keeps "with the breakwater's chance: 2 in 6", the same answer as before the Update.
  it('lends the chance of a place the crossing names by its old id', () => {
    const renamed = entry('sea-wall', 'The breakwater', { parentId: 'harbour', replaces: ['breakwater'], encounterCheck: { chance: { die: 'd6', on: [1, 2] }, tableId: 'harbour-encounters' } });
    const before = throughCheckOf(ALL, 'pack-reed', 'breakwater', []);
    const after = throughCheckOf([harbour, renamed, wreck, jetty], 'pack-reed', 'breakwater', []);
    expect(after).toEqual({ placeName: 'The breakwater', chance: { die: 'd6', on: [1, 2] } });
    expect(after).toEqual(before);
    expect(thenWords({ name: 'Encounter check', chance: null }, after)).toBe('Encounter check, with the breakwater’s chance: 2 in 6.');
    // A chain loaded from the pack (loadPlaceChain) carries the old ids judged across the whole pack.
    const loaded: ChainEntry = { ...renamed, data: { ...renamed.data, replaces: undefined }, oldIds: ['breakwater'] };
    expect(throughCheckOf([loaded, harbour], 'pack-reed', 'breakwater', [])).toEqual(before);
    // The new id still finds it.
    expect(throughCheckOf([harbour, renamed], 'pack-reed', 'sea-wall', [])).toEqual(before);
  });

  // Purpose (#555): the chance is the renamed place's current one, so a pack that changed it in the Update shows the
  // new chance.
  it('lends the renamed place’s current chance', () => {
    const changed = entry('sea-wall', 'The sea wall', { parentId: 'harbour', replaces: ['breakwater'], encounterCheck: { chance: { die: 'd6', on: [1, 2, 3] } } });
    expect(throughCheckOf([harbour, changed], 'pack-reed', 'breakwater', [])).toEqual({ placeName: 'The sea wall', chance: { die: 'd6', on: [1, 2, 3] } });
  });

  // Purpose (#555): a `through` naming a place that is gone, and that no place lists in its `replaces`, lends no chance,
  // as today; nor does an old id two places both claim (the rename reader gives it to neither).
  it('lends no chance from a place that is gone', () => {
    const renamed = entry('sea-wall', 'The breakwater', { parentId: 'harbour', replaces: ['breakwater'], encounterCheck: { chance: { die: 'd6', on: [1, 2] } } });
    expect(throughCheckOf([harbour, renamed], 'pack-reed', 'old-pier', [])).toBeNull();
    const rival = entry('mole', 'The mole', { parentId: 'harbour', replaces: ['breakwater'], encounterCheck: { chance: { die: 'd6', on: [1] } } });
    expect(throughCheckOf([harbour, renamed, rival], 'pack-reed', 'breakwater', [])).toBeNull();
    // Another pack's place of that old id is not this pack's.
    expect(throughCheckOf([{ ...renamed, packId: 'pack-other' }], 'pack-reed', 'breakwater', [])).toBeNull();
  });

  // Purpose (#555; user stories 2 and 4): a GM's switch on the renamed place, stored under its old id before the Update
  // or its new id after, still counts for that place; and the crossing gives the same answer as before the rename.
  it('reads a switch on the renamed place, before and after the rename', () => {
    const own = { chance: { die: 'd6', on: [1, 2] }, replacesScheduled: true, when: 'eachMove' };
    const old = entry('breakwater', 'The breakwater', { parentId: 'harbour', encounterCheck: own });
    const renamed = entry('sea-wall', 'The breakwater', { parentId: 'harbour', replaces: ['breakwater'], encounterCheck: own });
    const switchOn = (entryId: string): RuleSwitch => ({ packId: 'pack-reed', entryId, ruleId: 'encounterCheck', which: 'inForce', value: false });
    for (const stored of ['breakwater', 'sea-wall']) {
      const switches = [switchOn(stored)];
      const chain = chainOf([harbour, renamed], 'pack-reed', 'sea-wall');
      expect(placeCheckOf(chain, switches)?.inForce).toBe(false);
      expect(throughCheckOf([harbour, renamed], 'pack-reed', 'breakwater', switches)).toEqual(throughCheckOf([harbour, old], 'pack-reed', 'breakwater', [switchOn('breakwater')]));
    }
    expect(throughCheckOf([harbour, renamed], 'pack-reed', 'breakwater', [switchOn('breakwater')])).toEqual({ placeName: 'The breakwater', chance: { die: 'd6', on: [1, 2] } });
  });
});