// Who gave a sent hook, and the GM ending one (#1728; docs/specs/scene-build.md, SB17 "Quest"; hard rule 5). The first
// scenario is the leak: a player reads the giver's name and role with a hook sent to them, and nothing else of the
// person, nor of any other hook. The rest: what a send copies and keeps, the odd givers a pack may hold, the GM's end
// with its refusals and its log line, and its Undo by either door. The importer keeps neither a hook's `suits` nor a
// giver in the pack's own words yet, so both are put on the entry here, as playerMarks.scenario.ts does. Names invented.
import { expect } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { describeEntry, groupEntries, loadLog, loadLogNames } from '../../core/events.ts';
import { undoLatest } from '../../core/undo.ts';
import { archiveHook, loadPlayerMarks } from '../../modules/expedition/playerMarks.ts';
import { loadPlayerNotes, writePlayerNotes } from '../../modules/expedition/playerNotes.ts';
import { loadPlayerCalls, type CallSendRef } from '../../modules/library/callCards.ts';
import { sendHook } from '../../modules/library/callsToAdventure.ts';
import { attachPack } from '../../modules/library/campaignPacks.ts';
import { readEntries } from '../../modules/library/entryRead.ts';
import { importPack, updatePack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { giveRumour } from '../../modules/library/rumours.ts';
import { endHook, loadSentHooks, type SendGiver } from '../../modules/library/sentHooks.ts';
import { leaksIn, logRead, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';
import type { CampaignHandle, CharacterHandle } from './sceneBuilder.ts';

const MIGRATION = 'supabase/migrations/20261223110000_hook_1728_giver_and_end.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/hook-1728-giver-and-end.test.ts' });

const BODY = 'Three lanterns went dark along the weir.';
const TALLOW: SendGiver = { name: 'Mother Tallow', role: 'harbour clerk' };
/** What the pack keeps for the GM of a hook and of the person who gives it. */
const GM_ONLY = ['2 The Harbour Office', 'harbour-office', 'Suits a warden who owes a debt.', 'Owes the reed guild', 'Bribes the night watch', 'Lamplighter'];

/** One hook of the pack: its giver as the entry holds it, the person entry it names, and whether the pack hides its giver. */
interface HookData {
  giver?: unknown;
  giverNpcId?: string;
  gmOnly?: string[];
}

/** A pack of these hooks, a rumour, and the people the hooks name. */
function packOf(hooks: Record<string, HookData>): ReadPack {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { id: 'eel-weir', name: 'The Eel Weir', version: '1.0.0', kind: 'adventure' },
      adventureHooks: Object.keys(hooks).map((id) => ({ id, name: `The hook ${id}`, text: BODY, pays: '' })),
      tables: [{ id: 'quay-talk', name: 'What they say on the quay', uses: ['world.rumours'], die: 'd2', rows: [{ min: 1, max: 2, result: 'The ferry bell rings at night.', truth: 'true' }] }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  const entries = read.pack.entries.map((e) => (e.kind === 'adventureHook' ? { ...e, data: { ...e.data, suits: 'Suits a warden who owes a debt.', ...hooks[e.packEntryId] } } : e));
  const person = (packEntryId: string, name: string, data: Record<string, unknown>) => ({ kind: 'npc' as const, packEntryId, name, data });
  return {
    ...read.pack,
    entries: [
      ...entries,
      person('mother-tallow', 'Mother Tallow', { role: 'harbour clerk', wants: 'Owes the reed guild', secret: 'Bribes the night watch', gmOnly: ['secret'] }),
      person('masked-one', 'The masked one', { role: 'Lamplighter', gmOnly: ['role'] }),
      person('nameless-one', 'The nameless one', { name: 'Lamplighter', role: 'ferry hand', gmOnly: ['name'] }),
    ],
  };
}

interface Weir {
  campaign: CampaignHandle;
  packId: string;
  wren: CharacterHandle;
  ash: CharacterHandle;
}

/** A campaign with the pack in play, Wren (Player A's) and Ash (Player B's). */
async function byTheWeir(ctx: ScenarioContext, hooks: Record<string, HookData>): Promise<Weir> {
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const packId = await ctx.as('gm', importPack, { pack: packOf(hooks) });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  return { campaign, packId, wren, ash };
}

/** The pack's own giver of a hook: name and role, the place with its map key, and keys the app doesn't know. */
const tallow = (more: Record<string, unknown> = {}): HookData => ({
  giver: { ...TALLOW, place: '2 The Harbour Office', placeId: 'harbour-office', wants: 'Owes the reed guild', ...more },
  giverNpcId: 'mother-tallow',
});

async function send(ctx: ScenarioContext, w: Weir, hookId: string, to: CharacterHandle | null = null): Promise<CallSendRef> {
  const made = await ctx.as('gm', sendHook, { campaignId: w.campaign.id, packId: w.packId, hookId, actorId: to?.id ?? null, body: BODY, pays: '' });
  return { id: made.id, campaignId: w.campaign.id, actorId: to?.id ?? null, playerUserId: to?.ownerId ?? null };
}
const rumour = (ctx: ScenarioContext, w: Weir) => ctx.as('gm', giveRumour, { campaignId: w.campaign.id, packId: w.packId, tableId: 'quay-talk', min: 1, max: 2, actorId: null });

/** What a person's device reads beside the sends: each giver by its send, and the ended ones. */
async function beside(ctx: ScenarioContext, who: Who, w: Weir) {
  const read = await ctx.read(who, (db) => loadSentHooks(db, w.campaign.id));
  if (!read) throw new Error(`${who} could not read the sent hooks (${ctx.side})`);
  return { givers: Object.fromEntries(read.givers), ended: [...read.ended].sort() };
}
const undoLine = async (ctx: ScenarioContext, w: Weir, table: string, id: string, type: string, who: Who = 'gm') =>
  ctx.undo(who, { campaignId: w.campaign.id, eventId: await newestLine(ctx, { campaignId: w.campaign.id, table, id }, type) });
/** The toast's Undo of an end, by the row it answered. */
const undoByToast = (ctx: ScenarioContext, w: Weir, id: string) =>
  ctx.read('gm', (db, user) => undoLatest(createAppRegistry(), db, user, w.campaign.id, 'hook.end', { table: 'hook_send_ends', id }));

/** Everything a person's device can get of these: the stores asked directly, the reads, the library and the whole log. */
async function everything(ctx: ScenarioContext, who: Who, w: Weir): Promise<string> {
  const at = w.campaign.id;
  const raw = await ctx.read(who, async (db, user) => ({
    givers: (await db.from('hook_send_givers').select('*').eq('campaign_id', at)).data,
    ends: (await db.from('hook_send_ends').select('*').eq('campaign_id', at)).data,
    sends: (await db.from('hook_sends').select('*').eq('campaign_id', at)).data,
    library: await readEntries(db, { packIds: [w.packId], hidden: true }),
    beside: await loadSentHooks(db, at),
    calls: await loadPlayerCalls(db, at, user.id),
  }));
  return readText(raw) + (await logRead(ctx, who, at)).all;
}

/** The person's lines about ended hooks, in words, oldest first. */
const endLines = (ctx: ScenarioContext, who: Who, w: Weir): Promise<string[]> =>
  ctx.read(who, async (db, user) => {
    const log = (await loadLog(db, w.campaign.id, { verbose: true }))!;
    const names = (await loadLogNames(db, w.campaign.id, user.id))!;
    return groupEntries(log.events)
      .filter((entry) => entry.main.type === 'hook.end')
      .sort((a, b) => a.main.seq - b.main.seq)
      .map((entry) => describeEntry(entry, names, createAppRegistry()));
  });

const long = (letters: number) => 'x'.repeat(letters);
/** The odd givers a pack may hold, and what a send of each keeps: one table, read by the stand-in and the database alike. */
const GIVERS: Array<[why: string, hook: HookData, kept: SendGiver | null]> = [
  ['a person of the pack', tallow(), TALLOW],
  ["the pack's own words, with no person entry", { giver: { name: 'A drowned bell-ringer', role: 'once of the ferry' } }, { name: 'A drowned bell-ringer', role: 'once of the ferry' }],
  ['a person the pack does not hold', { ...tallow(), giverNpcId: 'nobody-here' }, TALLOW],
  ['no role', { giver: { name: 'Old Marrow' } }, { name: 'Old Marrow', role: '' }],
  ['a role that is not words', { giver: { name: 'Old Marrow', role: ['ferryman'] } }, { name: 'Old Marrow', role: '' }],
  ['link marks and blanks around the words', { giver: { name: '  [[npc:mother-tallow|Mother Tallow]]\n', role: '\tclerk of [[place:harbour-office|the harbour]] ' } }, { name: 'Mother Tallow', role: 'clerk of the harbour' }],
  ['the longest name and role kept', { giver: { name: long(200), role: long(200) } }, { name: long(200), role: long(200) }],
  ['a role too long', { giver: { name: 'Old Marrow', role: long(201) } }, { name: 'Old Marrow', role: '' }],
  ['a name too long', { giver: { name: long(201), role: 'ferryman' } }, null],
  ['no giver', {}, null],
  ['a null giver', { giver: null }, null],
  ['a giver in words alone', { giver: 'Old Marrow' }, null],
  ['a list', { giver: [{ name: 'Old Marrow' }] }, null],
  ['no name', { giver: { role: 'ferryman' } }, null],
  ['a name that is not words', { giver: { name: 7, role: 'ferryman' } }, null],
  ['a blank name', { giver: { name: ' \n ', role: 'ferryman' } }, null],
  ["a giver the pack marks as the GM's", { giver: { name: 'Lamplighter', role: '' }, gmOnly: ['giver'] }, null],
  ["a person whose role the pack marks as the GM's", { giver: { name: 'The masked one', role: 'Lamplighter' }, giverNpcId: 'masked-one' }, { name: 'The masked one', role: '' }],
  ["a person whose name the pack marks as the GM's", { giver: { name: 'Lamplighter', role: 'ferry hand' }, giverNpcId: 'nameless-one' }, null],
];

export const scenarios: Scenario[] = [
  {
    // Purpose: the leak. Of four hooks with a giver each (one to the party, one to Wren, one sent and undone, one never
    // sent), each player reads the givers of the hooks sent to them alone; and no store, read, log line or refusal
    // holds the giver's place, the `suits` line, a key the app doesn't know, or anything else of the person's entry.
    says: 'a player reads the name and the role of who gave a hook they were sent, and nothing else of that person or of any other hook',
    mirrors: mirrors('the policies of public.hook_send_givers and public.hook_send_ends, private.keep_send_giver'),
    async run(ctx) {
      const w = await byTheWeir(ctx, {
        party: tallow(),
        warden: { giver: { name: 'Sedge the warden', role: 'weir warden' } },
        undone: { giver: { name: 'Pike the undone', role: 'eel seller' } },
        unsent: { giver: { name: 'Rook the unsent', role: 'bell founder' } },
      });
      // The secrets are there to leak: the stored entries hold them all.
      const kept = readText([await ctx.stored('library_entries', { pack_id: w.packId }), await ctx.stored('library_entry_secrets', { pack_id: w.packId })]);
      expect(leaksIn(kept, GM_ONLY), `the library keeps the GM's words (${ctx.side})`).toEqual(GM_ONLY);

      const party = await send(ctx, w, 'party');
      const toWren = await send(ctx, w, 'warden', w.wren);
      const taken = await send(ctx, w, 'undone');
      await ctx.as('gm', endHook, { send: toWren });
      await ctx.as('gm', endHook, { send: taken });
      await undoLine(ctx, w, 'hook_sends', taken.id, 'hook.send');

      const sedge = { name: 'Sedge the warden', role: 'weir warden' };
      expect(await beside(ctx, 'playerA', w), `Player A (${ctx.side})`).toEqual({ givers: { [party.id]: TALLOW, [toWren.id]: sedge }, ended: [toWren.id] });
      expect(await beside(ctx, 'playerB', w), `Player B (${ctx.side})`).toEqual({ givers: { [party.id]: TALLOW }, ended: [] });
      expect(await beside(ctx, 'outsider', w), `someone outside the campaign (${ctx.side})`).toEqual({ givers: {}, ended: [] });

      const others = ['Pike the undone', 'eel seller', 'Rook the unsent', 'bell founder'];
      const a = await everything(ctx, 'playerA', w);
      expect(leaksIn(a, ['Mother Tallow', 'harbour clerk', 'Sedge the warden', 'weir warden']), `Player A has the givers (${ctx.side})`).toHaveLength(4);
      expect(leaksIn(a, [...GM_ONLY, ...others]), `Player A, everything (${ctx.side})`).toEqual([]);
      const b = await everything(ctx, 'playerB', w);
      expect(leaksIn(b, [...GM_ONLY, ...others, 'Sedge the warden', 'weir warden', toWren.id]), `Player B, everything (${ctx.side})`).toEqual([]);
      expect(leaksIn(await everything(ctx, 'outsider', w), [...GM_ONLY, ...others, 'Mother Tallow', 'Sedge the warden']), `someone outside (${ctx.side})`).toEqual([]);

      // The database's own refusal of a player says nothing of the hook.
      const refusal = await ctx.read('playerB', async (db) => (await db.rpc('end_hook', { send: toWren.id })).error?.message);
      expect(refusal, `Player B's own call (${ctx.side})`).toBe("You don't have permission to do that.");
      // No line, the GM's included, is about a giver: Undo of a send leaves none behind.
      expect(await ctx.stored('events', { campaign_id: w.campaign.id, target_table: 'hook_send_givers' }), `no line of a giver (${ctx.side})`).toEqual([]);
    },
  },
  {
    // Purpose: the giver is what the entry held when the hook was sent, whatever the pack says after; a hook sent after
    // the update has the new one. A rumour has no giver, and a send from before givers were kept reads as it did.
    says: 'a send keeps the giver of the day it was sent, a rumour has none, and an older send without one reads as before',
    mirrors: mirrors('private.keep_send_giver'),
    async run(ctx) {
      const w = await byTheWeir(ctx, { first: tallow(), second: tallow() });
      const first = await send(ctx, w, 'first');
      const update = packOf({ first: { giver: { name: 'Old Marrow', role: 'ferryman' } }, second: { giver: { name: 'Old Marrow', role: 'ferryman' } } });
      await ctx.as('gm', updatePack, { packId: w.packId, ownerUserId: ctx.who('gm').userId, pack: update });
      const second = await send(ctx, w, 'second');
      const heard = await rumour(ctx, w);
      for (const who of ['gm', 'playerA'] as const) {
        const { givers } = await beside(ctx, who, w);
        expect(givers, `${who}, after the pack's update (${ctx.side})`).toEqual({ [first.id]: TALLOW, [second.id]: { name: 'Old Marrow', role: 'ferryman' } });
        expect(givers[heard.id], `${who}, a rumour (${ctx.side})`).toBeUndefined();
      }

      // As every send made before givers were kept: a send with no row beside it.
      const bare = await byTheWeir(ctx, { plain: {} });
      const older = await send(ctx, bare, 'plain');
      expect(await ctx.stored('hook_send_givers', { send_id: older.id })).toEqual([]);
      expect(await beside(ctx, 'playerA', bare), `an older send (${ctx.side})`).toEqual({ givers: {}, ended: [] });
      expect((await ctx.read('playerA', (db, user) => loadPlayerCalls(db, bare.campaign.id, user.id)))?.sends.map((s) => [s.id, s.body])).toEqual([[older.id, BODY]]);
    },
  },
  {
    // Purpose: whatever a pack holds where the giver goes, the hook is sent; a giver that is not a name in words keeps
    // none, one too long keeps none, and what the pack marks as the GM's is not copied.
    says: 'a missing, empty, odd or too long giver never stops a send, and what the pack hides of the giver is not kept',
    mirrors: mirrors('private.keep_send_giver'),
    async run(ctx) {
      const w = await byTheWeir(ctx, Object.fromEntries(GIVERS.map(([, hook], i) => [`hook-${i}`, hook])));
      const kept: Array<[string, SendGiver | null]> = [];
      for (const [i, [why]] of GIVERS.entries()) {
        const { id } = await send(ctx, w, `hook-${i}`);
        const [row] = await ctx.stored('hook_send_givers', { send_id: id });
        kept.push([why, row ? { name: String(row.name), role: String(row.role) } : null]);
      }
      expect(kept, `each giver (${ctx.side})`).toEqual(GIVERS.map(([why, , giver]) => [why, giver]));
    },
  },
  {
    // Purpose (#1906; hard rule 5): the same, but with the hooks as the importer itself makes them from a pack file: a
    // person marked whole as the GM's, a hidden name, a hidden role of a person the importer refuses, and a giver the hook
    // itself marks reach no player with a send, while an open person does. The GM reads every giver on the hook.
    says: "from a pack's own file, a giver who is the GM's alone reaches no player with a sent hook, and an open one does",
    mirrors: mirrors('private.keep_send_giver'),
    async run(ctx) {
      const people = [
        { id: 'open-one', name: 'Mother Tallow', role: 'harbour clerk' },
        { id: 'whole-one', name: 'Quill of the dark ferry', role: 'ferry hand', gmOnly: true },
        { id: 'unnamed-one', name: 'Rook the unsaid', role: 'bell founder', gmOnly: ['name'] },
        { id: 'Refused One', name: 'Pike the refused', role: 'eel spy', gmOnly: ['role'] },
        // Too long with its link mark for the importer, and short enough without it for a send.
        { id: 'long-one', name: `[[npc:open-one|Tench ${long(185)}]]`, role: 'weir breaker', gmOnly: ['role'] },
      ];
      // A giver in the book's own words, whom the hook itself marks as the GM's.
      const UNSAID = { name: 'Heron of the sluice', role: 'keeper of nothing' };
      const hookOf = (id: string) => `from-${id.toLowerCase().replace(' ', '-')}`;
      const read = readPackJson(
        JSON.stringify({
          format: 'tabletop-pack',
          formatVersion: 2,
          meta: { id: 'dark-ferry', name: 'The Dark Ferry', version: '1.0.0', kind: 'adventure' },
          npcs: people,
          adventureHooks: [
            ...people.map(({ id }) => ({ id: hookOf(id), name: `The hook ${id}`, text: BODY, pays: '', giverNpcId: id })),
            { id: 'marked-itself', name: 'The hook marked itself', text: BODY, pays: '', giver: UNSAID, gmOnly: ['giver'] },
          ],
        }),
      );
      if (!read.ok) throw new Error(read.message);
      const w = await byTheWeir(ctx, {});
      const packId = await ctx.as('gm', importPack, { pack: read.pack });
      await ctx.as('gm', attachPack, { campaignId: w.campaign.id, packId });
      const ferry = { ...w, packId };
      const open = await send(ctx, ferry, hookOf('open-one'));
      for (const { id } of people.slice(1)) await send(ctx, ferry, hookOf(id));
      await send(ctx, ferry, 'marked-itself');

      expect((await beside(ctx, 'playerA', ferry)).givers, `Player A (${ctx.side})`).toEqual({ [open.id]: TALLOW });
      const secrets = [...people.slice(1), UNSAID].flatMap(({ name, role }) => [name, role]);
      expect(leaksIn(await everything(ctx, 'playerA', ferry), secrets), `Player A, everything (${ctx.side})`).toEqual([]);
      expect(leaksIn(await everything(ctx, 'gm', ferry), secrets), `the GM reads them all (${ctx.side})`).toEqual(secrets);
    },
  },
  {
    // Purpose: one end for each send, read by whoever has the hook and by nobody else, with the send, the marks and the
    // Notes as they were; each refusal in its own words; and the line in the log goes to the send's own readers.
    says: 'the GM ends a hook for those it was sent to, once; the send, its marks and the Notes stay, and a rumour, an undone send or an ended one is refused',
    mirrors: mirrors('public.end_hook, private.log_audience_hook_send_ends'),
    async run(ctx) {
      const w = await byTheWeir(ctx, { party: tallow(), warden: tallow(), undone: tallow() });
      const party = await send(ctx, w, 'party');
      const toWren = await send(ctx, w, 'warden', w.wren);
      await ctx.as('playerA', archiveHook, { send: party });
      await ctx.as('playerA', writePlayerNotes, { campaignId: w.campaign.id, body: 'Ask about the bell.', version: null });
      const mine = async () =>
        ctx.read('playerA', async (db, user) => ({
          calls: await loadPlayerCalls(db, w.campaign.id, user.id),
          marks: await loadPlayerMarks(db, w.campaign.id, user.id),
          notes: await loadPlayerNotes(db, w.campaign.id, user.id),
        }));
      const before = { mine: await mine(), sends: await ctx.stored('hook_sends', { campaign_id: w.campaign.id }), givers: (await beside(ctx, 'playerA', w)).givers };

      for (const who of ['playerA', 'playerB', 'outsider'] as const) await ctx.refused(who, endHook, { send: party });
      expect((await beside(ctx, 'gm', w)).ended, `nothing ended yet (${ctx.side})`).toEqual([]);

      await ctx.as('gm', endHook, { send: party });
      for (const who of ['gm', 'playerA', 'playerB'] as const) expect((await beside(ctx, who, w)).ended, `${who}, the party's ended (${ctx.side})`).toEqual([party.id]);
      await ctx.as('gm', endHook, { send: toWren });
      expect((await beside(ctx, 'playerA', w)).ended, `Player A (${ctx.side})`).toEqual([party.id, toWren.id].sort());
      expect((await beside(ctx, 'playerB', w)).ended, `Player B, another's hook (${ctx.side})`).toEqual([party.id]);
      expect({ mine: await mine(), sends: await ctx.stored('hook_sends', { campaign_id: w.campaign.id }), givers: (await beside(ctx, 'playerA', w)).givers }, `all else as it was (${ctx.side})`).toEqual(before);

      // The log: the party's end is everyone's, Wren's hers and the GM's.
      const YOU = 'You ended a call to adventure.';
      const GM = 'Your GM ended a call to adventure.';
      expect(await endLines(ctx, 'gm', w), `the GM's log (${ctx.side})`).toEqual([YOU, YOU]);
      expect(await endLines(ctx, 'playerA', w), `Player A's log (${ctx.side})`).toEqual([GM, GM]);
      expect(await endLines(ctx, 'playerB', w), `Player B's log (${ctx.side})`).toEqual([GM]);

      // Refused in words, one for each. An ended send taken back is said to be undone, not ended.
      const ends = () => ctx.stored('hook_send_ends', { campaign_id: w.campaign.id });
      const count = (await ends()).length;
      const refusedWith = (ref: CallSendRef, words: string) => expect(ctx.as('gm', endHook, { send: ref }), `${words} (${ctx.side})`).rejects.toThrow(words);
      await refusedWith(party, 'That call to adventure has already ended. Nothing changed.');
      const heard = await rumour(ctx, w);
      await refusedWith({ ...party, id: heard.id }, "A rumour can't be ended. Only a call to adventure can.");
      const taken = await send(ctx, w, 'undone');
      await undoLine(ctx, w, 'hook_sends', taken.id, 'hook.send');
      await refusedWith(taken, 'That call to adventure was undone, so there is nothing to end.');
      await undoLine(ctx, w, 'hook_sends', party.id, 'hook.send');
      await refusedWith(party, 'That call to adventure was undone, so there is nothing to end.');
      await undoLine(ctx, w, 'hook_sends', heard.id, 'rumour.give');
      await refusedWith({ ...party, id: heard.id }, "A rumour can't be ended. Only a call to adventure can.");
      expect(await ends(), `no refusal ended anything (${ctx.side})`).toHaveLength(count);
      // Sent and not taken back, an ended hook still refuses a second send, as any live one does.
      await expect(send(ctx, w, 'warden', w.wren), `a second send (${ctx.side})`).rejects.toThrow();
    },
  },
  {
    // Purpose: the toast's Undo and the log's leave one state: nobody reads the hook as ended, it can be ended again, and
    // an end once undone never comes back. A player undoes none.
    says: "Undo takes an end away by the toast or by the log alike, and the hook can be ended again; a player can't undo it",
    mirrors: mirrors('public.end_hook, private.hook_send_end_rules, public.undoable_tables'),
    async run(ctx) {
      const w = await byTheWeir(ctx, { toast: tallow(), log: tallow() });
      const states: unknown[] = [];
      for (const door of ['toast', 'log'] as const) {
        const ref = await send(ctx, w, door);
        const end = await ctx.as('gm', endHook, { send: ref });
        await expect(undoLine(ctx, w, 'hook_send_ends', end, 'hook.end', 'playerA'), `a player's Undo (${ctx.side})`).rejects.toThrow();
        expect((await beside(ctx, 'playerA', w)).ended, `still ended (${ctx.side})`).toContain(ref.id);
        if (door === 'toast') expect(await undoByToast(ctx, w, end), `the toast's Undo (${ctx.side})`).toMatchObject({ kind: 'undone', result: { ok: true } });
        else await undoLine(ctx, w, 'hook_send_ends', end, 'hook.end');
        const [row] = await ctx.stored('hook_send_ends', { id: end });
        for (const who of ['gm', 'playerA', 'playerB'] as const) expect((await beside(ctx, who, w)).ended, `${who}, undone by the ${door} (${ctx.side})`).not.toContain(ref.id);
        states.push({ undone: row!.undone, sent: (await ctx.stored('hook_sends', { id: ref.id }))[0]!.undone, giver: (await beside(ctx, 'playerA', w)).givers[ref.id] });

        const again = await ctx.as('gm', endHook, { send: ref });
        expect(again, `ended again, a new end (${ctx.side})`).not.toBe(end);
        expect((await beside(ctx, 'playerA', w)).ended).toContain(ref.id);
        await expect(undoLine(ctx, w, 'hook_send_ends', end, 'hook.end'), `the first end's Undo, twice (${ctx.side})`).rejects.toThrow('That was already undone.');
        // An Undo of the Undo would make a second live end of one send.
        const ended = await newestLine(ctx, { campaignId: w.campaign.id, table: 'hook_send_ends', id: end }, 'hook.end');
        const undone = (await ctx.stored('events', { campaign_id: w.campaign.id, target_table: 'hook_send_ends', target_id: end })).find((e) => e.reverts_event_id === ended)!;
        await expect(ctx.undo('gm', { campaignId: w.campaign.id, eventId: String(undone.id) }), `an Undo of the Undo (${ctx.side})`).rejects.toThrow();
        expect(await ctx.stored('hook_send_ends', { send_id: ref.id, undone: false }), `one live end (${ctx.side})`).toMatchObject([{ id: again }]);
      }
      expect(states[0], `one state by either door (${ctx.side})`).toEqual(states[1]);
      expect(states[0]).toEqual({ undone: true, sent: false, giver: TALLOW });
    },
  },
  {
    // Purpose: the send taken back after its end takes both from the players; the same hook sent anew is a new send, not
    // ended; and the old end's own Undo still works and changes nothing a player reads.
    says: 'an ended hook the GM then takes back is gone for its players, and sent again it is not ended',
    mirrors: mirrors('the policies of public.hook_send_givers and public.hook_send_ends'),
    async run(ctx) {
      const w = await byTheWeir(ctx, { party: tallow() });
      const first = await send(ctx, w, 'party');
      const end = await ctx.as('gm', endHook, { send: first });
      await undoLine(ctx, w, 'hook_sends', first.id, 'hook.send');
      expect(await beside(ctx, 'playerA', w), `taken back (${ctx.side})`).toEqual({ givers: {}, ended: [] });
      const second = await send(ctx, w, 'party');
      const now = { givers: { [second.id]: TALLOW }, ended: [] };
      expect(await beside(ctx, 'playerA', w), `sent again (${ctx.side})`).toEqual(now);
      await undoLine(ctx, w, 'hook_send_ends', end, 'hook.end');
      expect(await beside(ctx, 'playerA', w), `the old end undone (${ctx.side})`).toEqual(now);
      expect((await beside(ctx, 'gm', w)).ended, `the GM (${ctx.side})`).toEqual([]);
    },
  },
];
