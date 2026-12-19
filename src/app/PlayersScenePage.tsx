// The players' Scene under its top: the page's structure (plan dec-9-the-players-scene, row P1; the lead's 5c; rulings
// mc-50, mc-31). Mockups (approved by Francis): page 18 of the December mockups (`18-the-players-scene-whole.html`),
// frames PL1 (whole, tablet), PL2 (before anything is shown), PL5 and PL5b (the phone's order) and PL9 (loading),
// approved 2026-11-14 (ap-10); set 1's `01-08` and `01-09` (body), approved 2026-11-12.
//
// Structure only. Two columns of one width under the top: at the left what the party may do next (the place the
// party is at; Move on at its head (SC2, #914) and Activities with row P6), at the right what there is to read (the map,
// the place's card, the marching order last). In one column, on a phone, the left column comes first and the right
// after it, which is PL5's order. What stands in the columns is `PartyGroups`' business: today's parts, until their
// own rows are built.
//
// Before anything of the place is shown to the group (mc-28b, mc-50; PL2) the left card says so without a name, and
// the right column keeps its place, plainly empty, so players see where the map and what is shared will land. These
// parts take no place, name or id: nothing of an unshown place can reach the screen through them (hard rule 5).
//
// Activities (row P6; mc-45a; frames `01-08`, `01-08e`, `01-08j`, approved 2026-11-12; PL1 and PL5 place it under the
// place's card at the left): a player's aid, not something the app does. The pack's common player actions whose rule
// it carries, in its order and words, each a button with the book mark; a tap opens the rule in the rule's sheet, and
// nothing is proposed, rolled or sent. No such rules, no block (01-08e).
import { createContext, useLayoutEffect, useState, type ReactNode } from 'react';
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
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { ListRow, RowList, SkeletonRows, StackedButton, WarningSign } from '../ui/parts.tsx';
import { RuleSheet } from './PlaceRules.tsx';
import { useCampaignRules } from './shellMenu.tsx';
import { FactTile, factName } from './SceneBand.tsx';
import './PlayersScenePage.css';

/**
 * The two columns, in the book's faces as the top above them (st-8). One column under 768 px, the left one first.
 * Each column is a tile grid (la-7; LA6; 79-12): what stands in it is a `Tile` (`PlayersTile` for a card across), or
 * a row that spans the column (`players-page__across`).
 */
export function PlayersScenePage({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <BookFaces>
      <div className="players-page">
        <div className="players-page__column tile-grid" data-column="left">
          {left}
        </div>
        <div className="players-page__column tile-grid" data-column="right">
          {right}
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
 * A card of the page (PL1), in its tile across the column: the place the party is at, at the left. With a `label` it
 * is a named section; without one it is a plain box around a part that names itself. `group` ("Group 2") stands over
 * what it holds, where a player's characters are in more than one group and the page has a card for each.
 */
export function PlayersSceneCard({ label, group = null, rows, className, children }: { label?: string; group?: string | null; rows?: 1 | 2; className?: string; children: ReactNode }) {
  const over = group && <p className="players-page__over">{group}</p>;
  return (
    <PlayersTile rows={rows} className={className}>
      {!label ? (
        <div className="players-page__card">
          {over}
          {children}
        </div>
      ) : (
        <section className="players-page__card" aria-label={label}>
          {over}
          {children}
        </section>
      )}
    </PlayersTile>
  );
}

/**
 * Whether a player's Scene takes this structure: during an expedition, wherever their groups are, a town too (loop 5b
 * piece K1, TC14: the town's card with "Places you know"), but not in a wilderness day, whose controls keep today's one
 * column (not walked yet for players). The town no longer counts, so a failed read of the towns changes nothing. The
 * GM's Scene never does: the GM has a place page of their own.
 */
export function showsPlayersPage({ gm, expedition, day }: { gm: boolean; expedition: boolean; day: boolean }): boolean {
  return !gm && expedition && !day;
}

/**
 * The band's facts as the page's tiles (la-7; LA6; 79-12; the driver's ruling on #902, 2026-12-11): the time (the
 * mode's name over its count, with the other facts the frame draws no tile for, Rest and the Encounter check, as its
 * lines) and the weather side by side, then the player's own light across. The same facts the band's row shows
 * elsewhere, from the same reads, and the same taps (each opens its pop-up); on this page the band shows no row of
 * them, so nothing shows twice. The Scene's time part (`SceneTime`) provides them around the page.
 */
export interface PlayersSceneFactsView {
  /** The mode's name and its count ("Dungeon", "Turn 14"); null before a session runs. */
  time: { label: string; figure: string } | null;
  facts: readonly Fact[];
  onOpen: (id: Fact['id']) => void;
  /** Said by the page while it shows the tiles, so the band leaves its own row of facts out. */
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
 * `rest`: the turn tile's Rest button (the Scene's `restButton(group, true)`), drawn while `restDue`. `turn`: the
 * players' turn button (DT2, #947), in a dungeon mode only.
 */
export function PlayersSceneFacts({ view, rest = null, turn = null }: { view: PlayersSceneFactsView | null; rest?: ReactNode; turn?: ReactNode }) {
  const claim = view?.claim;
  useLayoutEffect(() => {
    if (!claim) return;
    claim(true);
    return () => claim(false);
  }, [claim]);
  if (!view) return null;
  const { time, facts, onOpen, restDue: due = false } = view;
  const weather = facts.find((f) => f.id === 'weather');
  const light = facts.find((f) => f.id === 'light');
  // While rest is due, its line becomes the warning sign, "Rest due now" and the Rest button, at the tile's foot (81-1 R).
  const restDue = due && rest && time ? facts.find((f) => f.id === 'rest') : undefined;
  const lines = facts.filter((f) => f !== weather && f !== light && f !== restDue);
  const factTile = (f: Fact, cols: 2 | 4, className: string, phone?: 'full') => (
    <Tile key={f.id} cols={cols} phone={phone ?? (cols === 4 ? 'full' : 'half')} flush className={`players-facts__fact ${className}`}>
      <FactTile fact={f} onOpen={() => onOpen(f.id)} />
    </Tile>
  );
  // One group named as the band's own facts row is (SceneBand's FactsRow), so a screen reader finds the same facts in
  // the same place; a grid across the column, on the column's own four columns.
  return (
    <div role="group" aria-label="Scene facts" className="players-facts tile-grid">
      {time ? (
        <Tile cols={weather ? 2 : 4} phone={turn || !weather ? 'full' : 'half'} label={time.label} figure={time.figure} className="players-facts__time">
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
        lines.map((f) => factTile(f, 2, 'players-facts__other'))
      )}
      {weather && factTile(weather, time ? 2 : 4, 'players-facts__weather', turn ? 'full' : undefined)}
      {light && factTile(light, 4, 'players-facts__light')}
    </div>
  );
}

/** "Group 2: where you are", or the words alone with no group to name. */
const named = (group: string | null, words: string) => (group ? `${group}: ${words.charAt(0).toLowerCase()}${words.slice(1)}` : words);

/**
 * PL2's left card, before anything of the place is shown: no name, said in one line. `group` names whose card it is,
 * where the page has one for each of a player's groups. `children` stand under the line (Move on, SC2, #914).
 */
export function SomewhereNew({ group = null, children }: { group?: string | null; children?: ReactNode }) {
  const over = named(group, 'Where you are');
  return (
    <PlayersSceneCard label={over}>
      <p className="players-page__over" aria-hidden="true">
        {over}
      </p>
      <h3 className="players-page__name">Somewhere new</h3>
      <p className="players-page__line">Your GM hasn’t described this place yet.</p>
      {children}
    </PlayersSceneCard>
  );
}

/**
 * PL2's right column, before anything of the place is shown: where the map will stand, and the place's card, empty.
 * `group` names whose they are, as on the left card. `map`: the map shared at the last place shown (P5), in the dashed
 * frame's place; `false` where the map isn't read (the GM's view as another player): neither the map nor the frame.
 */
export function NothingSharedYet({ group = null, map }: { group?: string | null; map?: ReactNode }) {
  return (
    <>
      {map ?? (
        <PlayersSceneCard label={named(group, 'The map')} rows={2} className="players-page__map">
          <div className="players-page__no-map">
            <p className="players-page__hint">No map shared yet.</p>
          </div>
        </PlayersSceneCard>
      )}
      <PlayersSceneCard label={named(group, 'This place')}>
        <h3 className="players-page__heading">{named(group, 'This place')}</h3>
        <p className="players-page__hint">Nothing shared yet.</p>
      </PlayersSceneCard>
    </>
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
 * The Activities tile (SC5 of docs/specs/scene-loop.md; sl-5 to sl-8, sb-2; frames 81-1, 81-5, 81-P1, approved
 * 2026-12-09; was P6's card, mc-45a): the heading "Activities" with a bare open book beside it that opens the setting's
 * common activities as one pop-up (81-5); under them the place's own activities, then its Area's, a button each that
 * opens its words. `common`: the setting's actions with rule text (`activitiesWithRules`); `own`: the place's and its
 * Area's (`PlayersPlaceCard.activities`). Neither: no tile. Own only: no book. Common only: the heading and the book.
 * Nothing on the tile or its sheets proposes, rolls or sends anything.
 */
export function PlayersActivities({ common, own }: { common: readonly PlayerAction[]; own: readonly PlayerAction[] }) {
  const [open, setOpen] = useState<PlayerAction | null>(null);
  const [commonOpen, setCommonOpen] = useState(false);
  if (common.length === 0 && own.length === 0) return null;
  return (
    <PlayersSceneCard label="Activities">
      <div className="players-activities__head">
        <h3 className="players-page__heading">Activities</h3>
        {common.length > 0 && (
          <button type="button" className="players-activities__book" aria-label="Common activities" aria-haspopup="dialog" onClick={() => setCommonOpen(true)}>
            <Icon name="open-book" size={24} />
          </button>
        )}
      </div>
      {own.length > 0 && (
        <ButtonGroup className="players-activities">
          {own.map((action) => (
            <button key={action.id} type="button" className="button-secondary button-secondary--small players-activities__button" onClick={() => setOpen(action)}>
              <Icon name="open-book" size={20} />
              <span>{action.name}</span>
            </button>
          ))}
        </ButtonGroup>
      )}
      {open && <RuleSheet placeName="" line="Activities" name={open.name} blocks={activityBlocks(open)} onClose={() => setOpen(null)} />}
      {commonOpen && <CommonActivities actions={common} onClose={() => setCommonOpen(false)} />}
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

/** PL9's loading: still bars where the cards will be, one in each column, so nothing jumps when they arrive. */
export function PlayersSceneLoading() {
  return (
    <PlayersScenePage
      left={
        <PlayersSceneCard>
          <SkeletonRows rows={3} label="Loading where you are" />
        </PlayersSceneCard>
      }
      right={
        <PlayersSceneCard>
          <SkeletonRows rows={3} label="Loading the marching order" />
        </PlayersSceneCard>
      }
    />
  );
}

/** Why Campaign Rules opens nothing in the GM's view as a player (hard rule 10: it stays tappable and says why). */
export const CAMPAIGN_RULES_GM_VIEW = 'The player opens the campaign\'s rules from their own Scene. Yours are in the Rules tab.';

/**
 * Campaign Rules (sl-12, sb-3; 81-1): the tile beside the caller's holds only this button, the scales beside its word,
 * worded apart from the place's Area Rules (sl-10). A tap opens the player's read-only rules browser for the whole
 * campaign, the ⋯'s own Setting rules screen, as built (05 "Browsing setting rules"). Where no player's menu stands
 * (the GM's view as a player) it stays tappable and says why.
 */
export function CampaignRulesButton() {
  const open = useCampaignRules();
  const blocked = useBlockedSheet();
  return (
    <>
      <StackedButton icon="scales" label="Campaign Rules" wide className="players-rules__campaign" onClick={() => (open ? open() : blocked.explain("Can't open the rules here", CAMPAIGN_RULES_GM_VIEW))} />
      {blocked.sheet}
    </>
  );
}
