// The eyes on a town's own words, people, groups and rules (#2244; docs/specs/town.md, TWN4, L1): an eye has one state for
// the whole campaign, what it opens is read by the groups that are or were at the place, and nothing tells a player of what
// is shut. The rows of a place that is no town keep one eye for each group (bookRowShows.scenario.ts). The world:
// stiltMarket.ts. Every name is invented.
import { expect } from 'vitest';
import { hideBookRow, loadBookRowEyes, serviceRowId, showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { toPlace } from '../../modules/expedition/placePlay.ts';
import { setPlaceSafety } from '../../modules/expedition/placeSafety.ts';
import { loadLiveShows } from '../../modules/expedition/stillShown.ts';
import { apart, arrive, everything, moveOn } from './heron.ts';
import { eye, HEALER, inMarket, inTheMarket, type Market, NUMBERS } from './stiltMarket.ts';
import type { PlaceHandle, Row } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2244 (…_town_2244_eyes.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2244-eyes.test.ts' });

const LAMPS = 'Lamps hang from every stilt.';
/** The town's own text: a paragraph to open, two that stay shut, a person, a group and a rule. */
const TEXT: Row[] = [
  { id: 'lamps', p: LAMPS },
  { id: 'smugglers', p: 'Smugglers sleep under the boards.' },
  { id: 'toll-thief', p: 'The toll keeper steals one coin in ten.' },
  { id: 'old-sedge', tap: { npc: 'sedge' }, title: 'Old Sedge', box: [{ p: 'Mends nets and hears everything.' }] },
  { id: 'reed-watch', title: 'The Reed Watch', group: true, box: [{ p: 'Six rowers with long poles.' }] },
  { id: 'wet-boards', title: 'Wet boards', box: [{ p: 'Running here is a risk.' }] },
];
const PEOPLE: Row = { npcs: [{ id: 'sedge', name: 'Old Sedge', playerView: { description: 'An old mender of nets.' } }] };
/** Every word, id and name of what stays shut in the first scenario. */
const SHUT = ['Smugglers', 'smugglers', 'toll keeper', 'toll-thief', 'old-sedge', 'Old Sedge', 'mender of nets', 'reed-watch', 'Reed Watch', 'Six rowers', 'wet-boards', 'Wet boards', 'Running here'];

const JARS = 'Jars of leeches line the wall.';
/** The healer's house, with a text of its own. */
const withHealer = () => inMarket().map((l) => (l.id === 'leech-house' ? { ...l, gm: { text: { blocks: [{ id: 'jars', p: JARS }] } } } : l));

const row = (m: Market, place: PlaceHandle, rowId: string, group = 1) => ({ campaignId: m.h.campaign.id, placeId: place.id, group, rowId });
const shows = (ctx: ScenarioContext, m: Market, rowId: string, { place = m.market, group = 1 } = {}) => ctx.as('gm', showBookRow, row(m, place, rowId, group));
const hides = (ctx: ScenarioContext, m: Market, rowId: string, { place = m.market, group = 1 } = {}) => ctx.as('gm', hideBookRow, row(m, place, rowId, group));

/** The rows a player reads of one place: each its own first words. */
async function told(ctx: ScenarioContext, who: Who, m: Market, place: PlaceHandle = m.market): Promise<string[]> {
  const reads = await everything(ctx, who, m.h);
  return reads.scene_place_rows
    .filter((r) => r.place_id === place.id)
    .map((r) => {
      const [first] = (r.words as { blocks: Row[] }).blocks;
      return String(first!.p ?? first!.title);
    });
}
/** All that a player's device can get: every read of the Scene, the store asked directly, and the log. What a live message holds: supabase/tests/town-2244-eyes.test.ts. */
const allOf = async (ctx: ScenarioContext, who: Who, m: Market): Promise<string> => {
  const store = await ctx.read(who, async (db) => (await db.from('place_row_shows').select('*').eq('campaign_id', m.h.campaign.id)).data);
  expect(store ?? [], `${who} asks the store (${ctx.side})`).toEqual([]);
  return (await everything(ctx, who, m.h)).all + (await logRead(ctx, who, m.h.campaign.id)).all;
};

export const scenarios: Scenario[] = [
  {
    says: 'two shut paragraphs and one open: a player of the town reads the one, and no word, id, count, order or line tells of the others; a row hidden again is gone, and a person of another campaign reads nothing (L1)',
    mirrors: mirrors('public.show_place_row, public.scene_place_rows'),
    async run(ctx) {
      const m = await inTheMarket(ctx, { text: TEXT, more: PEOPLE });
      const other = await inTheMarket(ctx, { text: TEXT, more: PEOPLE });
      const nothing = await everything(ctx, 'playerA', other.h);
      expect(nothing.scene_place_rows, `nothing open (${ctx.side})`).toEqual([]);
      expect(leaksIn(await allOf(ctx, 'playerA', m), [LAMPS, 'lamps', ...SHUT]), `before any eye (${ctx.side})`).toEqual([]);

      const id = await shows(ctx, m, 'lamps');
      for (const who of ['playerA', 'playerB'] as const) {
        const reads = await everything(ctx, who, m.h);
        expect(reads.scene_place_rows, `one row, and its words alone (${who}, ${ctx.side})`).toEqual([
          { group_number: 1, place_id: m.market.id, place_name: 'Stilt Market', show_id: id, words: { blocks: [{ p: LAMPS }] } },
        ]);
        expect(leaksIn(await allOf(ctx, who, m), SHUT), `the others (${who}, ${ctx.side})`).toEqual([]);
      }
      // The same players in the other campaign, where nothing is open, and a person who is in neither.
      expect((await everything(ctx, 'playerA', other.h)).scene_place_rows, `the other campaign (${ctx.side})`).toEqual([]);
      expect(leaksIn(await allOf(ctx, 'outsider', m), [LAMPS, ...SHUT]), `an outsider (${ctx.side})`).toEqual([]);

      await hides(ctx, m, 'lamps');
      expect(leaksIn(await allOf(ctx, 'playerA', m), [LAMPS, 'lamps', ...SHUT]), `hidden again (${ctx.side})`).toEqual([]);
      await ctx.refused('playerA', showBookRow, row(m, m.market, 'lamps'));
      await ctx.refused('playerA', hideBookRow, row(m, m.market, 'lamps'));
    },
  },
  {
    says: "a person, a group and a rule of a town have an eye each; a person comes with the words for players, and all in the book's order",
    mirrors: mirrors('public.show_place_row'),
    async run(ctx) {
      const m = await inTheMarket(ctx, { text: TEXT, more: PEOPLE });
      await shows(ctx, m, 'wet-boards');
      expect(await told(ctx, 'playerA', m), `the rule alone (${ctx.side})`).toEqual(['Wet boards']);
      await shows(ctx, m, 'reed-watch');
      await shows(ctx, m, 'old-sedge');
      expect(await told(ctx, 'playerA', m), `all three (${ctx.side})`).toEqual(['Old Sedge', 'The Reed Watch', 'Wet boards']);
      const all = await allOf(ctx, 'playerA', m);
      expect(leaksIn(all, ['An old mender', 'Six rowers', 'hears everything', 'Smugglers']), `the person's words for players (${ctx.side})`).toEqual(['An old mender', 'Six rowers']);
    },
  },
  {
    says: 'an eye of a town has one state for the campaign: a tap for one group opens the row for each group that is there, and for one that comes later; a tap for another group shuts it for all, and its Undo opens it for all',
    mirrors: mirrors('public.show_place_row, public.scene_place_rows, private.place_in_town'),
    async run(ctx) {
      const m = await inTheMarket(ctx, { text: TEXT, more: PEOPLE });
      const two = await apart(ctx, m.h);
      await moveOn(ctx, m.h, m.hut, two);
      const id = await shows(ctx, m, 'lamps');
      const both = async () => [await told(ctx, 'playerA', m), await told(ctx, 'playerB', m)];
      expect((await everything(ctx, 'playerA', m.h)).scene_place_rows, `there (${ctx.side})`).toHaveLength(1);
      const eyes = (group: number) => ctx.read('gm', (db) => loadBookRowEyes(db, m.market.id, group));
      const open = [{ showId: id, rowId: 'lamps', tableRow: null }];
      expect([await eyes(1), await eyes(two)], `the GM's eye, for each group (${ctx.side})`).toEqual([open, open]);
      expect(await shows(ctx, m, 'lamps', { group: two }), `a second show changes nothing (${ctx.side})`).toBe(id);
      expect(await ctx.stored('place_row_shows', { campaign_id: m.h.campaign.id, row_id: 'lamps' }), `one record (${ctx.side})`).toHaveLength(1);

      await moveOn(ctx, m.h, m.market, two);
      expect(await both(), `come later (${ctx.side})`).toEqual([[LAMPS], [LAMPS]]);
      await hides(ctx, m, 'lamps', { group: two });
      expect(await both(), `shut for all (${ctx.side})`).toEqual([[], []]);
      await ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'place_row_shows', id: String(id) }, 'place.hideRow') });
      expect(await both(), `the hide undone (${ctx.side})`).toEqual([[LAMPS], [LAMPS]]);
    },
  },
  {
    says: "a row of a place in the town can be opened before anyone goes there; it is read by a group that comes to that place and stays with it after, and a group in the town around it reads nothing of it, though the place is named (twn-55)",
    mirrors: mirrors('public.show_place_row, private.place_shown'),
    async run(ctx) {
      const m = await inTheMarket(ctx, { locations: withHealer(), text: TEXT, more: PEOPLE });
      const house = await m.h.place('hut', { name: HEALER.name, pack_entry_id: 'leech-house', pack_parent_id: 'market', pack_key: NUMBERS.healer });
      const two = await apart(ctx, m.h);
      await shows(ctx, m, 'jars', { place: house });
      expect(leaksIn(await allOf(ctx, 'playerA', m), ['Jars of', 'jars', HEALER.name, house.id]), `opened ahead (${ctx.side})`).toEqual([]);
      await eye(ctx, m, HEALER, true);
      expect(leaksIn(await allOf(ctx, 'playerA', m), ['Jars of', 'jars']), `in the town, the place named (${ctx.side})`).toEqual([]);
      await moveOn(ctx, m.h, house, 1);
      expect(await told(ctx, 'playerA', m, house), `at the place (${ctx.side})`).toEqual([JARS]);
      expect(leaksIn(await allOf(ctx, 'playerB', m), ['Jars of', 'jars']), `the group in the town (${ctx.side})`).toEqual([]);
      await moveOn(ctx, m.h, m.market, 1);
      expect(await told(ctx, 'playerA', m, house), `back in the town (${ctx.side})`).toEqual([JARS]);
      await moveOn(ctx, m.h, house, two);
      expect(await told(ctx, 'playerB', m, house), `come later (${ctx.side})`).toEqual([JARS]);
    },
  },
  {
    says: "what a group read in a town stays with it after it left, and with a group that splits from it later; one that never was there reads nothing, and the town's eye still shuts it for all",
    mirrors: mirrors('private.carry_place_rows, private.record_visits'),
    async run(ctx) {
      const m = await inTheMarket(ctx, { text: TEXT, more: PEOPLE });
      await shows(ctx, m, 'lamps');
      await moveOn(ctx, m.h, m.hut, 1);
      await apart(ctx, m.h);
      expect([await told(ctx, 'playerA', m), await told(ctx, 'playerB', m)], `both keep it (${ctx.side})`).toEqual([[LAMPS], [LAMPS]]);
      await shows(ctx, m, 'wet-boards');
      expect(await told(ctx, 'playerB', m), `opened after the split (${ctx.side})`).toEqual([LAMPS, 'Wet boards']);
      expect(leaksIn(await allOf(ctx, 'playerB', m), ['stands_on', 'stands_only', 'Smugglers']), `no word of how (${ctx.side})`).toEqual([]);
      await hides(ctx, m, 'lamps');
      expect([await told(ctx, 'playerA', m), await told(ctx, 'playerB', m)], `shut for both (${ctx.side})`).toEqual([['Wet boards'], ['Wet boards']]);
    },
  },
  {
    says: 'an eye of a town writes a line that only the GM reads, and its Undo shuts the row again',
    mirrors: mirrors('public.show_place_row'),
    async run(ctx) {
      const m = await inTheMarket(ctx, { text: TEXT, more: PEOPLE });
      const id = await shows(ctx, m, 'lamps');
      const line = await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'place_row_shows', id: String(id) }, 'place.showRow');
      expect((await logRead(ctx, 'gm', m.h.campaign.id)).all, `the GM's line (${ctx.side})`).toContain(line);
      expect(leaksIn((await logRead(ctx, 'playerA', m.h.campaign.id)).all, [line, 'place.showRow', LAMPS]), `a player's log (${ctx.side})`).toEqual([]);
      await ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: line });
      expect(await told(ctx, 'playerA', m), `undone (${ctx.side})`).toEqual([]);
      // Opened once more, it is a new record.
      expect(await shows(ctx, m, 'lamps'), `a new record (${ctx.side})`).not.toBe(id);
      expect(await told(ctx, 'playerA', m), `open again (${ctx.side})`).toEqual([LAMPS]);
    },
  },
  {
    says: "a drink that the book marks as special and that names an item starts shut and has an eye of its own, for the GM alone: no read of a player holds the line, its mark or its open eye; a line with no mark, or one that names no item (#2264), has no eye",
    mirrors: mirrors('private.special_line, public.show_place_row'),
    async run(ctx) {
      const special = { price: { heron: 1 }, special: true };
      const shops: Row[] = [{
        id: 'leech-cellar', name: 'The healer’s shelf', locationId: 'leech-house',
        services: [{ name: 'Marsh gin', note: 'It glows.', itemId: 'gin-jar', ...special }, { id: 'broth', name: 'Eel broth', price: { heron: 1 } }, { id: 'whisper', name: 'Whispered cure', ...special }],
      }];
      const m = await inTheMarket(ctx, { text: TEXT, more: { ...PEOPLE, shops, items: [{ id: 'gin-jar', name: 'Jar of gin', category: 'gear' }] } });
      const house = await m.h.place('hut', { name: HEALER.name, pack_entry_id: 'leech-house', pack_parent_id: 'market', pack_key: NUMBERS.healer });
      await moveOn(ctx, m.h, house, 1);
      const GIN = ['Marsh gin', 'marsh gin', 'It glows', 'leech-cellar', 'special', 'service:'];
      const eyes = async () => (await ctx.read('gm', (db) => loadBookRowEyes(db, house.id, 1)))!.map((e) => e.rowId);
      const gin = serviceRowId('leech-cellar', 'marsh gin');
      expect(await eyes(), `shut at the start (${ctx.side})`).toEqual([]);
      expect(leaksIn(await allOf(ctx, 'playerA', m), GIN), `no sign of it (${ctx.side})`).toEqual([]);
      await shows(ctx, m, gin, { place: house });
      expect(await eyes(), `open (${ctx.side})`).toEqual([gin]);
      // The page of the place holds no service line: #2264 and #2269 send the open ones.
      expect(leaksIn(await allOf(ctx, 'playerA', m), GIN), `not among the paragraphs (${ctx.side})`).toEqual([]);
      expect((await ctx.read('gm', (db) => loadLiveShows(db, m.h.campaign.id)))!, `nor on the list of what the pack no longer has (${ctx.side})`).toEqual([]);
      await hides(ctx, m, gin, { place: house });
      expect(await eyes(), `shut again (${ctx.side})`).toEqual([]);
      for (const line of [serviceRowId('leech-cellar', 'broth'), serviceRowId('leech-cellar', 'whisper'), serviceRowId('leech-cellar', 'no-such'), serviceRowId('no-such', 'marsh gin')]) {
        await expect(shows(ctx, m, line, { place: house }), `${line} (${ctx.side})`).rejects.toThrow("That row isn't in the book's text any more.");
      }
      await expect(shows(ctx, m, gin), `another place's line (${ctx.side})`).rejects.toThrow("That row isn't in the book's text any more.");
    },
  },
  {
    says: 'a place that becomes a town keeps what one group was shown for that group alone, until the GM opens the row for all; a hide shuts both',
    mirrors: mirrors('public.show_place_row, public.scene_place_rows'),
    async run(ctx) {
      const m = await inTheMarket(ctx, { text: TEXT, more: PEOPLE });
      const gate = await m.h.place('gate');
      await arrive(ctx, gate);
      const two = await apart(ctx, m.h);
      await moveOn(ctx, m.h, gate, two);
      await shows(ctx, m, 'posts', { place: gate });
      const POSTS = 'Two posts lean together.';
      const both = async () => [await told(ctx, 'playerA', m, gate), await told(ctx, 'playerB', m, gate)];
      expect(await both(), `one group's, at a place that is no town (${ctx.side})`).toEqual([[POSTS], []]);
      const [asIs] = await ctx.stored('places', { id: gate.id });
      await ctx.as('gm', setPlaceSafety, { campaignId: m.h.campaign.id, place: toPlace(asIs!, null), safety: 'safe' });
      expect(await both(), `a town now (${ctx.side})`).toEqual([[POSTS], []]);
      await shows(ctx, m, 'posts', { place: gate, group: two });
      expect(await both(), `opened for all, and read once (${ctx.side})`).toEqual([[POSTS], [POSTS]]);
      await hides(ctx, m, 'posts', { place: gate, group: two });
      expect(await both(), `shut for all (${ctx.side})`).toEqual([[], []]);
    },
  },
];
