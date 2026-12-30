// Link marks in the words an item line, a status and the log keep (#2157, after #2103; hard rule 5;
// docs/07-content-packs.md, Links). Each holds its own copy of a pack's words, and a mark in it (`[[kind:id|label]]`)
// follows the players' rule: it stays only where a player may open what it names; any other is its label. Both
// directions: the mark to a known item stays, and the GM's own copy and log keep every mark. Each row is made by the app's
// own command, after the GM imports and attaches the pack.
import { expect } from 'vitest';
import { recordCheck, setCheckRoll, showCheckWords } from '../../modules/expedition/reminderPlay.ts';
import { addStatus, hideStatusPart, showStatusPart, type CharacterStatus } from '../../modules/expedition/statusPlay.ts';
import { addItem, tellItem, type CarrierRef, type InventoryLine } from '../../modules/inventory/inventory.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { deleteHomebrewEntry, saveHomebrewEntry } from '../../modules/library/homebrew.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { leaksIn, logRead, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const from = '(supabase/migrations/20261226021541_fix_2157_link_marks_on_lines.sql)';
const test = 'supabase/tests/fix-2157-link-marks-on-lines.test.ts';

const PLAYERS: Who[] = ['playerA', 'playerB'];
const ABBOT = 'the-false-abbot';
const MONK = `[[npc:${ABBOT}|the monk]]`;
const KEY = '[[item:silver-key|the key]]';
const LAMP = { id: 'reed-lamp', name: `Lamp of ${MONK}`, category: 'gear', notes: `Lost by ${MONK}; it hangs on ${KEY}.` };
const RING = {
  id: 'mourning-ring',
  name: `Ring of ${MONK}`,
  category: 'gear',
  startsUnidentified: true,
  appearsAs: `Dull ring of ${MONK}`,
  noticed: `Smells of ${MONK}.`,
  looks: `Worn like ${KEY}.`,
  properties: [`Burns for ${MONK}`, 'Sings at dusk'],
};
const ILL = { id: 'fen-ill', name: `Ill from ${MONK}`, appearsAs: `Pale as ${MONK}`, notes: `Cured by ${MONK}.`, gmOnly: ['name'] };

const PACK = {
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Fen Line Marks', version: '1.0.0' },
  items: [
    LAMP,
    RING,
    { id: 'silver-key', name: 'Silver key', category: 'gear' },
    { id: 'lull-card', name: 'Card', category: 'gear', notes: 'Says [[spell:lull|the lull]].' },
    { id: 'lost-card', name: 'Torn card', category: 'gear', notes: 'Says [[spell:lost-word|a lost word]].' },
    { id: 'sealed-roll', name: 'Roll of the lull', category: 'gear', startsUnidentified: true, appearsAs: 'Old roll', looks: 'Marked [[spell:lull|with a word]].', notes: 'Says [[spell:lull|the lull]].' },
  ],
  spells: [{ id: 'lull', name: 'Lull', notes: 'All is still.' }],
  conditions: [ILL],
};

/** A campaign using the pack, and Player A's character in it. */
async function marked(ctx: ScenarioContext): Promise<{ campaignId: string; packId: string; carrier: CarrierRef; wren: { id: string; campaignId: string; ownerUserId: string | null } }> {
  const read = readPackJson(JSON.stringify(PACK));
  if (!read.ok) throw new Error(read.message);
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  return {
    campaignId: campaign.id,
    packId,
    carrier: { campaignId: campaign.id, actorId: wren.id, locationId: null, ownerUserId: ctx.who('playerA').userId, archived: false },
    wren: { id: wren.id, campaignId: campaign.id, ownerUserId: wren.ownerId },
  };
}

async function give(ctx: ScenarioContext, packId: string, carrier: CarrierRef, item: string): Promise<InventoryLine> {
  const [entry] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: item });
  return ctx.as('gm', addItem, { carrier, item: { libraryEntryId: String(entry!.id), name: item, category: 'gear', weightCoin: null, slots: null, stack: 1 }, qty: 1, howGot: 'found' });
}
const stored = async (ctx: ScenarioContext, table: 'inventory_lines' | 'character_statuses', id: string) => (await ctx.stored(table, { id }))[0]!;
async function nothingInTheLog(ctx: ScenarioContext, campaignId: string) {
  for (const who of PLAYERS) expect(leaksIn((await logRead(ctx, who, campaignId)).all, [ABBOT]), `${who}'s log (${ctx.side})`).toEqual([]);
}

export const scenarios: Scenario[] = [
  {
    says: "an item line keeps a link mark to an item its players know and gives any other as its label; an unidentified one keeps none; a power told with a mark stays told when the next one is; no player's log holds what a mark names",
    mirrors: { rule: `private.line_words_for_players, public.tell_item and private.hidden_facts ${from}`, test: `${test} M1 to M3` },
    async run(ctx) {
      const { campaignId, packId, carrier } = await marked(ctx);
      await give(ctx, packId, carrier, 'silver-key');
      const lamp = await give(ctx, packId, carrier, LAMP.id);
      expect(await stored(ctx, 'inventory_lines', lamp.id), ctx.side).toMatchObject({ name: 'Lamp of the monk', item_data: { notes: `Lost by the monk; it hangs on ${KEY}.` } });
      const ring = await give(ctx, packId, carrier, RING.id);
      expect(await stored(ctx, 'inventory_lines', ring.id), ctx.side).toMatchObject({
        name: 'Dull ring of the monk',
        appears_as: 'Dull ring of the monk',
        noticed: 'Smells of the monk.',
        item_data: { looks: 'Worn like the key.' },
      });
      const line = { id: ring.id, carrier };
      const powers = async () => ((await stored(ctx, 'inventory_lines', ring.id)).item_data as Record<string, unknown>).properties;
      await ctx.as('gm', tellItem, { line, fact: 'power:0' });
      await ctx.as('gm', tellItem, { line, fact: 'power:1' });
      expect(await powers(), ctx.side).toEqual(['Burns for the monk', 'Sings at dusk']);
      await nothingInTheLog(ctx, campaignId);
    },
  },
  {
    says: 'an item line that names only a spell keeps its link mark; one that names a spell the players may not read holds its label and no id; an unidentified one that names a spell holds neither, nor does any log',
    mirrors: { rule: 'private.line_links_open (supabase/migrations/20261230000060_mgt3_2143_spell_links.sql)', test: 'supabase/tests/mgt3-2143-spell-links.test.ts K6 and K7' },
    async run(ctx) {
      const { campaignId, packId, carrier } = await marked(ctx);
      const dataOf = async (item: string) => (await stored(ctx, 'inventory_lines', (await give(ctx, packId, carrier, item)).id)).item_data;
      expect(await dataOf('sealed-roll'), ctx.side).toMatchObject({ looks: 'Marked with a word.' });
      for (const who of PLAYERS) expect(leaksIn((await logRead(ctx, who, campaignId)).all, ['spell:', 'lost-word']), `${who}'s log (${ctx.side})`).toEqual([]);
      expect(await dataOf('lost-card'), ctx.side).toMatchObject({ notes: 'Says a lost word.' });
      for (const who of PLAYERS) expect(leaksIn((await logRead(ctx, who, campaignId)).all, ['lost-word']), `${who}'s log (${ctx.side})`).toEqual([]);
      expect(await dataOf('lull-card'), ctx.side).toMatchObject({ notes: 'Says [[spell:lull|the lull]].' });
    },
  },
  {
    says: "a status's words are plain for the players, its true name leaves their log once it is hidden again, and the GM's own copy keeps the marks",
    mirrors: { rule: `private.status_words_for_players and private.status_line_hidden ${from}`, test: `${test} M6 and M7` },
    async run(ctx) {
      const { campaignId, wren } = await marked(ctx);
      const [status] = (await ctx.as('gm', addStatus, {
        target: { campaignId, characters: [wren], secret: false },
        status: { name: 'Fen ill', condition: { id: ILL.id, name: 'Fen ill', icon: null, stacks: false, levels: null, defaultRounds: null, note: null }, timer: null, secret: false },
      })) as CharacterStatus[];
      expect(await stored(ctx, 'character_statuses', status!.id), ctx.side).toMatchObject({ name: 'Pale as the monk', note: 'Cured by the monk.' });
      const shown = await ctx.as('gm', showStatusPart, { character: wren, status: status!, part: 'name' });
      expect((await stored(ctx, 'character_statuses', status!.id)).name, ctx.side).toBe('Ill from the monk');
      await ctx.as('gm', hideStatusPart, { character: wren, status: shown, part: 'name' });
      for (const who of PLAYERS) expect(leaksIn((await logRead(ctx, who, campaignId)).all, ['Ill from', ABBOT]), `${who}'s log (${ctx.side})`).toEqual([]);
      const [truth] = await ctx.stored('status_hidden_parts', { id: status!.id });
      expect(truth, ctx.side).toMatchObject({ name: ILL.name, note: ILL.notes });
    },
  },
  {
    says: "a check's rolled row, and the words shown for it, are plain words",
    mirrors: { rule: `private.check_words_for_players and private.shown_words_for_players ${from}`, test: `${test} M10` },
    async run(ctx) {
      const { campaignId } = await marked(ctx);
      const made = await ctx.as('gm', recordCheck, { campaignId, record: { checkKey: 'gm:tracks', name: 'Tracks', source: 'gm', outcome: 'hit', modifiers: [], note: `Seen by ${MONK}.` } });
      const rolled = await ctx.as('gm', setCheckRoll, { campaignId, result: made, tableId: 'tracks', roll: '3', rowText: `Tracks: ${MONK}, 2d6` });
      expect([rolled.note, rolled.rowText], ctx.side).toEqual(['Seen by the monk.', 'Tracks: the monk, 2d6']);
      const shown = await ctx.as('gm', showCheckWords, { campaignId, resultId: made.id, words: `You see ${MONK}.` });
      expect(shown.words, ctx.side).toBe('You see the monk.');
      await nothingInTheLog(ctx, campaignId);
    },
  },
  {
    says: "the log line of a homebrew entry that holds a link mark is the GM's alone, and one without a mark is everyone's",
    mirrors: { rule: `private.log_audience_library_entries ${from}`, test: `${test} M8` },
    async run(ctx) {
      const { campaignId } = await marked(ctx);
      const home = { campaignId, campaignName: 'The Reedmouth Delve' };
      await ctx.as('gm', saveHomebrewEntry, { ...home, kind: 'spell', data: { id: 'own-hush', name: 'Own hush', level: 1, description: `Taught by ${MONK}.` } });
      await ctx.as('gm', deleteHomebrewEntry, { campaignId, kind: 'spell', packEntryId: 'own-hush' });
      await ctx.as('gm', saveHomebrewEntry, { ...home, kind: 'spell', data: { id: 'own-chime', name: 'Own chime', level: 1, description: 'Rings.' } });
      for (const who of PLAYERS) {
        const { all } = await logRead(ctx, who, campaignId);
        expect(leaksIn(all, [ABBOT, 'own-hush']), `${who}'s log (${ctx.side})`).toEqual([]);
        expect(leaksIn(all, ['own-chime']), `${who}'s log (${ctx.side})`).toEqual(['own-chime']);
      }
      expect(leaksIn((await logRead(ctx, 'gm', campaignId)).all, [ABBOT]), ctx.side).toEqual([ABBOT]);
    },
  },
];
