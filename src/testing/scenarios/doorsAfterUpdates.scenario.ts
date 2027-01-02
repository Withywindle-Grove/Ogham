// A dungeon's doors after a pack update, under a block, and beside a hidden way the map can't place (#1955; SB21; hard
// rule 5). The rest of a door's life is in dungeonDoors.scenario.ts. Every name is invented ("The Gull Tower").
import { expect } from 'vitest';
import { loadDoorShape } from '../../modules/expedition/bigMap.ts';
import type { DoorIs } from '../../modules/expedition/doors.ts';
import { revealWay, setDoorState } from '../../modules/expedition/dungeonTurn.ts';
import { sendDoors } from '../../modules/expedition/levelDoors.ts';
import { updatePack } from '../../modules/library/library.ts';
import { CISTERN_DOOR, CISTERN_WAY, keepMap, level, linesOf, PLACES, readTies, ROAD, sendCopy, sendTies, STORE_DOOR, STORE_WAY, tower, towerPack, walkIn, type Entry } from './gullTower.ts';
import { logRead, type Scenario } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226021627_doors_1955_updates_and_own_states.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

/** Each other manner in which an update makes the cistern's door one players may not know of: the pack's ways (and places)
 *  before, those of a second version sent before the copy is painted, and those of the update. `shown`: the GM showed `gt-a`. */
interface Update {
  name: string;
  before: Entry[];
  between?: Entry[];
  after: Entry[];
  shown?: true;
  places?: [Entry[], Entry[]];
}
const { door: POINT, ...NO_POINT } = CISTERN_WAY;
const A: Entry = { ...CISTERN_WAY, id: 'gt-a' };
const B: Entry = { ...CISTERN_WAY, id: 'gt-b', replaces: ['gt-a'] };
const nookIn = (parentId: string): Entry[] => [...PLACES, { id: 'gt-nook', name: 'Nook', type: 'room', parentId, key: '4' }];
const NOOK_WAY: Entry = { ...CISTERN_WAY, id: 'gt-nook-way', from: 'gt-nook', to: 'gt-moor' };
const UPDATES: Update[] = [
  { name: 'a way shown under its first id is renamed twice, the last names the middle one alone', before: [A], between: [B], after: [{ ...A, id: 'gt-c', replaces: ['gt-b'] }], shown: true },
  { name: 'a way shown under its first id is renamed twice, the last names both', before: [A], between: [B], after: [{ ...A, id: 'gt-c', replaces: ['gt-a', 'gt-b'] }], shown: true },
  { name: 'a way shown under its old id no longer names it', before: [A], between: [B], after: [{ ...A, id: 'gt-b' }], shown: true },
  { name: 'a second way claims the old id a way was shown under', before: [A], between: [B], after: [B, { ...ROAD, id: 'gt-z', replaces: ['gt-a'] }], shown: true },
  { name: 'a second hidden way takes the door of one the GM showed', before: [A], after: [A, { ...A, id: 'gt-crawl' }], shown: true },
  { name: 'a hidden path with no door point becomes a door', before: [{ ...NO_POINT, type: 'path' }], after: [{ ...NO_POINT, type: 'door' }] },
  { name: 'a hidden way of the cellar becomes one of this level', before: [{ ...CISTERN_WAY, from: 'gt-moor', to: 'gt-cellar' }], after: [CISTERN_WAY] },
  { name: 'a room with a hidden way moves to this level', before: [NOOK_WAY], after: [NOOK_WAY], places: [nookIn('gt-cellar'), nookIn('gt-ground')] },
];

export const scenarios: Scenario[] = [
  {
    says: 'a pack update that makes a door one players may not know of, in whatever manner, keeps the door and the old painted copy from them, before the GM’s device is back and after',
    mirrors: mirrors('private.level_unsafe and public.send_door_ties'),
    async run(ctx) {
      expect(POINT).toBeTruthy();
      const [store, cistern] = linesOf([STORE_DOOR, CISTERN_DOOR]);
      for (const { name, before, between, after, shown, places = [PLACES, PLACES] } of UPDATES) {
        const says = `${name} (${ctx.side})`;
        const t = await tower(ctx, [ROAD, STORE_WAY, ...before], { places: places[0] });
        const update = (routes: Entry[], version: string) => ctx.as('gm', updatePack, { packId: t.packId, ownerUserId: ctx.who('gm').userId, pack: towerPack([ROAD, STORE_WAY, ...routes], places[1], version) });
        const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
        await sendTies(ctx, t);
        await walkIn(ctx, t, gridId, { doors: [0, 1], rooms: [] });
        if (shown) await ctx.as('gm', revealWay, { campaignId: t.campaign.id, packId: t.packId, route: 'gt-a', label: '3. Cistern', shown: true });
        if (between) {
          await update(between, '1.1.0');
          await sendTies(ctx, t);
        }
        const copy = await sendCopy(ctx, t.campaign.id, gridId, 'the ground floor, painted with the cistern’s door in it');
        const seen = async () => {
          const read = await level(ctx, gridId);
          return { doors: linesOf(read.looks), copy: read.viewAssetId };
        };
        expect(await seen(), `before: ${says}`).toEqual({ doors: [store, cistern], copy });
        await update(after, '1.2.0');
        expect(await seen(), `updated: ${says}`).toEqual({ doors: [], copy: null });
        await sendTies(ctx, t);
        expect(await seen(), `the doors sent again: ${says}`).toEqual({ doors: [store], copy: null });
      }
    },
  },
  {
    says: 'a pack update that changes no way and no place of the dungeon but in its words leaves the doors and the painted copy with the players',
    mirrors: mirrors('private.pack_shape'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, CISTERN_WAY]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
      await sendTies(ctx, t);
      await walkIn(ctx, t, gridId, { doors: [0], rooms: [] });
      const copy = await sendCopy(ctx, t.campaign.id, gridId, 'the ground floor');
      const seen = async () => {
        const read = await level(ctx, gridId);
        return { doors: linesOf(read.looks), copy: read.viewAssetId };
      };
      const places = PLACES.map((p) => (p.id === 'gt-store' ? { ...p, name: 'Net store', playerView: { text: 'Nets on hooks.' } } : p));
      const pack = towerPack([ROAD, { ...STORE_WAY, notes: 'Creaks.' }, { ...CISTERN_WAY, notes: 'Behind the nets.' }], places, '1.1.0');
      await ctx.as('gm', updatePack, { packId: t.packId, ownerUserId: ctx.who('gm').userId, pack });
      expect(await seen(), `updated (${ctx.side})`).toEqual({ doors: linesOf([STORE_DOOR]), copy });
      await sendTies(ctx, t);
      expect(await seen(), `the doors sent again (${ctx.side})`).toEqual({ doors: linesOf([STORE_DOOR]), copy });
    },
  },
  {
    says: 'doors worked out from the pack of before an update are refused when they arrive after it, and leave what was sent as it was',
    mirrors: mirrors('public.send_door_ties'),
    async run(ctx) {
      const path = { ...NO_POINT, type: 'path' };
      const t = await tower(ctx, [ROAD, STORE_WAY, path]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
      await sendTies(ctx, t);
      await walkIn(ctx, t, gridId, { doors: [0, 1], rooms: [] });
      const [late] = await readTies(ctx, t);
      await ctx.as('gm', updatePack, { packId: t.packId, ownerUserId: ctx.who('gm').userId, pack: towerPack([ROAD, STORE_WAY, { ...path, type: 'door' }], PLACES, '1.1.0') });
      const doors = async () => linesOf((await level(ctx, gridId)).looks);
      await expect(ctx.as('gm', sendDoors, late!), ctx.side).rejects.toThrow('The adventure has changed since. Open the map again.');
      expect(await doors(), `the late ones refused (${ctx.side})`).toEqual([]);
      await sendTies(ctx, t);
      await expect(ctx.as('gm', sendDoors, late!), `later still (${ctx.side})`).rejects.toThrow('The adventure has changed since.');
      expect(await doors(), `those read after the update stand (${ctx.side})`).toEqual(linesOf([STORE_DOOR]));
    },
  },
  {
    says: 'the pack’s shape changes with each part its doors are worked out from, and is read by the GM alone',
    mirrors: mirrors('private.pack_shape and public.door_shape'),
    async run(ctx) {
      const plain = { ...CISTERN_WAY, type: 'door', hidden: false };
      const t = await tower(ctx, [ROAD, plain]);
      const shape = (who: 'gm' | 'playerA' = 'gm') => ctx.read(who, (db) => loadDoorShape(db, t.campaign.id, t.packId));
      const place = (id: string, extra: Partial<Entry>) => PLACES.map((p) => (p.id === id ? { ...p, ...extra } : p));
      const changes: [string, Entry[], Entry[]][] = [
        ['a mark', [ROAD, { ...plain, hidden: true }], PLACES],
        ['a type', [ROAD, { ...plain, type: 'stairs' }], PLACES],
        ['an end', [ROAD, { ...plain, to: 'gt-hall' }], PLACES],
        ['a door point', [ROAD, { ...plain, door: { x: 3, y: 0.5 } }], PLACES],
        ['a field kept for the GM', [ROAD, { ...plain, gmOnly: ['door'] }], PLACES],
        ['an old id of a way', [ROAD, { ...plain, replaces: ['gt-once'] }], PLACES],
        ['a way gone', [ROAD], PLACES],
        ['an old id of a place', [ROAD, plain], place('gt-store', { replaces: ['gt-once'] })],
        ['a place under another', [ROAD, plain], place('gt-store', { parentId: 'gt-cellar' })],
        ['a level that is none', [ROAD, plain], place('gt-cellar', { vtt: undefined })],
      ];
      const seen = [await shape()];
      for (const [i, [name, routes, places]] of changes.entries()) {
        await ctx.as('gm', updatePack, { packId: t.packId, ownerUserId: ctx.who('gm').userId, pack: towerPack(routes, places, `1.${i + 1}.0`) });
        const now = await shape();
        expect(now, `${name} (${ctx.side})`).toBeTruthy();
        expect(seen, `${name} (${ctx.side})`).not.toContain(now);
        seen.push(now);
      }
      expect(await shape('playerA'), ctx.side).toBeNull();
    },
  },
  {
    says: 'a painted copy with a plain door in it is held back once a pack update makes the door’s way secret, and a copy made since is not',
    mirrors: mirrors('public.send_door_ties'),
    async run(ctx) {
      const plain = { ...CISTERN_WAY, type: 'door', hidden: false };
      const t = await tower(ctx, [ROAD, STORE_WAY, plain]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
      await sendTies(ctx, t);
      await walkIn(ctx, t, gridId, { doors: [0, 1], rooms: [] });
      const seen = async () => {
        const read = await level(ctx, gridId);
        return { doors: linesOf(read.looks), copy: read.viewAssetId };
      };
      const [store, cistern] = linesOf([STORE_DOOR, CISTERN_DOOR]);
      const old = await sendCopy(ctx, t.campaign.id, gridId, 'the ground floor, painted with the cistern’s door in it');
      expect(await seen(), `a plain door (${ctx.side})`).toEqual({ doors: [store, cistern], copy: old });

      await ctx.as('gm', updatePack, { packId: t.packId, ownerUserId: ctx.who('gm').userId, pack: towerPack([ROAD, STORE_WAY, CISTERN_WAY], PLACES, '1.1.0') });
      expect((await seen()).copy, `updated, the GM's device not back yet (${ctx.side})`).toBeNull();
      await sendTies(ctx, t);
      expect(await seen(), `the doors sent again (${ctx.side})`).toEqual({ doors: [store], copy: null });

      const fresh = await sendCopy(ctx, t.campaign.id, gridId, 'the ground floor, painted with wall there', old);
      expect(await seen(), `painted again (${ctx.side})`).toEqual({ doors: [store], copy: fresh });
      await sendTies(ctx, t);
      expect(await seen(), `the same doors sent once more (${ctx.side})`).toEqual({ doors: [store], copy: fresh });
    },
  },
  {
    says: 'Unblock gives back a locked door with no key in the party, and only Lock asks for the key',
    mirrors: mirrors('public.set_door_state'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, { ...STORE_WAY, locked: { keyItemId: 'gt-key' } }]);
      const set = (seen: DoorIs, state: DoorIs) => ctx.as('gm', setDoorState, { campaignId: t.campaign.id, packId: t.packId, route: 'gt-store-way', label: 'The store’s door', seen, state });
      const stands = async () => (await ctx.stored('door_states', { campaign_id: t.campaign.id, undone: false })).map((d) => [d.state, d.under]);
      await set('locked', 'blocked');
      await set('blocked', 'locked');
      expect(await stands(), ctx.side).toEqual([['locked', null]]);
      await set('locked', 'open');
      await set('open', 'blocked');
      await set('blocked', 'open');
      expect(await stands(), ctx.side).toEqual([['open', null]]);
      await expect(set('open', 'locked'), ctx.side).rejects.toThrow('Nobody in the party carries the key to this door.');
    },
  },
  {
    says: 'the door of a way the pack marks as hidden in words of its own is sent to no player until the GM shows the way',
    mirrors: mirrors('private.way_hidden'),
    async run(ctx) {
      const marks: Partial<Entry>[] = [{ type: ' Secret ', hidden: false }, { type: 'door', hidden: 'yes' }];
      for (const mark of marks) {
        const says = `${JSON.stringify(mark)} (${ctx.side})`;
        const t = await tower(ctx, [ROAD, STORE_WAY, { ...CISTERN_WAY, ...mark }]);
        const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
        await walkIn(ctx, t, gridId);
        const doors = async () => linesOf((await level(ctx, gridId)).looks);
        expect(linesOf((await level(ctx, gridId)).walls), `wall before the GM opens the map: ${says}`).toContain(JSON.stringify(CISTERN_DOOR.line));
        await sendTies(ctx, t);
        expect(await doors(), `once the doors are sent: ${says}`).toEqual(linesOf([STORE_DOOR]));
        await ctx.as('gm', revealWay, { campaignId: t.campaign.id, packId: t.packId, route: 'gt-cistern-way', label: '3. Cistern', shown: true });
        expect(await doors(), `shown: ${says}`).toEqual(linesOf([STORE_DOOR, CISTERN_DOOR]));
      }
    },
  },
  {
    says: 'a door held back only because a hidden way gives no door point has a state of its own, not the way’s',
    mirrors: mirrors('private.door_open and public.set_door_state'),
    async run(ctx) {
      const t = await tower(ctx, [ROAD, STORE_WAY, { ...CISTERN_WAY, door: undefined, locked: { keyItemId: 'gt-key' } }]);
      const gridId = await keepMap(ctx, t, [STORE_DOOR, CISTERN_DOOR]);
      await sendTies(ctx, t);
      const sights = [{ group: 1, grid: gridId, doors: [0, 1] }];
      const set = (seen: DoorIs, state: DoorIs) => ctx.as('gm', setDoorState, { campaignId: t.campaign.id, packId: t.packId, route: '', at: { gridId, door: 1 }, label: '', seen, state, sights });
      const looks = async () => (await level(ctx, gridId)).looks.map((d) => [JSON.stringify(d.line), d.open]);
      const [store, cistern] = linesOf([STORE_DOOR, CISTERN_DOOR]);
      await walkIn(ctx, t, gridId, { doors: [0, 1], rooms: [] });
      await set('open', 'blocked');
      expect(await looks(), `players are told of no such door (${ctx.side})`).toEqual([[store, true]]);
      expect((await logRead(ctx, 'playerA', t.campaign.id)).all, `nor of its change (${ctx.side})`).not.toContain('blocked');
      await set('blocked', 'open');
      await ctx.as('gm', revealWay, { campaignId: t.campaign.id, packId: t.packId, route: 'gt-cistern-way', label: '3. Cistern', shown: true, sights });
      expect(await looks(), `the way shown: the door is no locked one (${ctx.side})`).toEqual([[store, true], [cistern, true]]);
      await set('open', 'stuck');
      expect(await looks(), `stuck by the GM (${ctx.side})`).toEqual([[store, true], [cistern, false]]);
    },
  },
];
