// The GM's turn tile in a dungeon mode (DT1 of docs/specs/dungeon-turn.md; #946; frames 82-1 and 82-12 of
// december/82, approved 2026-12-10): "Dungeon, turn 14" (a comma for the drawn middle dot, words rule 11) over "100 ft a turn", the group's slowest member with a speed
// through the pack's `perStep` formula (turnDistance.ts), and the "Familiar ground" switch, which marks this turn
// familiar (`turn.setFamiliar`, logged, with Undo) so the pack's familiar formula applies; the clock moving on clears the
// mark in the database, and the tile reads it again when the turn changes (`turnAt`). The `dungeon-maps` spec changes
// the figure to "<left> of <distance> ft left" (DM4, #957; 82-1, 82-12): the group's feet walked this turn on the big
// map (`turnFeet`), read again with the log; while they can't be read, "100 ft a turn" as before. Only the GM's: the
// players' turn tile is unchanged (DT1).
// The mark is not live (`turn_states` is in no realtime publication): another GM device reads it on its next read.
// The GM's place page in a dungeon (#952, DT6) places it, beside the encounter check.
import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadGridMoves } from '../modules/expedition/bigMap.ts';
import { leftFigure } from '../modules/expedition/bigMapWords.ts';
import { setTurnFamiliar } from '../modules/expedition/dungeonTurn.ts';
import { turnFeet } from '../modules/expedition/gridFeet.ts';
import type { PerStepMovement } from '../modules/expedition/modes.ts';
import type { Traveller } from '../modules/expedition/travel.ts';
import { TURN_DISTANCE_WORDS, turnDistance, type TurnDistance } from '../modules/expedition/turnDistance.ts';
import { loadTurnFamiliar } from '../modules/expedition/turnFamiliar.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { InfoButton, Switch } from '../ui/parts.tsx';
import { Tile } from '../ui/TileGrid.tsx';
import { useLogVersion, useVersionOf } from './campaignLog.tsx';
import { registry } from './services.ts';
import { usePartRefusal } from './refusal.tsx';
import { useTapGlow } from './tapGlow.ts';
import './GmTurnTile.css';

export const TURN_TILE_WORDS = {
  familiar: 'Familiar ground',
  on: 'Familiar ground this turn',
  off: 'Familiar ground off',
  setSpeed: 'Set a speed on a character.',
  notRead: "The familiar mark didn't load.",
  /** The ⓘ's words (#1133 B, G10): the pack has no rule text for it, so the app says what the switch does ("pack" never on screen, voice rule 3). */
  about: (figure: string | null) => `When the party knows the way, it moves at the faster pace this turn${figure ? `: ${figure}` : ''}. Next turn clears it.`,
} as const;

/** "Dungeon, turn 14": a comma for the drawn middle dot (words rule 11); the mode's name alone where it has no count. */
export function turnLabel(modeName: string, step: string | null): string {
  return step ? `${modeName}, ${step}` : modeName;
}

/** "100 ft a turn", or null where there is no figure. */
export function distanceFigure(distance: TurnDistance | null): string | null {
  return distance?.kind === 'figure' ? `${distance.distance} ${distance.unit} a turn` : null;
}

/** The words under the label where there is no figure: what is missing and how to fix it, or the pack's own words. */
export function distanceWords(distance: TurnDistance | null): string | null {
  if (distance?.kind !== 'none') return null;
  return distance.words === TURN_DISTANCE_WORDS.noSpeed ? `${distance.words}. ${TURN_TILE_WORDS.setSpeed}` : distance.words;
}

/**
 * The tile as drawn: the label, the turn's distance (familiar or not), and the switch where the pack gives a familiar
 * formula. `familiar` null: the mark couldn't be read (the switch still works, and says so under it).
 */
export function TurnTileView({
  label,
  perStep,
  members,
  familiar,
  onFamiliar,
  spent = null,
  cols = 2,
  familiarClass = 'gm-turn__familiar',
  onClickCapture,
}: {
  label: string;
  perStep: PerStepMovement;
  members: readonly Traveller[];
  familiar: boolean | null;
  onFamiliar: (on: boolean) => void;
  /** The group's feet walked this turn on the big map; null: not read, the turn's distance alone. */
  spent?: number | null;
  cols?: 1 | 2 | 3 | 4;
  /** The switch's row's class: with the reveal glow once just after a switch (92-6), in place of a toast. */
  familiarClass?: string;
  /** Hears the tapped switch, for its refusal's pop-up (`usePartRefusal`). */
  onClickCapture?: (event: SyntheticEvent) => void;
}) {
  const [about, setAbout] = useState(false);
  const distance = turnDistance(perStep, members, familiar === true);
  const figure =
    distance?.kind === 'figure' && spent !== null ? leftFigure(spent, distance.distance, distance.unit) : distanceFigure(distance);
  const words = distanceWords(distance);
  return (
    <Tile cols={cols} phone="full" label={label} figure={figure ?? undefined} line={words ?? undefined} className="gm-turn">
      {perStep.familiarFormula !== null && (
        <div className={familiarClass} onClickCapture={onClickCapture}>
          {/* #1133 B, G10 (Francis, 2026-12-17): the pack holds no rule text for familiar ground to link to, so an ⓘ
              beside the switch says what it does. */}
          <span className="gm-turn__familiar-row">
            <Switch label={TURN_TILE_WORDS.familiar} on={familiar === true} onChange={onFamiliar} />
            <InfoButton label={TURN_TILE_WORDS.familiar} onOpen={() => setAbout(true)} />
          </span>
          {familiar === null && <span className="tile__line">{TURN_TILE_WORDS.notRead}</span>}
        </div>
      )}
      {about && (
        <Dialog label={TURN_TILE_WORDS.familiar} onClose={() => setAbout(false)}>
          <p>{TURN_TILE_WORDS.about(distanceFigure(turnDistance(perStep, members, true)))}</p>
        </Dialog>
      )}
    </Tile>
  );
}

/**
 * The GM's turn tile for one group. `step` is the mode's count as the time strip writes it ("turn 14"); `turnAt` the
 * clock's seconds, so a new turn (Next turn here or elsewhere) reads the mark again; `members` the group's characters
 * in play with their speeds.
 */
export function GmTurnTile({
  db,
  user,
  campaignId,
  group,
  modeName,
  step,
  perStep,
  members,
  turnAt,
  cols,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  group: number;
  modeName: string;
  step: string | null;
  perStep: PerStepMovement;
  members: readonly Traveller[];
  turnAt: number;
  cols?: 1 | 2 | 3 | 4;
}) {
  // An on/off control (92-6; #1342): no toast, the row glows once and the figure changes; a second tap undoes, and the
  // log keeps the Undo. A refusal or an error back while the switch stands is the pop-up from it (92-8).
  const refusal = usePartRefusal();
  const { glow, glowClass } = useTapGlow();
  // Undefined while reading; null when the read failed.
  const [familiar, setFamiliar] = useState<boolean | null | undefined>(undefined);
  const busy = useRef(false);
  useEffect(() => {
    let live = true;
    void loadTurnFamiliar(db, campaignId, group).then((found) => live && !busy.current && setFamiliar(found));
    return () => {
      live = false;
    };
  }, [db, campaignId, group, turnAt]);

  // The group’s feet this turn on the big map (DM4), read again with a line about such a move, and the turn;
  // after a read that failed, with the log's next line.
  const moved = useVersionOf('gridMoves');
  const logVersion = useLogVersion();
  const [spent, setSpent] = useState<number | null>(null);
  const [unread, setUnread] = useState(false);
  const again = unread ? logVersion : 0;
  useEffect(() => {
    let live = true;
    void loadGridMoves(db, campaignId).then((moves) => {
      if (!live) return;
      setSpent(moves ? turnFeet(moves, group, turnAt, null).spent : null);
      setUnread(!moves);
    });
    return () => {
      live = false;
    };
  }, [db, campaignId, group, turnAt, moved, again]);

  const toggle = async (on: boolean) => {
    if (busy.current) return refusal.refuse('Still saving…');
    busy.current = true;
    const before = familiar;
    setFamiliar(on);
    const result = await runCommand(registry, db, user, setTurnFamiliar, { campaignId, group, familiar: on });
    busy.current = false;
    if (!result.ok) {
      setFamiliar(before);
      return refusal.failed(result.message);
    }
    glow('familiar');
  };

  return (
    <>
      {refusal.sheet}
      <TurnTileView
      label={turnLabel(modeName, step)}
      perStep={perStep}
      members={members}
      familiar={familiar === undefined ? false : familiar}
      onFamiliar={(on) => void toggle(on)}
      spent={spent}
      {...(cols ? { cols } : {})}
      familiarClass={glowClass('gm-turn__familiar', 'familiar')}
      onClickCapture={refusal.heard}
    />
    </>
  );
}
