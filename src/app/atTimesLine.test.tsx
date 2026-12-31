// @vitest-environment jsdom
// The Save tiles, which say no bonus that holds at times (#2568; Francis, 2026-12-30), and the at-times line on the
// Armour class tile (pp-24, pp-31; frames 64-A1 to A4; ticket #632). Seam 2: the tiles rendered over the one counting.
// Purposes, in plain words:
//   1. A Save tile shows the counted number, with no caption, no signed number and no line for a bonus that holds at
//      times, and nothing of it is heard; the save's sheet says the situation, its number and where it comes from.
//   2. A bonus that reaches every save in one situation is on none of the tiles and on each save's sheet; so is one
//      that reaches a single save.
//   3. The save's sheet takes the counted number in its head and its roll line, so tile and sheet agree.
//   4. With no `rolls.save` the tiles show the class's number.
//   5. A pack's short word (`short`, pp-15) is on neither: the sheet says the whole words.
//   6. The Armour class tile shows "16 in the dark" under 15 for a bonus with a `when` the app holds at times, after
//      the tile's caption, and is heard with it; none for a character without one; none while the armour class is set
//      by hand or typed; two sources with the same `when` are one line, both counted in; the number moves the
//      campaign's way.
//   7. The easy stop reaches the tile: a figure held at 1; where low rolls succeed the number rises. The stops of a
//      bonus that holds at times are the sheet's (saveSheet.test.tsx).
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
/** What each tile shows, and what is heard: the name and the number, nothing else. */
const shown = (all: HTMLElement[]) => all.map((t) => [t.textContent, t.getAttribute('aria-label')]);

describe('a Save tile says no bonus that holds at times (#2568)', () => {
  it('a bonus on every save in one situation is on no tile, shown or heard, and on each sheet with its number and source', async () => {
    // +2 always, counted: 15 → 13, 14 → 12, 12 → 10. +4 vs venom: 9, 8 and 6, on the sheets alone.
    const all = tiles({ saveBonus: [{ bonus: 2 }, { bonus: 4, vs: 'venom' }] });
    expect(shown(all)).toEqual([
      ['Fever13', 'Fever 13: where it comes from'],
      ['Wisps12', 'Wisps 12: where it comes from'],
      ['Mire10', 'Mire 10: where it comes from'],
    ]);
    const user = userEvent.setup();
    for (const [name, then] of [['Fever', 9], ['Wisps', 8], ['Mire', 6]] as const) {
      await user.click(screen.getByRole('button', { name: new RegExp(`^${name}`) }));
      const sheet = screen.getByRole('dialog', { name });
      expect(within(sheet).getByText(`Vs venom: ${then} or higher succeeds.`)).toBeTruthy();
      expect(within(sheet).getByText('Vs venom: +4 from Bog folk')).toBeTruthy();
      await user.click(within(sheet).getByRole('button', { name: 'Close' }));
    }
  });

  it('a bonus on one save in one situation is not on its tile either, so the tiles look the same', () => {
    expect(shown(tiles({ saveBonus: [{ bonus: 2, vs: 'venom', saves: ['F'] }, { bonus: 4, vs: 'marsh-rot', saves: ['F'] }] }))).toEqual([
      ['Fever15', 'Fever 15: where it comes from'],
      ['Wisps14', 'Wisps 14: where it comes from'],
      ['Mire12', 'Mire 12: where it comes from'],
    ]);
  });

  it("the save's sheet takes the counted number in its head and its roll line", async () => {
    tiles({ saveBonus: 2 });
    await userEvent.setup().click(screen.getByRole('button', { name: /^Fever 13/ }));
    const sheet = screen.getByRole('dialog', { name: 'Fever' });
    expect(sheet.querySelector('.dialog__figure')!.textContent).toBe('13');
    expect(within(sheet).getByText(/13 or higher succeeds/)).toBeTruthy();
  });

  it("shows the easy stop: a figure held at the die's lowest face", () => {
    // Purpose: +20 always takes Fever's 15 past 1, so it shows 1.
    expect(shown(tiles({ saveBonus: { bonus: 20, saves: ['F'] } }))[0]).toEqual(['Fever1', 'Fever 1: where it comes from']);
  });

  it('where low rolls succeed, a bonus raises the number', () => {
    // Purpose: the direction comes from rolls.save; 15 + 2 = 17 counted.
    const low = [{ rolls: { save: { die: 'd20', pass: 'atOrUnder' } } }];
    expect(shown(tiles({ saveBonus: [{ bonus: 2 }, { bonus: 4, vs: 'venom' }] }, undefined, low))[0]).toEqual(['Fever17', 'Fever 17: where it comes from']);
  });

  it('with no rolls.save the tiles show the class number', () => {
    expect(shown(tiles({ saveBonus: [{ bonus: 2 }, { bonus: 4, vs: 'venom' }] }, undefined, []))[0]).toEqual(['Fever15', 'Fever 15: where it comes from']);
  });

  it("the pack's short word is on neither the tile nor the sheet, which says the whole words (pp-15)", async () => {
    // Purpose: a `saveBonus` with `short` leaves its tile alone, and the save's Breakdown names "marsh-rot fever" whole.
    const race = { saveBonus: [{ bonus: 5, vs: 'marsh-rot fever', short: 'rot', saves: ['F'] }, { bonus: 2, vs: 'venom', saves: ['F'] }] };
    const into = input(race);
    render(<SaveTiles saves={[FEVER]} rules={[]} rulesSets={HIGH} source={null} working={(s) => saveWorking(s.key, into)} modifiers={(s) => saveModifierLines(s.key, into)} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Fever 15: where it comes from' }));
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
  const attack: AttackFigures = { direction: 'ascending', label: 'Attack', value: '+1', caption: '', rows: [], working: [], atTimes: [], toHit: null, ending: '' };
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
