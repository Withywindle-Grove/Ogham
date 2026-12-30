// M3 of the Scene build (#1664; migration 20261226021551_m3_1664_shown_picture.sql): a creature's or a person's picture
// shown to a group. The rules a player and a GM meet through the app are the shared scenarios'
// (pictureShows.scenario.ts and picturesPutAway.scenario.ts in src/testing/scenarios, run on this database by
// scenarios.test.ts). Here: what only the real database can answer. A local stack or the TEST project; invented names.
//   Purpose:
//   1. Nobody writes either store directly: not a player, not the GM (whose words must come from the pack), and no inner
//      function can be called by a signed-in person.
//   2. An entry stored in an odd shape opens no other file: an image id with a slash, one with words written by hand
//      over a map, one that isn't words; and link marks in the words reach players as plain words.
//   3. A player can neither upload over the copy nor delete it, and a copy that was shown can't be deleted on its own.
//   4. Two devices of the GM's showing one picture at once make one live show and one line in the log.
//   5. A show and a hide tick the group's own signal, and a put-away the campaign's, so every device reads again.
//   6. Undo of a show made for an earlier group of the number is refused.
//   7. Everyone moved into an empty group in one statement reads what the group they came from was shown.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { showEntryPicture } from '../../src/app/showEntryPicture.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { chooseGroup, joinUp } from '../../src/modules/expedition/groupPlay.ts';
import { addPictureCopy, hidePicture, loadPictureEye, loadShownPictures, putPictureAway, showPicture, type PictureInput } from '../../src/modules/expedition/pictureShows.ts';
import { BUCKET, buildWorld, must, PACK_BUCKET, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let pack = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
const PNG = () => new Blob(['invented picture'], { type: 'image/png' });

async function ok<I, T, O>(person: Person, command: Command<I, T, O>, input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), await userOf(person), command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const of = (entryId = 'bog-lurker', group = 1): PictureInput => ({ campaignId: world.campaignId, group, entry: { packId: pack, kind: 'statBlock', entryId } });
const readied = () => ok(world.gm, addPictureCopy, { campaignId: world.campaignId, image: PNG() });
const show = async (group = 1): Promise<string> => ok(world.gm, showPicture, { ...of('bog-lurker', group), copyId: await readied() });
const shows = async (match: Row = {}) => must(await world.admin.from('picture_shows').select('*').match({ campaign_id: world.campaignId, ...match })) as Row[];
const reads = async (person: Person) => [...(await loadShownPictures(asDb(person), world.campaignId))!.values()].flat().map((p) => p.alt);
const character = (id: string, person: Person) => ({ id, campaignId: world.campaignId, ownerUserId: person.id });

beforeAll(async () => {
  world = await buildWorld();
  pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Black Fen', kind: 'adventure' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
  const entry = (kind: string, id: string, data: Row) => ({ pack_id: pack, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  must(
    await world.admin
      .from('library_entries')
      .insert([
        entry('statBlock', 'bog-lurker', { imageId: 'fen-art', imageAlt: 'A pale eye.' }),
        entry('statBlock', 'linked', { imageId: 'fen-art', imageAlt: '  Seen with [[npc:osk|Osk]] at dusk. ' }),
        entry('statBlock', 'slashed', { imageId: 'deeper/fen-art', imageAlt: 'A pale eye.' }),
        entry('statBlock', 'climber', { imageId: `../${pack}/fen-art`, imageAlt: 'A pale eye.' }),
        entry('statBlock', 'mapped', { imageId: 'fen-map', imageAlt: 'Written by hand.' }),
        entry('statBlock', 'numbered', { imageId: 7, imageAlt: 'A pale eye.' }),
        entry('statBlock', 'wordless', { imageId: 'fen-art', imageAlt: '   ' }),
        entry('location', 'fen', { imageId: 'fen-art', imageAlt: 'A pale eye.' }),
        entry('map', 'fen-map', { file: 'maps/fen.png' }),
      ])
      .select('id'),
  );
  for (const name of ['fen-art', 'fen-map', '7', 'deeper/fen-art']) must(await world.admin.storage.from(PACK_BUCKET).upload(`${pack}/${name}`, PNG()));
}, 120_000);

afterAll(async () => {
  // The world's tear-down lists a pack's folder, not the folders in it.
  await world.admin.storage.from(PACK_BUCKET).remove([`${pack}/deeper/fen-art`]);
  await tearDownWorld(world);
}, 60_000);

// Each test starts with everyone in the party and nothing shown.
beforeEach(async () => {
  for (const one of [character(world.wrenId, world.playerA), character(world.ashId, world.playerB)]) await ok(world.gm, chooseGroup, { character: one, group: 1 });
  must(await world.admin.from('picture_put_aways').delete().eq('campaign_id', world.campaignId).select('id'));
  must(await world.admin.from('picture_shows').delete().eq('campaign_id', world.campaignId).select('id'));
});

describe("a creature's picture shown to a group, in the database", () => {
  it('takes no direct write from a player or the GM, and keeps its inner functions to itself', async () => {
    const id = await show();
    const [made] = await shows();
    const copy = String(made!.asset_id);
    const forged = { campaign_id: world.campaignId, group_number: 1, pack_id: pack, entry_kind: 'npc', entry_id: 'osk', entry_name: 'Osk', asset_id: copy, alt: 'Forged.' };
    for (const person of [world.gm, world.playerA, world.outsider]) {
      expect((await person.db.from('picture_shows').insert(forged).select('id')).error).not.toBeNull();
      expect((await person.db.from('picture_shows').delete().eq('id', id).select('id')).data ?? []).toEqual([]);
      expect((await person.db.from('picture_put_aways').insert({ campaign_id: world.campaignId, player_user_id: world.playerB.id, asset_id: copy }).select('id')).error).not.toBeNull();
    }
    expect((await world.gm.db.from('picture_shows').update({ alt: 'Forged.' }).eq('id', id).select('id')).error).not.toBeNull();
    const away = await ok(world.playerA, putPictureAway, { campaignId: world.campaignId, copyId: copy });
    expect((await world.playerA.db.from('picture_put_aways').update({ undone: true }).eq('id', away).select('id')).error).not.toBeNull();
    expect((await world.playerB.db.from('picture_put_aways').update({ undone: true }).eq('id', away).select('id')).data ?? []).toEqual([]);
    for (const person of [world.playerA, world.outsider]) {
      const asked = { campaign: world.campaignId, party_group: 1, pack, the_kind: 'statBlock', the_entry: 'bog-lurker' };
      expect((await person.db.rpc('picture_eye', asked)).data).toEqual([]);
      expect((await person.db.rpc('show_picture', { ...asked, players_copy: copy })).error?.code).toBe('42501');
      expect((await person.db.rpc('hide_picture', asked)).error?.code).toBe('42501');
    }
    for (const inner of ['entry_picture', 'put_picture_shows_aside', 'carry_picture_shows', 'clear_picture_shows', 'can_read_shown_picture', 'log_audience_picture_put_aways']) {
      expect((await (world.gm.db as unknown as { rpc(name: string, args: Row): Promise<{ error: unknown }> }).rpc(inner, {})).error, inner).not.toBeNull();
    }
    expect(await shows()).toMatchObject([{ id, alt: 'A pale eye.', shown: true, undone: false }]);
  });

  it('opens no other file for an entry stored in an odd shape, and gives link marks as plain words', async () => {
    const eye = (entryId: string) => loadPictureEye(asDb(world.gm), of(entryId));
    for (const id of ['slashed', 'climber', 'mapped', 'numbered', 'wordless', 'nobody']) expect(await eye(id), id).toEqual({ picture: null, shown: false });
    expect(await loadPictureEye(asDb(world.gm), { ...of('fen'), entry: { packId: pack, kind: 'location' as never, entryId: 'fen' } })).toEqual({ picture: null, shown: false });
    const linked = await showEntryPicture(registry, asDb(world.gm), await userOf(world.gm), of('linked'));
    expect(linked.ok).toBe(true);
    expect(await reads(world.playerA)).toEqual(['Seen with Osk at dusk.']);
  });

  it('keeps the copy from a player who would replace or delete it, and from being deleted once shown', async () => {
    await show();
    const copy = String((await shows())[0]!.asset_id);
    const path = `${world.campaignId}/${copy}`;
    const files = world.playerA.db.storage.from(BUCKET);
    expect((await files.download(path)).error).toBeNull();
    expect((await files.upload(path, PNG(), { upsert: true })).error).not.toBeNull();
    expect((await files.remove([path])).data ?? []).toEqual([]);
    expect((await world.gm.db.from('assets').delete().eq('id', copy).select('id')).error).not.toBeNull();
    expect(await reads(world.playerA)).toEqual(['A pale eye.']);
  });

  it('makes one live show and one line of two devices at once', async () => {
    const copies = [await readied(), await readied()];
    const both = await Promise.all(copies.map((copyId) => ok(world.gm, showPicture, { ...of(), copyId })));
    expect(both[0]).toBe(both[1]);
    const [only, ...more] = await shows();
    expect(more).toEqual([]);
    expect(copies).toContain(only!.asset_id);
    expect(must(await world.admin.from('events').select('id').eq('target_id', both[0]!))).toHaveLength(1);
    // The copy that lost is read by no player.
    const lost = copies.find((copyId) => copyId !== only!.asset_id)!;
    expect((await world.playerA.db.storage.from(BUCKET).download(`${world.campaignId}/${lost}`)).error).not.toBeNull();
  });

  it("ticks the group's own signal on a show and a hide, and the campaign's on a put-away", async () => {
    const group = async (number: number) =>
      Number((must(await world.admin.from('group_place_signals').select('tick').eq('campaign_id', world.campaignId).eq('group_number', number)) as { tick: number }[])[0]?.tick ?? 0);
    const campaign = async () => JSON.stringify(must(await world.admin.from('campaign_ticks').select('*').eq('campaign_id', world.campaignId)));
    const two = await ok(world.playerB, chooseGroup, { character: character(world.ashId, world.playerB), group: null });
    const before = [await group(1), await group(two)];
    await show();
    const shown = await group(1);
    expect(shown).toBeGreaterThan(before[0]!);
    const tick = await campaign();
    await ok(world.playerA, putPictureAway, { campaignId: world.campaignId, copyId: String((await shows())[0]!.asset_id) });
    expect(await campaign()).not.toBe(tick);
    await ok(world.gm, hidePicture, of());
    expect(await group(1)).toBeGreaterThan(shown);
    expect(await group(two)).toBe(before[1]);
  });

  it('refuses the Undo of a show made for an earlier group of the number', async () => {
    const two = await ok(world.playerB, chooseGroup, { character: character(world.ashId, world.playerB), group: null });
    const id = await show(two);
    await ok(world.gm, joinUp, { campaignId: world.campaignId, together: true, from: two, into: 1 });
    expect(await ok(world.playerA, chooseGroup, { character: character(world.wrenId, world.playerA), group: null })).toBe(two);
    const line = must(await world.admin.from('events').select('id').eq('target_id', id).eq('type', 'picture.show'))[0]!.id as string;
    const undone = await runCommand(registry, asDb(world.gm), await userOf(world.gm), undoChange, { campaignId: world.campaignId, eventId: line, authorUserId: world.gm.id });
    expect(undone.ok ? 'undone' : undone.message).toContain('That group has changed since');
    expect(await shows({ id })).toMatchObject([{ replaced: true, undone: false }]);
    expect(await reads(world.playerA)).toEqual([]);
  });

  it('moves everyone into an empty group in one statement, and they read what the group they came from was shown', async () => {
    const two = await ok(world.playerA, chooseGroup, { character: character(world.wrenId, world.playerA), group: null });
    await show(two);
    // Ash joins Wren: one group is left, so the database makes it the party again, both characters in one statement.
    await ok(world.playerB, chooseGroup, { character: character(world.ashId, world.playerB), group: two });
    for (const person of [world.playerA, world.playerB]) expect(await reads(person)).toEqual(['A pale eye.']);
    expect(await shows({ group_number: two, replaced: false })).toEqual([]);
    const [carried] = await shows({ group_number: 1, replaced: false });
    expect(carried).toMatchObject({ carried: true, shown: true });
    expect(must(await world.admin.from('events').select('id').eq('target_id', String(carried!.id)))).toEqual([]);
  });
});
