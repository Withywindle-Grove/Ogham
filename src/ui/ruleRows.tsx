// The optional rules' parts (docs/06 Components: Optional rules list; ruling lr-6, lr-7, 2026-11-02; mockup
// library/03-campaign-rules). Built once for the new campaign's step 3 and reused, editable in place, by Rules for
// this campaign (plan m5b-0d build order 4).
//   RuleRow: name · what it does (the pack's words) · source and page · when it can change, in words · "changed (the
//     book: …)" at once when it isn't the default (tf-2); a two-state rule (on/off, yes/no: `switchChoices`) as the
//     bare Switch (sp-14, tg-1) and up to 3 short choices as a row of choices, the description behind ⓘ (tf-3);
//     otherwise the current choice as a button with its place among them ("2 of 3") and ▾ opening a sheet;
//     "Decided above" when a clash callout decides it; a blocked rule stays tappable and says why (never disabled);
//     an option the app doesn't apply yet (`manual`, ex-7) says "Run by hand ›" (a link) · "the app doesn't apply this yet", and
//     that line opens its rules (one tap); its choice is saved as any other.
//     Where a pack marks the book's words of the rule, its ⓘ holds them whole, in place of the description (#2493, `book`).
//     In a setting's chapter (`chapter`; 57-1) it says only its line, its ⓘ holding the rest (settingGroup.tsx); run by
//     hand, "The app cannot play it yet. Run by hand ›" (57-3).
//   RuleChoiceSheet: a rule's choices in a sheet, the book's default marked in words, each choice's notes; on a rule
//     another pack extends (of-1), the choices under each pack's name, as the RuleKeyCard.
//   RuleSourceGroup: one source folded, "Fen Rules, Advanced · 23 rules · 2 changed"; opened, every rule, the changed
//     ones first, in an order that holds while it stays open (tf-2, tf-5: no Show all); "none" and nothing to open
//     for a pack without optional rules.
//   GroupToggle: a group's fold line, "▸ Time and calendar, 4 settings, none changed" (Rules for this campaign's
//     topic groups, lr-7); the two cards below fold with it too (rc-fold, Francis 2026-11-20). A supplement's topic
//     (`topic`) says its timing under its line (`when`).
//   SupplementGroup: a supplement's group (C2; mockup december/56): its name, what it holds, "Written for", then the
//     Optional rules kind with its topics, one indent at most (supplementList.ts gives the shape and the words); pick
//     lists side by side share one width of button (sp-23). Then the GM toolkit and Adventures kinds: a whole-row
//     Switch per article, the rest folded ("28 more, none allowed"), an allowed adventure's own rules under it (C05).
//   PickListRow and PickListSheet: a pick list's row, "0 of 16 allowed ▾", and the choices' pop-up in its pick-many
//     variant: Allow all, Allow none, a Switch per member; each switch saves at once, closing hands back the visit (C3).
//     A member off that characters use says so on both (#328; 56-3): "Used by 2 characters" on its own row, "Ash-kin is
//     off and used by 2 characters" on the list's row; the visit's toast names who ("Wren and Pell use it.").
//   RuleKeyCard: two packs with the same `ruleKey` (tf-1): every pack's choices in one list, under each pack's name;
//     one tap is the campaign's answer (that choice, and that pack for the group), ✓ on the one that counts. Folded
//     to a plain row, "▸ Initiative ties, Roll again (Fen Rules)", while a choice counts; open (its box under the
//     row) while none does, and from the start on the new campaign's step (rc-fold).
//   RuleClashCallout: the "New choice for <topic>" offer after attaching a pack (07): each pack's choice as a button
//     and the one that counts. Open from the start (the GM's confirm waits); its fold line closes it (rc-fold).
//   RulePresets: a pack's presets (`optionPresets`, A8, bq3-13) at the top of its open source group: "Presets ·" and
//     one quiet button per preset, opening its preview.
//   RulePresetPreview: what a preset would change ("Creation method: Basic → Advanced"), the load method it moves,
//     the rules it leaves and why; "Use <preset>" applies it at once (the caller shows Undo), "Not now" closes.
import { Fragment, useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { abilityWords, type RowKindredLine } from '../modules/library/kindredLines.ts';
import { partFold, type PartRow } from '../modules/library/partRows.ts';
import { offAndUsedWords, usedByWords } from '../modules/library/pieceUsers.ts';
import { fromSeveralPacks, switchChoices, type RuleChoice } from '../modules/library/ruleChoices.ts';
import { moreUsedWords, pickCountWords, pickVisit, USED_SHOWN, type PickMember, type SupplementItem, type SupplementLayout } from '../modules/library/supplementList.ts';
import { pickAgainWords } from '../modules/library/goneChoices.ts';
import type { SupplementPart } from '../modules/library/supplementParts.ts';
import { Dialog, SheetScope } from './Dialog.tsx';
import { ButtonRow, InfoButton, Switch, WarningLine, WarningSign } from './parts.tsx';
import './ruleRows.css';
import { ButtonGroup } from './ButtonGroup.tsx';
import { Icon } from './icons.tsx';
import { InfoWords } from './InfoWords.tsx';
import { SectionHeading } from './SectionHeading.tsx';
import { plainLinks } from '../modules/library/linkMarks.ts';

export { fromSeveralPacks, switchChoices, type RuleChoice };

/** The choices by pack, in order: one part per pack (one part with no label for a rule no pack extends). */
export function choicesByPack(choices: readonly RuleChoice[]): { pack: string; choices: RuleChoice[] }[] {
  const parts: { pack: string; choices: RuleChoice[] }[] = [];
  for (const choice of choices) {
    const pack = fromSeveralPacks(choices) ? (choice.pack ?? '') : '';
    const part = parts.find((p) => p.pack === pack);
    if (part) part.choices.push(choice);
    else parts.push({ pack, choices: [choice] });
  }
  return parts;
}

/** The longest label a segment takes (tf-3: "about 14 letters"). */
export const SHORT_LABEL = 14;

/**
 * The segment labels of a rule (tf-3): with 2 or 3 choices, each choice's `short`, else its name when that is short
 * already ("On", "Off"); null when any is missing or long, or there are more than 3 (the row shows its button).
 */
export function segmentLabels(choices: readonly RuleChoice[]): string[] | null {
  if (choices.length < 2 || choices.length > 3 || fromSeveralPacks(choices)) return null;
  const labels = choices.map((c) => c.short ?? (c.name.length <= SHORT_LABEL ? c.name : ''));
  return labels.every((l) => l !== '' && l.length <= SHORT_LABEL) ? labels : null;
}

/** A rule's choices in a sheet (lr-6, the › of a multi-choice rule): tap one to choose it; the sheet closes. */
export function RuleChoiceSheet({
  name,
  meta,
  about,
  choices,
  current,
  defaultChoice,
  onChoose,
  onClose,
  chooseCurrent = false,
}: {
  name: string;
  /** The source line, under the title. */
  meta?: string;
  about?: string;
  choices: readonly RuleChoice[];
  current: string;
  /** The book's own choice; undefined where the book prefers none (`bookDefault`): then no choice is called the book's default, and none counts as changed. */
  defaultChoice: string | undefined;
  onChoose: (choiceId: string) => void;
  onClose: () => void;
  /** Tapping the current choice chooses it too (from a clash callout: it also picks that pack for the group). */
  chooseCurrent?: boolean;
}) {
  return (
    <Dialog label={name} meta={meta} onClose={onClose}>
      {about && <p className="rule-sheet__about">{about}</p>}
      <div className="rule-sheet__choices" role="group" aria-label={`Choose ${name}`}>
        {choicesByPack(choices).map((part) => (
          <div key={part.pack} className={part.pack ? 'rule-key__pack' : 'rule-sheet__part'} role={part.pack ? 'group' : undefined} aria-label={part.pack || undefined}>
            {part.pack && (
              <p className="rule-key__pack-name" aria-hidden="true">
                {part.pack}
              </p>
            )}
            {part.choices.map((choice) => (
              <button
                key={choice.id}
                type="button"
                className="tile-surface rule-sheet__choice"
                aria-pressed={choice.id === current}
                aria-label={part.pack ? `${part.pack}, ${choice.name}` : undefined}
                onClick={() => {
                  if (choice.id !== current || chooseCurrent) onChoose(choice.id);
                  onClose();
                }}
              >
                <span className="rule-sheet__choice-name">
                  {choice.id === current && <span aria-hidden="true">✓ </span>}
                  {choice.name}
                  {choice.id === defaultChoice && <span className="rule-sheet__default">, the book's default</span>}
                </span>
                {choice.notes && ' '}{choice.notes && <span className="rule-sheet__choice-notes">{plainLinks(choice.notes)}</span>}
              </button>
            ))}
          </div>
        ))}
      </div>
    </Dialog>
  );
}

/** The words on an option the app doesn't apply yet (ex-7, ruled 2026-11-03), as its rules' pop-up says them. */
export const MANUAL_WORDS = "Run by hand, the app doesn't apply this yet";
/** On the row (fl-1, 2026-11-05): "Run by hand ›" the link to its rules, then the words beside it as plain quiet text. */
export const MANUAL_LINK = 'Run by hand ›';
export const MANUAL_NOTE = "the app doesn't apply this yet";
/** In a setting's chapter the words come first and the link last (57-3). */
export const MANUAL_CHAPTER_NOTE = 'The app cannot play it yet.';

/** One optional rule (lr-6; tf-2, tf-3). */
export function RuleRow({
  name,
  about,
  book,
  source,
  choices,
  current,
  defaultChoice,
  onChoose,
  decided,
  blocked,
  onBlocked,
  manual = false,
  chapter,
  pageAndWhen,
  gives = [],
  asked = false,
  gone,
}: {
  name: string;
  /** What it does, in the pack's words (its `notes`). */
  about?: string;
  /**
   * The book's whole words of the rule (#2493, `ruleBook`), for its ⓘ: they stand there in place of `about`, and a row with
   * them always has its ⓘ. Left out where no pack marks any.
   */
  book?: ReactNode;
  /** "Fen Rules · p. 12 · can't change once the campaign starts". */
  source: string;
  choices: readonly RuleChoice[];
  current: string;
  /** The book's own choice; undefined where the book prefers none (`bookDefault`): then no choice is called the book's default, and none counts as changed. */
  defaultChoice: string | undefined;
  onChoose: (choiceId: string) => void;
  /** "Decided above · Fen Rules · weight": a clash callout decides it, so the row has no control of its own. */
  decided?: string;
  /**
   * Why it can't change now (a locked rule in play); a tap on its control says so through `onBlocked`, given the
   * tapped control, so the pop-up points at it (page 92 part 2, ⚑ 10).
   */
  blocked?: string;
  onBlocked?: (why: string, button: Element | null) => void;
  /** The app doesn't apply this option yet (`manual: true`, ex-7): the row says so, and the line opens its rules. */
  manual?: boolean;
  /**
   * In a setting's chapter (mockup december/57, approved 2026-11-30): `source` is the row's whole line ('' draws none, C7), with no
   * "changed" words; its ⓘ always says what it does and the book's default; on a phone a pick-one is the ▾ button.
   */
  chapter?: 'tablet' | 'phone';
  /**
   * Asked before a campaign starts (`PickFirst`, page 107): always choices, never a Switch, for off is no answer yet; with
   * `current` empty nothing is picked, and the row says so aloud.
   */
  asked?: boolean;
  /**
   * The Warning line of a rule whose stored choice its pack no longer has (`goneWords`, #2634; 134-4), with `current` empty:
   * nothing is marked as chosen, a Switch draws as its two choices, and the row does not count as changed.
   */
  gone?: string;
  /** In a setting's chapter: its page and when it can change, said in its ⓘ, not on the row (sitting C of #459). */
  pageAndWhen?: string;
  /**
   * The kindred abilities the rule gives (ka-1 to ka-7; 73-A1): one line each under the source line, as the reader
   * gives them (kindredLines.ts `KindredReading`). None: no line.
   */
  gives?: readonly RowKindredLine[];
}) {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState(false);
  // The line whose "and N more ›" pop-up is open (ka-7; 73-A2), by its place among `gives`.
  const [more, setMore] = useState<number | null>(null);
  const moreLine = more === null ? undefined : gives[more];
  // The row's control, for the pop-up from the button: a Switch or a segment row gives no event, so their box points.
  const controlRef = useRef<HTMLDivElement>(null);
  const choose = (choiceId: string) => {
    if (blocked) return onBlocked?.(blocked, controlRef.current);
    if (choiceId !== current) onChoose(choiceId);
  };
  const currentChoice = choices.find((c) => c.id === current);
  // A choice another pack brought (of-1) says which: "Item counts · Zine".
  const fromOther = currentChoice?.pack && fromSeveralPacks(choices) && currentChoice.pack !== choices[0]?.pack ? currentChoice.pack : '';
  const unpicked = !currentChoice && (asked || current === '');
  const currentName = unpicked ? 'Pick one' : currentChoice ? (fromOther ? `${currentChoice.name}, ${fromOther}` : currentChoice.name) : current;
  const bookName = choices.find((c) => c.id === defaultChoice)?.name ?? defaultChoice;
  const changed = !decided && !chapter && !gone && defaultChoice !== undefined && current !== defaultChoice;
  // A two-state rule is the bare Switch beside its ⓘ (sp-14, tg-1); up to 3 short choices are segments (tf-3).
  // None of its choices in use (#2100): a Switch would read as off, so a two-state rule draws segments, none chosen.
  const pair = decided || asked || !currentChoice ? null : switchChoices(choices);
  const labels = decided || pair || chapter === 'phone' ? null : segmentLabels(choices);
  let control: ReactNode = null;
  if (decided) control = <span className="rule-row__decided">{decided}</span>;
  else if (pair) control = <Switch bare label={name} on={current === pair.on} onChange={(on) => choose(on ? pair.on : pair.off)} />;
  else if (labels) {
    control = <ButtonRow label={`Choose ${name}`} options={choices.map((c, i) => ({ value: c.id, label: labels[i]! }))} value={current} onChange={choose} />;
  } else if (choices.length > 1) {
    // `current` may be words of the screen's own, when none of the choices is in use (#2100): then no place among them.
    const at = currentChoice ? `${choices.findIndex((c) => c.id === current) + 1} of ${choices.length}` : '';
    control = (
      <button
        type="button"
        className="button-secondary rule-row__value"
        aria-label={`${name}: ${[currentName, at].filter(Boolean).join(', ')}. Change`}
        onClick={(event) => (blocked ? onBlocked?.(blocked, event.currentTarget) : setOpen(true))}
      >
        <span className="rule-row__value-name">{currentName}</span>
        {at && <span className="rule-row__value-count">{at}</span>}
        <span className="rule-row__value-open" aria-hidden="true">
          ▾
        </span>
      </button>
    );
  }
  // On a row of choices or a switch the description waits behind ⓘ (tf-3, sp-14), with each choice's notes. The book's whole
  // words wait there on every row (#2493).
  const compact = Boolean(labels || pair || chapter);
  // The ▾ row on a phone: the description and the source line are one line of words (ds4-7; 62-5, #552).
  const oneLine = Boolean(about) && !compact && !decided && choices.length > 1;
  const aboutBehindInfo = Boolean(book) || (compact && Boolean(chapter || about || choices.some((c) => c.notes)));
  const lines = (
    <>
      {about && !compact && (
        <span className="rule-row__about">
          {about}
          {/* Words with no mark at their end take a full stop where the source follows them on the same line. */}
          {oneLine && !/[.!?…:;]["'”’)]*\s*$/.test(about) && <span className="rule-row__stop">.</span>}
        </span>
      )}
      {oneLine && ' '}
      {(source || changed) && (
        <span className="rule-row__source">
          {source}
          {changed && (
            <>
              {', '}
              <b className="rule-row__changed">changed</b> (the book: {bookName})
            </>
          )}
        </span>
      )}
    </>
  );
  return (
    <div className={asked ? 'rule-row rule-row--asked' : 'rule-row'} role="group" aria-label={unpicked ? `${name}, nothing picked yet` : name}>
      <div className="rule-row__text">
        <span className="rule-row__name">
          {name}
          {aboutBehindInfo && <InfoButton label={name} onOpen={() => setInfo(true)} />}
        </span>
        {oneLine ? <span className="rule-row__lines">{lines}</span> : lines}
        {gone && (
          <span className="rule-row__used">
            <WarningLine>{gone}</WarningLine>
          </span>
        )}
        {gives.map((line, index) => (
          // The kindreds' names bold, a colon after each (ka-9, C1); a cut line ends in the quiet link (ka-3, fl-1).
          <span key={index} className="rule-row__gives">
            {`${line.words.opening} `}
            {line.words.kindreds.map((k, at) => (
              <Fragment key={at}>
                {at > 0 && '; '}
                <b>{k.name}</b>
                {`: ${k.abilities}`}
              </Fragment>
            ))}
            {line.words.more > 0 ? (
              <>
                {', '}
                <button type="button" className="button-quiet button-quiet--inline rule-row__more" aria-haspopup="dialog" onClick={() => setMore(index)}>
                  {`and ${line.words.more} more ›`}
                </button>
              </>
            ) : (
              '.'
            )}
          </span>
        ))}
        {manual && (
          // Only "Run by hand ›" is a link (fl-1: underlined text goes somewhere); the rest is plain quiet text.
          <span className="rule-row__manual-line">
            {chapter && <span className="rule-row__manual-note">{`${MANUAL_CHAPTER_NOTE} `}</span>}
            <button type="button" className="button-quiet rule-row__manual" aria-haspopup="dialog" onClick={() => setInfo(true)}>
              Run by hand ›
            </button>
            {!chapter && (
              <span className="rule-row__manual-note">
                <span className="rule-row__manual-comma">, </span>
                {MANUAL_NOTE}
              </span>
            )}
          </span>
        )}
      </div>
      {control && (
        <div ref={controlRef} className={pair ? 'rule-row__control rule-row__control--switch' : 'rule-row__control'}>
          {control}
        </div>
      )}
      {open && (
        <RuleChoiceSheet name={name} meta={source} about={about} choices={choices} current={current} defaultChoice={defaultChoice} onChoose={onChoose} onClose={() => setOpen(false)} />
      )}
      {info && (
        <Dialog label={name} onClose={() => setInfo(false)}>
          {manual && (
            <p className="rule-sheet__about">
              <b>{MANUAL_WORDS}.</b> Play it as its rules say; your choice is saved.
            </p>
          )}
          {book ?? (about && <p className="rule-sheet__about">{about}</p>)}
          {chapter && pageAndWhen && <p className="rule-sheet__about">{pageAndWhen}</p>}
          {/* Under the book's words, a ▾ row's choices with no words of their own are left to its own list (#2493). */}
          {(compact || !book || choices.some((c) => c.notes)) && (
            <ul className={book ? 'rule-sheet__notes rule-sheet__notes--after-book' : 'rule-sheet__notes'}>
              {choices.map((c) => (
                <li key={c.id}>
                  <b>{c.name}</b>
                  {c.id === defaultChoice && <span className="rule-sheet__default">, the book's default</span>}
                  {c.notes && <> — {c.notes}</>}
                </li>
              ))}
            </ul>
          )}
        </Dialog>
      )}
      {moreLine && (
        // The whole list (ka-7; 73-A2, 73-P2): each kindred, then each ability with the pack's words (C5: the name alone
        // when it has none). It writes nothing. A sheet from the foot on a phone on every screen that draws the row, a
        // centred card from 700 px (pw-1).
        <SheetScope.Provider value>
          <Dialog label={moreLine.title} onClose={() => setMore(null)}>
            {moreLine.gifts.map((gift) => (
              <section key={gift.id} className="rule-gives" aria-label={gift.name}>
                <h3 className="rule-gives__kindred">{gift.name}</h3>
                {gift.abilities.map((ability) => {
                  const words = abilityWords(ability.data);
                  return (
                    <p key={ability.name} className="rule-gives__ability">
                      <b>{`${ability.name}.`}</b>
                      {words && ` ${words}`}
                    </p>
                  );
                })}
              </section>
            ))}
          </Dialog>
        </SheetScope.Provider>
      )}
    </div>
  );
}

/** A rule's row in a source group: its id, whether it's changed now, and the row itself. */
export interface RuleSourceRow {
  id: string;
  changed: boolean;
  row: ReactNode;
}

/**
 * The order a source's rows show in while it stays open (tf-2): the changed ones first as they were when it opened,
 * each part in the pack's order; a rule changed since keeps its place; a row new since goes at the end.
 */
export function heldOrder(rows: readonly RuleSourceRow[], held: readonly string[] | null): string[] {
  const fresh = [...rows.filter((r) => r.changed), ...rows.filter((r) => !r.changed)].map((r) => r.id);
  if (!held) return fresh;
  const ids = new Set(rows.map((r) => r.id));
  return [...held.filter((id) => ids.has(id)), ...fresh.filter((id) => !held.includes(id))];
}

/**
 * One raised tile for optional rules (#2509, #2525): the look of Rules for this campaign's tile (campaignRulesTile.css).
 * New campaign's step 3 puts each source, the app's Encumbrance row and a rule two packs offer on a tile of its own.
 */
export function RuleGroupTile({ children, glowing = false }: { children: ReactNode; /** The red edge and the glow (std-28): something here must be done first. */ glowing?: boolean }) {
  return <div className={`campaign-rules campaign-rules--tile tile-surface${glowing ? ' tile-surface--glowing' : ''}`}>{children}</div>;
}

/**
 * One source's rules, folded (lr-6): the header says how many and how many changed; open, every rule shows (tf-5),
 * the changed ones first. Toggling a rule doesn't move its row: the order re-sorts only when the group is folded and
 * opened again, or on reload (tf-2). With no rules the header says "none" and opens nothing.
 */
export function RuleSourceGroup({
  title,
  count,
  open,
  onToggle,
  rows,
  top,
  again,
}: {
  title: string;
  /** "23 rules · 2 changed", or "none". */
  count: string;
  open: boolean;
  onToggle: () => void;
  rows: readonly RuleSourceRow[];
  /** Shown first while it's open, before the rows: the pack's presets (`RulePresets`, A8). */
  top?: ReactNode;
  /** "2 to pick again" (`PickAgain`), open or folded. */
  again?: string;
}) {
  const id = useId();
  // The order as the group opened (null while folded): set during render when it opens, cleared when it folds.
  const [held, setHeld] = useState<string[] | null>(null);
  if (open && held === null) setHeld(heldOrder(rows, null));
  if (!open && held !== null) setHeld(null);
  if (rows.length === 0) {
    return (
      <section className="rule-group" aria-labelledby={id}>
        <h2 id={id} className="rule-group__head rule-group__head--empty">
          {/* One inline label, so "· none" follows the title and wraps with it (not a flex item of its own). */}
          <span className="rule-group__label">
            <span className="rule-group__title">{title}</span><span className="rule-group__count">, {count}</span>
          </span>
        </h2>
      </section>
    );
  }
  const byId = new Map(rows.map((r) => [r.id, r.row]));
  return (
    <section className="rule-group" aria-labelledby={id}>
      <h2 className="rule-group__heading">
        <button id={id} type="button" className="rule-group__head" aria-expanded={open} onClick={onToggle}>
          <span className="rule-group__chev" aria-hidden="true">
            {open ? '▾' : '▸'}
          </span>
          <span className="rule-group__label">
            <span className="rule-group__title">{title}</span><span className="rule-group__count">, {count}</span>
            <PickAgain words={again} />
          </span>
        </button>
      </h2>
      {open && (
        <div className="rule-group__rows">
          {top}
          {heldOrder(rows, held).map((rowId) => byId.get(rowId))}
        </div>
      )}
    </section>
  );
}

/**
 * "2 to pick again" under a fold's name, open or closed (#2634; rsm-5; 134-4): `pickAgainWords` of the rules in it. A screen
 * reader hears it as a sentence after the count.
 */
function PickAgain({ words }: { words: string | undefined }) {
  return words ? (
    <span className="rule-pick-again">
      <span className="visually-hidden">. </span>
      <WarningLine>{words}</WarningLine>
    </span>
  ) : null;
}

/**
 * A group's fold line (lr-7): the chevron, the name, then the quiet words after a comma ("Time and calendar, 4
 * settings, none changed"). The topic groups of Rules for this campaign and the rule cards (rc-fold) share it.
 */
export function GroupToggle({
  name,
  count,
  open,
  onToggle,
  when,
  topic = false,
  info,
  again,
}: {
  name: string;
  count: string;
  open: boolean;
  onToggle: () => void;
  /** A supplement's topic: its timing, said once under its line while it is open (C3; 56-1). */
  when?: string;
  /** A supplement's topic fold (56-1): the name in the body's bold, a step smaller than a kind's or a source's. */
  topic?: boolean;
  /**
   * The group's own ⓘ, directly after its name, the count after it (#2509; std-21): outside the tap, so the count is
   * drawn beside the button, which still says it.
   */
  info?: ReactNode;
  /** "2 to pick again" (`PickAgain`), under the name. */
  again?: string;
}) {
  if (info)
    return (
      <div className="campaign-rules__toggle-line">
        <button type="button" className="campaign-rules__toggle" aria-expanded={open} onClick={onToggle}>
          <span className="campaign-rules__chevron" aria-hidden="true">
            {open ? '▾' : '▸'}
          </span>
          <span className="campaign-rules__label">
            <span className="campaign-rules__name">{name}</span>
            <span className="visually-hidden">, {count}</span>
          </span>
        </button>
        {info}
        <span className="campaign-rules__count" aria-hidden="true">
          {count}
        </span>
      </div>
    );
  return (
    <button type="button" className={topic ? 'campaign-rules__toggle campaign-rules__toggle--topic' : 'campaign-rules__toggle'} aria-expanded={open} onClick={onToggle}>
      <span className="campaign-rules__chevron" aria-hidden="true">
        {open ? '▾' : '▸'}
      </span>
      {/* The count wraps under the name, never under the chevron. */}
      <span className="campaign-rules__label">
        <span className="campaign-rules__name">{name}</span>
        <span className="campaign-rules__count">, {count}</span>
        <PickAgain words={again} />
        {when && open && (
          <span className="campaign-rules__when">
            <span className="visually-hidden">.</span>{' '}
            {when}
          </span>
        )}
      </span>
    </button>
  );
}

/**
 * A supplement's group (C2; mockup december/56, frames 56-1, 56-3 and 56-6, approved 2026-11-30): its name as a heading
 * (not a fold), what it holds and "Written for <setting>" under it, the pack's presets, then the Optional rules kind as
 * a fold (open from the start on set-up, `startOpen`). In it, the rules under no topic, then each topic: three or more
 * as folds (a topic holding a choice opens first), two or fewer as plain headings; the timing once on the topic's line;
 * every row one indent in, never more. `ruleRow` draws a rule (a pick-one among them, as `RuleRow`); `pickRow` a pick
 * list (#327), nothing without it. Then the GM toolkit and Adventures kinds, each a fold with its count, open on set-up
 * too; a kind the pack has nothing of draws no fold. In each, a row per article (`PartRows`, #326), switched through
 * `onAllowPart`; an allowed adventure's own rules under it, drawn by `ruleRow`.
 */
export function SupplementGroup({
  title,
  layout,
  ownTile = false,
  startOpen = false,
  ruleRow,
  pickRow,
  onAllowPart,
  partUsers,
  top,
  gone,
}: {
  title: string;
  layout: SupplementLayout;
  /** Its rows on a tile of its own under the heading (New campaign's step 3, #2525); without it the caller's tile holds both. */
  ownTile?: boolean;
  startOpen?: boolean;
  ruleRow: (item: Extract<SupplementItem, { kind: 'rule' }>) => ReactNode;
  pickRow?: (item: Extract<SupplementItem, { kind: 'pick' }>) => ReactNode;
  /** A GM toolkit or adventure article allowed or not (sp-12): the caller saves it (sp-4 for an adventure's own rules). */
  onAllowPart?: (part: SupplementPart, allowed: boolean) => void;
  /** The characters holding something from an article, by name (the Rules tab, #328): its row says so while it is off. */
  partUsers?: (part: SupplementPart) => readonly string[];
  /** Under the head: the pack's presets (`RulePresets`, A8). */
  top?: ReactNode;
  /** The rules whose stored choice the pack no longer has, by id (#2634): each fold with one says "1 to pick again". */
  gone?: ReadonlySet<string>;
}) {
  const id = useId();
  const rules = layout.rules;
  const againIn = (items: readonly SupplementItem[]) => pickAgainWords(items.flatMap((i) => (i.kind === 'rule' ? [i.rule] : [])), gone);
  const [openKinds, setOpenKinds] = useState<string[]>(startOpen ? ['rules', 'toolkit', 'adventure'] : []);
  const kindToggle = (kind: string) => () => setOpenKinds((kinds) => (kinds.includes(kind) ? kinds.filter((k) => k !== kind) : [...kinds, kind]));
  const kindOpen = openKinds.includes('rules');
  const [openTopics, setOpenTopics] = useState<string[]>(() => rules?.topics.filter((t) => t.startOpen).map((t) => t.key) ?? []);
  const item = (i: SupplementItem) => (i.kind === 'rule' ? <Fragment key={`rule:${i.rule.id}`}>{ruleRow(i)}</Fragment> : <Fragment key={`pick:${i.group.id}`}>{pickRow?.(i)}</Fragment>);
  // Pick lists side by side are one group: one column of buttons, the widest one's width (sp-23; 56-1, 56-6).
  const rows = (items: readonly SupplementItem[]) => {
    const out: ReactNode[] = [];
    for (let at = 0; at < items.length; ) {
      const first = items[at]!;
      if (first.kind === 'rule' || !pickRow) {
        out.push(item(first));
        at += 1;
        continue;
      }
      let end = at;
      while (end < items.length && items[end]!.kind === 'pick') end += 1;
      out.push(
        <div key={`picks:${first.group.id}`} className="supplement__picks">
          {items.slice(at, end).map(item)}
        </div>,
      );
      at = end;
    }
    return out;
  };
  const body = (
    <>
      {rules && (
        <div className="supplement__kind">
          <GroupToggle name="Optional rules" count={rules.count} open={kindOpen} onToggle={kindToggle('rules')} again={againIn([...rules.loose, ...rules.topics.flatMap((t) => t.items)])} />
          {kindOpen && (
            <>
              {rules.loose.length > 0 && <div className="supplement__rows">{rows(rules.loose)}</div>}
              {rules.topics.map((topic) => {
                const open = !rules.foldTopics || openTopics.includes(topic.key);
                return (
                  <div key={topic.key} className="supplement__topic" role="group" aria-label={topic.name}>
                    {rules.foldTopics ? (
                      <GroupToggle
                        topic
                        name={topic.name}
                        count={topic.count}
                        when={topic.when}
                        again={againIn(topic.items)}
                        open={open}
                        onToggle={() => setOpenTopics((keys) => (keys.includes(topic.key) ? keys.filter((k) => k !== topic.key) : [...keys, topic.key]))}
                      />
                    ) : (
                      <h3 className="supplement__topic-head">
                        <span className="campaign-rules__name">{topic.name}</span>
                        <span className="campaign-rules__count">, {topic.count}</span>
                        <PickAgain words={againIn(topic.items)} />
                        {topic.when && (
                          <span className="campaign-rules__when">
                            <span className="visually-hidden">.</span>{' '}
                            {topic.when}
                          </span>
                        )}
                      </h3>
                    )}
                    {open && <div className="supplement__rows">{rows(topic.items)}</div>}
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}
      {(['toolkit', 'adventure'] as const).map((kind) => {
        const parts = kind === 'toolkit' ? layout.toolkit : layout.adventures;
        if (!parts) return null;
        const open = openKinds.includes(kind);
        return (
          <div key={kind} className="supplement__kind">
            <GroupToggle name={kind === 'toolkit' ? 'GM toolkit' : 'Adventures'} count={parts.count} open={open} onToggle={kindToggle(kind)} again={againIn(parts.rows.flatMap((r) => (r.allowed ? r.rules : [])))} />
            {open && <PartRows rows={parts.rows} onAllow={onAllowPart} users={partUsers} ruleRow={ruleRow} />}
          </div>
        );
      })}
    </>
  );
  return (
    <section className="rule-group supplement" aria-labelledby={id}>
      <div className="supplement__head">
        <SectionHeading level={2} id={id}>
          {title}
        </SectionHeading>
        <p className="supplement__line">{layout.holds}</p>
        {layout.writtenFor && <p className="supplement__line">{layout.writtenFor}</p>}
      </div>
      {top}
      {ownTile ? (
        <RuleGroupTile>{body}</RuleGroupTile>
      ) : (
        body
      )}
    </section>
  );
}

/**
 * A GM toolkit or Adventures kind's rows (C05, sp-12; mockup december/56, frame 56-3, approved 2026-11-30): one row per
 * article, the whole row a Switch (ds-1c) with its name and what it holds ("Reed Zine 2. 8 creatures, 1 table"), no ⓘ.
 * The allowed ones always show, with the first two and any off that characters use (#448; 60-6); the rest fold under "28 more, none allowed" (C9, `partFold`), held as
 * they were while that fold stays open. An allowed adventure's own rules sit under its row, one step further in, each
 * "From <adventure>" (sp-13, 56-3); switched off, they hide with it.
 */
export function PartRows({
  rows,
  onAllow,
  users,
  ruleRow,
}: {
  rows: readonly PartRow[];
  onAllow?: (part: SupplementPart, allowed: boolean) => void;
  /** Who holds something from an article (#328): switched off, its row says "Used by 2 characters" (56-3's words). */
  users?: (part: SupplementPart) => readonly string[];
  ruleRow: (item: Extract<SupplementItem, { kind: 'rule' }>) => ReactNode;
}) {
  // The folded ids as the fold opened (null while it is folded).
  const [held, setHeld] = useState<string[] | null>(null);
  // A switch tapped: no toast (page 92 part 2, 92-6); its row glows once and its words change.
  const [glowing, glow] = useRowGlow();
  const used = (r: PartRow) => (r.allowed ? 0 : (users?.(r.part).length ?? 0));
  const fold = partFold(rows, held, (r) => used(r) > 0);
  const row = (r: PartRow) => (
    <Fragment key={r.part.id}>
      <div className={glowing === r.part.id ? `rule-row part-row ${ROW_GLOW}` : 'rule-row part-row'}>
        <Switch
          label={
            <span className="part-row__text">
              <span className="rule-row__name">
                {r.part.name}
                {/* Read out as one sentence: "Marsh creatures. Reed Zine 2. 8 creatures, 1 table". */}
                {r.meta && <span className="visually-hidden">. </span>}
              </span>
              {r.meta && <span className="rule-row__source">{r.meta}</span>}
              {used(r) > 0 && (
                <span className="rule-row__used">
                  <span className="visually-hidden">. </span>
                  <WarningLine>{usedByWords(used(r))}</WarningLine>
                </span>
              )}
            </span>
          }
          on={r.allowed}
          onChange={(allowed) => {
            glow(r.part.id);
            onAllow?.(r.part, allowed);
          }}
        />
      </div>
      {r.allowed && r.rules.length > 0 && (
        <div className="supplement__rows supplement__own" role="group" aria-label={`${r.part.name}: its own rules`}>
          {r.rules.map((item) => (
            <Fragment key={`rule:${item.rule.id}`}>{ruleRow(item)}</Fragment>
          ))}
        </div>
      )}
    </Fragment>
  );
  const folded = fold.folded.length > 0;
  return (
    <div className="supplement__rows">
      {fold.shown.map(row)}
      {folded && (
        <div className="supplement__topic">
          <GroupToggle topic name={fold.name} count={fold.count} open={held !== null} onToggle={() => setHeld(held ? null : fold.folded.map((r) => r.part.id))} />
          {held && fold.folded.map(row)}
        </div>
      )}
    </div>
  );
}

/** The reveal glow's class (spd-4; `.reveal-glow`, parts.css; `src/app/revealGlow.ts` holds it for the app's reveals). */
export const ROW_GLOW = 'reveal-glow';
/** How long a row carries it: the longer of its two looks (`--reveal-glow-still`, 1 s), as `REVEAL_GLOW_MS`. */
export const ROW_GLOW_MS = 1000;

/**
 * An on/off control's row after a tap (page 92 part 2, 92-6; F-026): it glows once, in place of a toast. Gives the id
 * glowing now (null for none) and the call that starts one; a new tap restarts it on its own row.
 */
export function useRowGlow(): [string | null, (id: string) => void] {
  const [glowing, setGlowing] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  const glow = useCallback((id: string) => {
    if (timer.current !== null) clearTimeout(timer.current);
    setGlowing(id);
    timer.current = setTimeout(() => {
      timer.current = null;
      setGlowing(null);
    }, ROW_GLOW_MS);
  }, []);
  return [glowing, glow];
}

/**
 * The words behind a part's or a pick list's ⓘ (#595; page 134, 134-1 to 134-3, approved 2027-01-02): the pack's own, a
 * paragraph each, its page last; then what Off does, smaller. With no words in the pack, what Off does stands alone.
 */
export function RuleThenOff({ about, off }: { about: readonly string[]; off?: string }) {
  return (
    <>
      {about.map((words, i) => (
        <p key={i} className="rule-sheet__about">
          {words}
        </p>
      ))}
      {off && <p className={about.length > 0 ? 'rule-sheet__off rule-sheet__off--after' : 'rule-sheet__off'}>{off}</p>}
    </>
  );
}

/** A pick list's change, as its caller saves it: these members allowed or not. False when it did not save (they go back). */
export type PickChange = (memberIds: readonly string[], allowed: boolean) => boolean | void | Promise<boolean>;

/**
 * A pick list's row (C3, sp-11; mockup december/56, frames 56-1 and 56-2, approved 2026-11-30): its name and the list's
 * state as a button with ▾ (tf-3), "0 of 16 allowed ▾", opening the choices' pop-up in its pick-many variant
 * (`PickListSheet`). Its members save at once through `onChange`. Closing the pop-up after a change shows no toast
 * (page 92 part 2, 92-6: an on/off control): the row's count changes and the row glows once (spd-4); a switch tapped
 * again undoes, and each change has its Undo in the log. Blocked (a retired campaign), a tap says why from the button
 * and opens nothing.
 *   In a setting's chapters (page 62, 62-1 and 62-3, approved 2026-12-04) it says what it changes under its name
 * (`line`, "Changes Classes and levels") and has its ⓘ (`about`, then `off`: critique finding 2 of page 62; #595).
 */
export function PickListRow({
  name,
  members,
  onChange,
  blocked,
  onBlocked,
  line,
  about = [],
  off,
  nobody,
}: {
  name: string;
  members: readonly PickMember[];
  /** Under its name, as an optional rule's: "Changes Classes and levels". */
  line?: string;
  /** Its ⓘ's words, after its name: the pack's, of the core rule it limits (#595; 134-2). No ⓘ without them or `off` (page 56's rows have neither). */
  about?: readonly string[];
  /** What Off does, last in its ⓘ and smaller. */
  off?: string;
  /** A Warning line under its line while none of it is allowed: "No class is allowed: nobody can make a character." (62-4). */
  nobody?: string;
  onChange: PickChange;
  blocked?: string;
  /** A tap while blocked: why, and the tapped button for the pop-up from the button (page 92 part 2, ⚑ 10). */
  onBlocked?: (why: string, button: Element) => void;
}) {
  const [open, setOpen] = useState<string[] | null>(null);
  const [glowing, glow] = useRowGlow();
  const [info, setInfo] = useState(false);
  const count = pickCountWords(members.filter((m) => m.allowed).length, members.length);
  // A member off that characters use (#328; 56-3): "Ash-kin is off and used by 2 characters" under the list's name, for
  // the first two in the list's order, then "and 3 more off and in use" (#449; 60-7).
  const offAndUsed = members.filter((m) => !m.allowed && (m.usedBy?.length ?? 0) > 0);
  return (
    <div className={glowing ? `rule-row rule-pick ${ROW_GLOW}` : 'rule-row rule-pick'} role="group" aria-label={name}>
      <div className="rule-row__text">
        <span className="rule-row__name">
          {name}
          {(about.length > 0 || off) && <InfoButton label={name} onOpen={() => setInfo(true)} />}
        </span>
        {line && <span className="rule-row__source">{line}</span>}
        {nobody && (
          <span className="rule-row__used">
            <WarningLine>{nobody}</WarningLine>
          </span>
        )}
        {offAndUsed.slice(0, USED_SHOWN).map((m) => (
          <span key={m.id} className="rule-row__used">
            <WarningLine>{offAndUsedWords(m.name, m.usedBy!.length)}</WarningLine>
          </span>
        ))}
        {offAndUsed.length > USED_SHOWN && (
          <span className="rule-row__used rule-row__used-more warning-line">
            {/* Unseen: it keeps the room of the signs above, so the words line up (60-7). */}
            <WarningSign />
            <span>{moreUsedWords(offAndUsed.length - USED_SHOWN)}</span>
          </span>
        )}
      </div>
      <div className="rule-row__control">
        <button
          type="button"
          className="button-secondary rule-row__value rule-pick__button"
          aria-haspopup="dialog"
          aria-label={`${name}: ${count}. Change`}
          onClick={(event) => (blocked ? onBlocked?.(blocked, event.currentTarget) : setOpen(members.filter((m) => m.allowed).map((m) => m.id)))}
        >
          <span className="rule-row__value-name">{count}</span>
          <span className="rule-row__value-open" aria-hidden="true">
            ▾
          </span>
        </button>
      </div>
      {info && (
        <Dialog label={name} onClose={() => setInfo(false)}>
          <RuleThenOff about={about} off={off} />
        </Dialog>
      )}
      {open && (
        <PickListSheet
          name={name}
          members={members}
          onChange={onChange}
          onClose={(now) => {
            const visit = pickVisit(open, now);
            setOpen(null);
            // No toast (92-6): the count says it, and the row glows once when the visit changed something.
            if (visit.added.length > 0 || visit.removed.length > 0) glow(name);
          }}
        />
      )}
    </div>
  );
}

/**
 * The choices' pop-up, its pick-many variant (C3; 56-2): the list's name, "3 of 16 allowed" at its head (read out as it
 * changes) beside "Allow all 16" and "Allow none" (plain buttons, 8 px apart), then a Switch row per member, its name,
 * its source and its ⓘ; two columns in the Wide pop-up from 700 px, one in the sheet from the foot on a phone. Each
 * switch saves at once (`onChange`); one that fails to save goes back. `onClose` gets the members allowed as it closes.
 */
export function PickListSheet({ name, members, onChange, onClose }: { name: string; members: readonly PickMember[]; onChange: PickChange; onClose: (allowed: string[]) => void }) {
  const [on, setOn] = useState<string[]>(() => members.filter((m) => m.allowed).map((m) => m.id));
  // The members allowed now, read by a change and by closing between renders (a quick second tap, Allow all).
  const now = useRef(on);
  const [about, setAbout] = useState<PickMember | null>(null);
  const change = (ids: readonly string[], allowed: boolean) => {
    const moved = ids.filter((id) => now.current.includes(id) !== allowed);
    if (moved.length === 0) return;
    const next = allowed ? [...now.current, ...moved] : now.current.filter((id) => !moved.includes(id));
    now.current = next;
    setOn(next);
    // A change that did not save goes back (the caller's error toast says why).
    const back = () => {
      now.current = allowed ? now.current.filter((id) => !moved.includes(id)) : [...now.current, ...moved.filter((id) => !now.current.includes(id))];
      setOn(now.current);
    };
    const saved = onChange(moved, allowed);
    if (saved === false) back();
    else if (saved instanceof Promise) void saved.then((ok) => !ok && back());
  };
  return (
    // The sheet from the foot on a phone, the Wide pop-up from 700 px (56-2), wherever its row sits.
    <SheetScope.Provider value>
      <Dialog label={name} wide onClose={() => onClose(now.current)}>
        <div className="pick-sheet__all">
          <p className="pick-sheet__count" aria-live="polite">
            {pickCountWords(on.length, members.length)}
          </p>
          <button type="button" className="button-secondary" onClick={() => change(members.map((m) => m.id), true)}>
            {/* #1133 C, R3-23 (Francis, 2026-12-19: "take your advice"): the tick and the cancel at the left of their words. */}
            <Icon name="check-mark" size={20} />
            Allow all {members.length}
          </button>
          <button type="button" className="button-secondary" onClick={() => change(members.map((m) => m.id), false)}>
            <Icon name="cancel" size={20} />
            Allow none
          </button>
        </div>
        <div className="pick-sheet__rows">
          {members.map((m) => (
            <div key={m.id} className="rule-row pick-member" role="group" aria-label={m.name}>
              <div className="rule-row__text">
                <span className="pick-member__name">
                  {m.name}
                  {m.about && <InfoButton label={m.name} onOpen={() => setAbout(m)} />}
                </span>
                {m.source && <span className="rule-row__source">{m.source}</span>}
                {/* Off and in use (#328; 56-3): its own row says so, as the GM switches it. */}
                {!on.includes(m.id) && (m.usedBy?.length ?? 0) > 0 && (
                  <span className="rule-row__used">
                    <WarningLine>{usedByWords(m.usedBy!.length)}</WarningLine>
                  </span>
                )}
              </div>
              <div className="rule-row__control rule-row__control--switch">
                <Switch bare label={m.name} on={on.includes(m.id)} onChange={(allowed) => change([m.id], allowed)} />
              </div>
            </div>
          ))}
        </div>
        {about && (
          // A pop-up opened from inside the sheet keeps its own form, the card (CLAUDE.md, Things Claude gets wrong).
          <SheetScope.Provider value={false}>
            <Dialog label={about.name} onClose={() => setAbout(null)}>
              <p className="rule-sheet__about">{about.about}</p>
              {about.source && <p className="rule-row__source">{about.source}</p>}
            </Dialog>
          </SheetScope.Provider>
        )}
      </Dialog>
    </SheetScope.Provider>
  );
}

const COUNT_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];

/** One pack's part of a `ruleKey` card: its name, its rule's choices, the one ticked (null when another pack counts). */
export interface RuleKeyPack {
  label: string;
  choices: readonly RuleChoice[];
  ticked: string | null;
  /** The tapped choice's button comes too, for a refusal's pop-up from the button (page 92 part 2, ⚑ 10). */
  onPick: (choiceId: string, button: Element) => void;
}

/** A topic as the start of a line: "Initiative ties". */
const capital = (topic: string) => topic.charAt(0).toUpperCase() + topic.slice(1);

/** The fold line's words for the choice that counts (rc-fold): "Roll again (Fen Rules)". */
export const countingWords = (choice: string, pack: string): string => `${choice} (${pack})`;

/**
 * A `ruleKey` group two or more packs offer (tf-1, 2026-11-03; mockup library/05 #1 A): each pack's name and its
 * choices as full-width strips; one tap picks that choice and that pack for the campaign. The ✓ and the Selected wash
 * mark the one that counts. The packs' order doesn't matter here: the pick is the campaign's answer.
 * It folds as the groups around it do (rc-fold, Francis 2026-11-20: "it takes up too much screen real estate and
 * never closes"; his pictures approved with fixes the same day): folded, a plain row like theirs, "▸ Initiative ties,
 * Roll again (Fen Rules)", no box; open, the box under the row (the topic is on the row, not again). "Two packs offer it;
 * one choice counts." stands behind the ⓘ beside the row (#1133 C, R4-30, 2026-12-19). Folded as it first shows while a choice counts, open while none does, and open
 * from the start where the GM is meant to pick (`startOpen`, the new campaign's step). Plain component state, nothing
 * stored: a pick inside never folds it shut.
 */
export function RuleKeyCard({ topic, packs, startOpen = false, gone }: { topic: string; packs: readonly RuleKeyPack[]; startOpen?: boolean; /** The line of a counting rule whose stored choice its pack no longer has (#2634). */ gone?: string }) {
  const many = COUNT_WORDS[packs.length] ?? String(packs.length);
  const counting = packs.flatMap((pack) => pack.choices.filter((c) => c.id === pack.ticked).map((choice) => ({ pack: pack.label, choice: choice.name })))[0];
  const [open, setOpen] = useState(startOpen || !counting);
  return (
    <div className="rule-card">
      {/* #1133 C, R4-30 (Francis, 2026-12-19: "take your advice"): "Two packs offer it; one choice counts." moved behind
          the ⓘ beside the rule's name. */}
      <div className="rule-card__head">
        <GroupToggle name={capital(topic)} count={counting ? countingWords(counting.choice, counting.pack) : 'nothing picked yet'} open={open} onToggle={() => setOpen((o) => !o)} />
        <InfoWords title={capital(topic)} words={`${many} packs offer it; one choice counts.`} />
      </div>
      {/* Outside the head: a long line there pushes the ⓘ away from the name. */}
      {gone && (
        <div className="rule-card__gone">
          <WarningLine>{gone}</WarningLine>
        </div>
      )}
      {open && (
        <div className="creation-callout rule-key" role="group" aria-label={`Choice for ${topic}`}>
          {packs.map((pack) => (
            <div key={pack.label} className="rule-key__pack" role="group" aria-label={pack.label}>
              <p className="rule-key__pack-name" aria-hidden="true">
                {pack.label}
              </p>
              {pack.choices.map((choice) => (
                <button
                  key={choice.id}
                  type="button"
                  className="button-secondary rule-sheet__choice"
                  aria-pressed={choice.id === pack.ticked}
                  aria-label={`${pack.label}, ${choice.name}${choice.pack && choice.pack !== pack.label ? `, from ${choice.pack}` : ''}`}
                  onClick={(event) => pack.onPick(choice.id, event.currentTarget)}
                >
                  <span className="rule-sheet__choice-name">
                    {choice.id === pack.ticked && <span aria-hidden="true">✓ </span>}
                    {choice.name}
                    {/* A choice an overlay brought to this pack's rule (of-1, extends). */}
                    {choice.pack && choice.pack !== pack.label && <span className="rule-sheet__default">, from {choice.pack}</span>}
                  </span>
                  {choice.notes && <span className="rule-sheet__choice-notes">{plainLinks(choice.notes)}</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * A rival rule after attaching a pack (07, "New choice for <topic>"): each pack's choice as a button and which one
 * counts. In set-up and Rules for this campaign the group is a `RuleKeyCard` (tf-1). It shows only while the GM's
 * confirm waits, so it starts open; it folds as `RuleKeyCard` does (rc-fold, 2026-11-20): its row, "▸ New choice for
 * item load, Weight (Fen Rules)", folded or open on one raised tile (#2509), the topic not said again.
 */
export function RuleClashCallout({
  topic,
  offers,
  now,
  nowNote = 'on top',
  title,
}: {
  topic: string;
  offers: readonly { label: string; onOpen: () => void }[];
  /** The choice that counts now, and its pack. */
  now: { choice: string; pack: string };
  /** Why that one counts: "on top" (the order) or "your pick". */
  nowNote?: string;
  /** The row's words in place of the topic: "New choice for encumbrance" after attaching a pack that brings a rival rule (07). */
  title?: string;
}) {
  const [open, setOpen] = useState(true);
  const many = COUNT_WORDS[offers.length] ?? String(offers.length);
  return (
    // In the standard look (#2509): one raised tile, no box in it.
    <div className="rule-card rule-card--tile tile-surface">
      {/* #1133 C, R4-30: the line moved behind the ⓘ beside the rule's name. */}
      <GroupToggle
        name={title ?? capital(topic)}
        count={countingWords(now.choice, now.pack)}
        open={open}
        onToggle={() => setOpen((o) => !o)}
        info={<InfoWords title={title ?? capital(topic)} words={`${many} packs offer it; one choice counts for the campaign.`} />}
      />
      {open && (
        <div className="rule-clash" role="group" aria-label={title ?? `Choice for ${topic}`}>
          <div className="rule-clash__offers">
            <ButtonGroup>
              {offers.map((offer) => (
                <button key={offer.label} type="button" className="button-secondary button-secondary--small" onClick={offer.onOpen}>
                  {offer.label}
                </button>
              ))}
            </ButtonGroup>
          </div>
          <p className="rule-clash__now">
            Now: {now.pack}, {now.choice} ({nowNote}).
          </p>
        </div>
      )}
    </div>
  );
}

/** A pack's presets (A8; 05 Optional rules grouped): "Presets ·" then one quiet button per preset, opening its preview. */
export function RulePresets({ presets, onOpen }: { presets: readonly { id: string; name: string }[]; onOpen: (presetId: string, button: Element) => void }) {
  if (presets.length === 0) return null;
  return (
    <div className="rule-presets" role="group" aria-label="Presets">
      <span className="rule-presets__label">Presets:</span>
      {presets.map((preset) => (
        <button key={preset.id} type="button" className="button-secondary button-secondary--small rule-presets__preset" aria-haspopup="dialog" onClick={(event) => onOpen(preset.id, event.currentTarget)}>
          {preset.name}
        </button>
      ))}
    </div>
  );
}

/**
 * A preset's preview (A8: a preview and a confirm, then Undo): its notes, each rule it moves ("Creation method: Basic
 * → Advanced"), any further line (the load method it moves), and the rules it leaves with why. Nothing to change says
 * so, and its X closes it (mc-43a: no Close button beside an X).
 */
export function RulePresetPreview({
  name,
  notes,
  moves,
  also = [],
  kept = [],
  onUse,
  onClose,
}: {
  name: string;
  notes?: string;
  moves: readonly { name: string; from: string; to: string }[];
  /** Lines after the moves: "The load method becomes Slots: every character's load is read again." */
  also?: readonly string[];
  kept?: readonly { name: string; why: string }[];
  onUse: () => void;
  onClose: () => void;
}) {
  const nothing = moves.length === 0;
  return (
    <Dialog label={nothing ? name : `Use ${name}?`} onClose={onClose}>
      {notes && <p className="rule-sheet__about">{notes}</p>}
      {nothing ? (
        <p className="reading">Your rules match {name} already: nothing to change.</p>
      ) : (
        <>
          <p className="reading">{moves.length === 1 ? 'It changes one rule:' : `It changes ${moves.length} rules:`}</p>
          <ul className="rule-sheet__notes">
            {moves.map((m) => (
              <li key={m.name}>
                <b>{m.name}</b>: {m.from} → {m.to}
              </li>
            ))}
          </ul>
          {also.map((line) => (
            <p key={line} className="reading">
              {line}
            </p>
          ))}
        </>
      )}
      {kept.length > 0 && (
        <ul className="rule-sheet__notes">
          {kept.map((k) => (
            <li key={k.name}>
              <b>{k.name}</b> stays as it is: it {k.why}.
            </li>
          ))}
        </ul>
      )}
      {/* mc-43a: a sheet with an X has no Close button; with nothing to change the X is the way out. */}
      {!nothing && (
        <div className="dialog__actions">
          <button type="button" className="button-secondary button-secondary--small" onClick={onClose}>
            <Icon name="cancel" size={20} />
            Not now
          </button>
          <button
            type="button"
            className="button-primary"
            onClick={() => {
              onUse();
              onClose();
            }}
          >
            {/* #1133 C, R3-24: the tick and the cancel at the left of their words. */}
            <Icon name="check-mark" size={20} />
            Use {name}
          </button>
        </div>
      )}
    </Dialog>
  );
}
