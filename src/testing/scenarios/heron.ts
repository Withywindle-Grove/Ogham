// The world of the place reads' scenarios (#1924; placeReads.scenario.ts, placeReadsGroups.scenario.ts): a fen with a
// shrine in it, imported by the GM through the app; the moves of a group; and every read of a place at once. Every name is
// invented.
import { hideBookRow, showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { chooseGroup, joinUp } from '../../modules/expedition/groupPlay.ts';
import { setKnowledgeShare } from '../../modules/expedition/placeKnowledge.ts';
import { loadGroupPlaces, setPlace, showPiece } from '../../modules/expedition/placePlay.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import type { CampaignHandle, CharacterHandle, PlaceHandle, Row } from './sceneBuilder.ts';
import { readText, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226021558_reads_1924_new_eyes.sql';
export const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/reads-1924-new-eyes.test.ts' });

export function heronPack(locations: Row[], more: Row = {}): ReadPack {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'heron-stair', name: 'Heron stair', version: '1.0.0', kind: 'adventure' }, locations, ...more }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

const check = (extra: Row = {}): Row => ({ replacesScheduled: true, chance: { die: 'd6', on: [1] }, ...extra });
const said = (id: string, name: string, extra: Row = {}): Row => ({ id, name, text: `${name}, told whole.`, ...extra });
export const row = (id: string, p: string): Row => ({ id, p });

/** A fen with a shrine in it; the hut stands alone, with nothing in it to hide. */
export const heron = (): Row[] => [
  { id: 'fen', name: 'The Grey Fen', type: 'region', rules: [said('fen-walkers', 'Fen walkers', { encounter: true }), said('fen-fog', 'Fen fog')] },
  { id: 'shrine', name: 'The Drowned Shrine', type: 'area', parentId: 'fen', playerView: { name: 'A sunken roof' }, gm: { sections: [{ heading: 'The old bell', text: 'It rang for the drowned.' }] }, rules: [said('shrine-hush', 'Shrine hush'), said('shrine-count', 'Shrine count', { gmOnly: true })] },
  {
    id: 'gate',
    name: 'The Reed Gate',
    type: 'location',
    key: '1',
    parentId: 'shrine',
    encounterCheck: check(),
    gm: { text: { blocks: [row('posts', 'Two posts lean together.'), row('knife', 'A knife is stuck in the mud.')] }, sections: [{ heading: 'The gate keeper', text: 'Nobody has kept it for years.' }] },
    rules: [said('gate-knocks', 'Gate knocks', { encounter: true }), said('gate-mud', 'Gate mud'), said('gate-toll', 'Gate toll')],
  },
  { id: 'cellar', name: 'The Bell Cellar', type: 'location', key: '2', parentId: 'shrine', playerActions: [{ id: 'peal', name: 'Peal it', text: 'One pull on the rope.' }], gm: { text: { blocks: [row('bell', 'A cracked bell hangs low.')] } } },
  { id: 'crypt', name: 'The Salt Crypt', type: 'location', key: '3', parentId: 'shrine', gm: { text: { blocks: [row('salt', 'Salt crusts every lid.')] } } },
  { id: 'hut', name: 'The Eel Hut', type: 'location', key: '4', gm: { text: { blocks: [row('nets', 'Nets dry on a line.')] } } },
];

export interface Heron {
  campaign: CampaignHandle;
  packId: string;
  wren: CharacterHandle;
  ash: CharacterHandle;
  place(entryId: string, values?: { name?: string; pack_entry_id?: string; pack_parent_id?: string; players_name?: string; pack_key?: string; map_asset_id?: string; safety?: string; settlement?: Row; town?: Row; common_shut?: boolean }): Promise<PlaceHandle>;
}

/** A campaign with the pack (`more`: its other parts, such as routes), Wren (Player A's) and Ash (Player B's), both in the party. */
export async function atTheHeron(ctx: ScenarioContext, locations: Row[] = heron(), more: Row = {}): Promise<Heron> {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const packId = await ctx.as('gm', importPack, { pack: heronPack(locations, more) });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const place = (entryId: string, values = {}) => {
    const entry = locations.find((l) => l.id === entryId)!;
    return ctx.build.place(campaign, { name: String(entry.name), pack_id: packId, pack_entry_id: entryId, ...(entry.parentId ? { pack_parent_id: String(entry.parentId) } : {}), ...(entry.key ? { pack_key: String(entry.key) } : {}), ...values });
  };
  return { campaign, packId, wren, ash, place };
}
/** The gate with its map, shared with everyone. */
export const mappedGate = async (ctx: ScenarioContext, h: Heron) => h.place('gate', { map_asset_id: (await ctx.build.file(h.campaign, { visibility: 'all', kind: 'map', name: 'The gate, drawn' })).id });

/** A group comes to a place, each arrival a second after the one before: the reads take the newest. */
let arrivals = 0;
export const arrive = (ctx: ScenarioContext, place: PlaceHandle, values: { group_number?: number } = {}) => ctx.build.visit(place, { created_at: new Date(Date.UTC(2026, 10, 1) + ++arrivals * 1000).toISOString(), ...values });
/** The GM moves a group on, dated now by the database, as in play. */
export const moveOn = (ctx: ScenarioContext, h: Heron, place: PlaceHandle, group: number) => ctx.as('gm', setPlace, { campaignId: h.campaign.id, group, name: '', placeId: place.id });
/** A character sets off alone, by their player: Ash, or Wren. The number of their group. */
export const apart = (ctx: ScenarioContext, h: Heron, who: 'ash' | 'wren' = 'ash') => ctx.as(who === 'ash' ? 'playerB' : 'playerA', chooseGroup, { character: { id: h[who].id, campaignId: h[who].campaignId, ownerUserId: h[who].ownerId }, group: null });
/** One group joins another, by the GM. */
export const join = (ctx: ScenarioContext, h: Heron, from: number, into: number) => ctx.as('gm', joinUp, { campaignId: h.campaign.id, together: true, from, into });

const rowOf = (h: Heron, place: PlaceHandle, rowId: string, group = 1) => ({ campaignId: h.campaign.id, placeId: place.id, group, rowId });
export const show = (ctx: ScenarioContext, h: Heron, place: PlaceHandle, rowId: string, group = 1) => ctx.as('gm', showBookRow, rowOf(h, place, rowId, group));
export const hide = (ctx: ScenarioContext, h: Heron, place: PlaceHandle, rowId: string, group = 1) => ctx.as('gm', hideBookRow, rowOf(h, place, rowId, group));
export const share = (ctx: ScenarioContext, h: Heron, entryId: string, on = true, group = 1) => ctx.as('gm', setKnowledgeShare, { campaignId: h.campaign.id, group, packId: h.packId, entryId, sectionAt: 0, share: on });

/** An old piece, shown to the party at the place where they are. */
export async function showPieceThere(ctx: ScenarioContext, h: Heron, pieceId: string): Promise<void> {
  const row = await ctx.read('gm', async (db) => {
    const { data } = await db.from('expeditions').select('id').eq('campaign_id', h.campaign.id).is('ended_at', null).maybeSingle();
    return (await loadGroupPlaces(db, h.campaign.id, String(data!.id)))!.get(1)!;
  });
  await ctx.as('gm', showPiece, { campaignId: h.campaign.id, row, piece: { id: pieceId } });
}

export const READS = ['place_card_for_players', 'knowledge_for_players', 'place_rules_for_players', 'visited_place_names', 'scene_place_rows', 'encounter_check_for_players', 'map_for_players'] as const;
export type Reads = Record<(typeof READS)[number], Row[]>;

/** Every read of a place as this person gets it, each on its own, and the whole Scene. */
export async function everything(ctx: ScenarioContext, who: Who, h: Heron, asPlayer?: Who): Promise<Reads & { scene: { parts?: Record<string, unknown> }; all: string }> {
  const args = { campaign: h.campaign.id, ...(asPlayer ? { as_player: ctx.who(asPlayer).userId } : {}) };
  return ctx.read(who, async (db) => {
    const reads: Partial<Reads> = {};
    for (const name of READS) reads[name] = ((await db.rpc(name, args)).data ?? []) as Row[];
    const scene = (await db.rpc('scene_for_players', args)).data as { parts?: Record<string, unknown> };
    return { ...(reads as Reads), scene, all: readText([reads, scene]) };
  });
}
export const cardKinds = (reads: Reads) => reads.place_card_for_players.map((r) => [r.kind, r.name]);
export const ruleNames = (reads: Reads) => reads.place_rules_for_players.map((r) => r.name);
export const beenAt = (reads: Reads) => reads.visited_place_names.map((r) => String(r.place_name)).sort();

/** The words of what the GM may share of the shrine and the gate. */
export const KNOWLEDGE = ['old bell', 'rang for', 'gate keeper', 'kept it for years'];
