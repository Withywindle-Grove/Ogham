// The stand-in's copy of a person or a creature of a pack as players read them (#2058; spb-1, spb-2): the name for
// players, a person's box, a creature's title, a mentor's name, an encounter's other side, the XP of foes and a table's
// title in a check's record (#2155). Held to the database by
// src/testing/scenarios/personNames.scenario.ts, bookRowShows.scenario.ts and checkTitles.scenario.ts. The copies, checked by the function-lineage check:
// mirrors: private.players_alias from 20261226021621_scene_2058_person_box.sql
// mirrors: private.pack_being from 20270102001390_batch3_old_ids_and_camps.sql
// mirrors: private.person_shown_name from 20261226021621_scene_2058_person_box.sql
// mirrors: private.person_for_players from 20261226021621_scene_2058_person_box.sql
// mirrors: private.mentor_players_name from 20261226021621_scene_2058_person_box.sql
// mirrors: private.encounter_players_name from 20261226021640_scene_2164_met_name.sql
// mirrors: private.goes_by from 20261226021640_scene_2164_met_name.sql
// mirrors: private.met_name from 20261226021640_scene_2164_met_name.sql
// mirrors: private.foes_players_names from 20261226021621_scene_2058_person_box.sql
// mirrors: private.check_players_titles from 20261226021637_scene_2155_check_titles.sql
import { oldIdsIn } from './library.ts';

type Row = Record<string, unknown>;

export interface PersonTables {
  library_entries: Row[];
  library_entry_secrets: Row[];
}

const isObject = (value: unknown): value is Row => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const dataOf = (entry: Row | undefined): Row => (isObject(entry?.data) ? entry.data : {});
const secretOf = (tables: PersonTables, entry: Row | undefined): Row => dataOf(tables.library_entry_secrets.find((x) => x.id === entry?.id));
const nameIn = (data: Row): unknown => (isObject(data.playerView) ? data.playerView.name : undefined);

/** Whether the pack keeps the whole person for the GM: any `gmOnly` but a list or `false`. */
const personIsGms = (data: Row): boolean => 'gmOnly' in data && !Array.isArray(data.gmOnly) && data.gmOnly !== false;

/** Words a pack wrote for players in place of the printed ones: null when it wrote none, '' when they can't be used (not words, or over 200 characters). */
export function wordsForPlayers(words: unknown, plain: (words: string) => string): string | null {
  if (words === undefined || words === null || (typeof words === 'string' && !words.trim())) return null;
  const said = typeof words === 'string' ? plain(words).trim() : '';
  // In characters, as Postgres's length(): an emoji is one.
  return [...said].length > 200 ? '' : said;
}

/** private.players_alias, of a person, a stat block or a table: the pack's name for players; null when it wrote none, '' when players can't be given the one it wrote, or it wrote none and keeps the plain name for the GM. */
export function playersAlias(tables: PersonTables, entry: Row | undefined, plain: (words: string) => string): string | null {
  const hidden = nameIn(secretOf(tables, entry));
  const said = wordsForPlayers(hidden ?? nameIn(dataOf(entry)), plain);
  if (said === null) return 'name' in secretOf(tables, entry) ? '' : null;
  return hidden !== undefined ? '' : said;
}

/** A `playerView` that can't be used (#2092): not an object, or holding only the key of the other kind of table (`title` in a text, `name` in a pack). */
export const misshapen = (view: unknown, key: 'title' | 'name'): boolean => view !== undefined && view !== null && (!isObject(view) || (!(key in view) && ('title' in view || 'name' in view)));

type Being = 'npc' | 'statBlock';

/** private.pack_being: the pack's person or stat block with this id, its own, else the one that replaced it. */
function packBeing(tables: PersonTables, pack: unknown, kind: Being, being: unknown): Row | undefined {
  const id = typeof being === 'string' ? being.trim() : '';
  const ofKind = tables.library_entries.filter((e) => e.pack_id === pack && e.kind === kind);
  const claimed = ofKind.filter((e) => oldIdsIn(dataOf(e)).includes(id));
  return !id ? undefined : (ofKind.find((e) => e.pack_entry_id === id) ?? (claimed.length === 1 ? claimed[0] : undefined));
}

/** The persons or stat blocks a campaign's packs (in their order) have for this id: the home pack's, then those with that id, then those that replaced it. */
function beingsInPacks(tables: PersonTables, home: unknown, packs: readonly unknown[], kind: Being, id: string): Row[] {
  const found = [...new Set([home, ...packs])].flatMap((pack) => packBeing(tables, pack, kind, id) ?? []) as Row[];
  const rank = (e: Row) => (e.pack_id === home ? 0 : e.pack_entry_id === id.trim() ? 1 : 2);
  return found.sort((a, b) => rank(a) - rank(b));
}

/** private.person_shown_name: a person's name as players read it; null when players can't be given one. */
function shownName(tables: PersonTables, person: Row, plain: (words: string) => string): string | null {
  if (personIsGms(dataOf(person))) return null;
  const plainName = () => ('name' in secretOf(tables, person) || typeof person.name !== 'string' ? '' : plain(person.name).trim());
  return (playersAlias(tables, person, plain) ?? plainName()) || null;
}

/** private.person_for_players: a person as a shown row holds them, the name and `playerView.description`; null with no name for players. */
export function personForPlayers(tables: PersonTables, pack: unknown, personId: unknown, plain: (words: string) => string): Row | null {
  const person = packBeing(tables, pack, 'npc', personId);
  const name = person ? shownName(tables, person, plain) : null;
  if (!name) return null;
  const { playerView } = dataOf(person);
  const looks = isObject(playerView) && typeof playerView.description === 'string' ? plain(playerView.description).trim() : '';
  return looks ? { title: name, box: [{ p: looks }] } : { h: name };
}

/** private.mentor_players_name: the name a mentor's row holds; null for one players are shown (`shown`) and can't be given a name of. */
export function mentorName(tables: PersonTables, packId: unknown, entryId: unknown, sent: string, shown: boolean, plain: (words: string) => string): string | null {
  const person = packBeing(tables, packId, 'npc', entryId);
  if (!person) return sent;
  if (shownName(tables, person, plain) === null) return shown ? null : sent;
  return playersAlias(tables, person, plain) ?? sent;
}

/** The campaign's packs, in their order. */
export const attachedPacks = (tables: { campaign_packs: Row[] }, campaign: unknown): unknown[] =>
  tables.campaign_packs
    .filter((c) => c.campaign_id === campaign)
    .sort((a, b) => Number(b.priority ?? 0) - Number(a.priority ?? 0) || String(a.pack_id).localeCompare(String(b.pack_id)))
    .map((c) => c.pack_id);

/** A creature's box in private.place_row_words: its title, the name for players where the pack wrote one; null for no title. */
export function creatureTitle(tables: PersonTables, home: unknown, packs: readonly unknown[], title: string, statBlockIds: readonly string[], plain: (words: string) => string): string | null {
  const beings = [...new Set(statBlockIds.map((id) => beingsInPacks(tables, home, packs, 'statBlock', id)[0]))].filter((e) => e !== undefined);
  const aliases = beings.flatMap((e) => playersAlias(tables, e, plain) ?? []);
  return aliases.length === 0 ? title : beings.length === 1 ? aliases[0]! || null : null;
}

/** private.met_name: what players read for this person or creature where the GM's device sent `sent`. */
function metName(tables: PersonTables, being: Row, sent: string, plain: (words: string) => string): string {
  const alias = playersAlias(tables, being, plain);
  if (alias === '' || (being.kind === 'npc' && shownName(tables, being, plain) === null)) return 'The others';
  if (alias !== null) return alias;
  const name = typeof being.name === 'string' ? being.name : '';
  if ('shortName' in secretOf(tables, being) && sent.trim().toLowerCase() !== name.trim().toLowerCase()) return [...plain(name).trim()].slice(0, 200).join('') || 'The others';
  return sent;
}

/** private.encounter_players_name: the other side's name an answer keeps, for a card whose pieces are one person or creature that goes by the name sent, else whoever goes by it, else by the pieces alone. */
export function otherSideForPlayers(tables: PersonTables & { places: Row[]; campaign_packs: Row[] }, card: Row, sent: string, plain: (words: string) => string): string {
  const said = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  const met = new Map(
    list(card.pieces)
      .filter(isObject)
      .map((p): [Being, string] => (said(p.statBlockId) ? ['statBlock', said(p.statBlockId)] : ['npc', said(p.npcId)]))
      .filter(([, id]) => id)
      .map((being) => [being.join(':'), being]),
  );
  const [one] = met.size === 1 ? met.values() : [];
  const home = tables.places.find((p) => p.id === card.place_id)?.pack_id;
  const attached = attachedPacks(tables, card.campaign_id);
  // private.goes_by, of a person or a stat block.
  const goesBy = (e: Row) => !!sent.trim() && (e.kind === 'npc' || e.kind === 'statBlock') && [e.name, dataOf(e).shortName, secretOf(tables, e).name, secretOf(tables, e).shortName].some((name) => said(name).toLowerCase() === sent.trim().toLowerCase());
  const other = (e: Row) => metName(tables, e, sent, plain) !== sent;
  const byId = one ? beingsInPacks(tables, attached.includes(home) ? home : undefined, attached, one[0], one[1].replace(/^[^:]*:/, '')) : [];
  const sentById = byId.filter(goesBy);
  const being: Row | undefined =
    sentById.find(other) ??
    sentById[0] ??
    attached.flatMap((pack) => tables.library_entries.filter((e) => e.pack_id === pack && goesBy(e) && other(e)))[0] ??
    byId.find(other) ??
    byId[0];
  return being ? metName(tables, being, sent, plain) : sent;
}

const inPattern = (words: string) => words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** private.foes_players_names: a line of foes' XP, each creature with a name for players under that one, a printed name the device cut short left out. */
export function foesForPlayers(tables: PersonTables & { campaign_packs: Row[] }, campaign: unknown, what: string, plain: (words: string) => string): string {
  const packs = tables.campaign_packs.filter((c) => c.campaign_id === campaign).map((c) => c.pack_id);
  const foes = tables.library_entries
    .filter((e) => packs.includes(e.pack_id) && e.kind === 'statBlock')
    .flatMap((e) => {
      const alias = playersAlias(tables, e, plain);
      if (alias === null) return [];
      return [e.name, secretOf(tables, e).name].flatMap((name) => (typeof name === 'string' && name.trim() ? [{ printed: name.trim(), alias: alias || 'The others' }] : []));
    })
    .sort((a, b) => [...b.printed].length - [...a.printed].length || a.alias.localeCompare(b.alias));
  let said = what;
  for (const { printed, alias } of foes) {
    said = said.replace(new RegExp(`(^|, )${inPattern(printed)}\\s*(?=$|, | ×|,…$)`, 'g'), (_all, before: string) => before + alias);
    for (let n = printed.length; n > 0; n -= 1) {
      const rest = said.slice(0, -(n + 1));
      if (!said.endsWith(`${printed.slice(0, n)}…`) || (rest && !rest.endsWith(', '))) continue;
      said = `${rest}…`;
      break;
    }
  }
  const letters = [...said];
  return letters.length > 200 ? `${letters.slice(0, 199).join('')}…` : said;
}

/** private.check_players_titles, one part of a check's record: each table's title at its start ("Abbey › Mortal: Pilgrims") as players read it; one that can't be used is left out. */
function titlesForPlayers(tables: PersonTables & { campaign_packs: Row[] }, campaign: unknown, sent: string, whole: boolean, plain: (words: string) => string): string {
  const attached = new Map(tables.campaign_packs.filter((c) => c.campaign_id === campaign).map((c) => [c.pack_id, Number(c.priority ?? 0)]));
  const known = tables.library_entries
    .filter((e) => attached.has(e.pack_id) && e.kind === 'table')
    .flatMap((e) => {
      const title = misshapen(dataOf(e).playerView, 'name') ? '' : playersAlias(tables, e, plain);
      const names = [e.name, secretOf(tables, e).name].flatMap((name) => (typeof name === 'string' ? [name, name.trim(), plain(name).trim()] : []));
      return names.filter(Boolean).map((printed) => ({ printed, title, priority: attached.get(e.pack_id)!, id: String(e.id) }));
    })
    .sort((a, b) => b.printed.length - a.printed.length || Number(a.title === null) - Number(b.title === null) || b.priority - a.priority || a.id.localeCompare(b.id));
  const titles: string[] = [];
  let rest = sent;
  let changed = false;
  for (let mark = ''; mark !== ': '; ) {
    const one = known.find((t) => (whole ? rest === `${t.printed}: ` : rest.startsWith(`${t.printed} › `) || rest.startsWith(`${t.printed}: `)));
    if (!one) break;
    mark = rest.startsWith(`${one.printed}: `) ? ': ' : ' › ';
    if (one.title !== '') titles.push(one.title ?? one.printed);
    changed ||= one.title !== null;
    rest = rest.slice(one.printed.length + mark.length);
  }
  if (!changed) return sent;
  return titles.length > 0 ? `${titles.join(' › ')}: ${rest}` : rest;
}

/** private.check_players_titles, a check's name: its table's title as players read it, "Encounter check" where that can't be used; any other name as sent. */
export function checkNameForPlayers(tables: PersonTables & { campaign_packs: Row[] }, campaign: unknown, sent: string, plain: (words: string) => string): string {
  return titlesForPlayers(tables, campaign, `${sent.trim()}: `, true, plain).replace(/: $/, '') || 'Encounter check';
}

/** private.check_players_titles, a rolled row's words. */
export function rowTextForPlayers(tables: PersonTables & { campaign_packs: Row[] }, campaign: unknown, sent: string | null, plain: (words: string) => string): string | null {
  return sent && ([...titlesForPlayers(tables, campaign, sent, false, plain)].slice(0, 1000).join('') || null);
}
