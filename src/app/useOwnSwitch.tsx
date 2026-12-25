// A player's own request to play another of their characters (PLT12, #1847; ptb-26): the one that waits, Take back, and
// a toast once it no longer waits. The request's row alone says how it ended, so the device remembers which one it saw
// waiting: an answer that came while the app was closed is told on the next opening. Read when the campaign opens and
// after a log line about a request, never on a tap of the Scene.
import { useCallback, useEffect, useRef } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { loadCharacterSwitches, takeBackCharacterSwitch, type CharacterSwitch } from '../modules/characters/characterSwitch.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { useSwitchesVersion } from './campaignLog.tsx';
import { useLiveRead } from './liveRead.ts';
import { registry } from './services.ts';
import { switchEndedWords } from './switchWords.ts';

const keyOf = (userId: string, campaignId: string) => `grimoire.switchAsked:${userId}:${campaignId}`;

function readAsked(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function keepAsked(key: string, id: string | null) {
  try {
    if (id) localStorage.setItem(key, id);
    else localStorage.removeItem(key);
  } catch {
    // Not kept (private browsing): it is remembered until the page is left.
  }
}

const asRead = (found: CharacterSwitch[]) => found;

/** `on`: a player's own screen, never the GM's. `characters`: the player's own, null until they are read. */
export function useOwnSwitch({ db, user, campaignId, on, characters }: { db: Db; user: CurrentUser; campaignId: string; on: boolean; characters: readonly MyCharacter[] | null }): {
  waiting: CharacterSwitch | null;
  /** Reads now, after this device's own ask. */
  read: () => void;
  /** Answers why it was refused, or null. */
  takeBack: () => Promise<string | null>;
} {
  const load = useCallback(() => loadCharacterSwitches(db, campaignId), [db, campaignId]);
  const { value, read, tap } = useLiveRead({ load, hold: asRead, active: on, version: useSwitchesVersion() });
  const waiting = value?.find((s) => s.status === 'waiting') ?? null;
  const show = useToast();
  const key = keyOf(user.id, campaignId);
  const seen = useRef<{ key: string; id: string | null } | null>(null);

  useEffect(() => {
    if (!value || !characters) return;
    const last = seen.current?.key === key ? seen.current.id : readAsked(key);
    const now = waiting?.id ?? null;
    seen.current = { key, id: now };
    if (last === now) return;
    keepAsked(key, now);
    const ended = value.find((s) => s.id === last);
    if (!ended) return;
    const nameOf = (id: string | undefined) => characters.find((c) => c.id === id)?.name ?? null;
    const words = switchEndedWords(ended, nameOf(ended.actorId), characters.find((c) => c.active)?.name ?? null);
    if (words) show({ text: words });
  }, [value, waiting, characters, key, show]);

  const takeBack = async () => {
    if (!waiting) return null;
    return tap(
      (all) => all.map((s) => (s.id === waiting.id ? { ...s, status: 'takenBack' } : s)),
      () => runCommand(registry, db, user, takeBackCharacterSwitch, { request: waiting }),
    );
  };
  return { waiting, read, takeBack };
}
