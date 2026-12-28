// The one pop-up of Memorise and Pray, as drawn (specs/magic-tab.md, MGT8; page 104, frames 104-C1 to C5, approved
// 2026-12-23, and Q6, Q7, the phone, 2026-12-24). The facts come from `spellSheetView` (memorisePray.ts), the taps go to
// `useRestChoice` (restChoice.tsx), which saves each one: there is no title, no foot and no button that saves.
//   the first row    the search, the rule book, ✕
//   the strip        a raised tile a level, its embers: lit for a chosen place, a cold ring for a free one
//   the list         the chosen level's spells by name: a plus, or − N + once chosen; the plus grey where it is refused
// A search looks through every level, and its lines then say which (as Copy a spell's lines do); a level's tile ends it.
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { CastingKind } from '../modules/characters/magicTabView.ts';
import type { SpellSheetLevel, SpellSheetStep } from '../modules/characters/memorisePray.ts';
import { BookTypeScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Embers } from '../ui/Embers.tsx';
import { Icon } from '../ui/icons.tsx';
import { ButtonRow } from '../ui/parts.tsx';
import { RuleBookButton } from '../ui/RuleBookButton.tsx';
import { searchDone } from '../ui/searchDone.ts';
import { nothingInBook } from './listLevelGroup.ts';
import { EMPTY_BOOK } from './PrepareScreen.tsx';
import './SpellLevelsSheet.css';

/** A reversible spell chosen at the cast (84-D1): its row's line says so, and it has no switch. */
const AT_CAST_LINE = '⇄ reversible, chosen at the cast';

/** The way a reversible row shows: the way of every copy chosen, else the way picked for the next +; null when its copies are chosen both ways. */
export type RowWay = 'normal' | 'reversed' | null;

/** Why + is refused at a level the patron withholds, `by` the patron as said in a sentence ("the Lantern Saint"). */
export const withheldWhy = (by: string) => `Withheld by ${by} until you atone.`;

/** The most tiles in one row of the strip (104-C3 draws six); more take two rows. */
const ONE_ROW = 6;

/** − N +, or the plus alone while the spell is not chosen. One plus for both, so the focus stays on it as the first copy is added. */
function SpellCounter({ name, step, onMore, onFewer }: { name: string; step: SpellSheetStep; onMore: () => void; onFewer: () => void }) {
  const plus = useRef<HTMLButtonElement>(null);
  const chosen = step.count > 0;
  return (
    <div className={['spell-counter', chosen && 'spell-counter--chosen', step.refusal && 'spell-counter--refused'].filter(Boolean).join(' ')} role="group" aria-label={name}>
      {chosen && (
        <button
          type="button"
          className="spell-counter__step"
          aria-label={`Less ${name}`}
          onClick={() => {
            // The last copy goes, and this button with it: the focus stays in the row.
            if (step.count === 1) plus.current?.focus();
            onFewer();
          }}
        >
          <Icon name="minus" size={20} />
        </button>
      )}
      <output className={chosen ? 'spell-counter__value' : 'visually-hidden'} aria-live="polite">
        {step.count}
      </output>
      <button ref={plus} type="button" className="spell-counter__step spell-counter__plus" aria-label={`More ${name}`} aria-disabled={step.refusal ? true : undefined} onClick={onMore}>
        <Icon name="plus" size={20} />
      </button>
    </div>
  );
}

export function SpellLevelsSheet({
  label,
  kind,
  rules,
  notice,
  levels,
  emptyBook,
  everyBookLost,
  levelTitle,
  manyOf,
  nameOf,
  lineOf,
  wayOf,
  onWay,
  onMore,
  onFewer,
  onOpen,
  onClose,
  children,
}: {
  /** The pop-up's spoken name; none is drawn. */
  label: 'Memorise' | 'Pray';
  kind: CastingKind;
  /** The rule book, by its spoken name; null with no magic chapter. */
  rules: { label: string; onOpen: () => void } | null;
  /** Pray in disfavour: the Notice over the levels. */
  notice?: ReactNode;
  levels: readonly SpellSheetLevel[];
  /** A book caster with no spell at hand and a book that is not lost: the note, with only the levels that still hold a chosen spell. */
  emptyBook: boolean;
  /** Every book lost or destroyed: the empty list has no words (what stands over it is not drawn: #2145, question 3). */
  everyBookLost: boolean;
  levelTitle: (level: number) => string;
  /** A level's word for several of its spells, mid-sentence ("glimmers"). */
  manyOf: (level: number) => string;
  nameOf: (spell: string, level: number) => string;
  /** A spell's small line ("6 turns, touch"), or ''. */
  lineOf: (spell: string, level: number) => string;
  wayOf: (step: SpellSheetStep, l: SpellSheetLevel) => RowWay;
  onWay: (step: SpellSheetStep, l: SpellSheetLevel, reversed: boolean) => void;
  onMore: (step: SpellSheetStep, l: SpellSheetLevel) => void;
  onFewer: (step: SpellSheetStep, l: SpellSheetLevel) => void;
  onOpen: (spell: string, level: number) => void;
  onClose: () => void;
  /** Its pop-ups. */
  children?: ReactNode;
}) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const shown = emptyBook ? levels.filter((l) => l.steps.length > 0) : levels;
  const level = shown.find((l) => l.level === picked) ?? shown[0];
  const words = query.trim().toLowerCase();
  const rows = (words ? shown : level ? [level] : []).flatMap((l) =>
    l.steps.map((step) => ({ l, step, name: nameOf(step.spell, l.level) })).filter(({ name }) => name.toLowerCase().includes(words)),
  );
  const none = everyBookLost ? null : words ? 'No spell by that name.' : !level ? null : level.group ? nothingInBook(manyOf(level.level)) : `Nothing to choose at ${levelTitle(level.level).toLowerCase()}.`;
  const columns = shown.length <= ONE_ROW ? shown.length : Math.ceil(shown.length / 2);

  return (
    <BookTypeScope.Provider value>
      <SheetScope.Provider value>
        <Dialog
          label={label}
          onClose={onClose}
          firstRow={
            <div className="dialog__line">
              <div className="spell-levels__search">
                <Icon name="search" size={24} />
                <input className="field__input" type="search" {...searchDone} aria-label="Search spells" placeholder="Search spells" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} />
              </div>
              {rules && <RuleBookButton label={rules.label} onOpen={rules.onOpen} />}
            </div>
          }
        >
          <div className="spell-levels">
            {notice}
            {emptyBook && <p className="spell-levels__note">{EMPTY_BOOK}</p>}
            {shown.length > 0 && (
              <div className="spell-levels__strip" role="group" aria-label="Spell levels" style={{ '--strip-columns': columns, '--strip-columns-phone': Math.min(columns, 3) } as CSSProperties}>
                {shown.map((l) => (
                  <button
                    key={l.level}
                    type="button"
                    className="spell-levels__tile"
                    aria-pressed={!words && l === level}
                    aria-label={`${levelTitle(l.level)}, ${l.withheld ? 'withheld' : `${l.chosen} of ${l.slots} chosen`}`}
                    onClick={() => {
                      setQuery('');
                      setPicked(l.level);
                    }}
                  >
                    {!l.withheld && <Embers left={Math.min(l.chosen, l.slots)} spent={l.empty} kind={kind} />}
                    <span className="spell-levels__word">{levelTitle(l.level)}</span>
                  </button>
                ))}
              </div>
            )}
            {rows.length > 0 ? (
              <ul className="spell-levels__list" aria-label={words ? 'Spells found' : levelTitle(level!.level)}>
                {rows.map(({ l, step, name }) => {
                  // A spell whose way is chosen at the cast reads that alone, no range words (84-D1).
                  const line = [words ? levelTitle(l.level) : '', step.atCast ? AT_CAST_LINE : lineOf(step.spell, l.level)].filter(Boolean).join(', ');
                  return (
                    <li key={`${l.level}:${step.spell}`} className={l.withheld ? 'spell-levels__row spell-levels__row--withheld' : 'spell-levels__row'}>
                      <button type="button" className="spell-levels__spell" aria-haspopup="dialog" aria-label={[name, line].filter(Boolean).join(', ')} onClick={() => onOpen(step.spell, l.level)}>
                        <span className="spell-levels__name">{name}</span>
                        {line && <span className="spell-levels__line">{line}</span>}
                      </button>
                      <SpellCounter name={name} step={step} onMore={() => onMore(step, l)} onFewer={() => onFewer(step, l)} />
                      {step.way && !l.withheld && (
                        <div className="spell-levels__way">
                          <ButtonRow
                            label={`Memorise ${name} as`}
                            small
                            sides
                            options={[
                              { value: 'normal', label: name },
                              { value: 'reversed', label: step.way.reversedName || `${name}, reversed` },
                            ]}
                            value={wayOf(step, l)}
                            onChange={(v) => onWay(step, l, v === 'reversed')}
                          />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              none && !(emptyBook && !words) && <p className="spell-levels__note">{none}</p>
            )}
          </div>
          {/* Its pop-ups keep their own form (CLAUDE.md, Things Claude gets wrong). */}
          <SheetScope.Provider value={false}>{children}</SheetScope.Provider>
        </Dialog>
      </SheetScope.Provider>
    </BookTypeScope.Provider>
  );
}
