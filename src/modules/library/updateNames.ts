// The characters an Update changes (ticket #318; spec supplement-import, "The Update preview's names"; frame 56-5 of
// december/56, approved 2026-11-30). Before saving, the preview names each character whose stored ids meet an entry the
// new version renames or removes, with its campaign and one sentence per change in 56-5's words. Who holds what is read
// by the one stored-id reader (`entryUses`, #314), by every id an entry goes by (`idsOfEntry`, #315); the renames are
// `comparePacks`' (#315). A campaign's own uses (a rule choice, a place made in play) name no character and are left
// out here. Pure.
import { possessive } from '../../core/nameWords.ts';
import { entryUses, type EntryUse } from './entryUses.ts';
import type { UsesWorld } from './keptEntries.ts';
import type { comparePacks, PackEntry } from './packFile.ts';
import { idsOfEntry } from './stack.ts';

/** One character the Update changes: who, where, and what changes for them, one sentence each. */
export interface ChangedCharacter {
  characterId: string;
  name: string;
  campaignName: string;
  changes: string[];
}

type Diff = ReturnType<typeof comparePacks>;
type Change = { kind: 'renamed'; from: string; to: string } | { kind: 'removed'; name: string; entry: PackEntry };

/** How a sentence speaks of a character: a pronoun from the sheet's own word, else the name repeated (no guess). */
interface Voice {
  /** "Her", "His", "Their", "Wren’s" (at a sentence's start). */
  whose: string;
  /** "She keeps it.", "They keep it.", "Wren keeps it." */
  keeps: string;
  /** "her", "his", "their", "Wren’s" (inside a sentence). */
  sheetOf: string;
}

const PRONOUNS: Record<'she' | 'he' | 'they', Voice> = {
  she: { whose: 'Her', keeps: 'She keeps it.', sheetOf: 'her' },
  he: { whose: 'His', keeps: 'He keeps it.', sheetOf: 'his' },
  they: { whose: 'Their', keeps: 'They keep it.', sheetOf: 'their' },
};
const PRONOUN_OF: Record<string, keyof typeof PRONOUNS | undefined> = { she: 'she', her: 'she', hers: 'she', he: 'he', him: 'he', his: 'he', they: 'they', them: 'they', their: 'they' };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * The character's own word for themself, if the sheet has one: a campaign field labelled or keyed "Pronouns" (or
 * "Pronoun"), its first word read ("she/her", "He", "they them"). Anything else, or no such field, gives the name.
 */
export function voiceOf(name: string, fields: unknown, definitions: readonly { key: string; label: string }[]): Voice {
  const values = isRecord(fields) ? fields : {};
  const field = definitions.find((d) => /^pronouns?$/i.test(d.label.trim()) || /^pronouns?$/i.test(d.key.trim()));
  const first = field ? text(values[field.key]).toLowerCase().split(/[^a-z]+/)[0] ?? '' : '';
  const pronoun = PRONOUN_OF[first];
  if (pronoun) return PRONOUNS[pronoun];
  return { whose: possessive(name), keeps: `${name} keeps it.`, sheetOf: possessive(name) };
}

/** What the character holds the entry as, in a sentence's words: "kindred", "spell", a background field's own label. */
function heldAs(use: EntryUse): string | null {
  switch (use.as) {
    case 'background':
      return (use.detail ?? 'background').toLowerCase();
    case 'kindred':
    case 'class':
    case 'spell':
    case 'patron':
    case 'item':
      return use.as;
    default:
      return null;
  }
}

/** A background's pick by its name in the removed trait list ("Eel-catcher"), else the list's own name. */
function pickName(entry: PackEntry, pick: string | undefined): string {
  const rows = Array.isArray(entry.data.entries) ? entry.data.entries.filter(isRecord) : [];
  const index = rows.findIndex((row, i) => (text(row.id) || `entry-${i + 1}`) === pick);
  return index >= 0 ? text(rows[index]!.name) || pick! : entry.name;
}

/** One change in 56-5's words; null when nothing on the sheet changes (a rename that keeps its name, a renamed list). */
function sentence(change: Change, use: EntryUse, voice: Voice, packName: string): string | null {
  const what = heldAs(use);
  if (!what) return null;
  if (change.kind === 'renamed') {
    // A background shows its pick, not the list's name, and a rename that keeps its name changes nothing seen.
    if (use.as === 'background' || change.from === change.to) return null;
    return `${voice.whose} ${what} ${change.from} is now called ${change.to}. ${voice.keeps}`;
  }
  const name = use.as === 'background' ? pickName(change.entry, use.pick) : change.name;
  return `${voice.whose} ${what} ${name} is no longer in ${packName}. It stays on ${voice.sheetOf} sheet, marked Off.`;
}

/**
 * Each character an Update changes, by campaign and then by name, with one sentence per change (renames first, then
 * removals, in the pack's order). `before` is the pack's stored entries (as `comparePacks` was given them), `diff` what
 * the new version does to them, `world` what the campaigns using the pack hold (`loadUsesWorld`). Empty when the
 * Update touches no character.
 */
export function updateNames(before: readonly PackEntry[], diff: Diff, world: UsesWorld, packId: string, packName: string): ChangedCharacter[] {
  const byKey = new Map(before.map((entry) => [`${entry.kind}/${entry.packEntryId}`, entry]));
  const changes: { keys: string[]; change: Change }[] = [];
  for (const { from, to } of diff.renamed) {
    const entry = byKey.get(`${from.kind}/${from.packEntryId}`);
    if (entry) changes.push({ keys: idsOfEntry(entry).map((id) => `${entry.kind}/${id}`), change: { kind: 'renamed', from: from.name, to: to.name } });
  }
  for (const removed of diff.removed) {
    const entry = byKey.get(`${removed.kind}/${removed.packEntryId}`);
    if (entry) changes.push({ keys: idsOfEntry(entry).map((id) => `${entry.kind}/${id}`), change: { kind: 'removed', name: removed.name, entry } });
  }
  const uses = entryUses([...new Set(changes.flatMap((c) => c.keys))], world, packId);
  const characters = new Map(world.characters.map((c) => [c.id, c]));
  const campaigns = new Map(world.campaigns.map((c) => [c.id, c]));
  const named = new Map<string, ChangedCharacter>();
  for (const { keys, change } of changes) {
    const seen = new Set<string>();
    for (const use of keys.flatMap((key) => uses.get(key) ?? [])) {
      if (!use.characterId) continue;
      const character = characters.get(use.characterId);
      const campaign = campaigns.get(use.campaignId);
      if (!character || !campaign) continue;
      const line = sentence(change, use, voiceOf(character.name, character.fields, campaign.fieldDefinitions), packName);
      // A character holding one entry by two of its ids, or twice over (a spell in the book and prepared), hears it once.
      if (!line || seen.has(`${use.characterId}/${line}`)) continue;
      seen.add(`${use.characterId}/${line}`);
      const row = named.get(use.characterId) ?? { characterId: use.characterId, name: character.name, campaignName: use.campaignName, changes: [] };
      row.changes.push(line);
      named.set(use.characterId, row);
    }
  }
  return [...named.values()].sort((a, b) => a.campaignName.localeCompare(b.campaignName) || a.name.localeCompare(b.name));
}

/** The one accent button's words (56-5): "Update in 3 campaigns", "Update in 1 campaign", or "Update" for none. */
export function updateButtonWords(campaigns: number): string {
  if (campaigns <= 0) return 'Update';
  return `Update in ${campaigns} ${campaigns === 1 ? 'campaign' : 'campaigns'}`;
}

/**
 * Who uses each renamed entry (frame 58-4's renames, "Wren uses it."; #384), by its new key ("class/lantern-warden"):
 * the characters holding it by any id it went by, by name, each once, A to Z. A rename no character holds is left out.
 */
export function renamedUsers(before: readonly PackEntry[], diff: Diff, world: UsesWorld, packId: string): Map<string, string[]> {
  const byKey = new Map(before.map((entry) => [`${entry.kind}/${entry.packEntryId}`, entry]));
  const renames = diff.renamed.flatMap(({ from, to }) => {
    const entry = byKey.get(`${from.kind}/${from.packEntryId}`);
    return entry ? [{ to: `${to.kind}/${to.packEntryId}`, keys: idsOfEntry(entry).map((id) => `${entry.kind}/${id}`) }] : [];
  });
  const uses = entryUses([...new Set(renames.flatMap((r) => r.keys))], world, packId);
  const names = new Map(world.characters.map((c) => [c.id, c.name]));
  const users = new Map<string, string[]>();
  for (const { to, keys } of renames) {
    const who = [...new Set(keys.flatMap((key) => uses.get(key) ?? []).flatMap((use) => (use.characterId && names.has(use.characterId) ? [names.get(use.characterId)!] : [])))].sort((a, b) => a.localeCompare(b));
    if (who.length > 0) users.set(to, who);
  }
  return users;
}

/** The line over the names (56-5): "2 characters it changes", "1 character it changes". */
export function changedCountWords(count: number): string {
  return `${count} ${count === 1 ? 'character' : 'characters'} it changes`;
}
