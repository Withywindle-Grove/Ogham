// The trap card (DT5 of docs/specs/dungeon-turn.md; #951; frame 82-8, its second pop-up, of
// design/mockups/december/82-dungeon-exploration-sitting-a.html, approved 2026-12-10; stories 43 to 47). The GM's,
// when a group's visit is at a place whose pack gives a hazard a chance: "The party entered 3. Chapel" over "The pit in
// 3", the chance led by its die (la-12, the Roll row), on whom (the front of the marching order), Sprung / Not sprung
// (answers, never the accent), and the trap's words one tap away. An answer is the built check result (`check.record`,
// traps.ts), logged, with a toast and Undo; the card then asks the next trap of the place, or closes. ✕ closes it for
// this visit. A trap shown to the players (its eye open in Hidden here or on the page) asks no more.
// Mounted by the GM's place page during an expedition (GmPlacePage.tsx), for the group's current visit.
import { useEffect, useId, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { recordCheck } from '../modules/expedition/reminderPlay.ts';
import { loadTrapsHere, TRAP_WORDS, type TrapAsk } from '../modules/expedition/traps.ts';
import type { GroupPlace } from '../modules/expedition/placePlay.ts';
import { dieOf, RollRow } from '../ui/dice.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ButtonRow, SourceLine } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogChanged } from './campaignLog.tsx';
import { registry } from './services.ts';
import { whyNotUndone } from './undoWords.ts';
import './TrapCard.css';

/** The card as drawn (82-8): words in, taps out. `front` the names at the front of the marching order. */
export function TrapCardSheet({
  counter,
  trap,
  front,
  onAnswer,
  onClose,
  preview = false,
  wordsOpen = false,
}: {
  counter: string;
  trap: TrapAsk;
  front: readonly string[];
  onAnswer: (sprung: boolean) => void;
  onClose: () => void;
  preview?: boolean;
  /** The trap's words unfolded as it opens (the layout page's frames). */
  wordsOpen?: boolean;
}) {
  const [open, setOpen] = useState(wordsOpen);
  const id = useId();
  const die = trap.die ? dieOf(trap.die) : null;
  // A sheet from the foot on a phone, a card from 700 px (the 375 px rules: a pop-up becomes a sheet).
  return (
    <SheetScope.Provider value>
      <Dialog label={trap.title} over={counter} onClose={onClose} preview={preview}>
        <div className="trap-card">
          <div>
            <RollRow die={die}>{TRAP_WORDS.springs(trap.chance)}</RollRow>
            {trap.onFirst && <p className="trap-card__on">{TRAP_WORDS.on(front)}</p>}
          </div>
          <ButtonRow
            label={trap.title}
            options={[
              { value: 'sprung', label: TRAP_WORDS.sprung },
              { value: 'not', label: TRAP_WORDS.notSprung },
            ]}
            value={null}
            onChange={(v) => onAnswer(v === 'sprung')}
            answers
          />
          <div className="trap-card__words">
            <button type="button" className="button-quiet trap-card__fold" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
              {TRAP_WORDS.words(trap.name)} ›
            </button>
            {open && (
              <section id={id} className="trap-card__body" aria-label={TRAP_WORDS.words(trap.name)}>
                {trap.trigger && (
                  <p>
                    <b>{TRAP_WORDS.trigger}.</b> {trap.trigger}
                  </p>
                )}
                {trap.effect && (
                  <p>
                    <b>{TRAP_WORDS.effect}.</b> {trap.effect}
                  </p>
                )}
                {!trap.trigger && !trap.effect && <p>{TRAP_WORDS.noWords}</p>}
                {trap.source && <SourceLine>{trap.source}</SourceLine>}
              </section>
            )}
          </div>
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
}

/**
 * The trap card, wired, for a group's current visit (`row`): read when the visit is new to this page, and asked while a
 * trap is left; `groupLabel` "Group 2" while the party is split. `onChanged` after an answer or its Undo.
 */
export function GmTrapCard({ db, user, campaignId, row, groupLabel, onChanged }: { db: Db; user: CurrentUser; campaignId: string; row: GroupPlace; groupLabel: string | null; onChanged: () => void }) {
  const show = useToast();
  const logChanged = useLogChanged();
  const [read, setRead] = useState<{
    visit: string;
    traps: TrapAsk[];
    front: string[];
  } | null>(null);
  const [busy, setBusy] = useState(false);
  // The visits whose card was closed with ✕ on this page: once per entering (an answer is kept as a check result).
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set());
  const [tick, setTick] = useState(0);
  const visit = row.id;
  const hasPack = !!row.place?.pack;

  useEffect(() => {
    if (!hasPack || closed.has(visit)) return;
    let live = true;
    void loadTrapsHere(db, campaignId, row).then((found) => {
      if (live && found) setRead({ visit, traps: found.traps, front: found.front });
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the visit names the read; its pieces' shows are read with it
  }, [db, campaignId, visit, hasPack, closed, tick]);

  const trap = read && read.visit === visit && !closed.has(visit) ? (read.traps[0] ?? null) : null;
  if (!trap || !row.place) return null;

  const changed = () => {
    onChanged();
    logChanged();
  };
  async function answer(of: TrapAsk, sprung: boolean) {
    if (busy) return;
    setBusy(true);
    const result = await runCommand(registry, db, user, recordCheck, {
      campaignId,
      record: {
        checkKey: of.checkKey,
        name: of.title,
        source: 'location',
        outcome: sprung ? 'hit' : 'miss',
        modifiers: [],
      },
    });
    setBusy(false);
    if (!result.ok) return show({ text: result.message, error: true });
    // The next trap of the place, or none: the card closes.
    setRead((r) => (r ? { ...r, traps: r.traps.filter((t) => t.checkKey !== of.checkKey) } : r));
    changed();
    show({
      text: TRAP_WORDS.toast(sprung, of.title),
      onUndo: () =>
        void (async () => {
          const notUndone = whyNotUndone(result.target ? await undoLatest(registry, db, user, campaignId, recordCheck.name, result.target) : { kind: 'nothing' });
          changed();
          if (notUndone) return show({ text: notUndone, error: true });
          // Undone: the trap asks again on this visit.
          setTick((n) => n + 1);
        })(),
    });
  }

  return (
    <TrapCardSheet
      key={trap.checkKey}
      counter={TRAP_WORDS.entered(groupLabel, row.place.name)}
      trap={trap}
      front={read?.front ?? []}
      onAnswer={(sprung) => void answer(trap, sprung)}
      onClose={() => {
        setClosed((was) => new Set([...was, visit]));
      }}
    />
  );
}
