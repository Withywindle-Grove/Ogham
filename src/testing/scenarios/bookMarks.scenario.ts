// The book's bold, italic and underline in what players are sent (#2367; hard rule 5; docs/07-content-packs.md). A row of
// a place's book text and a place's rules keep `[[mark:b|words]]`; a link in them is its label, and its id is nowhere on
// a player's device. A magic thing's true name stays covered with a mark round it, inside it or across it. The leak
// first. Every name is invented.
import { expect } from 'vitest';
import { hideBookRow, showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { showMagicRow } from '../../modules/expedition/magicItemRows.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { atTheLoft, everything, type Loft } from './magicLoft.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksIn, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in supabase/migrations/20270102000320_text_2367_marks_for_players.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/text-2367-marks-for-players.test.ts' });

const SECRET = 'marsh-hag-in-disguise';
const FACE = 'A bent stick';
const NAME = 'Wand of the Red Tree';

/** The loft with this book text and these rules, a magic stick in it, and a person the links name. */
function markedLoft(blocks: Row[], rules: Row[] = []): ReadPack {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { id: 'marked-loft', name: 'The Marked Loft', version: '1.0.0', kind: 'adventure' },
      npcs: [{ id: SECRET, name: 'The hag' }],
      locations: [{ id: 'loft', name: 'The Loft', type: 'location', gm: { text: { blocks } }, rules, treasure: [{ text: FACE, magicItem: { name: NAME, properties: [{ id: 'ml-hum', text: 'It hums.' }] } }] }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

const show = (ctx: ScenarioContext, m: Loft, rowId: string, tableRow?: number) => ctx.as('gm', showBookRow, { campaignId: m.campaign.id, placeId: m.placeId, group: 1, rowId, ...(tableRow === undefined ? {} : { tableRow }) });
/** The first block of each shown row, as the database sends it. */
const blocksOf = async (ctx: ScenarioContext, who: Who, m: Loft) =>
  ((await ctx.read(who, async (db) => (await db.rpc('scene_place_rows', { campaign: m.campaign.id })).data)) as unknown as { words: { blocks: Row[] } }[]).map((r) => r.words.blocks[0]);
const rulesOf = (ctx: ScenarioContext, who: Who, m: Loft) => ctx.read(who, async (db) => (await db.rpc('place_rules_for_players', { campaign: m.campaign.id })).data as Row[]);

export const scenarios: Scenario[] = [
  {
    // Purpose: the leak. A true name with a mark round it, on half of it, inside a word of it or over more words than it
    // is covered for both players, and nowhere in their reads, the stores or the log. Named, each row reads as the book
    // has it, its marks too.
    says: "a magic thing's true name stays covered in a shown row with a mark round it, inside it or across it, and reads with its marks once it is named",
    mirrors: mirrors('private.words_masked, private.keep_names_in_place_row and private.place_words_read'),
    async run(ctx) {
      const rows: [string, string, string][] = [
        ['round', `The [[mark:i|${NAME}]] [[mark:b|hums]].`, `The ${FACE} hums.`],
        ['half', 'The Wand of the [[mark:b|Red]] Tree hums.', `The ${FACE} hums.`],
        ['letter', '[[mark:b|W]]and of the Red Tree, it says.', `${FACE}, it says.`],
        ['wider', '[[mark:bu|By the wand of the RED tree]] she swore.', `By the ${FACE} she swore.`],
        ['across', '[[mark:b|By the Wand of]] the Red Tree she swore.', `By the ${FACE} she swore.`],
        ['link', `The [[mark:b|Wand of [[npc:${SECRET}|the Red]]]] Tree hums.`, `The ${FACE} hums.`],
      ];
      const m = await atTheLoft(ctx, markedLoft(rows.map(([id, p]) => ({ id, p }))));
      for (const [id] of rows) await show(ctx, m, id);
      for (const who of ['playerA', 'playerB'] as const) {
        expect(await blocksOf(ctx, who, m), `${who} (${ctx.side})`).toEqual(rows.map(([, , p]) => ({ p })));
        expect(leaksIn(await everything(ctx, who, m), ['Red', 'RED', 'Tree', 'and of', SECRET]), `nowhere for ${who} (${ctx.side})`).toEqual([]);
      }
      await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: '' });
      expect(await blocksOf(ctx, 'playerA', m), `named (${ctx.side})`).toEqual(rows.map(([, p]) => ({ p: p.replace(`[[npc:${SECRET}|the Red]]`, 'the Red') })));
    },
  },
  {
    // Purpose: a shown row and a place's rule reach a player with bold, italic and underline, each link as its label, and
    // no link's id is in any read, store, log line or refusal. A name, a title, a heading and a lead stay plain words. A table's
    // roll column stays out though its head is bold.
    says: "a shown row and a place's rule keep the book's bold, italic and underline, each link is its label, and no id of a link reaches a player",
    mirrors: mirrors('private.marked_text, private.book_block and private.plain_link_marks'),
    async run(ctx) {
      const link = `[[npc:${SECRET}|the old woman]]`;
      const text = `[[mark:b|Low hall.]] By [[mark:i|night]] [[mark:bu|${link}]] sings; ${link} [[mark:u|limps]].`;
      const read = '[[mark:b|Low hall.]] By [[mark:i|night]] [[mark:bu|the old woman]] sings; the old woman [[mark:u|limps]].';
      const m = await atTheLoft(
        ctx,
        markedLoft(
          [
            { id: 'para', p: text },
            { id: 'open', p: `[[mark:b|She waits for ${link}` },
            { id: 'head', h: '[[mark:b|The hall]]' },
            { id: 'cold', lead: '[[mark:b|Cold]]', text },
            { id: 'list', list: [text, 'Plain.'] },
            { id: 'finds', table: { title: '[[mark:b|Finds]]', columns: ['[[mark:b|d6]]', '[[mark:b|What]]'], rows: [['1', text]] } },
            { id: 'box', title: '[[mark:b|A note]]', box: [{ p: text }] },
          ],
          [{ id: 'damp', name: '[[mark:b|Damp]]', text: { blocks: [{ h: '[[mark:i|Low water]]' }, { p: text }, { lead: 'Damp', text }] } }],
        ),
      );
      for (const id of ['para', 'open', 'cold', 'list', 'box']) await show(ctx, m, id);
      await show(ctx, m, 'finds', 0);
      const rows = [
        { p: read },
        { p: 'She waits for the old woman' },
        { lead: 'Cold', text: read },
        { list: [read, 'Plain.'] },
        { table: { title: 'Finds', columns: ['What'], rows: [[read]] } },
        { title: 'A note', box: [{ p: read }] },
      ];
      for (const who of ['playerA', 'playerB'] as const) {
        expect(await blocksOf(ctx, who, m), `${who}: the rows (${ctx.side})`).toEqual(rows);
        const rules = await rulesOf(ctx, who, m);
        expect(rules.map((r) => [r.name, r.body]), `${who}: the rule (${ctx.side})`).toEqual([['Damp', { blocks: [{ h: 'Low water' }, { p: read }, { lead: 'Damp', text: read }] }]]);
        expect(leaksIn((await everything(ctx, who, m)) + readText(rules), [SECRET, '[[npc']), `${who}: no id (${ctx.side})`).toEqual([]);
        const refused = await ctx.read(who, async (db) => (await db.rpc('show_place_row', { the_place: m.placeId, party_group: 1, book_row: 'para', show_it: true })).error);
        expect(refused, `${who} may not show a row (${ctx.side})`).not.toBeNull();
        expect(leaksIn(JSON.stringify(refused), [SECRET, 'Low hall']), `${who}: the refusal says nothing (${ctx.side})`).toEqual([]);
      }
      await ctx.as('gm', hideBookRow, { campaignId: m.campaign.id, placeId: m.placeId, group: 1, rowId: 'para' });
      expect(await blocksOf(ctx, 'playerA', m), `hidden again (${ctx.side})`).toEqual(rows.slice(1));
    },
  },
];
