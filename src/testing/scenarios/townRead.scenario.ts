// What a player reads of a town where each character goes about on their own (#2247; docs/specs/town.md, "What each player
// may read", L1 and L5): the open words of the place where their character is, what stays in What we know after it left, and
// nothing that says more exists. The leaks come first. The world: inTown.ts, over stiltMarket.ts, with a text and rules at
// the healer's house. Every name is invented.
import { expect } from 'vitest';
import { hideBookRow, showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { setRuleEye } from '../../modules/expedition/placeRules.ts';
import { playersTownOf, townRowsOf } from '../../modules/expedition/townForPlayers.ts';
import { everything } from './heron.ts';
import { endTrip, everyTownRead, go, leaveWithout } from './inTown.ts';
import { CELLAR, CHAPEL, eye, HEALER, inMarket, inTheMarket, keyEye, type Market, NUMBERS, SERVICES, SMITHY, TOWN, TRADER, wordsOf } from './stiltMarket.ts';
import type { PlaceHandle, Row } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in the migration of #2247 (…_town_2247_players_read.sql)`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/town-2247-players-read.test.ts' });

const LAMPS = 'Lamps hang from every stilt.';
const JARS = 'Jars of leeches line the wall.';
const HEARTH = 'The hearth is never cold.';
/** The town's own text, and its rules: one for players, and one that the pack keeps for the GM. */
const TEXT: Row[] = [{ id: 'lamps', p: LAMPS }, { id: 'smugglers', p: 'Smugglers sleep under the boards.' }];
const rule = (id: string, name: string, more: Row = {}): Row => ({ id, name, text: `${name}, told whole.`, ...more });
/** The healer's house: two open words to come, a hidden person, group, rule and paragraph; two rules of the place. */
const HOUSE: Row = {
  gm: {
    text: {
      blocks: [
        { id: 'jars', p: JARS },
        { id: 'trapdoor', p: 'A trapdoor is under the rug.' },
        { id: 'dame-leech', tap: { npc: 'leech' }, title: 'Dame Leech', box: [{ p: 'She waters the medicine.' }] },
        { id: 'grey-aprons', title: 'The Grey Aprons', group: true, box: [{ p: 'Four of them carry the sick.' }] },
        { id: 'slick-steps', title: 'Slick steps', box: [{ p: 'Haste here ends badly.' }] },
        { id: 'hearth', p: HEARTH },
      ],
    },
  },
  rules: [rule('house-hush', 'House hush'), rule('house-debt', 'House debt'), rule('house-count', 'House count', { gmOnly: true })],
};
const PEOPLE: Row = { npcs: [{ id: 'leech', name: 'Dame Leech', playerView: { description: 'A tall healer in grey.' } }] };
/** Every word and id of what stays shut at the healer's house. */
const SHUT = ['trapdoor', 'dame-leech', 'Dame Leech', 'tall healer', 'medicine', 'grey-aprons', 'Grey Aprons', 'carry the sick', 'slick-steps', 'Slick steps', 'Haste here', 'house-count', 'House count', 'Smugglers', 'smugglers'];

interface House {
  m: Market;
  house: PlaceHandle;
}
/** The party in the market, its expedition ended there; the healer's house has a page of its own, and nothing is shown. */
async function atTheHouse(ctx: ScenarioContext, options: Parameters<typeof inTheMarket>[1] = {}): Promise<House> {
  const locations = (options.locations ?? inMarket()).map((l) => (l.id === 'leech-house' ? { ...l, ...HOUSE } : l));
  const m = await inTheMarket(ctx, { text: TEXT, more: PEOPLE, ...options, locations });
  const house = await m.h.place('leech-house');
  await endTrip(ctx, m);
  return { m, house };
}

const row = (m: Market, place: PlaceHandle, rowId: string) => ({ campaignId: m.h.campaign.id, placeId: place.id, group: 1, rowId });
const show = (ctx: ScenarioContext, m: Market, place: PlaceHandle, rowId: string) => ctx.as('gm', showBookRow, row(m, place, rowId));
const hide = (ctx: ScenarioContext, m: Market, place: PlaceHandle, rowId: string) => ctx.as('gm', hideBookRow, row(m, place, rowId));

/** The first words of the rows a person reads of a place, in the order they come. */
async function told(ctx: ScenarioContext, who: Who, m: Market, place: PlaceHandle, asPlayer?: Who): Promise<string[]> {
  const reads = await everything(ctx, who, m.h, asPlayer);
  const { town, town_known } = await partsOf(ctx, who, m, asPlayer);
  const rows = [...reads.scene_place_rows, ...townRowsOf(town, town_known)];
  expect(new Set(rows.map((r) => `${String(r.group_number)} ${String(r.show_id)}`)).size, `each row once (${ctx.side})`).toBe(rows.length);
  return rows.filter((r) => r.place_id === place.id).map((r) => String((r.words as { blocks: Row[] }).blocks[0]!.p));
}
/** The two parts of the town as the one read sends them; each small read holds its own, the same. */
async function partsOf(ctx: ScenarioContext, who: Who, m: Market, asPlayer?: Who): Promise<{ town: Row | null; town_known: Row | null }> {
  return ctx.read(who, async (db) => {
    const campaign = m.h.campaign.id;
    const of = (data: unknown): Row => (data as { parts?: Row } | null)?.parts ?? {};
    const whole = of((await db.rpc('scene_for_players', { campaign, ...(asPlayer ? { as_player: ctx.who(asPlayer).userId } : {}) })).data);
    const parts = { town: (whole.town ?? null) as Row | null, town_known: (whole.town_known ?? null) as Row | null };
    expect(parts.town?.mark, `one mark in both (${who}, ${ctx.side})`).toEqual(parts.town_known?.mark);
    if (!asPlayer) {
      const [now, ways] = [of((await db.rpc('scene_now_for_players', { campaign })).data), of((await db.rpc('scene_ways_for_players', { campaign })).data)];
      expect([now.town ?? null, 'town_known' in now, ways.town_known ?? null, 'town' in ways], `each small read has its own part, as the whole read's (${who}, ${ctx.side})`).toEqual([parts.town, false, parts.town_known, false]);
    }
    return parts;
  });
}
/** Both parts, their marks left out: a mark is the campaign's own, so two campaigns never have the same. */
async function partOf(ctx: ScenarioContext, who: Who, m: Market, asPlayer?: Who): Promise<Row | null> {
  const { town, town_known } = await partsOf(ctx, who, m, asPlayer);
  if (!town || !town_known) return null;
  return Object.fromEntries(Object.entries({ ...town, ...town_known, rows: town.rows, left: town_known.rows }).filter(([name]) => name !== 'mark'));
}
const markFor = async (ctx: ScenarioContext, who: Who, m: Market) => (await partsOf(ctx, who, m)).town?.mark;
/** The town as a page draws it, the larger read's lists there too. */
const townOf = async (ctx: ScenarioContext, who: Who, m: Market, asPlayer?: Who) => {
  const { town, town_known } = await partsOf(ctx, who, m, asPlayer);
  const read = playersTownOf(town, town_known);
  return { ...read, where: read.where!, names: read.names! };
};
/** The rules a player reads at the place where a character of theirs is, by name. */
const rulesAt = async (ctx: ScenarioContext, who: Who, m: Market, actor: string) => (await townOf(ctx, who, m)).here.get(actor)?.rules.map((r) => r.name) ?? null;
/** All that a player's device can get: every read, the three of the Scene, the tables, and the log. */
const allOf = async (ctx: ScenarioContext, who: Who, m: Market): Promise<string> => {
  const small = await ctx.read(who, async (db) => {
    const campaign = m.h.campaign.id;
    return readText([(await db.rpc('scene_now_for_players', { campaign })).data, (await db.rpc('scene_ways_for_players', { campaign })).data, (await db.from('place_row_shows').select('*').eq('campaign_id', campaign)).data]);
  });
  return (await everyTownRead(ctx, who, m)) + (await everything(ctx, who, m.h)).all + (await logRead(ctx, who, m.h.campaign.id)).all + small;
};
const been = async (ctx: ScenarioContext, who: Who, m: Market) => (await everything(ctx, who, m.h)).visited_place_names.map((r) => String(r.place_name)).sort();
const undoMove = async (ctx: ScenarioContext, m: Market, id: string) => {
  const lines = await ctx.stored('events', { campaign_id: m.h.campaign.id, target_id: id, type: 'town.moveTo' });
  await ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: String(lines.find((l) => l.before === null)?.id) });
};

export const scenarios: Scenario[] = [
  {
    says: "at a place of the town, a player reads the paragraphs that are open there and the place's rules; no word, id, count or line tells of what is shut, and a player whose character is not there reads nothing of the place (L1)",
    mirrors: mirrors('public.scene_place_rows, private.scene_part_town'),
    async run(ctx) {
      const { m, house } = await atTheHouse(ctx);
      await eye(ctx, m, HEALER, true);
      await go(ctx, 'playerA', m, [m.h.wren], HEALER);
      expect(leaksIn(await allOf(ctx, 'playerA', m), ['Jars of', 'jars', HEARTH, 'hearth', 'House hush', 'house-hush', house.id, ...SHUT]), `there, with nothing open (${ctx.side})`).toEqual([]);

      await show(ctx, m, house, 'hearth');
      await show(ctx, m, house, 'jars');
      expect(await told(ctx, 'playerA', m, house), `the open ones, in the book's order (${ctx.side})`).toEqual([JARS, HEARTH]);
      const [first] = (await partOf(ctx, 'playerA', m))!.rows as Row[];
      expect(first, `one row, and its words alone (${ctx.side})`).toEqual({ group_number: 1, place_id: house.id, place_name: HEALER.name, show_id: expect.any(String), words: { blocks: [{ p: JARS }] } });
      const town = await townOf(ctx, 'playerA', m);
      expect(town.here.get(m.h.wren.id), `where Wren is (${ctx.side})`).toMatchObject({ placeId: house.id, rules: [{ name: 'House hush', placeName: HEALER.name }, { name: 'House debt' }] });
      expect(leaksIn(await allOf(ctx, 'playerA', m), SHUT), `the shut ones (${ctx.side})`).toEqual([]);

      const other = await allOf(ctx, 'playerB', m);
      expect(leaksIn(other, ['Jars of', 'jars', HEARTH, 'hearth', 'House hush', 'House debt', house.id, ...SHUT]), `the player in the town around it (${ctx.side})`).toEqual([]);
      expect(leaksIn(await allOf(ctx, 'outsider', m), ['Jars of', HEARTH, HEALER.name, ...SHUT]), `an outsider (${ctx.side})`).toEqual([]);
      expect(await partOf(ctx, 'outsider', m), `an outsider's town (${ctx.side})`).toBeNull();
    },
  },
  {
    says: 'a town with no shop, no service and no other place, and a town that hides them, give the same answer, byte for byte (L5)',
    mirrors: mirrors('private.scene_part_town'),
    async run(ctx) {
      const sent = async (options: Parameters<typeof inTheMarket>[1], key: boolean) => {
        const m = await inTheMarket(ctx, { text: TEXT, ...options });
        if (key) await keyEye(ctx, m, true);
        await endTrip(ctx, m);
        const text = JSON.stringify(await partOf(ctx, 'playerA', m));
        // The ids of two campaigns differ; everything else must not.
        return { m, text: [m.market.id, m.h.wren.id, m.h.ash.id].reduce((all, id, at) => all.replaceAll(id, `#${at}`), text) };
      };
      const none = await sent({ locations: [], maps: [] }, false);
      const hidden = await sent({}, false);
      expect(hidden.text, `everything hidden (${ctx.side})`).toBe(none.text);
      expect(JSON.parse(none.text), `the parts of later tickets are there, and empty (${ctx.side})`).toEqual({
        where: ['#1', '#2'].map((actor) => ({ actor_id: actor, town_id: '#0', town_name: null, entry_key: null, place_name: null, map_number: null })),
        // The name of the place where Wren stands comes with nothing open there (#2248).
        names: [], here: [{ actor_id: '#1', place_id: null, place_name: TOWN, rules: [] }], rows: [], left: [], shops: [], orders: [], rooms: [], arrival: [],
      });
      // With the key open: a town of one place, and the same with a hidden shop beside it.
      const chapel = inMarket().filter((l) => l.id === 'lamp-chapel');
      const plain = await sent({ locations: chapel, maps: [] }, true);
      const withShop = await sent({ locations: inMarket().filter((l) => ['lamp-chapel', 'tar-cellar'].includes(String(l.id))), maps: [] }, true);
      expect(withShop.text, `a hidden shop beside a named place (${ctx.side})`).toBe(plain.text);
      expect(plain.text, ctx.side).toContain(CHAPEL.name);
      const shops = playersTownOf(null, JSON.parse(withShop.text)).names!.get('#0')!.filter((n) => n.shop);
      expect(shops, `"You know of no shops here." (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'what a player read at a place stays with them after their character left it, among the places they were at; a row hidden again is gone, and so is the place when its name is shut',
    mirrors: mirrors('public.scene_place_rows, public.visited_place_names'),
    async run(ctx) {
      const { m, house } = await atTheHouse(ctx);
      await eye(ctx, m, HEALER, true);
      await show(ctx, m, house, 'jars');
      expect(await told(ctx, 'playerA', m, house), `before anyone goes there (${ctx.side})`).toEqual([]);
      await go(ctx, 'playerA', m, [m.h.wren], HEALER);
      await go(ctx, 'playerA', m, [m.h.wren], null);
      expect(await told(ctx, 'playerA', m, house), `back in the town (${ctx.side})`).toEqual([JARS]);
      expect(await been(ctx, 'playerA', m), ctx.side).toEqual([TOWN, HEALER.name]);
      expect(await been(ctx, 'playerB', m), `the other player (${ctx.side})`).toEqual([TOWN]);
      expect((await townOf(ctx, 'playerA', m)).here.get(m.h.wren.id), `the page they are on is the town's (${ctx.side})`).toEqual({ placeId: null, name: TOWN, rules: [] });

      await show(ctx, m, house, 'hearth');
      expect(await told(ctx, 'playerA', m, house), `opened later (${ctx.side})`).toEqual([JARS, HEARTH]);
      await hide(ctx, m, house, 'jars');
      expect(await told(ctx, 'playerA', m, house), `one hidden again (${ctx.side})`).toEqual([HEARTH]);
      await eye(ctx, m, HEALER, false);
      expect(leaksIn(await allOf(ctx, 'playerA', m), [HEARTH, 'hearth', HEALER.name, NUMBERS.healer, house.id]), `its name shut (${ctx.side})`).toEqual([]);
      expect(leaksIn(JSON.stringify(await partOf(ctx, 'playerA', m)), wordsOf(HEALER, NUMBERS.healer)), `the town's part (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: 'an Undo of the move takes the words of the place off the device that read them, and the place from the list of places they were at',
    mirrors: mirrors('private.town_places_known'),
    async run(ctx) {
      const { m, house } = await atTheHouse(ctx);
      await show(ctx, m, house, 'jars');
      const [move] = await go(ctx, 'gm', m, [m.h.wren], HEALER);
      expect(await told(ctx, 'playerA', m, house), `there, by the GM's move alone (${ctx.side})`).toEqual([JARS]);
      expect(await told(ctx, 'playerB', m, house), `the other player (${ctx.side})`).toEqual([]);
      await undoMove(ctx, m, move!);
      // The undone move's own row and its log line stay with the character's player (#2245): the pack's id of the place, no name.
      expect(leaksIn(await allOf(ctx, 'playerA', m), ['Jars of', 'jars', HEALER.name, NUMBERS.healer, house.id, 'House hush']), ctx.side).toEqual([]);
      expect(leaksIn(JSON.stringify(await partOf(ctx, 'playerA', m)), wordsOf(HEALER, NUMBERS.healer)), `the town's part (${ctx.side})`).toEqual([]);
      // The eye's own Undo, for one who is there.
      await go(ctx, 'gm', m, [m.h.wren], HEALER);
      const hearth = await show(ctx, m, house, 'hearth');
      expect(await told(ctx, 'playerA', m, house), ctx.side).toEqual([JARS, HEARTH]);
      await ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'place_row_shows', id: String(hearth) }, 'place.showRow') });
      expect(leaksIn(await allOf(ctx, 'playerA', m), [HEARTH, 'hearth']), `the show undone (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "the names of the town are the reader's own: a place the GM put their character at is named to them alone, a common shop to everyone, and a hidden place to nobody",
    mirrors: mirrors('private.scene_part_town, private.town_names_to'),
    async run(ctx) {
      const { m } = await atTheHouse(ctx, { services: SERVICES });
      await eye(ctx, m, SMITHY, true);
      await go(ctx, 'gm', m, [m.h.wren], CHAPEL);
      const names = async (who: Who, asPlayer?: Who) => (await townOf(ctx, who, m, asPlayer)).names.get(m.market.id)!.filter((n) => !n.common).map((n) => n.name);
      expect(await names('playerA'), `who was put there (${ctx.side})`).toEqual([CHAPEL.name, SMITHY.name]);
      expect(await names('playerB'), `the other (${ctx.side})`).toEqual([SMITHY.name]);
      expect((await townOf(ctx, 'playerB', m)).names.get(m.market.id)!.map((n) => n.key), `a common shop (${ctx.side})`).toContain(TRADER.key);
      expect((await townOf(ctx, 'playerB', m)).where.get(m.h.wren.id), `Wren, to the other (${ctx.side})`).toEqual({ townId: m.market.id, townName: null, at: null });
      expect(leaksIn(JSON.stringify(await partOf(ctx, 'playerB', m)), [...wordsOf(CHAPEL, NUMBERS.chapel), ...wordsOf(CELLAR, NUMBERS.cellar)]), ctx.side).toEqual([]);
    },
  },
  {
    says: "an inn says that it has lodgings only to one who reads its name by its own eye, or whose character the GM put there; a shut one gives no `lodging` at all, and a town without an inn the same answer (L2, L5)",
    mirrors: { rule: 'private.town_names_in in the migration of #2256 (…_town_2256_inn_named.sql)', test: 'supabase/tests/town-scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const { m } = await atTheHouse(ctx, { services: SERVICES });
      const rowsFor = async (who: Who) => (await partOf(ctx, who, m))!.names as Row[];
      const saying = async (who: Who) => (await rowsFor(who)).filter((n) => 'lodging' in n).map((n) => [n.name, n.lodging]);
      const read = async (who: Who) => JSON.stringify(await partOf(ctx, who, m));

      // Shut: no row of the inn, and the word is in no part of the town. The same with another place open, and with the key.
      expect(await read('playerA'), `every eye shut (${ctx.side})`).not.toContain('lodging');
      await eye(ctx, m, SMITHY, true);
      expect(await read('playerA'), `another place open (${ctx.side})`).not.toContain('lodging');
      await keyEye(ctx, m, true);
      expect((await rowsFor('playerA')).map((n) => n.name), `the key names it (${ctx.side})`).toContain(HEALER.name);
      expect(await read('playerA'), `named by the key alone (${ctx.side})`).not.toContain('lodging');
      await keyEye(ctx, m, false);

      // Put there by the GM: told to that character's player alone.
      await go(ctx, 'gm', m, [m.h.wren], HEALER);
      expect(await saying('playerA'), `who is there (${ctx.side})`).toEqual([[HEALER.name, true]]);
      expect(await read('playerB'), `the other player (${ctx.side})`).not.toContain('lodging');

      // Its own eye: told to both, and no other row has the key. Shut again, it is gone.
      await eye(ctx, m, HEALER, true);
      for (const who of ['playerA', 'playerB'] as const) expect(await saying(who), `its eye open, ${who} (${ctx.side})`).toEqual([[HEALER.name, true]]);
      await eye(ctx, m, HEALER, false);
      expect(await read('playerB'), `its eye shut again (${ctx.side})`).not.toContain('lodging');
      expect(await ctx.read('outsider', async (db) => JSON.stringify((await db.rpc('scene_for_players', { campaign: m.h.campaign.id })).data)), `an outsider (${ctx.side})`).not.toContain('lodging');
    },
  },
  {
    says: 'a town with a hidden inn and a town with none give a player the same names, byte for byte (L5)',
    mirrors: { rule: 'private.town_names_in in the migration of #2256 (…_town_2256_inn_named.sql)', test: 'supabase/tests/town-scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const answer = async (locations: Row[]) => {
        const m = await inTheMarket(ctx, { locations, maps: [], services: SERVICES });
        await endTrip(ctx, m);
        await eye(ctx, m, CHAPEL, true);
        const names = (await partOf(ctx, 'playerA', m))!.names as Row[];
        return JSON.stringify(names).replaceAll(m.market.id, 'the town');
      };
      const chapel = inMarket().filter((l) => l.id === 'lamp-chapel');
      const none = await answer(chapel);
      expect(none, `the chapel is there (${ctx.side})`).toContain(CHAPEL.name);
      expect(await answer([...chapel, ...inMarket().filter((l) => l.id === 'leech-house')]), ctx.side).toBe(none);
    },
  },
  {
    says: "the GM who reads as a player gets that player's town, not less and not more; and a player who names another player gets nothing",
    mirrors: mirrors('public.scene_for_players, private.scene_part_town'),
    async run(ctx) {
      const { m, house } = await atTheHouse(ctx);
      await show(ctx, m, house, 'jars');
      await show(ctx, m, m.market, 'lamps');
      await go(ctx, 'gm', m, [m.h.wren], HEALER);
      for (const player of ['playerA', 'playerB'] as const) {
        expect(await partOf(ctx, 'gm', m, player), `the town of ${player} (${ctx.side})`).toEqual(await partOf(ctx, player, m));
        const [gm, own] = [await everything(ctx, 'gm', m.h, player), await everything(ctx, player, m.h)];
        for (const read of ['scene_place_rows', 'visited_place_names', 'place_rules_for_players'] as const) expect(gm[read], `${read} of ${player} (${ctx.side})`).toEqual(own[read]);
      }
      expect(await partOf(ctx, 'playerB', m, 'playerA'), `one player as another (${ctx.side})`).toBeNull();
      expect((await everything(ctx, 'playerB', m.h, 'playerA')).scene_place_rows, `its rows (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "the mark of the town tells a page to drop what it kept, whenever something of it is not the player's to read any more; and it stays as it is when the change is one that the player may not know",
    mirrors: mirrors('private.town_mark'),
    async run(ctx) {
      const { m, house } = await atTheHouse(ctx);
      await eye(ctx, m, HEALER, true);
      await show(ctx, m, m.market, 'lamps');
      await show(ctx, m, house, 'jars');
      await go(ctx, 'gm', m, [m.h.wren], HEALER);
      const a = await markFor(ctx, 'playerA', m);
      expect(a, `a mark (${ctx.side})`).toEqual(expect.any(String));
      const b = await markFor(ctx, 'playerB', m);
      expect(b, `each player's is their own (${ctx.side})`).not.toBe(a);

      // Changes at a place that Player B never was at, in the order: a row opened, one hidden, a rule shut, a move there.
      await show(ctx, m, house, 'hearth');
      await hide(ctx, m, house, 'hearth');
      await ctx.as('gm', setRuleEye, { campaignId: m.h.campaign.id, packId: m.h.packId, entryId: 'leech-house', ruleId: 'house-debt', open: false });
      const [second] = await go(ctx, 'gm', m, [m.h.wren], CHAPEL);
      expect(await markFor(ctx, 'playerB', m), `nothing that B may know (${ctx.side})`).toBe(b);

      // What Player A may read: each of these is another mark.
      const seen = [a, await markFor(ctx, 'playerA', m)];
      const next = async (what: string) => {
        const now = await markFor(ctx, 'playerA', m);
        expect(now, `${what} (${ctx.side})`).not.toBe(seen.at(-1));
        seen.push(now);
      };
      expect(seen[1], `Wren's own move (${ctx.side})`).not.toBe(a);
      await hide(ctx, m, house, 'jars');
      await next('a row of a place Wren left, hidden');
      await eye(ctx, m, HEALER, false);
      await next('its name, shut');
      await hide(ctx, m, m.market, 'lamps');
      await next("the town's own row, hidden");
      await undoMove(ctx, m, second!);
      await next("Wren's last move, undone");
      await keyEye(ctx, m, true);
      await next("the map's key, opened");
    },
  },
  {
    says: "a rule of the place whose eye the GM shuts is gone from the town's part, and the town's own rules come with a place in it",
    mirrors: mirrors('private.rules_of_place'),
    async run(ctx) {
      const { m, house } = await atTheHouse(ctx);
      await show(ctx, m, house, 'jars');
      await go(ctx, 'gm', m, [m.h.wren], HEALER);
      expect(await rulesAt(ctx, 'playerA', m, m.h.wren.id), ctx.side).toEqual(['House hush', 'House debt']);
      await ctx.as('gm', setRuleEye, { campaignId: m.h.campaign.id, packId: m.h.packId, entryId: 'leech-house', ruleId: 'house-debt', open: false });
      expect(await rulesAt(ctx, 'playerA', m, m.h.wren.id), `one shut (${ctx.side})`).toEqual(['House hush']);
      expect(leaksIn(await allOf(ctx, 'playerA', m), ['house-debt', 'House debt', 'house-count', 'House count']), ctx.side).toEqual([]);
    },
  },
  {
    says: 'one who stays in the town while the party is away reads the open words of the town and of the place where they are, and one who travels reads nothing of what that one found there',
    mirrors: mirrors('private.town_places_known, private.stays_behind'),
    async run(ctx) {
      const { m, house } = await atTheHouse(ctx);
      await show(ctx, m, m.market, 'lamps');
      await show(ctx, m, house, 'jars');
      await go(ctx, 'gm', m, [m.h.ash], HEALER);
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      expect([await told(ctx, 'playerB', m, m.market), await told(ctx, 'playerB', m, house)], `the one who stays (${ctx.side})`).toEqual([[LAMPS], [JARS]]);
      expect((await townOf(ctx, 'playerB', m)).here.get(m.h.ash.id)?.placeId, ctx.side).toBe(house.id);
      // Its name: the stand-in shows each member the raw visits, so the id is the real database's own test (#2245).
      expect(leaksIn(await allOf(ctx, 'playerB', m), ['The Eel Hut']), `where the party went (${ctx.side})`).toEqual([]);
      expect(await told(ctx, 'playerA', m, m.market), `one who travels keeps the town's (${ctx.side})`).toEqual([LAMPS]);
      expect(leaksIn(await allOf(ctx, 'playerA', m), ['Jars of', 'jars', ...wordsOf(HEALER, NUMBERS.healer), house.id]), ctx.side).toEqual([]);
      expect((await townOf(ctx, 'playerA', m)).where.size, `in no town (${ctx.side})`).toBe(0);
    },
  },
];
