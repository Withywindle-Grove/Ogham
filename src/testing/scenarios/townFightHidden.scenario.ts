// Who is in an encounter of a town (#2278; docs/specs/town.md, TWN13, L13): one whose character is not in it reads nothing
// of it. The world: stiltMarket.ts, with Wren (Player A's) and Ash (Player B's). Every name is invented.
import { expect } from 'vitest';
import { addToPartyXp, ENCOUNTER_FROM, loadPartyXpLines } from '../../modules/characters/partyXp.ts';
import { startExpedition } from '../../modules/expedition/play.ts';
import { giveFind, undoFind } from '../../modules/expedition/findSend.ts';
import { dismissEncounter, meetEncounter, queueEncounter, startEncounter, type WaitingEncounter } from '../../modules/expedition/encounterPlay.ts';
import { answerDistance, answerInitiative, answerSurprise } from '../../modules/expedition/encounterSteps.ts';
import { loadCheckResults, loadRevealedWords, recordCheck, revealCheck, setCheckRoll, showCheckWords, takeBackCheckWords } from '../../modules/expedition/reminderPlay.ts';
import { readSceneForGm } from '../../modules/expedition/sceneForGm.ts';
import { townCheckKey } from '../../modules/expedition/townChecks.ts';
import { apart, everything } from './heron.ts';
import { endTrip, inTown, leaveWithout } from './inTown.ts';
import { leaksIn, logRead, newestLine, newParts, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { everyRead, inTheMarket, type Market } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in supabase/migrations/20270102001490_town_2278_who_is_in_it.sql`, test: 'supabase/tests/town-scenarios.test.ts (this scenario); supabase/tests/town-2278-who-is-in-it.test.ts' });

const last = (rule: string) => ({ rule: `${rule} in supabase/migrations/20270102001620_town_last_repairs.sql`, test: 'supabase/tests/town-scenarios.test.ts (this scenario); supabase/tests/town-2278-who-is-in-it.test.ts' });

/** The words of the fight that only those in it may read. */
const FIGHT = ['Dock thief', 'dock-thief', 'Knives by the water', 'Tar lantern'];
const idsOf = (who: readonly CharacterHandle[]) => who.map((c) => c.id);

/** Everything a player's device can ask for, with every time that it changed; only the number of the read is left out. */
const allOf = async (ctx: ScenarioContext, who: Who, m: Market): Promise<string[]> => {
  const untold = (text: string) => JSON.stringify(JSON.parse(text, (key, value: unknown) => (key === 'tick' ? undefined : value)));
  return [
    untold((await everything(ctx, who, m.h)).all),
    untold(await everyRead(ctx, who, m)),
    (await logRead(ctx, who, m.h.campaign.id)).all,
    await ctx.read(who, async (db) => {
      const tables = ['check_results', 'waiting_encounters', 'encounter_answers', 'check_reveals', 'party_xp_lines', 'xp_shares', 'purses', 'messages'] as const;
      const rows = await Promise.all(tables.map(async (table) => (await db.from(table as 'events').select('*').eq('campaign_id', m.h.campaign.id)).data));
      return readText([rows, await loadRevealedWords(db, m.h.campaign.id), await loadPartyXpLines(db, m.h.campaign.id)]);
    }),
  ];
};
/** A town's check hit, with the row that its table gave. */
async function hitInTown(ctx: ScenarioContext, m: Market) {
  const campaignId = m.h.campaign.id;
  const hit = await ctx.as('gm', recordCheck, { campaignId, record: { checkKey: townCheckKey(m.market.id, 'lamps-out'), name: 'Lamps out', source: 'location', outcome: 'hit', modifiers: [], secret: true } });
  return ctx.as('gm', setCheckRoll, { campaignId, result: hit, tableId: 'fog-table', roll: '3', rowText: 'Dock thief' });
}
const THIEF = { statBlockId: 'dock-thief', count: 2 };
const met = (ctx: ScenarioContext, m: Market, who: readonly CharacterHandle[] | null, place = m.market) =>
  ctx.as('gm', meetEncounter, { campaignId: m.h.campaign.id, placeId: place.id, pieces: [THIEF], ...(who ? { who: idsOf(who) } : {}) });
const surprise = (ctx: ScenarioContext, card: WaitingEncounter, run = 1) =>
  ctx.as('gm', answerSurprise, { campaignId: card.campaignId, encounterId: card.id, run, otherName: 'Dock thief', answer: 'others' });
const undoOf = async (ctx: ScenarioContext, m: Market, table: string, id: string, type: string) =>
  ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: await newestLine(ctx, { campaignId: m.h.campaign.id, table, id }, type) });
/** The GM shows the hit by hand, as it is now. */
const showHit = async (ctx: ScenarioContext, m: Market, id: string) => {
  const result = (await ctx.read('gm', (db) => loadCheckResults(db, m.h.campaign.id)))!.find((r) => r.id === id)!;
  return ctx.as('gm', revealCheck, { campaignId: m.h.campaign.id, result });
};
/** How many rows of the hit a person reads, and whether the log says to them that it was shown. */
const rowsOfHit = async (ctx: ScenarioContext, who: Who, m: Market, id: string): Promise<[number, boolean]> => [
  await ctx.read(who, async (db) => (await db.from('check_results').select('*').eq('id', id)).data!.length),
  (await logRead(ctx, who, m.h.campaign.id)).events.some((e) => e.targetTable === 'check_results' && e.type === 'check.reveal'),
];
const cards = (ctx: ScenarioContext, m: Market) =>
  ctx.read('gm', async (db) => {
    const read = await readSceneForGm(db, m.h.campaign.id);
    if (!read || read === 'refused') throw new Error(`The GM's Scene could not be read (${ctx.side})`);
    return read.value.card;
  });

export const scenarios: Scenario[] = [
  {
    says: 'a fight in a town that Ash is not in tells their player nothing: not its start, an answer, the words shown, the XP, a gift, its end, nor an Undo of any, and not even a time that changed; the player of Wren, who is in it, reads their part (L13)',
    mirrors: mirrors('private.who_is_in_encounter, private.log_audience_encounter_answers, private.log_audience_party_xp_lines, public.show_check_words, public.revealed_words'),
    async run(ctx) {
      const m = await inTown(ctx);
      const campaignId = m.h.campaign.id;
      const inIt = [m.h.wren];
      const before = await allOf(ctx, 'playerB', m);
      const left = async (when: string) => {
        for (const [at, text] of (await allOf(ctx, 'playerB', m)).entries()) expect(newParts(before[at]!, text), `read ${at}, ${when} (${ctx.side})`).toEqual([]);
      };
      const wrenReads = async (words: string) => (await allOf(ctx, 'playerA', m)).join('').includes(words);

      const hit = await hitInTown(ctx, m);
      const card = await ctx.as('gm', queueEncounter, { campaignId, result: hit, who: idsOf(inIt) });
      expect([card.who, card.expeditionId], ctx.side).toEqual([idsOf(inIt), null]);
      expect((await cards(ctx, m)).waiting.map((c) => [c.encounter.id, c.encounter.who]), `the GM's card (${ctx.side})`).toEqual([[card.id, idsOf(inIt)]]);
      await left('the encounter waits');

      const first = await surprise(ctx, card);
      await left('surprise');
      expect(await wrenReads('Dock thief'), `Wren's player reads the answer (${ctx.side})`).toBe(true);
      await ctx.as('gm', answerDistance, { campaignId, encounterId: card.id, run: 1, otherName: 'Dock thief', distance: 30, unit: 'feet' });
      await ctx.as('gm', answerInitiative, { campaignId, encounterId: card.id, run: 1, otherName: 'Dock thief', answer: 'party' });
      await left('distance and initiative');
      await undoOf(ctx, m, 'encounter_answers', first.id, 'encounter.surprise');
      await left('the Undo of an answer');

      const shown = await ctx.as('gm', showCheckWords, { campaignId, resultId: hit.id, words: 'Knives by the water' });
      await left('the words shown');
      expect(await ctx.read('playerA', (db) => loadRevealedWords(db, campaignId)), `the words, for Wren's player (${ctx.side})`).toMatchObject([{ words: 'Knives by the water' }]);
      await ctx.as('gm', takeBackCheckWords, { campaignId, revealId: shown.id });
      await left('the words taken back');

      const xp = await ctx.as('gm', addToPartyXp, { campaignId, source: 'foes', amount: 871, what: '2 × Dock thief', from: { kind: ENCOUNTER_FROM, ref: card.id } });
      await left('its XP');
      expect((await ctx.read('playerA', (db) => loadPartyXpLines(db, campaignId)))?.map((l) => l.amount), `the XP, for Wren's player (${ctx.side})`).toEqual([871]);
      await undoOf(ctx, m, 'party_xp_lines', xp.id, 'xp.addToParty');
      await left('the Undo of its XP');

      const done = await ctx.as('gm', startEncounter, { campaignId, encounter: card });
      await left('its end');
      await undoOf(ctx, m, 'waiting_encounters', done.id, 'encounter.start');
      await left('the Undo of its end');
      const [again] = (await cards(ctx, m)).waiting;
      await ctx.as('gm', dismissEncounter, { campaignId, encounter: again!.encounter });
      await left('dismissed');
      expect((await cards(ctx, m)).waiting, ctx.side).toEqual([]);

      const atPlace = await met(ctx, m, inIt);
      expect((await cards(ctx, m)).met.map((c) => [c.encounter.id, c.encounter.who, c.placeName]), ctx.side).toEqual([[atPlace.id, idsOf(inIt), 'Stilt Market']]);
      await left('one met at a place');
      await undoOf(ctx, m, 'waiting_encounters', atPlace.id, 'encounter.meet');
      await left('its Undo');
    },
  },
  {
    says: "a thing given to Wren from a fight in a town is no line of the Log for the player of one who is not in it, nor is its Undo; Wren's player reads both; one given to a hireling that the GM runs, and its Undo, are the GM's lines; and a gift from an encounter of the whole party is everyone's line, as before",
    mirrors: mirrors('public.give_find_in_encounter, public.undo_find'),
    async run(ctx) {
      const m = await inTown(ctx);
      const campaignId = m.h.campaign.id;
      const pell = await ctx.build.character(m.h.campaign, { owner: 'gm', name: 'Pell', kind: 'hireling' });
      const give = (encounterId: string, name: string, to = m.h.wren.id) =>
        ctx.as('gm', giveFind, { campaignId, to, placeId: m.market.id, things: [{ name, qty: 1 }], coins: {}, rows: [], encounterId });
      const lines = async (who: Who, name: string) => (await logRead(ctx, who, campaignId)).events.filter((e) => e.targetTable === 'inventory_lines' && JSON.stringify([e.before, e.after]).includes(name)).map((e) => e.type);
      const fight = await met(ctx, m, [m.h.wren]);
      const sent = await give(fight.id, 'Tar lantern');
      expect([await lines('playerA', 'Tar lantern'), await lines('playerB', 'Tar lantern')], ctx.side).toEqual([['find.give'], []]);
      await ctx.as('gm', undoFind, { campaignId, eventId: sent.eventId });
      expect([await lines('playerA', 'Tar lantern'), await lines('playerB', 'Tar lantern')].map((l) => l.length), `the Undo (${ctx.side})`).toEqual([2, 0]);
      const carried = await give(fight.id, 'Tin whistle', pell.id);
      await ctx.as('gm', undoFind, { campaignId, eventId: carried.eventId });
      expect([await lines('playerA', 'Tin whistle'), await lines('playerB', 'Tin whistle')], `a hireling's, and its Undo (${ctx.side})`).toEqual([[], []]);
      expect(await lines('gm', 'Tin whistle'), `the GM reads both (${ctx.side})`).toHaveLength(2);
      const all = await met(ctx, m, null);
      await give(all.id, 'Bog candle');
      expect(await lines('playerB', 'Bog candle'), ctx.side).toEqual(['find.give']);
    },
  },
  {
    says: "with Ash left in the town and Wren on the road, each player reads their own fight, and the words shown for it, and nothing of the other's, both wait for the GM, and the fight in the town still waits when the expedition has ended",
    mirrors: mirrors('private.gm_scene_part_waiting_encounters, private.gm_scene_part_met_places, private.waiting_encounter_rules'),
    async run(ctx) {
      const m = await inTown(ctx);
      const campaignId = m.h.campaign.id;
      await leaveWithout(ctx, m, m.h.ash, m.hut);
      const road = await met(ctx, m, null, m.hut);
      const docks = await met(ctx, m, [m.h.ash]);
      expect((await cards(ctx, m)).met.map((c) => c.encounter.id).sort(), ctx.side).toEqual([road.id, docks.id].sort());
      const named = (card: WaitingEncounter, otherName: string) => ctx.as('gm', answerSurprise, { campaignId, encounterId: card.id, run: 1, otherName, answer: 'others' });
      await named(road, 'Road owl');
      await named(docks, 'Dock thief');
      const reads = async (who: Who) => leaksIn((await allOf(ctx, who, m)).join(''), ['Road owl', 'Dock thief']);
      expect([await reads('playerA'), await reads('playerB')], ctx.side).toEqual([['Road owl'], ['Dock thief']]);
      // A check of the town made after the others left: the one who stayed is in its fight, so they read its words.
      const late = await hitInTown(ctx, m);
      const lateCard = await ctx.as('gm', queueEncounter, { campaignId, result: late, who: idsOf([m.h.ash]) });
      await ctx.as('gm', showCheckWords, { campaignId, resultId: late.id, words: 'Knives by the water' });
      const wordsFor = async (who: Who) => [
        (await ctx.read(who, (db) => loadRevealedWords(db, campaignId)))?.map((w) => w.words),
        (await logRead(ctx, who, campaignId)).all.includes('Knives by the water'),
      ];
      expect([await wordsFor('playerA'), await wordsFor('playerB')], `the words shown (${ctx.side})`).toEqual([[[], false], [['Knives by the water'], true]]);
      await ctx.as('gm', dismissEncounter, { campaignId, encounter: lateCard });
      await endTrip(ctx, m);
      expect((await cards(ctx, m)).met.map((c) => c.encounter.id), `the expedition over (${ctx.side})`).toEqual([docks.id]);
      expect(await reads('playerA'), `the traveller, home again (${ctx.side})`).toEqual(['Road owl']);
    },
  },
  {
    says: 'one who stayed hears nothing of a fight they are not in when the expedition ends, also of an expedition that started at no place, whose group has no number to tell it by',
    mirrors: { ...mirrors(''), rule: 'private.trip_told in supabase/migrations/20270102001473_town_2683_dawn_and_stayed.sql' },
    async run(ctx) {
      const m = await inTown(ctx);
      const campaignId = m.h.campaign.id;
      await ctx.as('gm', startExpedition, { campaignId, mode: 'wilderness', who: idsOf([m.h.wren]) });
      await surprise(ctx, await met(ctx, m, [m.h.wren]));
      const reads = async (who: Who) => leaksIn((await logRead(ctx, who, campaignId)).all, ['Dock thief']);
      expect([await reads('playerA'), await reads('playerB')], `on the road (${ctx.side})`).toEqual([['Dock thief'], []]);
      await endTrip(ctx, m);
      expect(await reads('playerB'), `the expedition over (${ctx.side})`).toEqual([]);
      await ctx.as('gm', startExpedition, { campaignId, mode: 'wilderness', who: idsOf([m.h.wren, m.h.ash]) });
      expect(await reads('playerB'), `on the next one (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "in a split party in a town the players of all who are picked read the fight, whichever group they are in; on an expedition an encounter is the group's as before, and its card says nothing of who was picked",
    mirrors: mirrors('private.who_is_in_encounter, private.gm_scene_part_waiting_encounters'),
    async run(ctx) {
      const reads = async (m: Market, who: Who) => leaksIn((await allOf(ctx, who, m)).join(''), FIGHT).length > 0;
      const m = await inTheMarket(ctx);
      const whole = await met(ctx, m, null);
      const [row] = await ctx.read('gm', async (db) => ((await db.rpc('scene_for_gm' as 'scene_for_players', { campaign: m.h.campaign.id })).data as unknown as { parts: { waiting_encounters: object[] } }).parts.waiting_encounters);
      expect('who' in row!, ctx.side).toBe(false);
      await surprise(ctx, whole);
      expect([await reads(m, 'playerA'), await reads(m, 'playerB')], `the whole party (${ctx.side})`).toEqual([true, true]);

      const split = await inTheMarket(ctx);
      await apart(ctx, split.h);
      await surprise(ctx, await ctx.as('gm', meetEncounter, { campaignId: split.h.campaign.id, placeId: split.market.id, pieces: [THIEF], group: 1 }));
      expect([await reads(split, 'playerA'), await reads(split, 'playerB')], `the first group's (${ctx.side})`).toEqual([true, false]);
      await surprise(ctx, await met(ctx, split, [split.h.wren, split.h.ash]));
      expect(await reads(split, 'playerB'), `both picked (${ctx.side})`).toBe(true);
    },
  },
  {
    says: "a town's hit that the GM shows by hand is for those in its encounter and the GM: the player of Wren, who is in it, reads the result and its lines; the player of one who is not reads neither, in the town or away, and its Undo is not told either",
    mirrors: last('private.who_reads_hit, private.check_result_untold_to'),
    async run(ctx) {
      for (const away of [false, true]) {
        const m = await inTown(ctx);
        const campaignId = m.h.campaign.id;
        if (away) await leaveWithout(ctx, m, m.h.wren, m.hut);
        const hit = await hitInTown(ctx, m);
        await ctx.as('gm', queueEncounter, { campaignId, result: hit, who: idsOf([m.h.wren]) });
        const before = await allOf(ctx, 'playerB', m);
        const of = `${away ? 'away' : 'in the town'} (${ctx.side})`;
        const left = async (when: string) => {
          for (const [at, text] of (await allOf(ctx, 'playerB', m)).entries()) expect(newParts(before[at]!, text), `read ${at}, ${when}, ${of}`).toEqual([]);
        };
        const shown = await showHit(ctx, m, hit.id);
        await left('shown by hand');
        expect([await rowsOfHit(ctx, 'playerA', m, hit.id), await rowsOfHit(ctx, 'playerB', m, hit.id), await rowsOfHit(ctx, 'gm', m, hit.id)], of).toEqual([[1, true], [0, false], [1, true]]);
        await undoOf(ctx, m, 'check_results', shown.id, 'check.reveal');
        await left('hidden again');
        expect((await rowsOfHit(ctx, 'playerA', m, hit.id))[0], of).toBe(0);
      }
    },
  },
  {
    says: 'the encounter that stands says who reads a hit, not a later one that was undone; with every one undone the hit stays with those who were picked last, and a hit with nobody picked is for every member',
    mirrors: last('private.who_reads_hit'),
    async run(ctx) {
      const m = await inTown(ctx);
      const campaignId = m.h.campaign.id;
      const hit = await hitInTown(ctx, m);
      const queue = (who: CharacterHandle) => ctx.as('gm', queueEncounter, { campaignId, result: hit, who: idsOf([who]) });
      await showHit(ctx, m, hit.id);
      const readers = async () => [(await rowsOfHit(ctx, 'playerA', m, hit.id))[0], (await rowsOfHit(ctx, 'playerB', m, hit.id))[0]];
      expect(await readers(), `nobody picked (${ctx.side})`).toEqual([1, 1]);
      const first = await queue(m.h.wren);
      expect(await readers(), `Wren picked (${ctx.side})`).toEqual([1, 0]);
      await undoOf(ctx, m, 'waiting_encounters', first.id, 'encounter.queue');
      const second = await queue(m.h.ash);
      expect(await readers(), `Ash picked (${ctx.side})`).toEqual([0, 1]);
      await undoOf(ctx, m, 'waiting_encounters', second.id, 'encounter.queue');
      expect(await readers(), `both undone (${ctx.side})`).toEqual([0, 1]);
      await undoOf(ctx, m, 'waiting_encounters', first.id, 'event.undo');
      expect(await readers(), `the first put back (${ctx.side})`).toEqual([1, 0]);
    },
  },
  {
    says: 'an encounter in a town needs somebody in it, each a character of this campaign in play; a player starts none',
    mirrors: mirrors('private.waiting_encounter_rules'),
    async run(ctx) {
      const m = await inTown(ctx);
      const other = await inTown(ctx);
      await expect(met(ctx, m, []), ctx.side).rejects.toThrow('Pick who is in it.');
      await expect(met(ctx, m, [m.h.wren, other.h.ash]), ctx.side).rejects.toThrow('campaign');
      await ctx.refused('playerA', meetEncounter, { campaignId: m.h.campaign.id, placeId: m.market.id, pieces: [THIEF], who: idsOf([m.h.wren]) });
      const twice = await met(ctx, m, [m.h.wren, m.h.wren]);
      expect(twice.who, ctx.side).toEqual([m.h.wren.id]);
      expect(await ctx.stored('waiting_encounters', { campaign_id: m.h.campaign.id }), ctx.side).toHaveLength(1);
    },
  },
];
