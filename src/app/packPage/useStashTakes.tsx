// Taking things from the Party Stash (docs/specs/pack-tab.md, PKT9; #1881; pkb-13, pkb-31): a plus takes one of a thing to
// the taker's Carried loose, and quick taps on one row join into one `inventory.move` with one toast and one Undo, as the
// hit points' taps do. The stash shows each tap at once. The taps are sent a moment after the last one; at once when they
// take the last of it, and when another row is tapped or the pop-up shuts.
import { useContext, useEffect, useEffectEvent, useRef, useState } from 'react';
import { runCommand, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { undoLatest } from '../../core/undo.ts';
import type { CarriedLoad } from '../../modules/inventory/encumbrance.ts';
import { carrierKey, lineKey, moveItem, type InventoryLine, type NamedCarrier } from '../../modules/inventory/inventory.ts';
import { afterTake } from '../../modules/inventory/stashPlaces.ts';
import { takeToast } from '../../modules/inventory/stashTake.ts';
import { useToastSwap } from '../../ui/ToastHost.tsx';
import { registry } from '../services.ts';
import { AtOnce, STALE_WORDS, wentBackSilently, wentBackWords } from '../tapShown.tsx';
import { answeredRow, undoAnswered, whyNotUndone } from '../undoWords.ts';

/** How long after the last tap on a row its taps are sent. */
export const TAKE_BURST_MS = 1000;

/** Taps on one row, not sent yet. `id` is the row's, so its Undo finds how it went. */
interface Burst {
  id: number;
  lineId: string;
  qty: number;
  toastId: number;
}

/** A take sent where nothing shows it at once (off the campaign store): it shows until the thing is read again. */
interface Sent {
  id: number;
  lineId: string;
  version: number | undefined;
  qty: number;
}

export function useStashTakes({
  db,
  user,
  campaignId,
  stash,
  taker,
  lines,
  loadWith,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  stash: NamedCarrier;
  /** The character of the page; null for the GM's own stash, where nobody takes. */
  taker: NamedCarrier | null;
  /** The campaign's lines, as read. */
  lines: readonly InventoryLine[];
  /** The taker's load were these the campaign's lines. */
  loadWith: (lines: InventoryLine[]) => CarriedLoad;
  /** Something moved, or was refused: read again. */
  onChanged: () => void;
}) {
  const swap = useToastSwap();
  const atOnce = useContext(AtOnce) !== null;
  const [burst, setBurst] = useState<Burst | null>(null);
  const [sent, setSent] = useState<readonly Sent[]>([]);
  const lastId = useRef(0);
  /** Each take's answer, once it is sent. */
  const answers = useRef(new Map<number, Promise<CommandResult<InventoryLine>>>());

  const without = (from: readonly InventoryLine[], lineId: string, qty: number) => (taker ? afterTake(from, lineId, qty, taker) : [...from]);
  const read = (lineId: string) => lines.find((l) => l.id === lineId && l.locationId === stash.locationId);
  // A take off the store counts only until its thing is read again: then the read holds it.
  const out = sent.filter((s) => {
    const line = read(s.lineId);
    return line !== undefined && line.version === s.version;
  });
  const settled = out.reduce<InventoryLine[]>((now, s) => without(now, s.lineId, s.qty), [...lines]);
  const shown = burst ? without(settled, burst.lineId, burst.qty) : settled;
  const waits = burst !== null && out.some((s) => s.lineId === burst.lineId);

  /** Undo from the toast: taps not sent yet are dropped; a take that was sent is undone as the log undoes it. */
  function undo(id: number) {
    const answer = answers.current.get(id);
    if (!answer) return setBurst((now) => (now?.id === id ? null : now));
    void (async () => {
      const done = await answer;
      // A refused take has said so itself.
      if (!done.ok) return;
      const notUndone = whyNotUndone(await undoAnswered((row) => undoLatest(registry, db, user, campaignId, moveItem.name, row), answeredRow(done)));
      onChanged();
      if (notUndone) swap.show({ text: notUndone, error: true });
    })();
  }

  /** `from`: the lines before this take, for the load it leaves. `instead`: the toast of the taps it goes on from. */
  function say(id: number, line: InventoryLine, qty: number, from: readonly InventoryLine[] = settled, instead?: number): number {
    if (!taker) return 0;
    const said = takeToast(taker.name, line, qty, loadWith(without(from, line.id, qty)));
    return swap.show({ text: said.text, ...(said.warning ? { warning: said.warning } : {}), onUndo: () => undo(id) }, instead);
  }

  function send(id: number, line: InventoryLine, qty: number, toastId: number) {
    if (!taker) return;
    const at = Date.now();
    const answer = runCommand(registry, db, user, moveItem, { line: { id: line.id, carrier: stash, version: line.version }, to: taker, qty, of: line.qty });
    answers.current.set(id, answer);
    if (!atOnce) setSent((now) => [...now, { id, lineId: line.id, version: line.version, qty }]);
    void answer.then((done) => {
      if (!done.ok) {
        setSent((now) => now.filter((s) => s.id !== id));
        // Everyone may take from the stash, so "not allowed" is a thing that another has by now and this reader can't see.
        const keys = [lineKey(line.id), ...(stash.locationId ? [carrierKey(stash.locationId)] : [])];
        if (!wentBackSilently(db, campaignId, keys, at)) swap.turn(toastId, { text: done.reason === 'not-allowed' ? STALE_WORDS : wentBackWords(done), error: true });
      }
      onChanged();
    });
  }

  /** Sends the taps that wait. The stash may have changed under them: what is left goes, and with nothing left it says why. */
  function flush() {
    if (!burst) return;
    setBurst(null);
    const line = read(burst.lineId);
    if (!line) return swap.turn(burst.toastId, { text: STALE_WORDS, error: true });
    const qty = Math.min(burst.qty, line.qty);
    send(burst.id, line, qty, qty === burst.qty ? burst.toastId : say(burst.id, line, qty, settled, burst.toastId));
  }

  const next = () => (lastId.current += 1);

  /** The plus: one more of this thing. `line`: as read, or as the stash shows it. */
  function takeOne(line: InventoryLine) {
    const now = shown.find((l) => l.id === line.id && l.locationId === stash.locationId);
    if (!now) return;
    const same = burst?.lineId === line.id ? burst : null;
    if (!same) flush();
    const id = same?.id ?? next();
    const qty = (same?.qty ?? 0) + 1;
    setBurst({ id, lineId: line.id, qty, toastId: say(id, line, qty, same ? settled : shown, same?.toastId) });
  }

  /** Take in the thing's pop-up: this many at once; a container goes with all in it. */
  function takeMany(line: InventoryLine, qty: number) {
    flush();
    const id = next();
    send(id, line, qty, say(id, line, qty, shown));
  }

  const flushNow = useEffectEvent(flush);
  const whole = burst !== null && (read(burst.lineId)?.qty ?? 0) <= burst.qty;
  useEffect(() => {
    // Taps on a thing whose last take is not read yet wait for that read, so they are sent on its new copy.
    if (!burst || waits) return;
    const timer = setTimeout(flushNow, whole ? 0 : TAKE_BURST_MS);
    return () => clearTimeout(timer);
  }, [burst, waits, whole]);
  useEffect(() => () => flushNow(), []);

  return { lines: shown, takeOne, takeMany, flush };
}
