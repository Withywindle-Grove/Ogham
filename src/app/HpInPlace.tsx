// Hit points in place (ruled 2026-11-08, mockup players/04 C), the one HP box both the Player screen and the full
// sheet's left column draw (plan m5b-sheet-revised A1): the figure at the left (a tap types a value), − and + at the
// right, each tap at once; taps within two seconds fold into one setHp, one log line with its Undo, and no toast (the
// figure shows it; page 92 part 2, 92-7). With no most recorded,
// a quiet Set max. Someone who may not change the character gets the blocked Sheet saying who may.
//
// Bonus hit points held (pp-33, ticket #637; page 66, approved 2026-12-06): the band under the bar; − takes them first,
// a point a tap (R1), + never refills them; a burst that took any is sent with what is left (pp-32's one write), the band
// shows the split, and its Undo is the log's (a reversing event, so the source and the end come back too); a typed figure sets hit points only, and the pop-up says the bonus stays (R2).
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react';
import { isGm, runCommand, type ChangeTarget, type CurrentUser } from '../core/commands.ts';
import type { KeptBonusHp } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { showUndo } from '../core/commandQueue.ts';
import { dropUndo } from '../core/tapUndo.ts';
import { findLatestChange, undoEvent } from '../core/undo.ts';
import { editCharacter, type CharacterRef } from '../modules/characters/commands.ts';
import { bandSourceWords, bonusWords, burstWordsWithBonus, HP_BURST_MS, hpKey, hpLine, readHpInput, setHp, shownHp, stepWithBonus } from '../modules/characters/hp.ts';
import { useBonusHpHeld } from './bonusHpHeld.ts';
import { hpSegments } from '../modules/characters/play.ts';
import { HP_MAX_FIELD, requestSheetChange } from '../modules/characters/sheetChanges.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { HpBox } from '../ui/HpBox.tsx';
import { SmallName } from '../ui/SmallName.tsx';
import { useToast, useToastSwap } from '../ui/ToastHost.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { registry } from './services.ts';
import { STALE_WORDS, useTapState, wentBackSilently, wentBackWords } from './tapShown.tsx';
import { whoMayChange } from './whoMayChange.ts';
import { changedSince, dropBurst, hpFromCopy } from './hpBurstCopy.ts';
import { possessive } from '../core/nameWords.ts';
import { Icon } from '../ui/icons.tsx';

export type HpCharacter = CharacterRef & { name: string; hpCurrent: number | null; hpMax: number | null; bonusHp?: KeptBonusHp };

/** The figure the HP box shows and its setter: one copy, kept by whoever else reads it (the head's Down ring, pss-7). */
export type ShownHp = readonly [number | null, (hp: number | null) => void];

/** The HP box's figure, from the character's hit points until a tap or a read moves it. */
export function useShownHp(character: Pick<HpCharacter, 'hpCurrent' | 'hpMax'>): ShownHp {
  return useState<number | null>(() => shownHp(character.hpCurrent, character.hpMax));
}

export function HpInPlace({
  db,
  user,
  character,
  downAt,
  onSaved,
  onMaxSaved,
  shown,
  clockNow,
  units = null,
}: {
  /** The campaign's lengths of time (seconds a turn, an hour): the band says a clock-ended bonus's time left (#715). */
  units?: Readonly<Record<string, number>> | null;
  /**
   * The campaign clock as the screen keeps it (the Player screen's status book, read again as it moves): bonus hit
   * points past their end on it are none at once. Without it, the box reads the clock itself when it needs it.
   */
  clockNow?: number | null;
  db: Db;
  user: CurrentUser;
  character: HpCharacter;
  /** The HP at which the rules set marks a character Down (`downAtOf`); null: the toast never says Down. */
  downAt: number | null;
  onSaved?: () => void;
  /**
   * The figure the box shows, when another part reads it too (the Player screen's head, for its Down ring): the box
   * moves it (a tap, a burst, an Undo, a read) and the caller keeps the one copy. Without it the box keeps its own.
   */
  shown?: ShownHp;
  /** The most hit points were set ("Set max", N24), so the character is read again. */
  onMaxSaved?: () => void;
}) {
  const toast = useToast();
  const swap = useToastSwap();
  // A burst refused or unanswered (perf P7b): the figure fades as it goes back (pst-8); no waiting tag here (P7b ⚑ 2).
  const hpTap = useTapState(db, character.campaignId, [hpKey(character.id)]);
  const own = useShownHp(character);
  const [hp, setHpShown] = shown ?? own;
  const [open, setOpen] = useState<'type' | 'max' | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const max = character.hpMax;
  // The bonus hit points held now (none past an end on the clock), and the figure the band shows as taps move it.
  const held = useBonusHpHeld(db, character.campaignId, character.bonusHp, clockNow);
  const heldAmount = held?.amount ?? 0;
  // An end on the clock not read yet (or failed): the band is drawn, but − takes nothing from it (review of #651, 1).
  const unread = held?.unread === true;
  const [bonus, setBonusShown] = useState(heldAmount);
  const bonusRef = useRef(heldAmount);

  async function save(next: number) {
    const before = hp;
    shownRef.current = next;
    setHpShown(next);
    setBusy(true);
    setError(null);
    const result = await sending(runCommand(registry, db, user, setHp, { character, hpCurrent: next }));
    setBusy(false);
    if (!result.ok) {
      shownRef.current = before;
      setHpShown(before);
      setWentBack((n) => n + 1);
      // Ruling 1's sentences, once the answer is in (P7b ⚑ 4): the pop-up still waits for it.
      setError(wentBackWords(result));
      return false;
    }
    onSaved?.();
    return true;
  }

  // The burst (ruled 2026-11-08): − and + change the figure at once; two seconds after the last tap the burst's total
  // goes as one setHp, so the log has one line and one Undo. The figure shown lives in a ref too, so a tap
  // reads the latest one before React draws it.
  const blocked = useBlockedSheet();
  const mayChange = registry.can(user, setHp.name, character);
  const shownRef = useRef(hp);
  // A burst: where it started (hit points and bonus), what its − taps took from each (the split, pp-33), its timer, once
  // sent, whether it went through; `unread`: begun while the bonus's end was unread, it leaves the band alone; `onCopy`:
  // hpBurstCopy.ts. A burst that took bonus hit points keeps its toast with Undo (⚑ 1 of #1337's review, ruled "as
  // recommended", 18 Dec): its write's event, for that Undo, and the toast's id, so a refusal turns it (pst-1).
  type Burst = { start: number; startBonus: number; unread: boolean; fromBonus: number; fromHp: number; timer: ReturnType<typeof setTimeout>; sent?: Promise<boolean>; target?: ChangeTarget | null; eventId?: string | null; toastId?: number; onCopy?: boolean };
  const burstRef = useRef<Burst | null>(null);
  // Writes on their way (fix-hp-remount-race): while one is, the figure shown is newer than the character passed in.
  const outRef = useRef(0);
  const [wentBack, setWentBack] = useState(0); // A write went back: the figure read while it was out shows (⚑ 1 of #886).
  function sending<T>(work: Promise<T>): Promise<T> {
    outRef.current += 1;
    return work.finally(() => {
      outRef.current -= 1;
    });
  }
  const showBonus = (next: number) => {
    bonusRef.current = next;
    setBonusShown(next);
  };
  /** Puts the band back where a burst found it; a burst that took nothing from it (its end unread) leaves it be. */
  const restoreBonus = (burst: Pick<Burst, 'startBonus' | 'unread'>) => void (burst.unread || showBonus(burst.startBonus));

  /**
   * Sends a burst's total: one setHp from where it started to where it is now, with the bonus left when its taps took
   * any (one write, one log line; pp-32). Undo after this sends it back.
   */
  async function send(burst: Burst, now: number): Promise<boolean> {
    const tookBonus = burst.fromBonus > 0;
    if (now === burst.start && !tookBonus) return true;
    const sentAt = Date.now();
    const result = await sending(runCommand(registry, db, user, setHp, { character, hpCurrent: now, ...(tookBonus ? { bonusLeft: bonusRef.current } : {}) }));
    if (!result.ok) {
      // Refused or no answer (pst-1, pst-9): the error toast, a late error (92-10), with no Undo; on something taken
      // away, silently (pst-5).
      if (!wentBackSilently(db, character.campaignId, [hpKey(character.id)], sentAt)) {
        const refused = { text: wentBackWords(result), error: true };
        if (burst.toastId === undefined) swap.show(refused);
        else swap.turn(burst.toastId, refused);
      }
      return false;
    }
    // A burst that took bonus hit points: the write's own event, kept for its toast's Undo (FX3-15, #941).
    burst.target = result.target ?? null;
    if (tookBonus && burst.target) {
      const found = await findLatestChange(db, character.campaignId, setHp.name, user.id, burst.target);
      burst.eventId = found.kind === 'found' ? found.eventId : null;
    }
    onSaved?.();
    return true;
  }

  /** Sends the burst still waiting, at once (before typing a value, or when the box goes away). */
  function flush(): Promise<boolean> {
    const pending = burstRef.current;
    if (!pending) return Promise.resolve(true);
    clearTimeout(pending.timer);
    burstRef.current = null;
    const now = shownRef.current ?? pending.start;
    pending.sent = send(pending, now).then((sent) => {
      if (!sent) {
        shownRef.current = pending.start;
        setHpShown(pending.start);
        restoreBonus(pending);
        setWentBack((n) => n + 1);
      }
      return sent;
    });
    return pending.sent;
  }
  function step(by: 1 | -1) {
    if (!mayChange) return blocked.explain(by < 0 ? 'Take damage' : 'Heal', whoMayChange(user, character, `${possessive(character.name)} hit points`), tappedButton());
    const current = shownRef.current;
    if (current === null) return;
    const pending = burstRef.current;
    const untaken = pending?.unread ?? unread;
    const currentBonus = untaken ? 0 : bonusRef.current;
    const next = stepWithBonus({ hp: current, bonus: currentBonus }, max, by);
    const start = pending?.start ?? current;
    const startBonus = pending?.startBonus ?? currentBonus;
    const fromBonus = (pending?.fromBonus ?? 0) + next.fromBonus;
    const fromHp = (pending?.fromHp ?? 0) + next.fromHp;
    const moved = next.hp !== current || next.bonus !== currentBonus;
    // A tap that moves nothing (at 0, or at the most) says why from the tapped − or + (page 92 part 2, 92-8), during a
    // burst too (review of #1337, Important 3): the burst's timer is left alone, so it is sent as it would have been.
    if (!moved) return blocked.explain(burstWordsWithBonus({ name: character.name, start: { hp: current, bonus: currentBonus }, now: next, max, downAt, step: by, fromBonus: 0, fromHp: 0 }).text, '', tappedButton());
    if (pending) clearTimeout(pending.timer);
    shownRef.current = next.hp;
    setHpShown(next.hp);
    if (!untaken) showBonus(next.bonus);
    const onCopy = pending ? pending.onCopy : hpFromCopy(db, user.id, character.campaignId);
    const mine: Burst = { start, startBonus, unread: untaken, fromBonus, fromHp, onCopy, timer: setTimeout(() => void flush(), HP_BURST_MS) };
    burstRef.current = mine;
    // The figure shows the change (page 92 part 2, 92-7: an HP figure is a result the screen shows): no toast. Undo is
    // the log's, once the burst is sent: one setHp, one line. A burst that took bonus hit points keeps its toast with
    // Undo (⚑ 1 of #1337's review, ruled 18 Dec): + never refills the bonus, so a mis-tap needs a quick way back.
    if (fromBonus === 0) return;
    const words = burstWordsWithBonus({ name: character.name, start: { hp: start, bonus: startBonus }, now: next, max, downAt, step: by, fromBonus, fromHp });
    mine.toastId = swap.show({ text: words.text, ...(words.split ? { detail: words.split } : {}), onUndo: () => undoBonusBurst(mine) });
  }

  /**
   * The Undo of a burst that took bonus hit points: still waiting, it is dropped and nothing is sent; once sent, it is
   * undone as the log undoes it (its event reversed), so the bonus comes back with what granted it and when it ends.
   */
  function undoBonusBurst(mine: Burst) {
    if (burstRef.current === mine) clearTimeout(mine.timer);
    const waiting = burstRef.current === mine;
    if (waiting) burstRef.current = null;
    shownRef.current = mine.start;
    setHpShown(mine.start);
    restoreBonus(mine);
    if (waiting) return;
    // On the store, its slices show the Undo at once too (DC1, #884), before the event is looked up.
    const shown = showUndo(db, user.id, character.campaignId, setHp.name, { value: hpKey(character.id) });
    void sending(
      (async () => {
        if (!(await mine.sent)) return dropUndo(shown, null);
        const on = mine.target;
        const eventId = mine.eventId ?? (on ? await findLatestChange(db, character.campaignId, setHp.name, user.id, on).then((f) => (f.kind === 'found' ? f.eventId : null)) : null);
        return undoEvent(registry, db, user, character.campaignId, eventId ?? null, shown);
      })(),
    ).then((result) => {
      if (!result) return;
      if (result.ok) onSaved?.();
      else toast({ text: wentBackWords(result), error: true });
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const typedValue = readHpInput(typed);
    if (typedValue === null) return setError('Type a whole number, like 7 or -2.');
    if (await save(typedValue)) setOpen(null);
  }

  // "Set max" (N24): the most hit points, a whole number of at least 1, saved on the character.
  async function submitMax(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const most = readHpInput(typed);
    if (most === null || most < 1) return setError('Type a whole number of at least 1, like 8.');
    setBusy(true);
    setError(null);
    // Once approved, a player's Max HP waits for the GM like any Max HP change, the first one too (Design on #567, ⚑ 3).
    const asks = !isGm(user, character.campaignId) && character.approval === 'approved';
    const result = asks
      ? await runCommand(registry, db, user, requestSheetChange, { character, field: HP_MAX_FIELD, label: 'Max HP', to: most })
      : await runCommand(registry, db, user, editCharacter, { character, changes: { hpMax: most } });
    setBusy(false);
    if (!result.ok) return setError(result.message);
    setOpen(null);
    // Sent to the GM, or set: a confirmation, so no toast (page 92 part 2, 92-T).
    onSaved?.();
    onMaxSaved?.();
  }

  const openMax = () => {
    setTyped('');
    setError(null);
    setOpen('max');
  };

  // The figure's tap: a small Sheet to type a value, after sending any burst still waiting.
  const openType = async () => {
    if (!mayChange) return blocked.explain('Hit points', whoMayChange(user, character, `${possessive(character.name)} hit points`), tappedButton());
    if (busy) return;
    await flush();
    setTyped(shownRef.current === null ? '' : String(shownRef.current));
    setError(null);
    setOpen('type');
  };

  // The box stays drawn across a reload (fix-hp-remount-race): each time the character is read again (a save landing,
  // an Undo from the log, the GM's change) its figure shows, even when the number is unchanged, unless a burst waits or
  // a write is on its way: then the figure on screen is newer than the one passed in, and a tap must start from it.
  const given = shownHp(character.hpCurrent, character.hpMax);
  // The bonus held is read again with it (a grant taken, a rest, an Undo), on the same terms.
  const takeGiven = useEffectEvent((next: number | null, nextBonus: number) => {
    // A burst begun on the device copy whose figure moved since goes back unsent (⚑ 1 of #886): the fresh one shows.
    if (changedSince(burstRef.current, next, nextBonus)) burstRef.current = dropBurst(burstRef.current, swap, STALE_WORDS);
    if (burstRef.current || outRef.current > 0) return;
    if (bonusRef.current !== nextBonus) showBonus(nextBonus);
    if (shownRef.current === next) return;
    shownRef.current = next;
    setHpShown(next);
  });

  // Leaving mid-burst still sends it. Effects come after every handler that changes the burst's refs (React compiler).
  const flushOnLeave = useEffectEvent(() => void flush());
  useEffect(() => () => flushOnLeave(), []);
  useEffect(() => takeGiven(given, heldAmount), [given, heldAmount, character, wentBack]);

  return (
    <>
      {blocked.sheet}
      <HpBox
        hp={hp}
        max={max}
        fills={hpSegments(hp, max).fills}
        figureLabel={hp === null ? 'Hit points not set yet. Type them' : `Hit points ${hpLine(hp, max)}${bonus > 0 ? `, and ${bonus} bonus` : ''}. Type a value`}
        onFigure={() => void openType()}
        onStep={step}
        returnedAt={hpTap.returnedAt}
        bonus={bonus > 0 ? { amount: bonus, source: held ? bandSourceWords(held, held.left ?? null, units) : '' } : null}
      />
      {/* No most recorded (N24): the number alone, no bar, and a quiet way to set it. */}
      {hp !== null && max === null && (
        <button type="button" className="button-secondary button-secondary--small vitals__set-max" onClick={openMax}>
          Set max
        </button>
      )}
      {open === 'type' && (
        <Dialog
          label="Hit points"
          firstRow={
            <label htmlFor="hp-typed" /* No title, only the field's small name (prt-1). */>
              <SmallName>{max === null ? 'Current HP' : `Current HP (max ${max})`}</SmallName>
            </label>
          }
          onClose={() => setOpen(null)}
        >
          <form className="hp__keypad hp__keypad--fit" onSubmit={(event) => void submit(event)} noValidate>
            <input id="hp-typed" className="field__input hp__input" type="number" step={1} value={typed} onChange={(event) => setTyped(event.target.value)} />
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <HpFoot onCancel={() => setOpen(null)} />
            {/* A typed figure sets hit points only (page 66, R2; 66-D4): the bonus held is said to stay. */}
            {bonus > 0 && <p className="auth__meta">{`${bonusWords(bonus)} stays as it is.`}</p>}
          </form>
        </Dialog>
      )}
      {open === 'max' && (
        <Dialog label="Max hit points" onClose={() => setOpen(null)}>
          <form className="hp__keypad hp__keypad--fit" onSubmit={(event) => void submitMax(event)} noValidate>
            <label className="label" htmlFor="hp-max-typed">
              Max HP
            </label>
            <input id="hp-max-typed" className="field__input hp__input" type="number" step={1} min={1} value={typed} onChange={(event) => setTyped(event.target.value)} />
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <HpFoot onCancel={() => setOpen(null)} />
          </form>
        </Dialog>
      )}
      {error && open === null && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

/** The foot of the two small hit points pop-ups (Hit points, Max hit points): the pop-up's standard foot, the group at
 *  the right (ft-1, `.dialog__actions`), the accent first as no drawing settles the order; Set and Cancel one height
 *  in their row (p2p-16, 2026-11-18; `.hp__foot` in PlayerScreen.css). In the fitted form (`.hp__keypad--fit`) it sits
 *  directly under the number box, as wide as the box (tf-A2, Francis on the built picture, 19 Nov). */
function HpFoot({ onCancel }: { onCancel: () => void }) {
  return (
    <div className="dialog__actions hp__foot">
      {/* #1133 C-26 (Francis, 2026-12-19): the tick and the cross at the left of the words. */}
      <button type="submit" className="button-primary">
        <Icon name="check-mark" size={20} />
        Set
      </button>
      <button type="button" className="button-secondary button-secondary--small" onClick={onCancel}>
        <Icon name="cancel" size={20} />
        Cancel
      </button>
    </div>
  );
}
