// The Player tab (docs/specs/player-tab.md, PLT2; #1833; page 99, 99-P1, G1, U1, W1, Q2, H3, approved 2026-12-22).
// This file holds the layout only; each part is a file of its own beside it:
//   PlayerPageHeader  the Scene's header, filled for this tab, and ⋯      PlayerPageLevel  the level tile
//   PlayerPageHead    the portrait and the rings, Down first              PlayerPageLeft   the weapon in hand, the pins
//   PlayerPageVitals  hit points, light, Movement, Scores, Saves, Load    PlayerPageRight  what is intrinsic
//   PlayerPageMap     the map tile, its tap the Scene                   EditBook         Edit, from ⋯
// Two columns from 1024 px, one under that in the order of page 99's notes. The parts are written in the order they show,
// so reading and the keyboard follow it. The hosted sheet and the left are read once and draw into the places here.
import { useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { PlayerSheetParts } from '../player/PlayerSheetParts.tsx';
import { usePlayerView } from '../playerView.ts';
import { printedSheetOf } from '../printedCharacter.ts';
import { PrintSheet } from '../PrintSheet.tsx';
import type { DownRuleData } from './DownRule.tsx';
import { EditBook } from './EditBook.tsx';
import { PlayerPageHead, type HeadData } from './PlayerPageHead.tsx';
import { PlayerPageHeader, type HeaderData } from './PlayerPageHeader.tsx';
import { PlayerPageLeft, type LeftData } from './PlayerPageLeft.tsx';
import { LevelTile, PlayerPageLevel, type LevelTileData } from './PlayerPageLevel.tsx';
import { PlayerPageMap, usePageMap, type MapData } from './PlayerPageMap.tsx';
import { PlayerPageRight, RightPlace, type RightData } from './PlayerPageRight.tsx';
import { FigurePlace, LightAndMovement, PageFigureTiles, Vitals, type VitalsData } from './PlayerPageVitals.tsx';
import './PlayerPage.css';

/** What the Player screen gives the page: each part's own data. */
export type PlayerPageData = {
  header: HeaderData;
  head: HeadData;
  /** What a tap on the Down ring opens (#1841). */
  down: DownRuleData;
  map: MapData;
  vitals: VitalsData;
  left: LeftData;
  level: LevelTileData;
  right: RightData;
  sheet: Omit<ComponentProps<typeof PlayerSheetParts>, 'level' | 'figures' | 'levelTile' | 'right' | 'edit'>;
  /** Goes up on Try again: the left and the sheet are drawn, and so read, afresh. */
  readAgain: number;
  onOpenScene: () => void;
  onOpenPack: () => void;
  /** The tab's own pop-ups that no part holds. */
  popUps?: ReactNode;
  /** The player's own ⋯ (99-P27); left out in the GM's view, which keeps its rows and the GM's own Edit. */
  own?: { onYourCharacters: () => void; onForm: () => void } | undefined;
};

export function PlayerPage({ data, wide, phone }: { data: PlayerPageData; wide: boolean; phone: boolean }) {
  const [light, setLight] = useState<HTMLElement | null>(null);
  const [movement, setMovement] = useState<HTMLElement | null>(null);
  const [scores, setScores] = useState<HTMLElement | null>(null);
  const [saves, setSaves] = useState<HTMLElement | null>(null);
  const [load, setLoad] = useState<HTMLElement | null>(null);
  const [level, setLevel] = useState<HTMLElement | null>(null);
  const [detailsPlace, setDetailsPlace] = useState<HTMLElement | null>(null);
  const [rightPlace, setRightPlace] = useState<HTMLElement | null>(null);

  const [editing, setEditing] = useState(false);

  // Print (#1980): a player's own character, and in the GM's view that player's, whose name the pop-up then says.
  const { db, user, campaignId, character, setting } = data.right;
  const [printing, setPrinting] = useState(false);
  const prints = useMemo(() => setting !== null && printedSheetOf(setting) !== null, [setting]);
  const shownTo = usePlayerView()?.player;

  const shownMap = usePageMap(data.map);
  const map = shownMap && <PlayerPageMap db={data.map.db} campaignId={data.map.campaignId} shown={shownMap} onOpenScene={data.onOpenScene} />;

  const vitals = <Vitals key="vitals" data={data.vitals} />;
  const left = <PlayerPageLeft key={`left-${data.readAgain}`} data={data.left} light={light} />;
  const lightAndMovement = <LightAndMovement light={setLight} movement={setMovement} />;
  // The foot of the left, under the level and the load; in one column, right after the left's rows.
  const details = <RightPlace place={setDetailsPlace} />;
  const right = <RightPlace place={setRightPlace} />;
  const foot = (
    <div className="player-page__foot">
      <PlayerPageLevel place={setLevel} />
      <FigurePlace place={setLoad} />
    </div>
  );

  const { sheet } = data;
  // A character the GM has not approved yet changes freely, on today's form.
  const { own } = data;
  const approved = data.head.character.approval === 'approved';
  return (
    <div className="player-page">
      <PlayerPageHeader data={data.header} onPrint={prints ? () => setPrinting(true) : undefined} {...(own ? { own: { onYourCharacters: own.onYourCharacters, onEdit: approved ? () => setEditing(true) : own.onForm } } : {})} />
      <div className={map && !phone ? 'player-page__top player-page__top--map' : 'player-page__top'}>
        {/* On a phone the map stands beside the portrait and the rings under both (99-Q2). */}
        <PlayerPageHead data={data.head} down={data.down} beside={phone ? map : undefined} />
        {!phone && map}
      </div>
      {wide ? (
        <div className="player-page__columns">
          <div className="player-page__column">
            {vitals}
            {left}
            {foot}
            {details}
          </div>
          <div className="player-page__column">
            {lightAndMovement}
            <FigurePlace place={setScores} />
            <FigurePlace place={setSaves} />
            {right}
          </div>
        </div>
      ) : (
        <div className="player-page__column">
          {vitals}
          <FigurePlace place={setSaves} />
          {left}
          {details}
          {lightAndMovement}
          <FigurePlace place={setScores} />
          {right}
          {foot}
        </div>
      )}
      <PlayerSheetParts
        key={`sheet-${data.readAgain}`}
        {...sheet}
        level={level}
        edit={own && editing ? (found, status) => <EditBook db={sheet.db} user={sheet.user} editing={found} status={status} onClose={() => setEditing(false)} /> : undefined}
        levelTile={(part) => <LevelTile part={part} data={data.level} />}
        figures={(figures, status) => (
          <PageFigureTiles figures={figures} status={status} places={{ saves, scores, movement, load }} across={{ scores: wide || phone ? 3 : 6, saves: phone ? 3 : 5 }} onOpenPack={data.onOpenPack} />
        )}
        right={(parts, fullSheet) => <PlayerPageRight place={rightPlace} details={detailsPlace} data={data.right} parts={parts} fullSheet={fullSheet} />}
      />
      {data.popUps}
      {printing && <PrintSheet db={db} userId={user.id} character={{ id: character.id, campaignId }} {...(shownTo ? { shownTo } : {})} onClose={() => setPrinting(false)} />}
    </div>
  );
}
