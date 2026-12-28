// What the Player screen hands its Player and Pack tabs from the campaign store (perf P4, P5).
import type { SheetCharacter } from '../core/characterSheet.ts';
import type { CharacterPlay } from '../modules/characters/playState.ts';
import type { InventoryLine, NamedCarrier } from '../modules/inventory/inventory.ts';
import type { Coins } from '../modules/inventory/purse.ts';
import type { TreasureSwitch } from '../modules/inventory/treasureSwitch.ts';
import type { PackFinds } from './packFinds.ts';

/**
 * What the equip checks read of a character's sheet: the sheet (`loadCharacterSheet`), or a character of a player's own
 * screen (`MyCharacter`, from the campaign store's host, perf P3f), which carries the same six from the same row.
 */
export type EquipSheet = Pick<SheetCharacter, 'name' | 'level' | 'fields' | 'creation' | 'classRef' | 'raceRef'>;

/** At hand's reads from the campaign store (perf P4), and the whole Pack tab's (perf P5): read by `useLeftPack`, `PackPage` and `PartyStash`. */
export interface StoredPack {
  /** Stands for the store's answer (the Scene's time): what stays outside the store is read again with it, not with the lines (#2318). */
  answer?: unknown;
  lines: readonly InventoryLine[];
  carriers: readonly NamedCarrier[];
  treasure: ReadonlyMap<string, TreasureSwitch>;
  /** The character's sheet (the Player tab's, or the screen's character, P3f) and play row, for the equip checks. */
  equip: { play: CharacterPlay; sheet: EquipSheet | null };
  /** Reads the store again (after a change made here). */
  retry: () => void;
  /** The store's read was refused, or has not answered yet: the pack's error. */
  failed?: true;
  /** The whole Pack tab only (perf P5, #729): its own parts and what the Scene's read holds for it. Left out on At hand. */
  pack?: StoredPackTab;
}

/** The whole Pack tab's reads from the campaign store (perf P5, #729), beside `StoredPack`'s. */
export interface StoredPackTab {
  /** loadPurse: each character's coin the reader may read. */
  purses: ReadonlyMap<string, Coins>;
  /** loadStashCoin: each stash's coin, by its place. */
  stashCoins: ReadonlyMap<string, Coins>;
  /** What is new on the character's Pack (the Player screen's one read of it, K19b); null when none is read. */
  finds: PackFinds | null;
  /** "Got it" was written: empties the entries at once (the Player screen's, so its count goes too). */
  findsSeen: () => void;
  /** The party stash's screen: the campaign's clock now and its GMs (its history's own read is the log's, pa-9). */
  stash: { now: number; gmUserIds: ReadonlySet<string> };
}
