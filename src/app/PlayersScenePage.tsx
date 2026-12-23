// The players' Scene (scene-build SB14, "The same frame"; #1683; page 97, 97-P1, 97-P3, approved 2026-12-21, and the
// phone's 97-Q1, 97-Q2 by Claude): the GM's frame for the players. At the left the place's card; at the right the top
// row of tiles, the map, the marching order and the bottom row (PlayersSceneTiles.tsx). On a phone one column: the two
// rows of tiles, the marching order, the card, the map. `PartyGroups` fills it.
//
// Until their own tickets (#1684 to #1692) today's other parts stand under the card: the time and its lines, a town's
// parts, a day's travel and camp, the known places, the place's own activities, Split party. No frame draws them.
//
// Before anything of the place is shown to the group (mc-28b, mc-50) the card says so without a name (`SomewhereNew`),
// so nothing of an unshown place can reach the screen through it (hard rule 5).
import { createContext, useContext, useState, type ReactNode } from 'react';
import { blocksOfRead, type RuleBlock } from '../modules/expedition/placeRules.ts';
import { groupActions, type PlayerAction } from '../modules/expedition/playerActions.ts';
import type { Fact } from '../modules/expedition/sceneTop.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { DiceWords } from '../ui/dice.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { Tile } from '../ui/TileGrid.tsx';
import '../ui/TileGrid.css';
import { ListRow, RowList, SkeletonRows, WarningSign } from '../ui/parts.tsx';
import { RuleSheet } from './PlaceRules.tsx';
import { PlayersNotices } from './PlayersNotices.tsx';
import { PlayersNoticesContext } from './playersNotices.ts';
import { PlayersPicturesContext } from './playersPictures.ts';
import { FactTile, factName } from './SceneBand.tsx';
import { useWide } from './useWide.ts';
import './PlayersScenePage.css';

/**
 * The page's areas, in the phone's order, in the book's faces: the top row, the bottom row, the marching order, the
 * place's card with what stands under it, the map. The stylesheet places them on a wider screen. An empty area takes no
 * room. `card` and `map` are tile grids: what stands in them is a `PlayersTile`, or a row across (`players-page__across`).
 * The player's notices (#1689) come first on a phone (97-Q4), and stand over the place's card on anything wider (97-P1):
 * in two columns inside its area, so their height never stretches the right column's. `group`: whose pictures stand
 * first among them (#1673).
 */
export function PlayersScenePage({ group, top, bottom, marching, card, map }: { group?: number; top?: ReactNode; bottom?: ReactNode; marching?: ReactNode; card?: ReactNode; map?: ReactNode }) {
  const wide = useWide();
  const hasNotices = useContext(PlayersNoticesContext) !== null;
  const hasPictures = useContext(PlayersPicturesContext) !== null;
  const notices = (hasNotices || hasPictures) && <PlayersNotices group={group} />;
  return (
    <BookFaces>
      <div className="players-page">
        {!wide && notices && (
          <div className="players-page__area" data-area="notices">
            {notices}
          </div>
        )}
        <div className="players-page__area" data-area="top">
          {top}
        </div>
        <div className="players-page__area" data-area="bottom">
          {bottom}
        </div>
        <div className="players-page__area" data-area="marching">
          {marching}
        </div>
        <div className="players-page__area tile-grid" data-area="card">
          {wide && notices && <div className="players-page__across players-page__notices">{notices}</div>}
          {card}
        </div>
        <div className="players-page__area tile-grid" data-area="map">
          {map}
        </div>
      </div>
    </BookFaces>
  );
}

/**
 * A card of the page as a tile across its column (la-7; 79-12): the tile's tint and corner, the card's own words and
 * name inside. `rows` 2 for the map, the column's big tile. `className` names the tile, for a later loop to extend.
 */
export function PlayersTile({ rows = 1, className, children }: { rows?: 1 | 2; className?: string; children: ReactNode }) {
  return (
    <Tile cols={4} rows={rows} phone="full" flush className={className ? `players-page__tile ${className}` : 'players-page__tile'}>
      {children}
    </Tile>
  );
}

/**
 * A card of the page in its tile across its area. With a `label` it
 * is a named section; without one it is a plain box around a part that names itself.
 */
export function PlayersSceneCard({ label, rows, className, children }: { label?: string; rows?: 1 | 2; className?: string; children: ReactNode }) {
  return (
    <PlayersTile rows={rows} className={className}>
      {!label ? (
        <div className="players-page__card">{children}</div>
      ) : (
        <section className="players-page__card" aria-label={label}>
          {children}
        </section>
      )}
    </PlayersTile>
  );
}

/**
 * The Scene's facts for the players' page (la-7; LA6): the same facts the band's row shows elsewhere, from the same
 * reads, with the same taps. The page draws the weather and the light as tiles of its top row, the rest on the time
 * tile; while it shows, the band draws no row of them. The Scene's time part (`SceneTime`) provides them round the page.
 */
export interface PlayersSceneFactsView {
  /** The mode's name and its count ("Dungeon", "Turn 14"); null before a session runs. */
  time: { label: string; figure: string } | null;
  facts: readonly Fact[];
  onOpen: (id: Fact['id']) => void;
  /** Said by the page while it shows, its loading too, so the band leaves its own row of facts out. */
  claim: (on: boolean) => void;
  /** Rest (sl-2; 81-1 R): due for the player's group; otherwise the tile is as la-7 draws it. */
  restDue?: boolean;
  /**
   * A prompt in the slot over the page holds the screen's accent (a rest called, a request): the players' Move on goes
   * plain (one accent a screen; review of PR 1056, finding 2).
   */
  slotAccent?: boolean;
}

/** "Turn 14" from the mode's count ("turn 14"); the mode's name where it has none. */
export function stepFigure(step: string | null, modeName: string): string {
  return step ? `${step.charAt(0).toUpperCase()}${step.slice(1)}` : modeName;
}

/** A fact's words after its label: its value, then its line in lower case after a comma. */
const lineWords = (f: Fact): string => `${f.value}${f.sub ? `, ${f.sub.charAt(0).toLowerCase()}${f.sub.slice(1)}` : ''}`;

/** The facts for the players' page; null where the Scene draws no players' page, or before the time is read. */
export const PlayersSceneFactsContext = createContext<PlayersSceneFactsView | null>(null);

/**
 * The time tile, under the place's card until the header and Rest have their own tickets (#1670, #1684): the mode's name
 * over its count, then the facts the top row has no tile for, Rest and the Encounter check, as its lines. `rest`: the
 * Rest button (the Scene's `restButton(group, true)`), drawn while `restDue`. `turn`: the players' turn button (DT2,
 * #947), in a dungeon mode only.
 */
export function PlayersSceneFacts({ view, rest = null, turn = null }: { view: PlayersSceneFactsView | null; rest?: ReactNode; turn?: ReactNode }) {
  if (!view) return null;
  const { time, onOpen, restDue: due = false } = view;
  const facts = view.facts.filter((f) => f.id !== 'weather' && f.id !== 'light');
  if (!time && facts.length === 0) return null;
  // While rest is due, its line becomes the warning sign, "Rest due now" and the Rest button, at the tile's foot (81-1 R).
  const restDue = due && rest && time ? facts.find((f) => f.id === 'rest') : undefined;
  const lines = facts.filter((f) => f !== restDue);
  return (
    <div role="group" aria-label="The time" className="players-facts tile-grid">
      {time ? (
        <Tile cols={4} phone="full" label={time.label} figure={time.figure} className="players-facts__time">
          {/* "What do you do?" under the turn, in a dungeon mode (DT2, sb-1; 82-13 C): the Scene's caller places it. */}
          {turn}
          {lines.map((f) => (
            <button key={f.id} type="button" className="players-facts__line" aria-label={factName(f)} onClick={() => onOpen(f.id)}>
              <span className="players-facts__line-label">{f.label}:</span>{' '}
              {/* #1133 B, S2 (Francis, 2026-12-17): the encounter check's chance with its die's glyph, "⬡ 1 in 6". */}
              {f.id === 'check' ? <DiceWords>{lineWords(f)}</DiceWords> : lineWords(f)}
            </button>
          ))}
          {restDue && (
            <div className="players-facts__rest">
              <button type="button" className="players-facts__line players-facts__rest-due" aria-label={factName(restDue)} onClick={() => onOpen(restDue.id)}>
                {/* The warning sign, never a plain ▲ (06 rule 12), in the warning colour as 81-1 R draws it. */}
                <span className="players-facts__warn">
                  <WarningSign />
                </span>{' '}
                Rest due now
              </button>
              {rest}
            </div>
          )}
        </Tile>
      ) : (
        lines.map((f) => (
          <Tile key={f.id} cols={2} phone="half" flush className="players-facts__fact">
            <FactTile fact={f} onOpen={() => onOpen(f.id)} />
          </Tile>
        ))
      )}
    </div>
  );
}

/** The place's card before anything of the place is shown: no name, said in one line. */
export function SomewhereNew() {
  return (
    <PlayersSceneCard label="Where you are">
      <p className="players-page__over" aria-hidden="true">
        Where you are
      </p>
      <h3 className="players-page__name">Somewhere new</h3>
      <p className="players-page__line">Your GM hasn’t described this place yet.</p>
    </PlayersSceneCard>
  );
}

/**
 * An activity's rule as the sheet draws it (01-08j): the pack's words, or its blocks one by one when the pack sets the
 * rule out in pf-18's blocks (d5-16), then its source as the setting's.
 */
export function activityBlocks(action: PlayerAction): RuleBlock[] {
  const source: RuleBlock[] = action.source ? [{ kind: 'source', text: `From your setting: ${action.source}` }] : [];
  return [...blocksOfRead(action.blocks ?? action.text), ...source];
}

/**
 * The place's own activities, then its Area's (SC5 of docs/specs/scene-loop.md; sb-2; `PlayersPlaceCard.activities`), a
 * button each that opens its words; none, no card. The setting's common activities are behind the Adventure tile.
 * Nothing on the card or its sheets proposes, rolls or sends anything.
 */
export function PlayersActivities({ own }: { own: readonly PlayerAction[] }) {
  const [open, setOpen] = useState<PlayerAction | null>(null);
  if (own.length === 0) return null;
  return (
    <PlayersSceneCard label="Activities">
      <h3 className="players-page__heading">Activities</h3>
      <ButtonGroup className="players-activities">
        {own.map((action) => (
          <button key={action.id} type="button" className="button-secondary button-secondary--small players-activities__button" onClick={() => setOpen(action)}>
            <Icon name="open-book" size={20} />
            <span>{action.name}</span>
          </button>
        ))}
      </ButtonGroup>
      {open && <RuleSheet placeName="" line="Activities" name={open.name} blocks={activityBlocks(open)} onClose={() => setOpen(null)} />}
    </PlayersSceneCard>
  );
}

/**
 * The common activities' pop-up (81-5; sl-6, sl-7): "What anyone can do anywhere" under "Activities", the setting's
 * actions grouped as the pack groups them (`groupActions`), a row each that opens its words. The rule's sheet opened
 * from it keeps its own form over this one (a card, never a second sheet from the foot; CLAUDE.md).
 */
export function CommonActivities({ actions, onClose }: { actions: readonly PlayerAction[]; onClose: () => void }) {
  const [open, setOpen] = useState<PlayerAction | null>(null);
  return (
    <>
      <Dialog wide over="Activities" label="What anyone can do anywhere" onClose={onClose}>
        {groupActions(actions).map((group) => (
          <section key={group.name} className="players-common__group" aria-label={group.name}>
            <h4 className="players-common__group-name">{group.name}</h4>
            <RowList>
              {group.actions.map((action) => (
                <ListRow key={action.id} title={action.name} onOpen={() => setOpen(action)} />
              ))}
            </RowList>
          </section>
        ))}
      </Dialog>
      {open && (
        <SheetScope.Provider value={false}>
          <RuleSheet placeName="" line="Activities" name={open.name} blocks={activityBlocks(open)} onClose={() => setOpen(null)} />
        </SheetScope.Provider>
      )}
    </>
  );
}

/** The page's loading (PL9): still bars where the marching order and the card will be. */
export function PlayersSceneLoading() {
  return (
    <PlayersScenePage
      marching={
        <PlayersSceneCard>
          <SkeletonRows rows={2} label="Loading the marching order" />
        </PlayersSceneCard>
      }
      card={
        <PlayersSceneCard>
          <SkeletonRows rows={3} label="Loading where you are" />
        </PlayersSceneCard>
      }
    />
  );
}
