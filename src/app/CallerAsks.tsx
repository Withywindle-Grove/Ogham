// The GM gets the caller's ask (sl-1; docs/specs/scene-loop.md SC1, the GM's side; #911; page 81, frame 81-3 C). The
// group's newest waiting `moveOn` request is an item of Waiting for you: open, it is "Wenna, the caller: move on" with
// the place and the way, Not now and Move; as a row its one button is Move. Move makes the GM's move as built, through
// the time strip (MoveOn.tsx's `moveRequestOf`; one tap, the move's toast with Undo), and the move closes the ask
// (`closeWaitingAsks`, place.moveOn). A way whose lock the GM decides asks first, in the proposal's sheet
// (`ProposalSheet`, elb-6): Yes moves, No answers the ask No (with Undo). Not now leaves the ask waiting, set aside: its
// card keeps Move alone, plain, and the next thing waiting opens. A new ask brings no toast: it waits in Notices, whose
// count says it (page 92 part 2, 92-T: a card that is ready; nfg-7h). A refusal Move meets at once (no time strip, the
// ways unread, a split party, the way gone) is the centred blocked pop-up: the card's Move gives no button (#1338's
// departure 4). The caller's withdraw takes the item away (the log's reload).
// Mounted by the GM's place page, beside the time strip; the generic request card leaves `moveOn` out (WaitingForYou).
import { useEffect, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { askedPlaceOf, askedRowOf, askedWayOf, CALLER_ASK_WORDS, firstNameOf } from '../modules/expedition/callerAsk.ts';
import { wayMoveOf } from '../modules/expedition/moveOnRows.ts';
import { loadMoveOn, moveBlocked, type MoveOnRead } from '../modules/expedition/moveOnWays.ts';
import { readMoveOnPrompt, type MoveOnPrompt } from '../modules/requests/moveOnAsk.ts';
import { answerRequest, loadRequestNames, type Request } from '../modules/requests/requests.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { CallerAskCard, ProposalSheet } from '../ui/MoveOnParts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogChanged, useLogVersion } from './campaignLog.tsx';
import { MOVE_ON_NO_STRIP, MOVE_ON_UNREAD, moveRequestOf } from './MoveOn.tsx';
import { useSceneMoveCheck, useSceneMoveMethod, useSceneMover } from './sceneMove.tsx';
import { useWaitingAccentItem, useWaitingSource, useWaitingState, type WaitingSourceItem } from './sceneWaiting.tsx';
import { registry } from './services.ts';
import { whyNotUndone } from './undoWords.ts';
import { waitingRequestsNow } from './WaitingForYou.tsx';

/** The group's ask as read: the request, its caller's name, its prompt, and the GM's ways from here (null: unread). */
interface FoundAsk {
  ask: Request;
  who: string;
  prompt: MoveOnPrompt;
  read: MoveOnRead | null;
}

/**
 * The group's newest waiting ask (#909: after a move's Undo an older one can wait beside a newer; only the newest is
 * shown), its caller's name and the GM's ways from here. Null when none waits, or the read failed.
 */
async function loadAsk(db: Db, campaignId: string, expeditionId: string | null, group: number): Promise<FoundAsk | null> {
  // Shared with the players' items and the GM's count reading in this same moment (waitingRequestsNow): one request.
  const waiting = await waitingRequestsNow(db, campaignId);
  const ask = (waiting ?? []).find((r) => r.kind === 'moveOn' && (r.group ?? 1) === group);
  const prompt = ask ? readMoveOnPrompt(ask.prompt) : null;
  if (!ask || !prompt) return null;
  const [names, read] = await Promise.all([loadRequestNames(db, ask.actorId ? [ask.actorId] : []), expeditionId ? loadMoveOn(db, campaignId, expeditionId, undefined, askedRowOf(prompt)) : Promise.resolve(null)]);
  return { ask, who: (ask.actorId && names.get(ask.actorId)) || 'The caller', prompt, read };
}

export function CallerAsks({ db, user, campaignId, expeditionId, group }: { db: Db; user: CurrentUser; campaignId: string; expeditionId: string | null; group: number }) {
  const show = useToast();
  const blocked = useBlockedSheet();
  const refuse = (words: string) => blocked.explain(words, '');
  const mover = useSceneMover();
  const check = useSceneMoveCheck();
  const method = useSceneMoveMethod();
  const version = useLogVersion();
  const logChanged = useLogChanged();
  const panel = useWaitingState();
  const accentItem = useWaitingAccentItem();
  const [found, setFound] = useState<FoundAsk | null>(null);
  // Asks set aside with Not now (they still wait), and the ask whose lock question is open.
  const [aside, setAside] = useState<ReadonlySet<string>>(() => new Set());
  const [asking, setAsking] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    let current = true;
    void loadAsk(db, campaignId, expeditionId, group).then((next) => {
      if (!current) return;
      setFound(next);
    });
    return () => {
      current = false;
    };
  }, [db, campaignId, expeditionId, group, version]);

  const itemId = found ? `ask:${found.ask.id}` : null;
  const setAsideNow = (askId: string) => setAside((was) => new Set([...was, askId]));

  async function go(now: FoundAsk, destinationId: string, key: string) {
    const strip = mover();
    if (!strip) return refuse(MOVE_ON_NO_STRIP);
    const request = now.read ? moveRequestOf(now.read, destinationId, key, method, check) : null;
    if (!request) return refuse(CALLER_ASK_WORDS.gone);
    setMoving(true);
    // The ask's id goes with the move, which answers it Yes (fix line 1 of PR 1056's review).
    await strip.move({ ...request, ask: now.ask.id });
    setMoving(false);
  }

  /** Move (81-3 C): the GM's move as built; a lock the GM decides asks first. */
  function move(now: FoundAsk) {
    if (moving) return;
    if (!now.read) return refuse(MOVE_ON_UNREAD);
    const split = moveBlocked(now.read.groups);
    if (split) return refuse(split);
    const asked = askedWayOf(now.read, now.prompt);
    if (!asked) return refuse(CALLER_ASK_WORDS.gone);
    if (wayMoveOf(now.read, asked.destinationId, asked.key, check, method).obstacle?.needsApproval === true) return setAsking(now.ask.id);
    void go(now, asked.destinationId, asked.key);
  }

  /**
   * No on the lock's question: the ask is answered No, with Undo (the request's own answer, as Waiting for you's). The
   * toast stays: the card leaves Notices (92-T, something leaves the view); a refusal comes after the sheet shut.
   */
  async function answerNo(now: FoundAsk) {
    const result = await runCommand(registry, db, user, answerRequest, { request: now.ask, answer: { kind: 'yesNo', yes: false, turns: 0, note: '' } });
    logChanged();
    if (!result.ok) return show({ text: result.message, error: true });
    show({
      text: `No to ${now.who}`,
      onUndo: () =>
        void (result.target ? undoLatest(registry, db, user, campaignId, answerRequest.name, result.target) : Promise.resolve({ kind: 'nothing' as const })).then((undone) => {
          logChanged();
          const notUndone = whyNotUndone(undone);
          if (notUndone) show({ text: notUndone, error: true });
        }),
    });
  }

  /** Not now: the ask waits, set aside; the next thing waiting opens. */
  function notNow(now: FoundAsk) {
    setAsideNow(now.ask.id);
    const other = panel?.items.find((i) => i.id !== `ask:${now.ask.id}`);
    if (other) panel?.open(other.id);
  }

  const items: WaitingSourceItem[] = [];
  if (found && itemId) {
    const asked = found.read ? askedWayOf(found.read, found.prompt) : null;
    const title = CALLER_ASK_WORDS.title(found.who);
    const line = CALLER_ASK_WORDS.line(askedPlaceOf(found.read, asked, found.prompt), found.prompt.word, found.prompt.time);
    const isAside = aside.has(found.ask.id);
    items.push({
      id: itemId,
      kind: 'way',
      title,
      words: line,
      actions: isAside ? [] : [{ id: 'move', label: CALLER_ASK_WORDS.move }],
      onAction: () => move(found),
      card: <CallerAskCard title={title} line={line} accent={accentItem === itemId} aside={isAside} onNotNow={() => notNow(found)} onMove={() => move(found)} />,
    });
  }
  const cards = useWaitingSource('callerAsk', items);

  const lockOpen = found && asking === found.ask.id && found.read ? { now: found, read: found.read, asked: askedWayOf(found.read, found.prompt) } : null;
  return (
    <>
      {cards}
      {blocked.sheet}
      {lockOpen?.asked && (
        <ProposalSheet
          id={lockOpen.now.ask.id}
          askedBy={firstNameOf(lockOpen.now.who)}
          move={wayMoveOf(lockOpen.read, lockOpen.asked.destinationId, lockOpen.asked.key, check, method)}
          onAnswer={(yes) => {
            setAsking(null);
            if (yes) void go(lockOpen.now, lockOpen.asked!.destinationId, lockOpen.asked!.key);
            else void answerNo(lockOpen.now);
          }}
          onNotNow={() => {
            setAsking(null);
            setAsideNow(lockOpen.now.ask.id);
          }}
          onClose={() => setAsking(null)}
        />
      )}
    </>
  );
}
