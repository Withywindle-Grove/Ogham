// The new Player tab's level tile (#1842; docs/specs/player-tab.md, PLT9; ptb-26, ptb-27; page 99, 99-P1, P25, P26, Q14,
// Q15, approved 2026-12-22): the character's name, the class and level, and how far the next level is. Blue while the
// experience is there and something is still needed, gold when the level can be taken. The class's form switch stands
// under it, as built. The state is the level notice's own (`useLevelNotice`, `levelGateOf`): none is worked out here.
import { useState, type ReactNode, type Ref } from 'react';
import type { LevelFigures } from '../CharacterSheet.tsx';
import type { WaitingLevel } from '../levelNotice.ts';
import { levelTitle } from '../player/PlayerLevel.tsx';
import './PlayerPageLevel.css';

export type LevelTileData = {
  /** The character's name. */
  name: string;
  /** The experience; null when none is kept. */
  xp: number | null;
  /** What the next level starts at; null at the highest level or without a table. */
  nextXp: number | null;
  /** The level that waits, and what its tap opens; null while none does. */
  waiting: (WaitingLevel & { open: () => void }) | null;
  /** The Experience pop-up (ExperienceSheet.tsx); left out when there is nothing to show. */
  experience: ((onClose: () => void) => ReactNode) | undefined;
};

export function PlayerPageLevel({ place }: { place: Ref<HTMLDivElement> }) {
  return <div className="player-page__level" ref={place} />;
}

const OPENS = { quiet: 'open Experience', waits: 'open what it needs', ready: 'open the level up' } as const;

export function LevelTile({ part, data: { name, xp, nextXp, waiting, experience } }: { part: LevelFigures; data: LevelTileData }) {
  const [open, setOpen] = useState(false);
  const title = levelTitle(part.className, part.level);
  const look = waiting?.look ?? 'quiet';
  const width = part.fraction === null ? null : Math.round(part.fraction * 100);
  const of = xp === null ? '' : nextXp === null ? 'experience' : `of ${nextXp.toLocaleString('en')} experience`;
  const experienceWords = xp === null ? '' : `${xp.toLocaleString('en')} ${of}`;
  const line = waiting ? (waiting.line ?? experienceWords) : '';
  const words = (
    <>
      <span className="level-tile__name">{name}</span>
      <span className="level-tile__line">{title}</span>
      {waiting ? (
        <>
          <span className="level-tile__figure level-tile__figure--words">{waiting.figure}</span>
          {line && <span className="level-tile__line">{line}</span>}
        </>
      ) : (
        xp !== null && (
          <span className="level-tile__line">
            <span className="level-tile__figure">{xp.toLocaleString('en')}</span> {of}
          </span>
        )
      )}
      {width !== null && xp !== null && (
        <span className="level-tile__bar" aria-hidden="true">
          <span className="level-tile__fill" style={{ inlineSize: `${width}%` }} />
        </span>
      )}
    </>
  );
  const onOpen = waiting ? waiting.open : experience ? () => setOpen(true) : null;
  const said = [name, title, ...(waiting ? [waiting.figure, line] : [experienceWords])].filter(Boolean).join(', ');
  return (
    <section className="player-page__level-part" aria-label="Level">
      {onOpen ? (
        <button type="button" className={`tile-surface level-tile level-tile--${look}`} aria-label={`${said}: ${OPENS[look]}`} onClick={onOpen}>
          {words}
        </button>
      ) : (
        <div className="tile-surface level-tile level-tile--still">{words}</div>
      )}
      {part.formSwitch}
      {open && experience?.(() => setOpen(false))}
    </section>
  );
}
