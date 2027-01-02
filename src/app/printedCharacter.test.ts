// Which printed sheet a campaign's characters go on (PRS4 of docs/specs/print-sheets.md; #1978). What goes into its boxes
// is held by src/testing/scenarios/printedSheet.scenario.ts, on the stand-in and on the real database. Everything here is
// invented.
import { describe, expect, it } from 'vitest';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { settingInPlay } from '../modules/library/settingInPlay.ts';
import lowMarsh from '../testing/printSheet/low-marsh.json';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { characterFigures } from './fromSetting.ts';
import { printedCharacter, printedSheetOf } from './printedCharacter.ts';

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

const READS = 'abilityModifiers.WIT.literacy';

/** A character of an invented setting, with the literacy that the paper has and the one that the screen shows. */
function literacyOf(over: { level?: number; WIT?: number | null;classId?: string; saved?: string; edited?: string[]; field?: boolean } = {}) {
  const setting = settingOfEntries([
    entryOf('rulesSet', {
      id: 'fen-rules',
      abilities: [{ key: 'WIT', name: 'Wits' }],
      abilityModifiers: { WIT: [{ range: '3-7', literacy: 'Cannot read' }, { range: '8-18', literacy: 'Reads and writes' }] },
    }),
    entryOf('hook', { id: 'fen-scores', kind: 'fill', when: 'abilityScoreChanged', from: 'abilityModifiers', target: 'abilityModifiers' }),
    entryOf('class', { id: 'mire-reaver', name: 'Mire Reaver', literacy: { value: 'Cannot read', toLevel: 1 } }),
    entryOf('class', { id: 'lantern-warden', name: 'Lantern Warden' }),
  ]);
  const reading: FieldDefinition = { id: 'f', campaignId: 'c', key: 'reading', label: 'Literacy', type: 'text', choices: [], group: 'Details', order: 0, showOnCard: false, hidden: false, fill: READS, required: false, from: null };
  const fieldDefs = over.field === false ? [] : [reading];
  const character = {
    id: 'a-1',
    name: 'Wren',
    level: over.level ?? 1,
    hpCurrent: 5,
    hpMax: 5,
    classRef: over.classId ?? 'mire-reaver',
    raceRef: null,
    creation: null,
    expertise: null,
    xp: null,
    spellBook: [],
    editedFields: over.edited ?? [],
    portraitAssetId: null,
    fields: { ...(over.WIT === null ? {} : { WIT: over.WIT ?? 14 }),...(over.saved === undefined ? {} : { reading: over.saved }) },
  };
  const { figures } = printedCharacter({ character, fieldDefs, company: '', setting, play: { prepared: [], spellsCast: {},acOverride: null }, lines: [], mode: 'none', treasureSwitch: null, purse: null, litLineId: null, notes: [] });
  return { paper: figures[READS], screen: characterFigures(setting, character, fieldDefs).values.reading };
}

describe('the literacy on the paper', () => {
  // Purpose: a box that asks for a score's literacy says what the character's sheet says on the screen: the class's own
  // while it holds, also over the word that creation saved, then the score's; a word typed by hand stays.
  it.each<[string, Parameters<typeof literacyOf>[0], string]>([
    ["is the class's own at its level, whatever the score", {}, 'Cannot read'],
    ["is the class's own over what creation saved", { saved: 'Reads and writes' }, 'Cannot read'],
    ["is the score's after the class's last level", { level: 2, saved: 'Cannot read' }, 'Reads and writes'],
    ['is the word typed by hand', { saved: 'Reads and writes', edited: ['reading'] }, 'Reads and writes'],
    ['is the word saved for a class with none of its own', { classId: 'lantern-warden', saved: 'Knows her own name' }, 'Knows her own name'],
  ])('%s, as on the screen', (_name, over, words) => {
    expect(literacyOf(over)).toEqual({ paper: words, screen: words });
  });

  // Purpose: for a class with no literacy of its own and nothing saved, the box has the score's, as before.
  it("is the score's for a class with none of its own", () => {
    expect(literacyOf({ classId: 'lantern-warden' }).paper).toBe('Reads and writes');
    expect(literacyOf({ classId: 'lantern-warden', WIT: 5 }).paper).toBe('Cannot read');
  });

  // Purpose: a layout with no visible literacy field still prints the class's own.
  it("is the class's own where the layout has no field for it", () => {
    expect(literacyOf({ field: false }).paper).toBe('Cannot read');
    expect(literacyOf({ field: false, level: 2 }).paper).toBe('Reads and writes');
  });

  // Purpose: the class's own does not wait for the score: with none set, the box still has it, and another class's is empty.
  it("is the class's own also with no score set", () => {
    expect(literacyOf({ field: false, WIT: null }).paper).toBe('Cannot read');
    expect(literacyOf({ field: false, WIT: null, classId: 'lantern-warden' }).paper).toBeUndefined();
  });
});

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
