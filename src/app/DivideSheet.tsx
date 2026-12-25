// Divide the stash (MG-6, #1036; spec docs/specs/pack-tab-make-give-reveal.md, "Divide the stash" and The screens; pt-1,
// pt-38, pt-46, pt-48 ⚑ 6, B4; page 85, frame 85-E1, approved 2026-12-10, pt-53). Opened from the Party stash's screen
// (`StashScreen`): a wide sheet, "Divide the stash" and ✕; **Who shares**, the party's characters as a J2 group where
// several are chosen with ✓, all of them chosen at first, a Down one too ("Pell, Down"); **Coin**, what the stash
// holds, each share and what stays, with the small table beside it (pt-46); **Things**, one row a thing, its type and
// weight, and a J2 group of those who share and Stash, Stash at first (B4); and the accent **Divide** (the split icon),
// which runs `stash.divide` (`src/modules/inventory/stashDivide.ts`) in one change, the toast saying what moved with
// one Undo. Offline, Divide stays a button and says why it waits, as Take does. The sums and words are the pure reader's
// (`src/modules/inventory/stashDivision.ts`).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { isGm, runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { downAtOf } from '../modules/characters/hp.ts';
import { coinLine, denominationsOf } from '../modules/inventory/coinWords.ts';
import type { InventoryLine, NamedCarrier } from '../modules/inventory/inventory.ts';
import { shownName, typeHidden } from '../modules/inventory/packView.ts';
import { coinsOf, loadStashCoin, type Coins } from '../modules/inventory/purse.ts';
import { divideStash, loadSharerRows, NOBODY_SHARES } from '../modules/inventory/stashDivide.ts';
import { coinShares, DIVIDE_OFFLINE_WHY, divideToast, eachWords, givenThings, leftWords, NOTHING_TO_DIVIDE, sharersOf, type Sharer } from '../modules/inventory/stashDivision.ts';
import { TAKE_OFFLINE_TITLE } from '../modules/inventory/stashTake.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { BookTable, useOnline } from '../ui/creation.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { SkeletonRows, StackedButton, WarningLine } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';
import { usePlayerView } from './playerView.ts';
import { registry } from './services.ts';
import './DivideSheet.css';

/** The words of a failed read: the sheet can't show a division it hasn't read. */
const NOT_READ = 'The stash couldn’t be read. Close this and try again.';

/** The party's characters who may share (approved, not archived, player characters) and the stash's coin. */
async function loadDivision(db: Db, campaignId: string, stashId: string, downAt: number | null): Promise<{ sharers: Sharer[]; coins: Coins } | null> {
  const [actors, coins] = await Promise.all([loadSharerRows(db, campaignId), loadStashCoin(db, campaignId, stashId)]);
  if (!actors) return null;
  return { sharers: sharersOf(actors, downAt), coins: coins ?? {} };
}

/**
 * How many things' rows stand wholly below the sheet's foot ("2 more things below", 85-E1): the sheet scrolls, so the
 * count follows the scroll and a resize. 0 when every row is in view (or there is no layout to measure).
 */
function useMoreBelow(foot: RefObject<HTMLDivElement | null>, rows: number): number {
  const [below, setBelow] = useState(0);
  useLayoutEffect(() => {
    const end = foot.current;
    const card = end?.closest('.dialog');
    if (!end || !card) return;
    let frame = 0;
    const measure = () => {
      const footTop = end.getBoundingClientRect().top;
      const things = [...card.querySelectorAll('.divide__thing')];
      setBelow(things.filter((row) => row.getBoundingClientRect().height > 0 && row.getBoundingClientRect().top >= footTop).length);
    };
    // Measured in the next frame after a change of size (a group turning into the list moves every row under it).
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measure();
    const size = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(later) : null;
    const body = card.querySelector('.divide');
    if (body) size?.observe(body);
    size?.observe(card);
    card.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', later);
    return () => {
      cancelAnimationFrame(frame);
      size?.disconnect();
      card.removeEventListener('scroll', measure);
      window.removeEventListener('resize', later);
    };
  }, [foot, rows]);
  return below;
}

export function DivideSheet({
  db,
  user,
  campaignId,
  stash,
  lines,
  setting,
  onClose,
  onDivided,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  stash: NamedCarrier;
  /** What is in the stash now, in the stash's order. */
  lines: readonly InventoryLine[];
  setting: CampaignSetting;
  onClose: () => void;
  /** Something was divided, or a division undone: the stash and the pack are read again. */
  onDivided: () => void;
}) {
  const online = useOnline();
  const show = useToast();
  const blocked = useBlockedSheet();
  const denominations = useMemo(() => denominationsOf(setting.rulesSets), [setting.rulesSets]);
  const downAt = downAtOf(setting.rulesSets);
  const [read, setRead] = useState<{ sharers: Sharer[]; coins: Coins } | null | 'failed'>(null);
  // Who shares: everyone at first (a Down one too, ⚑ 6); each thing's person, Stash (null) at first (B4).
  const [out, setOut] = useState<ReadonlySet<string>>(new Set());
  const [chosen, setChosen] = useState<ReadonlyMap<string, string | null>>(new Map());
  const [busy, setBusy] = useState(false);
  // Bumped on a stale refusal: the coin is read again, so the next Divide sends what the stash holds now (review nit).
  const [reread, setReread] = useState(0);
  const foot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    void loadDivision(db, campaignId, stash.locationId!, downAt).then(
      (found) => live && setRead(found ?? 'failed'),
      () => live && setRead('failed'),
    );
    return () => {
      live = false;
    };
  }, [db, campaignId, stash.locationId, downAt, reread]);

  const ready = read !== null && read !== 'failed' ? read : null;
  const below = useMoreBelow(foot, ready ? lines.length : 0);
  const sharers = ready ? ready.sharers.filter((s) => !out.has(s.actorId)) : [];
  const sharerIds = sharers.map((s) => s.actorId);
  const shares = ready ? coinShares(ready.coins, denominations, sharers.length) : [];
  const each = sharers.length > 0 ? eachWords(shares, denominations) : null;
  const left = sharers.length > 0 ? leftWords(shares, denominations) : null;
  const things = givenThings(
    lines.map((l) => l.id),
    chosen,
    sharerIds,
  );
  // An untold magic thing's type is not said to a player (review of PR 1060, finding 1; pt-25): its weight alone.
  // The GM's view as the player reads as the player does (docs/06, What players see).
  const inView = usePlayerView() !== null;
  const gm = isGm(user, campaignId) && !inView;
  const categoryName = (id: string) => setting.itemCategories.get(id)?.name ?? (id ? `${id.charAt(0).toUpperCase()}${id.slice(1).replace(/[-_]+/g, ' ')}` : 'Other');

  const toggleSharer = (actorId: string) => {
    const next = new Set(out);
    if (next.has(actorId)) next.delete(actorId);
    else next.add(actorId);
    setOut(next);
  };
  const choose = (lineId: string, to: string | null) => setChosen(new Map(chosen).set(lineId, to));

  /** The toast's Undo: the log's Undo of this division (one reversing change, hard rule 4), then the stash read again. */
  const undoDivision = (on: ReturnType<typeof answeredRow>) => () =>
    void (async () => {
      const notUndone = whyNotUndone(await undoAnswered((row) => undoLatest(registry, db, user, campaignId, divideStash.name, row), on));
      onDivided();
      if (notUndone) show({ text: notUndone, error: true });
    })();

  async function divide() {
    const button = tappedButton();
    if (!online) return blocked.explain(TAKE_OFFLINE_TITLE, DIVIDE_OFFLINE_WHY, button);
    if (!ready || busy) return;
    if (sharers.length === 0) return blocked.explain(NOBODY_SHARES, '', button);
    if (each === null && things.length === 0) return blocked.explain(NOTHING_TO_DIVIDE, '', button);
    setBusy(true);
    const names = Object.fromEntries(denominations.map((d) => [d.key, d.pluralName ?? d.label]));
    const done = await runCommand(registry, db, user, divideStash, { stash, sharers: sharerIds, things, seenCoins: coinsOf(ready.coins), names });
    setBusy(false);
    if (!done.ok) {
      // "That's changed since. Here's the latest.": the stash's coin and things are read again.
      if (done.reason === 'stale') {
        setReread((n) => n + 1);
        onDivided();
      }
      return sayFailed(blocked.explain, show, done.message, button);
    }
    onDivided();
    onClose();
    show({ text: divideToast(each, things.length), onUndo: undoDivision(answeredRow(done)) });
  }

  return (
    <Dialog label="Divide the stash" onClose={onClose} wide>
      {read === null && <SkeletonRows rows={3} label="Loading the party and the stash’s coin" />}
      {read === 'failed' && (
        <p role="alert">
          <WarningLine>{NOT_READ}</WarningLine>
        </p>
      )}
      {ready && (
        <div className="divide">
          <h3 className="divide__label">Who shares</h3>
          <div role="group" aria-label="Who shares">
            <ButtonGroup variant="track" several>
              {ready.sharers.map((s) => (
                <button key={s.actorId} type="button" className="button-secondary button-secondary--small" aria-pressed={!out.has(s.actorId)} onClick={() => toggleSharer(s.actorId)}>
                  {s.down ? `${s.name}, Down` : s.name}
                </button>
              ))}
            </ButtonGroup>
          </div>

          <h3 className="divide__label">{`Coin: ${coinLine(denominations, ready.coins)}`}</h3>
          {shares.length > 0 && (
            <div className="divide__coin">
              <p className="divide__shares">
                {each && <span className="divide__each">{each}</span>}
                {left && <span className="divide__left">{left}</span>}
              </p>
              <BookTable
                title="Coin"
                bar={false}
                wordsColumn={0}
                className="divide__table"
                head={['Coin', 'In the stash', sharers.length > 0 ? `Each of ${sharers.length}` : 'Each', 'Left']}
                rows={shares.map((s) => [s.name, s.inStash.toLocaleString('en'), s.each.toLocaleString('en'), s.left.toLocaleString('en')])}
              />
            </div>
          )}

          <h3 className="divide__label">{`Things: ${lines.length.toLocaleString('en')}`}</h3>
          {lines.length > 0 && (
            <ul className="divide__things" aria-label="Things">
              {lines.map((line) => {
                const to = chosen.get(line.id) ?? null;
                const name = `${shownName(line.name)}${line.qty > 1 ? ` ×${line.qty.toLocaleString('en')}` : ''}`;
                const weight = line.weightCoin !== null ? `, ${Math.round((line.weightCoin * line.qty) / Math.max(1, line.perUnits)).toLocaleString('en')}` : '';
                return (
                  <li key={line.id} className="divide__thing">
                    <span className="divide__thing-words">
                      <span className="divide__thing-name">{name}</span>
                      <span className="divide__thing-meta">{typeHidden(line, gm) ? weight.replace(/^, /, '') : `${categoryName(line.category)}${weight}`}</span>
                    </span>
                    <div className="divide__thing-to" role="group" aria-label={`Who gets ${name}`}>
                      <ButtonGroup variant="track">
                        {sharers.map((s) => (
                          <button key={s.actorId} type="button" className="button-secondary button-secondary--small" aria-pressed={to === s.actorId} onClick={() => choose(line.id, s.actorId)}>
                            {s.name}
                          </button>
                        ))}
                        <button type="button" className="button-secondary button-secondary--small" aria-pressed={to === null || !sharerIds.includes(to)} onClick={() => choose(line.id, null)}>
                          Stash
                        </button>
                      </ButtonGroup>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      {blocked.sheet}
      <div ref={foot} className="dialog__actions divide__foot">
        {below > 0 && <span className="divide__more">{`${below.toLocaleString('en')} more ${below === 1 ? 'thing' : 'things'} below`}</span>}
        <StackedButton variant="primary" icon="split-arrows" label="Divide" onClick={() => void divide()} />
      </div>
    </Dialog>
  );
}
