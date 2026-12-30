// The new Player tab's vitals and scores (#1833, #1834; 99-P1, U1, W1, Q2): hit points, Armour class and Attack; the
// light beside Movement; Scores and Saves, each with its rule behind the book; the load at the page's foot. Every figure
// is the sheet's own (`PageFigures`): nothing is worked out here.
import type { ComponentProps, ReactNode, Ref } from 'react';
import { createPortal } from 'react-dom';
import type { PageFigures } from '../CharacterSheet.tsx';
import { LoadTile } from '../LoadSummary.tsx';
import { PlayerVitals } from '../player/PlayerVitals.tsx';
import { FigureRule } from './FigureRule.tsx';
import './PlayerPageVitals.css';

export type VitalsData = ComponentProps<typeof PlayerVitals>;

export function Vitals({ data }: { data: VitalsData }) {
  return <PlayerVitals {...data} />;
}

/** Where one of the sheet's figures is drawn once it is read; empty, it takes no room. */
export function FigurePlace({ place }: { place: Ref<HTMLDivElement> }) {
  return <div className="player-page__place" ref={place} />;
}

export function LightAndMovement({ light, movement }: { light: Ref<HTMLDivElement>; movement: Ref<HTMLDivElement> }) {
  return (
    <div className="player-page__light-movement">
      <div className="tile-surface player-tiles__light player-page__light" ref={light} />
      <FigurePlace place={movement} />
    </div>
  );
}

/** Scores or Saves: the heading, how to roll, the rule's book at the right, the tiles. */
function Figures({ label, line, rule, children }: { label: string; line: string; rule: ReactNode; children: ReactNode }) {
  return (
    <section className="page-figures" aria-label={label}>
      <div className="page-figures__head">
        <h2 className="page-figures__title">{label}</h2>
        {line && <span className="page-figures__line">{line}</span>}
        {rule}
      </div>
      {children}
    </section>
  );
}

/** One figure for the speed now (99-P1); how it is worked out, with every other speed, is a tap away. */
function Movement({ heading, figure, unit, slowed, onOpen }: NonNullable<PageFigures['movement']>) {
  const number = /^\d/.test(figure);
  return (
    <section className="page-movement" aria-label={heading}>
      <button type="button" className="tile-surface page-tile" aria-label={`${heading} ${[figure, unit].filter(Boolean).join(' ')}${slowed ? `. ${slowed}` : ''}: how it's worked out`} onClick={onOpen}>
        <span className="page-tile__label">{heading}</span>
        <span className={number ? 'page-tile__figure' : 'page-tile__figure page-tile__figure--words'}>
          {figure}
          {unit && <span className="page-tile__unit">{unit}</span>}
        </span>
        {slowed && <span className="page-tile__line">{slowed}</span>}
      </button>
    </section>
  );
}

/** Draws the sheet's figures into the page's places; until they are read, the sheet's own words stand where Saves will. */
export function PageFigureTiles({ figures, status, places, across, onOpenPack }: {
  figures: PageFigures | null;
  status: ReactNode;
  places: Record<'scores' | 'saves' | 'movement' | 'load', HTMLElement | null>;
  /** The most tiles in a row, by the page's width. */
  across: { scores: number; saves: number };
  onOpenPack: () => void;
}) {
  if (!figures) return places.saves && createPortal(status, places.saves);
  const { scores, saves, movement, load } = figures;
  return (
    <>
      {scores && places.scores && createPortal(
        <Figures label="Scores" line={figures.scoresLine} rule={<FigureRule on="scores" figures={figures} />}>{scores(across.scores)}</Figures>,
        places.scores,
      )}
      {saves && places.saves && createPortal(
        <Figures label="Saves" line={figures.savesLine} rule={<FigureRule on="saves" figures={figures} />}>{saves(across.saves)}</Figures>,
        places.saves,
      )}
      {movement && places.movement && createPortal(<Movement {...movement} />, places.movement)}
      {load && places.load && createPortal(<LoadTile {...load} onOpen={onOpenPack} />, places.load)}
    </>
  );
}
