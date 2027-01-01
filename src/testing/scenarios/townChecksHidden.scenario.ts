// What a town's encounter checks tell a player: nothing (#2277; docs/specs/town.md, TWN13, L13). The world: stiltMarket.ts,
// with a day check and a night check of the setting, and tables of the town's own. Every name is invented.
import { expect } from 'vitest';
import { setRegionSwitch } from '../../modules/expedition/placeRules.ts';
import { recordCheck, setCheckRoll, type CheckResult } from '../../modules/expedition/reminderPlay.ts';
import { readSceneForGm } from '../../modules/expedition/sceneForGm.ts';
import { townCheckKey } from '../../modules/expedition/townChecks.ts';
import { readEntries } from '../../modules/library/entryRead.ts';
import { arrive, atTheHeron, everything, row, show } from './heron.ts';
import { endTrip } from './inTown.ts';
import type { Row } from './sceneBuilder.ts';
import { leaksShown, logRead, newestLine, newParts, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import { everyRead, inTheMarket, type Market } from './stiltMarket.ts';

const mirrors = (rule: string) => ({ rule: `${rule} in supabase/migrations/20270102002010_town_2277_encounter_checks.sql`, test: 'supabase/tests/scenarios.test.ts (this scenario)' });

/** What a player may never read of the checks: their names, their tables, their chances (three figures, so that no count reads as one). */
const SECRETS = ['Lamps out', 'lamps-out', 'Eels at noon', 'eels-at-noon', 'stilt-crowd', 'stilt-dark', 'fog-table', 'd871', 'd872', 'd873'];
const chance = (die: string): Row => ({ die, on: [1] });
const SECTION: Row = {
  time: { startsAt: 6, parts: [{ id: 'day', name: 'Eel light', hours: 12 }, { id: 'night', name: 'Lamp light', hours: 12 }] },
  checks: [
    { id: 'eels-at-noon', name: 'Eels at noon', parts: ['day'], chance: chance('d871') },
    { id: 'lamps-out', name: 'Lamps out', parts: ['night'], chance: chance('d872'), onHit: { tableId: 'fog-table' } },
  ],
};
/** The rules, with the same section in an override of an optional rule too. */
const RULES: Row = { id: 'stilt-rules', name: 'Stilt rules', betweenAdventures: SECTION, byOption: { 'late-lamps': { betweenAdventures: { ...SECTION, byOption: { 'later-lamps': { checks: SECTION.checks } } } } } };
/** The town's own check says that it stands in for the setting's: an ordinary place would tell its chance (dec-7). */
const OWN_CHECK: Row = { replacesScheduled: true, chance: chance('d873'), tableId: 'stilt-crowd', atNight: { tableId: 'stilt-dark' } };

const marketWithChecks = (ctx: ScenarioContext) => inTheMarket(ctx, { text: [row('stilts', 'Every house stands on stilts.')], entry: { encounterCheck: OWN_CHECK }, more: { rulesSets: [RULES] } });
const roll = (ctx: ScenarioContext, m: Market, outcome: 'hit' | 'miss', secret = true): Promise<CheckResult> =>
  ctx.as('gm', recordCheck, { campaignId: m.h.campaign.id, record: { checkKey: townCheckKey(m.market.id, 'lamps-out'), name: 'Lamps out', source: 'location', outcome, modifiers: [], secret } });
const undoRoll = async (ctx: ScenarioContext, m: Market, rolled: CheckResult, type = 'check.record') =>
  ctx.undo('gm', { campaignId: m.h.campaign.id, eventId: await newestLine(ctx, { campaignId: m.h.campaign.id, table: 'check_results', id: rolled.id }, type) });
const turn = (ctx: ScenarioContext, m: Market, on: boolean) => ctx.as('gm', setRegionSwitch, { campaignId: m.h.campaign.id, packId: m.h.packId, entryId: 'market', which: 'encounters', on });

/** Everything a player's device can ask for, with every time that it changed; only the number of the read is left out. */
const allOf = async (ctx: ScenarioContext, who: Who, m: Market): Promise<string[]> => [
  JSON.stringify(JSON.parse((await everything(ctx, who, m.h)).all, (key, value: unknown) => (key === 'tick' ? undefined : value))),
  JSON.stringify(JSON.parse(await everyRead(ctx, who, m), (key, value: unknown) => (key === 'tick' ? undefined : value))),
  (await logRead(ctx, who, m.h.campaign.id)).all,
  await ctx.read(who, async (db) => {
    const rows = await Promise.all((['check_results', 'waiting_encounters', 'place_rule_switches', 'messages'] as const).map(async (table) => (await db.from(table as 'events').select('*').eq('campaign_id', m.h.campaign.id)).data));
    return readText([rows, await readEntries(db, { packIds: [m.h.packId], hidden: true })]);
  }),
];

export const scenarios: Scenario[] = [
  {
    says: "a town's check that is rolled, its table's row, its Undo, the town's switch and the switch's Undo change nothing that a player reads, not even the time that it changed; the GM reads each roll that stands (L13)",
    mirrors: mirrors('private.town_check_stays_gm, private.encounters_switch_quiet, private.gm_scene_town_encounters'),
    async run(ctx) {
      const m = await marketWithChecks(ctx);
      const rolls = () => ctx.read('gm', async (db) => {
        const read = await readSceneForGm(db, m.h.campaign.id);
        if (!read || read === 'refused') throw new Error(`The GM's Scene could not be read (${ctx.side})`);
        return read.value.town!.encounters.map((r) => [r.townId === m.market.id, r.checkId]);
      });
      for (const where of ['on the expedition', 'after it ended there'] as const) {
        if (where === 'after it ended there') await endTrip(ctx, m);
        const before = await allOf(ctx, 'playerA', m);
        const same = async (when: string) => {
          for (const [at, text] of (await allOf(ctx, 'playerA', m)).entries()) expect(newParts(before[at]!, text), `read ${at}, ${when}, ${where} (${ctx.side})`).toEqual([]);
        };
        const miss = await roll(ctx, m, 'miss');
        await same('a miss');
        await undoRoll(ctx, m, miss);
        await same('its Undo');
        expect(await rolls(), `undone, ${where} (${ctx.side})`).toEqual([]);
        const hit = await roll(ctx, m, 'hit');
        await ctx.as('gm', setCheckRoll, { campaignId: m.h.campaign.id, result: hit, tableId: 'fog-table', roll: '3', rowText: 'Fog off the fen' });
        await same('a hit and its row');
        expect(await rolls(), `rolled, ${where} (${ctx.side})`).toEqual([[true, 'lamps-out']]);
        await undoRoll(ctx, m, hit, 'check.setRoll');
        await undoRoll(ctx, m, hit);
        await same('the Undo of both');
        await turn(ctx, m, false);
        await same('the switch off');
        await turn(ctx, m, true);
        await same('the switch on');
      }
    },
  },
  {
    says: "no player ever reads the chance, the table or the name of a town's check: not in the setting's rules, not as the town's own check, not when Downtime starts, and not from a roll that a device sent as an open one; the hours of the day stay the players' to read (L13)",
    mirrors: mirrors('private.hidden_keys, private.visible_of, private.overrides_for_players, public.encounter_check_for_players, private.town_check_stays_gm'),
    async run(ctx) {
      const m = await marketWithChecks(ctx);
      // The town is shown: at an ordinary place its own check would be the players' to read now.
      const safe = async (when: string) => {
        for (const who of ['playerA', 'playerB'] as const) {
          const read = (await allOf(ctx, who, m)).join('');
          expect(leaksShown(read, SECRETS), `${who}, ${when} (${ctx.side})`).toEqual([]);
          expect(read, `${who}, the hours, ${when} (${ctx.side})`).toContain('Eel light');
        }
      };
      await show(ctx, m.h, m.market, 'stilts');
      expect((await everything(ctx, 'playerA', m.h)).encounter_check_for_players, ctx.side).toEqual([]);
      await safe('in the town');
      await roll(ctx, m, 'hit');
      await roll(ctx, m, 'hit', false);
      await safe('rolled');
      // The end of an expedition in a town starts Downtime, which opens every other check's result.
      await endTrip(ctx, m);
      await safe('Downtime started');
      await roll(ctx, m, 'miss');
      await safe('rolled in Downtime');
      // The GM's device has them whole.
      const rules = await ctx.read('gm', (db) => readEntries(db, { packIds: [m.h.packId], kinds: ['rulesSet'], hidden: true }));
      for (const word of ['Lamps out', 'fog-table', 'd871', 'Eel light', 'later-lamps']) expect(readText(rules), `${word} (${ctx.side})`).toContain(word);
    },
  },
  {
    says: 'a place outside a town still tells players the check that stands in there, as before',
    mirrors: mirrors('public.encounter_check_for_players'),
    async run(ctx) {
      const h = await atTheHeron(ctx);
      const gate = await h.place('gate');
      await arrive(ctx, gate);
      await show(ctx, h, gate, 'posts');
      expect((await everything(ctx, 'playerA', h)).encounter_check_for_players.map((r) => r.place_name), ctx.side).toEqual(['The Reed Gate']);
    },
  },
];
