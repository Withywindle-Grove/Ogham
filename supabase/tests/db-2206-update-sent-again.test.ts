// Issue #2206: the save of a pack that gets no answer is sent again, and is saved once (public.import_pack;
// src/modules/library/library.ts, sendSave). For a new pack: db-2031-pack-and-find-once.test.ts. A local database, CI's or
// the TEST project; invented names.
//   Purpose:
//   1. Two overlapping copies of one Update, and one more sent later, save it once: each answers with the pack, a place
//      made from it is reworded once and gets a new piece once, and the log has no line more.
//   2. A copy that arrives after a later Update changes nothing: the pack and the place keep the later words.
//   3. An Update's Undo sent twice puts the old words back once.
//   4. An Update with no request id (a call from outside the app) is saved each time it is sent, as before.
//   5. Another person who sends the same request id is refused: they get no answer about a pack that is not theirs.
//   6. The app's import, Update, edit of an entry and copy of a homebrew each go through when the first answer is lost,
//      and are saved once.
//   7. An Update refused under a request id leaves no trace: the next one under that id is saved in full; and a save over another pack under the id of a done
//      request is refused, never answered as saved.
//   8. An import and an Update whose answers were all lost, tried again by the person, are saved once (#2758), and the
//      Update's Undo goes back to the version before it, and never over a save made between the two tries; the file picked
//      again is a new import.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { createDb, type Db } from '../../src/core/supabase.ts';
import { placeFromPack } from '../../src/modules/expedition/placeFromPack.ts';
import { loadReadablePlaceEntry } from '../../src/modules/expedition/placePlay.ts';
import { refreshesOf } from '../../src/modules/expedition/refreshPlaces.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { copyHomebrewToLibrary, editPackEntry, importOnce, importPack, updatePack, updateWithUndo } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { sendTwiceAtOnce, tagged } from './sendTwice.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
/** The GM's connection as the app makes it. */
let app: Db;
let gm: CurrentUser;
const registry = createAppRegistry();

beforeAll(async () => {
  world = await buildWorld();
  app = createDb({ supabaseUrl: world.project.url, supabasePublishableKey: world.project.publishableKey });
  const { data } = await world.gm.db.auth.getSession();
  const signedIn = await app.auth.setSession({ access_token: data.session!.access_token, refresh_token: data.session!.refresh_token });
  if (signedIn.error) throw signedIn.error;
  gm = (await loadCurrentUser(app)) as CurrentUser;
}, 300_000);
afterEach(() => vi.unstubAllGlobals());
afterAll(async () => {
  await app?.auth.stopAutoRefresh();
  if (world) await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

async function run<I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, app, gm, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

/** A pack with one place. Version 1 has its description only; a later version adds a clue, and rewords the description if `reworded`. */
function weir(version: string, reworded: boolean) {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'The Reed Weir', version, kind: 'adventure' },
      locations: [{ id: 'weir', name: 'The Weir', type: 'site', playerView: { text: `Water${reworded ? ` ${version}` : ''}.` }, ...(version === '1' ? {} : { clues: [{ text: `A boot ${version}.` }] }) }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** The pack's version 1 in the GM's library and campaign, with the place made from it; what a save sends, and what is stored. */
async function setUp(reworded: boolean) {
  const packId = await run(importPack, { pack: weir('1', reworded) });
  await run(attachPack, { campaignId: world.campaignId, packId });
  const place = await run(placeFromPack, { campaignId: world.campaignId, entry: (await loadReadablePlaceEntry(app, packId, 'weir'))! });
  const argsOf = async (version: string, undoes?: string) => {
    const pack = weir(version, reworded);
    const places = undoes ? { undo_places_of: undoes } : { places: (await refreshesOf(app, world.gm.id, packId, pack.entries))! };
    return {
      meta: { name: pack.meta.name, version, kind: 'adventure', format_version: 2, ...places },
      entries: pack.entries.map((e) => ({ kind: e.kind, pack_entry_id: e.packEntryId, name: e.name, data: e.data })),
      replace_pack_id: packId,
    };
  };
  const stored = async () => ({
    version: must(await world.admin.from('packs').select('version').eq('id', packId).single()).version as string,
    pieces: must(await world.admin.from('place_pieces').select('body').eq('place_id', place.id).eq('undone', false).order('position')).map((p) => p.body as string),
  });
  return { packId, argsOf, stored };
}
type Args = Awaited<ReturnType<Awaited<ReturnType<typeof setUp>>['argsOf']>>;

/** One send on a fresh connection, so each is the first part of its request. */
const send = (args: Args, requestId: string, person: Person = world.gm) => tagged(person, 'library.update', requestId).rpc('import_pack', args);
const linesOf = async (requestId: string) => must(await world.admin.from('events').select('id').eq('request_id', requestId)).length;

describe.each([
  { what: 'rewords the place', reworded: true, words: (v: string) => [`Water ${v}.`, `A boot ${v}.`] },
  { what: 'only adds a piece to the place', reworded: false, words: (v: string) => ['Water.', `A boot ${v}.`] },
])('an Update that $what', ({ reworded, words }) => {
  // Purpose 1.
  it('sent twice at once, then again, is saved once', async () => {
    const { packId, argsOf, stored } = await setUp(reworded);
    const two = await argsOf('2');
    const requestId = crypto.randomUUID();
    expect(await sendTwiceAtOnce(`public.packs where id = '${packId}'`, () => send(two, requestId))).toEqual([packId, packId]);
    expect(await stored()).toEqual({ version: '2', pieces: words('2') });
    const lines = await linesOf(requestId);
    // The Update's line for the players or the GM, and the place's own.
    expect(lines).toBeGreaterThan(1);
    expect(must(await send(two, requestId))).toBe(packId);
    expect(await stored()).toEqual({ version: '2', pieces: words('2') });
    expect(await linesOf(requestId)).toBe(lines);
  }, 90_000);

  // Purposes 2 and 3.
  it('that arrives again after a later Update changes nothing; an Undo sent twice puts the words back once', async () => {
    const { packId, argsOf, stored } = await setUp(reworded);
    const [older, later, back] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    const two = await argsOf('2');
    must(await send(two, older));
    must(await send(await argsOf('3'), later));
    const lines = await linesOf(older);
    expect(must(await send(two, older))).toBe(packId);
    expect(await stored()).toEqual({ version: '3', pieces: words('3') });
    expect(await linesOf(older)).toBe(lines);

    const undo = await argsOf('2', later);
    must(await send(undo, back));
    expect(await stored()).toEqual({ version: '2', pieces: words('2') });
    const undoLines = await linesOf(back);
    expect(must(await send(undo, back))).toBe(packId);
    expect(await stored()).toEqual({ version: '2', pieces: words('2') });
    expect(await linesOf(back)).toBe(undoLines);
  }, 60_000);
});

describe('other saves over a pack', () => {
  // Purpose 4.
  it('with no request id are each saved', async () => {
    const { packId, argsOf, stored } = await setUp(true);
    const untagged = async (version: string) => must(await world.gm.db.rpc('import_pack', await argsOf(version)));
    for (const version of ['2', '3', '2']) {
      expect(await untagged(version)).toBe(packId);
      expect((await stored()).version).toBe(version);
    }
  }, 60_000);

  // Purpose 5.
  it("of another person's are refused, under the same request id too", async () => {
    const { argsOf, stored } = await setUp(true);
    const two = await argsOf('2');
    const requestId = crypto.randomUUID();
    must(await send(two, requestId));
    expect((await send(two, requestId, world.playerA)).error?.code).toBe('42501');
    expect((await stored()).version).toBe('2');
  }, 60_000);

  // Purpose 7.
  it('are saved in full after a refused first copy, and refused over another pack under a done request', async () => {
    const [one, other] = [await setUp(true), await setUp(true)];
    const two = await one.argsOf('2');
    const requestId = crypto.randomUUID();
    // Refused at the place, its last step: the place "has changed since".
    const stale = structuredClone(two);
    (stale.meta as unknown as { places: { version: number }[] }).places[0]!.version += 1;
    expect((await send(stale, requestId)).error?.code).toBe('GR409');
    expect(must(await send(two, requestId))).toBe(one.packId);
    expect(await one.stored()).toEqual({ version: '2', pieces: ['Water 2.', 'A boot 2.'] });
    expect((await send(await other.argsOf('2'), requestId)).error?.message).toBe('That request was already made.');
    expect((await other.stored()).version).toBe('1');
  }, 60_000);
});

/** Loses the answers of the next sends of a pack: the app hears nothing of them. Tells each send's outcome in the database. */
function loseTheNextAnswer(howMany = 1): () => string[] {
  const real = globalThis.fetch;
  const sent: string[] = [];
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const answer = await real(input, init);
    if (!String(input).includes('/rpc/import_pack')) return answer;
    sent.push(answer.ok ? 'saved' : 'refused');
    if (sent.length > howMany) return answer;
    throw new TypeError('Failed to fetch');
  });
  return () => sent;
}
/** The first send was saved, its answer lost, and the second answered. */
const TWICE = ['saved', 'saved'];

// Purpose 6.
describe("the app's own saves, when the first answer is lost", () => {
  const packsNamed = async (name: string) => must(await world.admin.from('packs').select('id').eq('owner_user_id', world.gm.id).is('campaign_id', null).eq('name', name)).map((p) => p.id as string);

  it('an import makes one pack', async () => {
    const pack = weir('1', true);
    const sent = loseTheNextAnswer();
    const made = await run(importPack, { pack: { ...pack, meta: { ...pack.meta, name: 'The Lost Weir' } } });
    expect(sent()).toEqual(TWICE);
    expect(await packsNamed('The Lost Weir')).toEqual([made]);
  }, 30_000);

  it('an Update is saved once, with its place', async () => {
    const { packId, stored } = await setUp(false);
    const sent = loseTheNextAnswer();
    const done = await run(updatePack, { packId, ownerUserId: world.gm.id, pack: weir('2', false) });
    expect(sent()).toEqual(TWICE);
    expect(done.packId).toBe(packId);
    expect(await stored()).toEqual({ version: '2', pieces: ['Water.', 'A boot 2.'] });
  }, 30_000);

  it('an edit of an entry is saved, and a copy of a homebrew makes one pack', async () => {
    const packId = await run(importPack, { pack: weir('1', true) });
    let sent = loseTheNextAnswer();
    await run(editPackEntry, { packId, ownerUserId: world.gm.id, kind: 'location', packEntryId: 'weir', data: { name: 'The Old Weir', type: 'site' } });
    expect(sent()).toEqual(TWICE);
    expect(must(await world.admin.from('library_entries').select('name').eq('pack_id', packId))).toEqual([{ name: 'The Old Weir' }]);
    vi.unstubAllGlobals();

    sent = loseTheNextAnswer();
    const copy = await run(copyHomebrewToLibrary, { campaignId: world.campaignId, packId, name: 'Weir notes' });
    expect(sent()).toEqual(TWICE);
    expect(await packsNamed('Weir notes (copy)')).toEqual([copy]);
  }, 40_000);

  // Purpose 8. Each first save takes 13 seconds: the app's own four sends.
  it('an import tried again after four lost answers makes one pack; the file picked again makes another', async () => {
    const named = () => {
      const pack = weir('1', true);
      return { ...pack, meta: { ...pack.meta, name: 'The Sunk Weir' } };
    };
    const pack = named();
    const sent = loseTheNextAnswer(4);
    expect(await importOnce(registry, app, gm, pack)).toMatchObject({ ok: false, noAnswer: true });
    const [saved, ...more] = await packsNamed('The Sunk Weir');
    expect(more).toEqual([]);
    expect(await importOnce(registry, app, gm, pack)).toEqual({ ok: true, value: saved });
    expect(sent()).toEqual(Array(5).fill('saved'));
    expect(await packsNamed('The Sunk Weir')).toEqual([saved]);
    expect(await importOnce(registry, app, gm, named())).toMatchObject({ ok: true });
    expect(await packsNamed('The Sunk Weir')).toHaveLength(2);
  }, 60_000);

  it('an Update tried again after four lost answers is saved once, and its Undo goes back to the version before it', async () => {
    const { packId, stored } = await setUp(false);
    // An entry that the Update drops, and its Undo puts back.
    must(await world.admin.from('library_entries').insert({ pack_id: packId, kind: 'item', pack_entry_id: 'hook', name: 'Reed hook', data: { id: 'hook', name: 'Reed hook' } }).select('id'));
    const names = async () => must(await world.admin.from('library_entries').select('name').eq('pack_id', packId).eq('removed', false).order('name')).map((e) => e.name as string);
    const two = weir('2', false);
    const sent = loseTheNextAnswer(4);
    const target = { id: packId, ownerUserId: world.gm.id };
    expect(await updateWithUndo(registry, app, gm, target, two)).toMatchObject({ ok: false, noAnswer: true });
    const savedAt = async () => must(await world.admin.from('packs').select('updated_at').eq('id', packId).single()).updated_at as string;
    const first = await savedAt();
    const again = await updateWithUndo(registry, app, gm, target, two);
    if (!again.ok) throw new Error(again.message);
    expect(sent()).toEqual(Array(5).fill('saved'));
    expect(await savedAt()).toBe(first);
    expect(await stored()).toEqual({ version: '2', pieces: ['Water.', 'A boot 2.'] });
    expect(await names()).toEqual(['The Weir']);

    let undone: unknown;
    await again.value({ isBusy: () => false, setBusy: () => undefined, onDone: (result) => (undone = result) });
    expect(undone).toEqual({ ok: true, value: packId });
    expect(await stored()).toEqual({ version: '1', pieces: ['Water.'] });
    expect(await names()).toEqual(['Reed hook', 'The Weir']);
  }, 60_000);

  // The first was saved, then an entry was edited: the second try writes nothing, and its Undo leaves the edit alone.
  it("an Update tried again after a later save doesn't let its Undo write over that save", async () => {
    const packId = await run(importPack, { pack: weir('1', true) });
    const two = weir('2', true);
    loseTheNextAnswer(4);
    const target = { id: packId, ownerUserId: world.gm.id };
    expect(await updateWithUndo(registry, app, gm, target, two)).toMatchObject({ ok: false, noAnswer: true });
    vi.unstubAllGlobals();
    await run(editPackEntry, { packId, ownerUserId: world.gm.id, kind: 'location', packEntryId: 'weir', data: { name: 'The Mended Weir', type: 'site' } });
    const again = await updateWithUndo(registry, app, gm, target, two);
    if (!again.ok) throw new Error(again.message);
    let undone: unknown;
    await again.value({ isBusy: () => false, setBusy: () => undefined, onDone: (result) => (undone = result) });
    expect(undone).toMatchObject({ ok: false, reason: 'stale' });
    expect(must(await world.admin.from('library_entries').select('name').eq('pack_id', packId))).toEqual([{ name: 'The Mended Weir' }]);
  }, 60_000);

  // The first never arrived, and the pack was edited: the second try saves, and its Undo goes back to the edited version.
  it('an Update whose first try never arrived is saved by the second, and its Undo goes back to what stood just before', async () => {
    const packId = await run(importPack, { pack: weir('1', true) });
    const two = weir('2', true);
    const real = globalThis.fetch;
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => (String(input).includes('/rpc/import_pack') ? Promise.reject(new TypeError('Failed to fetch')) : real(input, init)));
    const target = { id: packId, ownerUserId: world.gm.id };
    expect(await updateWithUndo(registry, app, gm, target, two)).toMatchObject({ ok: false, noAnswer: true });
    vi.unstubAllGlobals();
    await run(editPackEntry, { packId, ownerUserId: world.gm.id, kind: 'location', packEntryId: 'weir', data: { name: 'The Mended Weir', type: 'site' } });
    const again = await updateWithUndo(registry, app, gm, target, two);
    if (!again.ok) throw new Error(again.message);
    const name = async () => must(await world.admin.from('library_entries').select('name').eq('pack_id', packId));
    expect(await name()).toEqual([{ name: 'The Weir' }]);
    await again.value({ isBusy: () => false, setBusy: () => undefined, onDone: (result) => expect(result).toMatchObject({ ok: true }) });
    expect(await name()).toEqual([{ name: 'The Mended Weir' }]);
  }, 60_000);

  // The first never arrived, the pack was edited, and the second was saved with its answers lost: the third writes nothing,
  // and its Undo goes back to the edited version, which the second replaced, not to what stood before the first.
  it('the Undo of a third try goes back to the version that the second one replaced', async () => {
    const packId = await run(importPack, { pack: weir('1', true) });
    const two = weir('2', true);
    const real = globalThis.fetch;
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => (String(input).includes('/rpc/import_pack') ? Promise.reject(new TypeError('Failed to fetch')) : real(input, init)));
    const target = { id: packId, ownerUserId: world.gm.id };
    expect(await updateWithUndo(registry, app, gm, target, two)).toMatchObject({ ok: false, noAnswer: true });
    vi.unstubAllGlobals();
    await run(editPackEntry, { packId, ownerUserId: world.gm.id, kind: 'location', packEntryId: 'weir', data: { name: 'The Mended Weir', type: 'site' } });
    loseTheNextAnswer(4);
    expect(await updateWithUndo(registry, app, gm, target, two)).toMatchObject({ ok: false, noAnswer: true });
    vi.unstubAllGlobals();
    const name = async () => must(await world.admin.from('library_entries').select('name').eq('pack_id', packId));
    expect(await name()).toEqual([{ name: 'The Weir' }]);
    const again = await updateWithUndo(registry, app, gm, target, two);
    if (!again.ok) throw new Error(again.message);
    await again.value({ isBusy: () => false, setBusy: () => undefined, onDone: (result) => expect(result).toMatchObject({ ok: true }) });
    expect(await name()).toEqual([{ name: 'The Mended Weir' }]);
  }, 90_000);

  // The pack attached between the two tries: many more reads go before the second save, which is the same request all the same.
  it('an Update tried again is the same request when more is read before it', async () => {
    const packId = await run(importPack, { pack: weir('1', true) });
    const savedAt = async () => must(await world.admin.from('packs').select('updated_at').eq('id', packId).single()).updated_at as string;
    const two = weir('2', true);
    loseTheNextAnswer(4);
    const target = { id: packId, ownerUserId: world.gm.id };
    expect(await updateWithUndo(registry, app, gm, target, two)).toMatchObject({ ok: false, noAnswer: true });
    await run(attachPack, { campaignId: world.campaignId, packId });
    const first = await savedAt();
    expect(await updateWithUndo(registry, app, gm, target, two)).toMatchObject({ ok: true });
    expect(await savedAt()).toBe(first);
  }, 60_000);
});
