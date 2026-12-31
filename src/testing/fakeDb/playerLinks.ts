// The stand-in's copy of the rule for link marks in what players are sent (#2103; hard rule 5; one file per module,
// arch3-1). A player keeps a mark only when it names an entry the same player reads, by its true name, of a kind a
// player's screen opens (an item, a spell, a rule's reference panel); any other mark is its words. Shared with the real database by
// src/testing/scenarios/linkMarks.scenario.ts, and checked by the function-lineage check:
// mirrors: private.link_targets from 20261226021540_fix_2103_link_marks_for_players.sql
// mirrors: private.links_open_to_players from 20261230000060_mgt3_2143_spell_links.sql
// mirrors: private.player_link_text from 20261226021540_fix_2103_link_marks_for_players.sql
// mirrors: private.player_link_marks from 20261226021540_fix_2103_link_marks_for_players.sql
import { plainLinks } from '../../modules/library/linkMarks.ts';
import { panelOpenToPlayers, playerFacingEntry } from '../../modules/library/packFile.ts';
import { isObject, startsUnidentified, type ItemCopyTables } from './inventory.ts';
import { trimBlanks } from './library.ts';

type Row = Record<string, unknown>;

// The parts of a broken link that hides its id from the last pass below: its start, a pack's name (one word), the links
// that stay between the start and the id, and the id. Each form needs a bar straight after the id.
const START = String.raw`^([\s\S]*)\[\[[A-Za-z]+:(?:\s|\](?!\]))*`;
const PACK = String.raw`(?:[^\][|:\s\u0001-\u0007]*\s*:(?:\s|\](?!\]))*)`;
const SETS = String.raw`((?:(?:\u0001[^\u0002]*\u0002|\u0006[0-9]+\u0007)\s*)+)`;
const ID = String.raw`[^\][|:\s\u0001-\u0007]+`;
const HIDING: [RegExp, string][] = [
  [new RegExp(START + PACK + '?' + SETS + PACK + '?' + ID + String.raw`(?=\|)`), '$1$2'],
  [new RegExp(START + PACK + String.raw`?(?:[^\][|:\s\u0001-\u0007]*\s*:\s*\](?!\]))(?:\s|\](?!\]))*` + ID + String.raw`(?=\|)`), '$1'],
];

/** Like private.plain_link_text: the app's plainLinks, then anything still starting
 *  a mark is dropped with its target and the word after it, the last start first, until none is left. Two broken forms
 *  with a bar go first, so their id goes too; in other broken forms the id may stay (the words stay). */
// mirrors: private.plain_link_text from 20270102001300_text_2505_broken_link_cut_whole.sql
export function plainText(value: string): string {
  let done = plainLinks(value);
  for (let turns = 1; /\[\[[A-Za-z]+:/.test(done); turns += 1) {
    if (turns > 200) return done.replace(/\[\[[A-Za-z]+:[\s\S]*$/, '');
    const hidden = HIDING.find(([form]) => form.test(done));
    // eslint-disable-next-line no-control-regex
    done = hidden ? done.replace(...hidden) : done.replace(/^([\s\S]*)\[\[[A-Za-z]+:(?:\s|\](?!\]))*(?:[^\][|\n\u0001\u0002\u0006\u0007]*\||[^\][|:\s\u0001\u0002\u0006\u0007]*\s*:)?\s*[^\]\s\u0001\u0002\u0006\u0007]*(?:\]\])?/, '$1');
  }
  return done;
}

/**
 * private.link_targets: what the marks in a text name, each once, as `kind:id`, the id's blanks trimmed. A mark that names
 * a pack too is not listed (no player keeps one). An id ends at a bracket or a quote.
 */
export const linkTargets = (text: string): string[] => [...new Set([...text.matchAll(/\[\[([A-Za-z]+):([^\][|":]+)(?=[\]|])/g)].map((m) => `${m[1]!}:${m[2]!.trim()}`))];

/** Whether a value holds a mark, as the database looks: `[[kind:` in its text as JSON (a list in a list is `[[` too). */
export const holdsMark = (value: unknown): boolean => /\[\[[A-Za-z]+:/.test(JSON.stringify(value) ?? '');

/** The reference panels of these packs: each one's id, and whether the players are sent it. */
function panelsOf(tables: ItemCopyTables, packs: readonly unknown[]): { id: string; sent: boolean }[] {
  return tables.library_entries
    .filter((e) => packs.includes(e.pack_id))
    .flatMap((e) => {
      if (e.kind === 'gmReferencePanel') return [{ id: String(e.pack_entry_id), sent: panelOpenToPlayers(e.data) }];
      if (e.kind !== 'rulesSet') return [];
      // The hidden part holds the whole list when one panel is closed, or the rules set's own list hides them all.
      const data = (e.data ?? {}) as Row;
      const hidden = tables.library_entry_secrets.find((s) => s.id === e.id)?.data as Row | undefined;
      const list = hidden?.gmReference ?? data.gmReference;
      return (Array.isArray(list) ? list : []).filter(isObject).map((panel) => ({ id: trimBlanks(String(panel.id ?? '')), sent: panelOpenToPlayers(panel) && 'gmReference' in data }));
    });
}

/**
 * private.links_open_to_players: which targets a player of the campaign may open. An item: one the players read
 * (`itemOpen`), held by a pack in use, and in none of them one that starts unidentified. A spell: one a pack in use
 * holds, each of that id the players'. A rule: a reference panel, each of that id sent to the players.
 */
export function linksOpenToPlayers(tables: ItemCopyTables, campaign: unknown, targets: readonly string[], itemOpen: (id: string) => boolean, unidentified: ReadonlySet<string>): string[] {
  const packs = tables.campaign_packs.filter((cp) => cp.campaign_id === campaign).map((cp) => cp.pack_id);
  const panels = targets.some((target) => target.startsWith('rule:')) ? panelsOf(tables, packs) : [];
  return targets.filter((target) => {
    const at = target.indexOf(':');
    const kind = target.slice(0, at);
    const id = target.slice(at + 1);
    if (kind === 'rule') {
      const named = panels.filter((p) => p.id === id);
      return named.length > 0 && named.every((p) => p.sent);
    }
    if (kind !== 'item' && kind !== 'spell') return false;
    const entries = tables.library_entries.filter((e) => e.kind === kind && e.pack_entry_id === id && packs.includes(e.pack_id));
    if (entries.length === 0) return false;
    if (kind === 'spell') return entries.every((e) => playerFacingEntry('spell', e.data));
    const whole = (e: Row): Row => ({ ...(e.data as Row | undefined), ...(tables.library_entry_secrets.find((s) => s.id === e.id)?.data as Row | undefined) });
    return itemOpen(id) && !entries.some((e) => startsUnidentified(whole(e), unidentified));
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

/** One of the letters' own marks (#2365), whole: b, i and u, each once, in that order, round words with no bracket, bar or other mark. */
const KEPT_MARK = /^\[\[mark:(b?i?u?)\|([^\][|]+)\]\]$/;

/** private.marked_text: a text as a player reads it, its bold, italic and underline marks kept and each link its label (#2367). */
// mirrors: private.marked_text from 20270102000320_text_2367_marks_for_players.sql
export function markedText(text: string): string {
  if (!text.includes('[[mark:')) return playerLinkText(text, []);
  // eslint-disable-next-line no-control-regex
  let done = text.replace(/[\u0003-\u0005]/g, '');
  // The innermost first; a kept mark is set aside while the rest is read.
  for (let piece = innermost(done); piece !== undefined; piece = innermost(done)) {
    // Of a mark in a mark the outer's look stays; a mark in a link is the link's words.
    // eslint-disable-next-line no-control-regex
    const plain = piece.replace(/\u0003[biu]*\u0005|[\u0003-\u0005]/g, '');
    const [, letters, words] = KEPT_MARK.exec(plain) ?? [];
    let said = playerLinkText(plain, []);
    if (letters && words?.trim()) said = `\u0003${letters}\u0005${words}\u0004`;
    else if (piece.startsWith('[[mark:')) said = /^[^|]*\|([\s\S]*)\]\]$/.exec(plain)?.[1] ?? '';
    done = done.replaceAll(piece, () => said);
  }
  done = done.replace(/\[\[mark:[A-Za-z]*\|/g, '');
  while (/\[\[[A-Za-z]+:/.test(done)) done = playerLinkText(done, []);
  // eslint-disable-next-line no-control-regex
  return done.replace(/\u0003(b?i?u?)\u0005([^\u0003-\u0005]*)\u0004/g, '[[mark:$1|$2]]').replace(/[\u0003-\u0005]/g, '');
}
const innermost = (text: string): string | undefined => /\[\[[A-Za-z]+:(?:(?!\[\[|\]\])[\s\S])*\]\]/.exec(text)?.[0];

/** What stays plain words in a rule's JSON, whatever a pack wrote: names, titles, headings, leads, ids, a table's column heads. */
const PLAIN_KEYS = ['id', 'name', 'title', 'h', 'heading', 'lead', 'group', 'source', 'columns', 'die', 'tableRef', 'statBlockId'];

/** private.plain_link_marks: a rule's JSON as a player reads it, each text through markedText. */
// mirrors: private.plain_link_marks from 20270102000320_text_2367_marks_for_players.sql
export function markedDeep(value: unknown): unknown {
  if (typeof value === 'string') return markedText(value);
  if (Array.isArray(value)) return value.map(markedDeep);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, PLAIN_KEYS.includes(k) ? playerLinkMarks(v, []) : markedDeep(v)]));
}

/**
 * private.player_marked_text: markedText, but a link whose target is open stays too, also inside a style mark (#2505). A
 * style mark in such a link's label is its words. Each kept link is set aside while markedText reads the rest.
 */
// mirrors: private.player_marked_text from 20270102000580_text_2505_setting_keeps_marks.sql
export function playerMarkedText(text: string, open: readonly string[]): string {
  if (!text.includes('[[mark:')) return playerLinkText(text, open);
  let done = text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0001-\u0007]/g, '')
    .replace(/(\[\[(?!mark:)[A-Za-z]+:)\s+/g, '$1')
    .replace(/(\[\[[A-Za-z]+:[^\][|:\s]*)\s*:\s*/g, '$1:');
  const kept: string[] = [];
  for (const [mark, kind, id, holds = ''] of [...done.matchAll(/\[\[(?!mark:)([A-Za-z]+):([^\][|":]+)(\|(?:\[\[mark:[A-Za-z]*\|[^\][|]*\]\]|[^\]])*)?\]\]/g)]) {
    const label = holds.replace(/\[\[mark:[A-Za-z]*\|([^\][|]*)\]\]/g, '$1');
    // Where a style mark went, not even one `[` may stay: two pieces could meet and make a mark of another entry.
    if (label.includes(label === holds ? '[[' : '[') ||!open.includes(`${kind}:${id!.trim()}`)) continue;
    kept.push(`[[${kind}:${id}${label}]]`);
    done = done.replaceAll(mark, () => `\u0006${kept.length}\u0007`);
  }
  // eslint-disable-next-line no-control-regex
  return markedText(done).replace(/\u0006(\d+)\u0007/g, (_, n: string) => kept[Number(n) - 1]!);
}

/** private.player_marked_data: playerMarkedText through an entry's data; a name, a title, an id and each key as playerLinkMarks gives them. */
// mirrors: private.player_marked_data from 20270102000580_text_2505_setting_keeps_marks.sql
export function playerMarkedData(value: unknown, open: readonly string[]): unknown {
  if (!holdsMark(value)) return value;
  if (typeof value === 'string') return playerMarkedText(value, open);
  if (Array.isArray(value)) return value.map((v) => playerMarkedData(v, open));
  return Object.fromEntries(Object.entries(value as Row).map(([k, v]) => [playerLinkText(k, open), PLAIN_KEYS.includes(k) ? playerLinkMarks(v, open) : playerMarkedData(v, open)]));
}

/** private.player_link_marks: playerLinkText through a value, each string and each key. */
export function playerLinkMarks(value: unknown, open: readonly string[]): unknown {
  if (!holdsMark(value)) return value;
  if (typeof value === 'string') return playerLinkText(value, open);
  if (Array.isArray(value)) return value.map((v) => playerLinkMarks(v, open));
  return Object.fromEntries(Object.entries(value as Row).map(([k, v]) => [playerLinkText(k, open), playerLinkMarks(v, open)]));
}
