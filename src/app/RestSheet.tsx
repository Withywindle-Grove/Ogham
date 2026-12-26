// The rest sheets' shared parts (loop 9b, MP-3 #991; spec magic-tab-memorise-and-pray, The screens; page 84, frames
// 84-C1, 84-C2 and 84-P2, approved 2026-12-10, the tablet frames redrawn and approved 2026-12-17, `redraw-17-dec`).
// Memorise (MP-3) draws with them; Pray (MP-4) reuses them. Drawn only: the facts come from `spellSheetView`
// (memorisePray.ts), the taps go to the caller.
//   restLevelHeading   a level's heading, "Level 1, 3 a day" ("Level 2, withheld")
//   RestSpellRow       a spell's row: its name and line, its stepper, and a reversible spell's two ways (84-C1)
//   RestWithheldRow    a spell of a level the patron withholds (84-D2): greyed, "withheld by …", its why behind ⓘ
//   RestSheetFoot      the foot: "Rules: … ›" at the left, then the buttons, two or more one group (56 px, mt-18)
//   RestSheet          the sheet: the title, the rule behind ⓘ, a Notice where one is given, the levels, the foot
import type { ReactNode } from 'react';
import type { SpellSheetLevel, SpellSheetStep, SpellSheetView } from '../modules/characters/memorisePray.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { BookTypeScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import type { IconName } from '../ui/icons.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { InfoWords } from '../ui/InfoWords.tsx';
import { ButtonRow, ListRow, RowList, StackedButton, Stepper } from '../ui/parts.tsx';
import './RestSheet.css';

/**
 * A level's heading (`redraw-17-dec`: the count in the heading, the steppers say what is chosen): "Level 1, 3 a day"
 * ("Level 2, withheld"). The frames' "·" is a comma here (06, words rule 11: no middle dot), as every level line says it.
 */
export const restLevelHeading = (title: string, l: Pick<SpellSheetLevel, 'slots' | 'withheld'>) => `${title}, ${l.withheld ? 'withheld' : `${l.slots} a day`}`;

/** A reversible spell chosen at the cast (84-D1): its row's line says so, and it has no switch. */
export const AT_CAST_LINE = '⇄ reversible, chosen at the cast';

/** The way a reversible row shows: the way of every copy chosen, else the way picked for the next +; null when its copies are chosen both ways. */
export type RowWay = 'normal' | 'reversed' | null;

/** One spell's row (84-C1): the name, bold when chosen; its line; the stepper; a reversible spell's two ways under it. */
export function RestSpellRow({
  step,
  level,
  name,
  line,
  way,
  onWay,
  onMore,
  onFewer,
  onOpen,
}: {
  step: SpellSheetStep;
  level: Pick<SpellSheetLevel, 'full' | 'empty'>;
  name: string;
  /** The spell's quiet line ("5 turns, 30 ft"), or ''. */
  line: string;
  /** The way shown on a row whose way is chosen here (`step.way`); ignored otherwise. */
  way: RowWay;
  onWay: (reversed: boolean) => void;
  onMore: () => void;
  onFewer: () => void;
  onOpen: () => void;
}) {
  // A spell whose way is chosen at the cast reads that alone, no range words (84-D1; review of PR 1320, finding 6).
  const sub = step.atCast ? AT_CAST_LINE : line;
  // + stops where it would be refused (the level is full, or the class takes no second copy) and still answers why
  // (never a disabled button): `onLimit` sends both ends to the caller's pop-up.
  const max = step.refusal ? step.count : step.count + level.empty;
  const row = (
    <ListRow
      // Every name bold, chosen or not (84-C1, 84-D1, 84-P2 draw "Ward of the fen" at 0 bold; finding 6).
      title={<b className="rest-row__chosen">{name}</b>}
      {...(sub ? { sub } : {})}
      openLabel={[name, sub].filter(Boolean).join(', ')}
      onOpen={onOpen}
      control={<Stepper label={name} value={step.count} min={0} max={max} onChange={(n) => (n > step.count ? onMore() : onFewer())} onLimit={(side) => (side === 'max' ? onMore() : onFewer())} />}
    />
  );
  if (!step.way) return row;
  const reversedName = step.way.reversedName || `${name}, reversed`;
  return (
    <div className="rest-row rest-row--ways">
      {row}
      <div className="rest-row__way">
        <ButtonRow
          label={`Memorise ${name} as`}
          small
          sides
          options={[
            { value: 'normal', label: name },
            { value: 'reversed', label: reversedName },
          ]}
          value={way}
          onChange={(v) => onWay(v === 'reversed')}
        />
      </div>
    </div>
  );
}

/**
 * A spell of a level the patron withholds (84-D2, redrawn): its name greyed and ⓘ, no stepper. "withheld by the Lantern
 * Saint" is moved behind ⓘ: the ⓘ's words and the row's spoken name, not a line on the row (review of PR 1320, finding 2).
 */
export function RestWithheldRow({ name, by, onOpen }: { name: string; by: string; onOpen: () => void }) {
  return (
    <div className="rest-row--withheld">
      <ListRow title={name} openLabel={`${name}, ${withheldLine(by)}`} onOpen={onOpen} control={<InfoWords title={`${name} is withheld`} words={withheldWhy(by)} />} />
    </div>
  );
}

/** A withheld spell's line and its ⓘ's words (84-D2), `by` the patron as said in a sentence ("the Lantern Saint"). */
export const withheldLine = (by: string) => `withheld by ${by}`;
export const withheldWhy = (by: string) => `Withheld by ${by} until you atone.`;

/** A foot button: its words, its icon (left of the words), and its tap. */
export interface RestButton {
  label: string;
  icon: IconName | SetIconName;
  onClick: () => void;
  /** The sheet's accent (Memorise, Pray); else the plain button. */
  primary?: boolean;
}

/** The foot (84-C1, 84-C2): "Rules: Memorising spells ›" at the left where the chapter has it, the buttons at the right, two or more one group. */
export function RestSheetFoot({ rules, buttons }: { rules: { label: string; onOpen: () => void } | null; buttons: readonly RestButton[] }) {
  const drawn = buttons.map((b) => <StackedButton key={b.label} icon={b.icon} label={b.label} variant={b.primary ? 'primary' : 'secondary'} onClick={b.onClick} />);
  return (
    // The dialog's foot (`.dialog__actions`), so it stays in view at the sheet's bottom while the levels scroll (FX2-7).
    <div className="rest-sheet__foot dialog__actions">
      {rules && (
        <button type="button" className="button-quiet rest-sheet__rules" onClick={rules.onOpen}>
          {`Rules: ${rules.label} ›`}
        </button>
      )}
      <div className="rest-sheet__buttons">{drawn.length > 1 ? <ButtonGroup>{drawn}</ButtonGroup> : drawn}</div>
    </div>
  );
}

/** The level with no spell to put in its slots: one short line in place of its rows (as Prepare says it). */
const nothingAt = (title: string) => `Nothing to choose at ${title.toLowerCase()}.`;

/**
 * Memorise's (or Pray's) sheet as drawn (84-C1, 84-C2, 84-P2): the title with the rule behind ⓘ (`info`, its words the
 * ⓘ's name; `redraw-17-dec`) and ✕; a Notice where one is given (84-C2's book not at hand); each level of `view`,
 * "Level 1, 3 a day", a row a spell; `note` in place of the levels (an empty book); then the foot. Every line takes
 * the larger reading size (mt-35). A sheet from the foot on a phone (84-P2). `children` are its pop-ups.
 */
export function RestSheet({
  title,
  info,
  notice,
  note,
  withheldBy = '',
  view,
  levelTitle,
  nameOf,
  lineOf,
  wayOf,
  onWay,
  onMore,
  onFewer,
  onOpen,
  rules,
  buttons,
  onClose,
  preview = false,
  children,
}: {
  title: string;
  /** The rule, behind the head's ⓘ; null: no ⓘ (84-D2, where the standing's Notice stands in its place). */
  info: string | null;
  /** A Notice over the levels (84-C2: the book not at hand); its levels are then none. */
  notice?: ReactNode;
  /** A note that stands alone in place of the levels with nothing to choose (an empty book). */
  note?: string | null;
  /** The patron as said in a sentence ("the Lantern Saint"), for a withheld level's rows (84-D2); Pray gives it. */
  withheldBy?: string;
  view: Pick<SpellSheetView, 'levels'>;
  levelTitle: (level: number) => string;
  nameOf: (spell: string, level: number, inPack: boolean) => string;
  lineOf: (spell: string, level: number, inPack: boolean) => string;
  wayOf: (step: SpellSheetStep, l: SpellSheetLevel) => RowWay;
  onWay: (step: SpellSheetStep, l: SpellSheetLevel, reversed: boolean) => void;
  onMore: (step: SpellSheetStep, l: SpellSheetLevel) => void;
  onFewer: (step: SpellSheetStep, l: SpellSheetLevel) => void;
  onOpen: (spell: string, level: number) => void;
  rules: { label: string; onOpen: () => void } | null;
  buttons: readonly RestButton[];
  onClose: () => void;
  preview?: boolean;
  children?: ReactNode;
}) {
  // An empty book's note stands alone (as Prepare's): only a level with a stepper to tap stays under it.
  const levels = note ? view.levels.filter((l) => l.steps.length > 0) : view.levels;
  return (
    <BookTypeScope.Provider value>
      <SheetScope.Provider value>
        <Dialog label={title} onClose={onClose} preview={preview} largeTitle {...(info ? { headAction: <InfoWords title={title} words={info} /> } : {})}>
          <div className="rest-sheet">
            {notice}
            {note && <p className="rest-sheet__note">{note}</p>}
            {levels.map((l) => {
              const heading = restLevelHeading(levelTitle(l.level), l);
              return (
                <section key={l.level} className="rest-sheet__level" aria-label={heading}>
                  <h3 className="rest-sheet__heading">{heading}</h3>
                  {l.steps.length === 0 ? (
                    <p className="rest-sheet__note">{nothingAt(levelTitle(l.level))}</p>
                  ) : l.withheld ? (
                    <RowList>
                      {l.steps.map((step) => (
                        <RestWithheldRow key={step.spell} name={nameOf(step.spell, l.level, step.inPack)} by={withheldBy} onOpen={() => onOpen(step.spell, l.level)} />
                      ))}
                    </RowList>
                  ) : (
                    <RowList>
                      {l.steps.map((step) => (
                        <RestSpellRow
                          key={step.spell}
                          step={step}
                          level={l}
                          name={nameOf(step.spell, l.level, step.inPack)}
                          line={lineOf(step.spell, l.level, step.inPack)}
                          way={wayOf(step, l)}
                          onWay={(reversed) => onWay(step, l, reversed)}
                          onMore={() => onMore(step, l)}
                          onFewer={() => onFewer(step, l)}
                          onOpen={() => onOpen(step.spell, l.level)}
                        />
                      ))}
                    </RowList>
                  )}
                </section>
              );
            })}
            <RestSheetFoot rules={rules} buttons={buttons} />
          </div>
          {/* Its pop-ups keep their own form (CLAUDE.md, Things Claude gets wrong). */}
          <SheetScope.Provider value={false}>{children}</SheetScope.Provider>
        </Dialog>
      </SheetScope.Provider>
    </BookTypeScope.Provider>
  );
}
