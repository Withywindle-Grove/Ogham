// The session number's pop-up (FX2-14, item 12; fx2-2, fx2-25; page 72, 72-G2, approved 2026-12-07). The GM's tap on
// "Session 4." in the Scene's head opens it: "Session number", a number field and Set (the accent), ✕ alone closing
// it; under them "The next session will be 3." and, when another session holds the number, "Session 2 is in the log
// already: both stay, each with its date." A field left empty, 0 or not a whole number: Set stays a button and its tap
// says why in a pop-up. Set hands the number to the caller (SceneTime runs session.setNumber and shows the toast).
import { useEffect, useId, useState, type FormEvent } from 'react';
import type { Db } from '../core/supabase.ts';
import { loadSessionNumbers, type SessionNumberRow } from '../modules/expedition/play.ts';
import { sessionNumberLine, sessionNumberOf } from '../modules/expedition/sceneTop.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { StackedButton } from '../ui/parts.tsx';
import './SessionNumber.css';

export function SessionNumberSheet({
  db,
  campaignId,
  sessionId,
  number,
  onSet,
  onClose,
}: {
  db: Db;
  campaignId: string;
  /** The running session's id; null: the number is the latest session's (B28). */
  sessionId: string | null;
  /** Its number now (the field starts with it). */
  number: number;
  onSet: (to: number) => void;
  onClose: () => void;
}) {
  const id = useId();
  const [text, setText] = useState(String(number));
  const [why, setWhy] = useState(false);
  // The campaign's other sessions, to say a number is used already (fx2-25); none until read.
  const [others, setOthers] = useState<readonly SessionNumberRow[]>([]);
  useEffect(() => {
    let live = true;
    void loadSessionNumbers(db, campaignId).then((rows) => {
      // The session set is the running one, else the newest (the rows come newest first).
      // This order must stay in step with set_session_number's `(ended_at is null) desc` order, or the two pick different sessions.
      const target = sessionId ?? rows?.[0]?.id;
      if (live && rows) setOthers(rows.filter((r) => r.id !== target));
    });
    return () => {
      live = false;
    };
  }, [db, campaignId, sessionId]);

  const typed = sessionNumberOf(text);
  const line = sessionNumberLine({ number: typed, usedByAnother: typed !== null && others.some((r) => r.number === typed) });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (typed === null) return setWhy(true);
    onSet(typed);
  }

  return (
    <Dialog label="Session number" onClose={onClose}>
      <form className="session-number" onSubmit={submit}>
        <div className="session-number__row">
          <input
            id={id}
            className="field__input field__input--short session-number__input"
            inputMode="numeric"
            autoComplete="off"
            aria-label="Session number"
            aria-describedby={line ? `${id}-line` : undefined}
            maxLength={10}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" className="button-primary">
            Set
          </button>
        </div>
        {line && (
          <p id={`${id}-line`} className="session-number__line">
            {line}
          </p>
        )}
      </form>
      {why && (
        // Set with no whole number stays a button and says why (hard rule 10).
        <SheetScope.Provider value={false}>
          <Dialog label="A whole number first" onClose={() => setWhy(false)}>
            <p className="reading">A session number is a whole number, 1 or more.</p>
            <div className="dialog__actions">
              <StackedButton icon="check-mark" label="Got it" onClick={() => setWhy(false)} />
            </div>
          </Dialog>
        </SheetScope.Provider>
      )}
    </Dialog>
  );
}
