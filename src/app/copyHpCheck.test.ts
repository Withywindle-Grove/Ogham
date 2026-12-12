// ⚑ 1 of #886 (Francis, 12 Dec: "Send it back if it changed"): a hit point tap made on the device copy is checked
// against the fresh answers with the real mapping (src/app/storePredictions.ts) before it is sent. `changedUnder`
// (src/core/storeCopy.ts) says whether the tap's own values moved since the copy. Invented names only.
import { describe, expect, it } from 'vitest';
import type { SheetCharacter } from '../core/characterSheet.ts';
import { changedUnder } from '../core/storeCopy.ts';
import { setHp } from '../modules/characters/hp.ts';
import type { PlayersScene } from '../modules/expedition/sceneForPlayers.ts';
import type { PlayerTab } from './playerTabForPlayers.ts';
import { PLAYER_TAB_SLICE, SCENE_SLICE, storeMapping } from './storePredictions.ts';

const CAMPAIGN = 'camp-eel';
const finds = () => null;
const scene = (characters: Record<string, unknown>[], note = 'the jetty'): PlayersScene => ({ note, shared: { host: { characters }, finds } }) as unknown as PlayersScene;
const tab = (hpCurrent: number): PlayerTab => ({ sheets: new Map([['wren', { id: 'wren', hpCurrent, bonusHp: null } as unknown as SheetCharacter]]), changes: () => [] }) as unknown as PlayerTab;
const change = setHp.change!({ character: { id: 'wren', campaignId: CAMPAIGN } as never, hpCurrent: 10 })!;

describe('a hit point tap made on the device copy', () => {
  it('counts as unchanged when the fresh hit points are as the copy held them, though the rest of the slice moved', () => {
    // Purpose: only Wren's hit points decide; Tam's change and the Scene's other parts do not send the tap back.
    const was = new Map<string, unknown>([[SCENE_SLICE, scene([{ id: 'wren', hp_current: 11 }, { id: 'tam', hp_current: 9 }])], [PLAYER_TAB_SLICE, tab(11)]]);
    const fresh = new Map<string, unknown>([[SCENE_SLICE, scene([{ id: 'wren', hp_current: 11 }, { id: 'tam', hp_current: 4 }], 'the ford')], [PLAYER_TAB_SLICE, tab(11)]]);
    expect(changedUnder(storeMapping, change, was, fresh)).toBe(false);
  });

  it('counts as changed when the GM dealt damage since the copy (11 on the copy, 7 now)', () => {
    // Purpose: the tap of 10 must not overwrite the 7: it goes back instead.
    const was = new Map<string, unknown>([[SCENE_SLICE, scene([{ id: 'wren', hp_current: 11 }])], [PLAYER_TAB_SLICE, tab(11)]]);
    expect(changedUnder(storeMapping, change, was, new Map([[SCENE_SLICE, scene([{ id: 'wren', hp_current: 7 }])]]))).toBe(true);
    expect(changedUnder(storeMapping, change, was, new Map([[PLAYER_TAB_SLICE, tab(7)]]))).toBe(true);
  });

  it('counts as unchanged when no slice it shows on came from the copy', () => {
    // Purpose: a slice already fresh at the tap needs no check (nothing to compare).
    const was = new Map<string, unknown>([[SCENE_SLICE, scene([{ id: 'wren', hp_current: 11 }])]]);
    expect(changedUnder(storeMapping, change, was, new Map())).toBe(false);
  });
});
