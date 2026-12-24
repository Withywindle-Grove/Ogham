// The hooks and rumours of every pack, not only the adventures' (#2087; Francis, 23 Dec 2026: "Show all hooks and rumors,
// gm decides what players see"; migration 20261226020503). A throwaway database or CI's; invented content. The setting
// pack here comes in through the database's own import, its rumours table and its hook both marked open to players
// ("gmOnly": false), which the app's own check refuses. What it checks:
//   1. before the GM sends anything, no player reads the setting pack's hook or its rumours table by any read of the
//      library (campaign_rules, campaign_library, a direct read, the entries' hidden parts), nor in the GM's own list;
//   2. the GM reads both, in the list the two screens show;
//   3. the GM gives a rumour and sends a hook of a setting pack; the players read the words sent and nothing else of
//      either entry but its id (07, ls-4), and the entries stay closed to them;
//   4. one given to a character reaches no other player;
//   5. a pack the campaign doesn't use is refused in words, and a player can give nothing;
//   6. Undo of a give takes it from the players.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { loadCalls, sendHook } from '../../src/modules/library/callsToAdventure.ts';
import { giveRumour } from '../../src/modules/library/rumours.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}

const BELL = 'A drowned bell rings under the fen before a storm';
const TOLL = 'The toll-keeper pays in lamp oil';
const NOTE = 'The bell is a Bog lurker with a clapper';
const TABLE = 'fen-talk';
const TABLE_NAME = 'What they say in the fen';
const HOOK = 'fen-ferry';
const HOOK_WORDS = 'Nobody has crossed at the ferry for a week.';
const SUITS = 'Anyone who can pole a raft';
const NAMES = 'Marda, Tam, Osric';

let packId = '';
let strangePackId = '';
const importRaw = async (name: string) => {
  const made = await world.gm.db.rpc('import_pack', {
    meta: { name, version: '1', kind: 'setting', format_version: 2, source: '', notes: '' },
    entries: [
      { kind: 'table', pack_entry_id: TABLE, name: TABLE_NAME, data: { uses: ['world.rumours'], gmOnly: false, die: 'd2', rows: [{ min: 1, max: 1, result: BELL, truth: 'partial', note: NOTE }, { min: 2, max: 2, result: TOLL, truth: 'false', note: NOTE }] } },
      { kind: 'table', pack_entry_id: 'fen-names', name: 'Fen names', data: { uses: ['people.names'], gmOnly: false, die: 'd4', rows: [{ min: 1, max: 4, result: NAMES }] } },
      { kind: 'adventureHook', pack_entry_id: HOOK, name: 'The ferry has stopped', data: { gmOnly: false, text: HOOK_WORDS, pays: 'Free crossings', suits: SUITS, giver: null, order: 0 } },
    ],
    replace_pack_id: null,
  });
  if (made.error) throw made.error;
  return made.data as string;
};

beforeAll(async () => {
  world = await buildWorld();
  packId = await importRaw('The Fen Country');
  strangePackId = await importRaw('The Far Country');
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: packId, option_choices: {}, priority: 50 }).select());
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

/** Everything this person's device can read of the pack's entries, as text: the rules, the library, the rows, their hidden parts. */
async function libraryReads(person: Person): Promise<string> {
  const [rules, library, direct, hidden] = await Promise.all([
    person.db.rpc('campaign_rules', { campaign: world.campaignId }),
    person.db.rpc('campaign_library', { campaign: world.campaignId }),
    person.db.from('library_entries').select('*').eq('pack_id', packId),
    person.db.from('library_entry_secrets').select('*').eq('pack_id', packId),
  ]);
  for (const read of [rules, library, direct, hidden]) expect(read.error).toBeNull();
  return JSON.stringify([rules.data, library.data, direct.data, hidden.data]);
}
const sendsAs = async (person: Person) => must(await person.db.from('hook_sends').select('*').eq('campaign_id', world.campaignId));
const linesAs = async (person: Person) => JSON.stringify(must(await person.db.from('events').select('type, before, after').eq('campaign_id', world.campaignId)));
/** None of these is ever a player's, sent or not. The table's id is not one of them: a give carries it (07, ls-4). */
const gmsAlone = (payload: string) => {
  for (const secret of [NOTE, SUITS, TABLE_NAME, 'partial', '"truth"']) expect(payload).not.toContain(secret);
};
const closed = async (person: Person) => {
  const read = await libraryReads(person);
  // The pack's open table is there, so the reads themselves work.
  expect(read).toContain(NAMES);
  gmsAlone(read);
  for (const words of [BELL, TOLL, HOOK_WORDS, TABLE, HOOK]) expect(read).not.toContain(words);
};

describe("a setting pack's hooks and rumours, before the GM sends any", () => {
  // Purpose (1): no player reads them by any read, although the pack marks both open, nor sees a line about them.
  it('reach no player by any read', async () => {
    for (const person of [world.playerA, world.playerB]) {
      await closed(person);
      expect(await sendsAs(person)).toEqual([]);
      const lines = await linesAs(person);
      for (const words of [BELL, TOLL, HOOK_WORDS]) expect(lines).not.toContain(words);
      expect(await loadCalls(asDb(person), world.campaignId)).toEqual({ adventures: [], sends: [], gives: [] });
    }
  });

  // Purpose (2): the GM's list has both, whole. (The reads above are not empty because the pack failed to arrive.)
  it("are in the GM's list", async () => {
    expect(await libraryReads(world.gm)).toContain(NOTE);
    const calls = await loadCalls(asDb(world.gm), world.campaignId);
    expect(calls?.adventures.map((a) => [a.kind, a.name, a.hooks.map((h) => h.id), a.rumours.map((t) => [t.id, t.rows.map((r) => r.words)])])).toEqual([['setting', 'The Fen Country', [HOOK], [[TABLE, [BELL, TOLL]]]]]);
  });
});

describe('sent by the GM', () => {
  const give = (person: Person, over: { packId?: string; min?: number; actorId?: string | null } = {}) =>
    as(person, giveRumour, { campaignId: world.campaignId, packId, tableId: TABLE, min: over.min ?? 1, max: over.min ?? 1, actorId: null, ...over });

  // Purpose (5): a player gives nothing, by the command or the function; a pack the campaign doesn't use is refused in words.
  it('a player can give nothing, and a pack outside the campaign is refused', async () => {
    expect(await give(world.playerA)).toMatchObject({ ok: false });
    const raw = await world.playerA.db.rpc('give_rumour', { campaign: world.campaignId, pack: packId, table_key: TABLE, row_min: 1, row_max: 1 });
    expect(raw.error?.code).toBe('42501');
    expect(JSON.stringify(raw)).not.toContain(BELL);
    expect(await give(world.gm, { packId: strangePackId })).toMatchObject({ ok: false, message: "That table of rumours isn't in this campaign." });
    expect(await sendsAs(world.gm)).toEqual([]);
  });

  // Purpose (3): a rumour and a hook of a setting pack go to the party: each player reads the words sent, and nothing
  // else of either entry; the entries themselves stay closed.
  it('to the party: the players read the words sent and nothing else', async () => {
    expect(await give(world.gm)).toMatchObject({ ok: true });
    expect(await as(world.gm, sendHook, { campaignId: world.campaignId, packId, hookId: HOOK, actorId: null, body: 'The ferry has stopped, they say.', pays: '' })).toMatchObject({ ok: true });
    for (const person of [world.playerA, world.playerB]) {
      const sends = await sendsAs(person);
      expect(sends.map((s) => [s.kind, s.name, s.body]).sort()).toEqual([
        ['hook', 'The ferry has stopped', 'The ferry has stopped, they say.'],
        ['rumour', 'A rumour', BELL],
      ]);
      const seen = JSON.stringify(sends) + (await linesAs(person));
      gmsAlone(seen);
      for (const words of [TOLL, HOOK_WORDS, 'Free crossings']) expect(seen).not.toContain(words);
      await closed(person);
    }
  });

  // Purpose (4): a rumour given to one character reaches that character's player alone, its log line included.
  it('to one character: no other player reads it', async () => {
    expect(await give(world.gm, { min: 2, actorId: world.ashId })).toMatchObject({ ok: true });
    expect((await sendsAs(world.playerB)).map((s) => s.body)).toContain(TOLL);
    expect(JSON.stringify(await sendsAs(world.playerA)) + (await linesAs(world.playerA))).not.toContain(TOLL);
  });

  // Purpose (6): the GM's Undo takes a given rumour from its hearer.
  it('Undo takes it back', async () => {
    const line = must(await world.admin.from('events').select('id').eq('campaign_id', world.campaignId).eq('type', 'rumour.give').order('seq', { ascending: false }).limit(1))[0]!;
    expect(await as(world.gm, undoChange, { campaignId: world.campaignId, eventId: line.id, authorUserId: world.gm.id })).toMatchObject({ ok: true });
    expect((await sendsAs(world.playerB)).map((s) => s.body)).not.toContain(TOLL);
  });
});
