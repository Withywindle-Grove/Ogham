// The players' place card (plan dec-9-the-players-scene, P4; supabase/migrations/20261121230000_p4_players_place_card.sql;
// rulings p4s-1, p4s-2, p4s-4 in docs/design/rulings/p4-sitting-2026-11-20.md; hard rule 5). Tested on what the
// DATABASE sends a player, never on what a screen draws. TEST project or CI's local database; invented packs, places and
// words only. What it checks, in plain words:
//   * before anything of the place is shown, a player in the group reads no card and no knowledge, even a section the GM
//     already shared;
//   * once shown: the place's number and name, and the names of the Area and the Region it sits in (ppf-1: shown with a
//     Location inside them), as the trail, the card's heading and a shared section's place; never the name of an Area
//     with no shown place inside it, nor its shared section; no Location the group was never shown (not its name, not
//     its number);
//   * a Location the group was shown comes with its number and its first shown piece (ppf-4), never a piece of it not
//     shown;
//   * knowledge: only a section the GM shared, its link marks as their labels (never an id); an unshared section's words
//     never; taken back, gone at once; Undo brings it back; Undo of a first share takes it away;
//   * a player in another group reads the sections shared, on whichever group's page (Francis, 2026-12-23), and nothing
//     else of it, never the name of a place they do not know; someone outside the campaign reads nothing;
//   * only the GM shares; players read none of the GM's share rows; each share is one log line, the GM's alone.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { latestChange, undoChange } from '../../src/core/undo.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { loadPlayersKnowledge, loadPlayersPlaceCards, numbered, setKnowledgeShare } from '../../src/modules/expedition/placeKnowledge.ts';
import { hidePiece, loadGroupPlaces, setPlace, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaignId = '';
let packId = '';
let tripId = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const undoLatest = async () => {
  const eventId = await latestChange(asDb(world.gm), campaignId, 'placeKnowledge.share', world.gm.id, null);
  if (!eventId) throw new Error('no placeKnowledge.share line');
  await ok(as(world.gm, undoChange, { campaignId, eventId, authorUserId: world.gm.id }));
};

const SECRET = 'The eel-mother sleeps under the third pile';
const AREA_PAST = 'Before the silt, forty boats moored here';
const WRECK_SAYS = 'A cog on her side on the bar.';
const WRECK_HIDDEN = 'A tarred box under her ribs';
const FLATS_SECRET = 'The salt-wives walk at noon';

/** An invented adventure: an island Region, a harbour Area with three numbered Locations, and a second Area never visited. */
const harbourPack = () => {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'The Reed Marches', version: '0.1', kind: 'adventure' },
      locations: [
        { id: 'saltwick-island', name: 'Saltwick Island', type: 'region', playerView: { text: 'A long grey island.' } },
        {
          id: 'drowned-harbour',
          name: 'The Drowned Harbour',
          type: 'site',
          parentId: 'saltwick-island',
          playerView: { text: 'A silted harbour of black water.' },
          gm: { sections: [{ heading: "The harbour's past", text: AREA_PAST }] },
        },
        {
          id: 'the-jetty',
          name: 'The Jetty',
          type: 'area',
          key: '1',
          parentId: 'drowned-harbour',
          playerView: { text: 'Black piles and a slick deck.' },
          gm: {
            sections: [
              { heading: 'What everyone knows', text: 'The harbour silted in a single winter; ask [[npc:heron-wardens|the Heron Wardens]].' },
              { heading: 'The eel-mother', text: SECRET },
            ],
          },
        },
        { id: 'the-wreck', name: 'The Wreck', type: 'area', key: '2', parentId: 'drowned-harbour', playerView: { text: WRECK_SAYS, aspects: [{ lead: 'Ribs', text: WRECK_HIDDEN }] } },
        { id: 'the-breakwater', name: 'The Breakwater', type: 'area', key: '3', parentId: 'drowned-harbour', playerView: { text: 'A drowned wall with a gap.' } },
        {
          id: 'salt-flats',
          name: 'The Salt Flats',
          type: 'site',
          parentId: 'saltwick-island',
          playerView: { text: 'White crust to the horizon.' },
          gm: { sections: [{ heading: 'The salt-wives', text: FLATS_SECRET }] },
        },
        { id: 'the-saltpan', name: 'The Saltpan', type: 'area', key: '1', parentId: 'salt-flats', playerView: { text: 'A shallow pan, dry at noon.' } },
        // A place inside the jetty, shown to group 1 only: through it the jetty's name counts as shown to group 1 (ppf-1),
        // never to group 2.
        { id: 'the-ladder', name: 'The Ladder', type: 'area', parentId: 'the-jetty', playerView: { text: 'Iron rungs down to the water.' } },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

const entryOf = async (id: string) => {
  const found = ((await loadCampaignEntries(asDb(world.gm), campaignId)) ?? []).find((e) => e.kind === 'location' && e.packId === packId && e.packEntryId === id);
  if (!found) throw new Error(`no ${id}`);
  return { packId, packEntryId: id, name: found.name, data: found.data as Record<string, unknown> };
};
/** The group moves to a place and the GM shows its first piece (a return visit may bring it back already shown). */
const goAndShow = async (id: string) => {
  await ok(as(world.gm, setPlace, { campaignId, group: 1, name: '', packEntry: await entryOf(id) }));
  const visit = (await loadGroupPlaces(asDb(world.gm), campaignId, tripId))!.get(1)!;
  if (!visit.pieces[0]!.shown) await ok(as(world.gm, showPiece, { campaignId, row: visit, piece: visit.pieces[0]! }));
};
/** Group 2 moves to a place and the GM shows it the piece at `at` only. */
const goAndShowGroup2 = async (id: string, at = 0) => {
  await ok(as(world.gm, setPlace, { campaignId, group: 2, name: '', packEntry: await entryOf(id) }));
  const visit = (await loadGroupPlaces(asDb(world.gm), campaignId, tripId))!.get(2)!;
  if (!visit.pieces[at]!.shown) await ok(as(world.gm, showPiece, { campaignId, row: visit, piece: visit.pieces[at]! }));
};
/** The GM shows the first piece of where the group stands now. */
const showHere = async () => {
  const visit = (await loadGroupPlaces(asDb(world.gm), campaignId, tripId))!.get(1)!;
  if (!visit.pieces[0]!.shown) await ok(as(world.gm, showPiece, { campaignId, row: visit, piece: visit.pieces[0]! }));
};
const share = (entryId: string, sectionAt: number, on: boolean, group = 1) => ok(as(world.gm, setKnowledgeShare, { campaignId, group, packId, entryId, sectionAt, share: on }));
/** Everything the two new reads send this person, as one string. */
const readAll = async (person: Person) =>
  JSON.stringify([must(await person.db.rpc('place_card_for_players', { campaign: campaignId })), must(await person.db.rpc('knowledge_for_players', { campaign: campaignId }))]);

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
  packId = await ok(as(world.gm, importPack, { pack: harbourPack() }));
  await ok(as(world.gm, attachPack, { campaignId, packId }));
  tripId = (await ok(as(world.gm, startExpedition, { campaignId, mode: 'dungeon' }))).id;
  // Player B's character goes to a group of its own, which is shown nothing of the harbour.
  await ok(as(world.playerB, chooseGroup, { character: { id: world.ashId, campaignId, ownerUserId: world.playerB.id }, group: null }));
  await ok(as(world.gm, setPlace, { campaignId, group: 1, name: '', packEntry: await entryOf('the-jetty') }));
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe("the players' place card, as the database sends it (p4s-1, p4s-2)", () => {
  // Purpose (pts-15, #1924): before anything of the jetty is shown, a player in the group reads its name and number, and
  // the section the GM shares as soon as it is shared; nothing of the places it sits in.
  it('sends the name and number alone before the place is shown, and a section once it is shared', async () => {
    expect(must(await world.playerA.db.rpc('place_card_for_players', { campaign: campaignId }))).toMatchObject([{ group_number: 1, kind: 'here', key: '1', name: 'The Jetty', line: null }]);
    expect(must(await world.playerA.db.rpc('knowledge_for_players', { campaign: campaignId }))).toEqual([]);
    await share('the-jetty', 0, true);
    expect(must(await world.playerA.db.rpc('knowledge_for_players', { campaign: campaignId }))).toMatchObject([{ place_name: 'The Jetty', heading: 'What everyone knows' }]);
    const everything = await readAll(world.playerA);
    for (const never of ['Drowned Harbour', 'Saltwick Island', SECRET]) expect(everything, never).not.toContain(never);
  });

  // Purpose (ppf-1): once the jetty is shown, the player reads its number and name, the names of the Area and the Region
  // it sits in (shown with their Location: the trail and the card's heading), and the section shared with the group, its
  // link mark as its label; never an id, never the other Area (no place inside it shown), never another Location, never
  // the unshared section's words.
  it('sends the number, the name, the Area and Region shown with it and the shared section; nothing never shown', async () => {
    await showHere();
    const card = (await loadPlayersPlaceCards(asDb(world.playerA), campaignId))!.get(1)!;
    expect(numbered(card.here)).toBe('1. The Jetty');
    expect(card.trail).toEqual(['Saltwick Island', 'The Drowned Harbour']);
    expect(card.area).toBe('The Drowned Harbour');
    expect(card.known).toEqual([]);
    const knowledge = (await loadPlayersKnowledge(asDb(world.playerA), campaignId))!;
    expect(knowledge.map((k) => [k.group, k.placeName, k.section.heading, k.section.text])).toEqual([[1, 'The Jetty', 'What everyone knows', 'The harbour silted in a single winter; ask the Heron Wardens.']]);
    const everything = await readAll(world.playerA);
    for (const never of ['drowned-harbour', 'saltwick-island', 'Salt Flats', 'salt-flats', 'Saltpan', 'Wreck', 'Breakwater', 'eel-mother', SECRET, 'heron-wardens', 'npc:']) expect(everything, never).not.toContain(never);
    // Another group's player: the shared section alone, of no named place. Someone outside the campaign: nothing at all.
    expect(must(await world.playerB.db.rpc('place_card_for_players', { campaign: campaignId }))).toEqual([]);
    expect(must(await world.playerB.db.rpc('knowledge_for_players', { campaign: campaignId }))).toMatchObject([{ group_number: 2, place_name: '', heading: 'What everyone knows' }]);
    expect(await readAll(world.playerB)).not.toContain('Jetty');
    const outside = await world.outsider.db.rpc('place_card_for_players', { campaign: campaignId });
    expect(outside.data ?? []).toEqual([]);
    const outsideKnowledge = await world.outsider.db.rpc('knowledge_for_players', { campaign: campaignId });
    expect(outsideKnowledge.data ?? []).toEqual([]);
  });

  // Purpose (ppf-1): a section of the Area the GM shares reaches the group under the Area's name (shown with the jetty);
  // a section of the other Area, shared with the group but with no place inside it shown, never comes, nor its name;
  // Undo of the Area's first share takes it away again.
  it("sends an Area's shared section under the Area's name; never the other Area's; Undo takes it back", async () => {
    await share('salt-flats', 0, true);
    await share('drowned-harbour', 0, true);
    const knowledge = (await loadPlayersKnowledge(asDb(world.playerA), campaignId))!;
    expect(knowledge.map((k) => [k.placeName, k.section.heading, k.section.text])).toEqual([
      ['The Jetty', 'What everyone knows', 'The harbour silted in a single winter; ask the Heron Wardens.'],
      ['The Drowned Harbour', "The harbour's past", AREA_PAST],
    ]);
    const everything = await readAll(world.playerA);
    for (const never of ['Salt Flats', 'salt-wives', FLATS_SECRET]) expect(everything, never).not.toContain(never);
    await undoLatest();
    expect((await loadPlayersKnowledge(asDb(world.playerA), campaignId))!.map((k) => k.section.heading)).toEqual(['What everyone knows']);
  });

  // Purpose: taken back, a section leaves the player's read at once; Undo of the taking back brings it again. A section
  // shared on the other group's page is everyone's (Francis, 2026-12-23): both groups read it, the one elsewhere with no
  // name of its place.
  it('takes a section back at once, Undo brings it, and a share is everyone’s', async () => {
    await share('the-jetty', 0, false);
    expect(await loadPlayersKnowledge(asDb(world.playerA), campaignId)).toEqual([]);
    await undoLatest();
    expect((await loadPlayersKnowledge(asDb(world.playerA), campaignId))!.map((k) => k.section.heading)).toEqual(['What everyone knows']);
    await share('the-jetty', 1, true, 2);
    const both = ['What everyone knows', 'The eel-mother'];
    expect((await loadPlayersKnowledge(asDb(world.playerA), campaignId))!.map((k) => [k.placeName, k.section.heading])).toEqual(both.map((heading) => ['The Jetty', heading]));
    expect((await loadPlayersKnowledge(asDb(world.playerB), campaignId))!.map((k) => [k.placeName, k.section.heading])).toEqual(both.map((heading) => ['', heading]));
  });

  // Purpose (p4s-1, ppf-4): a Location of the same Area the group has been shown comes with its number and its first
  // shown piece as its line; a piece of it never shown never comes; one never shown (the Breakwater) sends nothing, not
  // its name nor its number; the other group, shown nothing, reads none of it but the sections shared.
  it('sends the other Locations the group was shown, each with its first shown piece; never one it was not', async () => {
    await goAndShow('the-wreck');
    await goAndShow('the-jetty');
    const card = (await loadPlayersPlaceCards(asDb(world.playerA), campaignId))!.get(1)!;
    expect(card.known.map((k) => [numbered(k), k.line])).toEqual([['2. The Wreck', WRECK_SAYS]]);
    const everything = await readAll(world.playerA);
    expect(everything).not.toContain(WRECK_HIDDEN);
    expect(everything).not.toContain('Breakwater');
    expect(everything).not.toContain('"3"');
    expect(must(await world.playerB.db.rpc('place_card_for_players', { campaign: campaignId }))).toEqual([]);
    const elsewhere = await readAll(world.playerB);
    for (const never of ['Wreck', 'Jetty', 'Harbour', WRECK_SAYS, WRECK_HIDDEN, 'Breakwater']) expect(elsewhere, never).not.toContain(never);
  });

  // Purpose (local review of the P4 fixes, 2; ppf-1, ppf-4): each group's names and lines are its own. Group 2, shown
  // only the Saltpan, reads its own Area and never group 1's ("The Drowned Harbour") nor the Wreck's line. At the Wreck,
  // the description group 1 was shown comes back shown (gp-5: the party knows the room); the GM hides it and shows only
  // the second piece. Its row for the Wreck then carries that piece, never the description group 1 was shown first
  // (the `line`'s own group); and the jetty's shared sections come to it under the
  // Breakwater's name, though group 1 was shown a place inside the jetty (the ppf-1 lookup's own group).
  it("keeps each group's names and lines its own", async () => {
    await goAndShow('the-ladder');
    await goAndShow('the-jetty');
    await goAndShowGroup2('the-saltpan');
    const elsewhere = await readAll(world.playerB);
    expect(elsewhere).toContain('The Salt Flats');
    for (const never of ['Drowned Harbour', 'Jetty', 'Wreck', WRECK_SAYS, 'Ladder']) expect(elsewhere, never).not.toContain(never);
    expect(await readAll(world.playerA)).not.toContain('Salt Flats');
    await goAndShowGroup2('the-wreck', 1);
    const wreck = (await loadGroupPlaces(asDb(world.gm), campaignId, tripId))!.get(2)!;
    expect(wreck.pieces[0]!.shown).toBe(true);
    await ok(as(world.gm, hidePiece, { campaignId, row: wreck, piece: wreck.pieces[0]! }));
    await goAndShowGroup2('the-breakwater');
    const card = (await loadPlayersPlaceCards(asDb(world.playerB), campaignId))!.get(2)!;
    expect(card.known.map((k) => [numbered(k), k.line])).toEqual([['2. The Wreck', WRECK_HIDDEN]]);
    expect(await readAll(world.playerB)).not.toContain(WRECK_SAYS);
    // The jetty's sections, each shared on one group's page (the third test), come under the place group 2 is at.
    const knowledge = (await loadPlayersKnowledge(asDb(world.playerB), campaignId))!;
    expect(knowledge.map((k) => [k.group, k.placeName, k.section.heading])).toEqual([[2, 'The Breakwater', 'What everyone knows'], [2, 'The Breakwater', 'The eel-mother']]);
    for (const never of ['Jetty', 'Ladder']) expect(await readAll(world.playerB), never).not.toContain(never);
    // Group 1 never reads group 2's piece of the Wreck.
    expect(await readAll(world.playerA)).not.toContain(WRECK_HIDDEN);
  });

  // Purpose (ppf-1): with the Area itself shown too, the trail and the heading name it once, as before; the other Area,
  // with no place inside it shown, is still nowhere.
  it('names the Area once, shown itself or with its Locations, and never the Area with nothing shown inside', async () => {
    await goAndShow('drowned-harbour');
    await goAndShow('the-jetty');
    const card = (await loadPlayersPlaceCards(asDb(world.playerA), campaignId))!.get(1)!;
    expect(card.trail).toEqual(['Saltwick Island', 'The Drowned Harbour']);
    expect(card.area).toBe('The Drowned Harbour');
    const everything = await readAll(world.playerA);
    for (const never of ['Salt Flats', 'Saltpan', FLATS_SECRET]) expect(everything, never).not.toContain(never);
  });

  // Purpose: only the GM shares; players read none of the share rows; each share is one log line, the GM's alone.
  it("keeps sharing the GM's, and its log lines the GM's", async () => {
    const refused = await world.playerA.db.rpc('set_knowledge_share', { campaign: campaignId, group_no: 1, pack: packId, entry_id: 'drowned-harbour', section_at: 0, share: true });
    expect(refused.error).not.toBeNull();
    const asCommand = await as(world.playerA, setKnowledgeShare, { campaignId, group: 1, packId, entryId: 'drowned-harbour', sectionAt: 0, share: true });
    expect(asCommand.ok).toBe(false);
    expect(must(await world.playerA.db.from('knowledge_shares').select('id'))).toEqual([]);
    expect(must(await world.playerB.db.from('knowledge_shares').select('id'))).toEqual([]);
    expect(await readAll(world.playerA)).not.toContain(AREA_PAST);
    // A section the pack doesn't have is refused.
    const missing = await as(world.gm, setKnowledgeShare, { campaignId, group: 1, packId, entryId: 'the-jetty', sectionAt: 7, share: true });
    expect(missing.ok).toBe(false);
    const lines = must(await world.admin.from('events').select('type, audience').eq('campaign_id', campaignId).eq('type', 'placeKnowledge.share'));
    // Six shares were set (the jetty's first, the salt flats', the harbour's, the taking back, the other group's; and the
    // first share again by Undo is logged under the undo's own type): five lines of this type.
    expect(lines.length).toBe(5);
    expect(new Set(lines.map((l) => l.audience))).toEqual(new Set(['gm']));
    expect(must(await world.playerA.db.from('events').select('id').eq('campaign_id', campaignId).eq('type', 'placeKnowledge.share'))).toEqual([]);
  });

  // Purpose: a pack taken off the campaign sends its shared Knowledge and its card (the number, the trail's names, the
  // known places and their lines) to no player, as the place's rules don't (review of P4; local review of the P4
  // fixes, 1). Last, as it detaches the pack.
  it("sends a detached pack's shared Knowledge and card to no player", async () => {
    expect((await loadPlayersKnowledge(asDb(world.playerA), campaignId))!.map((k) => k.section.heading)).toEqual(['What everyone knows', 'The eel-mother']);
    expect((await loadPlayersPlaceCards(asDb(world.playerA), campaignId))!.get(1)!.trail).toEqual(['Saltwick Island', 'The Drowned Harbour']);
    must(await world.admin.from('campaign_packs').delete().eq('campaign_id', campaignId).eq('pack_id', packId).select('id'));
    for (const player of [world.playerA, world.playerB]) {
      expect(must(await player.db.rpc('knowledge_for_players', { campaign: campaignId }))).toEqual([]);
      expect(must(await player.db.rpc('place_card_for_players', { campaign: campaignId }))).toEqual([]);
    }
  });
});
