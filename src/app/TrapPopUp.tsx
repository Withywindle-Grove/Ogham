// A trap's pop-up on the GM's Scene (scene-build SB24; #1697; page 97, 97-G71 to 97-G74, on a phone 97-H27 to 97-H30,
// approved 2026-12-22): a tap on the trap's name in the place's text opens it. No title: its kind's icon in a ring that
// glows by the state, the kind as a word, the row's own eye, the book icon and the ✕; the row's whole words; the chance,
// while it is armed; and the row of states.
//   * A tap on Armed or Disarmed changes the trap and closes the pop-up; on Sprung it opens "Who is caught?"
//     (WhoIsCaughtSheet.tsx) in its place, whose ✕ comes back here with nothing changed.
//   * A disarmed trap says that it must be armed first (hard rule 10). Reading ahead, or between expeditions, each state
//     says why it can't change (`held`).
//   * The state is read from the GM's Scene, which every device's change reads again. The players' Scene never has it.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { runCommand, type ChangeTarget, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { trapKindWords, type TrapRow } from '../modules/expedition/trapRows.ts';
import { disarmTrap, rearmTrap, trapStateOf, type TrapRef, type TrapState } from '../modules/expedition/trapState.ts';
import { dieOf, DieGlyph } from '../ui/dice.tsx';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { sayFailed } from '../ui/onScreen.ts';
import type { RowOption } from '../ui/ButtonRow.tsx';
import { ButtonRow, EyeToggle, SkeletonRows } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogChanged } from './campaignLog.tsx';
import type { PartyMemberShown } from './PartyFigures.tsx';
import { PictureFailed } from './PlaceCard.tsx';
import { registry } from './services.ts';
import { TrapMark } from './TrapMark.tsx';
import { TrapRules } from './TrapRules.tsx';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';
import { useGmScene } from './useCampaignStore.ts';
import { WhoIsCaughtSheet } from './WhoIsCaughtSheet.tsx';
import './TrapPopUp.css';

const STATES: readonly RowOption<TrapState>[] = [
  { value: 'armed', label: 'Armed', tone: 'danger' },
  { value: 'disarmed', label: 'Disarmed', tone: 'safe' },
  { value: 'sprung', label: 'Sprung', tone: 'spent' },
];

const ARM_FIRST = { title: 'Arm the trap first', why: 'A disarmed trap can’t spring. Tap Armed, then open it again and tap Sprung.' } as const;

/** The row's own eye (SB3): one store, tapped in the text or here. */
export interface TrapEye {
  shown: boolean;
  onToggle: () => void;
  glowClass: (className: string) => string;
}

/** The pop-up as drawn: words in, taps out. `state` null while it is read; `unread`: what stands in the row's place then. */
export function TrapSheet({ trap, words, state, unread, eye, rules, onPick, onClose, preview = false }: {
  trap: TrapRow;
  /** The row's words, as the text draws them. */
  words: ReactNode;
  state: TrapState | null;
  unread?: ReactNode;
  /** Null until the eyes were read. */
  eye: TrapEye | null;
  /** The book icon; nothing where the pack has no rule on traps. */
  rules: ReactNode;
  onPick: (state: TrapState, button: HTMLButtonElement) => void;
  onClose: () => void;
  preview?: boolean;
}) {
  const kind = trapKindWords(trap.kind);
  const die = trap.springs?.die ? dieOf(trap.springs.die) : null;
  // Focus starts on the state it is in, whose Enter does nothing; the first control is the eye, and an Enter held from
  // the trap's name would show the row to the players. While the state is read the card has it. Runs after the Dialog's own.
  const card = useRef<HTMLDivElement>(null);
  const begun = useRef(false);
  const reading = state === null;
  useEffect(() => {
    const dialog = card.current?.closest<HTMLElement>('[role="dialog"]');
    if (preview || !dialog || (begun.current && document.activeElement !== dialog)) return;
    begun.current = true;
    (dialog.querySelector<HTMLElement>('.trap-sheet__foot [aria-pressed="true"]') ?? dialog).focus({ preventScroll: true });
  }, [preview, reading]);
  return (
    <SheetScope.Provider value>
      <BookFacesScope.Provider value>
        <Dialog
          wide
          label={`${kind}: ${trap.name}`}
          preview={preview}
          onClose={onClose}
          firstRow={
            <p className="trap-kind">
              <span className={`trap-kind__ring${state ? ` trap-kind__ring--${state}` : ''}`}>
                <TrapMark kind={trap.kind} />
              </span>
              {kind}
            </p>
          }
          headAction={
            <span className="trap-sheet__tools">
              {eye && (
                <span className={eye.glowClass('book-rows__glow')}>
                  <EyeToggle label={`Show players: ${trap.name}`} shown={eye.shown} onChange={eye.onToggle} />
                </span>
              )}
              {rules}
            </span>
          }
        >
          <div ref={card} className="trap-sheet">
            <div className="trap-sheet__words">{words}</div>
            {state === 'armed' && trap.springs && (
              <p className="trap-sheet__chance">
                {die && <DieGlyph die={die} />}
                <span>
                  Springs on <strong>{trap.springs.faces}</strong>
                  {trap.springs.die && ` on ${trap.springs.die}`}
                </span>
              </p>
            )}
            <div className="dialog__actions trap-sheet__foot">{state === null && unread ? unread : <ButtonRow label="The trap" options={STATES} value={state} onChange={onPick} />}</div>
          </div>
        </Dialog>
      </BookFacesScope.Provider>
    </SheetScope.Provider>
  );
}

/** The pop-up wired, for a trap of a place of the campaign, mounted while it is open. */
export function TrapPopUp({ db, user, campaignId, group, placeId, trap, words, eye, party, held, explain, onDone, onClose }: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  group: number;
  /** Null for a place read ahead: the trap's state is not known. */
  placeId: string | null;
  trap: TrapRow;
  words: ReactNode;
  eye: TrapEye | null;
  /** Whose figures stand over the trap rules. */
  party: readonly PartyMemberShown[];
  /** Why no trap changes here now; null where it may. */
  held: { title: string; why: string } | null;
  explain: (title: string, why: string, button?: Element | null) => void;
  /** Hit points and statuses may have changed: the page reads them again. */
  onDone: () => void;
  onClose: () => void;
}) {
  const scene = useGmScene(db, user.id, campaignId);
  const show = useToast();
  const changed = useLogChanged();
  const [catching, setCatching] = useState(false);
  const busy = useRef(false);
  const state = scene.value && placeId !== null ? trapStateOf(scene.value.place.trapStates, placeId, trap.rowId) : null;

  /** Closes, and says what happened with its Undo: the text shows no state, so nothing else on the page tells it. */
  function done(command: string, on: ChangeTarget | null, text: string, warning?: string) {
    onClose();
    changed();
    onDone();
    show({
      text,
      ...(warning ? { warning } : {}),
      onUndo: () =>
        void undoAnswered((row) => undoLatest(registry, db, user, campaignId, command, row), on).then((undone) => {
          const notUndone = whyNotUndone(undone);
          changed();
          onDone();
          if (notUndone) show({ text: notUndone, error: true });
        }),
    });
  }

  async function change(to: 'armed' | 'disarmed', at: TrapRef, button: Element) {
    if (busy.current) return;
    busy.current = true;
    const command = to === 'armed' ? rearmTrap : disarmTrap;
    const result = await runCommand(registry, db, user, command, at);
    busy.current = false;
    if (!result.ok) return sayFailed(explain, show, result.message, button);
    done(command.name, answeredRow(result), `${to === 'armed' ? 'Armed' : 'Disarmed'}: ${trap.name}`);
  }

  function pick(to: TrapState, button: HTMLButtonElement) {
    if (held) return explain(held.title, held.why, button);
    if (to === state || state === null || placeId === null) return;
    if (to !== 'sprung') return void change(to, { campaignId, placeId, rowId: trap.rowId }, button);
    if (state === 'disarmed') return explain(ARM_FIRST.title, ARM_FIRST.why, button);
    setCatching(true);
  }

  if (catching && placeId !== null)
    return (
      <WhoIsCaughtSheet db={db} user={user} campaignId={campaignId} group={group} trap={trap} at={{ campaignId, placeId, rowId: trap.rowId }} words={words} explain={explain} onSprung={(on, text, warning) => done('trap.spring', on, text, warning)} onClose={() => setCatching(false)} />
    );
  return (
    <TrapSheet
      trap={trap}
      words={words}
      state={state}
      unread={placeId === null ? null : scene.failed ? <PictureFailed words="Couldn’t read the trap’s state." onRetry={scene.retry} /> : <SkeletonRows rows={1} label="Reading the trap’s state" />}
      eye={eye}
      rules={<TrapRules db={db} userId={user.id} campaignId={campaignId} party={party} />}
      onPick={pick}
      onClose={onClose}
    />
  );
}
