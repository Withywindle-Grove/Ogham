// The expedition module's place, travel and find lines (LW7, #1522; spec log-words-rest, "LW6 to LW11"): one check for
// each sentence of those cases that no test read before the move, written as each read at the ticket's base (core's
// describeEntry), so the move is proved word for word. Read through the module's registration, as the app reads them.
// Invented names only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createRegistry } from '../../core/commands.ts';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from '../../core/events.ts';
import { registerExpedition } from './index.ts';

const registry = createRegistry();
registerExpedition(registry);

const names: LogNames = {
  me: 'user-sam',
  people: new Map([
    ['user-sam', 'Sam'],
    ['user-priya', 'Priya'],
  ]),
  characters: new Map([
    ['actor-wren', 'Wren'],
    ['actor-ash', 'Ash'],
  ]),
  companies: new Map(),
  fields: new Map(),
  packs: new Map(),
  items: new Map(),
  places: new Map(),
  placeNames: new Map([
    ['place-gallery', 'The Moth Gallery'],
    ['place-stair', 'The Reed Stair'],
  ]),
  groupPlaces: new Map([['gp-1', 'place-gallery']]),
  pieces: new Map([['piece-arch', 'An archway to the east']]),
  pieceShows: new Map([['show-2', { piece: 'piece-arch', group: 2 }]]),
  modeNames: new Map([['delve', 'Delving']]),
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
    targetTable: 'places',
    targetId: 'place-gallery',
    before: null,
    after: null,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: `request-${seq}`,
    createdAt: '2026-12-21T18:30:00Z',
    ...extra,
  };
}
const say = (events: LogEvent[], reader: LogNames = names) => describeEntry(groupEntries(events)[0]!, reader, registry);

describe('place lines no test read before LW7', () => {
  // Purpose: Move on's crossing (EB7) and a lock's Yes (EB8) are said after the GM's move line, and a player's line says
  // the method it now explores by; a method with no name reads "The exploration method changed."
  it('Move on says a crossing and a way left open', () => {
    const request = { requestId: 'req-cross' };
    const clock = event('place.moveOn', { ...request, id: 'event-clock', targetTable: 'campaign_clocks', targetId: 'clock-1', before: { seconds: 0 }, after: { seconds: 600 } });
    const arrived = event('place.moveOn', { ...request, targetTable: 'group_places', targetId: 'gp-1', before: null, after: { group_number: 1, place_id: 'place-gallery' } });
    const record = event('place.moveOn', { ...request, targetTable: 'place_moves', targetId: 'move-1', before: null, after: { way_name: 'Rowing', turns: 1 } });
    const crossed = (mode: string) => event('place.moveOn', { ...request, targetTable: 'expeditions', targetId: 'exp-1', before: { mode: 'walk' }, after: { mode } });
    const lock = event('place.moveOn', { ...request, targetTable: 'way_states', targetId: 'way-1', before: null, after: { label: 'The Reed Stair' } });
    expect(say([clock, arrived, record, crossed('delve')])).toBe('Priya moved the party to The Moth Gallery: Rowing, 1 turn. Now exploring by Delving.');
    expect(say([clock, arrived, record, crossed('swim')])).toBe('Priya moved the party to The Moth Gallery: Rowing, 1 turn. The exploration method changed.');
    expect(say([clock, arrived, record, lock])).toBe('Priya moved the party to The Moth Gallery: Rowing, 1 turn. The Reed Stair is open.');
    expect(say([clock, crossed('delve')])).toBe('The party moved on. Exploring by Delving now.');
    expect(say([clock, crossed('swim')])).toBe('The party moved on. The exploration method changed.');
  });

  // Purpose: a place picked from a pack names the place and how many pieces came with it, unshown; none, no count.
  it('a place from a pack names its pieces, or none', () => {
    const request = { requestId: 'req-pack' };
    const place = event('place.fromPack', { ...request, before: null, after: { name: 'The Lantern Chapel' } });
    const piece = (id: string) => event('place.fromPack', { ...request, targetTable: 'place_pieces', targetId: id, before: null, after: { body: 'A bell' } });
    expect(say([place])).toBe('Priya added The Lantern Chapel from a pack.');
    expect(say([place, piece('p-1')])).toBe('Priya added The Lantern Chapel from a pack (1 piece, unshown).');
    expect(say([place, piece('p-1'), piece('p-2')])).toBe('Priya added The Lantern Chapel from a pack (2 pieces, unshown).');
    expect(say([event('place.fromPack', { before: null, after: {} })])).toBe('Priya added a place from a pack.');
  });

  // Purpose (B15): a magic item's piece shown names the piece and how many items now carry its name; a reader who can't
  // read the piece reads only that an item was named.
  it("an item's truth shown, with and without the piece's words", () => {
    const request = { requestId: 'req-truth' };
    const show = (after: Record<string, unknown>) => event('place.showItemTruth', { ...request, targetTable: 'piece_shows', targetId: 'show-9', before: null, after });
    const line = (id: string) => event('place.showItemTruth', { ...request, targetTable: 'inventory_lines', targetId: id, before: { name: 'Ring' }, after: { name: 'Ring of reeds' } });
    expect(say([show({ piece_id: 'piece-arch', group_number: 1 })])).toBe('Priya showed the party “An archway to the east”.');
    expect(say([show({ piece_id: 'piece-arch', group_number: 2 }), line('l-1')])).toBe('Priya showed Group 2 “An archway to the east”; an item now carries its name.');
    expect(say([show({ piece_id: 'piece-arch', group_number: 1 }), line('l-1'), line('l-2')])).toBe('Priya showed the party “An archway to the east”; 2 items now carry their name.');
    expect(say([show({ piece_id: 'piece-gone', group_number: 1 }), line('l-1')])).toBe('Priya showed what an item is: an item now carries its name.');
    expect(say([show({ piece_id: 'piece-gone', group_number: 1 })])).toBe('Priya showed what an item is.');
  });

  // Purpose: a piece the reader has no words for reads "a piece" (Show, Hide, edit, removal); one piece hidden is "1 piece".
  it('pieces with no words, and one piece hidden', () => {
    expect(say([event('place.showPiece', { targetTable: 'piece_shows', targetId: 'show-x', before: null, after: { piece_id: 'piece-gone', group_number: 1 } })])).toBe('Priya showed the party a piece.');
    expect(say([event('place.hidePiece', { targetTable: 'piece_shows', targetId: 'show-x', before: { shown: true }, after: { shown: false } })])).toBe('Priya hid a piece from the party.');
    expect(say([event('place.hideAll', { targetTable: 'piece_shows', targetId: 'show-2', before: { shown: true }, after: { shown: false } })])).toBe('Priya hid 1 piece from Group 2.');
    expect(say([event('place.editPiece', { targetTable: 'place_pieces', targetId: 'piece-gone', before: { kind: 'exit' }, after: { kind: 'clue' } })])).toBe('Priya changed a piece.');
    expect(say([event('place.removePiece', { targetTable: 'place_pieces', targetId: 'piece-gone', before: { undone: false }, after: { undone: true } })])).toBe('Priya removed a piece.');
  });

  // Purpose: a return visit with one piece shown again says "1 piece", and names a group other than the party.
  it('a return visit with one piece, for another group', () => {
    const back = event('place.backAt', { targetTable: 'piece_shows', targetId: 'show-3', before: null, after: { piece_id: 'piece-arch', group_number: 3, group_place_id: 'gp-1', shown: true } });
    expect(say([back])).toBe('Priya is back at The Moth Gallery with Group 3, 1 piece shown again.');
  });

  // Purpose: the first place shown in a town opens the town with it; the line names both, an older line too, whose tap
  // showed the town by a piece of it (before #2098).
  it('the first place shown in a town names the town too, in an older line as well', () => {
    const request = { requestId: 'req-town' };
    const line = event('town.showPlace', { ...request, before: { town: {} }, after: { town: { 'service:stall': { name: 'The Tinker’s Stall', shown: true } } } });
    const townShow = event('town.showPlace', { ...request, targetTable: 'piece_shows', targetId: 'show-town', before: null, after: { shown: true } });
    expect(say([line, townShow])).toBe('Priya showed players The Moth Gallery and The Tinker’s Stall.');
    const townOpened = event('town.showPlace', { ...request, targetTable: 'group_places', targetId: 'gp-1', before: { town_shown_at: null }, after: { town_shown_at: '2026-12-26T10:00:00Z' } });
    expect(say([townOpened, line])).toBe('Priya showed players The Moth Gallery and The Tinker’s Stall.');
  });

  // Purpose: a place's rule switched by its eye or its check, each way, names the rule and the place; nameless, "a rule" of "a place".
  it("a place's rule: its eye and its check, each way", () => {
    const row = (value: boolean, extra: Record<string, unknown> = { rule_name: 'Bog air', place_name: 'The Moth Gallery' }) => ({ targetTable: 'place_rule_switches', targetId: 'switch-1', before: null, after: { value, ...extra } });
    expect(say([event('placeRule.eye', row(true))])).toBe('Priya opened “Bog air” of The Moth Gallery to players.');
    expect(say([event('placeRule.eye', row(false))])).toBe('Priya closed “Bog air” of The Moth Gallery to players.');
    expect(say([event('placeRule.inForce', row(true))])).toBe('Priya put The Moth Gallery’s “Bog air” back in force.');
    expect(say([event('placeRule.inForce', row(false))])).toBe("Priya switched off The Moth Gallery’s “Bog air”: the setting's check applies there.");
    expect(say([event('placeRule.eye', row(true, {}))])).toBe('Priya opened a rule of a place to players.');
  });

  // Purpose: a Knowledge section shared or taken back names its heading, the place and the players, also when it was shared
  // on another group's page: a section is everyone's in the campaign (Francis, 2026-12-23). An older line keeps its words.
  it("a place's Knowledge section shared and taken back", () => {
    const row = (shared: boolean, extra: Record<string, unknown> = {}) => ({ targetTable: 'knowledge_shares', targetId: 'share-1', before: null, after: { shared, heading: ' Old tales ', place_name: 'The Moth Gallery', group_number: 1, ...extra } });
    expect(say([event('placeKnowledge.share', row(true))])).toBe('Priya shared “Old tales” of The Moth Gallery’s knowledge with the players.');
    expect(say([event('placeKnowledge.share', row(false, { group_number: 2 }))])).toBe('Priya took back “Old tales” of The Moth Gallery’s knowledge from the players.');
    expect(say([event('placeKnowledge.share', row(true, { heading: '', place_name: '' }))])).toBe('Priya shared a section of a place’s knowledge with the players.');
    // A line of before #1924 says the group its share was for, as it did when it was written.
    expect(say([event('placeKnowledge.eye', row(true))])).toBe('Priya shared “Old tales” of The Moth Gallery’s knowledge with the party.');
    expect(say([event('placeKnowledge.eye', row(false, { group_number: 2 }))])).toBe('Priya took back “Old tales” of The Moth Gallery’s knowledge from Group 2.');
  });

  // Purpose: writing about a place names it, by its notes' line too.
  it('writing about a place names it', () => {
    expect(say([event('place.edit', { before: { note: '' }, after: { note: 'Damp' } })])).toBe('Priya wrote about The Moth Gallery.');
    expect(say([event('place.edit', { targetTable: 'place_notes', targetId: 'place-stair', before: { body: '' }, after: { body: 'Steep' } })])).toBe('Priya wrote about The Reed Stair.');
  });

  // Purpose: Open the way names where the way leads, or "a way"; a hidden way shown or hidden with no name reads "a hidden way"; a door with no name, "a door".
  it('ways and doors with and without a name', () => {
    expect(say([event('way.open', { targetTable: 'way_states', targetId: 'way-1', before: null, after: { label: 'The Reed Stair' } })])).toBe('Priya opened the way to The Reed Stair.');
    expect(say([event('way.open', { targetTable: 'way_states', targetId: 'way-1', before: null, after: {} })])).toBe('Priya opened a way.');
    expect(say([event('way.reveal', { targetTable: 'way_reveals', targetId: 'way-2', before: null, after: { shown: true } })])).toBe('Priya showed players a hidden way.');
    expect(say([event('way.reveal', { targetTable: 'way_reveals', targetId: 'way-2', before: { label: 'The cellar' }, after: { shown: false } })])).toBe('Priya hid the way to The cellar from players again.');
    expect(say([event('door.setState', { targetTable: 'door_states', targetId: 'door-1', before: { state: 'shut' }, after: {} })])).toBe('Priya set a door to a new state.');
  });
});

describe('activity lines no test read before LW7', () => {
  // Purpose: an activity done names who did it, that it failed, what it cost and what was found, and by whom; Undo names it.
  it('an activity done and undone', () => {
    const run = (after: Record<string, unknown>) => event('activity.apply', { targetTable: 'activity_runs', targetId: 'run-1', before: null, after });
    expect(say([run({ activity_name: 'Forage', actor_ids: ['actor-wren', 'actor-ash'], spent: 2, yield_qty: 3, yield_name: 'Reed roots', finder_id: 'actor-ash' })])).toBe(
      'Priya did Forage (Wren, Ash), 2 points, 3 Reed roots → Ash’s pack.',
    );
    expect(say([run({ activity_name: 'Forage', actor_ids: [], outcome: 'failed', spent: 0 })])).toBe('Priya did Forage, it didn’t work.');
    expect(say([run({})])).toBe('Priya did an activity.');
    expect(say([event('activity.undo', { targetTable: 'activity_runs', targetId: 'run-1', before: { undone: false }, after: { undone: true, activity_name: 'Forage' } })])).toBe('Priya undid Forage.');
    expect(say([event('activity.undo', { targetTable: 'travel_groups', targetId: 'tg-1', before: { spent: 2 }, after: { spent: 0 } })])).toBe('Priya undid an activity.');
  });
});

describe('find lines no test read before LW7', () => {
  // Purpose: a find with nothing the reader can read says "something"; an Undo of one with nothing to name, "a find".
  it('a find with nothing to name', () => {
    const why = JSON.stringify({ find: { to: 'actor-wren', placeId: 'place-unknown' } });
    expect(say([event('find.give', { targetTable: 'locations', targetId: 'loc-1', before: null, after: null, reason: why })])).toBe('Your GM gave Wren something.');
    expect(say([event('find.undo', { targetTable: 'locations', targetId: 'loc-1', before: null, after: null })])).toBe('Your GM took back a find.');
  });
});
