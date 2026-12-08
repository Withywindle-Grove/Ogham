// @vitest-environment jsdom
// The save's sheet beside the counted tile (pp-30; row 7 of plans/dec-15-save-bonus.md, its rulings 1, 6 and 11;
// frames 42-26 and 42-25 of december/42, with 42-19 and 42-20 for the words; ticket #635). Seam 2: the sheet rendered
// over the one counting. Purposes, in plain words:
//   1. A sheet opens with the pack's line for this save and writes none of its own; with no line from the pack, none.
//   2. Under Modifiers the class's number at this level comes first, then a row a counted bonus with the number it
//      gives, and the last counted row's number is the head's.
//   3. Under the quiet "Only at times" label, each bonus at times ends with the number to roll then ("→ 11"), heard
//      "gives 11"; the bonus every save shares is among them with its number, and a roll line is added for each
//      condition on this save ("Vs venom: 11 or higher succeeds."), none for the shared one.
//   4. Two sources on one condition are one row naming both, with one number, the tile's.
//   5. A character with no class has no class row; a save nothing changes has no Modifiers and keeps the rule as before.
//   6. A row the stop held back says "no lower than 1" (or "no higher than 20" where low rolls succeed), the row that
//      lands on the face says nothing, and an at-times row past the hard end ends "→ 21".
//   7. A picked trait's bonus is a row named by the trait; a condition with a short word is written in its whole words.
//   8. The "otherwise" part is counted and the rest reads "+2 more from Bog folk".
//   9. A shared bonus with a plain number is not said twice: it leaves the rule's lines for its row.
//  10. Without a working (no `rolls.save`) the sheet keeps the built Modifiers lines (saveModifierLines).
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

/** Each working row as read: its words (with the quiet words) and its number, as the eye reads them. */
const rows = (sheet: ReturnType<typeof within>, which: 'counted' | 'at-times') =>
  [...sheet.getByRole('region', { name: 'Modifiers' }).querySelectorAll(`.breakdown-sheet__row--${which}`)].map((r) => [
    r.querySelector('.breakdown-sheet__row-words')!.textContent,
    seen(r.querySelector('.breakdown-sheet__row-number')!),
  ]);
/** An element's words as the eye reads them: without its screen-reader-only words. */
function seen(el: Element) {
  const copy = el.cloneNode(true) as Element;
  copy.querySelectorAll('.visually-hidden').forEach((h) => h.remove());
  return copy.textContent;
}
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
    expect(rows(sheet, 'counted')).toEqual([
      ['Lantern Warden at level 3', '14'],
      ['+2 from Bog folk', '12'],
    ]);
    // The head's number and the roll line are the last counted row's.
    expect(rollLines()).toEqual(['Roll d20: 12 or higher succeeds.']);
    // The shared +1 against magic holds at times on every save, with its number (42-26's Wisps: → 11).
    expect(sheet.getByText('Only at times')).toBeTruthy();
    expect(rows(sheet, 'at-times')).toEqual([['Vs magic: +1 from Lore', '→ 11']]);
  });

  it('puts the bonuses at times under "Only at times", each ending with the number to roll then, heard "gives N"', async () => {
    const sheet = await openSheet(save('F', 'Fever', '13', FEVER_NOTE), { race: { saveBonus: { bonus: 2, vs: 'venom', saves: ['F'] } } });
    expect(rollLines()).toEqual(['Roll d20: 13 or higher succeeds.', 'Vs venom: 11 or higher succeeds.']);
    expect(rows(sheet, 'counted')).toEqual([['Lantern Warden at level 3', '13']]);
    expect(rows(sheet, 'at-times')).toEqual([
      ['Vs venom: +2 from Bog folk', '→ 11'],
      ['Vs magic: +1 from Lore', '→ 12'],
    ]);
    const figure = document.querySelector('.breakdown-sheet__row--at-times .breakdown-sheet__row-number')!;
    expect(figure.querySelector('[aria-hidden="true"]')!.textContent).toBe('→ ');
    expect(figure.querySelector('.visually-hidden')!.textContent).toBe('gives ');
    // The label is a quiet label, not a heading of its own.
    expect(sheet.queryByRole('heading', { name: 'Only at times' })).toBeNull();
  });

  it('writes two sources on one condition as one row naming both, with one number, the tile\'s', async () => {
    const sheet = await openSheet(save('F', 'Fever', '13'), {
      race: { saveBonus: { bonus: 2, vs: 'venom', saves: ['F'] } },
      klass: { name: 'Lantern Warden', saveBonus: { bonus: 1, vs: 'venom', saves: ['F'] } },
    });
    expect(rows(sheet, 'at-times')[0]).toEqual(['Vs venom: +2 from Bog folk, +1 from Lantern Warden', '→ 10']);
    expect(rollLines()).toContain('Vs venom: 10 or higher succeeds.');
  });

  it('leaves the class row out for a character with no class, the first counted row following the roll line', async () => {
    const sheet = await openSheet(save('W', 'Wisps', '14'), { race: { saveBonus: { bonus: 2, saves: ['W'] } }, klass: null, rulesSets: [HIGH] });
    expect(rows(sheet, 'counted')).toEqual([['+2 from Bog folk', '12']]);
    expect(sheet.queryByText(/at level/)).toBeNull();
  });

  it('shows no Modifiers on a save nothing changes, and keeps the rule as before', async () => {
    const sheet = await openSheet(save('W', 'Wisps', '14'), { rulesSets: [HIGH] });
    expect(sheet.queryByRole('region', { name: 'Modifiers' })).toBeNull();
    expect(sheet.queryByText(/at level/)).toBeNull();
    expect(sheet.getByText('Roll a d20 and meet the number.')).toBeTruthy();
  });

  it('says "no lower than 1" under a row the stop held back, nothing under the row landing on 1, "→ 21" past the top', async () => {
    // 42-26's fifth sheet: the class gives 2; +2 against venom would take it to 0 (held at 1); +1 against magic lands on 1.
    let sheet = await openSheet(save('F', 'Fever', '2'), { race: { saveBonus: { bonus: 2, vs: 'venom', saves: ['F'] } }, saves: { F: 2 } }, 12);
    expect(rows(sheet, 'counted')).toEqual([['Lantern Warden at level 12', '2']]);
    expect(rows(sheet, 'at-times')).toEqual([
      ['Vs venom: +2 from Bog folkno lower than 1', '→ 1'],
      ['Vs magic: +1 from Lore', '→ 1'],
    ]);
    expect(sheet.getByText('no lower than 1').className).toBe('breakdown-sheet__quiet');
    cleanup();
    // 42-20's Mire: 3, 1, 1; the second +2 is held.
    sheet = await openSheet(save('M', 'Mire', '3'), { race: { saveBonus: { bonus: 2, saves: ['M'] } }, klass: { name: 'Lantern Warden', saveBonus: { bonus: 2, saves: ['M'] } }, rulesSets: [HIGH] }, 12);
    expect(rows(sheet, 'counted')).toEqual([
      ['Lantern Warden at level 12', '3'],
      ['+2 from Bog folk', '1'],
      ['+2 from Lantern Wardenno lower than 1', '1'],
    ]);
    cleanup();
    // 42-25's hard end: 19, and −2 against venom gives 21, as worked.
    sheet = await openSheet(save('B', 'Barrow', '19'), { race: { saveBonus: { bonus: -2, vs: 'venom', saves: ['B'] } }, rulesSets: [HIGH] }, 1);
    expect(rows(sheet, 'at-times')).toEqual([['Vs venom: −2 from Bog folk', '→ 21']]);
    expect(rollLines()).toContain('Vs venom: 21 or higher succeeds.');
  });

  it('says "no higher than 20" where low rolls succeed and the number is held at the top face', async () => {
    const sheet = await openSheet(save('B', 'Barrow', '19'), { race: { saveBonus: { bonus: 3, saves: ['B'] } }, rulesSets: [LOW] });
    expect(rows(sheet, 'counted')).toEqual([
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
    expect(rows(sheet, 'counted')).toEqual([
      ['Lantern Warden at level 3', '13'],
      ['+1 from Bark hide', '12'],
    ]);
    expect(rows(sheet, 'at-times')).toEqual([['Vs marsh-rot fever: +3 from Bog folk', '→ 9']]);
    expect(sheet.queryByText(/\brot\b(?! fever)/)).toBeNull();
  });

  it('counts the "otherwise" part and reads the rest as "+2 more"', async () => {
    const sheet = await openSheet(save('F', 'Fever', '13'), { race: { saveBonus: [{ bonus: 4, vs: 'venom', saves: ['F'] }, { bonus: 2, vs: 'other', saves: ['F'] }] }, rulesSets: [HIGH] });
    expect(rows(sheet, 'counted')).toEqual([
      ['Lantern Warden at level 3', '13'],
      ['+2 from Bog folk', '11'],
    ]);
    expect(rows(sheet, 'at-times')).toEqual([['Vs venom: +2 more from Bog folk', '→ 9']]);
  });

  it("says a shared bonus with a plain number once, as its row, not again in the rule's lines", async () => {
    const eel = { saveModifiers: [{ id: 'eel', name: 'Against eel venom', appliesWhen: 'eel venom', value: 2 }] };
    const sheet = await openSheet(save('W', 'Wisps', '14'), { rulesSets: [HIGH, eel] });
    expect(rows(sheet, 'at-times')).toEqual([['Vs eel venom: +2', '→ 12']]);
    expect(sheet.queryByText('Against eel venom +2')).toBeNull();
  });

  it('keeps the built Modifiers lines for a save with no working (no rolls.save)', async () => {
    const sheet = await openSheet(save('W', 'Wisps', '14'), { race: { saveBonus: { bonus: 2, saves: ['W'] } }, rulesSets: [{}] });
    const region = within(sheet.getByRole('region', { name: 'Modifiers' }));
    expect(region.getByText('To the roll: +2 from Bog folk.')).toBeTruthy();
    expect(document.querySelector('.breakdown-sheet__row')).toBeNull();
  });
});
