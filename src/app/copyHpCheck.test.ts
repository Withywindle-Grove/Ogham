// ⚑ 1 of #886 (Francis, 12 Dec: "Send it back if it changed"): a tap with no version made on the device copy is checked
// against the fresh answers with the real mapping (src/app/storePredictions.ts) before it is sent. `movedUnder`
// (src/core/storeCopy.ts) says whether a value the tap changes moved since the copy. The review of 12 Dec found a check
// by Undo wrong for relative taps (a spend) and blind to taps with no Undo (a use marked): these hold each case.
// Invented names only.
import { describe, expect, it } from 'vitest';
import type { SheetCharacter } from '../core/characterSheet.ts';
import type { StoreChange } from '../core/commandQueue.ts';
import { movedUnder } from '../core/storeCopy.ts';
import { setHp } from '../modules/characters/hp.ts';
import type { PlayersScene } from '../modules/expedition/sceneForPlayers.ts';
import type { PlayerTab } from './playerTabForPlayers.ts';
import { PACK_SLICE, PLAYER_TAB_SLICE, SCENE_SLICE, storeMapping } from './storePredictions.ts';

const CAMPAIGN = 'camp-eel';
const finds = () => null;
const scene = (characters: Record<string, unknown>[], note = 'the jetty', usesSpent: Record<string, number> = {}): PlayersScene =>
  ({ note, shared: { host: { characters }, finds, play: new Map([['wren', { usesSpent }]]) } }) as unknown as PlayersScene;
const tab = (hpCurrent: number): PlayerTab => ({ sheets: new Map([['wren', { id: 'wren', hpCurrent, bonusHp: null } as unknown as SheetCharacter]]), changes: () => [] }) as unknown as PlayerTab;
const pack = (wren: Record<string, number>, tam: Record<string, number> = { herons: 4 }) => ({ purses: new Map([['wren', wren], ['tam', tam]]) });
const hpTap = setHp.change!({ character: { id: 'wren', campaignId: CAMPAIGN } as never, hpCurrent: 10 })!;
const tap = (kind: string, payload: unknown): StoreChange => ({ campaignId: CAMPAIGN, kind, values: [], payload });
const moved = (change: StoreChange, copy: Map<string, unknown>, fresh: Map<string, unknown>) => movedUnder(storeMapping.slices(change), copy, fresh);

describe('a hit point tap made on the device copy', () => {
  it('counts as unchanged when the fresh hit points are as the copy held them, though the rest of the slice moved', () => {
    // Purpose: only Wren's hit points decide; Tam's change and the Scene's other parts do not send the tap back.
    const copy = new Map<string, unknown>([[SCENE_SLICE, scene([{ id: 'wren', hp_current: 11 }, { id: 'tam', hp_current: 9 }])], [PLAYER_TAB_SLICE, tab(11)]]);
    const fresh = new Map<string, unknown>([[SCENE_SLICE, scene([{ id: 'wren', hp_current: 11 }, { id: 'tam', hp_current: 4 }], 'the ford')], [PLAYER_TAB_SLICE, tab(11)]]);
    expect(moved(hpTap, copy, fresh)).toBe(false);
  });

  it('counts as changed when the GM dealt damage since the copy (11 on the copy, 7 now)', () => {
    // Purpose: the tap of 10 must not overwrite the 7: it goes back instead.
    const copy = new Map<string, unknown>([[SCENE_SLICE, scene([{ id: 'wren', hp_current: 11 }])], [PLAYER_TAB_SLICE, tab(11)]]);
    expect(moved(hpTap, copy, new Map([[SCENE_SLICE, scene([{ id: 'wren', hp_current: 7 }])]]))).toBe(true);
    expect(moved(hpTap, copy, new Map([[PLAYER_TAB_SLICE, tab(7)]]))).toBe(true);
  });

  it('counts as unchanged when no slice it shows on came from the copy', () => {
    // Purpose: a slice already fresh at the tap needs no check (nothing to compare).
    expect(moved(hpTap, new Map(), new Map([[SCENE_SLICE, scene([{ id: 'wren', hp_current: 7 }])]]))).toBe(false);
  });
});

describe('a spend made on the device copy (relative: it takes coins from what the purse holds)', () => {
  const spend = tap('purse.spend', { actorId: 'wren', coins: { herons: 5 } });

  it('is sent when nothing changed since the copy', () => {
    // Purpose: review finding 2: the check by Undo sent every spend back, though nothing had changed.
    const copy = new Map<string, unknown>([[PACK_SLICE, pack({ herons: 30 })]]);
    expect(moved(spend, copy, new Map([[PACK_SLICE, pack({ herons: 30 })]]))).toBe(false);
  });

  it('is sent when only another purse moved', () => {
    // Purpose: Tam's purse is not a value the spend changes.
    const copy = new Map<string, unknown>([[PACK_SLICE, pack({ herons: 30 })]]);
    expect(moved(spend, copy, new Map([[PACK_SLICE, pack({ herons: 30 }, { herons: 9 })]]))).toBe(false);
  });

  it('goes back when the same coin moved since the copy', () => {
    // Purpose: what the player saw is no longer the purse: they see the latest and tap again.
    const copy = new Map<string, unknown>([[PACK_SLICE, pack({ herons: 30 })]]);
    expect(moved(spend, copy, new Map([[PACK_SLICE, pack({ herons: 12 })]]))).toBe(true);
  });
});

describe('rows of a list, matched by id', () => {
  const rows = (...ids: string[]) => ({ lines: ids.map((id) => ({ id, count: 1 })) });
  const countTap = (id: string) => [{ screen: 'list', apply: (value: unknown) => ({ lines: (value as ReturnType<typeof rows>).lines.map((l) => (l.id === id ? { ...l, count: 0 } : l)) }) }];

  it('sends a tap on one row when only another row was added since the copy', () => {
    // Purpose: second review of 12 Dec, nit a: a new row elsewhere is not a change to the tapped row.
    expect(movedUnder(countTap('reeds'), new Map([['list', rows('reeds')]]), new Map([['list', rows('rope', 'reeds')]]))).toBe(false);
  });

  it('sends back a tap on a row taken away since the copy', () => {
    // Purpose: the row the tap changes is gone: that is a change to it.
    expect(movedUnder(countTap('reeds'), new Map([['list', rows('reeds', 'rope')]]), new Map([['list', rows('rope')]]))).toBe(true);
  });
});

describe('a use marked on the device copy (no Undo shown at once)', () => {
  const use = tap('character.useAbility', { characterId: 'wren', ability: 'Lantern call', spent: 2 });

  it('goes back when a rest reset the count since the copy (1 on the copy, 0 now)', () => {
    // Purpose: review finding 3: the tap sends a count (2), which would overwrite the rest; a check by Undo missed it.
    const copy = new Map<string, unknown>([[SCENE_SLICE, scene([], 'the jetty', { 'Lantern call': 1 })]]);
    expect(moved(use, copy, new Map([[SCENE_SLICE, scene([], 'the jetty', {})]]))).toBe(true);
  });

  it('is sent when the count is as the copy held it', () => {
    // Purpose: the rest of the Scene moving does not send it back.
    const copy = new Map<string, unknown>([[SCENE_SLICE, scene([], 'the jetty', { 'Lantern call': 1 })]]);
    expect(moved(use, copy, new Map([[SCENE_SLICE, scene([], 'the ford', { 'Lantern call': 1 })]]))).toBe(false);
  });
});
