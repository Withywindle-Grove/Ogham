// What the GM did to a way, after a pack update renamed its route (#1822; hard rule 5). The leak comes first: a way the GM
// hid stays hidden. Then the players' ways on, Hidden here, Move on, the way out and the big map must all say the same.
// Every name is invented ("The Gull Tower").
import { expect } from 'vitest';
import { loadBigMapLevels } from '../../modules/expedition/bigMap.ts';
import { loadLevelForPlayers, sendLevelView, setLevelView } from '../../modules/expedition/dungeonMaps.ts';
import { revealWay, setDoorState } from '../../modules/expedition/dungeonTurn.ts';
import { loadWayOut } from '../../modules/expedition/dungeonWayOut.ts';
import { loadHiddenHere } from '../../modules/expedition/hiddenHere.ts';
import { loadMoveOn } from '../../modules/expedition/moveOnWays.ts';
import { placeFromPack } from '../../modules/expedition/placeFromPack.ts';
import { moveOn, openWay } from '../../modules/expedition/placeMove.ts';
import { loadGroupPlaces, showPiece } from '../../modules/expedition/placePlay.ts';
import { loadScene } from '../../modules/expedition/play.ts';
import { loadCampaignEntries } from '../../modules/library/campaignPacks.ts';
import { readEntries, rowsOf } from '../../modules/library/entryRead.ts';
import { updatePack } from '../../modules/library/library.ts';
import { entryByRef } from '../../modules/library/stack.ts';
import { loadWaysOn } from '../../modules/library/waysOn.ts';
import { keepMap, PLACES, sendTies, STORE_DOOR, tower, towerPack, walkIn, type Entry, type Tower } from './gullTower.ts';
import type { PlaceHandle } from './sceneBuilder.ts';
import { newestLine, type Scenario, type ScenarioContext } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261224034000_ways_1822_renamed_ways.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

const places = PLACES.map((p) => (p.id === 'gt-hall' || p.id === 'gt-store' ? { ...p, playerView: { text: 'Nets on hooks.' } } : p));
const travel = [{ by: 'walk', name: 'Walk', value: 1, unit: 'turn' }];
/** A hidden way from the hall to the store, behind the store's door on the map. */
const net = (id: string, replaces?: string[]): Entry => ({ id, from: 'gt-hall', to: 'gt-store', type: 'secret', hidden: true, door: { x: 3, y: 0.5 }, travel, ...(replaces ? { replaces } : {}) });
/** A hidden way out of the tower, from the hall. */
const hatch = (id: string, replaces?: string[]): Entry => ({ id, from: 'gt-hall', to: 'gt-moor', type: 'path', hidden: true, travel, ...(replaces ? { replaces } : {}) });

interface Hall extends Tower {
  hall: PlaceHandle;
  gridId: string;
  expeditionId: string;
}

/** The party in the hall, something of it shown to them (without that, players are sent no way on), the map kept. */
async function inTheHall(ctx: ScenarioContext, routes: Entry[]): Promise<Hall> {
  const t = await tower(ctx, routes, { places });
  const campaignId = t.campaign.id;
  const hall = { ...(await placeOf(ctx, t, 'gt-hall')), campaignId, name: 'Gate hall' };
  const gridId = await keepMap(ctx, t, [STORE_DOOR]);
  await ctx.build.visit(hall);
  const [trip] = await ctx.stored('expeditions', { campaign_id: campaignId });
  const expeditionId = String(trip!.id);
  const visit = (await ctx.read('gm', (db) => loadGroupPlaces(db, campaignId, expeditionId)))!.get(1)!;
  await ctx.as('gm', showPiece, { campaignId, row: visit, piece: visit.pieces[0]! });
  return { ...t, hall, gridId, expeditionId };
}

/** The campaign's place of one of the pack's. */
async function placeOf(ctx: ScenarioContext, t: Tower, id: string): Promise<{ id: string }> {
  const entry = entryByRef(await ctx.read('gm', (db) => loadCampaignEntries(db, t.campaign.id, undefined, async () => {})), 'location', id);
  return ctx.as('gm', placeFromPack, { campaignId: t.campaign.id, entry: entry! });
}

let version = 0;
/** The GM's update of the pack: its routes are now these. */
const update = (ctx: ScenarioContext, t: Tower, routes: Entry[]) => ctx.as('gm', updatePack, { packId: t.packId, ownerUserId: ctx.who('gm').userId, pack: towerPack(routes, places, `1.0.${(version += 1)}`) });

const reveal = (ctx: ScenarioContext, t: Tower, route: string, shown: boolean) => ctx.as('gm', revealWay, { campaignId: t.campaign.id, packId: t.packId, route, label: '2. Store', shown });

/** The pack ids of the ways Player A is sent. */
async function sent(ctx: ScenarioContext, t: Tower): Promise<string[]> {
  const ways = await ctx.read('playerA', (db) => loadWaysOn(db, t.campaign.id));
  const routes = await ctx.read('gm', async (db) => rowsOf(await readEntries(db, { packIds: [t.packId], kinds: ['route'] })));
  if (!ways || !routes) throw new Error(`The ways could not be read (${ctx.side})`);
  return ways.map((w) => routes.find((r) => r.id === w.routeId)?.packEntryId ?? 'a way of no route').sort();
}

/** Whether a way behind the store's door is shown, as the players are sent it and as each of the GM's screens says it. */
async function shownBy(ctx: ScenarioContext, t: Hall, route: string) {
  const campaignId = t.campaign.id;
  const gm = await ctx.read('gm', async (db) => ({
    here: await loadHiddenHere(db, campaignId, { id: t.hall.id, packId: t.packId, entryId: 'gt-hall' }),
    move: await loadMoveOn(db, campaignId, t.expeditionId),
    map: await loadBigMapLevels(db, campaignId, { pack: { packId: t.packId, entryId: 'gt-ground' } }),
  }));
  if (!gm.here || !gm.move || !gm.map || gm.map === 'none') throw new Error(`The GM could not read the hall (${ctx.side})`);
  return {
    players: (await sent(ctx, t)).includes(route),
    hiddenHere: gm.here.routes.find((r) => r.routeId === route)?.shown,
    moveOn: gm.move.ways.find((w) => w.route.id === route)?.route.hidden === false,
    bigMap: !gm.map.levels.find((l) => l.entryId === 'gt-ground')!.unfound.has(0),
  };
}
const everywhere = (shown: boolean) => ({ players: shown, hiddenHere: shown, moveOn: shown, bigMap: shown });

/** The players' painted copy of the ground floor, sent as the GM's device sends it; whether Player A is sent it now. */
async function paintedCopy(ctx: ScenarioContext, t: Hall): Promise<() => Promise<boolean>> {
  const on = { campaignId: t.campaign.id, gridId: t.gridId };
  const image = new Blob(['the ground floor, painted with the store’s door in it'], { type: 'image/png' });
  const copy = await ctx.as('gm', sendLevelView, { ...on, viewAssetId: null, name: 'Map', image });
  await ctx.as('gm', setLevelView, { ...on, group: 1, assetId: copy });
  return async () => (await ctx.read('playerA', (db) => loadLevelForPlayers(db, t.gridId)))?.viewAssetId === copy;
}

type Step = { update: Entry[] } | { show: string } | { hide: string };

export const scenarios: Scenario[] = [
  {
    says: 'a way the GM hid, under an old id or under the id now, stays hidden from the players after the pack renames it',
    mirrors: mirrors('public.campaign_ways_on and private.way_shown'),
    async run(ctx) {
      const cases: [string, Step[]][] = [
        ['never shown', [{ update: [net('gt-net', ['gt-old'])] }]],
        ['shown, then hidden, under the old id', [{ show: 'gt-old' }, { hide: 'gt-old' }, { update: [net('gt-net', ['gt-old'])] }]],
        ['shown under the old id, hidden under the id now', [{ show: 'gt-old' }, { update: [net('gt-net', ['gt-old'])] }, { hide: 'gt-net' }]],
        ['shown again and hidden again under the id now', [{ show: 'gt-old' }, { update: [net('gt-net', ['gt-old'])] }, { hide: 'gt-net' }, { show: 'gt-net' }, { hide: 'gt-net' }]],
        ['hidden under the id now, then renamed again', [{ show: 'gt-old' }, { update: [net('gt-mid', ['gt-old'])] }, { hide: 'gt-mid' }, { update: [net('gt-net', ['gt-old', 'gt-mid'])] }]],
      ];
      for (const [what, steps] of cases) {
        const t = await inTheHall(ctx, [net('gt-old')]);
        await play(ctx, t, steps);
        expect(await shownBy(ctx, t, 'gt-net'), `${what} (${ctx.side})`).toEqual(everywhere(false));
      }
    },
  },
  {
    says: 'a way the GM showed stays shown after the pack renames it, to the players and on each of the GM’s screens, and no stored id changes',
    mirrors: mirrors('public.campaign_ways_on and private.way_shown'),
    async run(ctx) {
      const t = await inTheHall(ctx, [net('gt-old'), hatch('gt-old-hatch')]);
      const wayOut = () => ctx.read('gm', (db) => loadWayOut(db, t.campaign.id, t.expeditionId));
      expect(await wayOut(), `the hatch not shown (${ctx.side})`).toEqual({ kind: 'not' });
      await reveal(ctx, t, 'gt-old', true);
      await reveal(ctx, t, 'gt-old-hatch', true);
      const marks = await ctx.stored('way_reveals', { campaign_id: t.campaign.id });
      // The pack keeps the net way's old id for the GM, with a blank around it: both are read all the same.
      await update(ctx, t, [{ ...net('gt-net', [' gt-old ']), gmOnly: ['replaces'] }, hatch('gt-hatch', ['gt-old-hatch'])]);
      expect(await shownBy(ctx, t, 'gt-net'), ctx.side).toEqual(everywhere(true));
      expect(await sent(ctx, t), ctx.side).toEqual(['gt-hatch', 'gt-net']);
      expect(await wayOut(), `the hatch shown (${ctx.side})`).toEqual({ kind: 'at', leadsTo: ['gt-moor'] });
      const byId = (rows: Record<string, unknown>[]) => [...rows].sort((a, b) => String(a.id).localeCompare(String(b.id)));
      expect(byId(await ctx.stored('way_reveals', { campaign_id: t.campaign.id }))).toEqual(byId(marks));
    },
  },
  {
    says: 'an old id counts for a way only when it is that way’s alone and none of its old ids speaks against it, and the newest mark is the last word',
    mirrors: mirrors('private.route_ids_before and private.way_shown'),
    async run(ctx) {
      const cases: [string, Entry[], Step[], boolean][] = [
        ['two routes claim the old id', [net('gt-old')], [{ show: 'gt-old' }, { update: [net('gt-net', ['gt-old']), hatch('gt-hatch', ['gt-old'])] }], false],
        ['a way still in the pack has the old id', [net('gt-old')], [{ show: 'gt-old' }, { update: [net('gt-net', ['gt-old']), hatch('gt-old')] }], false],
        ['two ways joined, one of them never shown', [net('gt-old'), hatch('gt-mid')], [{ show: 'gt-old' }, { update: [net('gt-net', ['gt-old', 'gt-mid'])] }], false],
        ['two ways joined, both shown', [net('gt-old'), hatch('gt-mid')], [{ show: 'gt-old' }, { show: 'gt-mid' }, { update: [net('gt-net', ['gt-old', 'gt-mid'])] }], true],
        [
          'hidden under the first id, then shown under the second',
          [net('gt-old')],
          [{ show: 'gt-old' }, { hide: 'gt-old' }, { update: [net('gt-mid', ['gt-old'])] }, { show: 'gt-mid' }, { update: [net('gt-net', ['gt-old', 'gt-mid'])] }],
          true,
        ],
        ['shown under both, the last word on the second: hide', [net('gt-old'), hatch('gt-mid')], [{ show: 'gt-old' }, { show: 'gt-mid' }, { hide: 'gt-mid' }, { update: [net('gt-net', ['gt-old', 'gt-mid'])] }], false],
        ['hidden under the old id, shown under the id now', [net('gt-old')], [{ show: 'gt-old' }, { hide: 'gt-old' }, { update: [net('gt-net', ['gt-old'])] }, { show: 'gt-net' }], true],
      ];
      for (const [what, routes, steps, shown] of cases) {
        const t = await inTheHall(ctx, routes);
        await play(ctx, t, steps);
        expect(await shownBy(ctx, t, 'gt-net'), `${what} (${ctx.side})`).toEqual(everywhere(shown));
      }
    },
  },
  {
    says: 'the GM hides a renamed way in one tap, its painted copy held back with it, and one Undo shows the way again',
    mirrors: mirrors('public.reveal_way and private.hide_copies_of_renamed_way'),
    async run(ctx) {
      const t = await inTheHall(ctx, [net('gt-old')]);
      const { id } = await reveal(ctx, t, 'gt-old', true);
      await update(ctx, t, [net('gt-net', ['gt-old'])]);
      await sendTies(ctx, t);
      await walkIn(ctx, t, t.gridId);
      const copySent = await paintedCopy(ctx, t);
      expect(await copySent(), `the door is shown (${ctx.side})`).toBe(true);
      await expect(reveal(ctx, t, 'gt-net', true)).rejects.toThrow('That way is shown already.');
      await reveal(ctx, t, 'gt-net', false);
      expect(await shownBy(ctx, t, 'gt-net'), `hidden (${ctx.side})`).toEqual(everywhere(false));
      expect(await copySent(), `the copy is held back (${ctx.side})`).toBe(false);
      await expect(reveal(ctx, t, 'gt-net', false)).rejects.toThrow('That way is hidden already.');
      await ctx.undo('gm', { campaignId: t.campaign.id, eventId: await newestLine(ctx, { campaignId: t.campaign.id, table: 'way_reveals', id }, 'way.reveal') });
      expect(await shownBy(ctx, t, 'gt-net'), `the Undo (${ctx.side})`).toEqual(everywhere(true));
    },
  },
  {
    says: 'the Undo of a way shown before the pack renamed it hides the way, and holds back the painted copy its door is in',
    mirrors: mirrors('private.hide_copies_of_renamed_way'),
    async run(ctx) {
      const t = await inTheHall(ctx, [net('gt-old')]);
      const { id } = await reveal(ctx, t, 'gt-old', true);
      await update(ctx, t, [net('gt-net', ['gt-old'])]);
      await sendTies(ctx, t);
      await walkIn(ctx, t, t.gridId);
      const copySent = await paintedCopy(ctx, t);
      expect(await copySent(), `the door is shown (${ctx.side})`).toBe(true);
      await ctx.undo('gm', { campaignId: t.campaign.id, eventId: await newestLine(ctx, { campaignId: t.campaign.id, table: 'way_reveals', id }, 'way.reveal') });
      expect(await shownBy(ctx, t, 'gt-net'), ctx.side).toEqual(everywhere(false));
      expect(await copySent(), ctx.side).toBe(false);
    },
  },
  {
    says: 'a way the GM opened stays open after the pack renames it, and one joined with a way never opened does not open',
    mirrors: mirrors('private.way_state_kept and public.open_way'),
    async run(ctx) {
      const waits = (id: string, replaces?: string[]): Entry => ({ ...hatch(id, replaces), onlyAfter: { note: 'when three lamps are lit' } });
      const t = await inTheHall(ctx, [waits('gt-old'), waits('gt-other')]);
      const open = (route: string) => ctx.as('gm', openWay, { campaignId: t.campaign.id, packId: t.packId, route, label: 'The moor' });
      const closed = async () => (await ctx.read('gm', (db) => loadMoveOn(db, t.campaign.id, t.expeditionId)))!.ways.filter((w) => w.closed).map((w) => w.route.id);
      await open('gt-old');
      await update(ctx, t, [waits('gt-net', ['gt-old']), waits('gt-other')]);
      expect([await sent(ctx, t), await closed()], `renamed (${ctx.side})`).toEqual([['gt-net'], ['gt-other']]);
      await expect(open('gt-net')).rejects.toThrow('That way is open already.');
      await update(ctx, t, [waits('gt-both', ['gt-old', 'gt-other'])]);
      expect([await sent(ctx, t), await closed()], `joined (${ctx.side})`).toEqual([[], ['gt-both']]);
      await open('gt-both');
      expect(await sent(ctx, t), `opened (${ctx.side})`).toEqual(['gt-both']);
    },
  },
  {
    says: 'a lock the GM let the party through stays open after the pack renames its way, and a second Yes writes nothing more',
    mirrors: mirrors('private.way_state_kept, private.door_now and private.open_locked_way'),
    async run(ctx) {
      const locked = (id: string, replaces?: string[]): Entry => ({ ...net(id, replaces), type: 'door', hidden: false, locked: { keyItemId: 'gt-key' } });
      const t = await inTheHall(ctx, [locked('gt-old')]);
      const campaignId = t.campaign.id;
      const store = await placeOf(ctx, t, 'gt-store');
      const walk = async (placeId: string, opens?: string) =>
        ctx.as('gm', moveOn, {
          campaignId, placeId, turns: 1, seconds: 600, clock: (await ctx.read('gm', (db) => loadScene(db, campaignId)))!.clock!, way: { by: 'walk', name: 'Walk' },
          ...(opens ? { opens: { route: opens, label: 'The store’s door' } } : {}),
        });
      const lockedNow = async () => (await ctx.read('gm', (db) => loadMoveOn(db, campaignId, t.expeditionId)))!.ways.map((w) => [w.route.id, w.locked === true]);
      expect(await lockedNow(), ctx.side).toEqual([['gt-old', true]]);
      await walk(store.id, 'gt-old');
      await update(ctx, t, [locked('gt-net', ['gt-old'])]);
      expect(await lockedNow(), `renamed (${ctx.side})`).toEqual([['gt-net', false]]);
      await walk(t.hall.id, 'gt-net');
      expect(await ctx.stored('way_states', { campaign_id: campaignId }), `one Yes kept (${ctx.side})`).toHaveLength(1);
      // The door itself stands open now: only an open door may be made stuck.
      await ctx.as('gm', setDoorState, { campaignId, packId: t.packId, route: 'gt-net', label: '', seen: 'open', state: 'stuck' });
    },
  },
  {
    says: 'a door keeps the state the GM gave it, and the state under its block, after the pack renames its way',
    mirrors: mirrors('private.door_kept and public.set_door_state'),
    async run(ctx) {
      const door = (id: string, replaces?: string[]): Entry => ({ ...net(id, replaces), type: 'door', hidden: false, locked: { keyItemId: 'gt-key' } });
      const t = await inTheHall(ctx, [door('gt-old'), { ...door('gt-other'), door: undefined }]);
      const set = (route: string, seen: 'locked' | 'broken' | 'blocked', state: 'broken' | 'blocked' | 'open') => ctx.as('gm', setDoorState, { campaignId: t.campaign.id, packId: t.packId, route, label: '', seen, state });
      const locked = async (route: string) => (await ctx.read('gm', (db) => loadMoveOn(db, t.campaign.id, t.expeditionId)))!.ways.find((w) => w.route.id === route)?.locked === true;
      await set('gt-old', 'locked', 'broken');
      await update(ctx, t, [door('gt-net', ['gt-old']), door('gt-other')]);
      expect(await locked('gt-net'), `broken still (${ctx.side})`).toBe(false);
      const { id } = await set('gt-net', 'broken', 'blocked');
      await update(ctx, t, [door('gt-last', ['gt-net']), door('gt-other')]);
      await expect(set('gt-last', 'blocked', 'open'), `what was under the block (${ctx.side})`).rejects.toThrow("That can't be done to this door now.");
      const after = await set('gt-last', 'blocked', 'broken');
      expect(after.id, `a row under the id now (${ctx.side})`).not.toBe(id);
      expect(await locked('gt-last'), ctx.side).toBe(false);
      // Joined with a door that nothing was done to: the door is as the pack has it.
      await update(ctx, t, [door('gt-both', ['gt-last', 'gt-other'])]);
      expect(await locked('gt-both'), `joined (${ctx.side})`).toBe(true);
      await set('gt-both', 'locked', 'open');
    },
  },
];

async function play(ctx: ScenarioContext, t: Hall, steps: readonly Step[]) {
  for (const step of steps) {
    if ('update' in step) await update(ctx, t, step.update);
    else if ('show' in step) await reveal(ctx, t, step.show, true);
    else await reveal(ctx, t, step.hide, false);
  }
}
