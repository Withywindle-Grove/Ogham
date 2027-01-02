// The expedition module's place lines (M5 step 11 on), moved from src/core/events.test.ts with their cases (LW7,
// #1522) and read through the module's registration: places, Move on, pieces, the town's places and pieces, a place's
// safety and its map. Invented names only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createRegistry } from '../../core/commands.ts';
import { describeEntry, groupEntries, moveGroupsOf, type LogEvent, type LogNames } from '../../core/events.ts';
import { registerExpedition } from './index.ts';

const registry = createRegistry();
registerExpedition(registry);

const names: LogNames = {
  me: 'user-sam',
  people: new Map([
    ['user-sam', 'Sam'],
    ['user-priya', 'Priya'],
    ['user-jo', 'Jo'],
  ]),
  characters: new Map([
    ['actor-wren', 'Wren'],
    ['actor-ash', 'Ash'],
  ]),
  companies: new Map([['company-reed', 'The Reed Cutters']]),
  fields: new Map([['field-might', 'Might']]),
  packs: new Map([['link-river', 'River Rules']]),
  items: new Map([['line-lantern', 'Hooded lantern'], ['line-sack', 'Sack']]),
  places: new Map([['place-stash', 'Party stash']]),
};

let seq = 0;
function event(type: string, extra: Partial<LogEvent> = {}): LogEvent {
  seq += 1;
  return {
    id: `event-${seq}`,
    seq,
    type,
    level: 'simple',
    actorUserId: 'user-priya',
    targetTable: 'actors',
    targetId: 'actor-wren',
    before: null,
    after: null,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: `request-${seq}`,
    createdAt: '2026-10-20T18:30:00Z',
    ...extra,
  };
}

describe('places in plain words (M5 step 11)', () => {
  const gm = { actorUserId: 'user-priya' };
  const placed = (extra: Partial<LogEvent>) => event('place.set', { targetTable: 'group_places', targetId: 'gp-1', ...extra });
  const withPlaces: LogNames = {
    ...names,
    placeNames: new Map([['place-gallery', 'The Moth Gallery']]),
    groupPlaces: new Map([['gp-1', 'place-gallery']]),
  };
  const sayP = (...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, withPlaces, registry);

  it('Where now? says where a group was put, or "somewhere unnamed" with no place', () => {
    expect(sayP(placed({ ...gm, after: { group_number: 2, place_id: 'place-gallery' } }))).toBe('Priya put Group 2 at The Moth Gallery.');
    expect(sayP(placed({ ...gm, after: { group_number: 1, place_id: null } }))).toBe('Priya put the party somewhere unnamed.');
  });

  // Purpose: Move on's one line names the place, the way taken and its turns for the GM, with what ran out with the
  // clock. A device that got only the clock's part (a player's) reads that the party moved: to the place by the name
  // they were given once it's been shown to their group, else "moved on"; never the way, never "moved the clock on".
  describe('Move on (December step 4)', () => {
    const request = { requestId: 'req-move-on', ...gm };
    const clock = event('place.moveOn', { ...request, id: 'event-move-clock', targetTable: 'campaign_clocks', targetId: 'clock-1', before: { seconds: 600 }, after: { seconds: 2400 } });
    const left = event('place.moveOn', { ...request, targetTable: 'group_places', targetId: 'gp-0', before: { moved_on: false }, after: { moved_on: true } });
    const arrived = event('place.moveOn', { ...request, targetTable: 'group_places', targetId: 'gp-1', before: null, after: { group_number: 1, place_id: 'place-gallery' } });
    const record = (after: Record<string, unknown>) => event('place.moveOn', { ...request, targetTable: 'place_moves', targetId: 'move-1', before: null, after: { group_place_id: 'gp-1', ...after } });
    const moves = (to: string | null, from: string | null, turns = 3): LogNames => ({ ...withPlaces, partyMoves: new Map([['event-move-clock', { turns, to, from }]]) });
    const say = (names: LogNames, ...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, names, registry);

    it('the GM reads the place, the way and the turns', () => {
      expect(sayP(left, arrived, record({ way_by: 'row', way_name: 'Rowing', turns: 3 }), clock)).toBe('Priya moved the party to The Moth Gallery: Rowing, 3 turns.');
      expect(sayP(left, arrived, record({ way_by: 'swim', way_name: 'Swimming', turns: 1 }), clock)).toBe('Priya moved the party to The Moth Gallery: Swimming, 1 turn.');
      // A link with one amount and no named way.
      expect(sayP(left, arrived, record({ way_by: null, way_name: null, turns: 999 }), clock)).toBe('Priya moved the party to The Moth Gallery: 999 turns.');
      // A place the reader has no name for (undone since).
      expect(sayP(event('place.moveOn', { ...request, targetTable: 'group_places', targetId: 'gp-2', before: null, after: { group_number: 1, place_id: 'place-gone' } }), record({ way_name: 'Rowing', turns: 2 }), clock)).toBe(
        'Priya moved the party to a place: Rowing, 2 turns.',
      );
      // A light that burnt out in the move is said with it, as for Advance by….
      const burnt = event('light.burnOut', { ...request, targetTable: 'character_lights', targetId: 'light-1', before: { lit_at: 0, out_at: null }, after: { lit_at: null, out_at: 1200 } });
      expect(sayP(left, arrived, record({ way_name: 'Rowing', turns: 3 }), clock, burnt)).toMatch(/^Priya moved the party to The Moth Gallery: Rowing, 3 turns\. Ran out with the clock: /);
    });

    it("a player reads that the party moved: the place by the players' name once shown to their group, else moved on", () => {
      // The clock's event alone reaches a player's device.
      expect(say(moves('A hall of moths', null), clock)).toBe('The party moved to A hall of moths: 3 turns.');
      expect(say(moves(null, null), clock)).toBe('The party moved on: 3 turns.');
      expect(say(moves(null, null, 1), clock)).toBe('The party moved on: 1 turn.');
      // Nothing known of the move at all (it couldn't be loaded): still no clock words.
      expect(sayP(clock)).toBe('The party moved on.');
      for (const names of [moves('A hall of moths', null), moves(null, null), withPlaces]) expect(say(names, clock)).not.toContain('clock');
    });

    it('an undone move says so: the GM reads both places, a player where the party is back at, or that it went back', () => {
      const undo = { requestId: 'req-undo-move', ...gm };
      const clockBack = event('event.undo', { ...undo, targetTable: 'campaign_clocks', targetId: 'clock-1', before: { seconds: 2400 }, after: { seconds: 600 }, revertsEventId: 'event-move-clock' });
      const visitUndone = event('event.undo', { ...undo, targetTable: 'group_places', targetId: 'gp-1', before: { undone: false }, after: { undone: true } });
      const visitBack = event('event.undo', { ...undo, targetTable: 'group_places', targetId: 'gp-0', before: { moved_on: true }, after: { moved_on: false } });
      const recordUndone = event('event.undo', { ...undo, targetTable: 'place_moves', targetId: 'move-1', before: { undone: false }, after: { undone: true } });
      const gmNames: LogNames = {
        ...moves('The Moth Gallery', 'The Reed Stair'),
        placeNames: new Map([['place-gallery', 'The Moth Gallery'], ['place-stair', 'The Reed Stair']]),
        groupPlaces: new Map([['gp-1', 'place-gallery'], ['gp-0', 'place-stair']]),
      };
      expect(say(gmNames, visitUndone, recordUndone, visitBack, clockBack)).toBe('Priya undid the move to The Moth Gallery: the party is back at The Reed Stair.');
      // A player's device: the clock's part alone.
      expect(say(moves(null, 'The foot of the stair'), clockBack)).toBe('The party is back at The foot of the stair.');
      expect(say(moves(null, null), clockBack)).toBe('The party went back.');
      // Known only as a move by its kind (the page's event types), with nothing loaded about it.
      expect(say({ ...withPlaces, eventTypes: new Map([['event-move-clock', 'place.moveOn']]) }, clockBack)).toBe('The party went back.');
      // Any other change to the clock undone reads as before.
      expect(say(moves(null, null), event('event.undo', { ...undo, targetTable: 'campaign_clocks', targetId: 'clock-1', before: { seconds: 2400 }, after: { seconds: 600 }, revertsEventId: 'event-other' }))).not.toContain('party');
    });

    // Purpose (#2692): a move of one group of a split party names the group to the GM, in the move and in its Undo; a player
    // whose device was given the moves of their own group, and not this one, reads only that the clock moved on, or went back.
    it('one group of a split party: the GM reads which, another group’s player only the clock', () => {
      expect(sayP(left, arrived, record({ group_number: 2, way_name: 'Rowing', turns: 3 }), clock)).toBe('Priya moved Group 2 to The Moth Gallery: Rowing, 3 turns.');
      const undo = { requestId: 'req-undo-move', ...gm };
      const clockBack = event('event.undo', { ...undo, targetTable: 'campaign_clocks', targetId: 'clock-1', before: { seconds: 2400 }, after: { seconds: 600 }, revertsEventId: 'event-move-clock' });
      const recordUndone = event('event.undo', { ...undo, targetTable: 'place_moves', targetId: 'move-1', before: { undone: false }, after: { undone: true } });
      const moveGroups = moveGroupsOf([record({ group_number: 2 }), recordUndone]);
      expect(say({ ...moves('The Moth Gallery', 'The Reed Stair'), moveGroups }, recordUndone, clockBack)).toBe('Priya undid the move to The Moth Gallery: Group 2 is back at The Reed Stair.');
      const others: LogNames = { ...withPlaces, partyMoves: new Map(), eventTypes: new Map([['event-move-clock', 'place.moveOn']]) };
      expect(say(others, clock)).toBe('Priya moved the clock on 30 minutes.');
      expect(say(others, clockBack)).not.toMatch(/party|Group/);
      expect(say(others, clockBack)).toMatch(/clock/);
    });

    // Purpose (review of encounter-loop-b, finding 3): an expeditions row in the move's entry whose method is the same
    // before and after is no crossing: neither the GM's line nor a player's says the method changed.
    it('an expeditions row that kept its method is no crossing', () => {
      const kept = event('place.moveOn', { ...request, targetTable: 'expeditions', targetId: 'expedition-1', before: { mode: 'delve', steps_from: null }, after: { mode: 'delve', steps_from: 2400 } });
      expect(sayP(left, arrived, record({ way_name: 'Rowing', turns: 3 }), clock, kept)).toBe('Priya moved the party to The Moth Gallery: Rowing, 3 turns.');
      expect(say(moves(null, null), clock, kept)).toBe('The party moved on: 3 turns.');
    });
  });

  it('pieces after they are added (M5b g2b): an edit says the new words, a removal names the piece, a return visit counts', () => {
    const withPieces: LogNames = {
      ...withPlaces,
      pieces: new Map([['piece-arch', 'An archway to the east, dark beyond']]),
    };
    const say = (...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, withPieces, registry);
    expect(say(event('place.editPiece', { targetTable: 'place_pieces', targetId: 'piece-arch', before: { body: 'An archway to the east' }, after: { body: 'An archway to the east, dark beyond' } }))).toBe(
      'Priya changed a piece to “An archway to the east, dark beyond”.',
    );
    expect(say(event('place.editPiece', { targetTable: 'place_pieces', targetId: 'piece-arch', before: { kind: 'exit' }, after: { kind: 'clue' } }))).toBe('Priya changed the kind of “An archway to the east, dark beyond”.');
    expect(say(event('place.removePiece', { targetTable: 'place_pieces', targetId: 'piece-arch', before: { undone: false }, after: { undone: true } }))).toBe('Priya removed a piece: “An archway to the east, dark beyond”.');
    const back = (id: string, piece: string) => event('place.backAt', { targetTable: 'piece_shows', targetId: id, before: null, after: { piece_id: piece, group_number: 1, group_place_id: 'gp-1', shown: true }, requestId: 'req-back' });
    expect(say(back('show-1', 'piece-arch'), back('show-2', 'piece-hall'))).toBe('Priya is back at The Moth Gallery with the party, 2 pieces shown again.');
  });

  // Purpose: Safe / Hostile on a place (M5b step 6b, ST2) says the place and what it was marked, in the GM's log.
  it('Safe or hostile says the place and its new mark', () => {
    const marked = (safety: string | null) => event('place.setSafety', { targetTable: 'places', targetId: 'place-gallery', before: { safety: null }, after: { safety } });
    expect(sayP(marked('safe'))).toBe('Priya marked The Moth Gallery safe.');
    expect(sayP(marked('hostile'))).toBe('Priya marked The Moth Gallery hostile.');
    expect(sayP(marked(null))).toBe('Priya marked The Moth Gallery neither safe nor hostile.');
  });

  // Purpose: the town screen's lines (M5b step 6c, ST3) say which place in town changed, where, and how.
  it('Show players and Open / Closed in town say the place in town and the town', () => {
    const stall = (shown: boolean, open: boolean) => ({ 'service:stall': { name: 'The Tinker’s Stall', kind: 'shop', shown, open } });
    const changed = (type: string, before: object, after: object) => event(type, { targetTable: 'places', targetId: 'place-gallery', before: { town: before }, after: { town: after } });
    expect(sayP(changed('town.showPlace', {}, stall(true, true)))).toBe('Priya showed players The Tinker’s Stall in The Moth Gallery.');
    expect(sayP(changed('town.showPlace', stall(true, true), stall(false, true)))).toBe('Priya hid The Tinker’s Stall in The Moth Gallery from players.');
    expect(sayP(changed('town.openPlace', {}, stall(false, false)))).toBe('Priya closed The Tinker’s Stall in The Moth Gallery.');
    expect(sayP(changed('town.openPlace', stall(false, false), stall(false, true)))).toBe('Priya opened The Tinker’s Stall in The Moth Gallery.');
  });

  // Purpose (#2243): the key's eye says which town, and whether it was shown or hidden.
  it("the key's eye of a town's map says the town and how it was changed", () => {
    const key = (shown: boolean) => event('town.showKey', { targetTable: 'places', targetId: 'place-gallery', before: { key_shown: !shown }, after: { key_shown: shown } });
    expect(sayP(key(true))).toBe('Priya showed players the names in the key of The Moth Gallery.');
    expect(sayP(key(false))).toBe('Priya hid the names in the key of The Moth Gallery from players.');
  });

  // Purpose (piece F, hx-2): Hide all on the town's places is one line that says how many places it hid, and where.
  it("Hide all on a town's places is one line with the count", () => {
    const two = (shown: boolean) => ({ 'service:stall': { name: 'The Tinker’s Stall', kind: 'shop', shown, open: true }, 'place:chapel': { name: 'The Lantern Chapel', kind: 'other', shown, open: true } });
    const line = event('town.showPlace', { targetTable: 'places', targetId: 'place-gallery', before: { town: two(true) }, after: { town: two(false) } });
    expect(sayP(line)).toBe('Priya hid 2 places in The Moth Gallery from players.');
  });

  it('Show players and Hide (retired in g2b) still say which place was shown or hidden', () => {
    expect(sayP(event('place.show', { targetTable: 'group_places', targetId: 'gp-1', before: { shown: false }, after: { shown: true } }))).toBe('Priya showed players The Moth Gallery.');
    expect(sayP(event('place.hide', { targetTable: 'group_places', targetId: 'gp-1', before: { shown: true }, after: { shown: false } }))).toBe('Priya hid The Moth Gallery from players.');
  });

  it('pieces (M5b g2): + Piece, Show and Hide name the piece and the group; Hide all is one line with the count', () => {
    const withPieces: LogNames = {
      ...withPlaces,
      pieces: new Map([['piece-arch', 'An archway to the east']]),
      pieceShows: new Map([
        ['show-1', { piece: 'piece-arch', group: 1 }],
        ['show-2', { piece: 'piece-arch', group: 2 }],
      ]),
    };
    const say = (...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, withPieces, registry);
    expect(say(event('place.addPiece', { targetTable: 'place_pieces', targetId: 'piece-arch', before: null, after: { place_id: 'place-gallery', body: 'An archway to the east' } }))).toBe(
      'Priya added a piece to The Moth Gallery: “An archway to the east”.',
    );
    expect(say(event('place.showPiece', { targetTable: 'piece_shows', targetId: 'show-1', before: null, after: { piece_id: 'piece-arch', group_number: 1, shown: true } }))).toBe(
      'Priya showed the party “An archway to the east”.',
    );
    expect(say(event('place.hidePiece', { targetTable: 'piece_shows', targetId: 'show-2', before: { shown: true }, after: { shown: false } }))).toBe('Priya hid “An archway to the east” from Group 2.');
    // A piece of a place in town (W4c): its words when the line made the show; otherwise what it is.
    expect(say(event('town.showPiece', { targetTable: 'town_piece_shows', targetId: 'town-show-1', before: null, after: { piece_id: 'piece-arch', group_number: 2, shown: true } }))).toBe(
      'Priya showed Group 2 “An archway to the east”.',
    );
    expect(say(event('town.hidePiece', { targetTable: 'town_piece_shows', targetId: 'town-show-1', before: { shown: true }, after: { shown: false } }))).toBe(
      'Priya hid a piece of a place in town from the party.',
    );
    const all = 'request-hide-all';
    expect(
      say(
        event('place.hideAll', { targetTable: 'piece_shows', targetId: 'show-1', requestId: all, before: { shown: true }, after: { shown: false } }),
        event('place.hideAll', { targetTable: 'piece_shows', targetId: 'show-9', requestId: all, before: { shown: true }, after: { shown: false } }),
      ),
    ).toBe('Priya hid 2 pieces from the party.');
  });

  // Purpose (#1657): an eye on a row of a place's book text says the group and the row's words when the line made the
  // record, cut at 80 characters; a table's row its table's name; a line that only changed the record, what it is.
  it("a row of a place's book text shown or hidden says the group and its words, or what it is", () => {
    const made = (group: number, block: object) => event('place.showRow', { targetTable: 'place_row_shows', targetId: 'row-show-1', before: null, after: { group_number: group, row_id: 'arrive', words: { blocks: [block] }, shown: true } });
    expect(sayP(made(1, { p: 'Rain drums on a slate roof.' }))).toBe('Priya showed the party “Rain drums on a slate roof.”.');
    expect(sayP(made(2, { table: { title: 'Mire hazards', columns: [], rows: [['Sinkhole']] } }))).toBe('Priya showed Group 2 “Mire hazards”.');
    // A town's row is open to everyone (#2244): no group has the number 0.
    expect(sayP(made(0, { p: 'Lamps hang from every stilt.' }))).toBe('Priya showed players “Lamps hang from every stilt.”.');
    expect(sayP(made(1, { p: 'w'.repeat(200) }))).toBe(`Priya showed the party “${'w'.repeat(79)}…”.`);
    const changed = (type: string, shown: boolean) => event(type, { targetTable: 'place_row_shows', targetId: 'row-show-1', before: { shown: !shown }, after: { shown } });
    expect(sayP(changed('place.showRow', true))).toBe('Priya showed players a row of a place’s book text.');
    expect(sayP(changed('place.hideRow', false))).toBe('Priya hid a row of a place’s book text from players.');
  });

  // Purpose (#2388): an eye at a place read ahead says for whom the row waits when the line made the record; a shut eye
  // says so, also where it only hid a row of an earlier visit.
  it('a row readied at a place read ahead says for whom, and a shut eye says so', () => {
    const made = (group: number) => event('place.readyRow', { targetTable: 'place_rows_ahead', targetId: 'ahead-1', before: null, after: { group_number: group, row_id: 'arrive', waiting: true } });
    expect(sayP(made(1))).toBe('Priya readied a row of a place’s book text, to show the party when they arrive.');
    expect(sayP(made(2))).toBe('Priya readied a row of a place’s book text, to show Group 2 when they arrive.');
    const change = (type: string, table: string) => event(type, { targetTable: table, targetId: 'ahead-1', before: {}, after: {} });
    expect(sayP(change('place.readyRow', 'place_rows_ahead'))).toBe('Priya readied a row of a place’s book text, to show players when they arrive.');
    expect(sayP(change('place.unreadyRow', 'place_row_shows'))).toBe('Priya shut the eye of a row at a place read ahead.');
  });

  // Purpose (#1665): an eye on a row of a magic item says the name or a property, and calls the item what players call
  // it; the row's own words and the real name are in no line. A line that only changed the record says what it is.
  it('a row of a magic item shown or hidden says which kind of row, under the name players use', () => {
    const made = (row: string) => event('item.showRow', { targetTable: 'magic_row_shows', targetId: 'magic-show-1', before: null, after: { row_id: row, face: 'A green glass dagger', lead: 'Keen', words: 'Sliver of the Slate Mere', shown: true } });
    expect(sayP(made(''))).toBe('Priya showed players the real name of “A green glass dagger”.');
    expect(sayP(made('sl-keen'))).toBe('Priya showed players a property of “A green glass dagger”.');
    const changed = (type: string, shown: boolean) => event(type, { targetTable: 'magic_row_shows', targetId: 'magic-show-1', before: { shown: !shown }, after: { shown } });
    expect(sayP(changed('item.showRow', true))).toBe('Priya showed players a row of a magic item.');
    expect(sayP(changed('item.hideRow', false))).toBe('Priya hid a row of a magic item from players.');
  });

  // Purpose: the GM's log names the place a map was added to (hidden) or taken off, in plain words.
  it("a place's map (dec-7 5m-2): added (hidden) and taken off name the place", () => {
    const say = (e: LogEvent) => describeEntry(groupEntries([e])[0]!, withPlaces, registry);
    expect(say(event('place.setMap', { targetTable: 'places', targetId: 'place-gallery', before: { map_asset_id: null }, after: { map_asset_id: 'asset-chart' } }))).toBe(
      'Priya added a map to The Moth Gallery (hidden).',
    );
    expect(say(event('place.setMap', { targetTable: 'places', targetId: 'place-gallery', before: { map_asset_id: 'asset-chart' }, after: { map_asset_id: null } }))).toBe('Priya took the map off The Moth Gallery.');
  });

  // Purpose: the GM's log says when a map was shared with the players, or taken back (dec-7 5m-3, the map's eye).
  it("a map's eye (dec-7 5m-3): shared with the players and taken back", () => {
    const say = (e: LogEvent) => describeEntry(groupEntries([e])[0]!, withPlaces, registry);
    expect(say(event('place.shareMap', { targetTable: 'assets', targetId: 'asset-chart', before: { visibility: 'gm' }, after: { visibility: 'all' } }))).toBe('Priya shared a map with the players.');
    expect(say(event('place.shareMap', { targetTable: 'assets', targetId: 'asset-chart', before: { visibility: 'all' }, after: { visibility: 'gm' } }))).toBe('Priya took a map back from the players.');
  });
});
