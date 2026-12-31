// The GM's note on a player who asks to play another character during an adventure (PLT12, #1847; page 99, 99-G4 and, on a
// phone, 99-H2, approved 2026-12-22): one tile a request among the GM's notices, with Yes and No beside the words, on a
// phone under them, and no ✕: it goes with the answer, or when its player takes it back or the expedition ends. Both
// answers have Undo in the toast, and both are plain: a choice between two answers has no main button (std-26; Francis,
// 2026-12-30). No other player reads a request (hard rule 5: the database's own rule).
import { useCallback } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Player } from '../core/gmCampaign.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { approveCharacterSwitch, loadCharacterSwitches, refuseCharacterSwitch, type CharacterSwitch } from '../modules/characters/characterSwitch.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { useSwitchesVersion } from './campaignLog.tsx';
import { GmNoticeSource, type GmNotice } from './gmNotices.tsx';
import { useLiveRead } from './liveRead.ts';
import { registry } from './services.ts';
import { switchAnsweredWords, switchAskedWords, type Asker } from './switchWords.ts';
import { whyNotUndone } from './undoWords.ts';
import { usePhone } from './useWide.ts';
import './GmSwitchNotes.css';

const asRead = (found: CharacterSwitch[]) => found;

/** `active`: the GM's Scene shows. `players`: null until they are read, and until then no note shows. */
export function GmSwitchNotes({ db, user, campaignId, active, players }: { db: Db; user: CurrentUser; campaignId: string; active: boolean; players: readonly Player[] | null }) {
  const load = useCallback(() => loadCharacterSwitches(db, campaignId, { waiting: true }), [db, campaignId]);
  const requests = useLiveRead({ load, hold: asRead, active, version: useSwitchesVersion() });
  const phone = usePhone();
  const show = useToast();
  if (!players) return null;

  /** The tile goes at once; refused, it is back (or gone, if it was over) and a toast says why. */
  const answer = async (request: CharacterSwitch, yes: boolean, who: Asker, asked: string | null) => {
    const refused = await requests.tap(
      (now) => now.filter((r) => r.id !== request.id),
      async () => {
        const command = yes ? approveCharacterSwitch : refuseCharacterSwitch;
        const answered = await runCommand(registry, db, user, command, { request });
        const on = answered.ok ? answered.target : null;
        if (answered.ok) {
          show({
            text: switchAnsweredWords(yes, who, asked),
            // The expedition ended just before the Yes: the switch is that change's, and so is its Undo.
            ...(on && answered.value.status !== 'switched'
              ? {
                  onUndo: () =>
                    void undoLatest(registry, db, user, campaignId, command.name, on).then((undone) => {
                      const why = whyNotUndone(undone);
                      if (why) show({ text: why, error: true });
                      requests.read();
                    }),
                }
              : {}),
          });
        }
        return answered;
      },
    );
    if (refused !== null) show({ text: refused, error: true });
  };

  const notices = (requests.value ?? []).map((request): GmNotice => {
    const player = players.find((p) => p.userId === request.playerUserId);
    const who = { player: player?.name ?? 'A player', playing: player?.characters.find((c) => c.active)?.name ?? null };
    const asked = player?.characters.find((c) => c.id === request.actorId)?.name ?? null;
    const words = switchAskedWords(who, asked);
    return {
      id: request.id,
      icon: 'players',
      words,
      onTap: null,
      [phone ? 'below' : 'side']: (
        <div className="switch-note__answers">
          <button type="button" className="button-secondary" aria-label={`Yes: ${words}`} onClick={() => void answer(request, true, who, asked)}>
            Yes
          </button>
          <button type="button" className="button-secondary" aria-label={`No: ${words}`} onClick={() => void answer(request, false, who, asked)}>
            No
          </button>
        </div>
      ),
    };
  });
  return <GmNoticeSource source="switch" notices={notices} />;
}
