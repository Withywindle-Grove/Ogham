// Who uses a switched-off piece, and the words that say so (docs/specs/supplement-switches.md, "The GM's flag", C4,
// ticket #328; mockup december/56, frame 56-3, approved 2026-11-30; sp-5, sp-15). The names come from #314's
// `entryUses` over the campaign's characters as the GM reads them (`loadUsesWorld`); only characters are named, never
// a place or a rule choice. The words are page 56's words table: the toast "Switched off Ash-kin. Wren and Pell use
// it." (three or more: "Wren, Pell and 3 more use it."), the piece's own row "Used by 2 characters", its topic row
// "Ash-kin is off and used by 2 characters". The GM's screens only: a player sees nothing new (pt-13 stands).
import type { Db } from '../../core/supabase.ts';
import { allRows } from './allRows.ts';
import { entryUses, type UsesCampaign, type UsesCharacter } from './entryUses.ts';
import { partOf } from './supplementParts.ts';

/** The campaigns and characters `entryUses` reads. */
export interface UsesWorld {
  campaigns: readonly UsesCampaign[];
  characters: readonly UsesCharacter[];
}

/** An entry's key as `entryUses` asks for it: "<kind>/<id>" ("race/ash-kin", "class/reed-witch"). */
export const pieceKey = (entry: { kind: string; packEntryId: string }): string => `${entry.kind}/${entry.packEntryId}`;

/** A GM toolkit or adventure article's keys: every entry that comes in it, options left out (they are the campaign's). */
export function partKeys(entries: readonly { kind: string; packEntryId: string; data: Record<string, unknown> }[], partId: string): string[] {
  return entries.filter((e) => e.kind !== 'option' && partOf(e.data) === partId).map(pieceKey);
}

/**
 * The characters using any of these entries, each named once, in the order the world gives them (oldest first). With
 * `packId`, a held item counts only from that pack (`entryUses`). A campaign's own uses (a rule choice, a place) name
 * no one.
 */
export function charactersUsing(keys: readonly string[], world: UsesWorld, packId: string | null = null): string[] {
  const ids = new Set<string>();
  for (const uses of entryUses(keys, world, packId).values()) for (const use of uses) if (use.characterId) ids.add(use.characterId);
  return world.characters.filter((c) => ids.has(c.id)).map((c) => c.name);
}

const characters = (n: number) => `${n} ${n === 1 ? 'character' : 'characters'}`;

/** The piece's own row (56-3): "Used by 2 characters". */
export const usedByWords = (n: number): string => `Used by ${characters(n)}`;

/** Its topic row (56-3): "Ash-kin is off and used by 2 characters". */
export const offAndUsedWords = (name: string, n: number): string => `${name} is off and used by ${characters(n)}`;

/**
 * Who uses it, as the toast says (56's words table): "Wren uses it.", "Wren and Pell use it.", three or more "Wren,
 * Pell and 3 more use it."; `what` in place of "it" when the toast names more than the piece. '' with no one.
 */
export function whoUsesWords(names: readonly string[], what = 'it'): string {
  if (names.length === 0) return '';
  if (names.length === 1) return `${names[0]} uses ${what}.`;
  const who = names.length === 2 ? `${names[0]} and ${names[1]}` : `${names[0]}, ${names[1]} and ${names.length - 2} more`;
  return `${who} use ${what}.`;
}

/** The toast when a piece is switched off (56-3): "Switched off Ash-kin. Wren and Pell use it."; no one, the plain one. */
export function switchedOffWords(name: string, users: readonly string[]): string {
  return [`Switched off ${name}.`, whoUsesWords(users)].filter(Boolean).join(' ');
}

const list = (value: unknown) => (Array.isArray(value) ? value : []);

/**
 * The campaign's characters as the GM reads them, for `entryUses`: every character (a player's or the GM's own) not
 * archived, oldest first, with its play row (spells prepared and chosen) and the soft pointers of what it holds. The
 * campaign's field definitions, rule choices and places are left empty: no switch reads them (a background's pick, a
 * rule choice or a place names no character here). Null when it can't be read.
 */
export async function loadUsesWorld(db: Db, campaignId: string): Promise<UsesWorld | null> {
  const [actors, play, lines] = await Promise.all([
    db.from('actors').select('id, campaign_id, name, status, classes, race_ref, spell_book, creation, fields, created_at').eq('campaign_id', campaignId).eq('kind', 'pc'),
    db.from('character_play').select('actor_id, prepared, chosen').eq('campaign_id', campaignId),
    allRows((from, to) => db.from('inventory_lines').select('id, actor_id, source_pack_id, source_entry_id').eq('campaign_id', campaignId).order('id').range(from, to)),
  ]);
  if (actors.error || play.error || !lines) return null;
  const characters = [...actors.data]
    .filter((a) => a.status !== 'archived')
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map(
      (a): UsesCharacter => {
        const row = play.data.find((p) => p.actor_id === a.id);
        return {
          id: a.id,
          campaignId: a.campaign_id,
          name: a.name,
          classes: a.classes,
          raceRef: a.race_ref,
          spellBook: list(a.spell_book),
          play: row ? { prepared: row.prepared, chosen: row.chosen } : null,
          creation: a.creation,
          fields: a.fields,
          items: lines.filter((l) => l.actor_id === a.id).map((l) => ({ sourcePackId: l.source_pack_id, sourceEntryId: l.source_entry_id })),
        };
      },
    );
  return { campaigns: [{ id: campaignId, name: '', fieldDefinitions: [], packs: [], places: [] }], characters };
}
