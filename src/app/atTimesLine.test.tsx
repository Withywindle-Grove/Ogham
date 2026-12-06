// @vitest-environment jsdom
// The at-times line on the Save tiles and the Armour class tile (pp-24, pp-31; rows 3 and 4 of
// plans/dec-15-save-bonus.md; frames 42-29, 42-25 and 64-A1 to A4; ticket #632). Seam 2: the tiles rendered over the
// one counting. Purposes, in plain words:
//   1. A Save tile shows the counted number, with no caption and no signed number, and under it a line a bonus that
//      holds at times, the number first and a no-break space before "vs"; it is heard with "against" for "vs".
//   2. Two conditions on one save are two lines; two sources with one condition are one line, with one number.
//   3. The save's sheet takes the counted number in its head and its roll line, so tile and sheet agree.
//   4. With no `rolls.save` the tiles are as built: the class's number, no line.
//   5. A line's words can differ from what is heard (the short word, pp-15): the eye reads the short word, a screen
//      reader hears the whole words.
//   6. The Armour class tile shows "16 in the dark" under 15 for a bonus with a `when` the app holds at times, after
//      the tile's caption, and is heard with it; none for a character without one; none while the armour class is set
//      by hand or typed; two sources with the same `when` are one line, both counted in; the number moves the
//      campaign's way.
//   7. The stops reach the tile as 42-25 draws them: a figure held at 1, "20 vs venom", "21 vs venom" as worked; where
//      low rolls succeed the number rises and the line stops at the top face.
// Every name and number is invented (hard rule 2).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { acAtTimesLines, saveModifierLines, workOutAc, type AcWorkedOut, type Save } from '../modules/characters/play.ts';
import type { AttackFigures } from '../modules/characters/sheetCombat.ts';
import { saveWorking, type SaveWorkingInput } from '../modules/characters/saveWorking.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { SaveRow } from '../ui/parts.tsx';
import { characterFigures } from './fromSetting.ts';
import { SaveTiles } from './FigureSheets.tsx';
import { PlayerVitals } from './player/PlayerVitals.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

vi.mock('./campaignSetting.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./campaignSetting.ts')>()),
  loadCampaignSetting: vi.fn(() => Promise.resolve(null)),
}));

afterEach(cleanup);

/** The no-break space between a line's number and its words. */
const NBSP = String.fromCharCode(160);
const HIGH = [{ rolls: { save: { die: 'd20', pass: 'atOrOver' } } }];
const save = (key: string, name: string, short: string, value: string): Save => ({ key, name, short, value, note: '' });
const FEVER = save('F', 'Fever', 'Fever', '15');
const WISPS = save('W', 'Wisps', 'Wisps', '14');
const MIRE = save('M', 'Mire', 'Mire', '12');

const input = (race: Record<string, unknown> | null, klass: Record<string, unknown> | null = { name: 'Lantern Warden' }, rulesSets: Record<string, unknown>[] = HIGH): SaveWorkingInput => ({
  filled: { 'saves.F': 15, 'saves.W': 14, 'saves.M': 12 },
  rulesSets,
  race,
  raceName: 'Bog folk',
  klass,
  className: 'Lantern Warden',
  scores: {},
  label: (k) => k,
});

function tiles(race: Record<string, unknown> | null, klass?: Record<string, unknown> | null, rulesSets: Record<string, unknown>[] = HIGH) {
  const into = input(race, klass, rulesSets);
  render(<SaveTiles saves={[FEVER, WISPS, MIRE]} rules={[]} rulesSets={rulesSets} source={null} working={(s) => saveWorking(s.key, into)} />);
  return [...document.querySelectorAll<HTMLElement>('.save-tiles .stat-tile')];
}
const lines = (tile: HTMLElement) => [...tile.querySelectorAll('.stat-tile__at-line')].map((l) => l.textContent);

describe('a Save tile with its at-times line (pp-24, row 3)', () => {
  it('shows the counted number with no caption and no signed number, and the line under it, number first, heard with "against"', () => {
    const [fever, wisps, mire] = tiles({ saveBonus: [{ bonus: 2 }, { bonus: 4, vs: 'venom' }] });
    // +2 always: 15 → 13; +4 vs venom: 15 − 2 − 4 = 9.
    expect(fever!.querySelector('.stat-tile__value')!.textContent).toBe('13');
    expect(lines(fever!)).toEqual([`9${NBSP}vs venom`]);
    expect(fever!.querySelector('.stat-tile__at-number')!.textContent).toBe('9');
    expect(fever!.querySelector('.stat-tile__caption')).toBeNull();
    expect(fever!.getAttribute('aria-label')).toBe('Fever 13, 9 against venom: where it comes from');
    expect(wisps!.querySelector('.stat-tile__value')!.textContent).toBe('12');
    expect(mire!.querySelector('.stat-tile__value')!.textContent).toBe('10');
    for (const tile of [fever!, wisps!, mire!]) expect(tile.textContent).not.toMatch(/[+−-]\d/);
  });

  it('two conditions on one save are two lines; two sources with one condition are one line with one number', () => {
    const [fever] = tiles({ saveBonus: [{ bonus: 2, vs: 'venom' }, { bonus: 4, vs: 'marsh-rot' }] }, { name: 'Lantern Warden', saveBonus: { bonus: 1, vs: 'venom' } });
    expect(lines(fever!)).toEqual([`12${NBSP}vs venom`, `11${NBSP}vs marsh-rot`]);
    expect(fever!.querySelector('.stat-tile__value')!.textContent).toBe('15');
    expect(fever!.getAttribute('aria-label')).toBe('Fever 15, 12 against venom, 11 against marsh-rot: where it comes from');
  });

  it("the save's sheet takes the counted number in its head and its roll line", async () => {
    tiles({ saveBonus: 2 });
    await userEvent.setup().click(screen.getByRole('button', { name: /^Fever 13/ }));
    const sheet = screen.getByRole('dialog', { name: 'Fever' });
    expect(sheet.querySelector('.dialog__figure')!.textContent).toBe('13');
    expect(within(sheet).getByText(/13 or higher succeeds/)).toBeTruthy();
  });

  it("shows the stops as 42-25 draws them: a figure held at the die's lowest face, an at-times number past the top as worked", () => {
    // Purpose: row 2's stops reach the tile: +20 always takes Fever's 15 past 1, so it shows 1; a −6 vs venom on Wisps'
    // 14 gives "20 vs venom"; the hard end has no stop, so the same −6 on Fever's 15 shows "21 vs venom", as worked.
    const [fever, wisps] = tiles({ saveBonus: [{ bonus: 20, saves: ['F'] }, { bonus: -6, vs: 'venom', saves: ['W'] }] });
    expect(fever!.querySelector('.stat-tile__value')!.textContent).toBe('1');
    expect(lines(wisps!)).toEqual([`20${NBSP}vs venom`]);
    cleanup();
    const [past] = tiles({ saveBonus: { bonus: -6, vs: 'venom', saves: ['F'] } });
    expect(lines(past!)).toEqual([`21${NBSP}vs venom`]);
  });

  it('where low rolls succeed, a bonus raises the number, and the easy end is the top face', () => {
    // Purpose: the direction comes from rolls.save; 15 + 2 = 17 counted, and 17 + 4 vs venom would pass 20, the face
    // every roll beats there, so the line stops at 20.
    const low = [{ rolls: { save: { die: 'd20', pass: 'atOrUnder' } } }];
    const [fever] = tiles({ saveBonus: [{ bonus: 2 }, { bonus: 4, vs: 'venom' }] }, undefined, low);
    expect(fever!.querySelector('.stat-tile__value')!.textContent).toBe('17');
    expect(lines(fever!)).toEqual([`20${NBSP}vs venom`]);
  });

  it('with no rolls.save the tiles are as built: the class number and no line', () => {
    const [fever] = tiles({ saveBonus: [{ bonus: 2 }, { bonus: 4, vs: 'venom' }] }, undefined, []);
    expect(fever!.querySelector('.stat-tile__value')!.textContent).toBe('15');
    expect(fever!.querySelector('.stat-tile__at-times')).toBeNull();
    expect(fever!.getAttribute('aria-label')).toBe('Fever 15: where it comes from');
  });

  it('a short word on screen is heard as the whole words', () => {
    render(<SaveRow saves={[{ ...FEVER, value: '12', atTimes: [{ number: '10', words: 'vs rot', heard: 'against marsh-rot fever' }] }]} onOpen={() => undefined} />);
    const tile = screen.getByRole('button', { name: 'Fever 12, 10 against marsh-rot fever: where it comes from' });
    expect(lines(tile)).toEqual([`10${NBSP}vs rot`]);
  });

  it("the pack's short word is what the tile's line shows; the tile is heard, and its Breakdown says, the whole words (pp-15)", async () => {
    // Purpose (64-B1): a `saveBonus` with `short` reads "10 vs rot" on the tile, is heard "10 against marsh-rot fever",
    // and the save's Breakdown names "marsh-rot fever" whole, never the short word; a bonus with none keeps its words.
    const race = { saveBonus: [{ bonus: 5, vs: 'marsh-rot fever', short: 'rot', saves: ['F'] }, { bonus: 2, vs: 'venom', saves: ['F'] }] };
    const into = input(race);
    render(<SaveTiles saves={[FEVER]} rules={[]} rulesSets={HIGH} source={null} working={(s) => saveWorking(s.key, into)} modifiers={(s) => saveModifierLines(s.key, into)} />);
    const tile = screen.getByRole('button', { name: 'Fever 15, 10 against marsh-rot fever, 13 against venom: where it comes from' });
    expect(lines(tile)).toEqual([`10${NBSP}vs rot`, `13${NBSP}vs venom`]);
    await userEvent.setup().click(tile);
    const sheet = screen.getByRole('dialog', { name: 'Fever' });
    // The sheet's working row (pp-30, #635) names the condition whole.
    expect(within(sheet).getByText('Vs marsh-rot fever: +5 from Bog folk')).toBeTruthy();
    expect(sheet.textContent).not.toContain('vs rot');
    expect(sheet.textContent).not.toMatch(/Vs rot\b/);
  });
});

describe('the Armour class tile with its at-times line (pp-24, pp-31; 64-A1 to A4)', () => {
  const rising = [{ attack: { style: 'ascending', unarmouredAC: { ascending: 14 } } }];
  const falling = [{ attack: { style: 'descending', unarmouredAC: { descending: 6 } } }];
  const dark = { source: 'Stone kin', value: 1, when: 'in the dark' };
  const worked = (bonuses: { source: string; value: number; when: string | null }[], rulesSets: Record<string, unknown>[] = rising) =>
    workOutAc({ rulesSets, chosenStyle: null, worn: [], filled: { 'abilityModifiers.NIM': { ac: 1 } }, abilityName: () => 'Nimbleness', bonuses });

  it('works out the AC with each at-times bonus counted in, the campaign\'s way, one a `when`', () => {
    expect(worked([dark]).value).toBe(15);
    expect(worked([dark]).atTimes).toEqual([{ value: 16, when: 'in the dark' }]);
    expect(worked([dark], falling).atTimes).toEqual([{ value: 4, when: 'in the dark' }]);
    // Two sources with the same words are one line, both counted in; other words are a line of their own.
    expect(worked([dark, { source: 'Bark hide', value: 1, when: 'In the dark' }, { source: 'Reed sense', value: 2, when: 'vs Large' }]).atTimes).toEqual([
      { value: 17, when: 'in the dark' },
      { value: 17, when: 'vs Large' },
    ]);
    // A bonus whose `when` names armour counts in the figure or not now, never at times; none at all, no line.
    expect(worked([{ source: 'Unarmoured grace', value: 1, when: 'unarmoured' }]).atTimes).toBeUndefined();
    expect(worked([]).atTimes).toBeUndefined();
  });

  it('gives no line while the armour class is set by hand or typed in the sheet, or has no number', () => {
    const w = worked([dark]);
    expect(acAtTimesLines(null, w)).toEqual([{ number: '16', words: 'in the dark' }]);
    expect(acAtTimesLines(null, w, 13)).toEqual([]);
    expect(acAtTimesLines('13', w)).toEqual([]);
    expect(acAtTimesLines(null, { value: null, lines: [], known: true })).toEqual([]);
  });

  const user: CurrentUser = { id: 'person-1', roles: {} };
  const acField: FieldDefinition = { id: 'field-ac', campaignId: 'campaign-a', key: 'ac', label: 'Armour class', type: 'number', choices: [], group: 'Combat', order: 0, showOnCard: false, hidden: false, fill: 'ac', required: false, from: null };
  const attack: AttackFigures = { direction: 'ascending', label: 'Attack', value: '+1', caption: '', rows: [], toHit: null, ending: '' };
  const bram = {
    id: 'actor-bram', campaignId: 'campaign-a', ownerType: 'user', ownerUserId: user.id, approval: 'approved', name: 'Bram', level: 5, hpCurrent: 22, hpMax: 27,
    backstory: '', reviewNote: '', reviewSections: [], active: true, archived: false, fields: {}, portraitAssetId: null, companyId: null,
    classRef: null, raceRef: null, creation: null, editedFields: [], spellBook: null, weaponSkills: null,
  } as unknown as MyCharacter;

  function acTile(ac: AcWorkedOut, acOverride: number | null = null) {
    const figures = { ...characterFigures(null, bram, [acField]), ac: () => ac, filled: { 'abilityModifiers.NIM': { ac: 1 } } };
    render(<PlayerVitals db={createFakeDb().db} user={user} character={bram} fieldDefs={[acField]} figures={figures} attack={attack} worn={[]} acOverride={acOverride} downAt={null} />);
    return within(screen.getByRole('region', { name: 'Vitals' })).getByRole('button', { name: /^Armour class / });
  }

  it('shows "16 in the dark" under 15, after its caption, and is heard with it', () => {
    const tile = acTile(worked([dark]));
    expect(tile.querySelector('.stat-tile__value')!.textContent).toBe('15');
    expect(lines(tile)).toEqual([`16${NBSP}in the dark`]);
    expect(tile.lastElementChild!.className).toBe('stat-tile__at-times');
    expect(tile.querySelector('.stat-tile__caption')).not.toBeNull();
    expect(tile.getAttribute('aria-label')).toBe("Armour class 15, 16 in the dark: how it's worked out");
  });

  it('shows no line for a character without such a bonus, nor while the armour class is set by hand', () => {
    expect(acTile(worked([])).querySelector('.stat-tile__at-times')).toBeNull();
    cleanup();
    const byHand = acTile(worked([dark]), 13);
    expect(byHand.querySelector('.stat-tile__at-times')).toBeNull();
    expect(byHand.querySelector('.stat-tile__caption')!.textContent).toBe('set by hand');
    expect(byHand.getAttribute('aria-label')).toBe("Armour class 13: how it's worked out");
  });
});
