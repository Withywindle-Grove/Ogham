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
  rule: 'private.weather_reading (supabase/migrations/20261226021540_fix_2103_link_marks_for_players.sql)',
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

/** A campaign using the pack, and Player A's character in it. */
async function marked(ctx: ScenarioContext): Promise<{ campaignId: string; packId: string; carrier: CarrierRef }> {
  const read = readPackJson(JSON.stringify(PACK));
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
    says: "the weather's words are stored with each link mark as its label, so no read of them or of their log line holds what the mark names",
    mirrors: weatherMirrors,
    async run(ctx) {
      const { campaignId } = await marked(ctx);
      const started = await ctx.as('gm', startExpedition, { campaignId, mode: 'fen-walk' });
      await ctx.as('playerA', enterWeather, { campaignId, expeditionId: started.id, period: 0, startsAt: 0, tableId: 'fen-sky', roll: '1', rolledBy: 'players' });
      for (const who of EVERYONE) {
        const weather = await ctx.read(who, (db) => loadWeather(db, started.id, 0));
        expect(weather?.result, `${who} reads the words (${ctx.side})`).toBe('Rain, says the ferryman');
        expect(leaksIn(readText(await logRead(ctx, who, campaignId)), [ABBOT]), `${who}'s log (${ctx.side})`).toEqual([]);
      }
    },
  },
];
