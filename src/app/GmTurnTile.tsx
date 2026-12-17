// The GM's turn tile in a dungeon mode (DT1 of docs/specs/dungeon-turn.md; #946; frames 82-1 and 82-12 of
// december/82, approved 2026-12-10): "Dungeon, turn 14" (a comma for the drawn middle dot, words rule 11) over "100 ft a turn", the group's slowest member with a speed
// through the pack's `perStep` formula (turnDistance.ts), and the "Familiar ground" switch, which marks this turn
// familiar (`turn.setFamiliar`, logged, with Undo) so the pack's familiar formula applies; the clock moving on clears the
// mark in the database, and the tile reads it again when the turn changes (`turnAt`). The `dungeon-maps` spec changes
// the figure to "<left> of <distance> left". Only the GM's: the players' turn tile is unchanged (DT1).
// The mark is not live (`turn_states` is in no realtime publication): another GM device reads it on its next read.
// The GM's place page in a dungeon (#952, DT6) places it, beside the encounter check.
import { useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { setTurnFamiliar } from '../modules/expedition/dungeonTurn.ts';
import type { PerStepMovement } from '../modules/expedition/modes.ts';
import type { Traveller } from '../modules/expedition/travel.ts';
import { TURN_DISTANCE_WORDS, turnDistance, type TurnDistance } from '../modules/expedition/turnDistance.ts';
import { loadTurnFamiliar } from '../modules/expedition/turnFamiliar.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { InfoButton, Switch } from '../ui/parts.tsx';
import { Tile } from '../ui/TileGrid.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { registry } from './services.ts';
import { whyNotUndone } from './undoWords.ts';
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
  cols = 2,
}: {
  label: string;
  perStep: PerStepMovement;
  members: readonly Traveller[];
  familiar: boolean | null;
  onFamiliar: (on: boolean) => void;
  cols?: 1 | 2 | 3 | 4;
}) {
  const [about, setAbout] = useState(false);
  const distance = turnDistance(perStep, members, familiar === true);
  const figure = distanceFigure(distance);
  const words = distanceWords(distance);
  return (
    <Tile cols={cols} phone="full" label={label} figure={figure ?? undefined} line={words ?? undefined} className="gm-turn">
      {perStep.familiarFormula !== null && (
        <div className="gm-turn__familiar">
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
  const show = useToast();
  // Undefined while reading; null when the read failed.
  const [familiar, setFamiliar] = useState<boolean | null | undefined>(undefined);
  const [version, setVersion] = useState(0);
  const busy = useRef(false);
  useEffect(() => {
    let live = true;
    void loadTurnFamiliar(db, campaignId, group).then((found) => live && !busy.current && setFamiliar(found));
    return () => {
      live = false;
    };
  }, [db, campaignId, group, turnAt, version]);

  const ordinaryOrFamiliar = (on: boolean) => distanceFigure(turnDistance(perStep, members, on));
  const toggle = async (on: boolean) => {
    if (busy.current) return show({ text: 'Still saving…' });
    busy.current = true;
    const before = familiar;
    setFamiliar(on);
    const result = await runCommand(registry, db, user, setTurnFamiliar, { campaignId, group, familiar: on });
    busy.current = false;
    if (!result.ok) {
      setFamiliar(before);
      return show({ text: result.message, error: true });
    }
    const figure = ordinaryOrFamiliar(on);
    show({
      text: on ? TURN_TILE_WORDS.on : TURN_TILE_WORDS.off,
      ...(figure ? { detail: figure } : {}),
      onUndo: () =>
        void (result.target ? undoLatest(registry, db, user, campaignId, setTurnFamiliar.name, result.target) : Promise.resolve({ kind: 'nothing' as const })).then((undone) => {
          setVersion((v) => v + 1);
          const why = whyNotUndone(undone);
          if (why) show({ text: why, error: true });
        }),
    });
  };

  return (
    <TurnTileView
      label={turnLabel(modeName, step)}
      perStep={perStep}
      members={members}
      familiar={familiar === undefined ? false : familiar}
      onFamiliar={(on) => void toggle(on)}
      {...(cols ? { cols } : {})}
    />
  );
}
