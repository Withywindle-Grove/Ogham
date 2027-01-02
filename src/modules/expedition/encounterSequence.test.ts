// The encounter sequence reader and the other side's name (spec encounter-loop, EN1; Testing Decisions, Seam 1).
// Every setting, creature, person, table and number here is invented.
import { describe, expect, it } from 'vitest';
import { readPackJson } from '../library/packFile.ts';
import { distanceAfter, distanceModeOf, distanceOf, distanceRollsOf, encounterSequence, exploredAs, otherSideName, readDistanceRoll, type EncounterStep, type EncounterTable } from './encounterSequence.ts';
import { pointToPoint, readMode, FALLBACK_MODES, type Mode } from './modes.ts';
import type { WayOfExploring } from './wayOfExploring.ts';

const fenSteps = [
  { id: 'fen-surprise', kind: 'surprise', name: 'Caught unawares', text: 'Each side rolls a die in the reeds.', source: 'Fen Rules, p. 41' },
  { id: 'fen-distance', kind: 'distance', name: 'How far off', text: 'The mist hides them until close.' },
  { id: 'fen-initiative', kind: 'initiative', name: 'Who moves first', text: 'Both sides roll; the higher acts.' },
  { id: 'fen-actions', kind: 'actions', name: 'What they do', text: 'Roll for their mood.', tableId: 'fen-moods', modifier: { column: 'parley' } },
];

const moodRows = [
  { min: 2, max: 3, result: 'Hostile', meaning: 'Attacks at once' },
  { min: 4, max: 6, result: 'Wary', meaning: 'Keeps its distance' },
  { min: 7, max: 8, result: 'Neutral', meaning: 'Waits to see' },
  { min: 9, max: 11, result: 'Curious', meaning: 'Comes closer to look' },
  { min: 12, max: 12, result: 'Friendly', meaning: 'Offers to talk' },
];

const moods: EncounterTable = { packEntryId: 'fen-moods', name: 'Moods in the fen', data: { die: '2d6', note: 'Add the parley modifier.', uses: ['encounters.reaction'], rows: moodRows } };

const fenRules = { id: 'fen-rules', encounterSequence: fenSteps, abilityModifiers: { WIT: [{ range: '3-8', parley: -1 }, { range: '9+', parley: 1 }] } };

const creeping = readMode({ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, distanceUnit: 'feet', distanceRoll: '1d8 * 10' })!;
const roaming = readMode({ id: 'roam', name: 'Roaming', step: { value: 1, unit: 'day' } })!;

const read = (over: { rulesSets?: Record<string, unknown>[]; mode?: Mode; tables?: EncounterTable[] } = {}): EncounterStep[] =>
  encounterSequence({ rulesSets: (over.rulesSets ?? [fenRules]).map((rules) => ({ shortName: '', rules })), mode: over.mode ?? creeping, tables: over.tables ?? [moods] });

const kinds = (steps: EncounterStep[]) => steps.map((s) => s.kind);

describe('the encounter sequence a campaign shows', () => {
  // Purpose: a pack with all four steps gives four sheets in its own order, each with the book's heading, words and
  // page, the five reaction rows, the mode's unit, the roll's average and the size of a step.
  it("returns the pack's four steps in order, with the reaction rows and the distance's numbers", () => {
    const steps = read();
    expect(steps.map((s) => [s.kind, s.heading, s.text, s.source])).toEqual([
      ['surprise', 'Caught unawares', 'Each side rolls a die in the reeds.', 'Fen Rules, p. 41'],
      ['distance', 'How far off', 'The mist hides them until close.', null],
      ['initiative', 'Who moves first', 'Both sides roll; the higher acts.', null],
      ['actions', 'What they do', 'Roll for their mood.', null],
    ]);
    const distance = steps[1]!;
    expect(distance.kind === 'distance' && distance.distance).toEqual({ unit: 'feet', average: 45, step: 10 });
    const actions = steps[3]!;
    expect(actions.kind === 'actions' && actions.reaction?.rows).toEqual([
      { range: '2–3', result: 'Hostile', meaning: 'Attacks at once' },
      { range: '4–6', result: 'Wary', meaning: 'Keeps its distance' },
      { range: '7–8', result: 'Neutral', meaning: 'Waits to see' },
      { range: '9–11', result: 'Curious', meaning: 'Comes closer to look' },
      { range: '12', result: 'Friendly', meaning: 'Offers to talk' },
    ]);
  });

  // Purpose: with no encounterSequence anywhere, the four sheets show under the app's plain headings and carry no rule words.
  it('falls back to four plain headings with no words when no pack has a sequence', () => {
    const steps = read({ rulesSets: [{ id: 'bare' }] });
    expect(steps.map((s) => [s.kind, s.heading, s.text, s.source])).toEqual([
      ['surprise', 'Surprise', null, null],
      ['distance', 'Distance', null, null],
      ['initiative', 'Initiative', null, null],
      ['actions', 'Reaction', null, null],
    ]);
  });

  // Purpose: a step the pack leaves out is not shown, so the run counts three sheets, not four.
  it('leaves out a step the pack leaves out', () => {
    const steps = read({ rulesSets: [{ encounterSequence: fenSteps.filter((s) => s.kind !== 'distance') }] });
    expect(kinds(steps)).toEqual(['surprise', 'initiative', 'actions']);
  });

  // Purpose: a step whose kind the app doesn't know keeps its place and its words, to be shown with one plain Next.
  it('keeps an unknown kind in its place as a step of words', () => {
    const odd = { id: 'fen-signs', kind: 'signs', name: 'Signs in the mud', text: 'Look for tracks first.' };
    const steps = read({ rulesSets: [{ encounterSequence: [fenSteps[0], odd, ...fenSteps.slice(1)] }] });
    expect(kinds(steps)).toEqual(['surprise', 'other', 'distance', 'initiative', 'actions']);
    expect(steps[1]).toMatchObject({ kind: 'other', heading: 'Signs in the mud', text: 'Look for tracks first.' });
  });

  // Purpose: an actions step that names no table takes the first reaction table in the campaign's pack order.
  it('takes the first encounters.reaction table in pack order when the step names none', () => {
    const lower: EncounterTable = { packEntryId: 'zine-moods', name: 'Zine moods', data: { die: 'd6', uses: 'encounters.reaction', rows: [{ min: 1, max: 6, result: 'Grumpy' }] } };
    const notReaction: EncounterTable = { packEntryId: 'fen-weather', name: 'Fen weather', data: { die: 'd6', uses: ['world.weather'], rows: [{ min: 1, max: 6, result: 'Fog' }] } };
    const noTable = { encounterSequence: fenSteps.map((s) => (s.kind === 'actions' ? { ...s, tableId: undefined } : s)) };
    const steps = read({ rulesSets: [noTable], tables: [notReaction, moods, lower] });
    const actions = steps.find((s) => s.kind === 'actions')!;
    expect(actions.kind === 'actions' && actions.reaction?.rows.map((r) => r.result)).toEqual(['Hostile', 'Wary', 'Neutral', 'Curious', 'Friendly']);
    // The older `use` is read as `uses` (07, table uses registry).
    const old: EncounterTable = { ...lower, data: { ...lower.data, uses: undefined, use: 'encounters.reaction' } };
    const fromOld = read({ rulesSets: [noTable], tables: [notReaction, old] }).find((s) => s.kind === 'actions')!;
    expect(fromOld.kind === 'actions' && fromOld.reaction?.rows.map((r) => r.result)).toEqual(['Grumpy']);
  });

  // Purpose: the step's own tableId wins over a reaction table found by its use.
  it("reads the step's own table first", () => {
    const other: EncounterTable = { packEntryId: 'zine-moods', name: 'Zine moods', data: { die: 'd6', uses: ['encounters.reaction'], rows: [{ min: 1, max: 6, result: 'Grumpy' }] } };
    const actions = read({ tables: [other, moods] }).find((s) => s.kind === 'actions')!;
    expect(actions.kind === 'actions' && actions.reaction?.table).toEqual({ id: 'fen-moods', name: 'Moods in the fen' });
  });

  // Purpose (#905, arch2-7): a step naming its table by an id the table had before (its `replaces`) still reads that
  // table, not the first reaction table found by its use.
  it("reads the step's own table renamed since, by its old id", () => {
    const other: EncounterTable = { packEntryId: 'zine-moods', name: 'Zine moods', data: { die: 'd6', uses: ['encounters.reaction'], rows: [{ min: 1, max: 6, result: 'Grumpy' }] } };
    const renamed: EncounterTable = { ...moods, packEntryId: 'fen-moods-2', data: { ...moods.data, replaces: ['fen-moods'] } };
    const actions = read({ tables: [other, renamed] }).find((s) => s.kind === 'actions')!;
    expect(actions.kind === 'actions' && actions.reaction?.table).toEqual({ id: 'fen-moods-2', name: 'Moods in the fen' });
  });

  // Purpose: the actions step returns the modifier column it names, and none when it names none (SB-6).
  it("returns the actions step's modifier column, or none", () => {
    const named = read().find((s) => s.kind === 'actions')!;
    expect(named.kind === 'actions' && named.modifierColumn).toBe('parley');
    const plain = read({ rulesSets: [{ encounterSequence: fenSteps.map((s) => (s.kind === 'actions' ? { ...s, modifier: undefined } : s)) }] }).find((s) => s.kind === 'actions')!;
    expect(plain.kind === 'actions' && plain.modifierColumn).toBeNull();
  });

  // Purpose: with no reaction table, the actions step keeps its words (for one plain Done); with neither, it is left out.
  it('keeps the actions words with no table, and leaves the step out with neither', () => {
    const steps = read({ tables: [] });
    const actions = steps.find((s) => s.kind === 'actions')!;
    expect(actions).toMatchObject({ kind: 'actions', text: 'Roll for their mood.', reaction: null });
    const bare = read({ rulesSets: [{ encounterSequence: fenSteps.map((s) => (s.kind === 'actions' ? { id: s.id, kind: 'actions', name: s.name } : s)) }], tables: [] });
    expect(kinds(bare)).toEqual(['surprise', 'distance', 'initiative']);
    expect(kinds(read({ rulesSets: [{}], tables: [] }))).toEqual(['surprise', 'distance', 'initiative']);
  });

  // Purpose: the reaction table's note is never shown, and a row that leads to another table is a row like the others
  // that opens nothing (enc-14).
  it("drops the table's note and gives a row with next no link", () => {
    const withNext: EncounterTable = { ...moods, data: { ...moods.data, rows: moodRows.map((r, i) => (i === 4 ? { ...r, next: { default: 'fen-friends' }, tableId: 'fen-friends' } : r)) } };
    const actions = read({ tables: [withNext] }).find((s) => s.kind === 'actions')!;
    expect(actions.kind === 'actions' && actions.reaction).toEqual({
      table: { id: 'fen-moods', name: 'Moods in the fen' },
      rows: [
        { range: '2–3', result: 'Hostile', meaning: 'Attacks at once' },
        { range: '4–6', result: 'Wary', meaning: 'Keeps its distance' },
        { range: '7–8', result: 'Neutral', meaning: 'Waits to see' },
        { range: '9–11', result: 'Curious', meaning: 'Comes closer to look' },
        { range: '12', result: 'Friendly', meaning: 'Offers to talk' },
      ],
    });
    expect(JSON.stringify(actions)).not.toContain('Add the parley modifier.');
  });

  // Purpose: a supplement that changes one step by its id changes that step's words and keeps the pack's order.
  it("merges a supplement's step by id over the setting's, keeping the order", () => {
    const supplement = { id: 'zine-rules', extends: 'fen-rules', encounterSequence: [{ id: 'fen-distance', kind: 'distance', name: 'How far off', text: 'The zine says: further in fog.' }] };
    const steps = read({ rulesSets: [fenRules, supplement] });
    expect(kinds(steps)).toEqual(['surprise', 'distance', 'initiative', 'actions']);
    expect(steps[1]!.text).toBe('The zine says: further in fog.');
    expect(steps[0]!.text).toBe('Each side rolls a die in the reeds.');
  });

  // Purpose: a supplement's new step joins the end of the merged list.
  it("appends a supplement's new step", () => {
    const supplement = { encounterSequence: [{ id: 'zine-parley', kind: 'parley', name: 'A word first', text: 'Someone may call out.' }] };
    expect(kinds(read({ rulesSets: [fenRules, supplement] }))).toEqual(['surprise', 'distance', 'initiative', 'actions', 'other']);
  });

  // Purpose (#935; cef-6): each step's source names the book of the pack the step came from: a bare page after the
  // pack's short name, a code by the pack's sources map, a list of pages as one line; a pack that writes its own name
  // there says it once; a step a supplement changes names the supplement; a step with no source has none.
  it("names each step's own book in its source", () => {
    const step = (id: string, source?: unknown) => ({ id, kind: id, text: 'Words.', source });
    const sets = [
      { shortName: 'Fen Almanac', rules: { encounterSequence: [step('surprise', 'p. 41'), step('distance', 'p. 42'), step('initiative', 'Fen Almanac, p. 43'), step('omens', ['p. 44', 'p. 46']), step('parley')] } },
      { shortName: 'Reed Zine', titles: { z2: 'The Second Reed Zine' }, rules: { encounterSequence: [step('distance', 'p. 7'), step('dusk', 'z2 p. 9')] } },
    ];
    const steps = encounterSequence({ rulesSets: sets, mode: creeping, tables: [] });
    expect(steps.map((s) => [s.id, s.source])).toEqual([
      ['surprise', 'Fen Almanac, p. 41'],
      ['distance', 'Reed Zine, p. 7'],
      ['initiative', 'Fen Almanac, p. 43'],
      ['omens', 'Fen Almanac, p. 44, p. 46'],
      ['parley', null],
      ['dusk', 'The Second Reed Zine, p. 9'],
    ]);
  });

  // Purpose: rule words written as blocks (pf-18) are returned as blocks, as rule text is everywhere.
  it('keeps rule words written as blocks', () => {
    const blocks = { blocks: [{ p: 'Each side rolls.' }] };
    const steps = read({ rulesSets: [{ encounterSequence: [{ id: 's', kind: 'surprise', text: blocks }] }] });
    expect(steps[0]).toMatchObject({ kind: 'surprise', heading: 'Surprise', text: { blocks: [{ kind: 'p', text: 'Each side rolls.' }] } });
  });
});

describe("the distance's unit and numbers", () => {
  // Purpose: the mode's own unit is shown as the pack wrote it.
  it("uses the mode's own unit", () => {
    expect(distanceOf(readMode({ id: 'm', step: { value: 1, unit: 'day' }, distanceUnit: 'paces' })!).unit).toBe('paces');
  });

  // Purpose: with no unit, a Dungeon reads feet and any other way of exploring yards (SB1), whatever the mode's step;
  // where only the mode is known, a turn-or-shorter one is a Dungeon, a longer one and the app's point to point are not.
  it('falls back to feet in a Dungeon, yards elsewhere', () => {
    expect((['dungeon', 'wilderness', 'waterborne'] as const).map((way) => distanceOf(roaming, way).unit)).toEqual(['feet', 'yards', 'yards']);
    expect(distanceOf(readMode({ id: 'm', step: { value: 1, unit: 'turn' } })!).unit).toBe('feet');
    expect(distanceOf(readMode({ id: 'm', step: { value: 10, unit: 'minutes' } })!).unit).toBe('feet');
    expect(distanceOf(roaming).unit).toBe('yards');
    expect(distanceOf(readMode({ id: 'm', step: { value: 1, unit: 'hour' } })!).unit).toBe('yards');
    expect(distanceOf(pointToPoint([roaming])).unit).toBe('yards');
    expect(distanceOf(FALLBACK_MODES[0]!).unit).toBe('feet');
    expect(distanceOf(FALLBACK_MODES[1]!).unit).toBe('yards');
  });

  // Purpose: with no roll, or one the app can't read, the field opens empty and steps by 1.
  it('opens empty with steps of 1 for no roll or an unreadable one', () => {
    expect(distanceOf(roaming)).toEqual({ unit: 'yards', average: null, step: 1 });
    for (const roll of ['2d6+4', 'a lot', 'd8 * 10', '1d8 / 2', '0d6', '1d8 * 0', '1d8 * 2.5'])
      expect(distanceOf(readMode({ id: 'm', step: { value: 1, unit: 'turn' }, distanceRoll: roll })!), roll).toEqual({ unit: 'feet', average: null, step: 1 });
  });

  // Purpose: the average is n × (sides + 1) ÷ 2 × multiplier, rounded down to a whole number (hard rule 8).
  it('rounds an average that is not whole down', () => {
    expect(readDistanceRoll('1d8 * 10')).toEqual({ count: 1, sides: 8, multiplier: 10, average: 45 });
    expect(readDistanceRoll('2d6')).toEqual({ count: 2, sides: 6, multiplier: 1, average: 7 });
    expect(readDistanceRoll('1d6')).toEqual({ count: 1, sides: 6, multiplier: 1, average: 3 });
    expect(readDistanceRoll('3d4*5')!.average).toBe(37);
    expect(readDistanceRoll('1d6 * 3')).toEqual({ count: 1, sides: 6, multiplier: 3, average: 10 });
  });
});

describe('the distance when someone is surprised (es-1, ES1)', () => {
  const wary = (roll: Record<string, unknown> = { distanceRollSurprised: '1d6 * 5' }) => readMode({ id: 'creep', step: { value: 1, unit: 'turn' }, distanceUnit: 'feet', distanceRoll: '1d8 * 10', ...roll })!;

  // Purpose: the mode reader keeps the second roll exactly as the pack wrote it, beside the first.
  it('keeps distanceRollSurprised as written', () => {
    expect(wary()).toMatchObject({ distanceRoll: '1d8 * 10', distanceRollSurprised: '1d6 * 5' });
    expect(wary({ distanceRollSurprised: ' 2d6+4 ' }).distanceRollSurprised).toBe('2d6+4');
    expect(wary({ distanceRollSurprised: undefined })).not.toHaveProperty('distanceRollSurprised');
  });

  // Purpose: when the party, the other side or both are surprised, the field opens at the surprised roll's average and steps by its multiplier, flagged as that roll.
  it("opens at the surprised roll's numbers when anyone is surprised", () => {
    for (const surprise of ['party', 'others', 'both'] as const)
      expect(distanceAfter(distanceOf(wary()), surprise), surprise).toEqual({ unit: 'feet', average: 17, step: 5, surprisedRoll: true });
  });

  // Purpose: with nobody surprised, or no surprise answer in this run, the numbers are the normal roll's, as built.
  it('keeps the normal roll with Neither or no surprise answer', () => {
    for (const surprise of ['neither', null] as const)
      expect(distanceAfter(distanceOf(wary()), surprise), String(surprise)).toEqual({ unit: 'feet', average: 45, step: 10, surprisedRoll: false });
  });

  // Purpose: with no surprised roll, or one the app can't read, a surprise changes nothing: the numbers are as built.
  it('keeps the normal roll when the surprised roll is missing or unreadable', () => {
    for (const roll of [{}, { distanceRollSurprised: '2d6+4' }, { distanceRollSurprised: 'close' }, { distanceRollSurprised: '1d4 * 0' }])
      expect(distanceAfter(distanceOf(wary(roll)), 'party'), JSON.stringify(roll)).toEqual({ unit: 'feet', average: 45, step: 10, surprisedRoll: false });
  });

  // Purpose: a readable surprised roll on a mode whose normal roll is missing still gives the surprised numbers, and Neither then opens empty, as built.
  it('reads the surprised roll even without a normal one', () => {
    const only = readMode({ id: 'm', step: { value: 1, unit: 'day' }, distanceRollSurprised: '1d6 * 10' })!;
    expect(distanceAfter(distanceOf(only), 'both')).toEqual({ unit: 'yards', average: 35, step: 10, surprisedRoll: true });
    expect(distanceAfter(distanceOf(only), 'neither')).toEqual({ unit: 'yards', average: null, step: 1, surprisedRoll: false });
  });

  // Purpose (97-G15): the sheet says the way's own rolls from its dice, a multiplier of 1 left out; a roll the app can't read has no words.
  it('says the rolls from the dice', () => {
    expect(distanceRollsOf(wary())).toEqual({ roll: '1d8 × 10', whenSurprised: '1d6 × 5' });
    expect(distanceRollsOf({ distanceRoll: '2d6' })).toEqual({ roll: '2d6', whenSurprised: null });
    expect(distanceRollsOf({ distanceRoll: 'close', distanceRollSurprised: '2d6+4' })).toEqual({ roll: null, whenSurprised: null });
  });

  // Purpose: the distance step the sheets read carries the surprised roll's numbers, so the sheet can open at them once the run's surprise answer is known.
  it("carries the surprised roll's numbers on the distance step", () => {
    const step = read({ mode: wary() }).find((s) => s.kind === 'distance');
    expect(step?.kind === 'distance' && step.distance).toEqual({ unit: 'feet', average: 45, step: 10, whenSurprised: { average: 17, step: 5 } });
  });
});

describe('the rest and camp of the way a place is explored (SB1, #1670)', () => {
  const rested = (id: string, unit: string, every: number, camp?: object) =>
    readMode({ id, name: id, step: { value: 1, unit }, rest: { every: { value: every, unit: `${unit}s` }, length: { value: 1, unit } }, ...(camp ? { camp } : {}) })!;
  const delving = rested('delve', 'turn', 6);
  const crossing = rested('cross', 'day', 7, { procedure: [{ id: 'fire', text: 'Light a fire.' }] });
  const modes = [delving, crossing];

  // Purpose: a Dungeon entered on a day's journey rests as the setting's turn-by-turn method says, and the step stays the
  // journey's own; a method that suits the way is given back as it is.
  it("takes the rest and camp of the way's own method, and keeps the step", () => {
    expect(crossing.camp).not.toBeNull();
    const inside = exploredAs(crossing, 'dungeon', null, modes);
    expect([inside.rest, inside.camp, inside.step]).toEqual([delving.rest, null, crossing.step]);
    const outside = exploredAs(delving, 'wilderness', null, modes);
    expect([outside.rest, outside.camp?.procedure, outside.step]).toEqual([crossing.rest, crossing.camp?.procedure, delving.step]);
    expect(exploredAs(crossing, 'wilderness', null, modes)).toBe(crossing);
  });

  // Purpose: point to point already reads the setting's method for its way, and a town keeps its own; a setting with no
  // method for the way changes nothing.
  it('leaves point to point, a town and a setting with no method for the way as they are', () => {
    const p2p = pointToPoint(modes);
    expect(exploredAs(p2p, 'dungeon', null, modes)).toBe(p2p);
    const town = readMode({ id: 'town', name: 'About town', step: { value: 1, unit: 'partOfDay' } })!;
    expect(exploredAs(town, 'dungeon', null, modes)).toBe(town);
    expect(exploredAs(crossing, 'dungeon', null, [crossing])).toBe(crossing);
  });
});

describe("the distance's unit from the way of exploring (SB1, EB3)", () => {
  const trudging = readMode({ id: 'trudge', name: 'Trudging', step: { value: 1, unit: 'day' }, distanceUnit: 'yards', distanceRoll: '2d6 * 10' })!;
  const townDay = readMode({ id: 'town', name: 'About town', step: { value: 1, unit: 'partOfDay' }, distanceUnit: 'paces' })!;
  const modes = [creeping, trudging];
  const p2p = pointToPoint(modes);
  const DUNGEON = { unit: 'feet', average: 45, step: 10 };
  const OUTSIDE = { unit: 'yards', average: 70, step: 10 };
  const unitAt = (way: WayOfExploring, { area = null, from = modes, mode = p2p, inTown = false }: { area?: Parameters<typeof distanceModeOf>[2]; from?: readonly Mode[]; mode?: Mode; inTown?: boolean } = {}) =>
    distanceOf(distanceModeOf(mode, way, area, from, inTown), way);

  // Purpose: played point to point, a Dungeon reads the setting's turn-by-turn mode, the other two ways its longer one.
  it("reads point to point by the setting's mode for the way", () => {
    expect(unitAt('dungeon')).toEqual(DUNGEON);
    expect(unitAt('wilderness')).toEqual(OUTSIDE);
    expect(unitAt('waterborne')).toEqual(OUTSIDE);
  });

  // Purpose: the mode the pack marks for the Area's kind comes before the setting's first one, but only where it suits
  // the way: a Dungeon inside a point-to-point Area doesn't read that Area's hour-long mode. A town's mode never lends.
  it("follows the pack's mark for the Area where it suits the way, and passes over a town's mode", () => {
    const marked = readMode({ id: 'wade', name: 'Wading', step: { value: 1, unit: 'hour' }, distanceUnit: 'paces', forArea: 'pointToPoint' })!;
    const area = { mode: 'pointToPoint' as const };
    expect(unitAt('wilderness', { area, from: [creeping, trudging, marked] }).unit).toBe('paces');
    expect(unitAt('dungeon', { area, from: [creeping, trudging, marked] })).toEqual(DUNGEON);
    expect(unitAt('wilderness', { area, from: [creeping, townDay, trudging] })).toEqual(OUTSIDE);
  });

  // Purpose: where the setting has no mode for the way, the unit still follows the way and the field opens empty.
  it('opens empty where the setting has no mode for the way', () => {
    expect(unitAt('dungeon', { from: [roaming] })).toEqual({ unit: 'feet', average: null, step: 1 });
    expect(unitAt('wilderness', { from: [creeping] })).toEqual({ unit: 'yards', average: null, step: 1 });
  });

  // Purpose: a setting's own mode in play is read where it suits the way, even when it isn't the first; where the place
  // is explored another way, the setting's mode for that way is read instead.
  it("keeps a setting's own mode that suits the way, and changes one that doesn't", () => {
    const wading = readMode({ id: 'wade', name: 'Wading', step: { value: 1, unit: 'hour' }, distanceUnit: 'paces' })!;
    expect(unitAt('waterborne', { mode: wading, from: [...modes, wading] }).unit).toBe('paces');
    expect(unitAt('wilderness', { mode: creeping })).toEqual(OUTSIDE);
    expect(unitAt('dungeon', { mode: trudging })).toEqual(DUNGEON);
  });

  // Purpose (#2049; Francis, 2026-12-23): in a settlement the town way's distance comes before the outdoor one, played
  // point to point or by the setting's outdoor mode, and before the mode marked for its Area; a cellar there keeps the
  // dungeon's, and a place outside a settlement the outdoor one.
  it("reads the town way's distance in a settlement, outside a Dungeon there", () => {
    const town = readMode({ id: 'town', name: 'About town', step: { value: 1, unit: 'partOfDay' }, distanceUnit: 'paces', distanceRoll: '1d4 * 5' })!;
    const from = [creeping, trudging, town];
    const TOWN = { unit: 'paces', average: 12, step: 5 };
    expect(unitAt('wilderness', { from, inTown: true })).toEqual(TOWN);
    expect(unitAt('wilderness', { from, inTown: true, mode: trudging })).toEqual(TOWN);
    const marked = readMode({ id: 'wade', name: 'Wading', step: { value: 1, unit: 'hour' }, distanceUnit: 'feet', forArea: 'pointToPoint' })!;
    expect(unitAt('wilderness', { area: { mode: 'pointToPoint' }, from: [marked, ...from], inTown: true })).toEqual(TOWN);
    expect(unitAt('dungeon', { from, inTown: true })).toEqual(DUNGEON);
    expect(unitAt('wilderness', { from })).toEqual(OUTSIDE);
  });

  // Purpose (#2049): of two town ways the one in play is read; one that gives neither unit nor roll is passed over, in
  // play too, and with no other the outdoor distance stays. A unit alone opens empty in that unit; a roll alone, in yards.
  it('passes over a town way with no distance', () => {
    const plain = readMode({ id: 'town', name: 'About town', step: { value: 1, unit: 'partOfDay' } })!;
    expect(unitAt('wilderness', { from: [creeping, plain, trudging], inTown: true })).toEqual(OUTSIDE);
    expect(unitAt('wilderness', { from: [creeping, plain, trudging], mode: plain, inTown: true })).toEqual(OUTSIDE);
    expect(unitAt('wilderness', { from: [plain, townDay, trudging], inTown: true })).toEqual({ unit: 'paces', average: null, step: 1 });
    const rolled = readMode({ id: 'town', name: 'About town', step: { value: 1, unit: 'partOfDay' }, distanceRoll: '1d4 * 5' })!;
    expect(unitAt('wilderness', { from: [trudging, rolled], inTown: true })).toEqual({ unit: 'yards', average: 12, step: 5 });
    const market = readMode({ id: 'market', name: 'Market day', step: { value: 1, unit: 'partOfDay' }, distanceUnit: 'stalls' })!;
    expect(unitAt('wilderness', { from: [townDay, market], mode: market, inTown: true }).unit).toBe('stalls');
  });
});

describe("the other side's name", () => {
  const lurker = { kind: 'statBlock', id: 'bog-lurker', name: 'Bog lurker', data: { shortName: 'Lurkers', hp: '3d8' } };
  const hound = { kind: 'statBlock', id: 'mire-hound', name: 'Mire hound', data: { hp: '2d8' } };
  const oswy = { kind: 'npc', id: 'oswy', name: 'Oswy the reed-cutter', data: { shortName: 'Oswy' } };

  // Purpose: one kind gives its short name, else its name as written.
  it('gives one kind its short name, else its name', () => {
    expect(otherSideName([lurker])).toBe('Lurkers');
    expect(otherSideName([lurker, lurker])).toBe('Lurkers');
    expect(otherSideName([oswy])).toBe('Oswy');
    expect(otherSideName([hound])).toBe('Mire hound');
  });

  // Purpose: two or more kinds, or none the packs name, read "The others".
  it('says "The others" for two kinds or none', () => {
    expect(otherSideName([lurker, hound])).toBe('The others');
    expect(otherSideName([])).toBe('The others');
    expect(otherSideName([{ kind: 'statBlock', id: 'gone', name: null, data: null }])).toBe('The others');
  });
});

describe('the importer keeps the four fields', () => {
  // Purpose: the importer passes each entry whole, so the sequence, the mode's unit and roll, and both short names
  // survive an import with no migration.
  it('keeps encounterSequence, distanceUnit, distanceRoll and shortName', () => {
    const file = {
      format: 'tabletop-pack',
      formatVersion: 3,
      meta: { id: 'fen', name: 'Fen rules', kind: 'setting' },
      rulesSets: [{ id: 'fen-rules', name: 'Fen rules', encounterSequence: fenSteps, exploration: { modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, distanceUnit: 'feet', distanceRoll: '1d8 * 10' }] } }],
      statBlocks: [{ id: 'bog-lurker', name: 'Bog lurker', shortName: 'Lurkers', hp: '3d8' }],
      npcs: [{ id: 'oswy', name: 'Oswy the reed-cutter', shortName: 'Oswy' }],
    };
    const result = readPackJson(JSON.stringify(file));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const of = (kind: string) => result.pack.entries.find((e) => e.kind === kind)!;
    expect(of('rulesSet').data.encounterSequence).toEqual(fenSteps);
    expect(of('rulesSet').data.exploration).toMatchObject({ modes: [{ distanceUnit: 'feet', distanceRoll: '1d8 * 10' }] });
    expect(of('statBlock').data.shortName).toBe('Lurkers');
    expect(of('npc').data.shortName).toBe('Oswy');
  });
});
