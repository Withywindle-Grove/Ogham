// A player's own character for the printed sheet with no connection (PRS5 of docs/specs/print-sheets.md): the same parts
// as `loadPrintReads` (printedCharacter.ts), from what this device keeps. The character, its things, its coin and its
// light come from the campaign store's copy, which is what the Player and Pack tabs show then; the setting from the
// pack's copy. Notes about the character are in neither copy, so a print keeps them (`keepPrintedNotes`).
// The GM's device has no such copy of a character, so nothing is found there.
import type { Db } from '../core/supabase.ts';
import { readPlay } from '../modules/characters/playState.ts';
import { readSceneForPlayers } from '../modules/expedition/sceneForPlayers.ts';
import { encumbranceModeOf } from '../core/campaignSettings.ts';
import { loadCampaignPacksAndEntries } from './campaignSetting.ts';
import { deviceCopy, readStoredCampaign } from './packCache.ts';
import { readPlayerTabForPlayers } from './playerTabForPlayers.ts';
import type { PrintReads } from './printedCharacter.ts';
import { PACK_SLICE, PLAYER_TAB_SLICE, SCENE_SLICE } from './storeSlices.ts';

const notesSlice = (characterId: string) => `printed_notes:${characterId}`;

/** Keeps the notes that a print read, beside the campaign's copy and under its rules. Not waited for. */
export function keepPrintedNotes(userId: string, { character: { id, campaignId, ownerUserId }, notes }: Pick<PrintReads, 'character' | 'notes'>): void {
  if (ownerUserId === userId) void deviceCopy.write({ userId, campaignId, slice: notesSlice(id), value: notes, tick: 0, savedAt: new Date().toISOString() });
}

/** What this device keeps of the character, or null when a part of it is not here. */
export async function printReadsFromDevice(db: Db, userId: string, campaignId: string, characterId: string): Promise<PrintReads | null> {
  const [slices, stored, rules] = await Promise.all([deviceCopy.read(userId, campaignId), readStoredCampaign(userId, campaignId), loadCampaignPacksAndEntries(db, userId, campaignId)]);
  const kept = (slice: string) => slices.find((copy) => copy.slice === slice)?.value;
  const shared = readSceneForPlayers.fromKept(kept(SCENE_SLICE), campaignId);
  const tab = readPlayerTabForPlayers.fromKept(kept(PLAYER_TAB_SLICE));
  const pack = kept(PACK_SLICE);
  const notes = kept(notesSlice(characterId));
  const character = tab?.sheets.get(characterId);
  const { inventory, play, lights } = shared?.shared ?? {};
  if (!tab || !character || !inventory || !play || !lights || !shared?.time || !stored?.settings || !rules || !Array.isArray(notes)) return null;
  // The Pack tab's slice is kept as its value, with its maps (packForPlayers.ts): only the purses are read here.
  const purses: unknown = typeof pack === 'object' && pack !== null && 'purses' in pack ? pack.purses : null;
  if (!(purses instanceof Map)) return null;
  return {
    character,
    fieldDefs: tab.fields,
    company: tab.companies.find(({ id }) => id === character.companyId)?.name ?? '',
    rules,
    // The database sent this device only the items that its person may read.
    knownItems: new Set(rules.entries.flatMap(({ kind, packEntryId }) => (kind === 'item' ? [packEntryId] : []))),
    asPlayer: tab.role === 'player',
    settings: stored.settings,
    play: play.get(characterId) ?? readPlay(null),
    lines: inventory.lines,
    mode: encumbranceModeOf(stored.settings),
    treasureSwitch: tab.treasure.get(characterId) ?? null,
    purse: purses.get(characterId) ?? null,
    light: lights.find(({ actorId }) => actorId === characterId) ?? null,
    clock: shared.time.scene.clock?.seconds ?? 0,
    notes: notes.map(String),
  };
}
