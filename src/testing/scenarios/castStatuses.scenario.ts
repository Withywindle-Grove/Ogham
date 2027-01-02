// A cast that puts its status on people (MGT3, #1002; mgt-71, mgt-72; hard rule 5): the cast, each status and the ring of
// a concentration spell are one change with one Undo; the database reads for itself what the spell puts on, on whom it
// may go and how often a power may be used. The rule for a person who has the status already is one table,
// src/testing/castAgainCases.ts, which the device's `renewOrAdd` is tested on too.
import { expect } from 'vitest';
import { castSpell, setSpells, uncastSpell, type CastEffect } from '../../modules/characters/magicState.ts';
import { addStatus, removeStatus } from '../../modules/expedition/statusPlay.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { retireCampaign } from '../../core/campaignCommands.ts';
import { RETIRED } from '../../core/commands.ts';
import { describeEntry, groupEntries, loadLog, loadLogNames, type LogNames } from '../../core/events.ts';
import { CAST_AGAIN_CASES } from '../castAgainCases.ts';
import { CAST_SECRETS, castPack, conditionFor, spellFor, type CastPackParts } from './castPack.ts';
import { leaksIn, logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import type { CharacterHandle, Row } from './sceneBuilder.ts';

const mirrors = {
  rule: 'public.cast_spell (newest: supabase/migrations/20270102000130_magic_2386_log_cast_way.sql), private.power_of and private.status_rules (supabase/migrations/20261228000020_mgt3_1002_cast_statuses.sql), private.cast_statuses (20270102002340_fix_2668_cast_reads_patches_as_app.sql) and private.entry_forms (20270102002350_fix_2877_patch_by_old_id.sql)',
  test: 'supabase/tests/mgt3-1002-cast-statuses.test.ts',
};

const TWO_TURNS = { timer: { seconds: 1200, unit: 'turn' }, untilRest: false, figures: { level: 3 } };
export const on = (targets: string[], conditionId: string | null, more: Partial<CastEffect> = {}): CastEffect => ({ targets, conditionId, length: TWO_TURNS, cumulative: null, concentration: false, ...more });

interface Party {
  campaignId: string;
  /** Player A's caster, every spell of the pack ready twice. */
  wren: CharacterHandle;
  /** Player B's character. */
  ash: CharacterHandle;
}

const refOf = (who: CharacterHandle) => ({ id: who.id, campaignId: who.campaignId, ownerUserId: who.ownerId });

export async function party(ctx: ScenarioContext, more: CastPackParts = {}): Promise<Party> {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens', level: 1, classes: [{ classRef: 'mere-walker', level: 1, xp: 0 }], spell_book: ['glimmer', 'crow-step', 'heron-step', 'eel-grip'] });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash Fenwick' });
  const pack = castPack(more);
  const packId = await ctx.as('gm', importPack, { pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const ids = ['fen-ward', 'moth-call', 'own-shell', 'rook-mark', 'rust-word', 'steady-flame', 'long-gaze', 'plain-spark'];
  await ready(ctx, wren, [...ids, 'unmake-fear', ...new Set(CAST_AGAIN_CASES.map(spellFor))]);
  return { campaignId: campaign.id, wren, ash };
}

export const ready = (ctx: ScenarioContext, wren: CharacterHandle, spells: string[], times = 2) =>
  ctx.as('gm', setSpells, { character: refOf(wren), ready: spells.flatMap((spell) => Array.from({ length: times }, () => ({ spell, level: 1 }))), spellsCast: {} });

export const cast = (ctx: ScenarioContext, wren: CharacterHandle, spell: string, effect: CastEffect | null = null, who: Who = 'playerA') =>
  ctx.as(who, castSpell, { character: refOf(wren), spell, level: 1, effect });

/** The words a refused cast answers; fails when the cast goes through. */
export async function whyNot(ctx: ScenarioContext, wren: CharacterHandle, spell: string, effect: CastEffect | null = null): Promise<string> {
  const said = await cast(ctx, wren, spell, effect).then(() => null, (error: Error) => error.message);
  if (said === null) throw new Error(`The cast of ${spell} went through (${ctx.side})`);
  return said.replace(/^.*\([^)]*\): \S+, /, '');
}

/** A person's statuses that are on, oldest first. */
const statuses = async (ctx: ScenarioContext, who: { id: string }): Promise<Row[]> =>
  (await ctx.stored('character_statuses', { actor_id: who.id, undone: false })).filter((s) => s.ended_at === null).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
export const names = async (ctx: ScenarioContext, who: { id: string }) => (await statuses(ctx, who)).map((s) => s.name).sort();
const spent = async (ctx: ScenarioContext, wren: CharacterHandle) => (await ctx.stored('character_play', { actor_id: wren.id }))[0]!.spells_cast;
const castLine = (ctx: ScenarioContext, wren: CharacterHandle) => newestLine(ctx, { campaignId: wren.campaignId, table: 'character_play', id: wren.id }, 'character.castSpell');
const undoCast = async (ctx: ScenarioContext, wren: CharacterHandle, who: Who = 'playerA') => ctx.undo(who, { campaignId: wren.campaignId, eventId: await castLine(ctx, wren) });

/** The simple log as a person reads it, newest first. */
const lines = (ctx: ScenarioContext, who: Who, campaignId: string, more: Partial<LogNames> = {}) =>
  ctx.read(who, async (db, user) => {
    const [log, logNames] = [await loadLog(db, campaignId), { ...(await loadLogNames(db, campaignId, user.id)), ...more }];
    return groupEntries(log?.events ?? []).map((entry) => describeEntry(entry, logNames, createAppRegistry()));
  });

export const REFUSED ="That spell doesn't put that status on anyone.";
const NOT_HERE = "Someone you chose isn't in your party now. Choose again.";

export const scenarios: Scenario[] = [
  {
    says: "a cast puts its status on each person marked, the caster, a hireling and an animal too, once each, with the spell's length; one Undo by the caster takes all of it back",
    mirrors,
    async run(ctx) {
      const { campaignId, wren, ash } = await party(ctx);
      const campaign = { id: campaignId, name: '' };
      const pell = await ctx.build.character(campaign, { owner: 'gm', name: 'Pell', kind: 'hireling' });
      const mule = await ctx.build.character(campaign, { owner: 'gm', name: 'Bramble', kind: 'animal' });
      const more = await Promise.all(['Ode', 'Finch', 'Sedge', 'Tansy'].map((name) => ctx.build.character(campaign, { owner: 'playerB', name })));
      const eight = [wren, ash, pell, mule, ...more];
      await cast(ctx, wren, 'fen-ward', on([...eight.map((w) => w.id), ash.id], 'reed-warded'));
      for (const who of eight) {
        expect(await statuses(ctx, who), `${who.name} (${ctx.side})`).toMatchObject([
          { name: 'Reed-warded', condition_id: 'reed-warded', note: 'The reeds bend away', source: 'condition', total_seconds: 1200, unit: 'turn', length_figures: { level: 3 }, caster_id: wren.id, secret: false, concentration_id: null },
        ]);
      }
      expect(await spent(ctx, wren), ctx.side).toEqual({ '1:fen-ward': 1 });
      await undoCast(ctx, wren);
      for (const who of eight) expect(await statuses(ctx, who), `${who.name} after the Undo (${ctx.side})`).toEqual([]);
      expect(await spent(ctx, wren), ctx.side).toEqual({});
    },
  },
  {
    says: 'a cast with nobody marked, a cantrip and a spell with no status put nothing on anyone',
    mirrors,
    async run(ctx) {
      const { wren } = await party(ctx);
      await cast(ctx, wren, 'fen-ward', on([], 'reed-warded'));
      await cast(ctx, wren, 'plain-spark');
      await ctx.as('playerA', castSpell, { character: refOf(wren), spell: 'glimmer', level: 0, usesPerDay: 2 });
      expect(await statuses(ctx, wren), ctx.side).toEqual([]);
      expect(await spent(ctx, wren), ctx.side).toEqual({ '1:fen-ward': 1, '1:plain-spark': 1, '0:glimmer': 1 });
      await ctx.as('playerA', uncastSpell, { character: refOf(wren), spell: 'fen-ward', level: 1 });
      expect(await spent(ctx, wren), ctx.side).toEqual({ '1:plain-spark': 1, '0:glimmer': 1 });
    },
  },
  {
    says: 'a person who has the status already: each case of the shared table, the answer that renewOrAdd gives',
    mirrors,
    async run(ctx) {
      const { wren, ash } = await party(ctx);
      for (const c of CAST_AGAIN_CASES) {
        for (const st of await statuses(ctx, ash)) await ctx.as('gm', removeStatus, { character: refOf(ash), status: { id: String(st.id), version: Number(st.version) } as never });
        const condition = conditionFor(c.grows);
        if (c.before !== 'none') {
          // Put on by a cast an hour ago, as the stored row says, so that a time started again is seen.
          await cast(ctx, wren, spellFor(c), on([ash.id], condition, { length: { timer: { seconds: 600, unit: 'turn' }, untilRest: false, figures: null } }));
        }
        const [was] = await statuses(ctx, ash);
        if (c.before === 'ended') await ctx.as('gm', removeStatus, { character: refOf(ash), status: { id: String(was!.id), version: Number(was!.version) } as never });
        await cast(ctx, wren, spellFor(c), on([ash.id], condition));
        const now = await statuses(ctx, ash);
        expect(now, `${c.says} (${ctx.side})`).toHaveLength(1);
        const [is] = now;
        const grew = { stacks: c.grows === 'stacks' ? 2 : 1, level: c.grows === 'levels' ? 1 : null };
        const plain = { stacks: 1, level: c.grows === 'levels' ? 0 : null };
        expect({ same: is!.id === was?.id, stacks: is!.stacks, level: is!.level, total_seconds: is!.total_seconds }, `${c.says} (${ctx.side})`).toEqual(
          { add: { same: false, ...plain, total_seconds: 1200 }, renew: { same: true, ...plain, total_seconds: 1200 }, asCondition: { same: true, ...grew, total_seconds: 600 } }[c.answer],
        );
        // Every casting comes back, so the next case has its two.
        await ready(ctx, wren, [...new Set(CAST_AGAIN_CASES.map(spellFor))]);
      }
    },
  },
  {
    says: "a status started again goes back to the time it had by the cast's Undo",
    mirrors,
    async run(ctx) {
      const { wren, ash } = await party(ctx);
      await cast(ctx, wren, 'fen-ward', on([ash.id], 'reed-warded', { length: { timer: { seconds: 600, unit: 'turn' }, untilRest: false, figures: null } }));
      await cast(ctx, wren, 'fen-ward', on([ash.id], 'reed-warded'));
      expect(await statuses(ctx, ash), ctx.side).toMatchObject([{ total_seconds: 1200 }]);
      await undoCast(ctx, wren);
      expect(await statuses(ctx, ash), ctx.side).toMatchObject([{ total_seconds: 600, length_figures: null }]);
    },
  },
  {
    says: 'a cast is refused, and nothing changes, for someone outside the party, a status not the spell’s, one for things, a secret one, and a spell on the caster alone put on another',
    mirrors,
    async run(ctx) {
      const { campaignId, wren, ash } = await party(ctx);
      const campaign = { id: campaignId, name: '' };
      const elsewhere = await ctx.build.character(await ctx.build.campaign(), { owner: 'playerB' });
      const draft = await ctx.build.character(campaign, { owner: 'playerB', name: 'Draft', approval: 'draft' });
      const dead = await ctx.build.character(campaign, { owner: 'playerB', name: 'Dead', status: 'dead' });
      const gone = await ctx.build.character(campaign, { owner: 'playerB', name: 'Gone', status: 'archived' });
      for (const who of [elsewhere, draft, dead, gone]) expect(await whyNot(ctx, wren, 'fen-ward', on([ash.id, who.id], 'reed-warded')), `${who.name} (${ctx.side})`).toBe(NOT_HERE);
      expect(await whyNot(ctx, wren, 'fen-ward', on([ash.id], 'fen-bold')), ctx.side).toBe(REFUSED);
      expect(await whyNot(ctx, wren, 'plain-spark', on([ash.id], 'reed-warded')), ctx.side).toBe(REFUSED);
      expect(await whyNot(ctx, wren, 'rust-word', on([ash.id], 'rusted')), ctx.side).toBe(REFUSED);
      expect(await whyNot(ctx, wren, 'fen-ward', on([ash.id], 'no-such-thing')), ctx.side).toBe(REFUSED);
      // The same words as for one the setting does not have: the answer does not tell that a secret one is there.
      expect(await whyNot(ctx, wren, 'rook-mark', on([ash.id], 'rook-claimed')), ctx.side).toBe(REFUSED);
      expect(await whyNot(ctx, wren, 'own-shell', on([ash.id], 'reed-warded')), ctx.side).toBe('That spell is on the caster alone.');
      expect(await spent(ctx, wren), ctx.side).toEqual({});
      expect([await names(ctx, ash), await names(ctx, wren)], ctx.side).toEqual([[], []]);
      for (const who of ['playerA', 'playerB'] as const) expect(leaksIn((await logRead(ctx, who, campaignId)).all, CAST_SECRETS), `${who} (${ctx.side})`).toEqual([]);
      await cast(ctx, wren, 'own-shell', on([wren.id], 'reed-warded'));
      expect(await names(ctx, wren), ctx.side).toEqual(['Reed-warded']);
    },
  },
  {
    says: 'a patch that players are not sent changes neither a refused nor an accepted cast, for the GM too; one that they are sent counts',
    mirrors,
    async run(ctx) {
      for (const who of ['playerA', 'gm'] as Who[]) {
        const { wren, ash } = await party(ctx);
        const at = `${who} (${ctx.side})`;
        await expect(cast(ctx, wren, 'plain-spark', on([ash.id], 'fen-bold'), who), at).rejects.toThrow(REFUSED);
        // The device says "concentration", as the closed patch does: no ring.
        await cast(ctx, wren, 'fen-ward', on([ash.id], 'reed-warded', { concentration: true }), who);
        expect([await names(ctx, ash), await names(ctx, wren)], at).toEqual([['Reed-warded'], []]);
        await cast(ctx, wren, 'long-gaze', on([ash.id], 'fen-bold', { concentration: true }), who);
        expect([await names(ctx, ash), await names(ctx, wren)], at).toEqual([['Fen-bold', 'Reed-warded'], ['Long gaze']]);
      }
    },
  },
  {
    says: 'a status that a patch hides under its old id is refused as a secret one; an old id that another condition still has hides that one alone',
    mirrors,
    async run(ctx) {
      const { wren, ash } = await party(ctx);
      await ready(ctx, wren, ['bog-grip', 'dew-breath']);
      expect(await whyNot(ctx, wren, 'bog-grip', on([ash.id], 'bog-held')), ctx.side).toBe(REFUSED);
      await cast(ctx, wren, 'dew-breath', on([ash.id], 'dew-chilled'));
      expect(await names(ctx, ash), ctx.side).toEqual(['Dew-chilled']);
    },
  },
  {
    says: "the reversed way's own status goes on by the reversed way, and by neither way one that no way gives",
    mirrors,
    async run(ctx) {
      const { wren, ash } = await party(ctx);
      await cast(ctx, wren, 'unmake-fear', on([ash.id], 'frighted'));
      expect(await names(ctx, ash), ctx.side).toEqual(['Frighted']);
      expect(await whyNot(ctx, wren, 'unmake-fear', on([ash.id], 'reed-warded')), ctx.side).toBe(REFUSED);
    },
  },
  {
    says: 'a concentration spell puts a ring with its name on the caster; a second one ends the first ring and its statuses in the same change, and its Undo brings them back',
    mirrors,
    async run(ctx) {
      const { campaignId, wren, ash } = await party(ctx);
      const pell = await ctx.build.character({ id: campaignId, name: '' }, { owner: 'gm', name: 'Pell', kind: 'hireling' });
      await cast(ctx, wren, 'fen-ward', on([ash.id], 'reed-warded'));
      await cast(ctx, wren, 'steady-flame', on([ash.id, pell.id], 'fen-bold', { concentration: true }));
      const [ring] = await statuses(ctx, wren);
      expect(ring, ctx.side).toMatchObject({ name: 'Steady flame', concentration_id: ring!.id, condition_id: null, total_seconds: 1200, caster_id: wren.id });
      expect((await statuses(ctx, pell))[0], ctx.side).toMatchObject({ name: 'Fen-bold', concentration_id: ring!.id });
      // The pack writes this one's concentration as its duration; the device says nothing of it.
      await cast(ctx, wren, 'long-gaze', null);
      expect([await names(ctx, wren), await names(ctx, ash), await names(ctx, pell)], ctx.side).toEqual([['Long gaze'], ['Reed-warded'], []]);
      await undoCast(ctx, wren);
      expect([await names(ctx, wren), await names(ctx, ash), await names(ctx, pell)], `after the Undo (${ctx.side})`).toEqual([['Steady flame'], ['Fen-bold', 'Reed-warded'], ['Fen-bold']]);
    },
  },
  {
    says: 'the GM takes the ring off, and only the ring goes',
    mirrors,
    async run(ctx) {
      const { wren, ash } = await party(ctx);
      await cast(ctx, wren, 'steady-flame', on([ash.id], 'fen-bold', { concentration: true }));
      const [ring] = await statuses(ctx, wren);
      await ctx.as('gm', removeStatus, { character: refOf(wren), status: { id: String(ring!.id), version: Number(ring!.version) } as never });
      expect([await names(ctx, wren), await names(ctx, ash)], ctx.side).toEqual([[], ['Fen-bold']]);
    },
  },
  {
    says: "a power's use puts its status on another person, and one Undo takes back both (#2691)",
    mirrors,
    async run(ctx) {
      const { wren, ash } = await party(ctx);
      await cast(ctx, wren, 'crow-step', on([ash.id], 'reed-warded'));
      expect([await names(ctx, ash), await spent(ctx, wren)], ctx.side).toEqual([['Reed-warded'], { '1:crow-step': 1 }]);
      await undoCast(ctx, wren);
      expect([await names(ctx, ash), await spent(ctx, wren)], ctx.side).toEqual([[], {}]);
    },
  },
  {
    says: "a power picked from a list is used up to its limit and no further, whatever the device says, its own limit before the class's; a rest gives it back",
    mirrors,
    async run(ctx) {
      const { wren, ash } = await party(ctx);
      await cast(ctx, wren, 'crow-step', on([ash.id], 'reed-warded'));
      expect(await names(ctx, ash), ctx.side).toEqual(['Reed-warded']);
      await ctx.as('playerA', castSpell, { character: refOf(wren), spell: 'crow-step', level: 1, usesPerDay: 9 });
      expect(await whyNot(ctx, wren, 'crow-step'), ctx.side).toBe('Every casting of that spell is spent.');
      await expect(ctx.as('playerA', castSpell, { character: refOf(wren), spell: 'crow-step', level: 1, usesPerDay: 9 }), ctx.side).rejects.toThrow('is spent');
      await cast(ctx, wren, 'heron-step');
      expect(await whyNot(ctx, wren, 'heron-step'), ctx.side).toBe('Every casting of that spell is spent.');
      // Listed at level 2 only: no power at level 1, whatever level the device names.
      expect(await whyNot(ctx, wren, 'eel-grip'), ctx.side).toBe("That spell isn't ready.");
      await ctx.as('gm', setSpells, { character: refOf(wren), spellsCast: {} });
      await cast(ctx, wren, 'crow-step');
      expect(await spent(ctx, wren), ctx.side).toEqual({ '1:crow-step': 1 });
    },
  },
  {
    says: "a power whose limit the pack gives in words alone has no count of its own: the class's uses a day stand (#2520)",
    mirrors,
    async run(ctx) {
      const { campaignId } = await party(ctx);
      const hero = await ctx.build.character({ id: campaignId, name: '' }, { owner: 'playerA', name: 'Tansy', level: 1, classes: [{ classRef: 'mere-walker', level: 1, xp: 0 }], spell_book: ['mud-tongue'] });
      await cast(ctx, hero, 'mud-tongue');
      await cast(ctx, hero, 'mud-tongue');
      expect(await whyNot(ctx, hero, 'mud-tongue'), ctx.side).toBe('Every casting of that spell is spent.');
      expect(await spent(ctx, hero), ctx.side).toEqual({ '1:mud-tongue': 2 });
    },
  },
  {
    says: 'a power is cast from the first level of its own limit and not before; where an option may give that level, the device decides',
    mirrors,
    async run(ctx) {
      const { campaignId } = await party(ctx);
      const book = ['late-tide', 'early-tide', 'odd-tide'];
      const heroAt = (level: number) =>
        ctx.build.character({ id: campaignId, name: '' }, { owner: 'playerA', name: `Tansy of level ${level}`, level, classes: [{ classRef: 'mere-walker', level, xp: 0 }], spell_book: book });
      const early = await heroAt(2);
      expect(await whyNot(ctx, early, 'late-tide'), ctx.side).toBe("That spell isn't ready.");
      await cast(ctx, early, 'early-tide');
      await cast(ctx, early, 'odd-tide');
      expect(await spent(ctx, early), ctx.side).toEqual({ '1:early-tide': 1, '1:odd-tide': 1 });
      const grown = await heroAt(3);
      await cast(ctx, grown, 'late-tide');
      expect(await whyNot(ctx, grown, 'late-tide'), ctx.side).toBe('Every casting of that spell is spent.');
    },
  },
  {
    says: 'a player adds no other status, takes none off another player’s character, and casts no other player’s spell',
    mirrors,
    async run(ctx) {
      const { campaignId, wren, ash } = await party(ctx);
      await cast(ctx, wren, 'fen-ward', on([ash.id], 'reed-warded'));
      const [ward] = await statuses(ctx, ash);
      await ctx.refused('playerA', addStatus, { target: { campaignId, characters: [refOf(wren)], secret: false }, status: { name: 'Reed-warded', condition: null, timer: null, secret: false } });
      await ctx.refused('playerA', removeStatus, { character: refOf(ash), status: { id: String(ward!.id), version: Number(ward!.version) } as never });
      for (const who of ['playerB', 'outsider'] as const) await ctx.refused(who, castSpell, { character: refOf(wren), spell: 'fen-ward', level: 1, effect: on([ash.id], 'reed-warded') });
      await cast(ctx, wren, 'fen-ward', on([wren.id], 'reed-warded'), 'gm');
      expect([await names(ctx, wren), await names(ctx, ash)], ctx.side).toEqual([['Reed-warded'], ['Reed-warded']]);
    },
  },
  {
    says: "a condition's hidden time goes to the GM's table and to no player; cast again, its Undo gives the first one back",
    mirrors,
    async run(ctx) {
      const { campaignId, wren, ash } = await party(ctx);
      await cast(ctx, wren, 'moth-call', on([ash.id], 'moth-led', { length: { timer: { seconds: 5400, unit: 'turn' }, untilRest: false, figures: { roll: 9 } } }));
      const [first] = await statuses(ctx, ash);
      expect(first, ctx.side).toMatchObject({ name: 'Moth-led', secret: true, ends_at: null, total_seconds: null, unit: null, length_figures: null });
      expect(await ctx.stored('status_secrets', { id: String(first!.id) }), ctx.side).toMatchObject([{ total_seconds: 5400, unit: 'turn', length_figures: { roll: 9 } }]);
      for (const who of ['playerA', 'playerB'] as const) expect(leaksIn((await logRead(ctx, who, campaignId)).all, ['5400', '"roll"']), `${who} (${ctx.side})`).toEqual([]);
      await cast(ctx, wren, 'moth-call', on([ash.id], 'moth-led'));
      const [second] = await statuses(ctx, ash);
      expect(second!.id === first!.id, ctx.side).toBe(false);
      await undoCast(ctx, wren);
      expect((await statuses(ctx, ash)).map((s) => s.id), ctx.side).toEqual([first!.id]);
    },
  },
  {
    says: "the toast's take-back is refused while the cast's status is on, and the log's Undo works, the GM's too",
    mirrors,
    async run(ctx) {
      const { wren, ash } = await party(ctx);
      await cast(ctx, wren, 'fen-ward', on([ash.id], 'reed-warded'));
      await expect(ctx.as('playerA', uncastSpell, { character: refOf(wren), spell: 'fen-ward', level: 1 }), ctx.side).rejects.toThrow('put a status on someone. Take the cast back in the Log.');
      await undoCast(ctx, wren, 'gm');
      expect([await names(ctx, ash), await spent(ctx, wren)], ctx.side).toEqual([[], {}]);
    },
  },
  {
    says: "a cast the reversed way, chosen at the cast, keeps the way on its own line alone; the log names it by the reversed name the reader has, and its Undo gives the casting back",
    mirrors,
    async run(ctx) {
      const { campaignId, wren, ash } = await party(ctx);
      const input = { character: refOf(wren), spell: 'unmake-fear', level: 1 };
      await ctx.as('playerA', castSpell, input);
      await ctx.as('playerA', castSpell, { ...input, reversedAtCast: true, effect: on([ash.id], 'frighted') });
      const reasons = async (table: string) => (await ctx.stored('events', { campaign_id: campaignId, type: 'character.castSpell', target_table: table })).sort((a, b) => Number(a.seq) - Number(b.seq)).map((e) => e.reason);
      expect([await reasons('character_play'), await reasons('character_statuses')], ctx.side).toEqual([[null, 'way:reversed'], [null]]);
      expect(await spent(ctx, wren), ctx.side).toEqual({ '1:unmake-fear': 2 });
      const spells = { spells: new Map([['unmake-fear', 'Unmake fear']]), reversedSpells: new Map([['unmake-fear', 'Make fear']]) };
      for (const who of ['playerB', 'gm'] as const) {
        const casts = (await lines(ctx, who, campaignId, spells)).filter((l) => l.includes(' cast ')).map((l) => l.replace(/^.* cast /, ''));
        expect(casts, `${who} (${ctx.side})`).toEqual(['Make fear for Wren of the Lantern Wardens, on Ash Fenwick.', 'Unmake fear for Wren of the Lantern Wardens.']);
        const unnamed = (await lines(ctx, who, campaignId)).filter((l) => l.includes(' cast '));
        expect(unnamed.every((l) => l.includes(' cast a level 1 spell for ')), `${who}, no names (${ctx.side})`).toBe(true);
      }
      await undoCast(ctx, wren);
      expect([await spent(ctx, wren), await names(ctx, ash)], ctx.side).toEqual([{ '1:unmake-fear': 1 }, []]);
    },
  },
  {
    says: 'a cast in a retired campaign is refused by the database too, and spends no casting and puts nothing on anyone',
    mirrors,
    async run(ctx) {
      const { campaignId, wren, ash } = await party(ctx);
      await ctx.as('gm', retireCampaign, { campaignId });
      // Called directly: runCommand would refuse on the device, before the database is asked.
      const said = await ctx.read('playerA', async (db) => await db.rpc('cast_spell', { actor: wren.id, spell: 'fen-ward', spell_level: 1, change: 1, targets: [ash.id], condition_id: 'reed-warded' }));
      expect(said.error?.message, ctx.side).toBe(RETIRED);
      expect([await spent(ctx, wren), await names(ctx, ash)], ctx.side).toEqual([{}, []]);
    },
  },
  {
    says: 'the log names the spell and the people, and its Undo is one line',
    mirrors,
    async run(ctx) {
      const { campaignId, wren, ash } = await party(ctx);
      await cast(ctx, wren, 'steady-flame', on([wren.id, ash.id], 'fen-bold', { concentration: true }));
      const said = (await lines(ctx, 'playerB', campaignId)).find((l) => l.includes(' cast '));
      expect(said, ctx.side).toMatch(/ cast .+ for Wren of the Lantern Wardens, on (Wren of the Lantern Wardens and Ash Fenwick|Ash Fenwick and Wren of the Lantern Wardens)\.$/);
      await undoCast(ctx, wren);
      expect((await lines(ctx, 'playerB', campaignId))[0], ctx.side).toMatch(/ undid a cast for Wren of the Lantern Wardens\.$/);
    },
  },
];
