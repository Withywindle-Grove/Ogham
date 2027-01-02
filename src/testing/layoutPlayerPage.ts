// The new Player tab's world on the layout page and in its tests (#1833; page 99, 99-P1), on the P1-like character's own
// campaign (`?new=player&p1=…`):
//   &away=1     session 12 under way in a dungeon at turn 148 of day 14, the map of the place shared with the group;
//   &away=long  the same, session 999, and the map's title very long;
//   &away=nomap the same as 1, with no map shared;
//   &away=level the same as 1, the place a dungeon level the group walks on: the players' copy of it was sent.
// &points=1|messy (#1844; 99-P28): the class's skills take points, six of them, all spent; messy: long names, nothing on
// most, points left, and scores of 0 and 999.
// &parts=1|messy (#1845): every part of Edit has something in it: the kindred's looks, names and measures, a save, a
// skill and a title typed over the setting's (#1846), a backstory; messy: long words in each, and figures of 0 and 999.
// &switch=… (#1847): the player's other characters, layoutSwitches.ts.
// Beside &notices=…, which starts the same expedition. Every name is invented (hard rule 2).
//   &pinned=1    what stands at the right, pinned (#1837; 99-P4): two skills, an ability, a detail and a section of the
//                rules on characters; and an ability with uses and a section kept for the GM, which never show there;
//   &pinned=long the same, with long names and long words. Best with &p1=skills, which has the skills.
//   &pinned=details a skill, then six details, some long, and a section of the rules. For &p1=details.
//   &pinned=checks four skills, each checked in its own way (#2532). For &p1=skillbook.
//   &load=slots the campaign counts load in slots, with two levels; `bands`, in two bands, worn and stowed; `over`, slots,
//                with more carried than fits.
import type { Pin } from '../modules/characters/playState.ts';
import type { FakeWorld } from './fakeDb.ts';

const PINNED_FLAGS = ['1', 'long', 'checks', 'details'] as const;
export type PinnedFlag = (typeof PINNED_FLAGS)[number];
export const isPinnedFlag = (flag: string | null): flag is PinnedFlag => PINNED_FLAGS.some((f) => f === flag);

export const PAGE_RULE = 'Growing older in the fen';
export const PAGE_LONG_RULE = 'What the marsh asks of those who keep a light burning through the long winter';
export const PAGE_GM_RULE = 'What the drowned remember';

/** Pins on the character, and three sections of the rules on characters in the campaign's second pack, one the GM's. */
export function addPinned(world: FakeWorld, { actor, flag }: { actor: string; flag: PinnedFlag }): void {
  const pack = 'pack-p1-lantern';
  const panel = (id: string, title: string, more: Record<string, unknown> = {}) =>
    world.tables.library_entries.push({ id: `entry-${pack}-${id}`, pack_id: pack, kind: 'gmReferencePanel', pack_entry_id: id, name: title, data: { id, title, rulesFor: 'character', chapter: 'Growing older', entries: [{ text: 'Each winter counts for two, and the reeds do not forget a promise.', source: 'p. 31' }], ...more } });
  panel('winters', PAGE_RULE);
  panel('long-winter', PAGE_LONG_RULE);
  panel('drowned', PAGE_GM_RULE, { gmOnly: true });
  const rule = (id: string): Pin => ({ kind: 'reference', key: `${pack}:${id}` });
  const pins: Pin[] =
    flag === '1'
      ? [{ kind: 'skill', key: 'climb' }, { kind: 'trait', key: 'Steady flame' }, { kind: 'skill', key: 'hark' }, { kind: 'trait', key: 'Oath of light' }, rule('drowned'), { kind: 'detail', key: 'languages' }, rule('winters')]
      : flag === 'checks'
        ? ['hark', 'climb', 'sound', 'forage'].map((key) => ({ kind: 'skill', key }))
        : flag === 'details'
          ? [{ kind: 'skill', key: 'climb' }, ...['race', 'class', 'background', 'languages', 'motto', 'backstory'].map((key): Pin => ({ kind: 'detail', key })), rule('winters')]
          : [{ kind: 'skill', key: 'eel-runs' }, { kind: 'skill', key: 'fen-way' }, { kind: 'detail', key: 'backstory' }, rule('long-winter'), { kind: 'detail', key: 'motto' }];
  world.tables.character_play.find((p) => p.actor_id === actor)!.pins = pins;
  if (flag === 'long') Object.assign(world.tables.actors.find((a) => a.id === actor)!, { backstory: 'Brannoch kept the Seven Drowned Cairns beacon for nine winters, until the winter the oil boats did not come up the channel. He has not said what he found at the last cairn.' });
}

const LOAD_FLAGS = ['slots', 'bands', 'over'] as const;
export type LoadFlag = (typeof LOAD_FLAGS)[number];
export const isLoadFlag = (flag: string | null): flag is LoadFlag => LOAD_FLAGS.some((f) => f === flag);

/** The campaign's load in slots, by the Fen sample's own rules, with this flag's levels. */
export function addSlotLoad(world: FakeWorld, { campaign, flag }: { campaign: string; flag: LoadFlag }): void {
  for (const line of world.tables.inventory_lines.filter((l) => l.campaign_id === campaign)) line.slots = line.category === 'armour' ? 2 : 1;
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'slot' } } });
  const rules = world.tables.library_entries.find((e) => e.pack_id === 'pack-p1-fen' && e.pack_entry_id === 'fen-rules')!.data as { encumbrance: Record<string, unknown> };
  const band = (maxSlots: number, speed: string) => ({ maxSlots, speed });
  const slot =
    flag === 'bands'
      ? { bands: { equipped: [band(3, '120 paces'), band(9, '60 paces')], stowed: [band(10, '120 paces'), band(16, '60 paces')] }, combine: 'slowest' }
      : flag === 'over'
        ? { baseSlots: 2, tiers: [{ label: 'Nimble', maxSlots: 1, movement: '120 paces' }, { label: 'Burdened', maxSlots: 2, movement: '60 paces' }], overMax: 'Rooted to the spot' }
        : { baseSlots: 16, tiers: [{ label: 'Nimble', maxSlots: 8, movement: '120 paces' }, { label: 'Burdened', maxSlots: 16, movement: '60 paces' }], overMax: "Can't move" };
  rules.encumbrance = { ...rules.encumbrance, slot };
}

const AWAY_FLAGS = ['1', 'long', 'nomap', 'level'] as const;
export type AwayFlag = (typeof AWAY_FLAGS)[number];
export const isAwayFlag = (flag: string | null): flag is AwayFlag => AWAY_FLAGS.some((f) => f === flag);

const DAY = 24 * 60 * 60;
const TURN = 10 * 60;
export const PAGE_MAP_TITLE = 'The Drowned Belfry';

export async function addAway(world: FakeWorld, { gm, campaign, flag }: { gm: string; campaign: string; flag: AwayFlag }): Promise<void> {
  const [{ runCommand }, { createAppRegistry }, { addPiece, loadGroupPlaces, setPlace, showPiece }] = await Promise.all([
    import('../core/commands.ts'),
    import('../app/commandRegistry.ts'),
    import('../modules/expedition/placePlay.ts'),
  ]);
  const registry = createAppRegistry();
  const asGm = { id: gm, roles: { [campaign]: 'gm' as const } };
  world.signInAs(gm);
  const underWay = () => world.tables.expeditions.find((e) => e.campaign_id === campaign && !e.ended_at);
  if (!underWay()) await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  const expedition = underWay()!;
  const placeNow = async () => (await loadGroupPlaces(world.db, campaign, String(expedition.id)))?.get(1) ?? null;
  if (!(await placeNow())?.place) {
    await runCommand(registry, world.db, asGm, setPlace, { campaignId: campaign, group: 1, name: PAGE_MAP_TITLE, placeId: null, packEntry: null });
    await runCommand(registry, world.db, asGm, addPiece, { campaignId: campaign, placeId: (await placeNow())!.place!.id, kind: 'description', text: 'Bell ropes hang in green water.' });
    const row = (await placeNow())!;
    await runCommand(registry, world.db, asGm, showPiece, { campaignId: campaign, row, piece: row.pieces[0]! });
  }
  // Day 14, a little after noon; the expedition 148 turns old.
  const now = 13 * DAY + 13 * 60 * 60;
  const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
  const later = now - Number(clock.seconds ?? 0);
  clock.seconds = now;
  // What was lit or began before keeps the time it had left.
  for (const light of world.tables.character_lights) if (light.campaign_id === campaign && typeof light.lit_at === 'number') light.lit_at += later;
  for (const status of world.tables.character_statuses) if (status.campaign_id === campaign) for (const key of ['started_at', 'ends_at']) if (typeof status[key] === 'number') status[key] = Number(status[key]) + later;
  expedition.started_at = now - 147 * TURN;
  world.tables.sessions.push({ id: 'session-page', campaign_id: campaign, number: flag === 'long' ? 999 : 12, started_at: '2026-12-22T19:00:00Z', ended_at: null, started_by: gm, ended_by: null, undone: false, version: 1 });
  if (flag === 'nomap') return;
  const title = flag === 'long' ? 'The Drowned Belfry and the seven flooded crypts under the Saltwick breakwater' : PAGE_MAP_TITLE;
  world.tables.assets.push({ id: 'asset-page-map', campaign_id: campaign, kind: 'map', name: title, visibility: flag === 'level' ? 'gm' : 'all' });
  await world.db.storage.from('campaign-files').upload(`${campaign}/asset-page-map`, new Blob(['a map'], { type: 'image/png' }));
  const at = (await placeNow())!.place!.id;
  world.tables.places.find((p) => p.id === at)!.map_asset_id = 'asset-page-map';
  if (flag !== 'level') return;
  // The level's grid, one step of the group on it, and the copy the GM's device sends the players.
  const { sendLevelView, setLevelView } = await import('../modules/expedition/dungeonMaps.ts');
  const gridId = 'grid-page';
  world.tables.level_grids.push({ id: gridId, campaign_id: campaign, place_id: at, asset_id: 'asset-page-map', width: 10, height: 6, feet: 5, pixels: 100, walls: [], doors: [], view_asset_id: null, replaced: false, undone: false, version: 1, created_at: '2026-12-22T19:01:00.000Z' });
  world.tables.grid_moves.push({ id: 'move-page', campaign_id: campaign, group_number: 1, grid_id: gridId, kind: 'step', path: [[3, 2], [4, 2]], at_col: 4, at_row: 2, feet: 10, clock_seconds: now, explored: [[2, 2], [3, 2], [4, 2]], undone: false, version: 1, created_at: '2026-12-22T19:02:00.000Z' });
  const sent = await runCommand(registry, world.db, asGm, sendLevelView, { campaignId: campaign, gridId, viewAssetId: null, asOf: 0, name: title, image: new Blob(['a copy'], { type: 'image/png' }) });
  if (!sent.ok) throw new Error(sent.message);
  const set = await runCommand(registry, world.db, asGm, setLevelView, { campaignId: campaign, gridId, group: 1, assetId: sent.value, asOf: 0 });
  if (!set.ok) throw new Error(set.message);
}

const POINT_SKILLS = { HK: 'Hark', MU: 'Move unheard', CM: 'Climb a mast', FH: 'Force a hatch', RW: 'Read the water', SM: 'Swim in mail' };
const LONG_SKILLS = { ...POINT_SKILLS, MU: 'Moving unheard through the flooded crypts under the breakwater', RW: 'Watercraftmanshipreading' };

/** What Edit's parts hold, for the P1-like character as one of the invented pack's stone kin (#1845). */
export function addParts(world: FakeWorld, { character, fenPack, flag }: { character: string; fenPack: Record<string, Record<string, unknown>[]>; flag: '1' | 'messy' }): void {
  const messy = flag === 'messy';
  for (const data of fenPack.tables ?? []) world.tables.library_entries.push({ id: `entry-pack-p1-fen-table-${String(data.id)}`, pack_id: 'pack-p1-fen', kind: 'table', pack_entry_id: String(data.id), name: String(data.name), data });
  const actor = world.tables.actors.find((a) => a.id === character)!;
  const looks = messy
    ? 'Webbed fingers, a lantern-burn from wrist to elbow, and the unwinkingheronslateeyesofthedrownedcairns of a grandmother nobody names'
    : 'Webbed fingers';
  Object.assign(actor, {
    race_ref: 'stone-kin',
    edited_fields: [...((actor.edited_fields as string[] | undefined) ?? []), 'saveMire', 'hark', 'title', ...(messy ? ['attack'] : [])],
    ...(messy ? { hp_current: 0, hp_max: 999 } : {}),
    backstory: messy ? 'Kept the beacon for nine winters, until the oil boats did not come up the channel. '.repeat(12) : 'Kept the beacon for nine winters, until the oil boats did not come.',
    fields: {
      ...(actor.fields as Record<string, unknown>),
      saveMire: messy ? 999 : 9,
      hark: messy ? 0 : 4,
      title: messy ? 'Keeper of the Seven Drowned Cairns and Lampwrightofthelongsaltwickbreakwater' : 'Beacon Keeper',
      ...(messy ? { attack: 0, languages: 'Reedish, Common, the counting-tongue of the eel markets, Heronspeech and a little Old Drowned' } : {}),
      _details: { tables: { 'stone-kin-looks': looks }, age: messy ? '999' : '110', height: '52', averaged: ['height'], growth: ['Lichen along the knuckles'] },
    },
  });
}

/** Points for the P1-like character's class, at level 3 (invented): 6 in all, base 1-in-6, best 5-in-6. */
export function addPoints(world: FakeWorld, { character, flag }: { character: string; flag: '1' | 'messy' }): void {
  const messy = flag === 'messy';
  const klass = world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-fen-class-lantern-warden')!;
  klass.data = { ...(klass.data as Record<string, unknown>), skills: { names: messy ? LONG_SKILLS : POINT_SKILLS, die: 'd6', points: { atStart: 4, perLevel: 1, base: 1, best: 5, name: 'Expertise' } } };
  const actor = world.tables.actors.find((a) => a.id === character)!;
  actor.expertise = messy ? { MU: 4 } : { HK: 1, MU: 1, CM: 3, RW: 1 };
  if (messy) actor.fields = { ...(actor.fields as Record<string, unknown>), MUS: 0, NIM: 999 };
}
