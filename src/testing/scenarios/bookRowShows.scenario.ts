// What the GM has shown of a place's own book text (M1 of the Scene build, #1657; docs/specs/scene-build.md, SB3; hard
// rule 5). The first scenario is the leak: a player reads the Scene, the store and the log, and finds no unshown word
// and no sign that other rows exist, and a player of the other group finds nothing of this group's. The rest: what each
// kind of row gives (the case table, src/testing/bookRowCases.ts), words kept past a pack update, the record a hide
// leaves and an Undo takes back, a place in a town, a group made from another, and an Undo of a move. The pack is
// imported by the GM through the app; every name is invented.
import { expect } from 'vitest';
import { chooseGroup, joinUp } from '../../modules/expedition/groupPlay.ts';
import { hideBookRow, loadBookRowEyes, loadShownBookRows, showBookRow, type BookRowInput, type ShownBookPlace } from '../../modules/expedition/bookRowShows.ts';
import { toPlace } from '../../modules/expedition/placePlay.ts';
import { showTownPlace } from '../../modules/expedition/townPlaces.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import type { RuleBlock } from '../../modules/library/ruleText.ts';
import { BOOK_ROW_BLOCKS, BOOK_ROW_CASES, BOOK_ROW_CREATURES, BOOK_ROW_HAZARDS, BOOK_ROW_PEOPLE, BOOK_ROW_TABLES } from '../bookRowCases.ts';
import type { CampaignHandle, CharacterHandle, PlaceHandle, Row } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226021542_m1_1657_place_rows_shown.sql';
const PERSON_BOX = 'supabase/migrations/20261226021621_scene_2058_person_box.sql';
const TABLE_TITLES = 'supabase/migrations/20261226021635_scene_2092_table_titles.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m1-1657-place-rows-shown.test.ts' });

/** The invented pack: the mill whose text is `blocks`, its people, and a town with a place in it. */
function millPack(blocks: Row[], npcs: Row[] = BOOK_ROW_PEOPLE, hazards: Row[] = BOOK_ROW_HAZARDS): ReadPack {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { id: 'heronmere-mill', name: 'The Heronmere Mill', version: '1.0.0', kind: 'adventure' },
      tables: BOOK_ROW_TABLES,
      npcs,
      statBlocks: BOOK_ROW_CREATURES,
      locations: [
        { id: 'mill', name: 'The Heron Mill', type: 'location', hazards: hazards.filter((h) => blocks.some((b) => b.id === h.row)), gm: { text: { blocks } } },
        { id: 'fenwick', name: 'Fenwick', type: 'settlement' },
        { id: 'chapel', name: 'The Lantern Chapel', type: 'location', parentId: 'fenwick', public: true, gm: { text: { blocks: [{ id: 'glass', p: 'Candles in green glass.' }] } } },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

const TEXT: Row[] = [
  { id: 'arrive', aloud: true, p: 'Rain drums on a slate roof.' },
  { id: 'wheel', p: 'The wheel turns against the stream.' },
  { id: 'cellar', p: 'A drowned bell rings below.' },
];
/** What no player may read before it is shown: each row's words, each row's id, and the pack's own id of the place. */
const UNSHOWN = ['Rain drums', 'wheel turns', 'drowned bell', '"arrive"', '"wheel"', '"cellar"'];

interface Mill {
  campaign: CampaignHandle;
  packId: string;
  mill: PlaceHandle;
  wren: CharacterHandle;
  ash: CharacterHandle;
  row(rowId: string, more?: Partial<BookRowInput>): BookRowInput;
}

/** A campaign with the pack, Wren (Player A's) and Ash (Player B's), and the party at the mill. */
async function atTheMill(ctx: ScenarioContext, blocks: Row[] = TEXT, visited = true, npcs: Row[] = BOOK_ROW_PEOPLE): Promise<Mill> {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const packId = await ctx.as('gm', importPack, { pack: millPack(blocks, npcs) });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const mill = await ctx.build.place(campaign, { name: 'The Heron Mill', pack_id: packId, pack_entry_id: 'mill' });
  if (visited) await ctx.build.visit(mill);
  return { campaign, packId, mill, wren, ash, row: (rowId, more) => ({ campaignId: campaign.id, placeId: mill.id, group: 1, rowId, ...more }) };
}

const reads = (ctx: ScenarioContext, who: Who, m: Mill, asPlayer?: Who) => ctx.read(who, (db) => loadShownBookRows(db, m.campaign.id, asPlayer && ctx.who(asPlayer).userId));
/** The words of every row a read holds, in its order. */
const words = (places: ShownBookPlace[] | null) => (places ?? []).flatMap((p) => p.rows.map((r) => ('text' in r.block ? r.block.text : r.block)));
/** Everything a player's device can get of the rows: the read as sent, the store asked directly, and the whole log. */
async function everything(ctx: ScenarioContext, who: Who, m: Mill): Promise<{ scene: unknown; store: unknown; all: string }> {
  const raw = await ctx.read(who, async (db) => ({
    scene: (await db.rpc('scene_place_rows', { campaign: m.campaign.id })).data,
    store: (await db.from('place_row_shows').select('*').eq('campaign_id', m.campaign.id)).data,
  }));
  return { ...raw, all: readText(raw) + (await logRead(ctx, who, m.campaign.id)).all };
}
const recordOf = async (ctx: ScenarioContext, m: Mill, rowId: string) => ctx.stored('place_row_shows', { campaign_id: m.campaign.id, row_id: rowId });
const lineOf = (ctx: ScenarioContext, m: Mill, id: unknown, type: string) => newestLine(ctx, { campaignId: m.campaign.id, table: 'place_row_shows', id: String(id) }, type);
const whoOf = (c: CharacterHandle) => ({ id: c.id, campaignId: c.campaignId, ownerUserId: c.ownerId });

export const scenarios: Scenario[] = [
  {
    says: 'a player reads only the rows shown to their own group, and nothing they can read (the Scene, the store, the log) holds an unshown word, a row id or a sign that other rows exist',
    mirrors: mirrors('public.scene_place_rows, the policies of public.place_row_shows'),
    async run(ctx) {
      const m = await atTheMill(ctx);
      const other = await ctx.as('playerB', chooseGroup, { character: whoOf(m.ash), group: null });
      await ctx.build.visit(m.mill, { group_number: other });

      // Nothing shown: nothing read, not even that the place has rows.
      for (const who of ['playerA', 'playerB'] as const) {
        const before = await everything(ctx, who, m);
        expect(before.scene, `${who} reads no place with nothing shown (${ctx.side})`).toEqual([]);
        expect(leaksIn(before.all, UNSHOWN), `${who} before any show (${ctx.side})`).toEqual([]);
      }

      // The wheel to the party, the arrival shown and hidden, the cellar shown and undone.
      const wheel = await ctx.as('gm', showBookRow, m.row('wheel'));
      await ctx.as('gm', showBookRow, m.row('arrive'));
      await ctx.as('gm', hideBookRow, m.row('arrive'));
      const cellar = await ctx.as('gm', showBookRow, m.row('cellar'));
      await ctx.undo('gm', { campaignId: m.campaign.id, eventId: await lineOf(ctx, m, cellar, 'place.showRow') });

      const a = await everything(ctx, 'playerA', m);
      expect(a.scene, `the read sends the group, the place's name, the show and the words, nothing more (${ctx.side})`).toEqual([
        { group_number: 1, place_id: m.mill.id, place_name: 'The Heron Mill', show_id: wheel, words: { blocks: [{ p: 'The wheel turns against the stream.' }] } },
      ]);
      expect(a.store, `Player A reads no row of the store (${ctx.side})`).toEqual([]);
      expect(leaksIn(a.all, UNSHOWN), `Player A holds the shown words alone (${ctx.side})`).toEqual(['wheel turns']);
      const b = await everything(ctx, 'playerB', m);
      expect([b.scene, b.store], `Player B, in the other group, reads nothing of it (${ctx.side})`).toEqual([[], []]);
      expect(leaksIn(b.all, UNSHOWN), `Player B's reads (${ctx.side})`).toEqual([]);
      for (const who of ['playerA', 'playerB'] as const) {
        expect((await logRead(ctx, who, m.campaign.id)).events.filter((e) => e.targetTable === 'place_row_shows' || /Row$/.test(e.type)), `${who} reads no log line of a show or a hide (${ctx.side})`).toEqual([]);
      }

      // The GM's view as a player is that player's; a player asking for another's reads no more than their own.
      expect(words(await reads(ctx, 'gm', m, 'playerA')), `the GM's view as Player A (${ctx.side})`).toEqual(['The wheel turns against the stream.']);
      expect(words(await reads(ctx, 'gm', m, 'playerB')), `the GM's view as Player B (${ctx.side})`).toEqual([]);
      expect(leaksIn(readText(await reads(ctx, 'playerB', m, 'playerA')), UNSHOWN), `Player B asking as Player A (${ctx.side})`).toEqual([]);
      expect(words(await reads(ctx, 'outsider', m)), `someone outside the campaign (${ctx.side})`).toEqual([]);
      const gm = await logRead(ctx, 'gm', m.campaign.id);
      expect(gm.events.filter((e) => e.type === 'place.showRow').length, `the GM reads the lines (${ctx.side})`).toBeGreaterThanOrEqual(3);

      // A player shows and hides nothing.
      await ctx.refused('playerA', showBookRow, m.row('cellar'));
      await ctx.refused('playerA', hideBookRow, m.row('wheel'));
      expect(await ctx.read('gm', (db) => loadBookRowEyes(db, m.mill.id, 1)), `the GM's eyes (${ctx.side})`).toEqual([{ showId: wheel, rowId: 'wheel', tableRow: null }]);
    },
  },
  {
    says: "each kind of row gives the players its own words alone (a creature's without the stat line, a table's one tapped row), a person's box the name and the pack's words for players instead of its own, and what players never see is refused",
    mirrors: { ...mirrors('private.book_block'), rule: `${mirrors('private.book_block').rule}; private.place_row_words in ${TABLE_TITLES}; private.person_for_players in ${PERSON_BOX}` },
    async run(ctx) {
      const m = await atTheMill(ctx, BOOK_ROW_BLOCKS);
      const shown: { showId: string; block: RuleBlock; aloud: boolean; named?: true }[] = [];
      for (const c of BOOK_ROW_CASES) {
        const input = m.row(c.rowId, c.tableRow === undefined ? {} : { tableRow: c.tableRow });
        if (c.refused !== undefined) {
          await expect(ctx.as('gm', showBookRow, input), `${c.what} (${ctx.side})`).rejects.toThrow(c.refused);
          continue;
        }
        const showId = await ctx.as('gm', showBookRow, input);
        shown.push({ showId: showId!, block: c.reads!, aloud: c.aloud === true, ...(c.named ? { named: true } : {}) });
        const row = (await reads(ctx, 'playerA', m))?.[0]?.rows.find((r) => r.showId === showId);
        expect(row, `${c.what} (${ctx.side})`).toEqual({ showId, block: c.reads, aloud: c.aloud === true, ...(c.named ? { named: true } : {}) });
        const [stored] = await ctx.stored('place_row_shows', { id: showId });
        expect((stored!.words as { blocks: Row[] }).blocks[0]!.named, `${c.what}: the title marked as a name (${ctx.side})`).toBe(c.named);
      }
      // All of them, in the book's order (the table's), and none of what the cases hide.
      expect((await reads(ctx, 'playerA', m))?.[0]?.rows, `the book's order (${ctx.side})`).toEqual(shown);
      const all = (await everything(ctx, 'playerA', m)).all;
      expect(leaksIn(all, BOOK_ROW_CASES.flatMap((c) => c.hidden ?? [])), `nothing a case hides is read (${ctx.side})`).toEqual([]);
      const kept = readText((await ctx.stored('place_row_shows', { campaign_id: m.campaign.id })).map((r) => r.words));
      expect(leaksIn(kept, BOOK_ROW_CASES.flatMap((c) => c.hidden ?? [])), `nor kept in the store's words (${ctx.side})`).toEqual([]);
    },
  },
  {
    // Purpose: a player can't tell which row is a trap. The words kept for a box (its mark too) are the same with and
    // without a hazard that points at it.
    says: "the words sent for a trap's row are the same as with no trap on it",
    mirrors: { ...mirrors('private.place_row_words'), rule: `private.place_row_words in ${TABLE_TITLES}` },
    async run(ctx) {
      const trapped = BOOK_ROW_HAZARDS.map((h) => h.row);
      const blocks = BOOK_ROW_BLOCKS.filter((b) => trapped.includes(String(b.id)));
      const m = await atTheMill(ctx, blocks);
      const shown = async () => {
        const kept: unknown[] = [];
        for (const rowId of trapped) {
          const [stored] = await ctx.stored('place_row_shows', { id: await ctx.as('gm', showBookRow, m.row(rowId)) });
          kept.push(stored!.words);
          await ctx.as('gm', hideBookRow, m.row(rowId));
        }
        return kept;
      };
      const withTraps = await shown();
      expect(withTraps, `each trap's row is shown (${ctx.side})`).toHaveLength(4);
      await ctx.as('gm', updatePack, { packId: m.packId, ownerUserId: ctx.who('gm').userId, pack: millPack(blocks, BOOK_ROW_PEOPLE, []) });
      expect(await shown(), `the same words with no trap (${ctx.side})`).toEqual(withTraps);
    },
  },
  {
    says: 'a shown row keeps its words when the pack changes, a row the pack no longer has too; hidden and shown again it takes the new words, in the new order',
    mirrors: mirrors('public.show_place_row, public.scene_place_rows'),
    async run(ctx) {
      const m = await atTheMill(ctx);
      for (const id of ['arrive', 'wheel', 'cellar']) await ctx.as('gm', showBookRow, m.row(id));
      expect(words(await reads(ctx, 'playerA', m)), `as shown (${ctx.side})`).toEqual(['Rain drums on a slate roof.', 'The wheel turns against the stream.', 'A drowned bell rings below.']);
      // The pack's next version: the wheel comes first with new words, and the cellar's row is gone.
      await ctx.as('gm', updatePack, { packId: m.packId, ownerUserId: ctx.who('gm').userId, pack: millPack([{ id: 'wheel', p: 'The wheel is still.' }, { id: 'arrive', p: 'The rain has stopped.' }]) });
      expect(words(await reads(ctx, 'playerA', m)), `the same words, in the book's order now (${ctx.side})`).toEqual(['The wheel turns against the stream.', 'Rain drums on a slate roof.', 'A drowned bell rings below.']);
      // A second Show while it is shown changes nothing.
      const again = await ctx.as('gm', showBookRow, m.row('wheel'));
      expect(words(await reads(ctx, 'playerA', m))[0], `shown twice (${ctx.side})`).toBe('The wheel turns against the stream.');
      await ctx.as('gm', hideBookRow, m.row('wheel'));
      expect(await ctx.as('gm', showBookRow, m.row('wheel')), `the same record (${ctx.side})`).toBe(again);
      expect(words(await reads(ctx, 'playerA', m))[0], `hidden and shown again (${ctx.side})`).toBe('The wheel is still.');
      // The row the pack no longer has can be hidden, and then not shown again.
      await ctx.as('gm', hideBookRow, m.row('cellar'));
      await expect(ctx.as('gm', showBookRow, m.row('cellar'))).rejects.toThrow("That row isn't in the book's text any more.");
    },
  },
  {
    says: "a person's shown box keeps the name and the words for players it was shown with when the pack changes; hidden and shown again it takes the pack's new ones, and the GM's lines in the log never quote the box",
    mirrors: { ...mirrors('public.show_place_row'), rule: `private.person_for_players in ${PERSON_BOX}` },
    async run(ctx) {
      const box: Row[] = [{ id: 'keeper', title: 'Ivo, who drowned the miller', tap: { npc: 'npc-ivo' }, box: [{ p: 'Ivo drowned the miller.' }] }];
      const ivo = (name: string, description: string): Row[] => [{ id: 'npc-ivo', name, playerView: { description } }];
      const read = (title: string, text: string) => [{ kind: 'box', title, blocks: [{ kind: 'p', text }] }];
      const m = await atTheMill(ctx, box, true, ivo('Ivo', 'A man with floured hands.'));
      await ctx.as('gm', showBookRow, m.row('keeper'));
      expect(words(await reads(ctx, 'playerA', m)), `as shown (${ctx.side})`).toEqual(read('Ivo', 'A man with floured hands.'));
      await ctx.as('gm', updatePack, { packId: m.packId, ownerUserId: ctx.who('gm').userId, pack: millPack(box, ivo('Ivo Mill', 'A man with wet hands.')) });
      expect(words(await reads(ctx, 'playerA', m)), `after the pack's update (${ctx.side})`).toEqual(read('Ivo', 'A man with floured hands.'));
      await ctx.as('gm', hideBookRow, m.row('keeper'));
      expect(words(await reads(ctx, 'playerA', m)), `hidden (${ctx.side})`).toEqual([]);
      await ctx.as('gm', showBookRow, m.row('keeper'));
      expect(words(await reads(ctx, 'playerA', m)), `shown again (${ctx.side})`).toEqual(read('Ivo Mill', 'A man with wet hands.'));
      expect(leaksIn((await logRead(ctx, 'gm', m.campaign.id)).all, ['drowned the miller']), `the log of the shows (${ctx.side})`).toEqual([]);
    },
  },
  {
    // Purpose: a pack that gains a title for players changes no row already shown; hidden and shown again, the row has it.
    says: "a table's shown row keeps the title it was shown with when the pack's update writes one for players; hidden and shown again it takes that one",
    mirrors: { ...mirrors('public.show_place_row'), rule: `private.place_row_words in ${TABLE_TITLES}` },
    async run(ctx) {
      const pegs = (more: Row = {}): Row[] => [{ id: 'pegs', table: { title: 'What the drowned warden stole', ...more, columns: ['d4', 'Thing'], rows: [['1-4', 'A wet cloak']] } }];
      const read = (title: string) => [{ kind: 'table', title, die: null, columns: ['Thing'], rows: [['A wet cloak']] }];
      const m = await atTheMill(ctx, pegs());
      const row = m.row('pegs', { tableRow: 0 });
      await ctx.as('gm', showBookRow, row);
      expect(words(await reads(ctx, 'playerA', m)), `the printed title, as the pack wrote no other (${ctx.side})`).toEqual(read('What the drowned warden stole'));
      await ctx.as('gm', updatePack, { packId: m.packId, ownerUserId: ctx.who('gm').userId, pack: millPack(pegs({ playerView: { title: 'In the cloakroom' } })) });
      expect(words(await reads(ctx, 'playerA', m)), `after the pack's update (${ctx.side})`).toEqual(read('What the drowned warden stole'));
      await ctx.as('gm', hideBookRow, row);
      await ctx.as('gm', showBookRow, row);
      expect(words(await reads(ctx, 'playerA', m)), `hidden and shown again (${ctx.side})`).toEqual(read('In the cloakroom'));
    },
  },
  {
    // Purpose: a place's text may name a table of another pack of the campaign; its name for players is that pack's to write.
    says: "a table of another attached pack, named by id, gives its row under that pack's name for players",
    mirrors: { ...mirrors('private.place_row_words'), rule: `private.place_row_words in ${TABLE_TITLES}` },
    async run(ctx) {
      const m = await atTheMill(ctx, [{ id: 'far', tableRef: 'weir-thefts' }]);
      const weir = readPackJson(
        JSON.stringify({
          format: 'tabletop-pack',
          formatVersion: 2,
          meta: { id: 'the-weir', name: 'The Weir', version: '1.0.0', kind: 'adventure' },
          tables: [{ id: 'weir-thefts', name: 'What the false miller stole', playerView: { name: 'At the weir' }, die: 'd4', rows: [{ min: 1, max: 4, result: 'A wet cloak' }] }],
        }),
      );
      if (!weir.ok) throw new Error(weir.message);
      await ctx.as('gm', attachPack, { campaignId: m.campaign.id, packId: await ctx.as('gm', importPack, { pack: weir.pack }) });
      await ctx.as('gm', showBookRow, m.row('far', { tableRow: 0 }));
      expect(words(await reads(ctx, 'playerA', m)), `the other pack's name for players (${ctx.side})`).toEqual([{ kind: 'table', title: 'At the weir', die: null, columns: [], rows: [['A wet cloak']] }]);
      expect(leaksIn((await everything(ctx, 'playerA', m)).all, ['false miller']), `never the printed one (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "a hide keeps the record of the show, an Undo of the show marks it undone, and each can be told from the other",
    mirrors: mirrors('public.place_row_shows, public.show_place_row'),
    async run(ctx) {
      const m = await atTheMill(ctx);
      // Hiding what was never shown answers nothing and writes nothing.
      expect(await ctx.as('gm', hideBookRow, m.row('wheel')), `a hide of a row never shown (${ctx.side})`).toBeNull();
      const wheel = await ctx.as('gm', showBookRow, m.row('wheel'));
      await ctx.as('gm', hideBookRow, m.row('wheel'));
      expect(await recordOf(ctx, m, 'wheel'), `hidden: once shown, still on record (${ctx.side})`).toMatchObject([{ id: wheel, shown: false, undone: false }]);
      await ctx.undo('gm', { campaignId: m.campaign.id, eventId: await lineOf(ctx, m, wheel, 'place.hideRow') });
      expect(words(await reads(ctx, 'playerA', m)), `the hide undone: read again (${ctx.side})`).toEqual(['The wheel turns against the stream.']);

      const cellar = await ctx.as('gm', showBookRow, m.row('cellar'));
      await ctx.undo('gm', { campaignId: m.campaign.id, eventId: await lineOf(ctx, m, cellar, 'place.showRow') });
      expect(await recordOf(ctx, m, 'cellar'), `undone: never shown (${ctx.side})`).toMatchObject([{ id: cellar, undone: true }]);
      // Shown again after the Undo: a new record.
      expect(await ctx.as('gm', showBookRow, m.row('cellar')), `a new record (${ctx.side})`).not.toBe(cellar);
      expect(await recordOf(ctx, m, 'cellar')).toHaveLength(2);
    },
  },
  {
    says: "a row is shown only at a place the group has been to; at a place in a town it can be opened before, and it waits for the group to come to that place, though the place is named (twn-55, #2244); a pack's public mark shows nothing",
    mirrors: mirrors('public.show_place_row, public.scene_place_rows'),
    async run(ctx) {
      const m = await atTheMill(ctx, TEXT, false);
      await expect(ctx.as('gm', showBookRow, m.row('wheel')), `a place never visited (${ctx.side})`).rejects.toThrow("That group hasn't been there.");
      const town = await ctx.build.place(m.campaign, { name: 'Fenwick', pack_id: m.packId, pack_entry_id: 'fenwick', safety: 'safe', town: { 'place:chapel': { name: 'The Lantern Chapel', kind: 'other', shown: false, open: true } } });
      await ctx.build.visit(town);
      const chapel = await ctx.build.place(m.campaign, { name: 'The Lantern Chapel', pack_id: m.packId, pack_entry_id: 'chapel', pack_parent_id: 'fenwick' });
      const glass: BookRowInput = { campaignId: m.campaign.id, placeId: chapel.id, group: 1, rowId: 'glass' };
      expect(leaksIn((await everything(ctx, 'playerA', m)).all, ['Candles', 'Lantern Chapel']), `the public mark opens no row (${ctx.side})`).toEqual([]);
      await ctx.as('gm', showBookRow, glass);
      expect(await reads(ctx, 'playerA', m), `the place is not shown in the town yet (${ctx.side})`).toEqual([]);
      const [row] = await ctx.stored('places', { id: town.id });
      await ctx.as('gm', showTownPlace, { campaignId: m.campaign.id, place: toPlace(row!, null), entry: { key: 'place:chapel', name: 'The Lantern Chapel', group: 'other' }, shown: true });
      expect(await reads(ctx, 'playerA', m), `the place is named, and the group is in the town (${ctx.side})`).toEqual([]);
      await ctx.build.visit(chapel);
      expect(words(await reads(ctx, 'playerA', m)), `once the group is there (${ctx.side})`).toEqual(['Candles in green glass.']);
    },
  },
  {
    says: 'a group made from another starts with what that group was shown, and with nothing an earlier group of its number was shown',
    mirrors: mirrors('private.carry_place_rows'),
    async run(ctx) {
      const m = await atTheMill(ctx);
      await ctx.as('gm', showBookRow, m.row('wheel'));
      await ctx.as('gm', showBookRow, m.row('arrive'));
      await ctx.as('gm', hideBookRow, m.row('arrive'));
      const two = await ctx.as('playerB', chooseGroup, { character: whoOf(m.ash), group: null });
      await ctx.build.visit(m.mill, { group_number: two });
      const own = async (who: Who) => words(await reads(ctx, who, m));
      expect(await own('playerB'), `Ash's new group (${ctx.side})`).toEqual(['The wheel turns against the stream.']);
      expect((await recordOf(ctx, m, 'arrive')).map((r) => [r.group_number, r.shown]).sort(), `what was once shown comes along (${ctx.side})`).toEqual([[1, false], [two, false]]);
      // From here each group's eyes are its own.
      await ctx.as('gm', showBookRow, m.row('cellar', { group: two }));
      expect(await own('playerA'), `Wren's group (${ctx.side})`).toEqual(['The wheel turns against the stream.']);
      expect(await own('playerB')).toEqual(['The wheel turns against the stream.', 'A drowned bell rings below.']);
      // Joined up, Ash reads the party's; the next group of that number, Wren's, gets the party's rows and not the cellar.
      await ctx.as('gm', joinUp, { campaignId: m.campaign.id, together: true, from: two, into: 1 });
      expect(await own('playerB'), `joined up (${ctx.side})`).toEqual(['The wheel turns against the stream.']);
      await ctx.as('gm', hideBookRow, m.row('wheel'));
      expect(await ctx.as('playerA', chooseGroup, { character: whoOf(m.wren), group: null }), `the number is used again (${ctx.side})`).toBe(two);
      expect(await own('playerA'), `nothing of the earlier group's (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "an Undo of a move gives each group its own record back as it stood, never what others were shown under that number since; and a newcomer to a number everyone has left reads nothing of it",
    mirrors: mirrors('private.carry_place_rows, private.clear_place_rows'),
    async run(ctx) {
      const m = await atTheMill(ctx);
      const WHEEL = 'The wheel turns against the stream.';
      const CELLAR = 'A drowned bell rings below.';
      const both = async () => [words(await reads(ctx, 'playerA', m)), words(await reads(ctx, 'playerB', m))];
      const undoMove = async (of: CharacterHandle, type: string) => {
        const [member] = await ctx.stored('party_group_members', { actor_id: of.id });
        await ctx.undo('gm', { campaignId: m.campaign.id, eventId: await newestLine(ctx, { campaignId: m.campaign.id, table: 'party_group_members', id: String(member!.id) }, type) });
      };
      await ctx.as('gm', showBookRow, m.row('wheel'));
      const two = await ctx.as('playerB', chooseGroup, { character: whoOf(m.ash), group: null });
      await ctx.build.visit(m.mill, { group_number: two });
      await ctx.as('gm', showBookRow, m.row('cellar', { group: two }));

      // Ash's group joins the party, and the Join up is undone.
      await ctx.as('gm', joinUp, { campaignId: m.campaign.id, together: true, from: two, into: 1 });
      expect(await both(), `joined up (${ctx.side})`).toEqual([[WHEEL], [WHEEL]]);
      await undoMove(m.ash, 'party.joinUp');
      expect(await both(), `the Join up undone (${ctx.side})`).toEqual([[WHEEL], [WHEEL, CELLAR]]);

      // Joined up again. Wren takes the number for a while and is shown the arrival; both moves are undone.
      await ctx.as('gm', joinUp, { campaignId: m.campaign.id, together: true, from: two, into: 1 });
      expect(await ctx.as('playerA', chooseGroup, { character: whoOf(m.wren), group: null }), `the number is used again (${ctx.side})`).toBe(two);
      await ctx.as('gm', showBookRow, m.row('arrive', { group: two }));
      await undoMove(m.wren, 'party.chooseGroup');
      await undoMove(m.ash, 'party.joinUp');
      expect(await both(), `Ash never reads what Wren was shown there (${ctx.side})`).toEqual([[WHEEL], [WHEEL, CELLAR]]);

      // Wren leaves the party's number empty; Player B's new character starts in it.
      await ctx.as('gm', showBookRow, m.row('arrive'));
      await ctx.as('playerA', chooseGroup, { character: whoOf(m.wren), group: null });
      await ctx.build.character(m.campaign, { owner: 'playerB', name: 'Moss of the Eel Weir' });
      expect(words(await reads(ctx, 'playerB', m)), `a newcomer to an emptied number (${ctx.side})`).toEqual([WHEEL, CELLAR]);
    },
  },
];
