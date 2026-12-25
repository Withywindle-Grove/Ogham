// A player's own marks and Notes, and where a hook or a rumour was given (M7 of the Scene build, #1658;
// docs/specs/scene-build.md, SB13, SB14, SB17; hard rule 5). The first two scenarios are the leaks: no player reads
// another player's Notes or marks, and a send tells a player nothing the GM keeps (a place not shown to them, the hook's
// `suits` line, whether a rumour is true). The rest: the place and the day a send keeps, the marks and their Undo, and
// a page of Notes written on two devices. Every name is invented.
import { expect } from 'vitest';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { chooseGroup } from '../../modules/expedition/groupPlay.ts';
import { addPiece, setPlace, showPiece } from '../../modules/expedition/placePlay.ts';
import { advanceTime } from '../../modules/expedition/play.ts';
import { archiveHook, loadPlayerMarks, loadSendPlaces, noticeKey, putNoticeAway, type SendPlace } from '../../modules/expedition/playerMarks.ts';
import { loadPlayerNotes, writePlayerNotes } from '../../modules/expedition/playerNotes.ts';
import { loadPlayerCalls, type CallSendRef } from '../../modules/library/callCards.ts';
import { sendHook } from '../../modules/library/callsToAdventure.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { readEntries } from '../../modules/library/entryRead.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import { giveRumour } from '../../modules/library/rumours.ts';
import type { CampaignHandle, CharacterHandle, PlaceHandle } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261226021543_m7_1658_put_away_archive_notes.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/m7-1658-put-away-archive-notes.test.ts' });

const HOOK = 'Three lanterns went dark along the weir.';
const RUMOUR = 'The ferry bell rings with nobody at the rope.';
/** What the pack keeps for the GM: whom the hook suits, and what the rumour's truth is. */
const SUITS = 'Suits a warden who owes a debt.';
const GM_ONLY = [SUITS, 'suits', '"truth"', 'partial', 'The eels pull it.'];

interface Weir {
  campaign: CampaignHandle;
  packId: string;
  wren: CharacterHandle;
  ash: CharacterHandle;
  weir: PlaceHandle;
}

/** A campaign with an adventure of two hooks and two rumours, Wren (Player A's), Ash (Player B's), and a place nobody has been to. */
async function byTheWeir(ctx: ScenarioContext): Promise<Weir> {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { id: 'eel-weir', name: 'The Eel Weir', version: '1.0.0', kind: 'adventure' },
      adventureHooks: [
        { id: 'lanterns', name: 'The dark lanterns', text: HOOK, pays: 'Ten silver a head' },
        { id: 'warden', name: 'The late warden', text: 'A warden never came home.', pays: 'Nothing' },
      ],
      tables: [
        {
          id: 'quay-talk',
          name: 'What they say on the quay',
          uses: ['world.rumours'],
          die: 'd2',
          rows: [
            { min: 1, max: 1, result: RUMOUR, truth: 'partial', note: 'The eels pull it.' },
            { min: 2, max: 2, result: 'The weir is older than the town.', truth: 'true' },
          ],
        },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  // As the pack format's reader will keep it: the hook's `suits` line, the GM's alone.
  const lanterns = read.pack.entries.find((e) => e.name === 'The dark lanterns');
  lanterns!.data = { ...lanterns!.data, suits: SUITS };
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const weir = await ctx.build.place(campaign, { name: 'The Drowned Weir', players_name: 'The old weir' });
  return { campaign, packId, wren, ash, weir };
}

/** The GM sends a hook to the party, or to one character; its ref as a player's device holds it. */
async function send(ctx: ScenarioContext, w: Weir, hookId = 'lanterns', to: CharacterHandle | null = null): Promise<CallSendRef> {
  const made = await ctx.as('gm', sendHook, { campaignId: w.campaign.id, packId: w.packId, hookId, actorId: to?.id ?? null, body: HOOK, pays: 'Ten silver a head' });
  return { id: made.id, campaignId: w.campaign.id, actorId: to?.id ?? null, playerUserId: to?.ownerId ?? null };
}
const give = (ctx: ScenarioContext, w: Weir, row = 1) => ctx.as('gm', giveRumour, { campaignId: w.campaign.id, packId: w.packId, tableId: 'quay-talk', min: row, max: row, actorId: null });
const where = async (ctx: ScenarioContext, who: Who, w: Weir, sendId: string, asPlayer?: Who): Promise<SendPlace | undefined> =>
  (await ctx.read(who, (db) => loadSendPlaces(db, w.campaign.id, asPlayer && ctx.who(asPlayer).userId)))?.get(sendId);
const marks = (ctx: ScenarioContext, w: Weir, whose: Who, reader: Who = whose) => ctx.read(reader, (db) => loadPlayerMarks(db, w.campaign.id, ctx.who(whose).userId));
const notes = (ctx: ScenarioContext, w: Weir, whose: Who, reader: Who = whose) => ctx.read(reader, (db) => loadPlayerNotes(db, w.campaign.id, ctx.who(whose).userId));
const undoLine = async (ctx: ScenarioContext, who: Who, w: Weir, table: string, id: string, type: string) =>
  ctx.undo(who, { campaignId: w.campaign.id, eventId: await newestLine(ctx, { campaignId: w.campaign.id, table, id }, type) });

/** Everything a person's device can get of these: the stores asked directly, the reads, the library and the whole log. */
async function everything(ctx: ScenarioContext, who: Who, w: Weir): Promise<{ places: unknown; marks: unknown; notes: unknown; all: string; sent: string }> {
  const raw = await ctx.read(who, async (db: Db, user: CurrentUser) => {
    const at = w.campaign.id;
    return {
      places: (await db.from('hook_send_places').select('*').eq('campaign_id', at)).data,
      marks: (await db.from('player_marks').select('*').eq('campaign_id', at)).data,
      notes: (await db.from('player_notes').select('*').eq('campaign_id', at)).data,
      sends: (await db.from('hook_sends').select('*').eq('campaign_id', at)).data,
      library: await readEntries(db, { packIds: [w.packId], hidden: true }),
      reads: (await db.rpc('send_places', { campaign: at })).data,
      calls: await loadPlayerCalls(db, at, user.id),
    };
  });
  const log = await logRead(ctx, who, w.campaign.id);
  return {
    ...raw,
    all: readText(raw) + log.all,
    // The sends alone, with their lines: a group's own visit names its place's id in the log's names already.
    sent: readText([raw.places, raw.sends, raw.reads, raw.calls, log.events.filter((e) => e.targetTable === 'hook_sends')]),
  };
}

export const scenarios: Scenario[] = [
  {
    says: "no player reads another player's Notes, put-away marks or archive marks, in the stores or the log; the player and the GM read them, and only the player writes the Notes",
    mirrors: mirrors('the policies of public.player_notes and public.player_marks, private.log_audience_player_marks'),
    async run(ctx) {
      const w = await byTheWeir(ctx);
      const PAGE = 'Ash hums when she lies.\nAsk about the bell.';
      const secrets = ['Ash hums', 'Ask about the bell', 'level:4'];
      const call = await send(ctx, w);
      await ctx.as('playerA', writePlayerNotes, { campaignId: w.campaign.id, body: PAGE, version: null });
      await ctx.as('playerA', putNoticeAway, { campaignId: w.campaign.id, kind: 'level', about: 'level:4' });
      await ctx.as('playerA', archiveHook, { send: call });

      const b = await everything(ctx, 'playerB', w);
      expect([b.marks, b.notes], `Player B's reads of the stores (${ctx.side})`).toEqual([[], []]);
      expect(leaksIn(b.all, secrets), `Player B, everything (${ctx.side})`).toEqual([]);
      const lines = async (who: Who) => (await logRead(ctx, who, w.campaign.id)).events.filter((e) => ['player_marks', 'player_notes'].includes(e.targetTable)).map((e) => e.type).sort();
      expect(await lines('playerB'), `Player B reads no line of them (${ctx.side})`).toEqual([]);
      expect(await notes(ctx, w, 'playerA', 'playerB'), `Player B asking for Player A's Notes (${ctx.side})`).toEqual({ body: '', version: null });
      expect(await marks(ctx, w, 'playerA', 'playerB')).toEqual({ putAway: new Set(), archived: new Set() });
      expect(leaksIn((await everything(ctx, 'outsider', w)).all, secrets), `someone outside the campaign (${ctx.side})`).toEqual([]);

      // The player and the GM read them all.
      for (const reader of ['playerA', 'gm'] as const) {
        expect((await notes(ctx, w, 'playerA', reader))?.body, `the Notes, read by ${reader} (${ctx.side})`).toBe(PAGE);
        expect(await marks(ctx, w, 'playerA', reader)).toEqual({ putAway: new Set([noticeKey({ kind: 'level', about: 'level:4' })]), archived: new Set([call.id]) });
        expect(await lines(reader), `the lines, read by ${reader} (${ctx.side})`).toEqual(['hook.archive', 'notice.putAway', 'playerNotes.write']);
      }
      // Player B's own page is their own; the GM and an outsider write none. The older character notes are not touched.
      await ctx.as('playerB', writePlayerNotes, { campaignId: w.campaign.id, body: 'Wren owes me a rope.', version: null });
      expect((await notes(ctx, w, 'playerA'))?.body, `Player A's page after Player B's save (${ctx.side})`).toBe(PAGE);
      for (const who of ['gm', 'outsider'] as const) await ctx.refused(who, writePlayerNotes, { campaignId: w.campaign.id, body: 'Not mine.', version: null });
      expect(await ctx.stored('notes', { campaign_id: w.campaign.id }), `the older notes (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "a send tells a player neither a place they weren't shown, nor the hook's suits line, nor whether a rumour is true; a hook to one character's place stays from the other group",
    mirrors: mirrors('public.send_places, the policy of public.hook_send_places'),
    async run(ctx) {
      const w = await byTheWeir(ctx);
      const visit = await ctx.build.visit(w.weir);
      // The secrets are there to leak: the stored entries hold them, and the sends hold the place.
      const kept = readText(await ctx.stored('library_entries', { pack_id: w.packId }));
      expect(leaksIn(kept, GM_ONLY), `the library keeps the GM's words (${ctx.side})`).toEqual(GM_ONLY);
      const call = await send(ctx, w);
      const rumour = await give(ctx, w);
      expect((await ctx.stored('hook_send_places', { campaign_id: w.campaign.id })).map((r) => [r.send_id, r.place_id]).sort()).toEqual([[call.id, w.weir.id], [rumour.id, w.weir.id]].sort());

      const PLACE = ['Drowned Weir', 'old weir'];
      for (const who of ['playerA', 'playerB'] as const) {
        const read = await everything(ctx, who, w);
        expect(read.places, `${who} reads no row of the places (${ctx.side})`).toEqual([]);
        expect(leaksIn(read.all, [HOOK, RUMOUR]), `${who} has the sent words (${ctx.side})`).toEqual([HOOK, RUMOUR]);
        expect(leaksIn(read.all, [...GM_ONLY, ...PLACE]), `${who}, everything (${ctx.side})`).toEqual([]);
        expect(leaksIn(read.sent, [w.weir.id]), `${who}, the sends and their lines (${ctx.side})`).toEqual([]);
        expect(await where(ctx, who, w, call.id)).toEqual({ placeName: null, areaName: null, clockSeconds: 0 });
      }
      expect(await where(ctx, 'gm', w, call.id), `the GM (${ctx.side})`).toEqual({ placeName: 'The Drowned Weir', areaName: null, clockSeconds: 0 });
      expect(await where(ctx, 'gm', w, call.id, 'playerA'), `the GM's view as Player A (${ctx.side})`).toEqual({ placeName: null, areaName: null, clockSeconds: 0 });

      // Ash leaves for a group of her own; then something of the weir is shown to Wren's: its players' name reads there alone.
      await ctx.as('playerB', chooseGroup, { character: { id: w.ash.id, campaignId: w.campaign.id, ownerUserId: w.ash.ownerId }, group: null });
      const toWren = await send(ctx, w, 'warden', w.wren);
      const piece = await ctx.as('gm', addPiece, { campaignId: w.campaign.id, placeId: w.weir.id, kind: 'exit', text: 'A gap in the black stones' });
      await ctx.as('gm', showPiece, { campaignId: w.campaign.id, row: { id: visit.id }, piece: { id: piece } });
      for (const id of [call.id, rumour.id, toWren.id]) expect((await where(ctx, 'playerA', w, id))?.placeName, `Player A, once shown (${ctx.side})`).toBe('The old weir');
      expect(leaksIn((await everything(ctx, 'playerA', w)).all, ['Drowned Weir', ...GM_ONLY]), `never the GM's name of it (${ctx.side})`).toEqual([]);
      const b = await everything(ctx, 'playerB', w);
      expect(leaksIn(b.all, [...GM_ONLY, ...PLACE, toWren.id]), `Player B, in the other group (${ctx.side})`).toEqual([]);
      expect(await where(ctx, 'playerB', w, toWren.id)).toBeUndefined();
      // Nobody reads as another: a player naming one gets nothing, the GM reads what that player does.
      expect(await where(ctx, 'playerB', w, call.id, 'playerA')).toBeUndefined();
      expect((await where(ctx, 'gm', w, toWren.id, 'playerA'))?.placeName).toBe('The old weir');
      expect(await where(ctx, 'gm', w, toWren.id, 'playerB')).toBeUndefined();
      expect(await where(ctx, 'outsider', w, call.id)).toBeUndefined();
    },
  },
  {
    says: "a send keeps the place and the day it was given at, whatever the party does after; one with no place kept, as an older send, reads as before",
    mirrors: mirrors('private.keep_send_place, public.send_places'),
    async run(ctx) {
      const w = await byTheWeir(ctx);
      // Before any expedition: no place, as for a send made before places were kept.
      const older = await send(ctx, w);
      expect(await ctx.stored('hook_send_places', { send_id: older.id }), `no place kept (${ctx.side})`).toEqual([]);
      for (const who of ['gm', 'playerA'] as const) expect(await where(ctx, who, w, older.id), `${who} (${ctx.side})`).toEqual({ placeName: null, areaName: null, clockSeconds: 0 });
      expect((await ctx.read('playerA', (db, user) => loadPlayerCalls(db, w.campaign.id, user.id)))?.sends.map((s) => [s.id, s.body])).toEqual([[older.id, HOOK]]);

      // Two days on, at the weir; then the party walks on.
      await ctx.build.visit(w.weir);
      const [clock] = await ctx.stored('campaign_clocks', { campaign_id: w.campaign.id });
      await ctx.as('gm', advanceTime, { campaignId: w.campaign.id, clock: { id: String(clock!.id), campaignId: w.campaign.id, seconds: Number(clock!.seconds), version: Number(clock!.version) }, seconds: 2 * 86_400 });
      const call = await send(ctx, w, 'warden');
      const mill = await ctx.build.place(w.campaign, { name: 'The Heron Mill' });
      await ctx.as('gm', setPlace, { campaignId: w.campaign.id, group: 1, name: '', placeId: mill.id });
      expect(await where(ctx, 'gm', w, call.id), `where and when it was given (${ctx.side})`).toEqual({ placeName: 'The Drowned Weir', areaName: null, clockSeconds: 2 * 86_400 });
      const rumour = await give(ctx, w);
      expect((await where(ctx, 'gm', w, rumour.id))?.placeName, `a rumour, where the party is now (${ctx.side})`).toBe('The Heron Mill');

      // Split between two places: a character's send has their group's place, the party's has no one place.
      const two = await ctx.as('playerB', chooseGroup, { character: { id: w.ash.id, campaignId: w.campaign.id, ownerUserId: w.ash.ownerId }, group: null });
      await ctx.as('gm', setPlace, { campaignId: w.campaign.id, group: two, name: '', placeId: w.weir.id });
      const toAsh = await send(ctx, w, 'lanterns', w.ash);
      expect((await where(ctx, 'gm', w, toAsh.id))?.placeName, `Ash's group's place (${ctx.side})`).toBe('The Drowned Weir');
      const toBoth = await give(ctx, w, 2);
      expect((await where(ctx, 'gm', w, toBoth.id))?.placeName, `the split party's (${ctx.side})`).toBeNull();

      // The Undo of a send takes its place from every read.
      await undoLine(ctx, 'gm', w, 'hook_sends', call.id, 'hook.send');
      for (const who of ['gm', 'playerA'] as const) expect(await where(ctx, who, w, call.id), `${who}, undone (${ctx.side})`).toBeUndefined();
    },
  },
  {
    says: "a player puts away a notice and archives a hook for themselves alone; a repeat makes no second mark, Undo brings it back, and the GM or a player who can't read the send is refused",
    mirrors: mirrors('private.mark_for_me, public.put_notice_away, public.archive_hook'),
    async run(ctx) {
      const w = await byTheWeir(ctx);
      const call = await send(ctx, w);
      const toWren = await send(ctx, w, 'warden', w.wren);
      const rumour = await give(ctx, w);
      const away = { campaignId: w.campaign.id, kind: 'rumour' as const, about: rumour.id };
      const mark = await ctx.as('playerA', putNoticeAway, away);
      expect(await ctx.as('playerA', putNoticeAway, away), `a repeat (${ctx.side})`).toBe(mark);
      const archived = await ctx.as('playerA', archiveHook, { send: call });
      expect(await ctx.as('playerA', archiveHook, { send: call })).toBe(archived);
      expect(await ctx.stored('player_marks', { campaign_id: w.campaign.id }), `one mark each (${ctx.side})`).toHaveLength(2);
      expect(await marks(ctx, w, 'playerA')).toEqual({ putAway: new Set([noticeKey(away)]), archived: new Set([call.id]) });
      expect(await marks(ctx, w, 'playerB'), `Player B's own (${ctx.side})`).toEqual({ putAway: new Set(), archived: new Set() });
      // A hook put away is not archived, and the send itself is as it was for both.
      for (const who of ['playerA', 'playerB'] as const) expect((await ctx.read(who, (db, user) => loadPlayerCalls(db, w.campaign.id, user.id)))?.sends.map((s) => s.id)).toContain(call.id);

      // Refused: the GM, an outsider, another's hook (even named as the party's), and a rumour, which has no archive.
      for (const who of ['gm', 'outsider'] as const) {
        await ctx.refused(who, putNoticeAway, away);
        await ctx.refused(who, archiveHook, { send: call });
      }
      await ctx.refused('playerB', archiveHook, { send: toWren });
      await ctx.refused('playerB', archiveHook, { send: { ...toWren, actorId: null, playerUserId: null } });
      await ctx.refused('playerB', putNoticeAway, { campaignId: w.campaign.id, kind: 'hook', about: toWren.id });
      await ctx.refused('playerA', archiveHook, { send: { ...call, id: rumour.id } });

      // The GM's Undo of a player's mark is refused; the player's own brings each back, and it can be marked again.
      await expect(undoLine(ctx, 'gm', w, 'player_marks', archived, 'hook.archive'), `the GM's Undo (${ctx.side})`).rejects.toThrow("You don't have permission to do that.");
      await undoLine(ctx, 'playerA', w, 'player_marks', archived, 'hook.archive');
      await undoLine(ctx, 'playerA', w, 'player_marks', mark, 'notice.putAway');
      expect(await marks(ctx, w, 'playerA'), `both undone (${ctx.side})`).toEqual({ putAway: new Set(), archived: new Set() });
      expect(await ctx.as('playerA', archiveHook, { send: call }), `a new mark (${ctx.side})`).not.toBe(archived);
      expect((await marks(ctx, w, 'playerA'))?.archived).toEqual(new Set([call.id]));
      // A hook the GM took back can't be marked.
      await undoLine(ctx, 'gm', w, 'hook_sends', call.id, 'hook.send');
      await ctx.refused('playerB', archiveHook, { send: call });
    },
  },
  {
    says: "a player's Notes are kept as typed; a save from an old copy is refused and loses nothing; Undo puts back the page before the save, and the GM can't undo a player's words",
    mirrors: mirrors('public.write_player_notes'),
    async run(ctx) {
      const w = await byTheWeir(ctx);
      const save = (body: string, version: number | null) => ctx.as('playerA', writePlayerNotes, { campaignId: w.campaign.id, body, version });
      expect(await notes(ctx, w, 'playerA'), `nothing yet (${ctx.side})`).toEqual({ body: '', version: null });
      const first = await save('  The bell,\n\tthe rope.  ', null);
      expect(first).toMatchObject({ body: '  The bell,\n\tthe rope.  ', version: 1 });
      const second = await save('The bell, the rope, the eels.', 1);
      expect(second).toEqual({ id: first.id, body: 'The bell, the rope, the eels.', version: 2 });
      // A second device, still on the first copy or on none.
      for (const old of [1, null]) await expect(save('Only the bell.', old), `a save from an old copy (${ctx.side})`).rejects.toThrow("That's changed since. Here's the latest.");
      expect(await notes(ctx, w, 'playerA')).toEqual({ body: 'The bell, the rope, the eels.', version: 2 });
      // The same words again write nothing.
      const lines = async () => (await ctx.stored('events', { campaign_id: w.campaign.id, target_table: 'player_notes' })).length;
      const before = await lines();
      expect(await save('The bell, the rope, the eels.', 2)).toEqual(second);
      expect(await lines(), `no new line (${ctx.side})`).toBe(before);
      await expect(save('x'.repeat(20_001), 2), `too long (${ctx.side})`).rejects.toThrow('Your Notes are at most 20000 characters.');

      await expect(undoLine(ctx, 'gm', w, 'player_notes', first.id, 'playerNotes.write'), `the GM's Undo (${ctx.side})`).rejects.toThrow("You don't have permission to do that.");
      await undoLine(ctx, 'playerA', w, 'player_notes', first.id, 'playerNotes.write');
      const back = await notes(ctx, w, 'playerA');
      expect(back, `the page before the save (${ctx.side})`).toEqual({ body: '  The bell,\n\tthe rope.  ', version: 3 });
      // Emptied, it is still their page.
      expect(await save('', back!.version)).toEqual({ id: first.id, body: '', version: 4 });

      // The first save undone leaves no page; the next save starts one.
      const b = await ctx.as('playerB', writePlayerNotes, { campaignId: w.campaign.id, body: 'A rope.', version: null });
      await undoLine(ctx, 'playerB', w, 'player_notes', b.id, 'playerNotes.write');
      expect(await notes(ctx, w, 'playerB')).toEqual({ body: '', version: null });
      const again = await ctx.as('playerB', writePlayerNotes, { campaignId: w.campaign.id, body: 'Two ropes.', version: null });
      expect(again.id).not.toBe(b.id);
      expect(await notes(ctx, w, 'playerB')).toEqual({ body: 'Two ropes.', version: 1 });
    },
  },
];
