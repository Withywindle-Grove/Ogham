// The players' Player Actions, data and logic (DT-D, #947; docs/specs/dungeon-turn.md, DT2 and Seam 1): the sheet's
// list of actions, the turn's live lines as a player reads them, and the read of turn_actions. Invented names only (hard
// rule 2): the Gull Tower is no book's.
import { describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { OTHER_ACTION, TALK_ACTION } from './dungeonTurn.ts';
import { readPlayerActions, type PlayerAction } from './playerActions.ts';
import { choosingLine, gmTurnRows, lineFor, liveTurnLines, partyThisTurn, readTurnActions, readyTitle, turnButton, turnChoices, turnReadiness, type TurnCharacter } from './turnActions.ts';

const rules = (actions: unknown[]) => ({ exploration: { playerActions: actions } });

/** A place's own activity, or its Area's, in the common actions' shape (SC4). */
const activity = (id: string, name: string, chance: PlayerAction['chance'] = null): PlayerAction => ({ id, name, group: 'Other', text: '', blocks: null, source: null, chance });

const setting = readPlayerActions([
  rules([
    { id: 'search', name: 'Search', group: 'Searching', chance: { die: 'd6', on: [1] } },
    { id: 'hark', name: 'Hark at a door', group: 'Doors', chance: { die: 'd8', on: [1, 2] } },
    { id: 'door', name: 'Door…', group: 'Doors' },
  ]),
]);

describe('the sheet\'s actions (DT2; 82-3)', () => {
  // Purpose: the sheet lists the setting's actions in the pack's order, then the place's own activities and its Area's as
  // given, then Talk and plan, then Something else…, which alone needs the player's words.
  it("lists the setting's, then the place's and its Area's, then Talk and plan and Something else…", () => {
    const choices = turnChoices(setting, [activity('ring-bell', 'Ring the drowned bell'), activity('read-tide', 'Read the tide marks')]);
    expect(choices.map((c) => [c.id, c.label, c.kind, c.needsWords])).toEqual([
      ['search', 'Search', 'setting', false],
      ['hark', 'Hark at a door', 'setting', false],
      ['door', 'Door…', 'setting', false],
      ['ring-bell', 'Ring the drowned bell', 'place', false],
      ['read-tide', 'Read the tide marks', 'place', false],
      [TALK_ACTION, 'Talk and plan', 'talk', false],
      [OTHER_ACTION, 'Something else…', 'other', true],
    ]);
  });

  // Purpose: the name a choice stores (and the GM's line shows) is its own name: a place activity reads as itself, and
  // Something else… is stored without its dots, as DT-A's log line reads it.
  it('stores each choice under its own name', () => {
    const choices = turnChoices(setting, [activity('ring-bell', 'Ring the drowned bell')]);
    expect(choices.find((c) => c.id === 'ring-bell')?.name).toBe('Ring the drowned bell');
    expect(choices.find((c) => c.id === OTHER_ACTION)?.name).toBe('Something else');
    expect(choices.find((c) => c.id === TALK_ACTION)?.name).toBe('Talk and plan');
  });

  // Purpose: a place activity has no roll unless the pack gives it one; a setting action keeps the pack's chance; Talk
  // and plan and Something else… have none.
  it('keeps a chance only where the pack gives one', () => {
    const choices = turnChoices(setting, [activity('ring-bell', 'Ring the drowned bell'), activity('pry-grate', 'Pry the grate', { die: 'd6', on: [1, 2] })]);
    expect(Object.fromEntries(choices.map((c) => [c.id, c.chance]))).toEqual({
      search: { die: 'd6', on: [1] },
      hark: { die: 'd8', on: [1, 2] },
      door: null,
      'ring-bell': null,
      'pry-grate': { die: 'd6', on: [1, 2] },
      [TALK_ACTION]: null,
      [OTHER_ACTION]: null,
    });
  });

  // Purpose: a setting with no actions and a place with none still leave Talk and plan and Something else…, so a player
  // always has a choice.
  it('always offers Talk and plan and Something else…', () => {
    expect(turnChoices([], []).map((c) => c.id)).toEqual([TALK_ACTION, OTHER_ACTION]);
  });

  // Purpose: one id is one button: a place activity that repeats a setting action's id, or takes the app's own `talk` or
  // `other`, is left out, so a tap never stores an id that reads as two actions.
  it('leaves out a place activity whose id is already taken', () => {
    const choices = turnChoices(setting, [activity('search', 'Search the font'), activity('talk', 'Talk to the bell'), activity('ring-bell', 'Ring the drowned bell'), activity('ring-bell', 'Ring it again')]);
    expect(choices.map((c) => c.label)).toEqual(['Search', 'Hark at a door', 'Door…', 'Ring the drowned bell', 'Talk and plan', 'Something else…']);
  });
});

// The turn's lines as the table holds them (supabase/migrations/20261211130000_dt_a_944_dungeon_turn.sql).
const row = (actor: string, fields: Record<string, unknown> = {}) => ({
  id: `line-${actor}-${String(fields.action_id ?? 'search')}`,
  campaign_id: 'camp-1',
  actor_id: actor,
  group_number: 1,
  clock_seconds: 8400,
  place_id: 'place-gate',
  action_id: 'search',
  action_name: 'Search',
  words: null,
  closed: null,
  undone: false,
  created_by: 'user-1',
  ...fields,
});

const wenna: TurnCharacter = { id: 'wenna', name: 'Wenna', group: 1 };
const tamsin: TurnCharacter = { id: 'tamsin', name: 'Tamsin', group: 1 };
const orrin: TurnCharacter = { id: 'orrin', name: 'Orrin', group: 1 };
const pell: TurnCharacter = { id: 'pell', name: 'Pell', group: 2 };
const places = new Map([['place-gate', '1. Gate hall'], ['place-stair', '4. Stair hall']]);
const placeName = (id: string) => places.get(id) ?? null;

describe('the live lines (closed is null and not undone)', () => {
  // Purpose: a line replaced, cleared, ended by the clock or undone is not live; a live one is read with its fields.
  it('keeps only the live lines', () => {
    const lines = liveTurnLines([
      row('wenna'),
      row('tamsin', { closed: 'replaced', action_id: 'hark' }),
      row('tamsin', { action_id: 'other', action_name: 'Something else', words: 'Tap the walls with a pole' }),
      row('orrin', { closed: 'cleared' }),
      row('pell', { closed: 'turn' }),
      row('pell', { undone: true, action_id: 'hark' }),
    ]);
    expect(lines.map((l) => [l.actorId, l.actionId, l.words])).toEqual([
      ['wenna', 'search', null],
      ['tamsin', 'other', 'Tap the walls with a pole'],
    ]);
    expect(lines[0]).toEqual({ id: 'line-wenna-search', actorId: 'wenna', group: 1, clockSeconds: 8400, placeId: 'place-gate', actionId: 'search', actionName: 'Search', words: null, setBy: 'user-1' });
  });

  // Purpose: a row the app can't read (no actor, no name, a non-number group) is left out rather than shown half-made.
  it('leaves out a row it cannot read', () => {
    expect(liveTurnLines([null, 'line', row('wenna', { actor_id: null }), row('tamsin', { action_name: '' }), row('orrin', { group_number: 'one' })])).toEqual([]);
  });
});

describe('who is ready this turn (sb-1: the button glows until then)', () => {
  const lines = liveTurnLines([row('wenna', { action_id: 'hark', action_name: 'Hark at a door' }), row('pell', { group_number: 2, place_id: 'place-stair' })]);

  // Purpose: a character with a live line is ready and its button reads "<action>, ready" without a glow; one without
  // reads "What do you do?" and glows.
  it('reads the button from the character\'s own line', () => {
    expect(turnButton(lines, wenna)).toEqual({ ready: true, glows: false, label: 'Hark at a door, ready' });
    expect(turnButton(lines, orrin)).toEqual({ ready: false, glows: true, label: 'What do you do?' });
  });

  // Purpose: Next turn closes every line, so the next read has none and the button glows again.
  it('glows again once the turn is closed', () => {
    expect(turnButton(liveTurnLines([row('wenna', { closed: 'turn' })]), wenna).glows).toBe(true);
  });

  // Purpose: a character in another group acts for its own group: Pell's line for group 2 is his turn's line; a line
  // kept for a group he is no longer in is not.
  it("reads a character's line for its own group only", () => {
    expect(lineFor(lines, pell)?.placeId).toBe('place-stair');
    expect(lineFor(lines, { ...pell, group: 1 })).toBeNull();
  });
});

describe('"The party this turn" (sb-2; 82-3)', () => {
  const lines = liveTurnLines([
    row('tamsin', { action_id: 'hark', action_name: 'Hark at a door' }),
    row('wenna', { action_id: 'ring-bell', action_name: 'Ring the drowned bell' }),
    row('pell', { group_number: 2, place_id: 'place-stair', action_id: 'search', action_name: 'Search' }),
  ]);

  // Purpose: the rows are the other characters of the player's group, each with its action and the party's place, or
  // "Choosing…"; the player's own character and another group's are not among them.
  it("lists the group's other characters, each line or Choosing…", () => {
    expect(partyThisTurn(lines, [wenna, tamsin, orrin, pell], 'wenna', placeName).map((r) => [r.name, r.line])).toEqual([
      ['Tamsin', 'Hark at a door, 1. Gate hall'],
      ['Orrin', 'Choosing…'],
    ]);
  });

  // Purpose: a character in another group sees its own group's turn: Pell alone in group 2 has no other rows.
  it("shows another group's player its own group", () => {
    expect(partyThisTurn(lines, [wenna, tamsin, orrin, pell, { id: 'ash', name: 'Ash', group: 2 }], 'ash', placeName).map((r) => [r.name, r.line])).toEqual([['Pell', 'Search, 4. Stair hall']]);
  });

  // Purpose: no row carries a chance (sb-2: the players' screens draw none), even for an action whose pack gives one.
  it('carries no chance', () => {
    for (const r of partyThisTurn(lines, [wenna, tamsin, orrin], 'wenna', placeName)) expect(Object.keys(r).sort()).toEqual(['actorId', 'name', 'ready', 'line'].sort());
  });

  // Purpose: a place the player's device has no name for (hidden, or not read yet) leaves the action alone, never an id.
  it('shows the action alone where the place has no name', () => {
    expect(partyThisTurn(liveTurnLines([row('tamsin', { place_id: 'place-hidden' }), row('orrin', { place_id: null })]), [wenna, tamsin, orrin], 'wenna', placeName).map((r) => r.line)).toEqual(['Search', 'Search']);
  });
});

describe("the GM's Player Actions (DT2; 82-1, 82-11; #948)", () => {
  const choices = turnChoices(setting, [activity('ring-bell', 'Ring the drowned bell')]);
  const lines = liveTurnLines([
    row('wenna'),
    row('tamsin', { action_id: 'hark', action_name: 'Hark at a door', place_id: 'place-hidden' }),
    row('pell', { group_number: 2, place_id: 'place-stair' }),
  ]);

  // Purpose: each character of the group has a row: its action and the party's place, and the chance as the GM rolls it
  // ("1 on d6"), or "no roll" where the pack gives none; one still choosing reads "Choosing…" and can be set for.
  it("lists the group's characters, each with its chance, no roll, or Choosing…", () => {
    expect(gmTurnRows(lines, [wenna, tamsin, orrin, pell], 1, choices, placeName)).toEqual([
      { actorId: 'wenna', name: 'Wenna', ready: true, line: 'Search, 1. Gate hall', chance: '1 on d6' },
      { actorId: 'tamsin', name: 'Tamsin', ready: true, line: 'Hark at a door', chance: '1–2 on d8' },
      { actorId: 'orrin', name: 'Orrin', ready: false, line: 'Choosing…', chance: null },
    ]);
  });

  // Purpose: Talk and plan, a place activity with no chance, and an action no longer in the pack read "no roll"; the
  // player's own words of Something else show in the GM's line.
  it('reads no roll where there is no chance, and shows Something else\'s words', () => {
    const more = liveTurnLines([
      row('wenna', { action_id: TALK_ACTION, action_name: 'Talk and plan' }),
      row('tamsin', { action_id: 'ring-bell', action_name: 'Ring the drowned bell' }),
      row('orrin', { action_id: OTHER_ACTION, action_name: 'Something else', words: 'Tap the walls with a pole' }),
      row('pell', { group_number: 1, action_id: 'gone', action_name: 'Old way' }),
    ]);
    expect(gmTurnRows(more, [wenna, tamsin, orrin, { ...pell, group: 1 }], 1, choices, placeName).map((r) => [r.line, r.chance])).toEqual([
      ['Talk and plan, 1. Gate hall', 'no roll'],
      ['Ring the drowned bell, 1. Gate hall', 'no roll'],
      ['Something else: “Tap the walls with a pole”, 1. Gate hall', 'no roll'],
      ['Old way, 1. Gate hall', 'no roll'],
    ]);
  });

  // Purpose: the tile counts who is ready in the group ("2 of 3 ready") and names who is still choosing; with everyone
  // ready the sheet's title reads "Everyone is ready".
  it('counts who is ready and names who is choosing', () => {
    const count = turnReadiness(lines, [wenna, tamsin, orrin, pell], 1);
    expect(count).toEqual({ ready: 2, total: 3, choosing: ['Orrin'] });
    expect(readyTitle(count)).toBe('2 of 3 ready');
    expect(choosingLine(count.choosing)).toBe('Orrin is choosing.');
    expect(readyTitle({ ready: 3, total: 3, choosing: [] })).toBe('Everyone is ready');
    expect(choosingLine([])).toBeNull();
    expect(choosingLine(['Orrin', 'Pell'])).toBe('Orrin and Pell are choosing.');
    expect(choosingLine(['Orrin', 'Pell', 'Ash', 'Bryn'])).toBe('Orrin, Pell and 2 more are choosing.');
  });

  // Purpose: a group with no character in play has nothing to be ready for, so it never reads as "Everyone is ready".
  it('never reads an empty group as everyone ready', () => {
    expect(readyTitle(turnReadiness([], [], 1))).toBe('0 of 0 ready');
  });
});

describe('the read of turn_actions (the store reads it again on each tick)', () => {
  /** A campaign with a GM and a player whose character Wenna has a live line and an older closed one. */
  function table() {
    const world = createFakeDb();
    const gm = world.addPerson('gm@gull.example', 'Gwen');
    const player = world.addPerson('ana@gull.example', 'Ana');
    const campaign = world.addCampaign('The Gull Tower', gm);
    world.addMember(campaign, player, 'player');
    const wennaId = world.addCharacter(campaign, 'Wenna', { ownerId: player });
    const line = (id: string, closed: string | null) => ({ ...row(wennaId, { id, closed }), campaign_id: campaign, version: 1, created_at: '2026-12-11T18:00:00Z', updated_at: '2026-12-11T18:00:00Z' });
    world.tables.turn_actions.push(line('line-old', 'replaced'), line('line-live', null));
    return { world, player, campaign, db: world.db as unknown as Db };
  }

  // Purpose: a player reads the campaign's live lines, as tick 0 so every tick reads them again.
  it("reads the campaign's live lines", async () => {
    const t = table();
    t.world.signInAs(t.player);
    const read = await readTurnActions(t.db, t.campaign);
    expect(read?.tick).toBe(0);
    expect(read?.value.map((l) => l.id)).toEqual(['line-live']);
  });

  // Purpose: a read that fails gives no answer (null), so the store keeps the last lines and marks them failed.
  it('gives no answer when the read fails', async () => {
    const t = table();
    t.world.signInAs(t.player);
    t.world.failTable('turn_actions', 'offline');
    expect(await readTurnActions(t.db, t.campaign)).toBeNull();
  });
});
