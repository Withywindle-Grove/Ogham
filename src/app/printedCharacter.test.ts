// Which printed sheet a campaign's characters go on (PRS4 of docs/specs/print-sheets.md; #1978). What goes into its boxes
// is held by src/testing/scenarios/printedSheet.scenario.ts, on the stand-in and on the real database. Everything here is
// invented.
import { describe, expect, it } from 'vitest';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { settingInPlay } from '../modules/library/settingInPlay.ts';
import lowMarsh from '../testing/printSheet/low-marsh.json';
import { printedSheetOf } from './printedCharacter.ts';

const pack = (packId: string, priority: number, more: Partial<CampaignPack> = {}): CampaignPack => ({
  id: `link-${packId}`,
  campaignId: 'c-1',
  packId,
  name: packId,
  shortName: packId,
  version: '0.1',
  kind: 'setting',
  optionChoices: {},
  priority,
  overrides: {},
  campaignHomebrew: false,
  ...more,
});

const layout = (packId: string, data: Record<string, unknown> = { printed: lowMarsh.printed }): CampaignEntry => ({
  kind: 'fieldTemplate',
  packEntryId: `${packId}-sheet`,
  name: `${packId} sheet`,
  packId,
  data: { id: `${packId}-sheet`, fields: [], ...data },
});

const sheetPack = (packs: CampaignPack[], entries: CampaignEntry[]) => printedSheetOf(settingInPlay(packs, entries, {}))?.packId ?? null;

describe('the sheet a character is printed on (PRS4)', () => {
  // Purpose: a supplement on top of the setting does not take the setting's own sheet away, whichever way it says that
  // it is a supplement.
  it.each<[string, Partial<CampaignPack>]>([
    ['needs the setting', { requires: ['fen'] }],
    ['is written for the setting', { prefers: 'fen' }],
    ['is an adventure', { kind: 'adventure' }],
    ["is the table's homebrew", { kind: 'homebrew' }],
  ])("is the setting's own when a pack above it that %s has one too", (_name, more) => {
    expect(sheetPack([pack('fen', 1), pack('above', 2, more)], [layout('above'), layout('fen')])).toBe('fen');
    // The order that the entries come in says nothing.
    expect(sheetPack([pack('fen', 1), pack('above', 2, more)], [layout('fen'), layout('above')])).toBe('fen');
  });

  // Purpose: a setting without a printed sheet can still get one from a supplement.
  it("is a supplement's when the setting has none", () => {
    expect(sheetPack([pack('fen', 1), pack('above', 2, { requires: ['fen'] })], [layout('fen', {}), layout('above')])).toBe('above');
  });

  // Purpose: with no sheet for a character there is nothing to print on, and the app can know it.
  it('is none when no pack has one, or only one for hirelings and monsters', () => {
    expect(sheetPack([pack('fen', 1)], [layout('fen', {})])).toBeNull();
    expect(sheetPack([pack('fen', 1)], [layout('fen', { printed: lowMarsh.printed, appliesTo: 'npc' })])).toBeNull();
  });
});
