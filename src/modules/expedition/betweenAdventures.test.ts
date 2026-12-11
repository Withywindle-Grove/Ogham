// The pack reader for the between-adventures section (STL1, #1139; spec town-settlement SM1, SM13; ts-10, sb-1).
// Invented rules only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { timeUnits } from './clock.ts';
import { dayPartsOf, partAt, partStart, readBetweenAdventures, resolveRulesRef, type DayTime } from './betweenAdventures.ts';

const units = timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24 });
const HOUR = 3600;
const DAY = 24 * HOUR;

/** An invented rules set with every field of the section. */
const lanternRules = {
  id: 'lantern-rules',
  betweenAdventures: {
    time: {
      parts: [
        { id: 'glim', name: 'Glimmer', hours: 4 },
        { id: 'toil', name: 'Toil', hours: 8 },
        { id: 'dim', name: 'Dimming', hours: 4 },
        { id: 'hush', name: 'Hush', hours: 8 },
      ],
      startsAt: 4,
      block: { hours: 4, visits: 1, who: 'each' },
    },
    lodging: { pay: ['byDay', 'inAdvance', 'onCredit'], shareLimit: 3 },
    coinChanging: true,
    checks: [
      { id: 'lane-check', name: 'Lane trouble', parts: ['glim', 'toil', 'dim'], chance: { die: 'd6', on: [1, 2] }, onlyWhen: 'outDay', onHit: { tableId: 'lane-troubles' } },
      { id: 'hush-check', name: 'Hush trouble', parts: ['hush'], chance: { die: 'd6', on: [1] }, onlyWhen: 'activeNight' },
    ],
    procedure: [
      { id: 'step-plan', name: 'Plan the day', icon: 'list', kind: 'plan', text: 'Each wanderer says where they go.' },
      { id: 'step-check', name: 'Lane trouble', icon: 'dice', kind: 'check', text: 'The GM rolls for the lanes.' },
    ],
    actions: [
      { id: 'act-gossip', name: 'Trading rumours', kind: 'settlement', at: ['tavern', 'well'], text: 'Hear what the town says.', source: 'Lantern rules p. 3' },
      { id: 'act-study', name: 'Long study', kind: 'downtime', at: [], text: 'A week with the books.' },
    ],
    book: {
      title: 'Life in the lantern towns',
      items: [{ id: 'bk-intro', text: 'Towns are safe, mostly.' }, { ref: 'act-gossip' }, { id: 'bk-vault', h: 'The vault' }],
    },
  },
};

/** A check's `onHit` when the pack writes none: no table, as a mode's check without one reads. */
const noHit = { tableId: null, tableChoices: [], columns: [], regionTables: false, note: null };

describe('the between-adventures section (readBetweenAdventures)', () => {
  // Purpose: a check's onHit.tableId names its table, read as a mode's check reads it (#1175); the encounter-check
  // shape's own tableId stays valid; with neither, the check names no table.
  it('reads the table a check names', () => {
    const rules = {
      id: 'lantern-rules',
      betweenAdventures: {
        checks: [
          { id: 'lane-check', name: 'Lane trouble', chance: { die: 'd6', on: [1] }, onHit: { tableId: 'lane-troubles' } },
          { id: 'hush-check', name: 'Hush trouble', chance: { die: 'd6', on: [1] }, tableId: 'hush-troubles' },
          { id: 'well-check', name: 'Well trouble', chance: { die: 'd6', on: [1] } },
        ],
      },
    };
    expect(readBetweenAdventures([rules]).checks.map((c) => c.onHit.tableId)).toEqual(['lane-troubles', 'hush-troubles', null]);
  });

  // Purpose: each field of the section is read as the pack writes it.
  it('reads every field', () => {
    const read = readBetweenAdventures([lanternRules]);
    expect(read.time).toEqual({
      kind: 'pack',
      parts: [
        { id: 'glim', name: 'Glimmer', hours: 4 },
        { id: 'toil', name: 'Toil', hours: 8 },
        { id: 'dim', name: 'Dimming', hours: 4 },
        { id: 'hush', name: 'Hush', hours: 8 },
      ],
      startsAt: 4,
      block: { hours: 4, visits: 1 },
    });
    expect(read.lodgingPay).toEqual(['byDay', 'inAdvance']);
    expect(read.coinChanging).toBe(true);
    expect(read.checks).toEqual([
      { id: 'lane-check', name: 'Lane trouble', parts: ['glim', 'toil', 'dim'], chance: { die: 'd6', on: [1, 2] }, onlyWhen: 'outDay', onHit: { ...noHit, tableId: 'lane-troubles' } },
      { id: 'hush-check', name: 'Hush trouble', parts: ['hush'], chance: { die: 'd6', on: [1] }, onlyWhen: 'activeNight', onHit: noHit },
    ]);
    expect(read.procedure).toEqual([
      { id: 'step-plan', name: 'Plan the day', icon: 'list', kind: 'plan', text: 'Each wanderer says where they go.' },
      { id: 'step-check', name: 'Lane trouble', icon: 'dice', kind: 'check', text: 'The GM rolls for the lanes.' },
    ]);
    expect(read.actions).toEqual([
      { id: 'act-gossip', name: 'Trading rumours', kind: 'settlement', at: ['tavern', 'well'], text: 'Hear what the town says.', source: 'Lantern rules p. 3' },
      { id: 'act-study', name: 'Long study', kind: 'downtime', at: [], text: 'A week with the books.', source: '' },
    ]);
    expect(read.book).toEqual({
      title: 'Life in the lantern towns',
      items: [
        { kind: 'text', id: 'bk-intro', blocks: [{ kind: 'p', lead: '', text: 'Towns are safe, mostly.' }] },
        { kind: 'ref', ref: 'act-gossip' },
        { kind: 'text', id: 'bk-vault', blocks: [{ kind: 'h', text: 'The vault' }] },
      ],
    });
  });

  // Purpose: the block's `who` and the lodging's `shareLimit` are not read (ts-59: a room's own `sleeps` limits a share).
  it('does not read who or shareLimit', () => {
    const read = readBetweenAdventures([lanternRules]);
    expect(JSON.stringify(read)).not.toMatch(/who|shareLimit/);
  });

  // Purpose: the top pack's field wins, field by field, as the town is read; a field the top pack lacks comes from below.
  it('takes each field from the top pack that gives it', () => {
    const top = {
      id: 'reed-overlay',
      betweenAdventures: { time: { parts: [{ id: 'all', name: 'Whole day', hours: 24 }], startsAt: 0 }, actions: [{ id: 'act-fish', name: 'Fishing', kind: 'settlement', text: 'At the weir.' }] },
    };
    const read = readBetweenAdventures([lanternRules, top]);
    expect(read.time).toEqual({ kind: 'pack', parts: [{ id: 'all', name: 'Whole day', hours: 24 }], startsAt: 0, block: null });
    expect(read.actions.map((a) => a.id)).toEqual(['act-fish']);
    expect(read.checks.map((c) => c.id)).toEqual(['lane-check', 'hush-check']);
    expect(read.coinChanging).toBe(true);
    expect(read.book?.title).toBe('Life in the lantern towns');
  });

  // Purpose: an overlay that extends the pack below merges its lists by id, as the town's lists do (ov-1).
  it('merges an overlay’s lists by id', () => {
    const overlay = { id: 'lantern-extra', extends: 'lantern-rules', betweenAdventures: { actions: [{ id: 'act-study', name: 'Longer study', kind: 'downtime', text: 'Two weeks.' }, { id: 'act-bake', name: 'Baking', kind: 'settlement', text: 'Bread.' }] } };
    const read = readBetweenAdventures([lanternRules, overlay]);
    expect(read.actions.map((a) => [a.id, a.name])).toEqual([
      ['act-gossip', 'Trading rumours'],
      ['act-study', 'Longer study'],
      ['act-bake', 'Baking'],
    ]);
  });

  // Purpose: a stack with no section, or a section with no time, has one flat part named "downtime" (ts-10).
  it('gives one flat part with no section or no time', () => {
    expect(readBetweenAdventures([]).time).toEqual({ kind: 'flat' });
    expect(readBetweenAdventures([{ exploration: {} }]).time).toEqual({ kind: 'flat' });
    expect(readBetweenAdventures([{ betweenAdventures: { coinChanging: true } }]).time).toEqual({ kind: 'flat' });
    expect(dayPartsOf({ kind: 'flat' }, units)).toEqual([{ id: 'downtime', name: 'downtime', start: 6 * HOUR, length: DAY, blocks: 1 }]);
  });

  // Purpose: a stack whose settlement mode steps by a part of the day, with no section's time, keeps the built three parts.
  it('keeps three parts for a town mode stepped by the part of the day', () => {
    const townMode = { exploration: { modes: [{ id: 'town', name: 'Town', step: { value: 1, unit: 'partOfDay' } }] } };
    const time = readBetweenAdventures([townMode]).time;
    expect(time).toEqual({ kind: 'threeParts' });
    expect(dayPartsOf(time, units).map((p) => [p.id, p.start / HOUR, p.length / HOUR])).toEqual([
      ['morning', 6, 8],
      ['afternoon', 14, 8],
      ['night', 22, 8],
    ]);
    // The section's own time wins over the mode.
    expect(readBetweenAdventures([townMode, lanternRules]).time.kind).toBe('pack');
  });

  // Purpose: with no coinChanging, a setting cannot change coins (ts-58); empty lists and no book when nothing is said.
  it('reads coinChanging absent as no', () => {
    const read = readBetweenAdventures([{ betweenAdventures: { time: lanternRules.betweenAdventures.time } }]);
    expect(read.coinChanging).toBe(false);
    expect(read.lodgingPay).toEqual([]);
    expect(read.checks).toEqual([]);
    expect(read.procedure).toEqual([]);
    expect(read.actions).toEqual([]);
    expect(read.book).toBeNull();
    expect(readBetweenAdventures([{ betweenAdventures: { coinChanging: 'yes' } }]).coinChanging).toBe(false);
  });

  // Purpose: a part whose option is off is not read; the section's own option switches it all off.
  it('leaves out each part whose option is off', () => {
    const gated = {
      betweenAdventures: {
        time: { ...lanternRules.betweenAdventures.time, option: 'four-parts' },
        book: { ...lanternRules.betweenAdventures.book, option: 'town-rules' },
        checks: [{ ...lanternRules.betweenAdventures.checks[0], option: 'town-rules' }, lanternRules.betweenAdventures.checks[1]],
        procedure: [{ ...lanternRules.betweenAdventures.procedure[0], option: 'town-rules' }],
        actions: [{ ...lanternRules.betweenAdventures.actions[0], option: 'town-rules' }, lanternRules.betweenAdventures.actions[1]],
      },
    };
    const off = readBetweenAdventures([gated], {});
    expect(off.time).toEqual({ kind: 'flat' });
    expect(off.book).toBeNull();
    expect(off.checks.map((c) => c.id)).toEqual(['hush-check']);
    expect(off.procedure).toEqual([]);
    expect(off.actions.map((a) => a.id)).toEqual(['act-study']);

    const on = readBetweenAdventures([gated], { 'four-parts': 'on', 'town-rules': 'on' });
    expect(on.time.kind).toBe('pack');
    expect(on.book?.items).toHaveLength(3);
    expect(on.checks).toHaveLength(2);
    expect(on.actions).toHaveLength(2);

    const sectionOff = readBetweenAdventures([{ betweenAdventures: { ...lanternRules.betweenAdventures, option: 'town-rules' } }], {});
    expect(sectionOff.time).toEqual({ kind: 'flat' });
    expect(sectionOff.coinChanging).toBe(false);
    expect(sectionOff.actions).toEqual([]);
  });

  // Purpose: entries without an id or name are left out, never guessed; an action kind other than the two is left out.
  it('leaves out entries written wrong', () => {
    const read = readBetweenAdventures([
      {
        betweenAdventures: {
          time: { parts: [{ id: 'p1', name: 'First', hours: 12 }, { name: 'No id', hours: 12 }], startsAt: 6 },
          checks: [{ name: 'No id', parts: [], chance: { on: [1] } }],
          actions: [{ id: 'a1', name: 'Odd', kind: 'festival', text: '' }, { id: 'a2', name: 'Plain', kind: 'settlement' }],
          book: { title: 'Rules', items: [{ ref: '' }, 7, { id: 'empty' }] },
        },
      },
    ]);
    expect(read.time).toEqual({ kind: 'pack', parts: [{ id: 'p1', name: 'First', hours: 12 }], startsAt: 6, block: null });
    expect(read.checks).toEqual([]);
    expect(read.actions.map((a) => a.id)).toEqual(['a2']);
    expect(read.book).toEqual({ title: 'Rules', items: [] });
  });
});

describe('a rulesRef (resolveRulesRef)', () => {
  // Purpose: a stored place's rulesRef opens a book item that holds text, or an action; anything else is nothing.
  it('resolves to a book item or an action', () => {
    const read = readBetweenAdventures([lanternRules]);
    expect(resolveRulesRef(read, 'bk-intro')).toEqual({ kind: 'book', item: read.book!.items[0] });
    expect(resolveRulesRef(read, 'act-study')).toEqual({ kind: 'action', action: read.actions[1] });
    expect(resolveRulesRef(read, 'nowhere')).toBeNull();
    expect(resolveRulesRef(read, '')).toBeNull();
  });
});

describe('the part of the day and the block for a time on the clock', () => {
  const time: DayTime = readBetweenAdventures([lanternRules]).time;

  // Purpose: the pack's parts sit end to end from the hour the first starts, each with the blocks it holds.
  it('lays the parts out over the day', () => {
    expect(dayPartsOf(time, units).map((p) => [p.id, p.start / HOUR, p.length / HOUR, p.blocks])).toEqual([
      ['glim', 4, 4, 1],
      ['toil', 8, 8, 2],
      ['dim', 16, 4, 1],
      ['hush', 20, 8, 2],
    ]);
  });

  // Purpose: a time on the clock gives its named part, the block in it, and the day counted from the first part's start.
  it('gives the part and the block for a time', () => {
    const at = (seconds: number) => {
      const found = partAt(seconds, time, units);
      return [found.part.id, found.block, found.day];
    };
    expect(at(4 * HOUR)).toEqual(['glim', 0, 0]);
    expect(at(8 * HOUR)).toEqual(['toil', 0, 0]);
    expect(at(12 * HOUR + 1)).toEqual(['toil', 1, 0]);
    expect(at(23 * HOUR)).toEqual(['hush', 0, 0]);
    expect(at(DAY + 3 * HOUR)).toEqual(['hush', 1, 0]);
    expect(at(DAY + 4 * HOUR)).toEqual(['glim', 0, 1]);
    // Before the first part's first start, the clock is in the night of day -1.
    expect(at(0)).toEqual(['hush', 1, -1]);
  });

  // Purpose: a part's start on a day is a clock time, and that time reads back as the part's first block.
  it('gives the clock time a part starts', () => {
    expect(partStart('toil', 0, time, units)).toBe(8 * HOUR);
    expect(partStart('hush', 2, time, units)).toBe(2 * DAY + 20 * HOUR);
    expect(partStart('nowhere', 0, time, units)).toBeNull();
    const start = partStart('dim', 5, time, units)!;
    expect(partAt(start, time, units)).toMatchObject({ part: { id: 'dim' }, block: 0, day: 5 });
  });

  // Purpose: with no block from the pack each part is one block; the flat part covers the whole day.
  it('makes each part one block when the pack gives none', () => {
    expect(partAt(10 * HOUR, { kind: 'flat' }, units)).toMatchObject({ part: { id: 'downtime' }, block: 0, day: 0 });
    expect(partAt(3 * HOUR, { kind: 'threeParts' }, units)).toMatchObject({ part: { id: 'night' }, block: 0, day: -1 });
    expect(partStart('downtime', 1, { kind: 'flat' }, units)).toBe(DAY + 6 * HOUR);
  });
});
