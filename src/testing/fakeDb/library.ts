// The stand-in's copy of who reads a pack's entry, a patch above all (spec docs/specs/shared-scenarios.md, SC-F;
// arch3-1's split of fakeDb.ts, one file per module). The patch rule's old-id reach came in
// 20261212130000_kpg_patch_old_id.sql and 20261212220000_kpg_patch_old_id_per_pack.sql. Caught by
// src/testing/scenarios/secretPatch.scenario.ts: the stand-in let every player read a patch that named a secret
// condition, by its id or an old id, and changed no hidden part of it (a symbol), where the real read keeps it the GM's
// whatever it changes (review of #1062, Important 3). The copies, checked by the function-lineage check (#1546):
// mirrors: private.patch_hides_target_field from 20270102002130_patches_1788_left_over.sql
// mirrors: private.replaces_of from 20261213030000_kpg_old_id_blanks.sql
// mirrors: private.patch_ids from 20261213030000_kpg_old_id_blanks.sql
// mirrors: private.patch_open_to_me from 20270102002130_patches_1788_left_over.sql
// mirrors: private.patch_open_in from 20270102002130_patches_1788_left_over.sql
// mirrors: private.patch_names_unknown_target from 20270102002130_patches_1788_left_over.sql
import { ID } from '../../modules/library/entryId.ts';
import { patchIds, playerFacingEntry, type PatchTargets } from '../../modules/library/packFile.ts';

type Row = Record<string, unknown>;

/** The stand-in's tables a library read reads. */
export interface LibraryTables {
  library_entries: Row[];
  library_entry_secrets: Row[];
  campaign_packs: Row[];
}

/** The app's patch targets, with the stand-in's own test of a secret condition the patch reaches. */
interface StandInPatchTargets extends PatchTargets {
  reachesSecretCondition: (match: { kind: string; category: string; ids: string[] }) => boolean;
}

/**
 * Whether players read this entry, as the database's read rules say: the app's playerFacingEntry, a patch's targets
 * read in the packs alongside (`counts`: the campaigns whose reader counts), and a patch reaching a secret condition
 * kept the GM's.
 */
export function playerFacingIn(tables: LibraryTables, entry: Row, counts: (campaignId: unknown) => boolean): boolean {
  if (entry.kind !== 'patch') return playerFacingEntry(String(entry.kind), entry.data);
  const targets = patchTargetsIn(tables, entry.pack_id, counts);
  if (!playerFacingEntry('patch', entry.data, targets)) return false;
  const match = ((entry.data as Row | null)?.match ?? {}) as Row;
  const category = typeof match.category === 'string' ? match.category.trim() : '';
  return !targets.reachesSecretCondition({ kind: String(match.kind), category, ids: patchIds(match) });
}
/**
 * The blanks the database trims an old id and a patch's own ids of (private.replaces_of, private.patch_ids since
 * …_kpg_old_id_blanks.sql): every one JavaScript's .trim() takes, as code points. `fakeDb.blanks.test.ts` checks the list
 * against .trim() and against the migration.
 */
export const SQL_BLANKS = [0x20, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0xa0, 0x1680, 0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000, 0xfeff];
const BLANK_SET = new Set(SQL_BLANKS.map((c) => String.fromCodePoint(c)));

/** Trims the blanks the database trims (SQL_BLANKS), from both ends. */
export function trimBlanks(text: string): string {
  const chars = [...text];
  let start = 0;
  let end = chars.length;
  while (start < end && BLANK_SET.has(chars[start]!)) start++;
  while (end > start && BLANK_SET.has(chars[end - 1]!)) end--;
  return chars.slice(start, end).join('');
}

/** An entry's old ids, like private.replaces_of: its whole data's `replaces` (hidden part laid over), strings only, trimmed, blanks dropped. */
export function replacesOf(tables: Pick<LibraryTables, 'library_entry_secrets'>, entry: Row): string[] {
  const hidden = (tables.library_entry_secrets.find((s) => s.id === entry.id)?.data ?? {}) as Row;
  const was = { ...((entry.data ?? {}) as Row), ...hidden }.replaces;
  return Array.isArray(was) ? was.filter((r): r is string => typeof r === 'string').map(trimBlanks).filter((r) => r !== '') : [];
}

/** An entry's old ids that count as a claim, as private.old_ids_of: strings only, trimmed, and only what is an id. `data`: the part to read. */
export function oldIdsIn(data: unknown): string[] {
  const was = data && typeof data === 'object' ? (data as Row).replaces : undefined;
  return Array.isArray(was) ? was.filter((r): r is string => typeof r === 'string').map(trimBlanks).filter((r) => ID.test(r)) : [];
}

/**
 * The labels an entry hides one by one (`"fields.<label>"` in gmOnly, G-70; private.one_hidden_labels): only labels its
 * `fields` holds, and none when the whole block is hidden. `hiddenKeys` defaults to the gmOnly list.
 */
export function oneHiddenLabels(data: Row, hiddenKeys?: string[]): string[] {
  const gmOnly = Array.isArray(data.gmOnly) ? (data.gmOnly as unknown[]).map(String) : [];
  const fields = data.fields;
  if ((hiddenKeys ?? gmOnly).includes('fields') || !fields || typeof fields !== 'object' || Array.isArray(fields)) return [];
  return gmOnly.filter((g) => g.startsWith('fields.') && g.length > 7 && g.slice(7) in (fields as Row)).map((g) => g.slice(7));
}

/**
 * Like private.patch_open_to_me / private.patch_open_to_all (look-back review of #437, 2026-11-10): what a patch's
 * targets say about who reads it. Items: the fake database lets a member read every item of a pack their campaign
 * uses, so an item counts as readable when a pack attached in a campaign that attaches the patch's pack (one of
 * `counts`) has it. Hidden fields: the keys kept apart (library_entry_secrets) of every entry the patch may match, in
 * the patch's pack and every pack attached alongside it in any campaign. A patch that has nothing left to change in one
 * of the campaigns that count (#1788: each asked by its own packs) is the GM's: an id that no entry there has, now or as
 * an old one, or, with no ids, no entry there of its kind and category (#1777).
 */
function patchTargetsIn(tables: LibraryTables, packId: unknown, counts: (campaignId: unknown) => boolean): StandInPatchTargets {
  const campaigns = tables.campaign_packs.filter((cp) => cp.pack_id === packId).map((cp) => cp.campaign_id);
  const packsOf = (keep: (campaignId: unknown) => boolean) =>
    new Set([packId, ...tables.campaign_packs.filter((cp) => campaigns.includes(cp.campaign_id) && keep(cp.campaign_id)).map((cp) => cp.pack_id)]);
  // Like private.item_readable since hd-2 (…_dec_hd2_ways_on_read.sql): every campaign that counts must have the item,
  // not any one of them (a campaign's own answer, campaign_library, counts only itself).
  // mirrors: private.item_readable from 20261111190000_dec_hd2_ways_on_read.sql
  const counted = campaigns.filter(counts);
  const hasItem = (campaignId: unknown, id: string) =>
    tables.library_entries.some((e) => e.kind === 'item' && e.pack_entry_id === id && tables.campaign_packs.some((cp) => cp.campaign_id === campaignId && cp.pack_id === e.pack_id));
  const alongside = packsOf(() => true);
  const hiddenOf = (entry: Row) => (tables.library_entry_secrets.find((s) => s.id === entry.id)?.data ?? {}) as Row;
  // Like private.patch_hides_target_field (…_kpg_old_id_whole_entry.sql): an id reaches the entry that has it, and
  // every entry whose `replaces` lists it, unless that entry's own pack still holds an entry of the kind with the id
  // (tested pack by pack, never over every pack alongside; two claimants are both reached). `replaces` is read from the
  // whole entry (its hidden part too), each old id trimmed, as private.replaces_of (`replacesOf`).
  const reaches = (e: Row, kind: string, ids: string[]) => {
    if (ids.length === 0 || ids.includes(String(e.pack_entry_id))) return true;
    const old = replacesOf(tables, e);
    return ids.some((id) => old.includes(id) && !tables.library_entries.some((o) => o.pack_id === e.pack_id && o.kind === kind && o.pack_entry_id === id && o.removed !== true));
  };
  const matched = (match: { kind: string; category: string; ids: string[] }) =>
    tables.library_entries
      .filter((e) => e.kind === match.kind && alongside.has(e.pack_id) && reaches(e, match.kind, match.ids))
      .filter((e) => {
        if (!match.category) return true;
        const whole = { ...((e.data ?? {}) as Row), ...hiddenOf(e) };
        const byOption = (whole.byOption ?? {}) as Record<string, unknown>;
        // Trimmed as the app reads an entry's category (…_fix_1267_patch_trim.sql).
        const isIt = (category: unknown) => typeof category === 'string' && trimBlanks(category) === match.category;
        return isIt(whole.category) || Object.values(byOption).some((o) => isIt((o as Row | null)?.category));
      });
  return {
    itemReadable: (id) => counted.length > 0 && counted.every((campaignId) => hasItem(campaignId, id)),
    hiddenKeys: (match) =>
      matched(match)
        // A block held whole only for its one hidden label counts as that label (G-70), not the whole block.
        .flatMap((e) => {
          const labels = oneHiddenLabels(hiddenOf(e));
          return labels.length > 0 ? [...Object.keys(hiddenOf(e)).filter((k) => k !== 'fields'), ...labels.map((l) => `fields.${l}`)] : Object.keys(hiddenOf(e));
        }),
    namesUnknownTarget: ({ kind, category, ids }) =>
      (counted.length > 0 ? counted : [null]).some((campaignId) => {
        const here = new Set([packId, ...tables.campaign_packs.filter((cp) => cp.campaign_id === campaignId).map((cp) => cp.pack_id)]);
        const has = (id: string) => tables.library_entries.some((e) => e.kind === kind && here.has(e.pack_id) && (e.pack_entry_id === id || replacesOf(tables, e).includes(id)));
        return ids.length > 0 ? ids.some((id) => !has(id)) : !matched({ kind, category, ids }).some((e) => here.has(e.pack_id));
      }),
    // Like private.patch_hides_target_field since …_kpg_review_secret_fixes.sql (review of PR 1062, Important 3; newest in
    // …_kpg_old_id_whole_entry.sql): a patch whose ids reach a secret condition (one whose whole gmOnly list is not
    // empty), by its id or an old id, carries that condition's id, so it is the GM's whatever it changes.
    reachesSecretCondition: (match) =>
      match.kind === 'condition' &&
      match.ids.length > 0 &&
      matched(match).some((e) => {
        const hidden = tables.library_entry_secrets.find((s) => s.id === e.id);
        const gmOnly = hidden ? { ...((e.data ?? {}) as Row), ...((hidden.data ?? {}) as Row) }.gmOnly : undefined;
        return Array.isArray(gmOnly) && gmOnly.length > 0;
      }),
  };
}
