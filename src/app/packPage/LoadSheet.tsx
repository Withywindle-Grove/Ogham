// Load's pop-up (docs/specs/pack-tab.md, PKT11; #1885; page 100, 100-P24, P25, Q24, Q25, approved 2026-12-22): the load
// and its limit, each level with its two speeds, what moves the limit, and every thing by weight.
//   - Past the limit the words are the app's, "Overburdened: Cannot move!", never the pack's (pkb-26), whose own words
//     stand in the rule, behind the book.
//   - With `acts` a row opens its thing and its minus drops one; without (the full sheet, creation's Gear) it is read.
//   - Armour mode and two bands keep `BurdenSheet` ("7 keep"): `hasLoadSheet` says which.
import { useEffect, useRef, type ReactNode } from 'react';
import { abilityNames } from '../../modules/characters/creation.ts';
import type { CarriedLoad, EncumbranceRules, LoadUnit, ScoreMove, Tier } from '../../modules/inventory/encumbrance.ts';
import { denominationsOf, metalHeld } from '../../modules/inventory/coinWords.ts';
import type { InventoryLine } from '../../modules/inventory/inventory.ts';
import type { LoadRow, LoadThings } from '../../modules/inventory/loadThings.ts';
import { turnAndRound } from '../../modules/inventory/packTabView.ts';
import { shownName, stackable, typeHidden, wornText } from '../../modules/inventory/packView.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { Dialog, SheetScope } from '../../ui/Dialog.tsx';
import { Icon } from '../../ui/icons.tsx';
import { LoadBar } from '../../ui/parts.tsx';
import { ThingRow } from '../../ui/ThingRow.tsx';
import { itemKindIcon } from '../itemKindIcon.ts';
import { barBands, num } from '../LoadSummary.tsx';
import { usePhone } from '../useWide.ts';
import { LoadMover } from './LoadMover.tsx';
import { LoadRule, ScoreMoveTile } from './LoadRules.tsx';
import './LoadSheet.css';

/** A load in one list, by weight or by slots: the only kind this pop-up draws. */
export type ListedLoad = Extract<CarriedLoad, { mode: 'coin' | 'slot' }>;

export const hasLoadSheet = (load: CarriedLoad): load is ListedLoad => (load.mode === 'coin' || load.mode === 'slot') && !load.bands;

export interface LoadActs {
  onThing: (line: InventoryLine) => void;
  /** Null where the reader can't open the purse. */
  onPurse: (() => void) | null;
  /** Drops one; null for who may not change the pack. */
  onDrop: ((line: InventoryLine) => void) | null;
}

const UNITS: Record<ListedLoad['mode'], LoadUnit> = { coin: { one: 'coin', many: 'coins' }, slot: { one: 'slot', many: 'slots' } };

/** A level: its name, where it ends, and its speeds; the pack's own words where they give no figure. */
function Level({ tier, mine }: { tier: Tier; mine: boolean }) {
  const speed = turnAndRound(tier.movement);
  const figure = (n: number) => [num(n), speed?.unit].filter(Boolean).join(' ');
  return (
    <li className={mine ? 'tile-surface load-level load-level--mine' : 'tile-surface load-level'}>
      {tier.label && <b className="load-level__name">{tier.label}</b>} <span className="load-level__limit">up to {num(tier.max)}</span>{' '}
      {mine && <span className="visually-hidden">, yours, </span>}
      {speed ? (
        <span className="load-level__speeds">
          <span className="load-level__speed">
            <Icon name="leather-boot" size={20} />
            <span className="visually-hidden">Exploring </span>
            {figure(speed.turn)}
          </span>{' '}
          {speed.round !== null && (
            <span className="load-level__speed load-level__speed--combat">
              <Icon name="crossed-swords" size={20} />
              <span className="visually-hidden">Combat </span>
              {figure(speed.round)}
            </span>
          )}
        </span>
      ) : (
        <span className="load-level__words">{tier.movement || tier.effect}</span>
      )}
    </li>
  );
}

export function LoadSheet({
  load,
  rules,
  things,
  setting,
  gm = false,
  acts = null,
  onClose,
}: {
  load: ListedLoad;
  rules: EncumbranceRules;
  things: LoadThings;
  setting: CampaignSetting;
  /** The GM's own view: a hidden thing has its true icon, and a rule the pack keeps for the GM shows. */
  gm?: boolean;
  acts?: LoadActs | null;
  onClose: () => void;
}) {
  const phone = usePhone();
  const list = useRef<HTMLUListElement>(null);
  const { rows, movers } = things;
  // The row that had the focus went with its thing: the keyboard stays in the pop-up.
  useEffect(() => {
    if (document.activeElement === document.body) list.current?.focus({ preventScroll: true });
  }, [rows.length]);

  const unit = (load.mode === 'coin' ? rules.coin : rules.slot)?.unit ?? UNITS[load.mode];
  const most = load.capacity ?? load.load;
  const bar = barBands(load, rules);
  const levels = bar?.tiers ?? [];
  const mine = load.over ? -1 : levels.findIndex((t) => load.load <= t.max);
  const speeds = levels.flatMap((t) => turnAndRound(t.movement) ?? []);
  const score: ScoreMove | null = load.scoreMove ?? null;

  const key = speeds.length > 0 && (
    <p className="load-key">
      <span>
        <Icon name="leather-boot" size={20} />
        Exploring, a turn
      </span>{' '}
      {speeds.some((s) => s.round !== null) && (
        <span className="load-key__combat">
          <Icon name="crossed-swords" size={20} />
          Combat, a round
        </span>
      )}
    </p>
  );
  const alert = load.over && (
    <p className="load-alert">
      <span>Overburdened:</span> <span>Cannot move!</span>
    </p>
  );

  const rowOf = (row: LoadRow): ReactNode => {
    const shared = { star: false as const, weight: num(row.weight), weightWord: load.mode === 'coin' ? 'weight' : unit.many };
    if (row.kind === 'small') return <ThingRow {...shared} icon="swap-bag" name="Small gear" />;
    const metal = row.kind === 'purse' ? metalHeld(denominationsOf(setting.rulesSets), row.coins) : undefined;
    if (row.kind === 'purse') return <ThingRow {...shared} icon="two-coins" tone={metal ? `coin-${metal}` : 'quiet'} name="Purse" {...(acts?.onPurse ? { onOpen: acts.onPurse } : {})} />;
    const { line, holds } = row;
    const icon = itemKindIcon(line, { rules, typeHidden: typeHidden(line, gm) });
    const name = shownName(line.name);
    const drop = acts?.onDrop;
    return (
      <ThingRow
        {...shared}
        icon={icon}
        tone={icon === 'crystal-wand' ? 'magic' : 'quiet'}
        name={name}
        count={stackable(line) && line.qty > 1 ? line.qty : null}
        {...(acts ? { onOpen: () => acts.onThing(line) } : {})}
        end={
          acts && drop ? (
            // What is in a bag would go with it, so its minus opens the bag.
            <button type="button" className="load-drop" aria-label={holds ? `Open ${name}: it holds something` : line.qty > 1 ? `Drop 1 ${name}` : `Drop ${name}`} onClick={() => (holds ? acts.onThing(line) : drop(line))}>
              <Icon name="minus" size={24} />
            </button>
          ) : null
        }
      />
    );
  };

  return (
    <SheetScope.Provider value>
      <Dialog
        wide
        label="Load"
        onClose={onClose}
        firstRow={
          <div className="dialog__line">
            <div className="load-head">
              <p className={load.over ? 'load-head__figure load-head__figure--over' : 'load-head__figure'}>
                <b>{num(load.load)}</b> <span>{`${load.capacity !== null ? `of ${num(load.capacity)} ` : ''}${most === 1 ? unit.one : unit.many}`}</span>
              </p>
              {!phone && key}
            </div>
            {!phone && alert}
            <LoadRule rules={rules} overMax={load.overMax} setting={setting} gm={gm} />
          </div>
        }
      >
        {phone && key}
        {phone && alert}
        <div className={load.over ? 'load-levels load-levels--over' : 'load-levels'}>
          {bar && <LoadBar load={load.load} limits={bar.limits} over={load.over} />}
          {levels.length > 0 && (
            <ul className="load-levels__tiles" aria-label="Levels">
              {levels.map((tier, i) => (
                <Level key={tier.max} tier={tier} mine={i === mine} />
              ))}
            </ul>
          )}
        </div>
        {(movers.length > 0 || score) && (
          <div className={movers.length + (score ? 1 : 0) > 1 ? 'load-movers load-movers--two' : 'load-movers'} role="group" aria-label="What changes the limit">
            {movers.map(({ line, amount }) => (
              <LoadMover
                key={line.id}
                icon={itemKindIcon(line, { rules, typeHidden: typeHidden(line, gm) })}
                name={shownName(line.name)}
                state={wornText(line)}
                amount={amount}
                onOpen={acts ? () => acts.onThing(line) : undefined}
              />
            ))}
            {score && rules.scoreLimit && <ScoreMoveTile name={abilityNames(setting.rulesSets)(score.ability).long} move={score} rule={rules.scoreLimit} unit={unit} setting={setting} />}
          </div>
        )}
        {rows.length > 0 ? (
          <ul className={acts ? 'tile-surface load-things load-things--acts' : 'tile-surface load-things'} aria-label="What you carry, heaviest first" ref={list} tabIndex={0} data-scroll-stop="">
            {rows.map((row) => (
              <li key={row.kind === 'thing' ? row.line.id : row.kind}>{rowOf(row)}</li>
            ))}
          </ul>
        ) : (
          <p className="auth__meta">Nothing yet</p>
        )}
      </Dialog>
    </SheetScope.Provider>
  );
}
