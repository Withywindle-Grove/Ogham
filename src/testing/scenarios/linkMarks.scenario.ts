// Link marks in what players are sent (#2103, #2072; hard rule 5; docs/07-content-packs.md, Links). A pack's text may
// hold `[[kind:id|label]]`. A player's read keeps a mark only when it names an item that same player reads by its true
// name, a spell they read or a rule they are sent (#2143); any other mark is its label. Both directions: the item's mark stays for the players, and the GM reads every mark
// as written. The setting is read as the app reads it (`loadCampaignRules`), and the items are added with the app's
// `addItem`, so the party knows them.
import { expect } from 'vitest';
import { enterWeather, loadWeather } from '../../modules/expedition/weatherPlay.ts';
import { startExpedition } from '../../modules/expedition/play.ts';
import { addItem, type CarrierRef } from '../../modules/inventory/inventory.ts';
import { attachPack, loadCampaignRules } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { entryByRef } from '../../modules/library/stack.ts';
import { leaksIn, logRead, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'private.links_open_to_players, private.player_link_marks and private.library_read (supabase/migrations/20261226021540_fix_2103_link_marks_for_players.sql)',
  test: 'supabase/tests/fix-2103-link-marks-for-players.test.ts L1 to L5',
};
const spellMirrors = {
  rule: 'private.links_open_to_players (supabase/migrations/20261230000060_mgt3_2143_spell_links.sql)',
  test: 'supabase/tests/mgt3-2143-spell-links.test.ts K1 to K3',
};
const weatherMirrors = {
  rule: 'private.weather_reading (supabase/migrations/20270102000980_scene_2459_weather_icon.sql)',
  test: 'supabase/tests/fix-2103-link-marks-for-players.test.ts L9',
};

const EVERYONE: Who[] = ['gm', 'playerA', 'playerB'];
const PLAYERS: Who[] = ['playerA', 'playerB'];
const ABBOT = 'the-false-abbot';
const KEY = { id: 'silver-key', name: 'Silver key', category: 'gear' };
const RING = { id: 'mourning-ring', name: 'Mourning ring', category: 'gear', startsUnidentified: true, appearsAs: 'Dull ring' };
const LAMP = {
  id: 'reed-lamp',
  name: 'Reed lamp',
  category: 'gear',
  notes: `Lost by [[npc:${ABBOT}|a monk]] with [[item:${RING.id}|a ring]]; it hangs on [[item:${KEY.id}|the key]].`,
  // Marks nobody closed, one before a good mark; and marks that name a pack too.
  description: `Not [[npc: ${ABBOT} nor [[npc:fen-marks : ${ABBOT} but [[item:${KEY.id}|the key]].`,
  looks: `As [[item:fen-marks:${KEY.id}|a key]], or [[item:${RING.id} or item:${KEY.id}|a ring]].`,
};
const LULL = { id: 'lull', name: 'Lull', notes: 'All is still.', secret: 'It wakes what sleeps below.', gmOnly: ['secret'] };
const POEM = { id: 'poem', name: 'Poem', notes: 'Rhymes with [[spell:lull|the lull]], not [[spell:lost-word|a lost word]]. By [[rule:silence|the silence]], never [[rule:abbots-truth|a truth]].' };
const WORDS = ['notes', 'description', 'looks'] as const;
/** The lamp's words as the players read them. */
const PLAYERS_WORDS = [`Lost by a monk with a ring; it hangs on [[item:${KEY.id}|the key]].`, `Not  nor  but [[item:${KEY.id}|the key]].`, 'As a key, or a ring.'];

const PACK = {
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Fen Marks', version: '1.0.0' },
  items: [LAMP, KEY, RING],
  npcs: [{ id: ABBOT, name: 'The false abbot' }],
  spells: [LULL, POEM],
  rulesSets: [
    {
      id: 'fen-rules',
      name: 'Fen rules',
      gmReference: [
        { id: 'silence', title: 'Silence', entries: [{ heading: '', text: 'The lamp goes out.' }] },
        { id: 'abbots-truth', title: 'What the abbot hides', gmOnly: true, entries: [{ heading: '', text: 'He lit no lamp.' }] },
      ],
      exploration: {
        modes: [{ id: 'fen-walk', name: 'Fen walk', step: { value: 1, unit: 'day' }, checks: [], procedure: [{ id: 'sky', name: 'Read the sky', kind: 'roll', icon: 'weather', tableId: 'fen-sky' }] }],
      },
    },
  ],
  tables: [
    {
      id: 'fen-sky',
      name: 'Fen sky',
      die: '1d6',
      rows: [
        { roll: 1, result: `Rain, says [[npc:${ABBOT}|the ferryman]]` },
        { roll: 2, result: 'Still air' },
      ],
    },
  ],
};

const styleMirrors = {
  rule: 'private.player_marked_text, private.player_marked_data and private.library_read (supabase/migrations/20270102000580_text_2505_setting_keeps_marks.sql)',
  test: 'supabase/tests/text-2505-setting-keeps-marks.test.ts',
};
const WAND_NAME = 'Wand of the Red Tree';
/** A text with each style; links to a spell players read, to a person and to an unidentified thing; a broken mark. */
const STYLED = `[[mark:b|Low hall.]] By [[mark:i|night]] see [[mark:bu|[[spell:lull|the lull]]]], [[mark:b|not [[npc:${ABBOT}|a monk]]]], [[item:red-wand|the [[mark:i|bent]] stick]] or [[mark:x|her]]; it is [[mark:u|wet]].`;
const STYLED_READ = '[[mark:b|Low hall.]] By [[mark:i|night]] see [[mark:bu|[[spell:lull|the lull]]]], [[mark:b|not a monk]], the bent stick or her; it is [[mark:u|wet]].';
/** The pack above with the book's marks: in a spell, a class, a chapter of the rules, a creation step and an unidentified thing. */
const STYLED_PACK = {
  ...PACK,
  meta: { name: 'Fen Styles', version: '1.0.0' },
  items: [
    {
      id: 'red-wand',
      name: `[[mark:i|${WAND_NAME}]]`,
      category: 'gear',
      startsUnidentified: true,
      appearsAs: '[[mark:b|Bent]] stick',
      noticed: `[[mark:i|Warm]], says [[npc:${ABBOT}|a monk]].`,
      notes: `The [[mark:b|Wand of]] the [[mark:i|Red]] Tree hums.`,
    },
  ],
  spells: [LULL, { id: 'styled', name: '[[mark:b|Styled]] word', notes: { blocks: [{ h: 'Plain' }, { p: STYLED }, { lead: '[[mark:b|Cold]]', text: STYLED }, { list: [STYLED, 'Plain.'] }] } }],
  classes: [{ id: 'warden', name: 'Lantern Warden', description: STYLED, abilities: [{ name: '[[mark:b|Watch]]', note: STYLED }] }],
  rulesSets: [
    {
      ...PACK.rulesSets[0]!,
      creationGuide: { class: { why: 'Pick one.', help: STYLED } },
      gmReference: [{ id: 'silence', title: '[[mark:b|Silence]]', entries: [{ heading: '[[mark:i|Low]]', text: STYLED }] }],
    },
  ],
};

/** A campaign using the pack, and Player A's character in it. */
async function marked(ctx: ScenarioContext, pack: object = PACK): Promise<{ campaignId: string; packId: string; carrier: CarrierRef }> {
  const read = readPackJson(JSON.stringify(pack));
  if (!read.ok) throw new Error(read.message);
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  return { campaignId: campaign.id, packId, carrier: { campaignId: campaign.id, actorId: wren.id, locationId: null, ownerUserId: ctx.who('playerA').userId, archived: false } };
}

/** The lamp's words in the setting as that person's device reads it. */
async function lampRead(ctx: ScenarioContext, who: Who, campaignId: string): Promise<unknown[]> {
  const rules = await ctx.read(who, (db) => loadCampaignRules(db, campaignId, []));
  if (!rules || rules === 'unreached') throw new Error(`${who} could not read the setting (${ctx.side})`);
  const lamp = rules.entries.find((e) => e.kind === 'item' && e.name === LAMP.name);
  return WORDS.map((key) => lamp?.data[key]);
}

export const scenarios: Scenario[] = [
  {
    says: "a player's read of the setting keeps a link mark to an item they know by its true name, and gives any other mark as its label; the GM reads every mark as written",
    mirrors,
    async run(ctx) {
      const { campaignId, packId, carrier } = await marked(ctx);
      for (const item of [LAMP, KEY, RING]) {
        const [entry] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: item.id });
        await ctx.as('gm', addItem, { carrier, item: { libraryEntryId: String(entry!.id), name: item.name, category: item.category, weightCoin: null, slots: null, stack: 1 }, qty: 1, howGot: 'found' });
      }
      for (const who of PLAYERS) {
        expect(await lampRead(ctx, who, campaignId), `${who} (${ctx.side})`).toEqual(PLAYERS_WORDS);
      }
      expect(await lampRead(ctx, 'gm', campaignId), `the GM (${ctx.side})`).toEqual(WORDS.map((key) => LAMP[key]));
    },
  },
  {
    says: "a player's read of the setting keeps a link mark to a spell they read and to a rule they are sent; a mark to a spell no pack holds or to a rule marked for the GM is its label, and neither its id nor a spell's hidden part is sent",
    mirrors: spellMirrors,
    async run(ctx) {
      const { campaignId } = await marked(ctx);
      const poem = async (who: Who) => {
        const rules = await ctx.read(who, (db) => loadCampaignRules(db, campaignId, []));
        if (!rules || rules === 'unreached') throw new Error(`${who} could not read the setting (${ctx.side})`);
        return { notes: entryByRef(rules.entries, 'spell', POEM.id)?.data.notes, all: JSON.stringify(rules) };
      };
      for (const who of PLAYERS) {
        const read = await poem(who);
        expect(read.notes, `${who} (${ctx.side})`).toBe('Rhymes with [[spell:lull|the lull]], not a lost word. By [[rule:silence|the silence]], never a truth.');
        expect(leaksIn(read.all, ['lost-word', 'abbots-truth', LULL.secret]), `${who} (${ctx.side})`).toEqual([]);
      }
      expect((await poem('gm')).notes, `the GM (${ctx.side})`).toBe(POEM.notes);
    },
  },
  {
    // Purpose: the leak first. No id of a link a player may not open and no true name of an unidentified thing is in what
    // a player's device is sent, with a mark round it, inside it or across it. Then: a spell, a class, a chapter of the
    // rules and a creation step keep their bold, italic and underline, and names and titles are plain words.
    says: "a player's read of the setting keeps the book's bold, italic and underline in a spell, a class, a chapter of the rules and a creation step, with the link they may open; a name, a title and an unidentified thing are plain words, and the GM reads all as written",
    mirrors: styleMirrors,
    async run(ctx) {
      const { campaignId, packId, carrier } = await marked(ctx, STYLED_PACK);
      const [wand] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: 'red-wand' });
      await ctx.as('gm', addItem, { carrier, item: { libraryEntryId: String(wand!.id), name: 'Bent stick', category: 'gear', weightCoin: null, slots: null, stack: 1 }, qty: 1, howGot: 'found' });
      const setting = async (who: Who) => {
        const rules = await ctx.read(who, (db) => loadCampaignRules(db, campaignId, []));
        if (!rules || rules === 'unreached') throw new Error(`${who} could not read the setting (${ctx.side})`);
        const of = (kind: Parameters<typeof entryByRef>[1], id: string) => entryByRef(rules.entries, kind, id);
        const panel = of('gmReferencePanel', 'silence')?.data ?? (of('rulesSet', 'fen-rules')?.data.gmReference as Record<string, unknown>[] | undefined)?.[0];
        return { all: JSON.stringify(rules), spell: of('spell', 'styled'), kind: of('class', 'warden')?.data, guide: of('rulesSet', 'fen-rules')?.data.creationGuide, panel, wand: of('item', 'red-wand') };
      };
      for (const who of PLAYERS) {
        const read = await setting(who);
        const at = `${who} (${ctx.side})`;
        expect(leaksIn(read.all, [ABBOT, 'item:red-wand', 'Red Tree', 'Red]]', 'Wand of', LULL.secret]), at).toEqual([]);
        expect(read.spell?.name, at).toBe('Styled word');
        expect(read.spell?.data.notes, at).toEqual({ blocks: [{ h: 'Plain' }, { p: STYLED_READ }, { lead: 'Cold', text: STYLED_READ }, { list: [STYLED_READ, 'Plain.'] }] });
        expect(read.kind, at).toMatchObject({ description: STYLED_READ, abilities: [{ name: 'Watch', note: STYLED_READ }] });
        expect(read.guide, at).toMatchObject({ class: { why: 'Pick one.', help: STYLED_READ } });
        expect(read.panel, at).toMatchObject({ title: 'Silence', entries: [{ heading: 'Low', text: STYLED_READ }] });
        expect([read.wand?.name, read.wand?.data.appearsAs, read.wand?.data.noticed], at).toEqual(['Bent stick', 'Bent stick', 'Warm, says a monk.']);
      }
      const gm = await setting('gm');
      expect([gm.spell?.name, gm.spell?.data.notes, gm.kind?.description, gm.wand?.name], `the GM (${ctx.side})`).toEqual(['[[mark:b|Styled]] word', STYLED_PACK.spells[1]!.notes, STYLED, `[[mark:i|${WAND_NAME}]]`]);
    },
  },
  {
    says: "the weather's words are stored with each link mark as its label, so no read of them or of their log line holds what the mark names",
    mirrors: weatherMirrors,
    async run(ctx) {
      const { campaignId } = await marked(ctx);
      const started = await ctx.as('gm', startExpedition, { campaignId, mode: 'fen-walk' });
      await ctx.as('playerA', enterWeather, { campaignId, expeditionId: started.id, period: 0, startsAt: 0, tableId: 'fen-sky', roll: '1', rolledBy: 'players' });
      for (const who of EVERYONE) {
        const weather = await ctx.read(who, (db) => loadWeather(db, campaignId, { from: 0, endsAt: 6 * 3600 }));
        expect(weather?.result, `${who} reads the words (${ctx.side})`).toBe('Rain, says the ferryman');
        expect(leaksIn(readText(await logRead(ctx, who, campaignId)), [ABBOT]), `${who}'s log (${ctx.side})`).toEqual([]);
      }
    },
  },
];
