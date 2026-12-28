// Who learns a trap's answer (#1668; docs/specs/scene-build.md, SB3, "A trap's reveal follows the new eye"; hard rule 5):
// only the group that was shown the row of the book's text the trap's hazard names (`hazards[].row`, docs/07 §2). The
// first scenario is the leak: the other group, and everyone before the show, read no answer, no log line and no note.
// Then the four rules of #1193 (a show on any visit; a hide changes nothing; Undo of the show hides the answer again; a
// trap with no row stays the GM's), a pack update that moves the hazards, two hazards with one name, and a public place.
// What the older shows still tell (place.showPiece) is in supabase/tests/m1b-1668-trap-told.test.ts and
// src/testing/fakeDb.trapHidden.test.ts. Every name is invented.
import { expect } from 'vitest';
import { addNote } from '../../core/notes.ts';
import { hideBookRow, loadBookRowEyes, showBookRow } from '../../modules/expedition/bookRowShows.ts';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { endExpedition, loadScene, startDowntime } from '../../modules/expedition/play.ts';
import { recordCheck } from '../../modules/expedition/reminderPlay.ts';
import { trapKey } from '../../modules/expedition/traps.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import type { CampaignHandle, CharacterHandle, PlaceHandle, Row, VisitHandle } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226021559_m1b_1668_trap_told.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m1b-1668-trap-told.test.ts' });

const FLAGSTONE: Row = { name: 'The mud pit', trigger: 'Stepped on', effect: 'Mud floods in', row: 'flagstone' };
const NET: Row = { name: 'The falling net', trigger: 'A cord pulled', row: 'net' };
/** A hazard whose words stand in no row the GM can show. */
const DAMP: Row = { name: 'The bad air', effect: 'Coughing' };

/** The invented pack: a chapel whose text has a row for each trap, and its hazards in this order. */
function chapelPack(hazards: Row[], version = '1.0.0', isPublic = false, more: Row = {}): ReadPack {
  const blocks = [{ id: 'arrive', p: 'Reeds grow through the floor.' }, { id: 'flagstone', p: 'One flagstone sits low.' }, { id: 'net', p: 'A cord hangs by the door.' }];
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { id: 'reed-chapel', name: 'The Reed Chapel', version, kind: 'adventure' },
      locations: [{ id: 'chapel', name: 'The Reed Chapel', type: 'location', ...(isPublic ? { public: true } : {}), ...more, hazards, gm: { text: { blocks } } }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

interface Chapel {
  campaign: CampaignHandle;
  packId: string;
  chapel: PlaceHandle;
  /** The party's visit (Wren's, Player A's); Ash, Player B's, is in group `two`, at the same place. */
  visit: VisitHandle;
  ash: CharacterHandle;
  two: number;
}

/** The chapel, map key 3, with Player A's Wren there in the party and Player B's Ash there in a group of their own. */
async function atTheChapel(ctx: ScenarioContext, pack: ReadPack, values: Row = {}): Promise<Chapel> {
  const campaign = await ctx.build.campaign({ mode: 'adventure' });
  await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const packId = await ctx.as('gm', importPack, { pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const chapel = await ctx.build.place(campaign, { name: 'The Reed Chapel', pack_id: packId, pack_entry_id: 'chapel', pack_key: '3', ...values });
  const visit = await ctx.build.visit(chapel);
  const two = (await ctx.as('playerB', chooseGroup, { character: { id: ash.id, campaignId: campaign.id, ownerUserId: ash.ownerId }, group: null })) as number;
  await ctx.build.visit(chapel, { group_number: two });
  return { campaign, packId, chapel, visit, ash, two };
}

/** The GM records a trap's answer as the trap card does; open to players at once unless `secret`. */
const answer = (ctx: ScenarioContext, c: Chapel, n: number, name: string, { secret = false, visit = c.visit } = {}) =>
  ctx.as('gm', recordCheck, { campaignId: c.campaign.id, record: { checkKey: trapKey(visit.id, `hazard-${n}`), name: `${name} in 3`, source: 'location', outcome: 'hit', modifiers: [], secret } });
const row = (c: Chapel, rowId: string, group = 1) => ({ campaignId: c.campaign.id, placeId: c.chapel.id, group, rowId });
const lineOf = (ctx: ScenarioContext, c: Chapel, table: string, id: string, type: string) => newestLine(ctx, { campaignId: c.campaign.id, table, id }, type);

/** How a person's device reads an answer: its row, and its log lines. */
async function reads(ctx: ScenarioContext, who: Who, c: Chapel, id: string): Promise<{ row: boolean; line: boolean }> {
  const { data } = await ctx.read(who, async (db) => db.from('check_results').select('id').eq('campaign_id', c.campaign.id));
  const { events } = await logRead(ctx, who, c.campaign.id);
  return { row: ((data ?? []) as Row[]).some((r) => r.id === id), line: events.some((e) => e.targetTable === 'check_results' && e.targetId === id) };
}
const YES = { row: true, line: true };
const NO = { row: false, line: false };
/** Who reads an answer: Player A (the party), then Player B (the other group). */
const both = async (ctx: ScenarioContext, c: Chapel, id: string) => [await reads(ctx, 'playerA', c, id), await reads(ctx, 'playerB', c, id)];

/** All a person's device can get of the traps: the answers, the rows they are about, the notes and the whole log. */
const everything = async (ctx: ScenarioContext, who: Who, c: Chapel) =>
  readText(
    await ctx.read(who, async (db) => ({
      answers: (await db.from('check_results').select('*').eq('campaign_id', c.campaign.id)).data,
      rows: (await db.from('trap_answer_rows').select('*').eq('campaign_id', c.campaign.id)).data,
      notes: (await db.from('notes').select('*').eq('campaign_id', c.campaign.id)).data,
    })),
  ) + (await logRead(ctx, who, c.campaign.id)).all;

export const scenarios: Scenario[] = [
  {
    says: "after Downtime a trap's answer, its log line and a note on it reach only the players of the group that was shown the trap's row; the other group finds none of it, and no player finds the row's id",
    mirrors: mirrors('private.trap_revealed, private.trap_row_shown, the policy of public.trap_answer_rows'),
    async run(ctx) {
      const c = await atTheChapel(ctx, chapelPack([FLAGSTONE, NET]));
      const pit = await answer(ctx, c, 0, 'The mud pit', { secret: true });
      const line = await lineOf(ctx, c, 'check_results', pit.id, 'check.record');
      await ctx.as('gm', addNote, { campaignId: c.campaign.id, text: 'Nobody looked down.', annotatesEventId: line });
      const SECRETS = ['mud pit', 'Nobody looked down', 'flagstone'];
      const expedition = (await ctx.read('gm', (db) => loadScene(db, c.campaign.id)))!.expedition!;
      await ctx.as('gm', endExpedition, { campaignId: c.campaign.id, expedition });
      await ctx.as('gm', startDowntime, { campaignId: c.campaign.id, refills: {} });
      for (const who of ['playerA', 'playerB', 'outsider'] as const) expect(leaksIn(await everything(ctx, who, c), SECRETS), `${who}, before any show (${ctx.side})`).toEqual([]);

      await ctx.as('gm', showBookRow, row(c, 'flagstone'));
      expect(await both(ctx, c, pit.id), `shown to the party (${ctx.side})`).toEqual([YES, NO]);
      // A note made once the trap is shown: read at once, by the same players.
      await ctx.as('gm', addNote, { campaignId: c.campaign.id, text: 'Now they look down.', annotatesEventId: line });
      expect(leaksIn(await everything(ctx, 'playerA', c), [...SECRETS, 'Now they look down']), `Player A, never the row's id (${ctx.side})`).toEqual(['mud pit', 'Nobody looked down', 'Now they look down']);
      expect(leaksIn(await everything(ctx, 'playerB', c), [...SECRETS, 'Now they look down']), `Player B, the other group (${ctx.side})`).toEqual([]);
      expect(leaksIn(await everything(ctx, 'gm', c), SECRETS), `the GM reads it all (${ctx.side})`).toEqual(SECRETS);
      expect((await ctx.read('gm', (db) => loadBookRowEyes(db, c.chapel.id, c.two)))?.length, `group 2 has no row shown (${ctx.side})`).toBe(0);
    },
  },
  {
    says: "in a town the trap's row is shown to everyone: its answer reaches the players of each group that was there, and Undo of the show hides it from all; a member who was never there reads none of it",
    mirrors: { rule: 'private.trap_row_shown in the migration of #2244 (…_town_2244_eyes.sql)', test: 'supabase/tests/scenarios.test.ts (this scenario)' },
    async run(ctx) {
      const c = await atTheChapel(ctx, chapelPack([FLAGSTONE, NET]), { settlement: { size: 'Village' } });
      const pit = await answer(ctx, c, 0, 'The mud pit');
      expect(await both(ctx, c, pit.id), `nothing shown (${ctx.side})`).toEqual([NO, NO]);
      const show = await ctx.as('gm', showBookRow, row(c, 'flagstone'));
      expect(await both(ctx, c, pit.id), `shown to everyone (${ctx.side})`).toEqual([YES, YES]);
      // Group 2's own arrival undone: its player was never there.
      const [came] = await ctx.stored('group_places', { campaign_id: c.campaign.id, group_number: c.two, undone: false });
      const elsewhere = await ctx.build.place(c.campaign, { name: 'The Eel Hut' });
      await ctx.build.visit(elsewhere, { group_number: c.two });
      expect(came!.place_id).toBe(c.chapel.id);
      await ctx.as('gm', hideBookRow, row(c, 'flagstone'));
      expect(await both(ctx, c, pit.id), `a hide changes nothing (${ctx.side})`).toEqual([YES, YES]);
      await ctx.undo('gm', { campaignId: c.campaign.id, eventId: await lineOf(ctx, c, 'place_row_shows', String(show), 'place.hideRow') });
      await ctx.undo('gm', { campaignId: c.campaign.id, eventId: await lineOf(ctx, c, 'place_row_shows', String(show), 'place.showRow') });
      expect(await both(ctx, c, pit.id), `the show undone (${ctx.side})`).toEqual([NO, NO]);
    },
  },
  {
    says: "a hide of the trap's row changes nothing, Undo of its show hides the answer again, and a show counts whichever visit the answer was made on",
    mirrors: mirrors('private.trap_row_shown'),
    async run(ctx) {
      const c = await atTheChapel(ctx, chapelPack([FLAGSTONE, NET]));
      // Answered on group 2's own visit; shown to the party.
      const [other] = await ctx.stored('group_places', { campaign_id: c.campaign.id, group_number: c.two });
      const pit = await answer(ctx, c, 0, 'The mud pit', { visit: { ...c.visit, id: String(other!.id), group: c.two } });
      expect(await both(ctx, c, pit.id), `an open answer, nothing shown (${ctx.side})`).toEqual([NO, NO]);
      const show = await ctx.as('gm', showBookRow, row(c, 'flagstone'));
      expect(await both(ctx, c, pit.id), `shown (${ctx.side})`).toEqual([YES, NO]);
      await ctx.as('gm', hideBookRow, row(c, 'flagstone'));
      expect(await both(ctx, c, pit.id), `hidden later (${ctx.side})`).toEqual([YES, NO]);
      await ctx.undo('gm', { campaignId: c.campaign.id, eventId: await lineOf(ctx, c, 'place_row_shows', show!, 'place.hideRow') });
      await ctx.undo('gm', { campaignId: c.campaign.id, eventId: await lineOf(ctx, c, 'place_row_shows', show!, 'place.showRow') });
      expect(await both(ctx, c, pit.id), `the show undone (${ctx.side})`).toEqual([NO, NO]);
      await ctx.as('gm', showBookRow, row(c, 'flagstone', c.two));
      expect(await both(ctx, c, pit.id), `shown to group 2 (${ctx.side})`).toEqual([NO, YES]);
    },
  },
  {
    says: 'an answer stays with its own trap when a pack update puts the hazards in another order, and when two hazards share a name',
    mirrors: mirrors('private.keep_trap_row'),
    async run(ctx) {
      const pit = { ...FLAGSTONE, name: 'The trap' };
      const net = { ...NET, name: 'The trap' };
      // An entry with no words is no hazard to the trap card, so it takes no number.
      const c = await atTheChapel(ctx, chapelPack([{ row: 'arrive' }, pit, net]));
      const first = await answer(ctx, c, 0, 'The trap');
      const second = await answer(ctx, c, 1, 'The trap');
      await ctx.as('gm', updatePack, { packId: c.packId, ownerUserId: ctx.who('gm').userId, pack: chapelPack([net, pit], '1.1.0') });
      await ctx.as('gm', showBookRow, row(c, 'net'));
      expect([await reads(ctx, 'playerA', c, first.id), await reads(ctx, 'playerA', c, second.id)], `the net's row shown (${ctx.side})`).toEqual([NO, YES]);
      await ctx.as('gm', showBookRow, row(c, 'flagstone'));
      expect(await both(ctx, c, first.id), `the flagstone's row shown (${ctx.side})`).toEqual([YES, NO]);
    },
  },
  {
    says: "a trap whose hazard names no row, or whose answer names another hazard than its number, stays the GM's whatever rows are shown",
    mirrors: mirrors('private.keep_trap_row, private.trap_revealed'),
    async run(ctx) {
      const c = await atTheChapel(ctx, chapelPack([FLAGSTONE, NET, DAMP]));
      const air = await answer(ctx, c, 2, 'The bad air');
      // A device with an older pack: the net where the flagstone is now.
      const stale = await answer(ctx, c, 0, 'The falling net');
      for (const id of ['arrive', 'flagstone', 'net']) await ctx.as('gm', showBookRow, row(c, id));
      expect(await both(ctx, c, air.id), `no row (${ctx.side})`).toEqual([NO, NO]);
      expect(await both(ctx, c, stale.id), `another hazard's name (${ctx.side})`).toEqual([NO, NO]);
      expect(await ctx.stored('trap_answer_rows', { campaign_id: c.campaign.id }), `nothing kept (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "a trap's answer is told by the trap's name, never with the place's number, whether the pack keeps that number for the GM or not",
    mirrors: { rule: "private.trap_answer_name (the migration of #2045), private.keep_trap_row, private.trap_revealed (the migration of #2070)", test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m1b-1668-trap-told.test.ts' },
    async run(ctx) {
      const named = async (who: Who, id: string) => ctx.read(who, async (db) => ((await db.from('check_results').select('name').eq('id', id)).data ?? []).map((r) => ({ name: r.name })));
      const c = await atTheChapel(ctx, chapelPack([FLAGSTONE, NET], '1.0.0', false, { key: '3' }));
      const open = await answer(ctx, c, 0, 'The mud pit');
      await ctx.as('gm', showBookRow, row(c, 'flagstone'));
      expect(await named('playerA', open.id), `an open number (${ctx.side})`).toEqual([{ name: 'The mud pit' }]);

      // The pack keeps the number for the GM from now on; the trap card still sends it with the answer.
      await ctx.as('gm', updatePack, { packId: c.packId, ownerUserId: ctx.who('gm').userId, pack: chapelPack([FLAGSTONE, NET], '1.1.0', false, { key: '3', gmOnly: ['key'] }) });
      await ctx.as('gm', showBookRow, row(c, 'net'));
      const kept = await answer(ctx, c, 1, 'The falling net');
      expect(await both(ctx, c, kept.id), `told by its row as any other (${ctx.side})`).toEqual([YES, NO]);
      expect(await named('playerA', kept.id), `a number kept for the GM (${ctx.side})`).toEqual([{ name: 'The falling net' }]);
      const line = await lineOf(ctx, c, 'check_results', kept.id, 'check.record');
      const { events } = await logRead(ctx, 'playerA', c.campaign.id);
      expect(readText(events.filter((e) => e.id === line)), `its log line (${ctx.side})`).not.toContain('net in 3');
      expect(await both(ctx, c, open.id), `the one before (${ctx.side})`).toEqual([YES, NO]);
    },
  },
  {
    says: "a pack's public mark on a place is no show of a trap's row",
    mirrors: mirrors('private.trap_row_shown'),
    async run(ctx) {
      const c = await atTheChapel(ctx, chapelPack([FLAGSTONE, NET], '1.0.0', true));
      const pit = await answer(ctx, c, 0, 'The mud pit');
      expect(await both(ctx, c, pit.id), `public, nothing shown (${ctx.side})`).toEqual([NO, NO]);
      await ctx.as('gm', showBookRow, row(c, 'arrive'));
      expect(await both(ctx, c, pit.id), `another row shown (${ctx.side})`).toEqual([NO, NO]);
      await ctx.as('gm', showBookRow, row(c, 'flagstone'));
      expect(await both(ctx, c, pit.id), `its own row shown (${ctx.side})`).toEqual([YES, NO]);
    },
  },
];
