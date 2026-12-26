import type { ReactNode } from 'react';
import type { CurrentUser } from '../../core/commands.ts';
import type { MyCharacter } from '../../core/myCharacters.ts';
import type { Db } from '../../core/supabase.ts';
import { CastingStatusView, type CastingNow } from '../EquipWarning.tsx';
import { PortraitTap } from '../PortraitSheet.tsx';
import { CharacterStatuses, type StatusBook } from '../Statuses.tsx';

/**
 * "the Hornkin, Shieldbearer" (ps-3, ps-5): "the" and the kindred, then the title; either alone; empty with neither.
 * The title is the class's level title from the pack, overridable, hidden when there is none (05).
 */
export function kindredAndTitle(kindred: string | null | undefined, title: string | null | undefined): string {
  const k = kindred?.trim() ?? '';
  const t = title?.trim() ?? '';
  return [k && `the ${k}`, t].filter(Boolean).join(', ');
}

/**
 * The Menu bar's title on a tablet and a PC (mpd-1; frames 89-D1, 89-D3): "Brannoch, the Hornkin, Shieldbearer"; with
 * no kindred, "Brannoch, Shieldbearer"; with neither, the name alone.
 */
export function nameKindredTitle(name: string, kindred: string | null | undefined, title: string | null | undefined): string {
  const words = kindredAndTitle(kindred, title);
  return words ? `${name}, ${words}` : name;
}

/**
 * The Player tab's head (page 99, 99-P1, Q2): the portrait at 96 px (its tap the portrait sheet), and the statuses as
 * 84 px rings with no names (SB25, gms-1; page 97, 97-G76): up to four in view, the rest one tap away ("+N"); a tap on a
 * ring opens that status, and the GM's + at the row's end adds one (gms-2). The name, "the" kindred and the title are the
 * bar's.
 */
export function PlayerHead({
  db,
  user,
  character,
  book,
  onStatusesChanged,
  casting,
  onPortraitSaved,
  onOpenLog,
  beside,
  hp,
  downAt,
  onDown,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  book: StatusBook | null | 'error';
  onStatusesChanged: () => void;
  casting: CastingNow;
  onPortraitSaved?: (() => void) | undefined;
  onOpenLog: () => void;
  /**
   * On a phone, what stands at the portrait's side (or null), the rings on their own row under both; undefined, the rings
   * stand beside the portrait.
   */
  beside?: ReactNode;
  /** The hit points the box shows (null: not set), for Down (pss-7). */
  hp: number | null;
  /** The HP at which the rules set marks a character Down (`downAtOf`); null: never Down. */
  downAt: number | null;
  /** The Down ring's tap (#1841); left out, the ring has none. */
  onDown?: () => void;
}): ReactNode {
  const column = beside !== undefined;
  const rings = (
    <CharacterStatuses
      db={db}
      user={user}
      book={book}
      character={character}
      onChanged={onStatusesChanged}
      head
      extra={casting ? <CastingStatusView status={casting} ring /> : undefined}
      onOpenLog={onOpenLog}
      hp={{ current: hp, downAt, ...(onDown ? { onDown } : {}) }}
    />
  );
  return (
    <div className="player-head">
      <PortraitTap db={db} user={user} character={character} onSaved={onPortraitSaved} size="head" />
      <div className="player-head__side">
        {/* The name is the bar's title; a phone's bar that cuts it gives it to the head (PlayerScreen.css). */}
        {column ? (
          <div className="player-head__words">
            <h1 className="player-head__name visually-hidden">{character.name}</h1>
          </div>
        ) : (
          <h1 className="visually-hidden">{character.name}</h1>
        )}
        {column ? beside : rings}
      </div>
      {column && <div className="player-head__rings">{rings}</div>}
    </div>
  );
}
