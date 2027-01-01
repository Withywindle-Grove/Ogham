// What a weapon and an item put in the one pop-up of a thing (docs/specs/player-tab.md, PLT3; #1836; ptb-24, ptb-27,
// ptb-28; page 99, 99-P18, P21, Q10, Q11; page 100, 100-P26, Q26), opened from the new Player tab's left: what is left
// now with the thing's own button; a weapon's grip, its rolls with their parts, its range and qualities; the book's
// words. No weight, value or slot (tfh-1). On the Pack tab (#1875) `pack` adds the places, a stack's − and +, Empty, and
// the thing's value or cost (#2224). `ItemRow` says what the thing can do and `ItemSheet` holds its commands.
import { Fragment, type ReactNode } from 'react';
import type { AttackRoll } from '../modules/characters/play.ts';
import { rangeWords, type InflictedCondition, type WeaponRange } from '../modules/inventory/weaponModes.ts';
import type { ItemFields } from '../modules/library/itemFields.ts';
import type { LightRule } from '../modules/library/lightRule.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import type { HandRowAct } from '../ui/HandRow.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { Breakdown, ButtonRow, StackedButton, WarningLine } from '../ui/parts.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { PlaceTiles, type PlaceTile } from '../ui/PlaceTiles.tsx';
import { RuleBook } from '../ui/RuleBook.tsx';
import { ThingPopUp } from '../ui/ThingPopUp.tsx';
import { OnlyAtTimes } from '../ui/AtTimes.tsx';
import { atTimesRows, FaceFigure, rollFace } from './WeaponInHand.tsx';
import './ItemPopUp.css';

/** How a weapon is used now, one side for each way (its grip, its stance, the kinds of arrow it has). */
export interface WayChoice {
  label: string;
  options: { value: string; label: string }[];
  value: string | null;
  onPick: (value: string) => void;
}

export interface WeaponPart {
  choice: WayChoice | null;
  rolls: readonly AttackRoll[];
  /** The figure in words, for a weapon whose parts aren't known. */
  figure: string | null;
  range: WeaponRange | null;
  qualities: readonly string[];
  inflicts: readonly InflictedCondition[];
}

/** What `ItemRow` knows of the thing, for its pop-up. */
export interface ItemPopUpPart {
  icon: SetIconName | 'gem';
  /** A weapon in hand: the sword in ink, and Put away at the foot. */
  inHand: boolean;
  /** The icon's colour on the Pack tab (100-P5, P26); left out, ink for a weapon in hand, else quiet. */
  look?: 'weapon' | 'spell' | 'item';
  /** What is left now, or null. */
  left: ReactNode;
  /** Its own button. A saved act closes the pop-up; one that can't be done says why and leaves it open. */
  act: HandRowAct | null;
  weapon: WeaponPart | null;
  /** The burning light's own rows (Refill, Use a charge; lsc-3, 91-R5). */
  rows: ReactNode;
  /** The book's words on the light it is (#2463), behind the open book in the head; null or left out for none. */
  rule?: LightRule | null;
}

/** What the Pack tab adds (#1875; docs/specs/pack-tab.md, PKT5; 100-P5 to P8, P27). */
export interface PackPart {
  /** A stack's − and +, where the reader may change it. */
  count: ReactNode;
  /** What the count is of ("left, weight 5 each"), or how full a bag is; before what else is left. */
  counted: ReactNode;
  /** A bag's own weight ("20, empty"), with the word heard for a weight. */
  ownWeight: { label: string; value: string } | null;
  /** What it is worth ("Value 40 herons") or costs, as its reader may know it; null for none (B2; #2224). */
  price: { label: string; value?: string | undefined } | null;
  /** A bag's Empty; null for a thing that holds nothing, or where the reader may not. */
  onEmpty: ((button: Element) => void) | null;
  /** What a service in a town answered on it (#2682), after the words. */
  answers: ReactNode;
  /** The GM's own rows and what a starting count is rolled with, between the words and the places. */
  rows: ReactNode;
  places: readonly PlaceTile[];
  /** The conditions on the thing, as rows (#1877; 100-P9); null for none. */
  conditions: ReactNode;
  /** Take, in the Party Stash (#1881; 100-P18); null everywhere else, and where nobody takes. */
  onTake?: (() => void) | null;
}

export function ItemPopUp({
  part,
  draw = null,
  name,
  spark,
  star,
  problem,
  words,
  fields,
  changed,
  source,
  onPutAway,
  onAlter = null,
  onGive,
  onDrop,
  onClose,
  pack = null,
}: {
  part: ItemPopUpPart;
  /** Draw, on a thing with a table of its own to use (100-P30; `useItemDraw`): how many rows it has, and its button. */
  draw?: { count: string; act: HandRowAct } | null;
  /** On the Pack tab only: the Player tab's pop-up has none of it. */
  pack?: PackPart | null;
  name: string;
  /** The Spark before the name, for a reader who knows it is magic. */
  spark?: ReactNode;
  star?: ReactNode;
  /** Worn or held against the rules: the reason. */
  problem: string | null;
  /** The thing's own words, as paragraphs. */
  words: ReactNode;
  fields: Pick<ItemFields, 'lines' | 'qualities'>;
  /** What the campaign's rules changed on it. */
  changed: readonly string[];
  source: string | null;
  /** Null where the reader may not do it. */
  onPutAway: (() => void) | null;
  /** Alter condition (#1877), on the Pack tab. */
  onAlter?: (() => void) | null;
  onGive: (() => void) | null;
  onDrop: (() => void) | null;
  onClose: () => void;
}) {
  const { weapon, act } = part;
  // A weapon names its qualities on one line, those that count in the way it is used now; any other thing, each its own.
  const named = weapon ? weapon.qualities : fields.qualities.filter((q) => !q.value).map((q) => q.label);
  const explained = fields.qualities.filter((q) => q.value);
  const look = part.look ?? (part.inHand ? 'weapon' : 'item');
  const left = [pack?.counted, part.left, draw?.count].filter(Boolean);
  return (
    <ThingPopUp
      name={name}
      icon={draw && !part.inHand ? 'cards' : part.icon}
      look={draw && look === 'item' ? 'spell' : look}
      spark={spark}
      star={
        part.rule ? (
          <>
            {star}
            <RuleBook {...part.rule} />
          </>
        ) : (
          star
        )
      }
      count={pack?.count}
      left={
        left.length > 0 && (
          <>
            {left.map((what, i) => (
              <Fragment key={i}>
                {i > 0 && ', '}
                {what}
              </Fragment>
            ))}
          </>
        )
      }
      empty={pack?.onEmpty && <StackedButton icon="export" label="Empty" aria-label={`Empty ${name}`} onClick={() => pack.onEmpty!(tappedButton()!)} />}
      act={
        (act || draw) && (
          <>
            {act && <StackedButton icon={act.icon} label={act.word} aria-label={act.name} onClick={act.onAct} />}
            {draw && <StackedButton icon={draw.act.icon} label={draw.act.word} aria-label={draw.act.name} aria-haspopup="dialog" onClick={draw.act.onAct} />}
          </>
        )
      }
      rolls={
        weapon && (
          <>
            {weapon.choice && <WaySwitch choice={weapon.choice} />}
            <WeaponRolls rolls={weapon.rolls} figure={weapon.figure} />
            <OnlyAtTimes rows={atTimesRows(weapon.rolls)} />
          </>
        )
      }
      conditions={pack?.conditions}
      source={source}
      places={
        pack && (
          <>
            {pack.answers}
            {pack.rows}
            {pack.places.length > 0 && <PlaceTiles label={`Move ${name} to`} places={pack.places} />}
          </>
        )
      }
      condition={onAlter && <StackedButton icon="anvil-impact" label="Alter condition" aria-label={`Alter condition of ${name}`} aria-haspopup="dialog" onClick={onAlter} />}
      foot={
        (onPutAway || pack?.onTake || onGive || onDrop) && (
          <>
            {onPutAway && <StackedButton icon="knapsack" label="Put away" aria-label={`Put away ${name}`} onClick={onPutAway} />}
            {pack?.onTake && <StackedButton icon="knapsack" label="Take" aria-label={`Take ${name}`} onClick={pack.onTake} />}
            {onGive && <StackedButton icon="open-palm" label="Give" aria-label={`Give ${name}`} aria-haspopup="dialog" onClick={onGive} />}
            {onDrop && <StackedButton icon="drop-weapon" label="Drop" aria-label={`Drop ${name}`} onClick={onDrop} />}
          </>
        )
      }
      onClose={onClose}
    >
      {problem && (
        <p className="item-popup__line" role="note">
          <WarningLine>{problem}</WarningLine>
        </p>
      )}
      {words}
      {fields.lines.map((line, n) => (
        <Labelled key={n} label={line.label}>
          {line.value && plainLinks(line.value)}
        </Labelled>
      ))}
      {pack?.ownWeight && <Labelled label={pack.ownWeight.label}>{pack.ownWeight.value}</Labelled>}
      {pack?.price && <Labelled label={pack.price.label}>{pack.price.value}</Labelled>}
      {weapon?.range && <Labelled label="Range">{rangeWords(weapon.range)}</Labelled>}
      {named.length > 0 && <Labelled label="Qualities">{named.join(', ')}</Labelled>}
      {explained.length > 0 && (
        <ul className="item-popup__qualities">
          {explained.map((q) => (
            <li key={q.label}>
              <b>{q.label}.</b> {plainLinks(q.value!)}
            </li>
          ))}
        </ul>
      )}
      {weapon?.inflicts.map((c) => (
        <Labelled key={c.name} label="Inflicts">
          {c.note ? `${c.name}. ${c.note}` : c.name}
        </Labelled>
      ))}
      {changed.length > 0 && <p className="item-popup__line">Changed by your rules: {changed.join('; ')}.</p>}
      {part.rows}
    </ThingPopUp>
  );
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p className="book-line item-popup__line">
      <span className="book-label">{label}</span> {children}
    </p>
  );
}

/** The grip switch (ptb-27; 99-P18): the row of choices at the whole width. */
function WaySwitch({ choice }: { choice: WayChoice }) {
  return (
    <div className="item-popup__way">
      <ButtonRow label={choice.label} options={choice.options} value={choice.value} onChange={(value) => (value === choice.value ? undefined : choice.onPick(value))} />
    </div>
  );
}

/** The rolls, to hit first, each a tile with its parts under it (99-P18). */
function WeaponRolls({ rolls, figure }: { rolls: readonly AttackRoll[]; figure: string | null }) {
  if (rolls.length === 0) return <p className="item-popup__line">{figure ?? 'This weapon has no figures in the setting rules.'}</p>;
  return (
    <div className="item-popup__rolls">
      {rolls.map((roll, n) => {
        const face = rollFace(roll);
        return (
          <section key={n} className="tile-surface item-popup__roll" aria-label={roll.line}>
            <p className="item-popup__figure">
              <FaceFigure face={face} size={24}>
                <b>{face.figure}</b>
              </FaceFigure>{' '}
              {face.label}
            </p>
            {roll.lineNote && <p className="item-popup__note">{roll.lineNote}</p>}
            {/* One die reads "d6", as the figure above it does (99-P18). */}
            {roll.parts.length > 0 && <Breakdown rows={roll.parts.map((p) => ({ ...p, value: p.value.replace(/^1(?=d\d)/, '') }))} />}
            {roll.notes?.map((note) => (
              <p key={note} className="item-popup__note">
                {note}
              </p>
            ))}
          </section>
        );
      })}
    </div>
  );
}
