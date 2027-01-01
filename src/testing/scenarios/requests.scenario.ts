// A person's request linked in a place's book text (#2417; raq-1, raq-4; hard rule 5): players get the label of the link and
// no id of the hook, and of a told request its words, its name, its giver, its place and its day, never the GM's line of it.
// The leaks first. Every name is invented.
import { expect } from 'vitest';
import { showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { loadSendPlaces } from '../../modules/expedition/playerMarks.ts';
import { loadPlayerCalls } from '../../modules/library/callCards.ts';
import { sendHook } from '../../modules/library/callsToAdventure.ts';
import { readEntries } from '../../modules/library/entryRead.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { endHook, loadSendGivers, loadSentHooks } from '../../modules/library/sentHooks.ts';
import { atTheLoft, everything } from './magicLoft.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksIn, logRead, readText, type Scenario } from './scenario.ts';

const HOOK = 'odo-secret-errand';
const SUITS = 'Suits a warden who owes a debt.';
const ASIDE = 'He lies about the price.';
const WORDS = 'Find my brother’s lantern.';

export const scenarios: Scenario[] = [
  {
    // Purpose: the leak. A shown row and a shown list that link a request read as plain words on each player's device; the
    // hook's id, its `suits` line and a request not told are in none of their reads, stores or log lines. Told to the
    // party, both read its words and who gave it; ended, it is still theirs to read, as ended.
    says: "a shown row that links a request reaches a player as its label with no id, and a told request says nothing the GM keeps",
    mirrors: {
      rule: 'private.marked_text in supabase/migrations/20270102000320_text_2367_marks_for_players.sql; the read rules of public.hook_sends and public.library_entries',
      test: 'supabase/tests/scenarios.test.ts (this scenario)',
    },
    async run(ctx) {
      const read = readPackJson(
        JSON.stringify({
          format: 'tabletop-pack',
          formatVersion: 2,
          meta: { id: 'asking-loft', name: 'The Asking Loft', version: '1.0.0', kind: 'adventure' },
          npcs: [{ id: 'odo', name: 'Odo Marsh', role: 'ferryman', locationId: 'loft' }],
          adventureHooks: [
            { id: HOOK, name: 'Odo Marsh: Requests', text: WORDS, pays: 'A boat', giverNpcId: 'odo', suits: { blocks: [{ p: SUITS }, { p: ASIDE }] } },
            { id: 'odo-untold', name: 'Odo Marsh: The bell', text: 'Hang the bell again.', pays: '', giverNpcId: 'odo' },
          ],
          locations: [
            {
              id: 'loft',
              name: 'The Loft',
              type: 'location',
              gm: { text: { blocks: [{ id: 'ask', lead: `[[adventureHook:${HOOK}|Requests]]`, text: 'A lantern.' }, { id: 'wants', list: ['Eels.', `[[adventureHook:asking-loft:${HOOK}|A fare]] owed.`] }] } },
              treasure: [{ text: 'A bent stick', magicItem: { name: 'Wand of the Red Tree', properties: [{ id: 'al-hum', text: 'It hums.' }] } }],
            },
          ],
        }),
      );
      if (!read.ok) throw new Error(read.message);
      const m = await atTheLoft(ctx, read.pack);
      const at = { campaignId: m.campaign.id };
      for (const rowId of ['ask', 'wants']) await ctx.as('gm', showBookRow, { ...at, placeId: m.placeId, group: 1, rowId });
      const kept = readText(await ctx.stored('library_entries', { pack_id: m.packId }));
      expect(leaksIn(kept, [SUITS, ASIDE, HOOK]), `the library keeps the GM's words (${ctx.side})`).toEqual([SUITS, ASIDE, HOOK]);

      const blocks = async (who: 'playerA' | 'playerB') =>
        ((await ctx.read(who, async (db) => (await db.rpc('scene_place_rows', { campaign: at.campaignId })).data)) as unknown as { words: { blocks: Row[] } }[]).map((r) => r.words.blocks[0]);
      for (const who of ['playerA', 'playerB'] as const) {
        expect(await blocks(who), `${who}: the rows (${ctx.side})`).toEqual([{ lead: 'Requests', text: 'A lantern.' }, { list: ['Eels.', 'A fare owed.'] }]);
        expect(leaksIn(await everything(ctx, who, m), [HOOK, 'adventureHook', SUITS, ASIDE, WORDS]), `${who}, before it is told (${ctx.side})`).toEqual([]);
      }

      const sent = await ctx.as('gm', sendHook, { ...at, packId: m.packId, hookId: HOOK, actorId: null, body: WORDS, pays: 'A boat' });
      await ctx.as('gm', endHook, { send: { id: sent.id, campaignId: at.campaignId } });
      for (const who of ['playerA', 'playerB'] as const) {
        const quest = await ctx.read(who, async (db, user) => ({
          calls: await loadPlayerCalls(db, at.campaignId, user.id),
          givers: await loadSendGivers(db, at.campaignId),
          hooks: await loadSentHooks(db, at.campaignId),
          places: await loadSendPlaces(db, at.campaignId),
          sends: (await db.from('hook_sends').select('name, body, pays').eq('campaign_id', at.campaignId)).data,
          library: await readEntries(db, { packIds: [m.packId], hidden: true }),
        }));
        expect(quest.calls?.sends.map((s) => [s.kind, s.body, s.pays]), `${who} reads it (${ctx.side})`).toEqual([['hook', WORDS, 'A boat']]);
        expect(quest.sends, `${who}: its name (${ctx.side})`).toMatchObject([{ name: 'Odo Marsh: Requests', body: WORDS, pays: 'A boat' }]);
        expect(quest.places?.get(sent.id), `${who}: a day (${ctx.side})`).toMatchObject({ clockSeconds: 0 });
        const all = readText(quest) + (await logRead(ctx, who, at.campaignId)).all + (await everything(ctx, who, m));
        expect(leaksIn(all, [SUITS, ASIDE, 'Hang the bell', 'odo-untold', 'suits']), `${who}, once told (${ctx.side})`).toEqual([]);
        expect(readText(quest.givers) + readText(quest.hooks), `${who}: who gave it, and that it ended (${ctx.side})`).toContain('Odo Marsh');
        expect(readText(quest.hooks), `${who}: ended (${ctx.side})`).toContain(sent.id);
      }
    },
  },
];
