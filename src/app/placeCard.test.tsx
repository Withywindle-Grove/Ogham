// @vitest-environment jsdom
// What the old place card did, and what stays of it (#1693; invented words only). The card itself is gone: the GM's place
// page draws the book's words (gmPlacePage.test.tsx, placeBook.test.tsx). In plain words:
//   * the commands behind its taps, on the stand-in database: a piece shown, and the log's Undo hides it again; Hide all,
//     and the log's Undo shows exactly what was shown, in the same order; a piece added at the end, hidden; a piece edited
//     and taken off, each with its Undo; a place come back to brings back what was shown there;
//   * the parts of a pack's facts that live on: the facts, a town's watch, and a section in blocks, plain, or unreadable;
//   * the words of a description that name another piece are found (the players' book rows read them).
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import { namedParts } from '../modules/expedition/namedParts.ts';
import { readPlaceFacts } from '../modules/expedition/placeFacts.ts';
import { addPiece, editPiece, hideAllPieces, hidePiece, loadGroupPlaces, removePiece, setPlace, showPiece } from '../modules/expedition/placePlay.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { PlaceFactLines, PlaceWatchBox, SectionWords } from './PlaceFacts.tsx';

afterEach(cleanup);

const registry = createAppRegistry();

/** A world with the GM, an expedition under way, the party at the Moth Gallery and its pieces. */
function table() {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.signInAs(gm);
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'dungeon', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gm, undone: false, version: 1 });
  world.tables.places.push({ id: 'moth', campaign_id: campaign, name: 'The Moth Gallery', description: '', version: 1, undone: false });
  world.tables.place_notes.push({ id: 'moth', campaign_id: campaign, traps: '', puzzles: '', encounters: '', treasure: '', doors: '', version: 1 });
  world.tables.group_places.push({ id: 'visit', campaign_id: campaign, expedition_id: 'trip', group_number: 1, place_id: 'moth', shown: false, moved_on: false, undone: false, created_at: '2026-11-01T12:00:00Z' });
  const add = (id: string, body: string, position: number) =>
    world.tables.place_pieces.push({ id, campaign_id: campaign, place_id: 'moth', kind: 'exit', body, position, gm_value: '', gm_trigger: '', gm_stat_line: '', undone: false });
  add('stairs', 'Stairs up, to the north', 0);
  add('arch', 'An archway to the east', 1);
  add('drain', 'A drain gurgles underfoot', 2);
  const user: CurrentUser = { id: gm, roles: { [campaign]: 'gm' } };
  /** Where the party is, read as the Scene reads it. */
  const here = async () => (await loadGroupPlaces(world.db, campaign, 'trip'))!.get(1)!;
  const pieceOf = async (id: string) => (await here()).pieces.find((p) => p.id === id)!;
  const show = async (id: string) => expect(await runCommand(registry, world.db, user, showPiece, { campaignId: campaign, row: await here(), piece: await pieceOf(id) })).toMatchObject({ ok: true });
  /** The pieces a visit shows, in the order they were shown. */
  const shownAt = (visit: string) =>
    world.tables.piece_shows
      .filter((s) => s.group_place_id === visit && s.shown === true && !s.undone)
      .sort((a, b) => String(a.shown_at).localeCompare(String(b.shown_at)))
      .map((s) => s.piece_id);
  /** The log's Undo (the door LogView uses) on the newest log line that `pick` chooses. */
  const logUndo = (pick: (e: Record<string, unknown>) => boolean) => {
    const line = [...world.tables.events].reverse().find((e) => !e.reverts_event_id && pick(e))!;
    return runCommand(registry, world.db, user, undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: user.id });
  };
  const stored = (id: string) => world.tables.place_pieces.find((p) => p.id === id)!;
  return { world, campaign, user, here, pieceOf, show, shownAt, logUndo, stored };
}

describe('showing pieces (B1)', () => {
  // Purpose: a piece shown is the one the party sees, and no other; hiding it, or the log's Undo on the show, hides it.
  it('shows one piece; Hide, and the log’s Undo of the show, hide it again', async () => {
    const t = table();
    await t.show('arch');
    expect(t.shownAt('visit')).toEqual(['arch']);
    expect((await t.here()).pieces.map((p) => [p.id, p.shown])).toEqual([['stairs', false], ['arch', true], ['drain', false]]);
    expect(await runCommand(registry, t.world.db, t.user, hidePiece, { campaignId: t.campaign, row: await t.here(), piece: await t.pieceOf('arch') })).toMatchObject({ ok: true });
    expect(t.shownAt('visit')).toEqual([]);
    await t.show('drain');
    expect(await t.logUndo((e) => e.target_table === 'piece_shows' && e.type === 'place.showPiece')).toMatchObject({ ok: true });
    expect(t.shownAt('visit')).toEqual([]);
  });

  // Purpose: Hide all hides every piece and says how many; the log's Undo on its one line shows exactly what was shown, in
  // the players' order (the drain first).
  it('Hide all counts what it hid, and the log’s Undo shows exactly that, in the same order', async () => {
    const t = table();
    await t.show('drain');
    await t.show('stairs');
    expect(t.shownAt('visit')).toEqual(['drain', 'stairs']);
    expect(await runCommand(registry, t.world.db, t.user, hideAllPieces, { campaignId: t.campaign, row: await t.here() })).toMatchObject({ ok: true, value: { count: 2 } });
    expect(t.shownAt('visit')).toEqual([]);
    expect(await t.logUndo((e) => e.type === 'place.hideAll')).toMatchObject({ ok: true });
    expect(t.shownAt('visit')).toEqual(['drain', 'stairs']);
  });

  // Purpose: a piece added stands at the end of the place's pieces, hidden.
  it('adds a hidden piece at the end', async () => {
    const t = table();
    expect(await runCommand(registry, t.world.db, t.user, addPiece, { campaignId: t.campaign, placeId: 'moth', kind: 'clue', text: 'Wet footprints to the lectern' })).toMatchObject({ ok: true });
    expect(t.world.tables.place_pieces.at(-1)).toMatchObject({ kind: 'clue', body: 'Wet footprints to the lectern', position: 3 });
    expect((await t.here()).pieces.at(-1)).toMatchObject({ text: 'Wet footprints to the lectern', shown: false });
  });

  // Purpose: an edit changes the kind and the words, keeps the piece's place in the list and stays shown; the log's Undo
  // puts the old ones back.
  it('an edit keeps the piece’s place and its show; the log’s Undo puts the old words back', async () => {
    const t = table();
    await t.show('arch');
    expect(await runCommand(registry, t.world.db, t.user, editPiece, { campaignId: t.campaign, piece: await t.pieceOf('arch'), kind: 'clue', text: 'An archway to the east, dark beyond' })).toMatchObject({ ok: true });
    expect(t.stored('arch')).toMatchObject({ kind: 'clue', body: 'An archway to the east, dark beyond', position: 1 });
    expect(t.shownAt('visit')).toEqual(['arch']);
    expect(await t.logUndo((e) => e.target_table === 'place_pieces' && e.target_id === 'arch')).toMatchObject({ ok: true });
    expect(t.stored('arch')).toMatchObject({ kind: 'exit', body: 'An archway to the east' });
  });

  // Purpose: a piece taken off leaves the place and is not deleted; the log's Undo brings it back, shown as it was.
  it('a piece taken off is not deleted, and Undo brings it back shown', async () => {
    const t = table();
    await t.show('arch');
    expect(await runCommand(registry, t.world.db, t.user, removePiece, { campaignId: t.campaign, piece: await t.pieceOf('arch') })).toMatchObject({ ok: true });
    expect((await t.here()).pieces.map((p) => p.id)).toEqual(['stairs', 'drain']);
    expect(t.world.tables.place_pieces).toHaveLength(3);
    expect(t.stored('arch').undone).toBe(true);
    expect(await t.logUndo((e) => e.type === 'place.removePiece')).toMatchObject({ ok: true });
    expect((await t.here()).pieces.map((p) => [p.id, p.shown])).toEqual([['stairs', false], ['arch', true], ['drain', false]]);
  });

  // Purpose (#2019): a place come back to brings back the looks of its hazards that were shown, in the old order, on a
  // visit of its own; the old visit's shows stand as its record.
  it('a place come back to brings back what was shown there, and counts it', async () => {
    const t = table();
    // The pieces are the looks of the gallery's hazards in its pack: only those (and the picture) come back.
    const pieces = t.world.tables.place_pieces;
    for (const p of pieces) p.kind = 'hazard';
    t.world.tables.library_entries.push({ id: 'entry-moth', pack_id: 'pack-moth', kind: 'location', pack_entry_id: 'moth-gallery', name: 'The Moth Gallery', data: { id: 'moth-gallery', hazards: pieces.map((p) => ({ name: `Hazard ${String(p.id)}`, appearance: p.body })) } });
    Object.assign(t.world.tables.places.find((p) => p.id === 'moth')!, { pack_id: 'pack-moth', pack_entry_id: 'moth-gallery' });
    await t.show('drain');
    await t.show('stairs');
    const goTo = (name: string, placeId: string | null) => runCommand(registry, t.world.db, t.user, setPlace, { campaignId: t.campaign, group: 1, name, placeId });
    expect(await goTo('The Bone Stair', null)).toMatchObject({ ok: true, value: { backShown: 0 } });
    expect(await goTo('', 'moth')).toMatchObject({ ok: true, value: { backShown: 2 } });
    const visit = t.world.tables.group_places.find((g) => !g.moved_on && !g.undone)!;
    expect(visit.id).not.toBe('visit');
    expect(t.shownAt(String(visit.id))).toEqual(['drain', 'stairs']);
    expect(t.shownAt('visit')).toEqual(['drain', 'stairs']);
  });
});

// December piece 2c: what a pack's entry gives a place, as the parts that live on draw it. Invented pack only.
describe('the parts of a pack’s facts (2c)', () => {
  const town = readPlaceFacts({
    facts: [
      { lead: 'Inhabitants', text: '1,100 (a small town).' },
      { lead: 'Ruler', text: 'Warden Halewyn, of the [[npc:wardens|Heron Wardens]].' },
    ],
    settlement: { size: 'town', watch: { text: 'Six Wardens with poles and nets.', leads: [{ lead: 'Arrival on the scene', text: '2d6 rounds.' }], statBlockId: 'heron-warden' } },
  });

  // Purpose: the facts as bold lead-ins in the pack's order; a link shows as its label, never its marks.
  it('draws the facts as bold lead-ins, in order', () => {
    render(<PlaceFactLines facts={town} />);
    const facts = screen.getByRole('group', { name: 'Facts' });
    expect([...facts.children].map((line) => line.textContent)).toEqual(['Inhabitants. 1,100 (a small town).', 'Ruler. Warden Halewyn, of the Heron Wardens.']);
    expect(within(facts).getByText('Ruler.').tagName).toBe('STRONG');
  });

  // Purpose: the watch's box says its words, its lead-ins and the stat block it fights as by name, never by its id; with
  // no name read, no "In a fight" line.
  it('draws the watch in its box, its stat block by name', () => {
    const { rerender } = render(<PlaceWatchBox watch={town.watch!} fightsAs="Heron warden" />);
    const watch = screen.getByRole('group', { name: 'The watch' });
    expect(watch.textContent).toBe('The watchSix Wardens with poles and nets.Arrival on the scene. 2d6 rounds.In a fight. Heron warden');
    rerender(<PlaceWatchBox watch={town.watch!} fightsAs="" />);
    expect(watch.textContent).toBe('The watchSix Wardens with poles and nets.Arrival on the scene. 2d6 rounds.');
  });

  // Purpose (frame 13): a place whose pack gives no facts draws none: no empty box.
  it('draws nothing for a place with no facts', () => {
    const { container } = render(<PlaceFactLines facts={readPlaceFacts({ gm: { notes: 'Only notes.' } })} />);
    expect(container.innerHTML).toBe('');
  });

  // Purpose (pf-18b, page 22; Francis's fixes of 2026-11-18): a section in blocks draws the book's look (sub-heading,
  // list, lead-in, box); a plain-string section its paragraphs through the same rule-text part (so the same gap between
  // them); a section the app can't read says so in one muted line; an empty section draws nothing; no raw JSON and no
  // link marks show.
  it('draws a section in blocks, a plain one, one with no words, and an empty one', () => {
    const { sections } = readPlaceFacts({
      gm: {
        sections: [
          {
            heading: 'The Eel and Lantern',
            text: { blocks: [{ h: 'What the house offers' }, { list: ['Hot eel stew all day.', 'A dry loft.'] }, { lead: 'The keeper', text: 'Old Marrow.' }, { box: [{ p: 'Ask [[npc:wardens|the Wardens]].' }] }] },
          },
          { heading: 'A brewing trouble', text: 'Halewyn owes the ferrymen.\nSomeone asks for a letter.' },
          { heading: 'Older notes', text: { blocks: [{ words: 'not a block' }] } },
          { heading: 'Still to write', text: '' },
        ],
      },
    });
    const drawn = (heading: string) => render(<SectionWords section={sections.find((s) => s.heading === heading)!} />).container;
    const blocks = within(drawn('The Eel and Lantern'));
    expect(blocks.getByRole('heading', { name: 'What the house offers' })).toBeTruthy();
    expect(blocks.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Hot eel stew all day.', 'A dry loft.']);
    expect(blocks.getByText('The keeper.').tagName).toBe('STRONG');
    expect(blocks.getByText('Ask the Wardens.').closest('.rule-text__box')).toBeTruthy();
    expect([...drawn('A brewing trouble').querySelectorAll('.rule-text > .rule-text__p')].map((p) => p.textContent)).toEqual(['Halewyn owes the ferrymen.', 'Someone asks for a letter.']);
    expect(drawn('Older notes').textContent).toBe('The pack gives no words for this section.');
    expect(drawn('Still to write').innerHTML).toBe('');
    expect(screen.queryByText(/\[\[|"words"|blocks/)).toBeNull();
  });
});

describe('the words that name another piece (B3)', () => {
  // Purpose (p2p-10): a description's words that name another piece are found as whole words, whatever their case, every
  // time, the longer name first, and the words themselves never change.
  it('marks the words of a description that name another piece', () => {
    const marked = (text: string, names: string[]) =>
      namedParts(text, names)
        .filter((p) => p.named)
        .map((p) => p.text);
    const says = 'Black piles, a Mooring ring and a ladder; the ladder is rotten.';
    expect(
      namedParts(says, ['Mooring ring', 'Ladder.'])
        .map((p) => p.text)
        .join(''),
    ).toBe(says);
    expect(marked(says, ['Mooring ring', 'Ladder.'])).toEqual(['Mooring ring', 'ladder', 'ladder']);
    // Whole words only: "ring" names nothing inside "rings" or "string".
    expect(marked('Rings on a string, and one ring.', ['Ring'])).toEqual(['ring']);
    // The longer name wins where two overlap; two spaces between its words still match.
    expect(marked('Rusted iron rings line the wall.', ['Iron', 'Iron rings'])).toEqual(['iron rings']);
    expect(marked('The old  well.', ['Old well'])).toEqual(['old  well']);
    // Nothing to mark: the words as they are; no words: nothing.
    expect(namedParts('A plain wall.', [])).toEqual([{ text: 'A plain wall.', named: false }]);
    expect(namedParts('', ['Wall'])).toEqual([]);
    // A name that reads as a pattern is taken as words.
    expect(marked('A (sealed) door, and a sealed door.', ['(sealed) door'])).toEqual(['(sealed) door']);
  });
});
