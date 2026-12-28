// The pack reader for the between-adventures section (#2241; docs/specs/town.md, TWN1). Invented rules only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { timeUnits } from './clock.ts';
import { dawnAndDusk, dayPartsOf, partAt, partStart, readBetweenAdventures, type DayTime } from './betweenAdventures.ts';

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
    },
    lodging: { pay: ['byDay', 'inAdvance', 'onCredit'] },
    coinChanging: true,
    checks: [
      { id: 'lane-check', name: 'Lane trouble', parts: ['glim', 'toil', 'dim'], chance: { die: 'd6', on: [1, 2] }, onHit: { tableId: 'lane-troubles' } },
      { id: 'hush-check', name: 'Hush trouble', parts: ['hush'], chance: { die: 'd6', on: [1] }, onlyWhen: 'active' },
    ],
  },
};

/** A check's `onHit` when the pack writes none: no table, as a mode's check without one reads. */
const noHit = { tableId: null, tableChoices: [], columns: [], regionTables: false, note: null };

describe('the between-adventures section (readBetweenAdventures)', () => {
  // Purpose: each field of the section is read as the pack writes it; a way to pay the app doesn't know is left out.
  it('reads every field', () => {
    expect(readBetweenAdventures([lanternRules])).toEqual({
      time: {
        kind: 'pack',
        parts: [
          { id: 'glim', name: 'Glimmer', hours: 4 },
          { id: 'toil', name: 'Toil', hours: 8 },
          { id: 'dim', name: 'Dimming', hours: 4 },
          { id: 'hush', name: 'Hush', hours: 8 },
        ],
        startsAt: 4,
      },
      lodgingPay: ['byDay', 'inAdvance'],
      coinChanging: true,
      checks: [
        { id: 'lane-check', name: 'Lane trouble', parts: ['glim', 'toil', 'dim'], chance: { die: 'd6', on: [1, 2] }, onlyWhen: null, onHit: { ...noHit, tableId: 'lane-troubles' } },
        { id: 'hush-check', name: 'Hush trouble', parts: ['hush'], chance: { die: 'd6', on: [1] }, onlyWhen: 'active', onHit: noHit },
      ],
      fullDayRest: null,
    });
  });

  // Purpose: the parts of the first design that go (twn-36) are not read, and a pack that still holds them reads as
  // before.
  it('reads nothing of the parts that go', () => {
    const old = {
      ...lanternRules.betweenAdventures,
      time: { ...lanternRules.betweenAdventures.time, block: { hours: 4, visits: 1 } },
      procedure: [{ id: 'step-plan', name: 'Plan the day' }],
      actions: [{ id: 'act-gossip', name: 'Trading rumours', kind: 'settlement' }],
      book: { title: 'Life in the lantern towns', items: [{ ref: 'act-gossip' }] },
    };
    expect(readBetweenAdventures([{ id: 'lantern-rules', betweenAdventures: old }])).toEqual(readBetweenAdventures([lanternRules]));
  });

  // Purpose: a check's onHit.tableId names its table, read as a mode's check reads it (#1175); the encounter-check
  // shape's own tableId stays valid; with neither, the check names no table.
  it('reads the table a check names', () => {
    const chance = { die: 'd6', on: [1] };
    const checks = [
      { id: 'lane-check', name: 'Lane trouble', chance, onHit: { tableId: 'lane-troubles' } },
      { id: 'hush-check', name: 'Hush trouble', chance, tableId: 'hush-troubles' },
      { id: 'well-check', name: 'Well trouble', chance },
    ];
    expect(readBetweenAdventures([{ betweenAdventures: { checks } }]).checks.map((c) => c.onHit.tableId)).toEqual(['lane-troubles', 'hush-troubles', null]);
  });

  // Purpose: "active" means that a character is away from their lodgings; the two older words, a town switch each, mean
  // the same here (the switches go, TWN13); any other word, or none, is a check that always runs.
  it('reads when a check runs', () => {
    const checks = ['active', 'outDay', 'activeNight', 'rainy', undefined].map((onlyWhen, i) => ({ id: `check-${i}`, name: 'Trouble', onlyWhen }));
    expect(readBetweenAdventures([{ betweenAdventures: { checks } }]).checks.map((c) => c.onlyWhen)).toEqual(['active', 'active', 'active', null, null]);
  });

  // Purpose: the top pack's field wins, field by field, as the town is read; a field the top pack lacks comes from below.
  it('takes each field from the top pack that gives it', () => {
    const top = { id: 'reed-overlay', betweenAdventures: { time: { parts: [{ id: 'all', name: 'Whole day', hours: 24 }], startsAt: 0 }, lodging: { pay: ['afterwards'] } } };
    const read = readBetweenAdventures([lanternRules, top]);
    expect(read.time).toEqual({ kind: 'pack', parts: [{ id: 'all', name: 'Whole day', hours: 24 }], startsAt: 0 });
    expect(read.lodgingPay).toEqual(['afterwards']);
    expect(read.checks.map((c) => c.id)).toEqual(['lane-check', 'hush-check']);
    expect(read.coinChanging).toBe(true);
    // A top pack that switches coin changing off wins too.
    expect(readBetweenAdventures([lanternRules, { betweenAdventures: { coinChanging: false } }]).coinChanging).toBe(false);
  });

  // Purpose: an overlay that extends the pack below merges its checks by id, as the town's lists do (ov-1), also when
  // the pack below has no section of its own; an overlay that extends nothing replaces them.
  it('merges an overlay’s checks by id', () => {
    const checks = [{ id: 'hush-check', name: 'Hush trouble, louder' }, { id: 'well-check', name: 'Well trouble' }];
    const overlay = { id: 'lantern-extra', extends: 'lantern-rules', betweenAdventures: { checks } };
    const names = (sets: Record<string, unknown>[]) => readBetweenAdventures(sets).checks.map((c) => c.name);
    expect(names([lanternRules, overlay])).toEqual(['Lane trouble', 'Hush trouble, louder', 'Well trouble']);
    expect(names([{ id: 'lantern-rules' }, overlay])).toEqual(['Hush trouble, louder', 'Well trouble']);
    expect(names([lanternRules, { ...overlay, extends: undefined }])).toEqual(['Hush trouble, louder', 'Well trouble']);
  });

  // Purpose: a stack with no section, or a section with no time, has one flat part named "downtime" (ts-10).
  it('gives one flat part with no section or no time', () => {
    expect(readBetweenAdventures([])).toEqual({ time: { kind: 'flat' }, lodgingPay: [], coinChanging: false, checks: [], fullDayRest: null });
    expect(readBetweenAdventures([{ exploration: {} }]).time).toEqual({ kind: 'flat' });
    expect(readBetweenAdventures([{ betweenAdventures: { coinChanging: true } }]).time).toEqual({ kind: 'flat' });
    expect(dayPartsOf({ kind: 'flat' }, units)).toEqual([{ id: 'downtime', name: 'downtime', start: 6 * HOUR, length: DAY }]);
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

  // Purpose: a part whose option is off is not read; the section's own option switches it all off.
  it('leaves out each part whose option is off', () => {
    const { time, checks } = lanternRules.betweenAdventures;
    const gated = { betweenAdventures: { time: { ...time, option: 'four-parts' }, checks: [{ ...checks[0], option: 'town-rules' }, checks[1]] } };
    const off = readBetweenAdventures([gated], {});
    expect(off.time).toEqual({ kind: 'flat' });
    expect(off.checks.map((c) => c.id)).toEqual(['hush-check']);
    const on = readBetweenAdventures([gated], { 'four-parts': 'on', 'town-rules': 'on' });
    expect(on.time.kind).toBe('pack');
    expect(on.checks).toHaveLength(2);
    expect(readBetweenAdventures([{ betweenAdventures: { ...lanternRules.betweenAdventures, option: 'town-rules' } }], {})).toEqual(readBetweenAdventures([]));
  });

  // Purpose: a field written wrong reads as if it were absent and never breaks the read; an entry with no id or name is
  // left out, never guessed.
  it('leaves out what is written wrong', () => {
    expect(readBetweenAdventures([{ betweenAdventures: { time: 'all day', lodging: 'byDay', coinChanging: 'yes', checks: 'none' } }])).toEqual(readBetweenAdventures([]));
    expect(readBetweenAdventures([{ betweenAdventures: 'busy' }])).toEqual(readBetweenAdventures([]));
    const read = readBetweenAdventures([
      { betweenAdventures: { time: { parts: [{ id: 'p1', name: 'First', hours: 12 }, { name: 'No id', hours: 12 }, 7], startsAt: 'six' }, checks: [{ name: 'No id', chance: { on: [1] } }, { id: 'bare', name: 'Bare', parts: 'day', chance: 1 }] } },
    ]);
    expect(read.time).toEqual({ kind: 'pack', parts: [{ id: 'p1', name: 'First', hours: 12 }], startsAt: 0 });
    expect(read.checks).toEqual([{ id: 'bare', name: 'Bare', parts: [], chance: null, onlyWhen: null, onHit: noHit }]);
  });
});

describe('the part of the day for a time on the clock', () => {
  const time: DayTime = readBetweenAdventures([lanternRules]).time;

  // Purpose: the pack's parts sit end to end from the hour the first starts.
  it('lays the parts out over the day', () => {
    expect(dayPartsOf(time, units).map((p) => [p.id, p.start / HOUR, p.length / HOUR])).toEqual([
      ['glim', 4, 4],
      ['toil', 8, 8],
      ['dim', 16, 4],
      ['hush', 20, 8],
    ]);
  });

  // Purpose: a time on the clock gives its named part, and the day counted from the first part's start.
  it('gives the part for a time', () => {
    const at = (seconds: number) => {
      const found = partAt(seconds, time, units);
      return [found.part.id, found.day];
    };
    expect(at(4 * HOUR)).toEqual(['glim', 0]);
    expect(at(8 * HOUR - 1)).toEqual(['glim', 0]);
    expect(at(8 * HOUR)).toEqual(['toil', 0]);
    expect(at(23 * HOUR)).toEqual(['hush', 0]);
    expect(at(DAY + 3 * HOUR)).toEqual(['hush', 0]);
    expect(at(DAY + 4 * HOUR)).toEqual(['glim', 1]);
    // Before the first part's first start, the clock is in the night of day -1.
    expect(at(0)).toEqual(['hush', -1]);
    expect(partAt(3 * HOUR, { kind: 'threeParts' }, units)).toMatchObject({ part: { id: 'night' }, day: -1 });
    expect(partAt(10 * HOUR, { kind: 'flat' }, units)).toMatchObject({ part: { id: 'downtime' }, day: 0 });
  });

  // Purpose: a part's start on a day is a clock time, and that time reads back as the part.
  it('gives the clock time a part starts', () => {
    expect(partStart('toil', 0, time, units)).toBe(8 * HOUR);
    expect(partStart('hush', 2, time, units)).toBe(2 * DAY + 20 * HOUR);
    expect(partStart('nowhere', 0, time, units)).toBeNull();
    expect(partAt(partStart('dim', 5, time, units)!, time, units)).toMatchObject({ part: { id: 'dim' }, day: 5 });
    expect(partStart('downtime', 1, { kind: 'flat' }, units)).toBe(DAY + 6 * HOUR);
  });
});

describe('a full day of rest (fullDayRest, #2242)', () => {
  const rest = (...days: unknown[]) => readBetweenAdventures(days.map((fullDayRest) => ({ betweenAdventures: { fullDayRest } }))).fullDayRest;

  // Purpose: what a full day gives reads as a number or a die, with the rule's words; the top pack that gives one wins.
  it('reads a number or a die, and the words, from the top pack', () => {
    expect(rest({ heal: 1, text: 'A day by the fire.' })).toEqual({ heal: 1, text: 'A day by the fire.' });
    expect(rest({ heal: 1 }, { heal: ' 1d4 ' }, undefined)).toEqual({ heal: '1d4', text: '' });
  });

  // Purpose: with no such field, or one that says nothing the app can read, there is no full day to choose.
  it('is null when absent or written wrong', () => {
    for (const bad of [undefined, 3, [], {}, { heal: 0 }, { heal: 1.5 }, { heal: 'much' }]) expect(rest(bad)).toBeNull();
    expect(rest({ heal: 'much', text: 'As the herbalist says.' })).toEqual({ heal: null, text: 'As the herbalist says.' });
  });

  // Purpose: a full day behind an option is there only while the option is on.
  it('waits for its option', () => {
    const set = { betweenAdventures: { fullDayRest: { heal: 2, option: 'slow-days' } } };
    expect(readBetweenAdventures([set]).fullDayRest).toBeNull();
    expect(readBetweenAdventures([set], { 'slow-days': 'on' }).fullDayRest).toEqual({ heal: 2, text: '' });
  });
});

describe('dawn and dusk (dawnAndDusk)', () => {
  const daylight = { sunrise: 7 * 60 + 30, sunset: 17 * 60 };
  const parts = (...list: [string, number][]): DayTime => ({ kind: 'pack', startsAt: 4, parts: list.map(([id, hours]) => ({ id, name: id, hours })) });

  // Purpose: the pack's parts named dawn and dusk come first, before the setting's daylight.
  it('takes the pack’s parts first', () => {
    expect(dawnAndDusk(parts(['dawn', 4], ['day', 8], ['dusk', 4], ['night', 8]), daylight, units)).toEqual({ dawn: 4 * HOUR, dusk: 16 * HOUR });
  });

  // Purpose: with no such part, the setting's sunrise and sunset of the day; the built parts and the flat part have none.
  it('takes the daylight next', () => {
    const fromDaylight = { dawn: 7.5 * HOUR, dusk: 17 * HOUR };
    expect(dawnAndDusk(parts(['glim', 12], ['hush', 12]), daylight, units)).toEqual(fromDaylight);
    expect(dawnAndDusk({ kind: 'threeParts' }, daylight, units)).toEqual(fromDaylight);
    expect(dawnAndDusk({ kind: 'flat' }, daylight, units)).toEqual(fromDaylight);
  });

  // Purpose: with neither, 06:00 and 18:00.
  it('takes 06:00 and 18:00 last', () => {
    expect(dawnAndDusk({ kind: 'flat' }, null, units)).toEqual({ dawn: 6 * HOUR, dusk: 18 * HOUR });
  });

  // Purpose: each hour is found by itself, so a pack with a dawn and no dusk still has both; a part that starts after
  // midnight gives an hour of the day, never one past 24.
  it('finds each hour by itself, within the day', () => {
    expect(dawnAndDusk(parts(['dawn', 12], ['night', 12]), daylight, units)).toEqual({ dawn: 4 * HOUR, dusk: 17 * HOUR });
    expect(dawnAndDusk(parts(['night', 22], ['dawn', 2]), null, units)).toEqual({ dawn: 2 * HOUR, dusk: 18 * HOUR });
  });
});
