// The stand-in's copy of the rule for link marks in what players are sent (#2103; hard rule 5; one file per module,
// arch3-1). A player keeps a mark only when it names an entry the same player reads, by its true name, of a kind a
// player's screen opens (an item today); any other mark is its words. Shared with the real database by
// src/testing/scenarios/linkMarks.scenario.ts, and checked by the function-lineage check:
// mirrors: private.link_targets from 20261226021540_fix_2103_link_marks_for_players.sql
// mirrors: private.links_open_to_players from 20261226021540_fix_2103_link_marks_for_players.sql
// mirrors: private.player_link_text from 20261226021540_fix_2103_link_marks_for_players.sql
// mirrors: private.player_link_marks from 20261226021540_fix_2103_link_marks_for_players.sql
import { plainLinks } from '../../modules/library/linkMarks.ts';
import { startsUnidentified, type ItemCopyTables } from './inventory.ts';

type Row = Record<string, unknown>;

/** Like private.plain_link_text (…_players_never_get_link_ids.sql): the app's plainLinks, then anything still starting
 *  a mark is dropped up to its `]]` or the next space, so no id is left. */
// mirrors: private.plain_link_text from 20261113200000_players_never_get_link_ids.sql
export const plainText = (value: string): string => plainLinks(value).replace(/\[\[[A-Za-z]+:[^\]\s]*(\]\])?/g, '');

/**
 * private.link_targets: what the marks in a text name, each once, as `kind:id`, the id's blanks trimmed. A mark that names
 * a pack too is not listed (no player keeps one). An id ends at a bracket or a quote.
 */
export const linkTargets = (text: string): string[] => [...new Set([...text.matchAll(/\[\[([A-Za-z]+):([^\][|":]+)(?=[\]|])/g)].map((m) => `${m[1]!}:${m[2]!.trim()}`))];

/** Whether a value holds a mark, as the database looks: `[[kind:` in its text as JSON (a list in a list is `[[` too). */
export const holdsMark = (value: unknown): boolean => /\[\[[A-Za-z]+:/.test(JSON.stringify(value) ?? '');

/**
 * private.links_open_to_players: which targets a player of the campaign may open. An item only: one the players read
 * (`itemOpen`), held by a pack in use, and in none of them one that starts unidentified.
 */
export function linksOpenToPlayers(tables: ItemCopyTables, campaign: unknown, targets: readonly string[], itemOpen: (id: string) => boolean, unidentified: ReadonlySet<string>): string[] {
  const packs = tables.campaign_packs.filter((cp) => cp.campaign_id === campaign).map((cp) => cp.pack_id);
  return targets.filter((target) => {
    if (!target.startsWith('item:')) return false;
    const id = target.slice('item:'.length);
    const entries = tables.library_entries.filter((e) => e.kind === 'item' && e.pack_entry_id === id && packs.includes(e.pack_id));
    const whole = (e: Row): Row => ({ ...(e.data as Row | undefined), ...(tables.library_entry_secrets.find((s) => s.id === e.id)?.data as Row | undefined) });
    return entries.length > 0 && itemOpen(id) && !entries.some((e) => startsUnidentified(whole(e), unidentified));
  });
}

/** private.player_link_text: a text as a player reads it. A mark with another mark in its label never stays. */
export function playerLinkText(text: string, open: readonly string[]): string {
  if (!text.includes('[[')) return text;
  // The blanks beside a mark's colons go first: plainText cuts a mark nobody closed at its next blank.
  let done = text
    .replaceAll('\u0001', '')
    .replaceAll('\u0002', '')
    .replace(/(\[\[[A-Za-z]+:)\s+/g, '$1')
    .replace(/(\[\[[A-Za-z]+:[^\][|:\s]*)\s*:\s*/g, '$1:');
  // Like the database's replace(): every copy of a kept mark is set aside, one inside another mark's label too.
  for (const [mark, kind, id, label] of [...done.matchAll(/\[\[([A-Za-z]+):([^\][|":]+)(\|[^\]]*)?\]\]/g)]) {
    if (!label?.includes('[[') && open.includes(`${kind}:${id!.trim()}`)) done = done.replaceAll(mark, () => `\u0001${mark.slice(2, -2)}\u0002`);
  }
  return plainText(done).replaceAll('\u0001', '[[').replaceAll('\u0002', ']]');
}

/** private.player_link_marks: the same through a value, each string and each key. */
export function playerLinkMarks(value: unknown, open: readonly string[]): unknown {
  if (!holdsMark(value)) return value;
  if (typeof value === 'string') return playerLinkText(value, open);
  if (Array.isArray(value)) return value.map((v) => playerLinkMarks(v, open));
  return Object.fromEntries(Object.entries(value as Row).map(([k, v]) => [playerLinkText(k, open), playerLinkMarks(v, open)]));
}
