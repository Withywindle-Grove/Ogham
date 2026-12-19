// The Pack tab's tiles (spec pack-tab-lists-and-rules, The tiles; page 85, frames 85-A1, 85-A2, 85-P1, approved
// 2026-12-10; la-9's bento on the Tile grid; LR-6, #1027): Load and movement across (the band, the feet a turn, the
// load bar with the bands named, the line under it; the tap opens the built burden pop-up), Heaviest (the three
// heaviest, each a tap to its sheet), Purse (its button opens the built purse sheet), Party stash (its button opens the
// stash's screen) and Made by you (what waits for the GM, left out when nothing waits). No tile explains itself (pt-16).
// Then Equipment rules and Equipment lists as one button group across the column (la-4; LR-9, #1030); on a phone
// "Rules" and "Lists" (85-P1).
import { useState, type ReactNode } from 'react';
import type { CarriedLoad, EncumbranceRules } from '../modules/inventory/encumbrance.ts';
import type { PackTabView } from '../modules/inventory/packTabView.ts';
import { countWords, shownName, stackable } from '../modules/inventory/packView.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Icon } from '../ui/icons.tsx';
import { usePhone } from './useWide.ts';
import { LoadBar, StackedButton, SyncTag, ValueReturn } from '../ui/parts.tsx';
import { NewTag } from './PackParts.tsx';
import { Tile, TileGrid } from '../ui/TileGrid.tsx';
import { BurdenSheet, LoadSummary, barBands, num, outOf, type TreasureControl } from './LoadSummary.tsx';
import { itemCount, tierWords } from './packHelpers.ts';
import { BURDEN_HEADING } from '../modules/inventory/burdenWords.ts';

/**
 * The line under the load bar (85-A1): "173 of 1,000 coins’ weight, 40 ft a round in a fight, Laden at 250" (words rule
 * 11: commas, not dots). With coin in the purse it says how much of the load is coin (FB-11): "2,620 of 1,600 coins’
 * weight, 2,500 of them coin, …".
 */
export function loadTileLine(load: Extract<CarriedLoad, { mode: 'coin' | 'slot' }>, rules: EncumbranceRules, round: { round: number | null; unit: string } | null): string {
  const bar = barBands(load, rules);
  const at = load.over || !bar ? -1 : bar.tiers.findIndex((t) => load.load <= t.max);
  const next = bar && at >= 0 ? bar.tiers[at + 1] : undefined;
  return [
    `${outOf(load.load, load.capacity)} coins’ weight`,
    load.coins ? `${num(load.coins)} of them coin` : null,
    round?.round != null ? `${num(round.round)} ${round.unit} a round in a fight` : null,
    next?.label && bar ? `${next.label} at ${num(bar.tiers[at]!.max)}` : null,
  ]
    .filter(Boolean)
    .join(', ');
}

/**
 * Load and movement (85-A1): the whole tile is one button that opens the burden's levels (the built `BurdenSheet`, until
 * loop 10c redraws it). By weight the tile is drawn as page 85 draws it; slots and armour keep the built `LoadSummary`
 * inside the tile, which opens the same pop-up.
 */
function LoadTile({ load, rules, from, move, treasure }: { load: CarriedLoad; rules: EncumbranceRules; from: string[]; move: PackTabView['tiles']['move']; treasure?: TreasureControl }) {
  const [open, setOpen] = useState(false);
  if (load.mode === 'none') return null;
  const heading = rules.heading ?? BURDEN_HEADING;
  if (load.mode !== 'coin')
    return (
      <Tile cols={4} phone="full" label="Load and movement" className="pack-tiles__load">
        <LoadSummary load={load} rules={rules} from={from} treasure={treasure} levelsPopUp bandNames />
      </Tile>
    );
  const bar = barBands(load, rules);
  const band = tierWords(load);
  const turn = move && !load.over ? `${num(move.turn)} ${move.unit} a turn` : null;
  const line = loadTileLine(load, rules, load.over ? null : move);
  return (
    <Tile cols={4} phone="full" look="static" flush className="pack-tiles__load">
      <button
        type="button"
        className="pack-tiles__load-button"
        aria-haspopup="dialog"
        aria-label={`Load and movement: ${[band, turn, line].filter(Boolean).join(', ')}. Open the levels`}
        onClick={() => setOpen(true)}
      >
        <span className="tile__label pack-tiles__label">
          Load and movement
          <Icon name="chevron" size={20} />
        </span>
        <span className="pack-tiles__load-top">
          <span className={load.over ? 'tile__figure pack-tiles__band pack-tiles__band--over' : 'tile__figure pack-tiles__band'}>{band}</span>
          {turn && <span className="tile__figure pack-tiles__turn">{turn}</span>}
        </span>
        {bar && <LoadBar load={load.load} limits={bar.limits} over={load.over} {...(bar.names ? { names: bar.names } : {})} />}
        <span className="tile__line">{line}</span>
      </button>
      {open && <BurdenSheet load={load} rules={rules} from={from} treasure={treasure} heading={heading} onClose={() => setOpen(false)} />}
    </Tile>
  );
}

const heavyName = (line: PackTabView['tiles']['heaviest'][number]['line']) => (stackable(line) && line.qty > 1 ? countWords(line, line.qty) : shownName(line.name));

/** A tile whose button sits at its right (Purse, Stash; pt-50: an icon button, no "…"). */
function ButtonTile({ label, figure, line, button, className }: { label: string; figure: ReactNode; line?: ReactNode; button: ReactNode; className: string }) {
  return (
    <Tile cols={2} label={label} figure={figure} line={line} className={`pack-tiles__with-button ${className}`}>
      <span className="pack-tiles__button">{button}</span>
    </Tile>
  );
}

export function PackTabTiles({
  view,
  rules,
  from,
  treasure,
  onOpenItem,
  purse,
  stash,
  waiting,
  gear = null,
}: {
  view: PackTabView;
  rules: EncumbranceRules;
  from: string[];
  treasure?: TreasureControl;
  onOpenItem: (lineId: string) => void;
  /** The purse's words ("24 gold, 9 silver, 30 copper") and its sheet; null when this reader has no purse to show. */
  purse: { words: string; onOpen: () => void; isNew?: boolean; waiting?: boolean; returnedAt?: number } | null;
  /** The Party stash: what it holds and its screen; null where the stash is not this reader's way in. */
  stash: { things: string; coin: string | null; onOpen: () => void; waiting?: boolean; returnedAt?: number } | null;
  /** What waits for the GM: opens their list; null when nothing waits (the tile is left out). */
  waiting: { count: number; first: string; onOpen: () => void } | null;
  /** Equipment rules and Equipment lists (85-G1, 85-G2): their sheets; null leaves the group out. */
  gear?: { onRules: () => void; onLists: () => void } | null;
}) {
  const phone = usePhone();
  const [gold, ...coins] = purse ? purse.words.split(', ') : [];
  const heaviest = view.tiles.heaviest;
  return (
    <TileGrid label="Pack at a glance" className="pack-tiles">
      <LoadTile load={view.tiles.load} rules={rules} from={from} move={view.tiles.move} treasure={treasure} />
      {heaviest.length > 0 && (
        // Heaviest across the column, so Purse and Party Stash stand side by side under it (ff-10; 94-10B).
        <Tile cols={4} label="Heaviest" className="pack-tiles__heaviest">
          <ul className="pack-tiles__heavy">
            {heaviest.map((row) => (
              <li key={row.line.id}>
                <button type="button" className="pack-tiles__heavy-row" aria-haspopup="dialog" aria-label={`Heaviest: ${heavyName(row.line)}, ${num(row.weight)}`} onClick={() => onOpenItem(row.line.id)}>
                  <span className="pack-tiles__heavy-name">{heavyName(row.line)}</span>
                  <span className="pack-tiles__heavy-weight">{num(row.weight)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Tile>
      )}
      {purse && (
        <ButtonTile
          className="pack-tiles__purse"
          label="Purse"
          figure={
            <>
              <ValueReturn at={purse.returnedAt ?? 0}>{gold || 'No coin'}</ValueReturn>
              {purse.isNew && <NewTag />}
              {purse.waiting && <SyncTag waiting />}
            </>
          }
          line={coins.length > 0 ? coins.join(', ') : undefined}
          button={<StackedButton icon="two-coins" label="Purse" beside aria-haspopup="dialog" aria-label={`Purse: ${purse.words}${purse.isNew ? ', new' : ''}${purse.waiting ? ', waiting' : ''}`} onClick={purse.onOpen} />}
        />
      )}
      {stash && (
        <ButtonTile
          className="pack-tiles__stash"
          label="Party Stash"
          figure={
            <>
              <ValueReturn at={stash.returnedAt ?? 0}>{stash.things}</ValueReturn>
              {stash.waiting && <SyncTag waiting />}
            </>
          }
          line={stash.coin ?? undefined}
          button={<StackedButton icon="open-chest" label="Stash" beside aria-label={`Party Stash: ${stash.things}${stash.waiting ? ', waiting' : ''}`} onClick={stash.onOpen} />}
        />
      )}
      {waiting && (
        <Tile cols={2} flush className="pack-tiles__waiting">
          <button
            type="button"
            className="pack-tiles__waiting-button"
            aria-haspopup="dialog"
            aria-label={`Made by you: ${itemCount(waiting.count)} waiting for the GM, ${waiting.first}`}
            onClick={waiting.onOpen}
          >
            <span className="tile__label">Made by you</span>
            <span className="tile__figure">{`${waiting.count} waiting`}</span>
            <span className="tile__line">{waiting.first}</span>
          </button>
        </Tile>
      )}
      {gear && (
        <div className="pack-tiles__gear">
          <ButtonGroup>
            <StackedButton beside icon="scroll-unfurled" label={phone ? 'Rules' : 'Equipment rules'} aria-label="Equipment rules" aria-haspopup="dialog" onClick={gear.onRules} />
            <StackedButton beside icon="spell-book" label={phone ? 'Lists' : 'Equipment lists'} aria-label="Equipment lists" aria-haspopup="dialog" onClick={gear.onLists} />
          </ButtonGroup>
        </div>
      )}
    </TileGrid>
  );
}
