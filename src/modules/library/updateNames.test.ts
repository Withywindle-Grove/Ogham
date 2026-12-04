// The characters an Update changes (ticket #318; spec supplement-import, "The Update preview's names"; frame 56-5).
// Invented packs and characters only.
import { describe, expect, it } from 'vitest';
import type { UsesCampaign, UsesCharacter } from './entryUses.ts';
import { comparePacks, type EntryKind, type PackEntry } from './packFile.ts';
import { changedCountWords, renamedUsers, updateButtonWords, updateNames, voiceOf } from './updateNames.ts';

const PACK = 'p-reed';
const ZINE = 'The Reed Zine';
const entry = (kind: EntryKind, packEntryId: string, name: string, data: Record<string, unknown> = {}): PackEntry => ({ kind, packEntryId, name, data });
const character = (over: Partial<UsesCharacter> & Pick<UsesCharacter, 'id' | 'name' | 'campaignId'>): UsesCharacter => ({
  classes: [],
  raceRef: null,
  spellBook: [],
  play: null,
  creation: {},
  fields: {},
  items: [],
  ...over,
});
const pronouns = { key: 'pronouns', label: 'Pronouns', type: 'text', from: null };
const campaign = (id: string, name: string, over: Partial<UsesCampaign> = {}): UsesCampaign => ({ id, name, fieldDefinitions: [pronouns], packs: [{ packId: PACK, optionChoices: {} }], places: [], ...over });

const marsh = campaign('c-marsh', 'The Marsh Road');
const winter = campaign('c-winter', 'Winter at Reedholm');
const wren = character({ id: 'a-wren', name: 'Wren', campaignId: 'c-marsh', raceRef: 'ash-kin', fields: { pronouns: 'she/her' } });
const pell = character({ id: 'a-pell', name: 'Pell', campaignId: 'c-winter', spellBook: ['mud-step'], fields: { pronouns: 'he/him' } });
const moss = character({ id: 'a-moss', name: 'Moss', campaignId: 'c-winter', spellBook: ['reed-call'] });

const before = [entry('race', 'ash-kin', 'Ash-kin'), entry('spell', 'mud-step', 'Mud step'), entry('spell', 'reed-call', 'Reed call')];
const after = [entry('race', 'ash-born', 'Ash-born', { replaces: ['ash-kin'] }), entry('spell', 'reed-call', 'Reed call')];
const world = { campaigns: [marsh, winter], characters: [wren, pell, moss] };

describe('who an Update changes', () => {
  // Purpose: each character holding a renamed or removed entry is named with their campaign and 56-5's sentence; one holding neither is not named.
  it('names each touched character with their campaign and what changes', () => {
    expect(updateNames(before, comparePacks(before, after), world, PACK, ZINE)).toEqual([
      { characterId: 'a-wren', name: 'Wren', campaignName: 'The Marsh Road', changes: ['Her kindred Ash-kin is now called Ash-born. She keeps it.'] },
      { characterId: 'a-pell', name: 'Pell', campaignName: 'Winter at Reedholm', changes: ['His spell Mud step is no longer in The Reed Zine. It stays on his sheet, marked Off.'] },
    ]);
  });

  // Purpose: with no pronoun on the sheet the name is repeated, never a guessed pronoun.
  it('repeats the name when the sheet has no pronoun', () => {
    const noWord = { campaigns: [winter], characters: [{ ...pell, fields: {} }] };
    expect(updateNames(before, comparePacks(before, after), noWord, PACK, ZINE)[0]?.changes).toEqual(["Pell’s spell Mud step is no longer in The Reed Zine. It stays on Pell’s sheet, marked Off."]);
  });

  // Purpose: a character in a campaign that does not use the pack is not named, though their sheet holds the same id.
  it('leaves out characters of campaigns not given', () => {
    const elsewhere = character({ id: 'a-rush', name: 'Rush', campaignId: 'c-other', spellBook: ['mud-step'] });
    const names = updateNames(before, comparePacks(before, after), { campaigns: [marsh, winter], characters: [wren, pell, elsewhere] }, PACK, ZINE);
    expect(names.map((n) => n.name)).toEqual(['Wren', 'Pell']);
  });

  // Purpose: an Update that touches no character names no one (the preview then draws no list).
  it('names no one when no character holds a changed entry', () => {
    expect(updateNames(before, comparePacks(before, after), { campaigns: [winter], characters: [moss] }, PACK, ZINE)).toEqual([]);
  });

  // Purpose: a character who stored an older id of a renamed entry (one its `replaces` lists) is named too.
  it('finds a character by an older id the entry already replaced', () => {
    const stored = [entry('race', 'ash-kin', 'Ash-kin', { replaces: ['cinder-kin'] })];
    const old = character({ id: 'a-old', name: 'Brannoch', campaignId: 'c-marsh', raceRef: 'cinder-kin', fields: { pronouns: 'they' } });
    const names = updateNames(stored, comparePacks(stored, after), { campaigns: [marsh], characters: [old] }, PACK, ZINE);
    expect(names[0]?.changes).toEqual(['Their kindred Ash-kin is now called Ash-born. They keep it.']);
  });

  // Purpose: a spell in the book and also prepared is said once; two changes for one character are two sentences.
  it('says each change once per character', () => {
    const both = character({ id: 'a-pell', name: 'Pell', campaignId: 'c-winter', raceRef: 'ash-kin', spellBook: ['mud-step'], play: { prepared: [{ spell: 'mud-step', level: 1 }], chosen: [] }, fields: { pronouns: 'he' } });
    const names = updateNames(before, comparePacks(before, after), { campaigns: [winter], characters: [both] }, PACK, ZINE);
    expect(names[0]?.changes).toEqual(['His kindred Ash-kin is now called Ash-born. He keeps it.', 'His spell Mud step is no longer in The Reed Zine. It stays on his sheet, marked Off.']);
  });

  // Purpose: a rename that keeps its name changes nothing a person sees on the sheet, so it names no one.
  it('names no one for a rename that keeps the name', () => {
    const same = [entry('race', 'ash-born', 'Ash-kin', { replaces: ['ash-kin'] })];
    expect(updateNames(before, comparePacks(before, same), { campaigns: [marsh], characters: [wren] }, PACK, ZINE)).toEqual([]);
  });

  // Purpose: a removed background names the character's pick by its name, with the field's own label.
  it('names a removed background by its pick', () => {
    const lists = [entry('traitList', 'fen-backgrounds', 'Fen backgrounds', { entries: [{ id: 'eel-catcher', name: 'Eel-catcher' }] })];
    const reed = campaign('c-marsh', 'The Marsh Road', { fieldDefinitions: [{ key: 'background', label: 'Background', type: 'list', from: 'fen-backgrounds' }] });
    const rush = character({ id: 'a-rush', name: 'Rush', campaignId: 'c-marsh', fields: { background: 'eel-catcher' } });
    const names = updateNames(lists, comparePacks(lists, []), { campaigns: [reed], characters: [rush] }, PACK, ZINE);
    expect(names[0]?.changes).toEqual(["Rush’s background Eel-catcher is no longer in The Reed Zine. It stays on Rush’s sheet, marked Off."]);
  });
});

describe('the pronoun read from the sheet', () => {
  // Purpose: only a field named Pronouns gives a pronoun, and only she, he or they; anything else repeats the name.
  it('reads she, he and they, and nothing else', () => {
    expect(voiceOf('Wren', { pronouns: 'She/Her' }, [pronouns]).keeps).toBe('She keeps it.');
    expect(voiceOf('Pell', { pronouns: 'him' }, [pronouns]).whose).toBe('His');
    expect(voiceOf('Moss', { pronouns: 'xe/xem' }, [pronouns]).keeps).toBe('Moss keeps it.');
    expect(voiceOf('Moss', { notes: 'she' }, [{ key: 'notes', label: 'Notes' }]).whose).toBe('Moss’');
  });

  // Purpose: a repeated name takes the app's one possessive (core/nameWords.ts): a curly apostrophe, and a bare one
  // after a final s ("Wren of the Lantern Wardens’ sheet"), as everywhere else a name is made possessive (review nit 7).
  it("makes a repeated name possessive the app's one way", () => {
    expect(voiceOf('Pell', {}, []).sheetOf).toBe('Pell’s');
    expect(voiceOf('Wren of the Lantern Wardens', {}, []).whose).toBe('Wren of the Lantern Wardens’');
  });
});

describe('the button and the names’ line', () => {
  // Purpose: the one button says how many campaigns the Update reaches, and plain "Update" for none.
  it('says the campaigns on the button for 0, 1 and 3', () => {
    expect(updateButtonWords(0)).toBe('Update');
    expect(updateButtonWords(1)).toBe('Update in 1 campaign');
    expect(updateButtonWords(3)).toBe('Update in 3 campaigns');
  });

  // Purpose: the line over the names counts the characters in words that agree with the number.
  it('counts the characters it changes', () => {
    expect(changedCountWords(1)).toBe('1 character it changes');
    expect(changedCountWords(2)).toBe('2 characters it changes');
  });
});

describe('who uses a renamed entry (frame 58-4, #384)', () => {
  // Purpose: the renames' list says who holds each renamed entry, by its new key; a rename no one holds is left out.
  it('names the characters holding a renamed entry by its old id, and leaves out a rename no one holds', () => {
    const renamedSpell = [...after, entry('spell', 'reed-song', 'Reed song', { replaces: ['reed-call'] })].filter((e) => e.packEntryId !== 'reed-call');
    const users = renamedUsers(before, comparePacks(before, renamedSpell), world, PACK);
    expect(Object.fromEntries(users)).toEqual({ 'race/ash-born': ['Wren'], 'spell/reed-song': ['Moss'] });
    expect(renamedUsers(before, comparePacks(before, after), { campaigns: [marsh, winter], characters: [pell] }, PACK).size).toBe(0);
  });
});
