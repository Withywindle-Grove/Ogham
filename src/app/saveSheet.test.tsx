// @vitest-environment jsdom
// The save's sheet beside the counted tile (pp-30; row 7 of plans/dec-15-save-bonus.md, its rulings 1, 6 and 11;
// frames 42-26 and 42-25 of december/42, with 42-19 and 42-20 for the words; ticket #635). Seam 2: the sheet rendered
// over the one counting. Purposes, in plain words:
//   1. A sheet opens with the pack's line for this save and writes none of its own; with no line from the pack, none.
//   2. Under Modifiers the class's number at this level comes first, then a row a counted bonus with the number it
//      gives, and the last counted row's number is the head's.
//   3. Under the quiet "Only at times" label, each bonus at times says who gives it, and beside its die what to roll
//      then ("11 or higher"); the bonus every save shares is among them, and the sheet keeps one roll line (#2600).
//   4. Two sources on one condition are one row naming both, with one number, the tile's.
//   5. A character with no class has no class row; a save nothing changes has no Modifiers and keeps the rule as before.
//   6. A row the stop held back says "no lower than 1" (or "no higher than 20" where low rolls succeed), the row that
//      lands on the face says nothing, and an at-times row past the hard end says "21 or higher".
//   7. A picked trait's bonus is a row named by the trait; a condition with a short word is written in its whole words.
//   8. The "otherwise" part is counted and the rest reads "+2 more from Bog folk".
//   9. A shared bonus with a plain number is not said twice: it leaves the rule's lines for its row.
//  10. Without a working (no `rolls.save`) the sheet keeps the built Modifiers lines (saveModifierLines).
//  11. A bonus with a situation reads in its own words, with no "Vs" (#2586), alone or with what the save is against.
// Every name and number is invented (hard rule 2).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { saveModifierLines, saveRules, type Save } from '../modules/characters/play.ts';
import { saveWorking, type SaveWorkingInput } from '../modules/characters/saveWorking.ts';
import { SaveTiles } from './FigureSheets.tsx';

afterEach(cleanup);

const HIGH = { rolls: { save: { die: 'd20', pass: 'atOrOver' } }, saveRule: 'Roll a d20 and meet the number.' };
const LOW = { rolls: { save: { die: 'd20', pass: 'atOrUnder' } } };
const LORE_WARD = { saveModifiers: [{ id: 'ward', name: 'Spell ward', appliesWhen: 'magic', value: { from: 'LOR' } }] };
const save = (key: string, name: string, value: string, note = ''): Save => ({ key, name, short: name, value, note });
const FEVER_NOTE = "When struck by a bog lurker's spit or a cursed draught.";

interface Opts {
  race?: Record<string, unknown> | null;
  klass?: Record<string, unknown> | null;
  rulesSets?: Record<string, unknown>[];
  traits?: { name: string; saveBonus?: unknown }[];
  saves?: Record<string, number>;
  lore?: number;
}

function input({ race = null, klass = { name: 'Lantern Warden' }, rulesSets = [HIGH, LORE_WARD], traits, saves = { F: 13, W: 14, M: 3, B: 19 }, lore = 1 }: Opts): SaveWorkingInput {
  return {
    filled: { ...Object.fromEntries(Object.entries(saves).map(([k, v]) => [`saves.${k}`, v])), 'abilityModifiers.LOR': { saveBonus: lore } },
    rulesSets,
    race,
    raceName: 'Bog folk',
    klass,
    className: klass ? 'Lantern Warden' : null,
    level: 3,
    scores: {},
    label: (k) => (k === 'LOR' ? 'Lore' : k),
    ...(traits ? { traits } : {}),
  };
}

async function openSheet(s: Save, opts: Opts, level: number | null = 3) {
  const into = input(opts);
  const rulesSets = opts.rulesSets ?? [HIGH, LORE_WARD];
  render(
    <SaveTiles
      saves={[s]}
      rules={saveRules(rulesSets, { scoresApart: true })}
      workedRules={saveRules(rulesSets, { modifiersApart: true })}
      rulesSets={rulesSets}
      source="River Rules, p. 31"
      level={level}
      modifiers={(x) => saveModifierLines(x.key, into)}
      working={(x) => saveWorking(x.key, into)}
    />,
  );
  await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${s.name} `) }));
  return within(screen.getByRole('dialog'));
}

/** Each counted row as read: its words (with the quiet words) and its number. */
const counted = (sheet: ReturnType<typeof within>) =>
  [...sheet.getByRole('region', { name: 'Modifiers' }).querySelectorAll('.breakdown-sheet__row')].map((r) => [
    r.querySelector('.breakdown-sheet__row-words')!.textContent,
    r.querySelector('.breakdown-sheet__row-number')!.textContent,
  ]);
/** Each row at times as read: the situation, who gives what, what to roll then. */
const atTimes = (sheet: ReturnType<typeof within>) =>
  [...sheet.getByRole('region', { name: 'Only at times' }).querySelectorAll('.at-times__row')].map((r) => [
    r.querySelector('.at-times__words')!.firstChild!.textContent,
    r.querySelector('.at-times__from')!.textContent,
    r.querySelector('.at-times__then')!.textContent,
  ]);
const rollLines = () => [...document.querySelectorAll('.breakdown-sheet .roll-row')].map((r) => r.textContent);

describe("the save's sheet beside the counted tile (pp-30)", () => {
  it("opens with the pack's line for this save, and writes none of its own where the pack has none", async () => {
    const sheet = await openSheet(save('F', 'Fever', '13', FEVER_NOTE), { race: { saveBonus: { bonus: 2, vs: 'venom', saves: ['F'] } } });
    expect(sheet.getByText(FEVER_NOTE)).toBeTruthy();
    cleanup();
    await openSheet(save('F', 'Fever', '13'), { race: { saveBonus: { bonus: 2, vs: 'venom', saves: ['F'] } } });
    expect(document.querySelector('.breakdown-sheet__lead')).toBeNull();
  });

  it('shows the class at this level, then each counted bonus with the number it gives, the last being the head', async () => {
    const sheet = await openSheet(save('W', 'Wisps', '14'), { race: { saveBonus: { bonus: 2, saves: ['W'] } } });
    expect(counted(sheet)).toEqual([
      ['Lantern Warden at level 3', '14'],
      ['+2 from Bog folk', '12'],
    ]);
    // The head's number and the roll line are the last counted row's.
    expect(rollLines()).toEqual(['Roll d20: 12 or higher succeeds.']);
    // The shared +1 against magic holds at times on every save, with what to roll then.
    expect(atTimes(sheet)).toEqual([['Vs magic', '+1 from Lore', '11 or higher']]);
  });

  it('puts the bonuses at times under "Only at times", each with its die and what to roll then, and keeps one roll line', async () => {
    const sheet = await openSheet(save('F', 'Fever', '13', FEVER_NOTE), { race: { saveBonus: { bonus: 2, vs: 'venom', saves: ['F'] } } });
    expect(rollLines()).toEqual(['Roll d20: 13 or higher succeeds.']);
    expect(counted(sheet)).toEqual([['Lantern Warden at level 3', '13']]);
    expect(atTimes(sheet)).toEqual([
      ['Vs venom', '+2 from Bog folk', '11 or higher'],
      ['Vs magic', '+1 from Lore', '12 or higher'],
    ]);
    expect(document.querySelectorAll('.at-times__then svg')).toHaveLength(2);
    // The label is a quiet label, not a heading of its own.
    expect(sheet.queryByRole('heading', { name: 'Only at times' })).toBeNull();
  });

  // Purpose: a situation is not something a save is rolled against: "Vs while the lantern ward burns" is no sentence.
  it('reads a situation in its own words, with no "Vs", and after it what the save is against', async () => {
    const sheet = await openSheet(save('F', 'Fever', '13'), {
      race: { bonuses: [{ when: 'while the lantern ward burns', saves: 2 }, { when: 'in deep water', vs: 'venom', saves: { F: 1 } }] },
      rulesSets: [HIGH],
    });
    expect(counted(sheet)).toEqual([['Lantern Warden at level 3', '13']]);
    expect(atTimes(sheet)).toEqual([
      ['While the lantern ward burns', '+2 from Bog folk', '11 or higher'],
      ['In deep water, vs venom', '+1 from Bog folk', '12 or higher'],
    ]);
  });

  it('writes two sources on one condition as one row naming both, with one number', async () => {
    const sheet = await openSheet(save('F', 'Fever', '13'), {
      race: { saveBonus: { bonus: 2, vs: 'venom', saves: ['F'] } },
      klass: { name: 'Lantern Warden', saveBonus: { bonus: 1, vs: 'venom', saves: ['F'] } },
    });
    expect(atTimes(sheet)[0]).toEqual(['Vs venom', '+2 from Bog folk, +1 from Lantern Warden', '10 or higher']);
  });

  it('leaves the class row out for a character with no class, the first counted row following the roll line', async () => {
    const sheet = await openSheet(save('W', 'Wisps', '14'), { race: { saveBonus: { bonus: 2, saves: ['W'] } }, klass: null, rulesSets: [HIGH] });
    expect(counted(sheet)).toEqual([['+2 from Bog folk', '12']]);
    expect(sheet.queryByText(/at level/)).toBeNull();
  });

  it('shows no Modifiers on a save nothing changes, and keeps the rule as before', async () => {
    const sheet = await openSheet(save('W', 'Wisps', '14'), { rulesSets: [HIGH] });
    expect(sheet.queryByRole('region', { name: 'Modifiers' })).toBeNull();
    expect(sheet.queryByText(/at level/)).toBeNull();
    expect(sheet.getByText('Roll a d20 and meet the number.')).toBeTruthy();
  });

  it('says "no lower than 1" under a row the stop held back, nothing under the row landing on 1, "21 or higher" past the top', async () => {
    // 42-26's fifth sheet: the class gives 2; +2 against venom would take it to 0 (held at 1); +1 against magic lands on 1.
    let sheet = await openSheet(save('F', 'Fever', '2'), { race: { saveBonus: { bonus: 2, vs: 'venom', saves: ['F'] } }, saves: { F: 2 } }, 12);
    expect(counted(sheet)).toEqual([['Lantern Warden at level 12', '2']]);
    expect(atTimes(sheet)).toEqual([
      ['Vs venom', '+2 from Bog folk, no lower than 1', '1 or higher'],
      ['Vs magic', '+1 from Lore', '1 or higher'],
    ]);
    cleanup();
    // 42-20's Mire: 3, 1, 1; the second +2 is held.
    sheet = await openSheet(save('M', 'Mire', '3'), { race: { saveBonus: { bonus: 2, saves: ['M'] } }, klass: { name: 'Lantern Warden', saveBonus: { bonus: 2, saves: ['M'] } }, rulesSets: [HIGH] }, 12);
    expect(counted(sheet)).toEqual([
      ['Lantern Warden at level 12', '3'],
      ['+2 from Bog folk', '1'],
      ['+2 from Lantern Wardenno lower than 1', '1'],
    ]);
    expect(sheet.getByText('no lower than 1').className).toBe('breakdown-sheet__quiet');
    cleanup();
    // 42-25's hard end: 19, and −2 against venom gives 21, as worked.
    sheet = await openSheet(save('B', 'Barrow', '19'), { race: { saveBonus: { bonus: -2, vs: 'venom', saves: ['B'] } }, rulesSets: [HIGH] }, 1);
    expect(atTimes(sheet)).toEqual([['Vs venom', '−2 from Bog folk', '21 or higher']]);
  });

  it('says "no higher than 20" where low rolls succeed and the number is held at the top face', async () => {
    const sheet = await openSheet(save('B', 'Barrow', '19'), { race: { saveBonus: { bonus: 3, saves: ['B'] } }, rulesSets: [LOW] });
    expect(counted(sheet)).toEqual([
      ['Lantern Warden at level 3', '19'],
      ['+3 from Bog folkno higher than 20', '20'],
    ]);
  });

  it("names a picked trait's row by the trait, and writes a condition with a short word in its whole words", async () => {
    const sheet = await openSheet(save('F', 'Fever', '13'), {
      race: { saveBonus: { bonus: 3, vs: 'marsh-rot fever', short: 'rot', saves: ['F'] } },
      traits: [{ name: 'Bark hide', saveBonus: { bonus: 1, saves: ['F'] } }],
      rulesSets: [HIGH],
    });
    expect(counted(sheet)).toEqual([
      ['Lantern Warden at level 3', '13'],
      ['+1 from Bark hide', '12'],
    ]);
    expect(atTimes(sheet)).toEqual([['Vs marsh-rot fever', '+3 from Bog folk', '9 or higher']]);
    expect(sheet.queryByText(/\brot\b(?! fever)/)).toBeNull();
  });

  it('counts the "otherwise" part and reads the rest as "+2 more"', async () => {
    const sheet = await openSheet(save('F', 'Fever', '13'), { race: { saveBonus: [{ bonus: 4, vs: 'venom', saves: ['F'] }, { bonus: 2, vs: 'other', saves: ['F'] }] }, rulesSets: [HIGH] });
    expect(counted(sheet)).toEqual([
      ['Lantern Warden at level 3', '13'],
      ['+2 from Bog folk', '11'],
    ]);
    expect(atTimes(sheet)).toEqual([['Vs venom', '+2 more from Bog folk', '9 or higher']]);
  });

  it("says a shared bonus with a plain number once, as its row, not again in the rule's lines", async () => {
    const eel = { saveModifiers: [{ id: 'eel', name: 'Against eel venom', appliesWhen: 'eel venom', value: 2 }] };
    const sheet = await openSheet(save('W', 'Wisps', '14'), { rulesSets: [HIGH, eel] });
    expect(atTimes(sheet)).toEqual([['Vs eel venom', '+2', '12 or higher']]);
    expect(sheet.queryByText('Against eel venom +2')).toBeNull();
  });

  it('keeps the built Modifiers lines for a save with no working (no rolls.save)', async () => {
    const sheet = await openSheet(save('W', 'Wisps', '14'), { race: { saveBonus: { bonus: 2, saves: ['W'] } }, rulesSets: [{}] });
    const region = within(sheet.getByRole('region', { name: 'Modifiers' }));
    expect(region.getByText('To the roll: +2 from Bog folk.')).toBeTruthy();
    expect(document.querySelector('.breakdown-sheet__row')).toBeNull();
  });
});
