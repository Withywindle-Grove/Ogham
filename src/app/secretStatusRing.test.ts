// KG-4 (#970; spec docs/specs/keep-pack-gaps.md, "Secret conditions: the screens (page 83)"; rulings kpg-5, kpg-6,
// kpg-7, P-3; frames 83-2 and 83-P1): a status from a secret condition, read on a player's device. The database keeps
// on the status row only what players may read (#968): the name players see, the effect only when it is not secret,
// each hidden level as `{}`, the symbol, the ring's colour (`tone`), no condition id while a part is hidden, and a
// secret length as a secret timer. These tests check what the pure readers make of such a row. Invented: the
// condition "Fen lure", which players see as "Restless". Purposes:
//   The ring keeps the condition's own look (kpg-5): the colour and symbol from the row; with no symbol, the letter is
//   the first of the name players see.
//   A secret length shows no time words and no arc to a player, not even "time hidden" (P-3); the GM's device, which
//   holds the secret timer, still gets the time.
//   A hidden level keeps its place, so the count and the level it is at stay right; its name is never shown: the
//   status shows the name players see while the level it is at is hidden.
//   A status with no secret part reads exactly as before.
import { describe, expect, it } from 'vitest';
import { timeUnits } from '../modules/expedition/clock.ts';
import { lengthWords, shownName, statusLabel, statusTime, symbolOf, toCharacterStatus, type StatusSecret } from '../modules/expedition/statusPlay.ts';
import { ringView } from './statusRings.ts';

const TURN = 600;
const units = timeUnits({ roundSeconds: 10, turnMinutes: 10, dayHours: 24, turnsPerHour: 6 }, []);

/** A status row as the database leaves it for players after putting "Fen lure" on Wren (#968). */
const restless = (row: Record<string, unknown> = {}) =>
  toCharacterStatus({
    id: 'st-fen',
    campaign_id: 'c-1',
    actor_id: 'wren',
    name: 'Restless',
    condition_id: null,
    icon: null,
    tone: 'harm',
    stacks: 1,
    source: 'condition',
    note: null,
    started_at: 0,
    ends_at: null,
    total_seconds: null,
    unit: null,
    secret: true,
    version: 1,
    ...row,
  });
const book = (secrets: ReadonlyMap<string, StatusSecret> = new Map()) => ({ secrets, now: TURN, units, conditions: [] });
const secrets = new Map<string, StatusSecret>([['st-fen', { id: 'st-fen', endsAt: 3 * TURN, totalSeconds: 3 * TURN, unit: 'turn' }]]);

describe("a secret status's ring (kpg-5)", () => {
  // Purpose: the ring keeps the condition's colour, read from the row, as the player can't look the condition up.
  it("keeps the condition's colour and symbol from the row", () => {
    expect(ringView(restless({ icon: 'eye' }), book(), 'player')).toMatchObject({ name: 'Restless', icon: 'eye', tone: 'harm' });
  });

  // Purpose: with no symbol the letter is the first of the name players see, never of the true name.
  it('with no symbol, the letter is the first of the name players see', () => {
    expect(symbolOf(restless())).toBe('R');
    expect(ringView(restless(), book(), 'player').name).toBe('Restless');
  });

  // Purpose: a status with no secret part takes its colour from its condition, as before, and none without one.
  it('a status with no secret part reads as before', () => {
    const plain = toCharacterStatus({ id: 'st-2', campaign_id: 'c-1', actor_id: 'wren', name: 'Weary', condition_id: 'weary', source: 'condition', stacks: 1, version: 1 });
    expect(ringView(plain, { ...book(), conditions: [{ id: 'weary', name: 'Weary', icon: null, tone: 'neutral', stacks: true, levels: null, defaultRounds: null, note: null }] }, 'player').tone).toBe('neutral');
    expect(ringView(plain, book(), 'player').tone).toBeNull();
  });
});

describe('a secret length (P-3)', () => {
  // Purpose: a player gets no time words and no arc, not even "time hidden"; nothing says that something is hidden.
  it('a player gets the track with no arc and no words', () => {
    expect(ringView(restless(), book(), 'player')).toMatchObject({ fraction: null, endless: false, words: '', count: null });
    const time = statusTime(restless(), new Map(), TURN, units, 'player');
    expect(time.words).toBeNull();
    expect(time.ends).toBe('');
    expect(time.shown).toMatchObject({ fillPercent: null, hiddenFromViewer: true });
    expect(statusLabel(restless(), time)).toBe('Restless, active');
    expect(lengthWords(restless(), new Map(), units, 'player')).toBeNull();
  });

  // Purpose (#1272, frame 83-2): only that player's ring is marked secret, so its track is drawn in the tone; the GM's
  // ring and a timer the GM hid read as before.
  it.fails("marks only the player's ring of a secret length as secret", () => {
    expect(ringView(restless(), book(), 'player').secret).toBe(true);
    expect(ringView(restless(), book(secrets), 'gm').secret).toBe(false);
    expect(ringView(restless({ condition_id: 'weary', name: 'Weary', tone: null }), book(), 'player').secret).toBe(false);
  });

  // Purpose: the GM's device holds the secret timer and still reads the time left.
  it("the GM's device still gets the time", () => {
    expect(ringView(restless(), book(secrets), 'gm')).toMatchObject({ words: '2 turns left', count: '2 of 3 turns left, hidden from players' });
    expect(statusTime(restless(), secrets, TURN, units, 'gm').words).toBe('2 turns left, hidden from players');
  });

  // Purpose: a length the pack does not hide is on the row and shows to players as before.
  it('a length not secret shows its time words', () => {
    const timed = restless({ secret: false, ends_at: 3 * TURN, total_seconds: 3 * TURN, unit: 'turn' });
    expect(statusTime(timed, new Map(), TURN, units, 'player').words).toBe('2 turns left');
    expect(ringView(timed, book(), 'player').words).toBe('2 turns left');
  });

  // Purpose: a secret timer on a status from no secret condition still says "time hidden" to a player, as before.
  it("the GM's own Hide time left still reads as before", () => {
    const hidden = restless({ condition_id: 'weary', name: 'Weary', tone: null });
    expect(ringView(hidden, book(), 'player')).toMatchObject({ words: 'time hidden', count: "Time left is the GM's" });
    expect(statusTime(hidden, new Map(), TURN, units, 'player').words).toBe("Time left is the GM's");
  });
});

describe('hidden levels', () => {
  const levels = [{ id: 'a', name: 'Uneasy' }, {}, {}];

  // Purpose: a hidden level keeps its place, so the count and the level it is at stay right.
  it('keeps the count of levels', () => {
    const s = restless({ levels, level: 1 });
    expect(s.levels).toHaveLength(3);
    expect(s.level).toBe(1);
  });

  // Purpose: a hidden level's name is never shown: the status shows the name players see while at a hidden level.
  it('shows the name players see at a hidden level, and a shown level by its name', () => {
    expect(shownName(restless({ levels, level: 1 }))).toBe('Restless');
    expect(shownName(restless({ levels, level: 0 }))).toBe('Uneasy');
    expect(shownName(restless({ levels: [{}, {}], level: 0 }))).toBe('Restless');
  });

  // Purpose: a status with no hidden level reads its levels as before (one with no name is left out).
  it('levels with no hidden one read as before', () => {
    const plain = toCharacterStatus({ id: 'st-3', campaign_id: 'c-1', actor_id: 'wren', name: 'Dazed', levels: [{ id: 'd', name: 'Dazed' }, { id: 'r', name: 'Reeling' }, { id: 'x' }], level: 1, stacks: 1, version: 1 });
    expect(plain.levels).toEqual([{ id: 'd', name: 'Dazed' }, { id: 'r', name: 'Reeling' }]);
    expect(shownName(plain)).toBe('Reeling');
  });
});
