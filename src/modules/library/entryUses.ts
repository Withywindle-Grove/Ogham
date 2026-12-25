// Which characters use an entry (ticket #314; spec supplement-import, "The Update preview's names"; spec
// supplement-switches, "Who uses a piece"). Prefactoring shared by the Update preview's names (B3) and the GM's
// switches (C07). Pure: over the GM's characters of the campaigns in question, their campaigns' rule choices and their
// places made in play, it answers for a set of entries, keyed "<kind>/<id>" as `replacedBy` keys an old id, who uses
// each and as what. It reads only stored ids (04: a character's classes, kindred, spell book and prepared spells,
// creation's patron, list fields fed by a trait list, held items' source entry; a pack link's option choices; a
// place's pack link), which the GM's own reads already give; nothing here reaches a player's device.
import { spellsKnown } from '../characters/spellBook.ts';
import type { Choices } from './optionGate.ts';

/** What a character or campaign uses an entry as. */
export type UseAs = 'kindred' | 'class' | 'spell' | 'background' | 'patron' | 'item' | 'condition' | 'ruleChoice' | 'place';

/** One use of an entry: a character's (with `characterId`), or the campaign's own (a rule choice, a place, an item no character carries, a condition someone has). */
export interface EntryUse {
  campaignId: string;
  campaignName: string;
  characterId?: string;
  characterName?: string;
  as: UseAs;
  /** A background's field label ("Background", "Sign"); a rule choice's choice id; a place's name. Absent for the rest. */
  detail?: string;
  /** A background's pick as the field keeps it: the entry's id in its trait list. Absent for the rest. */
  pick?: string;
}

/** A character as stored (actors, its inventory lines and its character_play row), as the GM reads it. */
export interface UsesCharacter {
  id: string;
  campaignId: string;
  name: string;
  /** actors.classes: [{ classRef, level, xp }]. */
  classes: unknown;
  /** actors.race_ref. */
  raceRef: string | null;
  /** actors.spell_book as stored, either shape (`spellsKnown` reads it: every spell of every book). */
  spellBook: unknown;
  /** The character_play row's `prepared` and `chosen` ([{ spell, level }]), or null without one. */
  play: { prepared: unknown; chosen: unknown } | null;
  /** actors.creation: its `patron` ({ id, name }). */
  creation: unknown;
  /** actors.fields: values by field key; a list field fed by a trait list keeps the entry's id. */
  fields: unknown;
  /** The character's inventory lines' soft pointers (source_pack_id, source_entry_id). */
  items: readonly { sourcePackId: string | null; sourceEntryId: string | null }[];
}

/** A campaign as the GM reads it: its field definitions, its pack links' rule choices and its places. */
export interface UsesCampaign {
  id: string;
  name: string;
  /** field_definitions: a list field's `from` names the trait list it is fed by. */
  fieldDefinitions: readonly { key: string; label: string; type: string; from: string | null }[];
  /** campaign_packs: the pack and its option choices ({ <option id>: <choice id> }). */
  packs: readonly { packId: string; optionChoices: Choices }[];
  /** places: those made from a pack location (`packId`, `packEntryId`); an undone one is left out. */
  places: readonly { name: string; packId: string | null; packEntryId: string | null; undone: boolean }[];
  /** The soft pointers of the inventory lines no character carries (the Party Stash's, a cache's). Absent: not read. */
  stash?: readonly { sourcePackId: string | null; sourceEntryId: string | null }[];
  /** The condition ids of the statuses still on someone. A use of the campaign's, so no list names who. Absent: not read. */
  conditions?: readonly string[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const records = (value: unknown) => (Array.isArray(value) ? value.filter(isRecord) : []);

/** Each stored id a character holds, keyed as the entries are, with what it is used as. */
function characterKeys(character: UsesCharacter, campaign: UsesCampaign, packId: string | null): { key: string; as: UseAs; detail?: string; pick?: string }[] {
  const keys: { key: string; as: UseAs; detail?: string; pick?: string }[] = [];
  if (text(character.raceRef)) keys.push({ key: `race/${text(character.raceRef)}`, as: 'kindred' });
  for (const c of records(character.classes)) if (text(c.classRef)) keys.push({ key: `class/${text(c.classRef)}`, as: 'class' });
  const spells = [...spellsKnown(character.spellBook).map(text), ...records(character.play?.prepared).map((s) => text(s.spell)), ...records(character.play?.chosen).map((s) => text(s.spell))];
  for (const spell of spells) if (spell) keys.push({ key: `spell/${spell}`, as: 'spell' });
  const patron = isRecord(character.creation) && isRecord(character.creation.patron) ? text(character.creation.patron.id) : '';
  if (patron) keys.push({ key: `patron/${patron}`, as: 'patron' });
  const fields = isRecord(character.fields) ? character.fields : {};
  for (const field of campaign.fieldDefinitions) {
    const pick = field.type === 'list' && field.from ? text(fields[field.key]) : '';
    if (pick) keys.push({ key: `traitList/${field.from}`, as: 'background', detail: field.label, pick });
  }
  for (const line of character.items) {
    if (line.sourceEntryId && (packId === null || line.sourcePackId === packId)) keys.push({ key: `item/${line.sourceEntryId}`, as: 'item' });
  }
  return keys;
}

/**
 * Who uses each entry asked for ("<kind>/<id>"): its characters by what they use it as, and the campaigns' own uses (a
 * rule choice, a place made in play, an item in the stash, a condition someone has), in the order of the campaigns and characters given; an entry no one uses gives
 * an empty list. Only characters of the campaigns given count. With `packId`, the uses that store their pack (a held
 * item, a rule choice, a place) count only for that pack; the rest store a bare id and count whatever the pack.
 * A rule choice is keyed by the option id its pack link stores it under, which may be an old id the option has since
 * replaced (renamedChoices.ts reads it through; the stored map is never rewritten): ask for the old key too.
 */
export function entryUses(
  keys: readonly string[],
  world: { campaigns: readonly UsesCampaign[]; characters: readonly UsesCharacter[] },
  packId: string | null = null,
): Map<string, EntryUse[]> {
  const uses = new Map<string, EntryUse[]>(keys.map((key) => [key, []]));
  const add = (key: string, use: EntryUse) => {
    const list = uses.get(key);
    if (!list) return;
    const same = (u: EntryUse) => u.campaignId === use.campaignId && u.characterId === use.characterId && u.as === use.as && u.detail === use.detail && u.pick === use.pick;
    if (!list.some(same)) list.push(use);
  };
  for (const campaign of world.campaigns) {
    const where = { campaignId: campaign.id, campaignName: campaign.name };
    for (const character of world.characters) {
      if (character.campaignId !== campaign.id) continue;
      for (const { key, as, detail, pick } of characterKeys(character, campaign, packId)) {
        add(key, { ...where, characterId: character.id, characterName: character.name, as, ...(detail !== undefined ? { detail } : {}), ...(pick !== undefined ? { pick } : {}) });
      }
    }
    for (const link of campaign.packs) {
      if (packId !== null && link.packId !== packId) continue;
      for (const [option, choice] of Object.entries(link.optionChoices)) add(`option/${option}`, { ...where, as: 'ruleChoice', detail: choice });
    }
    for (const place of campaign.places) {
      if (place.undone || !place.packEntryId || (packId !== null && place.packId !== packId)) continue;
      add(`location/${place.packEntryId}`, { ...where, as: 'place', detail: place.name });
    }
    for (const line of campaign.stash ?? []) if (line.sourceEntryId && (packId === null || line.sourcePackId === packId)) add(`item/${line.sourceEntryId}`, { ...where, as: 'item' });
    for (const condition of campaign.conditions ?? []) add(`condition/${condition}`, { ...where, as: 'condition' });
  }
  return uses;
}
