// The GM's form for a patron's standing (specs/magic-tab.md, MGT12, #2137; page 104, frames 104-F7 and Q24, approved
// 2026-12-23), in the pop-up of the standing on the patron's page (`PatronStandingSheet`):
//   GmPatronParts             "Favoured" with its switch in a box; while off, a box Penalty (three picks, any of them:
//                             −1 to attack with a stepper, Reduced spellcasting, Other with words), then Why and To
//                             atone. Favoured is the default state with no notes: turning it on clears the penalty, the
//                             level counts and the words (Francis, 19 Dec 2026); the log's Undo brings them back.
//   ReducedSpellcastingSheet  84-N3: a stepper a spell level of the class, "normally 2 a day", 0 withholds; Done.
// Each change saves at once through `setPatronStanding` (MP-1). The penalty is words: no figure of the character
// changes. No toast: every change shows in place (06, Toasts with Undo, table 92-T, as #1337 sorted the Magic tab); the
// changed control glows once (`useTapGlow`) and the log keeps its Undo. A refusal is the pop-up from the tapped control
// (`sayFailed`). Nothing here reads the patron's kind.
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { setPatronStanding, type PatronStanding, type SpellsADay, type StandingSet } from '../modules/characters/patronStanding.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { Icon } from '../ui/icons.tsx';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { ListRow, RowList, StackedButton, Stepper, Switch } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { registry } from './services.ts';
import { useTapGlow } from './tapGlow.ts';
import '../ui/TimeRow.css';
import './GmPatronParts.css';

/** The words of a reduced level on the pop-up's row and the sheet (84-N2, 84-N3): "Level 2 spells withheld", "Level 1: 1 a day". */
export const reducedWords = (cut: readonly SpellsADay[]): string =>
  cut.length === 0
    ? 'No level reduced'
    : [...cut]
        .sort((a, b) => a.level - b.level)
        .map((c, i) => `${i === 0 ? 'Level' : 'level'} ${c.level}${c.count === 0 ? ' spells withheld' : `: ${c.count} a day`}`)
        .join(', ');

/** A level's line on 84-N3: "normally 2 a day", ", withheld" at 0 (a comma for the frame's dot, words rule 11). */
export const normallyLine = (normal: number, count: number) => `normally ${normal} a day${count === 0 ? ', withheld' : ''}`;

/** The spells a day kept after a level's stepper moves: a level back at its normal count leaves the list. */
export function withLevel(cut: readonly SpellsADay[], level: number, count: number, normal: number): SpellsADay[] {
  const rest = cut.filter((c) => c.level !== level);
  return (count >= normal ? rest : [...rest, { level, count }]).sort((a, b) => a.level - b.level);
}

const setOf = (s: PatronStanding): StandingSet => ({ favoured: s.favoured, rolls: s.rolls, spellsADay: s.spellsADay, other: s.other, why: s.why, atone: s.atone });

type Who = { id: string; campaignId: string; name: string };

/**
 * The form (104-F7, Q24). `standing` is the pop-up's read, `saved` takes each standing the database gives back.
 * `slots`: the class's spells a day by level (index 0 is level 1), the normal counts on 84-N3.
 */
export function GmPatronParts({
  db,
  user,
  character,
  standing,
  saved,
  slots,
}: {
  db: Db;
  user: CurrentUser;
  character: Who;
  standing: PatronStanding;
  saved: (standing: PatronStanding) => void;
  slots: readonly number[];
}) {
  // The set as the GM has made it, ahead of the database: each change sends the whole set, one after another.
  const [set, setSet] = useState<StandingSet>(() => setOf(standing));
  const latest = useRef(set);
  // What the database holds: each save is sent on it, so a change it refused is not carried on by the saves after.
  const held = useRef(set);
  const rolledBack = useRef(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  // A pick turned on before it holds anything (Reduced spellcasting before a level moves, Other before its words).
  const [picked, setPicked] = useState({ reduced: false, other: false });
  const [reducing, setReducing] = useState(false);
  const { glow, glowClass } = useTapGlow();
  const blocked = useBlockedSheet();
  const toast = useToast();
  const ids = useId();

  function save(change: Partial<StandingSet>, glowId: string) {
    const next = { ...latest.current, ...change };
    latest.current = next;
    setSet(next);
    const button = tappedButton();
    queue.current = queue.current.then(async () => {
      const sent = { ...held.current, ...change };
      const result = await runCommand(registry, db, user, setPatronStanding, { character: { id: character.id, campaignId: character.campaignId }, ...sent });
      if (!result.ok) {
        // Back to what the database holds, and say why from the tapped control.
        rolledBack.current = true;
        latest.current = held.current;
        setSet(held.current);
        return sayFailed(blocked.explain, toast, result.message, button);
      }
      held.current = setOf(result.value);
      // After a refusal the pop-up shows what is stored, as each later save comes back.
      if (rolledBack.current) {
        latest.current = held.current;
        setSet(held.current);
      }
      saved(result.value);
      glow(glowId);
    });
  }

  // Favoured is the default state with no notes (Francis, 19 Dec 2026): on clears the penalty, the counts and the words.
  function setFavoured(on: boolean) {
    if (!on) return save({ favoured: false }, 'favoured');
    setPicked({ reduced: false, other: false });
    save({ favoured: true, rolls: null, spellsADay: [], other: null, why: null, atone: null }, 'favoured');
  }

  const levels = slots.map((normal, i) => ({ level: i + 1, normal })).filter((l) => l.normal > 0);
  const reducedOn = set.spellsADay.length > 0 || picked.reduced;
  const otherOn = set.other !== null || picked.other;
  const attackWords = `−${set.rolls ?? 1} to attack`;

  return (
    <div className="gm-patron">
      <div className={glowClass('gm-patron__box gm-patron__favoured', 'favoured')}>
        <Switch label={<b>Favoured</b>} on={set.favoured} favoured onChange={(on) => setFavoured(on)} />
      </div>
      {!set.favoured && (
        <>
          <section className="gm-patron__box">
            <h3 className="gm-patron__label">Penalty</h3>
            <div className="gm-patron__picks" role="group" aria-label="Penalty">
              <Pick icon="rolling-dices" label={attackWords} pressed={set.rolls !== null} className={glowClass('gm-patron__pick', 'rolls')} onClick={() => save({ rolls: set.rolls === null ? 1 : null }, 'rolls')} />
              <Pick
                icon="crystal-shine"
                label="Reduced spellcasting"
                pressed={reducedOn}
                className={glowClass('gm-patron__pick gm-patron__pick--spells', 'reduced')}
                onClick={() => {
                  if (reducedOn) {
                    setPicked((p) => ({ ...p, reduced: false }));
                    if (set.spellsADay.length > 0) save({ spellsADay: [] }, 'reduced');
                  } else {
                    setPicked((p) => ({ ...p, reduced: true }));
                    setReducing(true);
                  }
                }}
              />
              <Pick
                icon="quill-ink"
                label="Other"
                pressed={otherOn}
                className={glowClass('gm-patron__pick gm-patron__pick--words', 'other')}
                onClick={() => {
                  setPicked((p) => ({ ...p, other: !otherOn }));
                  if (otherOn && set.other !== null) save({ other: null }, 'other');
                }}
              />
            </div>
            {(set.rolls !== null || reducedOn) && (
              <RowList>
                {set.rolls !== null && (
                  <div className={glowClass('gm-patron__row', 'rolls-step')}>
                    <ListRow
                      title="To attack"
                      control={
                        <div className="stepper-pill gm-patron__stepper">
                          <Stepper
                            label="Penalty to attack"
                            value={set.rolls}
                            min={1}
                            max={99}
                            figure={`−${set.rolls}`}
                            onChange={(n) => save({ rolls: n }, 'rolls-step')}
                            onLimit={(side) =>
                              blocked.explain(side === 'min' ? 'The penalty is at least −1.' : 'The penalty is at most −99.', side === 'min' ? `To drop it, tap ${attackWords}.` : 'To make it lighter, tap −.', tappedButton())
                            }
                          />
                        </div>
                      }
                    />
                  </div>
                )}
                {reducedOn && (
                  <div className={glowClass('gm-patron__row', 'reduced-row')}>
                    <ListRow title={reducedWords(set.spellsADay)} openLabel={`Reduced spellcasting: ${reducedWords(set.spellsADay)}`} onOpen={() => setReducing(true)} />
                  </div>
                )}
              </RowList>
            )}
            {otherOn && <WordsField id={`${ids}-other`} label="Other penalty" stored={set.other} onSave={(other) => save({ other }, 'other-words')} className={glowClass('gm-patron__field', 'other-words')} />}
          </section>
          <WordsField id={`${ids}-why`} label="Why" heading stored={set.why} onSave={(why) => save({ why }, 'why')} className={glowClass('gm-patron__field', 'why')} />
          <WordsField id={`${ids}-atone`} label="To atone" heading stored={set.atone} onSave={(atone) => save({ atone }, 'atone')} className={glowClass('gm-patron__field', 'atone')} />
        </>
      )}
      {/* Its pop-ups keep their own form (CLAUDE.md, Things Claude gets wrong). */}
      <SheetScope.Provider value={false}>
        {reducing && (
          <ReducedSpellcastingSheet
            who={character.name}
            levels={levels.map((l) => ({ ...l, count: set.spellsADay.find((c) => c.level === l.level)?.count ?? l.normal }))}
            onStep={(level, count, normal) => save({ spellsADay: withLevel(latest.current.spellsADay, level, count, normal) }, 'reduced-row')}
            onLimit={(level, side, normal) =>
              blocked.explain(
                side === 'min' ? `Level ${level} is withheld at 0.` : `Level ${level} gives ${normal} a day normally.`,
                side === 'min' ? 'To give it back, tap +.' : 'A penalty only lowers it. To lift the penalty, turn Favoured on.',
                tappedButton(),
              )
            }
            onClose={() => {
              setReducing(false);
              // Nothing reduced: the pick goes back off.
              if (latest.current.spellsADay.length === 0) setPicked((p) => ({ ...p, reduced: false }));
            }}
          />
        )}
        {blocked.sheet}
      </SheetScope.Provider>
    </div>
  );
}

/** A penalty to pick (104-F7): its icon over its words, pressed while it holds. */
function Pick({ icon, label, pressed, className, onClick }: { icon: SetIconName; label: string; pressed: boolean; className: string; onClick: () => void }) {
  return (
    <button type="button" className={className} aria-pressed={pressed} onClick={onClick}>
      <Icon name={icon} size={24} />
      <span>{label}</span>
    </button>
  );
}

/**
 * A line of the GM's words (Other, Why, To atone): saved as it is left (blur or Enter) when it changed; emptied, it
 * holds nothing. `heading`: its label stands over it ("Why").
 */
function WordsField({ id, label, heading = false, stored, onSave, className }: { id: string; label: string; heading?: boolean; stored: string | null; onSave: (words: string | null) => void; className: string }) {
  const [text, setText] = useState(stored ?? '');
  const box = useRef<HTMLTextAreaElement>(null);
  // Where the browser lacks `field-sizing: content` (review of PR 1320, nit 4), the box takes its words' height.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || typeof CSS === 'undefined' || CSS.supports?.('field-sizing', 'content')) return;
    el.style.blockSize = 'auto';
    el.style.blockSize = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`; // its words, and its border
  }, [text]);
  const leave = () => {
    const words = text.trim() === '' ? null : text.trim();
    if (words !== stored) onSave(words);
  };
  return (
    <div className={className}>
      {heading && (
        <label htmlFor={id} className="gm-patron__label">
          {label}
        </label>
      )}
      {/* A box that grows with its words (two lines to start), so a long line wraps rather than hides (104-F7's To atone). */}
      <textarea
        ref={box}
        id={id}
        rows={2}
        className="field__input gm-patron__input"
        aria-label={heading ? undefined : label}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={leave}
        onKeyDown={(e) => {
          // One line of words: Enter saves it, as leaving does.
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
      />
    </div>
  );
}

/**
 * Reduced spellcasting (84-N3): "Brother Aldo can pray for this many spells a day until the GM lifts the penalty.", then
 * a level a row, "Level 1" over "normally 2 a day", its stepper from 0 to the normal count (0 withholds the level); Done
 * closes. Each step saves at once. Built from the rest sheets' parts (MP-3: the row, the stepper, the foot).
 */
export function ReducedSpellcastingSheet({
  who,
  levels,
  onStep,
  onLimit,
  onClose,
}: {
  who: string;
  levels: readonly { level: number; normal: number; count: number }[];
  onStep: (level: number, count: number, normal: number) => void;
  /** A step tapped at a limit (0, or the normal count): the pop-up says why, and nothing is sent (hard rule 10). */
  onLimit: (level: number, side: 'min' | 'max', normal: number) => void;
  onClose: () => void;
}) {
  return (
    <Dialog label="Reduced spellcasting" onClose={onClose} largeTitle>
      <div className="gm-patron__reduced">
        <p className="gm-patron__reduced-note">{`${who} can pray for this many spells a day until the GM lifts the penalty.`}</p>
        <RowList>
          {levels.map((l) => (
            <ListRow
              key={l.level}
              title={<b className="gm-patron__reduced-level">{`Level ${l.level}`}</b>}
              sub={normallyLine(l.normal, l.count)}
              control={<Stepper label={`Level ${l.level} spells a day`} value={l.count} min={0} max={l.normal} onChange={(n) => onStep(l.level, n, l.normal)} onLimit={(side) => onLimit(l.level, side, l.normal)} />}
            />
          ))}
        </RowList>
        {/* The dialog's foot (`.dialog__actions`), so Done stays in view while the levels scroll (FX2-7). */}
        <div className="gm-patron__reduced-foot dialog__actions">
          <StackedButton icon="tick" label="Done" variant="primary" onClick={onClose} />
        </div>
      </div>
    </Dialog>
  );
}
