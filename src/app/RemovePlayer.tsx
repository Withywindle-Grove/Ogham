// "Remove Sam?" (#2453; the pictures remove-player-1-tablet and remove-player-2-no-character, approved by Francis
// 2026-12-29): the pop-up that "Remove player" opens from the ⋯ of a player's row on the GM's Players page. It says what
// happens, asks about the open invite link, and removes; the toast's Undo brings the player back (member.remove).
import { useState } from 'react';
import { removePlayer } from '../core/campaignCommands.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Player } from '../core/gmCampaign.ts';
import { listWords } from '../core/nameWords.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { Dialog, ScenePopUpScope } from '../ui/Dialog.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { Switch } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { registry } from './services.ts';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';
import './RemovePlayer.css';

/** What becomes of their characters: "Wren stays in the party and becomes yours."; null with none in the party. */
export function staysWords(player: Player): string | null {
  const names = player.characters.filter((c) => c.approval === 'approved' && !c.archived).map((c) => c.name);
  if (names.length === 0) return null;
  return `${listWords(names)} ${names.length > 1 ? 'stay in the party and become yours' : 'stays in the party and becomes yours'}.`;
}

export function RemovePlayer({
  db,
  user,
  campaignId,
  player,
  linkOpen,
  onChanged,
  onClose,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  player: Player;
  /** An invite link is open, or the page could not read them: the toggle shows. It closes every open link. */
  linkOpen: boolean;
  /** After the removal or its Undo: the page reads again. */
  onChanged: () => void;
  onClose: () => void;
}) {
  const [closeLinks, setCloseLinks] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const show = useToast();
  const stays = staysWords(player);

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError(null);
    // With no link open there is no toggle, and the removal still counts as one that closes the links: an earlier
    // removal's Undo then opens no old link again while this one stands.
    const result = await runCommand(registry, db, user, removePlayer, { campaignId, userId: player.userId, closeLinks: !linkOpen || closeLinks });
    setBusy(false);
    // The pop-up stays open, with why.
    if (!result.ok) return setError(result.message);
    const undo = async () => {
      const why = whyNotUndone(await undoAnswered((on) => undoLatest(registry, db, user, campaignId, removePlayer.name, on), answeredRow(result)));
      if (why) show({ text: why, error: true });
      onChanged();
    };
    onClose();
    onChanged();
    show({ text: `${player.name} was removed.`, onUndo: () => void undo() });
  }

  return (
    // The Scene's larger space inside: the built picture Francis approved (2026-12-29).
    <ScenePopUpScope.Provider value>
      <Dialog label={`Remove ${player.name}?`} noClose onClose={onClose}>
        <div className="remove-player">
          <p>{player.name} can no longer open this campaign.</p>
          {stays && <p>{stays}</p>}
          {linkOpen && (
            <div className="remove-player__link">
              <Switch label="Deactivate the invite link" on={closeLinks} onChange={setCloseLinks} />
              <p className="remove-player__why">While the link is open, {player.name} can join again.</p>
            </div>
          )}
          {error && <ErrorLine>{error}</ErrorLine>}
        </div>
        <div className="dialog__actions">
          <button type="button" className="button-secondary" aria-busy={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="button-primary" aria-busy={busy} onClick={() => void remove()}>
            {busy ? 'Working…' : 'Remove player'}
          </button>
        </div>
      </Dialog>
    </ScenePopUpScope.Provider>
  );
}
