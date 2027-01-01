// The eyes of a place's book text while the GM reads the place ahead (#2388; mbm-5; hard rule 5). The leak first: with
// rows waiting, no read and no table gives a player anything else than with none. Then what the arrival shows, however it
// is made, what its Undo takes back, and each way a row stops waiting. The world: heron.ts, with a hidden way that a line
// of the cellar describes. Every name is invented.
import { expect } from 'vitest';
import { setPlace } from '../../modules/expedition/placePlay.ts';
import { moveOn as moveOnWay } from '../../modules/expedition/placeMove.ts';
import { loadRowsAhead, readyBookRow, unreadyBookRow, type RowAhead } from '../../modules/expedition/rowsAhead.ts';
import { loadScene } from '../../modules/expedition/play.ts';
import { loadCampaignEntries } from '../../modules/library/campaignPacks.ts';
import { updatePack } from '../../modules/library/library.ts';
import { entryByRef } from '../../modules/library/stack.ts';
import { apart, arrive, atTheHeron, everything, heron, heronPack, hide, join, moveOn, row, show, type Heron } from './heron.ts';
import type { Row, TableName } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20270102001572_scene_2388_eyes_ahead.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

const RIM = 'Lichen rings the rim.';
const BELL = 'A cracked bell hangs low.';
const DRAUGHT = 'A draught stirs the dust behind it.';
const TIDE = 'Black water fills the well.';
const CELLAR_ROWS = [row('rim', RIM), row('bell', BELL), row('draught', DRAUGHT), { id: 'marks', table: { title: 'Tide marks', columns: ['d2', 'Mark'], rows: [['1', 'Knee high'], ['2', TIDE]] } }];
/** The heron's places, the cellar's text these lines. */
const places = (lines: Row[] = CELLAR_ROWS): Row[] => heron().map((place) => (place.id === 'cellar' ? { ...place, gm: { text: { blocks: lines } } } : place));
/** The way that the draught's line describes. */
const ROUTES = [{ id: 'crawl', from: 'cellar', to: 'crypt', type: 'secret', hidden: true, rows: { from: 'draught' }, travel: [{ by: 'walk', name: 'Walk', value: 1, unit: 'turn' }] }];
/** What tells of the cellar, its lines or its hidden way. */
const SECRETS = ['cellar', 'Bell Cellar', 'Lichen', 'cracked bell', 'draught', 'Black water', 'Tide marks', 'crawl', 'Salt Crypt'];

/** The party at the hut, on an expedition; the cellar is a place nobody has been to. */
async function atTheHut(ctx: ScenarioContext): Promise<Heron> {
  const h = await atTheHeron(ctx, places(), { routes: ROUTES });
  await arrive(ctx, await h.place('hut'));
  return h;
}

const at = (h: Heron, rowId: string, group = 1, tableRow?: number) => ({ campaignId: h.campaign.id, packId: h.packId, entryId: 'cellar', group, rowId, ...(tableRow === undefined ? {} : { tableRow }) });
const ready = (ctx: ScenarioContext, h: Heron, rowId: string, group = 1, tableRow?: number) => ctx.as('gm', readyBookRow, at(h, rowId, group, tableRow));
const shut = (ctx: ScenarioContext, h: Heron, rowId: string, group = 1) => ctx.as('gm', unreadyBookRow, at(h, rowId, group));
const eyes = async (ctx: ScenarioContext, h: Heron, group = 1, who: Who = 'gm') => {
  const read = await ctx.read(who, (db) => loadRowsAhead(db, { campaignId: h.campaign.id, packId: h.packId, entryId: 'cellar', group }));
  const said = (r: RowAhead) => `${r.rowId}${r.tableRow === null ? '' : `#${r.tableRow}`}${r.waits ? '' : ' (read already)'}`;
  return read && read.map(said).sort();
};

const STORES: readonly TableName[] = ['place_rows_ahead', 'place_row_shows', 'way_reveals', 'places', 'group_places', 'events', 'magic_items'];
/** Every read a player's device has: the Scene and its parts, the ways, the log, and the stores asked directly. The number
 *  of the campaign's last change is left out: it goes up with each change of anything, the GM's own included. */
async function allOf(ctx: ScenarioContext, who: Who, h: Heron): Promise<string> {
  const campaign = h.campaign.id;
  const stores = await ctx.read(who, async (db) => {
    const read: Record<string, unknown> = { ways: (await db.rpc('campaign_ways_on', { campaign })).data, ready: (await db.rpc('place_rows_ready', { campaign, pack: h.packId, place_entry: 'cellar', party_group: 1 })).data };
    for (const table of STORES) read[table] = (await db.from(table as 'place_row_shows').select('*').eq('campaign_id', campaign)).data;
    return read;
  });
  return readText([(await everything(ctx, who, h)).all, stores, (await logRead(ctx, who, campaign)).all]).replace(/(tick\\*"):\d+/g, '$1');
}

/** The words a person's group reads of the book, in the order sent. */
async function wordsRead(ctx: ScenarioContext, who: Who, h: Heron): Promise<string[]> {
  const rows = (await everything(ctx, who, h)).scene_place_rows;
  return rows.map((r) => {
    const [block] = (r.words as { blocks: Row[] }).blocks;
    return typeof block!.p === 'string' ? block!.p : String((block!.table as { rows: string[][] }).rows[0]![0]);
  });
}
const waysSent = async (ctx: ScenarioContext, who: Who, h: Heron) => (await ctx.read(who, async (db) => (await db.rpc('campaign_ways_on', { campaign: h.campaign.id })).data ?? [])).length;

/** The GM takes back the arrival that made this visit. */
const undoArrival = async (ctx: ScenarioContext, h: Heron, visit: string) => ctx.undo('gm', { campaignId: h.campaign.id, eventId: await newestLine(ctx, { campaignId: h.campaign.id, table: 'group_places', id: visit }, 'place.set') });
const undoTap = async (ctx: ScenarioContext, h: Heron, id: string, type: string) => ctx.undo('gm', { campaignId: h.campaign.id, eventId: await newestLine(ctx, { campaignId: h.campaign.id, table: 'place_rows_ahead', id }, type) });

const PLAYERS = ['playerA', 'playerB'] as const;

export const scenarios: Scenario[] = [
  {
    // Purpose: the leak. Everything a player can ask for is the same text with rows waiting as with none, also after an
    // eye is shut, undone and opened again; and neither the read of the eyes nor the tap is a player's.
    says: 'with rows waiting at a place read ahead, a player reads exactly what they read with none, asks for the eyes and gets nothing, and may not open one',
    mirrors: mirrors('the policy of public.place_rows_ahead, public.place_rows_ready, public.ready_place_row'),
    async run(ctx) {
      const h = await atTheHut(ctx);
      const before = new Map<Who, string>();
      for (const who of PLAYERS) before.set(who, await allOf(ctx, who, h));
      expect(leaksIn(before.get('playerA')!, SECRETS), ctx.side).toEqual([]);

      await ready(ctx, h, 'rim');
      await ready(ctx, h, 'draught');
      await ready(ctx, h, 'marks', 1, 1);
      expect(await eyes(ctx, h), `the GM's eyes (${ctx.side})`).toEqual(['draught', 'marks#1', 'rim']);
      for (const who of PLAYERS) expect(await allOf(ctx, who, h), `rows waiting (${who}, ${ctx.side})`).toBe(before.get(who));

      const bell = (await ready(ctx, h, 'bell'))!;
      await undoTap(ctx, h, bell, 'place.readyRow');
      await shut(ctx, h, 'rim');
      await ready(ctx, h, 'rim');
      for (const who of PLAYERS) expect(await allOf(ctx, who, h), `taps and an Undo (${who}, ${ctx.side})`).toBe(before.get(who));

      for (const who of [...PLAYERS, 'outsider'] as const) {
        await ctx.refused(who, readyBookRow, at(h, 'bell'));
        await ctx.refused(who, unreadyBookRow, at(h, 'rim'));
        // Past the app's own check: the database refuses too.
        const { straight, count } = await ctx.read(who, async (db) => ({
          straight: await db.rpc('ready_place_row', { campaign: h.campaign.id, pack: h.packId, place_entry: 'cellar', party_group: 1, book_row: 'bell', ready_it: true }),
          count: await db.from('place_rows_ahead').select('*').eq('campaign_id', h.campaign.id),
        }));
        expect([straight.data, straight.error?.message, count.data], `${who} (${ctx.side})`).toEqual([null, "You don't have permission to do that.", []]);
      }
      expect(await eyes(ctx, h), `nothing changed (${ctx.side})`).toEqual(['draught', 'marks#1', 'rim']);
    },
  },
  {
    // Purpose: the arrival, by Relocate party at a place the campaign has not yet: the words in the book's order whatever
    // the order of the taps, the hidden way of a line, and no other line; its Undo takes all of it back and the eyes
    // stand open again; the next arrival shows it again.
    says: "at the group's arrival players read the rows that waited, in the book's order, and the hidden way of a line; an Undo of the arrival takes them back and they wait again",
    mirrors: mirrors('private.show_rows_ahead, private.show_ways_of_row, private.take_rows_ahead_back'),
    async run(ctx) {
      const h = await atTheHut(ctx);
      const before = await allOf(ctx, 'playerA', h);
      await ready(ctx, h, 'marks', 1, 1);
      await ready(ctx, h, 'draught');
      await ready(ctx, h, 'rim');
      const entry = entryByRef(await ctx.read('gm', (db) => loadCampaignEntries(db, h.campaign.id, undefined, async () => {})), 'location', 'cellar')!;
      const come = () => ctx.as('gm', setPlace, { campaignId: h.campaign.id, group: 1, name: '', packEntry: entry });

      const { id } = await come();
      for (const who of PLAYERS) {
        expect(await wordsRead(ctx, who, h), `arrived (${who}, ${ctx.side})`).toEqual([RIM, DRAUGHT, TIDE]);
        expect(leaksIn(await allOf(ctx, who, h), ['cracked bell', '"rim"', '"draught"', 'place.readyRow', 'Knee high']), `nothing else (${who}, ${ctx.side})`).toEqual([]);
        expect(await waysSent(ctx, who, h), `the way (${who}, ${ctx.side})`).toBe(1);
      }
      expect((await ctx.stored('place_rows_ahead', { campaign_id: h.campaign.id })).some((a) => a.waiting), `nothing waits now (${ctx.side})`).toBe(false);

      await undoArrival(ctx, h, id);
      expect(leaksIn(await allOf(ctx, 'playerA', h), SECRETS), `undone (${ctx.side})`).toEqual([]);
      expect(leaksIn(before, SECRETS), ctx.side).toEqual([]);
      expect(await eyes(ctx, h), `they wait again (${ctx.side})`).toEqual(['draught', 'marks#1', 'rim']);

      await shut(ctx, h, 'rim');
      await come();
      expect(await wordsRead(ctx, 'playerA', h), `the second arrival (${ctx.side})`).toEqual([DRAUGHT, TIDE]);
      expect(await waysSent(ctx, 'playerA', h), `the way again (${ctx.side})`).toBe(1);
    },
  },
  {
    // Purpose: Move on is an arrival as Relocate party is: another command, the same trigger. A shut eye and an undone
    // tap show nothing; the Undo of a shut opens the eye; once the group is there neither a tap nor a shut is undone.
    says: 'Move on shows what waits too; an eye shut or undone shows nothing, and the Undo of an eye is refused once the group has arrived',
    mirrors: mirrors('private.show_rows_ahead, private.place_row_ahead_rules'),
    async run(ctx) {
      const h = await atTheHut(ctx);
      const rim = (await ready(ctx, h, 'rim'))!;
      await shut(ctx, h, 'rim');
      expect(await eyes(ctx, h), `shut (${ctx.side})`).toEqual([]);
      await undoTap(ctx, h, rim, 'place.unreadyRow');
      expect(await eyes(ctx, h), `the shut undone (${ctx.side})`).toEqual(['rim']);
      const bell = (await ready(ctx, h, 'bell'))!;
      await undoTap(ctx, h, bell, 'place.readyRow');
      const draught = (await ready(ctx, h, 'draught'))!;
      await shut(ctx, h, 'draught');

      const cellar = await h.place('cellar');
      const { clock } = (await ctx.read('gm', (db) => loadScene(db, h.campaign.id)))!;
      await ctx.as('gm', moveOnWay, { campaignId: h.campaign.id, placeId: cellar.id, turns: 1, seconds: 600, clock: clock!, way: { by: 'walk', name: 'Walk' } });
      expect(await wordsRead(ctx, 'playerA', h), `Move on (${ctx.side})`).toEqual([RIM]);
      expect(await waysSent(ctx, 'playerA', h), `no way of a shut eye (${ctx.side})`).toBe(0);
      const SINCE = 'That group has arrived there since.';
      await expect(undoTap(ctx, h, rim, 'place.readyRow'), `the tap is used (${ctx.side})`).rejects.toThrow(SINCE);
      // Nor does the Undo of a shut leave a row waiting where the group stands.
      await expect(undoTap(ctx, h, draught, 'place.unreadyRow'), `the shut, too late (${ctx.side})`).rejects.toThrow(SINCE);
      expect(await wordsRead(ctx, 'playerA', h), `the words stay (${ctx.side})`).toEqual([RIM]);
    },
  },
  {
    // Purpose: a place seen before. A row still shown stands open and nothing is made to wait; its shut eye hides it from
    // the players at once. A row hidden at the last visit waits, is shown at the arrival, and is hidden again by the Undo.
    says: 'at a place the group has been to, a row it reads already stands open and shutting it hides it; a hidden one waits, and the Undo of the arrival hides it again',
    mirrors: mirrors('private.rows_shown_at, public.ready_place_row, private.take_rows_ahead_back'),
    async run(ctx) {
      const h = await atTheHut(ctx);
      const [cellar, gate] = [await h.place('cellar'), await h.place('gate')];
      await moveOn(ctx, h, cellar, 1);
      for (const id of ['rim', 'bell']) await show(ctx, h, cellar, id);
      await hide(ctx, h, cellar, 'bell');
      await moveOn(ctx, h, gate, 1);
      expect(await eyes(ctx, h), `read before (${ctx.side})`).toEqual(['rim (read already)']);
      expect(await ready(ctx, h, 'rim'), `nothing to wait for (${ctx.side})`).toBeNull();

      await ready(ctx, h, 'bell');
      expect(await wordsRead(ctx, 'playerA', h), `still hidden (${ctx.side})`).toEqual([RIM]);
      const { id } = await moveOn(ctx, h, cellar, 1);
      expect(await wordsRead(ctx, 'playerA', h), `back there (${ctx.side})`).toEqual([RIM, BELL]);
      await undoArrival(ctx, h, id);
      expect(await wordsRead(ctx, 'playerA', h), `undone (${ctx.side})`).toEqual([RIM]);
      expect(await eyes(ctx, h), `both eyes (${ctx.side})`).toEqual(['bell', 'rim (read already)']);

      await shut(ctx, h, 'rim');
      expect(await wordsRead(ctx, 'playerA', h), `hidden from afar (${ctx.side})`).toEqual([]);
      const [hidden] = (await ctx.stored('place_row_shows', { campaign_id: h.campaign.id, row_id: 'rim' })).filter((s) => !s.replaced);
      await ctx.undo('gm', { campaignId: h.campaign.id, eventId: await newestLine(ctx, { campaignId: h.campaign.id, table: 'place_row_shows', id: String(hidden!.id) }, 'place.unreadyRow') });
      expect(await wordsRead(ctx, 'playerA', h), `the hide undone (${ctx.side})`).toEqual([RIM]);
    },
  },
  {
    // Purpose: a row the GM hides after the arrival is the GM's later word: it does not hold up the Undo of the arrival,
    // and does not wait again.
    says: 'a row hidden since the arrival does not stop the Undo of the arrival, and does not wait again',
    mirrors: mirrors('private.take_rows_ahead_back'),
    async run(ctx) {
      const h = await atTheHut(ctx);
      const cellar = await h.place('cellar');
      for (const id of ['rim', 'bell']) await ready(ctx, h, id);
      const { id } = await moveOn(ctx, h, cellar, 1);
      await hide(ctx, h, cellar, 'rim');
      await undoArrival(ctx, h, id);
      expect(await wordsRead(ctx, 'playerA', h), ctx.side).toEqual([]);
      expect(await eyes(ctx, h), ctx.side).toEqual(['bell']);
    },
  },
  {
    // Purpose: the words are the pack's at the arrival, not at the tap; a line that the pack lost is passed over, the
    // arrival and the other lines stand, and a line that players never see can't be made to wait.
    says: "the words are copied from the pack at the arrival; a line the pack no longer has is passed over and stops neither the arrival nor the others",
    mirrors: mirrors('private.show_rows_ahead'),
    async run(ctx) {
      const h = await atTheHut(ctx);
      const cellar = await h.place('cellar');
      for (const id of ['rim', 'bell']) await ready(ctx, h, id);
      await expect(ready(ctx, h, 'no-such-row'), ctx.side).rejects.toThrow("That row isn't in the book's text any more.");
      const NOW = 'The rim is scrubbed clean.';
      await ctx.as('gm', updatePack, { packId: h.packId, ownerUserId: ctx.who('gm').userId, pack: heronPack(places([row('rim', NOW)]), { routes: ROUTES }) });
      await moveOn(ctx, h, cellar, 1);
      expect(await wordsRead(ctx, 'playerA', h), ctx.side).toEqual([NOW]);
    },
  },
  {
    // Purpose: hard rule 5 at the arrival: a waiting line, or a table's row, that says a magic item's real name reaches
    // players with the item's plain name, as one shown by the eye at the place does; the name is in no read of theirs. It
    // stays covered for a group that splits off, for a line hidden and shown again by a second arrival, and the Undo of the
    // arrival still works.
    says: "a waiting line that names a magic item of the place reaches players with the item's plain name, never its real one, also in a new group and at a second arrival",
    mirrors: mirrors('private.keep_names_in_place_row, private.show_rows_ahead, private.take_rows_ahead_back'),
    async run(ctx) {
      const REAL = 'Horn of the Pale Tide';
      const lines = [row('altar', `The ${REAL} lies on the altar.`), { id: 'marks', table: { title: 'Tide marks', columns: ['d2', 'Mark'], rows: [['1', `The ${REAL} left it`], ['2', TIDE]] } }];
      const withHorn = places(lines).map((p) => (p.id === 'cellar' ? { ...p, treasure: [{ text: 'A dull horn', magicItem: { name: REAL, properties: [{ id: 'low', lead: 'Low', text: 'It calls the tide.' }] } }] } : p));
      const h = await atTheHeron(ctx, withHorn);
      const hut = await h.place('hut');
      await arrive(ctx, hut);
      const cellar = await h.place('cellar');
      await ready(ctx, h, 'altar');
      const covered = async (when: string, count: number) => {
        for (const who of PLAYERS) {
          const all = await allOf(ctx, who, h);
          expect(all.toLowerCase().split('dull horn').length > 1, `${when}: the plain name (${who}, ${ctx.side})`).toBe(count > 0);
          expect(await wordsRead(ctx, who, h), `${when}: the rows (${who}, ${ctx.side})`).toHaveLength(count);
          expect(leaksIn(all, ['Pale Tide']), `${when}: the real name (${who}, ${ctx.side})`).toEqual([]);
        }
      };
      const { id } = await moveOn(ctx, h, cellar, 1);
      await covered('arrived', 1);
      await undoArrival(ctx, h, id);
      expect(await wordsRead(ctx, 'playerA', h), `undone (${ctx.side})`).toEqual([]);
      expect(await eyes(ctx, h), `it waits again (${ctx.side})`).toEqual(['altar']);
      await ready(ctx, h, 'marks', 1, 0);
      await moveOn(ctx, h, cellar, 1);
      await covered('a second arrival, with a row of a table', 2);
      await hide(ctx, h, cellar, 'altar');
      await moveOn(ctx, h, hut, 1);
      await ready(ctx, h, 'altar');
      await moveOn(ctx, h, cellar, 1);
      await covered('hidden, then shown by a third arrival', 2);
      await apart(ctx, h);
      await covered('a group that splits off', 2);
    },
  },
  {
    // Purpose: a pack update that renames a place between the tap and the arrival: the row waits under the old id, the
    // GM finds its eye under either, and the arrival shows it.
    says: 'a row waits on through a pack update that renames its place, and is shown at the arrival there',
    mirrors: mirrors('private.entry_id_now, public.place_rows_ready, private.show_rows_ahead'),
    async run(ctx) {
      const h = await atTheHut(ctx);
      const cellar = await h.place('cellar');
      await ready(ctx, h, 'rim');
      const renamed = places().map((p) => (p.id === 'cellar' ? { ...p, id: 'bell-vault', replaces: ['cellar'] } : p));
      await ctx.as('gm', updatePack, { packId: h.packId, ownerUserId: ctx.who('gm').userId, pack: heronPack(renamed) });
      expect(await eyes(ctx, h), `by the old id (${ctx.side})`).toEqual(['rim']);
      const byNew = await ctx.read('gm', (db) => loadRowsAhead(db, { campaignId: h.campaign.id, packId: h.packId, entryId: 'bell-vault', group: 1 }));
      expect(byNew, `by the new id (${ctx.side})`).toEqual([{ rowId: 'rim', tableRow: null, waits: true }]);
      await moveOn(ctx, h, cellar, 1);
      expect(await wordsRead(ctx, 'playerA', h), ctx.side).toEqual([RIM]);
    },
  },
  {
    // Purpose: a party that stands at a place the campaign has switched off still gets the hidden way of a line, as the
    // ways on from such a place are all counted (public.campaign_ways_on).
    says: 'at a place that is itself switched off, the arrival shows the hidden way of a waiting line too',
    mirrors: mirrors('private.show_ways_of_row'),
    async run(ctx) {
      const lamps = { id: 'lamps', name: 'Lamps', default: 'off', choices: [{ id: 'off', name: 'No' }, { id: 'on', name: 'Yes' }] };
      const h = await atTheHeron(ctx, places().map((p) => (p.id === 'cellar' ? { ...p, option: 'lamps' } : p)), { routes: ROUTES, options: [lamps] });
      await arrive(ctx, await h.place('hut'));
      const cellar = await h.place('cellar');
      await ready(ctx, h, 'draught');
      await moveOn(ctx, h, cellar, 1);
      expect(await wordsRead(ctx, 'playerA', h), ctx.side).toEqual([DRAUGHT]);
      expect(await waysSent(ctx, 'playerA', h), `the way (${ctx.side})`).toBe(1);
    },
  },
  {
    // Purpose: a split party. What waits for one group is no other group's: its arrival shows nothing and takes nothing;
    // the group it waits for reads it at its own arrival, and the other group still reads nothing.
    says: 'what waits for one group is shown to that group alone, whichever group arrives first, and is gone when the group joins another',
    mirrors: mirrors('private.show_rows_ahead, private.put_place_rows_aside'),
    async run(ctx) {
      const h = await atTheHut(ctx);
      const [cellar, gate, crypt] = [await h.place('cellar'), await h.place('gate'), await h.place('crypt')];
      const two = await apart(ctx, h);
      await moveOn(ctx, h, gate, two);
      await ready(ctx, h, 'rim', 1);
      await ready(ctx, h, 'bell', two);
      expect([await eyes(ctx, h, 1), await eyes(ctx, h, two)], ctx.side).toEqual([['rim'], ['bell']]);

      await moveOn(ctx, h, cellar, two);
      expect([await wordsRead(ctx, 'playerA', h), await wordsRead(ctx, 'playerB', h)], `the second group first (${ctx.side})`).toEqual([[], [BELL]]);
      expect(leaksIn(await allOf(ctx, 'playerB', h), ['Lichen']), `not the party's (${ctx.side})`).toEqual([]);
      expect(leaksIn(await allOf(ctx, 'playerA', h), SECRETS), `the party learns nothing (${ctx.side})`).toEqual([]);
      await expect(ready(ctx, h, 'rim', two), ctx.side).rejects.toThrow('That group is there now.');

      await moveOn(ctx, h, cellar, 1);
      expect([await wordsRead(ctx, 'playerA', h), await wordsRead(ctx, 'playerB', h)], `then the party (${ctx.side})`).toEqual([[RIM], [BELL]]);

      await moveOn(ctx, h, crypt, two);
      await ready(ctx, h, 'draught', two);
      await moveOn(ctx, h, crypt, 1);
      await join(ctx, h, two, 1);
      expect(await eyes(ctx, h, two), `the number is empty (${ctx.side})`).toEqual([]);
    },
  },
  {
    // Purpose: a town read ahead (#2244). An eye in a town is for everyone, so the arrival opens the row under the number
    // 0: a group that comes later reads it with no tap, its eye stands open for that group too, and the Undo of the first
    // arrival takes it back.
    says: 'what waits at a town opens for everyone when the group arrives: the next group to come reads it too, and the Undo of the arrival takes it back',
    mirrors: { rule: 'private.show_rows_ahead and private.rows_shown_at in supabase/migrations/20270102001730_town_2244_eyes.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const h = await atTheHut(ctx);
      const [town, gate] = [await h.place('cellar', { safety: 'safe' }), await h.place('gate')];
      const two = await apart(ctx, h);
      await moveOn(ctx, h, gate, two);
      await ready(ctx, h, 'rim', 1);

      const { id } = await moveOn(ctx, h, town, 1);
      expect((await ctx.stored('place_row_shows', { campaign_id: h.campaign.id })).map((s) => [s.group_number, s.row_id, s.shown]), ctx.side).toEqual([[0, 'rim', true]]);
      expect([await wordsRead(ctx, 'playerA', h), await wordsRead(ctx, 'playerB', h)], `the party is there alone (${ctx.side})`).toEqual([[RIM], []]);
      expect(await eyes(ctx, h, two), `its eye for the second group (${ctx.side})`).toEqual(['rim (read already)']);

      await moveOn(ctx, h, town, two);
      expect(await wordsRead(ctx, 'playerB', h), `the second group comes (${ctx.side})`).toEqual([RIM]);
      await undoArrival(ctx, h, id);
      expect([await wordsRead(ctx, 'playerA', h), await wordsRead(ctx, 'playerB', h)], `the arrival undone (${ctx.side})`).toEqual([[], []]);
      expect(await eyes(ctx, h), `it waits again (${ctx.side})`).toEqual(['rim']);
    },
  },
  {
    // Purpose: the GM's last word holds. An eye in a town is for everyone, and so is its hide: an eye that the GM opened
    // from the road for another group waits no more, and that group's arrival opens nothing. An Undo of the hide puts back
    // both, the open row and the eye that waited.
    says: 'a row hidden in a town stays hidden when another group arrives whose eye had waited; the Undo of the hide brings back the row and that eye',
    mirrors: { rule: 'public.show_place_row in supabase/migrations/20270102001730_town_2244_eyes.sql', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      for (const undone of [false, true]) {
        const h = await atTheHut(ctx);
        const [town, gate] = [await h.place('cellar', { safety: 'safe' }), await h.place('gate')];
        const two = await apart(ctx, h);
        await moveOn(ctx, h, gate, two);
        await ready(ctx, h, 'rim', two);
        await ready(ctx, h, 'bell', two);
        await moveOn(ctx, h, town, 1);
        const shown = await show(ctx, h, town, 'rim');
        await hide(ctx, h, town, 'rim');
        expect(await eyes(ctx, h, two), `hidden in the town (${ctx.side})`).toEqual(['bell']);
        if (undone) {
          await ctx.undo('gm', { campaignId: h.campaign.id, eventId: await newestLine(ctx, { campaignId: h.campaign.id, table: 'place_row_shows', id: String(shown) }, 'place.hideRow') });
          expect(await eyes(ctx, h, two), `the hide undone (${ctx.side})`).toEqual(['bell', 'rim', 'rim (read already)']);
        }
        await moveOn(ctx, h, town, two);
        expect(await wordsRead(ctx, 'playerB', h), `the second group comes (${ctx.side})`).toEqual(undone ? [RIM, BELL] : [BELL]);
      }
    },
  },
];
