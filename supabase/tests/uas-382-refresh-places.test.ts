// An Update refreshes the places made from its pack, in its own request (spec update-at-scale, D2; ticket #382;
// supabase/migrations/20261203220000_update_at_scale_382_refresh_places.sql). The GM's pack The Reed Fen goes from
// version 1 to version 2: every location is reworded. TEST project only (CI: a local Supabase); invented content.
//   Purpose:
//   1. An untouched place takes the new version's words (name, pieces, a piece added, one left out), and the notes an
//      old import wrote there become empty (#2363); a place where the GM changed such a note by hand keeps his words.
//   2. Hidden means hidden: a piece not yet shown stays unshown, and a player reads no new piece and none of the place's
//      log lines; a piece players were shown (at the place, or from its town) keeps its words while the rest of that
//      place refreshes, its name included.
//   3. The old words stay in the Update's events, under the id of its one "library.update" line.
//   4. The Update's Undo puts every old word back from those events; words the GM changed since stay his.
//   5. A refused Update leaves every place and the pack as they were.
//   6. A campaign whose GM is someone else, and a retired one, are left as they are; the result counts the first.
//   7. The database checks for itself: outside an Update the pack's words of a place can't be written; inside one, a place
//      of another GM and a piece players were shown keep their words whatever the request says.
//   8. The next Update refreshes the same place again (its words still read as the book's), and one whose shown piece
//      kept its old words: the rest of it follows, a new piece is stored unshown (#2423).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { placeFromPack } from '../../src/modules/expedition/placeFromPack.ts';
import { editPlace, loadGroupPlaces, loadReadablePlaceEntry, removePiece, setPlace, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { refreshesOf } from '../../src/modules/expedition/refreshPlaces.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack, loadBeforeUpdate, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const SECRET = 'Wren the miller hides in the loft.';
const LOCK_BY_HAND = 'Rusted shut. It opens at low water.';
function fen(version: '1' | '2' | '3'): ReadPack {
  const two = version !== '1';
  const words = (text: string) => (version === '1' ? text : `${text} Reeds choke it now${version === '3' ? ', and frost' : ''}.`);
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'The Reed Fen', version, kind: 'adventure' },
      locations: [
        {
          id: 'sunken-mill',
          name: two ? 'The Drowned Mill' : 'The Sunken Mill',
          type: 'site',
          playerView: { text: words('Black water laps at a rotted millwheel.'), exits: [{ text: 'A sluice gate', to: 'fen-lock' }] },
          gm: { notes: words(SECRET) },
          // In the file's order ("40 gp, 7 cp"); the database gives the keys back in its own.
          treasure: [{ text: 'A tin box', value: { silver: 40, cp: 7 } }],
          ...(two ? { hazards: [{ name: 'Wheel', appearance: 'The wheel groans', trigger: 'Touched', effect: 'It turns' }] } : { clues: [{ text: 'Flour on the stairs.' }] }),
        },
        { id: 'fen-lock', name: 'The Fen Lock', type: 'site', playerView: { text: words('A stone lock.') }, gm: { notes: 'Rusted shut.' } },
        { id: 'ferry-house', name: 'The Ferry House', type: 'site', playerView: { name: two ? 'A tarred house' : 'A low house', text: words('A lamp in the window.'), exits: [{ text: words('A jetty.') }] }, ...(version === '3' ? { clues: [{ text: 'A wet boot by the door.' }] } : {}) },
        { id: 'fenwick', name: 'Fenwick', type: 'area', playerView: { text: 'Stalls under a clock tower.' } },
        { id: 'reed-chapel', name: 'The Reed Chapel', type: 'site', parentId: 'fenwick', playerView: { text: words('Candles in green glass.'), exits: [{ text: words('A vestry door.') }] } },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

let packId = '';
let elsewhereId = ''; // a campaign run by Player B, where the pack's owner plays
const placeId: Record<string, string> = {};
const otherPlace = { retired: '', elsewhere: '' };

const make = async (campaignId: string, id: string) =>
  (await ok(as(world.gm, placeFromPack, { campaignId, entry: (await loadReadablePlaceEntry(asDb(world.gm), packId, id))! }))).id;
/** A place's words as stored: its name, players' name, notes and live pieces in order. */
async function wordsOf(id: string) {
  const [place, notes, pieces] = await Promise.all([
    world.admin.from('places').select('name, players_name').eq('id', id).single(),
    world.admin.from('place_notes').select('traps, puzzles, encounters, treasure, doors').eq('id', id).single(),
    world.admin.from('place_pieces').select('id, kind, body, lead, position, gm_value, gm_trigger, gm_stat_line').eq('place_id', id).eq('undone', false).order('position').order('created_at'),
  ]);
  return { place: must(place), notes: must(notes), pieces: must(pieces) };
}
const allWords = async () => Object.fromEntries(await Promise.all(Object.entries({ ...placeId, ...otherPlace }).map(async ([key, id]) => [key, await wordsOf(id)] as const)));
const bodies = async (id: string) => (await wordsOf(id)).pieces.map((p) => p.body);
/** The shown pieces a player reads: the ferry house's, of a visit the party has moved on from (at the place itself its description has no eye, #2019). */
const known = async () => must(await world.playerA.db.rpc('known_places_campaign', { campaign: world.campaignId })) as { place_name: string; body: string }[];
const version = async () => must(await world.admin.from('packs').select('version').eq('id', packId).single()).version;
async function update(pack: ReadPack) {
  const before = await loadBeforeUpdate(asDb(world.gm), packId);
  if (!before || before === 'missing') throw new Error('the pack before the Update did not load');
  const done = await ok(as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack }));
  return { done, undo: () => ok(as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, ...before, undoes: done.updateId })) };
}
/** import_pack as a hand-made request from the GM's own device, with whatever places it names. */
const forged = (pack: ReadPack, places: unknown) =>
  world.gm.db.rpc('import_pack', {
    meta: { name: pack.meta.name, version: pack.meta.version, kind: pack.meta.kind, format_version: pack.meta.formatVersion, places },
    entries: pack.entries.map((e) => ({ kind: e.kind, pack_entry_id: e.packEntryId, name: e.name, data: e.data })),
    replace_pack_id: packId,
  });

let asMade: Awaited<ReturnType<typeof allWords>>;

beforeAll(async () => {
  world = await buildWorld();
  packId = await ok(as(world.gm, importPack, { pack: fen('1') }));
  for (const campaignId of [world.campaignId, world.otherCampaignId]) await ok(as(world.gm, attachPack, { campaignId, packId }));
  for (const id of ['sunken-mill', 'fen-lock', 'ferry-house', 'fenwick', 'reed-chapel']) placeId[id] = await make(world.campaignId, id);

  // The mill's and the lock's notes hold the pack's line, as an import wrote it before the notes stopped (#1693).
  must(await world.admin.from('place_notes').update({ traps: SECRET }).eq('id', placeId['sunken-mill']!).select('id').single());
  must(await world.admin.from('place_notes').update({ traps: 'Rusted shut.' }).eq('id', placeId['fen-lock']!).select('id').single());

  // The GM changes the lock's by hand.
  const lock = await ok(as(world.gm, placeFromPack, { campaignId: world.campaignId, entry: (await loadReadablePlaceEntry(asDb(world.gm), packId, 'fen-lock'))! }));
  await ok(as(world.gm, editPlace, { campaignId: world.campaignId, place: lock, notes: { traps: LOCK_BY_HAND } }));

  // The party was at the ferry house and was shown its description; the chapel's was shown from its town, hidden again.
  const trip = await ok(as(world.gm, startExpedition, { campaignId: world.campaignId, mode: 'dungeon', placeId: placeId['ferry-house'] }));
  const visit = (await loadGroupPlaces(asDb(world.gm), world.campaignId, trip.id))!.get(1)!;
  await ok(as(world.gm, showPiece, { campaignId: world.campaignId, row: visit, piece: visit.pieces[0]! }));
  must(await world.admin.from('places').update({ safety: 'safe', town: { 'place:reed-chapel': { name: 'A chapel', kind: 'other', shown: true, open: true } } }).eq('id', placeId.fenwick!).select('id'));
  const town = must(await world.admin.from('group_places').insert({ campaign_id: world.campaignId, expedition_id: trip.id, group_number: 1, place_id: placeId.fenwick }).select('id').single());
  const [chapelText] = (await wordsOf(placeId['reed-chapel']!)).pieces;
  must(await world.admin.from('town_piece_shows').insert({ campaign_id: world.campaignId, group_place_id: town.id, piece_id: chapelText!.id, group_number: 1, shown: false }).select('id'));
  must(await world.admin.from('group_places').update({ moved_on: true }).eq('id', town.id).select('id'));
  // Then the party goes on.
  await ok(as(world.gm, setPlace, { campaignId: world.campaignId, group: 1, name: 'The Low Bank' }));

  // The same mill in a campaign of the GM's that is then retired, and in one run by Player B.
  otherPlace.retired = await make(world.otherCampaignId, 'sunken-mill');
  must(await world.admin.from('campaigns').update({ retired_at: new Date().toISOString() }).eq('id', world.otherCampaignId).select('id'));
  elsewhereId = must(await world.admin.from('campaigns').insert({ name: 'The Salt Marches', created_by: world.playerB.id }).select('id').single()).id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: elsewhereId, user_id: world.playerB.id, base_role: 'gm' },
        { campaign_id: elsewhereId, user_id: world.gm.id, base_role: 'player' },
      ])
      .select('user_id'),
  );
  must(await world.admin.from('campaign_packs').insert({ campaign_id: elsewhereId, pack_id: packId }).select('id'));
  const mill = await wordsOf(placeId['sunken-mill']!);
  otherPlace.elsewhere = must(await world.admin.from('places').insert({ campaign_id: elsewhereId, ...mill.place, pack_id: packId, pack_entry_id: 'sunken-mill' }).select('id').single()).id as string;
  must(await world.admin.from('place_notes').insert({ id: otherPlace.elsewhere, campaign_id: elsewhereId, ...mill.notes }).select('id'));
  const copied = mill.pieces.map((p) => ({ kind: p.kind, body: p.body, lead: p.lead, position: p.position, gm_value: p.gm_value, gm_trigger: p.gm_trigger, gm_stat_line: p.gm_stat_line }));
  must(await world.admin.from('place_pieces').insert(copied.map((piece) => ({ ...piece, campaign_id: elsewhereId, place_id: otherPlace.elsewhere }))).select('id'));
  asMade = await allWords();
}, 300_000);

afterAll(async () => {
  await world.admin.from('campaigns').update({ retired_at: null }).eq('id', world.otherCampaignId);
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('a refused Update', () => {
  it('leaves every place and the pack as they were', async () => {
    const places = (await refreshesOf(asDb(world.gm), world.gm.id, packId, fen('2').entries)) as { id: string; version: number }[];
    expect(places.length).toBeGreaterThan(1);
    // The last place was changed since the request was made.
    const last = places.length - 1;
    const refused = await forged(fen('2'), places.map((p, at) => (at === last ? { ...p, version: p.version + 1 } : p)));
    expect(refused.error?.code).toBe('GR409');
    expect(await allWords()).toEqual(asMade);
    expect(await version()).toBe('1');
  });
});

describe('an Update and its Undo', () => {
  let updated: Awaited<ReturnType<typeof update>>;
  let knownBefore: Awaited<ReturnType<typeof known>>;
  beforeAll(async () => {
    knownBefore = await known();
    updated = await update(fen('2'));
  }, 60_000);

  it("refreshes the untouched mill and empties the notes an old import wrote there; the lock's note the GM changed by hand stays", async () => {
    const mill = await wordsOf(placeId['sunken-mill']!);
    expect(mill.place.name).toBe('The Drowned Mill');
    expect(asMade['sunken-mill']!.notes.traps).toBe(SECRET);
    expect(mill.notes).toEqual({ traps: '', puzzles: '', encounters: '', treasure: '', doors: '' });
    expect(mill.pieces.map((p) => [p.kind, p.body, p.gm_value, p.gm_trigger])).toEqual([
      ['description', 'Black water laps at a rotted millwheel. Reeds choke it now.', '', ''],
      ['exit', 'A sluice gate', 'Leads to fen-lock', ''],
      ['treasure', 'A tin box', '7 cp, 40 silver', ''],
      ['hazard', 'The wheel groans', 'Wheel', 'Touched → It turns'],
    ]);
    expect((await wordsOf(placeId['fen-lock']!)).notes.traps).toBe(LOCK_BY_HAND);
    expect(await wordsOf(placeId['fen-lock']!)).toEqual(asMade['fen-lock']);
  });

  it('keeps the words players were shown, refreshes the rest of that place unshown, and shows players nothing new', async () => {
    expect(await bodies(placeId['ferry-house']!)).toEqual(['A lamp in the window.', 'A jetty. Reeds choke it now.']);
    expect(await bodies(placeId['reed-chapel']!)).toEqual(['Candles in green glass.', 'A vestry door. Reeds choke it now.']);
    // Ruled 1b: the place's name follows the book even when players have seen part of it.
    expect(knownBefore.map((r) => [r.place_name, r.body])).toEqual([['A low house', 'A lamp in the window.']]);
    expect((await known()).map((r) => [r.place_name, r.body])).toEqual([['A tarred house', 'A lamp in the window.']]);
    const lines = must(await world.playerA.db.from('events').select('target_table, before, after').eq('campaign_id', world.campaignId).eq('request_id', updated.done.updateId));
    expect(lines.every((l) => l.target_table === 'campaign_packs')).toBe(true);
    expect(JSON.stringify(lines)).not.toContain('millwheel');
  });

  it("keeps the old words in the Update's events, under its one log line's id", async () => {
    const lines = must(await world.gm.db.from('events').select('type, level, target_table, target_id, before').eq('campaign_id', world.campaignId).eq('request_id', updated.done.updateId));
    expect(lines.filter((l) => l.level === 'simple').every((l) => l.type === 'library.update' && l.target_table === 'campaign_packs')).toBe(true);
    expect(lines.some((l) => l.type === 'library.update')).toBe(true);
    expect(lines.find((l) => l.target_table === 'places' && l.target_id === placeId['sunken-mill'])?.before).toMatchObject({ name: 'The Sunken Mill' });
    expect(lines.filter((l) => l.target_table === 'place_pieces').map((l) => (l.before as { body?: string } | null)?.body)).toContain('Black water laps at a rotted millwheel.');
  });

  it("leaves a retired campaign and another GM's as they are, and counts the other GM's", async () => {
    expect(await wordsOf(otherPlace.retired)).toEqual(asMade.retired);
    expect(await wordsOf(otherPlace.elsewhere)).toEqual(asMade.elsewhere);
    expect(updated.done.otherCampaigns).toBe(1);
    expect(JSON.stringify(updated.done)).not.toContain('Salt Marches');
  });

  it('the Undo puts every old word back, the emptied notes and the piece left out included, and takes the added one off', async () => {
    await updated.undo();
    expect(await version()).toBe('1');
    expect((await wordsOf(placeId['sunken-mill']!)).notes.traps).toBe(SECRET);
    expect(await allWords()).toEqual(asMade);
    expect((await known()).map((r) => [r.place_name, r.body])).toEqual([['A low house','A lamp in the window.']]);
  });

  it('the next Updates refresh the same place again, and an Undo keeps what the GM changed since', async () => {
    await update(fen('2'));
    const third = await update(fen('3'));
    expect((await bodies(placeId['sunken-mill']!))[0]).toBe('Black water laps at a rotted millwheel. Reeds choke it now, and frost.');
    // A shown piece that kept version 1's words does not stop version 3 (#2423): the rest follows, and players read nothing new.
    expect(await bodies(placeId['ferry-house']!)).toEqual(['A lamp in the window.', 'A jetty. Reeds choke it now, and frost.', 'A wet boot by the door.']);
    expect(await bodies(placeId['reed-chapel']!)).toEqual(['Candles in green glass.', 'A vestry door. Reeds choke it now, and frost.']);
    expect((await known()).map((r) => r.body)).toEqual(['A lamp in the window.']);
    const mill = await ok(as(world.gm, placeFromPack, { campaignId: world.campaignId, entry: (await loadReadablePlaceEntry(asDb(world.gm), packId, 'sunken-mill'))! }));
    await ok(as(world.gm, editPlace, { campaignId: world.campaignId, place: mill, notes: { traps: 'The loft floor is rotten.' } }));
    await third.undo();
    expect((await wordsOf(placeId['sunken-mill']!)).notes.traps).toBe('The loft floor is rotten.');
    expect((await bodies(placeId['sunken-mill']!))[0]).toBe('Black water laps at a rotted millwheel. Reeds choke it now.');
    expect(await bodies(placeId['ferry-house']!)).toEqual(['A lamp in the window.', 'A jetty. Reeds choke it now.']);
    // The GM takes the jetty off; the same Update again leaves it off, and stores the version's new line, the boot (#2423).
    const jetty = (await wordsOf(placeId['ferry-house']!)).pieces[1]!;
    await ok(as(world.gm, removePiece, { campaignId: world.campaignId, piece: jetty }));
    await update(fen('3'));
    expect(await bodies(placeId['ferry-house']!)).toEqual(['A lamp in the window.', 'A wet boot by the door.']);
  });
});

describe('the database checks for itself', () => {
  it("outside an Update, a place's name and a piece's lead-in, position and GM-only facts can't be written", async () => {
    const id = placeId.fenwick!;
    const [piece] = (await wordsOf(id)).pieces;
    const refused = await Promise.all([
      world.gm.db.from('places').update({ name: 'Elsewhere' }).eq('id', id).select('id'),
      ...[{ lead: 'Loud' }, { position: 9 }, { gm_value: '9 gp' }, { gm_trigger: 'Touched' }, { gm_stat_line: 'A toad' }].map((change) => world.gm.db.from('place_pieces').update(change).eq('id', piece!.id).select('id')),
    ]);
    expect(refused.map((r) => r.error?.message)).toEqual(Array(6).fill("That can't be changed."));
  });

  it("inside one, another GM's place and a piece players were shown keep their words whatever the request names", async () => {
    const row = async (id: string) => ({
      id,
      ...must(await world.admin.from('places').select('version, players_name').eq('id', id).single()),
      name: 'Forged',
      notes_version: must(await world.admin.from('place_notes').select('version').eq('id', id).single()).version,
      notes: { traps: '', puzzles: '', encounters: '', treasure: '', doors: '' },
    });
    const [shown] = must(await world.admin.from('place_pieces').select('id, kind, body, version, position, gm_value, gm_trigger, gm_stat_line').eq('place_id', placeId['ferry-house']!).eq('undone', false).order('position'));
    const before = await wordsOf(otherPlace.elsewhere);
    const sent = await forged(fen('2'), [
      { ...(await row(otherPlace.elsewhere)), pieces: [] },
      { ...(await row(placeId['ferry-house']!)), pieces: [{ ...shown, body: 'Forged words' }] },
    ]);
    expect(sent.error).toBeNull();
    expect(await wordsOf(otherPlace.elsewhere)).toEqual(before);
    expect((await wordsOf(placeId['ferry-house']!)).place.name).toBe('Forged');
    expect((await known()).map((r) => r.body)).toEqual(['A lamp in the window.']);
  });
});
