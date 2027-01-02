// Divide on the Pack tab (docs/specs/pack-tab.md, PKT9; #1882; page 100, 100-P20, Q20, approved 2026-12-22): the line at
// the top says what each gets of the coin and what stays; each thing is a row with one circle for each character who
// shares. A tap marks who gets it, a second tap takes the mark away, and with no mark it stays. Everyone in play shares,
// the Down too, the dead not (pkb-14). Divide does it all in one change (`stash.divide`) with one Undo. The sums and words
// are `stashDivision.ts`'s.
import { useEffect, useMemo, useState } from 'react';
import { isGm, runCommand, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { undoLatest } from '../../core/undo.ts';
import { downAtOf } from '../../modules/characters/hp.ts';
import { denominationsOf, metalHeld } from '../../modules/inventory/coinWords.ts';
import type { InventoryLine, NamedCarrier } from '../../modules/inventory/inventory.ts';
import { shownName, typeHidden } from '../../modules/inventory/packView.ts';
import { coinsOf, loadStashCoin, type Coins } from '../../modules/inventory/purse.ts';
import { divideStash, loadSharerRows } from '../../modules/inventory/stashDivide.ts';
import { coinShares, DIVIDE_OFFLINE_WHY, divideToast, eachGets, eachWords, givenThings, NOTHING_TO_DIVIDE, sharersOf, whatStays, type Sharer } from '../../modules/inventory/stashDivision.ts';
import { TAKE_OFFLINE_TITLE } from '../../modules/inventory/stashTake.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { useOnline } from '../../ui/creation.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Icon } from '../../ui/icons.tsx';
import { sayFailed, tappedButton } from '../../ui/onScreen.ts';
import { SkeletonRows, StackedButton, WarningLine } from '../../ui/parts.tsx';
import { ThingWords } from '../../ui/ThingRow.tsx';
import { useToast } from '../../ui/ToastHost.tsx';
import { itemKindIcon } from '../itemKindIcon.ts';
import { circleInitials } from '../partyCircles.ts';
import { usePlayerView } from '../playerView.ts';
import { Portrait } from '../Portrait.tsx';
import { registry } from '../services.ts';
import { answeredRow, undoAnswered, whyNotUndone } from '../undoWords.ts';
import './DivideStash.css';

const NOT_READ = 'The stash couldn’t be read. Close this and try again.';
const NOBODY_LEFT = 'Nobody is left to share the stash.';

interface Division {
  sharers: Sharer[];
  coins: Coins;
}

/** Null when either read failed: a purse is made with its stash, so no coin row is a failed read, never "No coin." */
async function loadDivision(db: Db, campaignId: string, stashId: string, downAt: number | null): Promise<Division | null> {
  const [actors, coins] = await Promise.all([loadSharerRows(db, campaignId), loadStashCoin(db, campaignId, stashId)]);
  return actors && coins && { sharers: sharersOf(actors, downAt), coins };
}

export function DivideStash({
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
  /** Something was divided or undone, or a refusal says that the stash has changed: it is read again. */
  onDivided: () => void;
}) {
  const online = useOnline();
  const show = useToast();
  const blocked = useBlockedSheet();
  const denominations = useMemo(() => denominationsOf(setting.rulesSets), [setting.rulesSets]);
  const downAt = downAtOf(setting.rulesSets);
  const [read, setRead] = useState<Division | null | 'failed'>(null);
  /** Who gets each marked thing, by the thing's line. */
  const [marks, setMarks] = useState<ReadonlyMap<string, string>>(new Map());
  const [busy, setBusy] = useState(false);
  // Bumped on a refusal: who shares and the coin are read again, so one who died has no circle any more.
  const [reread, setReread] = useState(0);

  useEffect(() => {
    let live = true;
    // A second read that fails leaves the first on the screen.
    const failed = () => live && setRead((before) => before ?? 'failed');
    void loadDivision(db, campaignId, stash.locationId!, downAt).then((found) => (found ? live && setRead(found) : failed()), failed);
    return () => {
      live = false;
    };
  }, [db, campaignId, stash.locationId, downAt, reread]);

  const ready = read !== null && read !== 'failed' ? read : null;
  const sharers = ready?.sharers ?? [];
  const sharerIds = sharers.map((s) => s.actorId);
  const letters = circleInitials(sharers.map((s) => ({ id: s.actorId, name: s.name })));
  const shares = ready ? coinShares(ready.coins, denominations, sharers.length) : [];
  const each = eachGets(shares, denominations);
  const metal = metalHeld(denominations, ready?.coins);
  const stays = whatStays(shares, denominations);
  const things = givenThings(
    lines.map((l) => l.id),
    marks,
    sharerIds,
  );
  // The GM's view as the player reads as the player does: a hidden type shows no icon of its own (hard rule 5).
  const inView = usePlayerView() !== null;
  const gm = isGm(user, campaignId) && !inView;

  const mark = (lineId: string, actorId: string) => {
    const next = new Map(marks);
    if (next.get(lineId) === actorId) next.delete(lineId);
    else next.set(lineId, actorId);
    setMarks(next);
  };

  /** The toast's Undo: the log's Undo of this division, then the stash read again. */
  const undoDivision = (on: ReturnType<typeof answeredRow>) => () =>
    void (async () => {
      const notUndone = whyNotUndone(await undoAnswered((row) => undoLatest(registry, db, user, campaignId, divideStash.name, row), on));
      onDivided();
      if (notUndone) show({ text: notUndone, error: true });
    })();

  async function divide() {
    const button = tappedButton();
    if (!online) return blocked.explain(TAKE_OFFLINE_TITLE, DIVIDE_OFFLINE_WHY, button);
    if (read === 'failed') return blocked.explain(NOT_READ, '', button);
    if (!ready || busy) return;
    if (sharers.length === 0) return blocked.explain(NOBODY_LEFT, '', button);
    if (each === null && things.length === 0) return blocked.explain(NOTHING_TO_DIVIDE, '', button);
    setBusy(true);
    const names = Object.fromEntries(denominations.map((d) => [d.key, d.pluralName ?? d.label]));
    const done = await runCommand(registry, db, user, divideStash, { stash, sharers: sharerIds, things, seenCoins: coinsOf(ready.coins), names });
    setBusy(false);
    if (!done.ok) {
      setReread((n) => n + 1);
      onDivided();
      return sayFailed(blocked.explain, show, done.message, button);
    }
    onDivided();
    onClose();
    show({ text: divideToast(eachWords(shares, denominations), things.length), onUndo: undoDivision(answeredRow(done)) });
  }

  const empty = shares.length === 0 && lines.length === 0;
  const coinLine = ready && (
    <p className="divide-stash__coin">
      {!empty && (
        <span className={`divide-stash__coin-icon${metal ? ` divide-stash__coin-icon--${metal}` : ''}`}>
          <Icon name="two-coins" size={28} />
        </span>
      )}
      <span>
        {each && (
          <>
            Each gets <b>{each}</b>.{' '}
          </>
        )}
        {stays && <span className="divide-stash__stays">{stays}</span>}
        {shares.length === 0 && <span className="divide-stash__stays">{empty ? 'Nothing in the stash.' : 'No coin.'}</span>}
      </span>
    </p>
  );

  return (
    <Dialog label="Divide the stash" firstRow={coinLine} onClose={onClose} wide>
      {read === null && <SkeletonRows rows={3} label="Loading the party and the stash’s coin" />}
      {read === 'failed' && (
        <p role="alert">
          <WarningLine>{NOT_READ}</WarningLine>
        </p>
      )}
      {ready && lines.length > 0 && (
        <ul className="tile-surface divide-stash__things" aria-label="Things">
          {lines.map((line) => {
            const name = shownName(line.name);
            const icon = itemKindIcon(line, { rules: setting.encumbrance, typeHidden: typeHidden(line, gm) });
            return (
              <li key={line.id} className="divide-stash__thing">
                <span className="divide-stash__words">
                  <ThingWords icon={icon} tone={icon === 'crystal-wand' ? 'magic' : 'quiet'} name={name} count={line.qty > 1 ? line.qty : null} line={(line.conditions ?? []).map((c) => c.name).join(', ')} />
                </span>
                <span className="divide-stash__circles" role="group" aria-label={`Who gets ${name}`}>
                  {sharers.map((s) => {
                    const initials = letters.get(s.actorId) ?? '';
                    return (
                      <button
                        key={s.actorId}
                        type="button"
                        className={`divide-stash__circle${initials.length > 1 ? ' divide-stash__circle--two' : ''}`}
                        aria-pressed={marks.get(line.id) === s.actorId}
                        aria-label={`${s.name} gets ${name}`}
                        onClick={() => mark(line.id, s.actorId)}
                      >
                        <Portrait db={db} campaignId={campaignId} assetId={null} name={s.name} size="small" initials={initials} />
                      </button>
                    );
                  })}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {blocked.sheet}
      <div className="dialog__actions">
        <StackedButton variant="primary" icon="three-friends" label="Divide" onClick={() => void divide()} />
      </div>
    </Dialog>
  );
}
