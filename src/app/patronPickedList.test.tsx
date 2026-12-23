// A patron whose spells extend a class with a choice of spell lists (#673; pt-5, cl-4, the lead's ruling B): its swaps
// follow the list the character picked. The patron The Lamp Keeper extends the Fen Caller, who picks Marsh rites or Lamp
// lore. Its followers: the Reed Caller (picks Marsh rites, Lamp lore or Bog songs), the Lamp Singer (one list, Lamp
// lore) and the Bog Singer (one list, Bog songs). Every name is invented.
import { describe, expect, it } from 'vitest';
import type { MyCharacter } from '../core/myCharacters.ts';
import { firstSpellsPlan } from '../modules/characters/firstSpells.ts';
import { swapsApplyTo } from '../modules/characters/patrons.ts';
import { withSpellList } from '../modules/characters/spellListPick.ts';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { settingInPlay } from '../modules/library/settingInPlay.ts';
import { characterFigures } from './fromSetting.ts';
import { classListOf, patronInSetting } from './patronGarb.ts';
import { prepareSource } from './PrepareScreen.tsx';

const PACK: CampaignPack = { id: 'link-fen', campaignId: 'camp-1', packId: 'fen', name: 'Fen Rules', shortName: 'Fen', version: '0.1', kind: 'setting', optionChoices: {}, priority: 1, overrides: {}, campaignHomebrew: false };
const entry = (kind: CampaignEntry['kind'], id: string, name: string, data: Record<string, unknown> = {}): CampaignEntry => ({ packId: 'fen', kind, packEntryId: id, name, data: { id, name, ...data } });
const caster = (id: string, name: string, listId: unknown) => entry('class', id, name, { spellcasting: { type: 'divine', listId, firstSpells: { choose: 1 } } });
const list = (id: string, name: string, spells: string[]) => entry('spellList', id, name, { levels: [{ level: 1, spells }] });

const setting = settingInPlay(
  [PACK],
  [
    caster('fen-caller', 'Fen Caller', ['marsh-rites', 'lamp-lore']),
    caster('reed-caller', 'Reed Caller', ['marsh-rites', 'lamp-lore', 'bog-songs']),
    caster('lamp-singer', 'Lamp Singer', 'lamp-lore'),
    caster('bog-singer', 'Bog Singer', 'bog-songs'),
    list('marsh-rites', 'Marsh rites', ['mend-net', 'still-water']),
    list('lamp-lore', 'Lamp lore', ['mend-net', 'glimmer']),
    list('bog-songs', 'Bog songs', ['mend-net', 'low-hum']),
    ...['mend-net', 'still-water', 'glimmer', 'low-hum', 'keepers-light'].map((id) => entry('spell', id, id)),
    entry('patron', 'lamp-keeper', 'The Lamp Keeper', {
      followers: { classes: ['fen-caller', 'reed-caller', 'lamp-singer', 'bog-singer'] },
      spells: { extends: 'fen-caller', swap: [{ level: 1, replaces: 'mend-net', with: 'keepers-light' }] },
    }),
  ],
  null,
);
const creationWith = (picked: string | null) => withSpellList({ patron: { id: 'lamp-keeper', name: 'The Lamp Keeper' } }, picked);
const applies = (classRef: string, picked: string | null) => {
  const creation = creationWith(picked);
  return swapsApplyTo(patronInSetting(setting, creation)!, classRef, classListOf(setting, { classRef, creation }));
};

describe('a patron that extends a class with a choice of spell lists (#673)', () => {
  // Purpose: a follower who picked one of the extended class's lists gets the swaps, whichever of them it is.
  it('swaps in the list the character picked, when the extended class offers it', () => {
    expect(applies('reed-caller', 'lamp-lore')).toBe(true);
    expect(applies('reed-caller', 'marsh-rites')).toBe(true);
  });

  // Purpose: a picked list the extended class does not offer is never swapped, nor is anything before a list is picked.
  it('leaves a list the extended class does not offer, and a list not picked yet', () => {
    expect(applies('reed-caller', 'bog-songs')).toBe(false);
    expect(applies('reed-caller', null)).toBe(false);
  });

  // Purpose: a follower whose class has one list needs no pick: its list is on the extended class's choice, or is not.
  it('reads a class with one list by that list', () => {
    expect(applies('lamp-singer', null)).toBe(true);
    expect(applies('bog-singer', null)).toBe(false);
  });

  // Purpose: First spells offers the patron's spell in the picked list, in place of the one it replaces.
  it('changes the spells First spells offers from the picked list', () => {
    const offered = (picked: string) => {
      const creation = creationWith(picked);
      const klass = setting.all.find((e) => e.packEntryId === 'reed-caller')!;
      const of = (kind: string) => setting.all.filter((e) => e.kind === kind);
      const plan = firstSpellsPlan(klass, 1, { spells: of('spell'), lists: of('spellList'), tables: [], choices: {} }, null, patronInSetting(setting, creation), classListOf(setting, { classRef: 'reed-caller', creation }), picked);
      return plan!.choose!.options.map((o) => o.id).sort();
    };
    expect(offered('lamp-lore')).toEqual(['glimmer', 'keepers-light']);
    expect(offered('bog-songs')).toEqual(['low-hum', 'mend-net']);
  });

  // Purpose: Prepare chooses from the same list as First spells: the picked one, with the patron's spell in it.
  it('changes the spells Prepare chooses from', () => {
    const candidates = (picked: string) => {
      const character = { id: 'wren', name: 'Wren', level: 1, classRef: 'reed-caller', raceRef: null, fields: {}, creation: creationWith(picked), spellBook: [] } as unknown as MyCharacter;
      return prepareSource(setting, characterFigures(setting, character, []), character).candidates.get(1);
    };
    expect(candidates('lamp-lore')).toEqual(['keepers-light', 'glimmer']);
    expect(candidates('bog-songs')).toEqual(['mend-net', 'low-hum']);
  });
});
