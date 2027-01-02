// The treasure on the encounter panels and in Resolve (scene-build SB7; page 97, 97-G81 and 97-G21; #1679): what each
// waiting encounter still has to give (`encounterTreasure`), with the sheets of Treasure here: an item's own sheet and
// the one Give sheet. What is left is counted from the GM's log of sends and the units given outside the party, as at a
// place. Nothing is read while no encounter waiting has any. The GM's alone.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { whenQueueEmpty } from '../core/commandQueue.ts';
import { loadCommandLog } from '../core/events.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { encounterHasEnded, startEncounter, type WaitingCard } from '../modules/expedition/encounterPlay.ts';
import { encounterTreasure, type EncounterTreasure } from '../modules/expedition/encounterTreasure.ts';
import { giveFind, goneUnits, sendOf } from '../modules/expedition/findSend.ts';
import { destroyTreasure, giveOutside, leftOf, loadDestroyed, taken, type GoneUnits } from '../modules/expedition/hoardUnits.ts';
import { sameRows } from '../modules/expedition/magicOnSheet.ts';
import { CANNOT_SEND_COIN_WORDS } from '../modules/expedition/personGive.ts';
import type { ReadTable } from '../modules/expedition/tables.ts';
import { canGive, giveTitle, someWorth, stacksLeft, stackWords, stackWorth, takeOf, theStack, type GivableStack, type ThingStack, type TreasureStack } from '../modules/expedition/treasureHere.ts';
import { loadCarriers, type NamedCarrier } from '../modules/inventory/inventory.ts';
import type { CampaignEntry } from '../modules/library/campaignPacks.ts';
import { itemFields } from '../modules/library/itemFields.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { SheetScope } from '../ui/Dialog.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogChanged } from './campaignLog.tsx';
import type { TreasureToGive } from './EncounterPanel.tsx';
import { acStyleOf } from './fromSetting.ts';
import { GiveSheet, treasureTakers } from './GiveSheet.tsx';
import { useGiveToasts } from './giveToasts.tsx';
import { hoardSettingOf, printedOf, treasureInfoOf } from './HoardSheet.tsx';
import { useMagicEyes } from './magicEyes.tsx';
import { registry } from './services.ts';
import { TreasureItemSheet } from './TreasureHere.tsx';
import { whyNotUndone } from './undoWords.ts';

/** What went, everywhere: an encounter's keys are counted at whatever place they were given. */
interface Went {
  gone: GoneUnits;
  carriers: NamedCarrier[];
}

export const NO_PLACE_TO_GIVE = { title: 'No place to give it at.', why: 'Treasure is given at the place the party is at. Set their place first, then give it.' } as const;

/** The thing is back, but not its encounter. */
export const NOT_REOPENED = "The treasure is back, but its encounter isn't. Undo the encounter's end in the Log.";
/** The thing is back; whether its encounter is couldn't be read. */
export const REOPEN_UNREAD = "The treasure is back. Couldn't check its encounter: if it isn't on the Scene, undo its end in the Log.";

export function useEncounterTreasure({
  db,
  user,
  campaignId,
  cards,
  tables,
  setting,
  refresh,
  placeOf,
  onReopened,
  whileUndoing,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The cards waiting (null: unread). */
  cards: readonly WaitingCard[] | null;
  tables: ReadonlyMap<string, ReadTable>;
  setting: CampaignSetting | null;
  /** Changes when the log changes, so what went is read again. */
  refresh: unknown;
  /** The place a card's group is at, which the log's line of a give names; null at none. */
  placeOf: (card: WaitingCard) => string | null;
  /** The Undo of a give brought this encounter back. */
  onReopened?: (card: WaitingCard) => void;
  /** Runs the Undo of a give, from its tap until the encounter it ended is back. */
  whileUndoing?: (undo: () => Promise<unknown>) => Promise<void>;
}): { treasureFor: (card: WaitingCard) => TreasureToGive | null; sheets: ReactNode } {
  const show = useToast();
  const blocked = useBlockedSheet();
  const [went, setWent] = useState<Went | null>(null);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  /** The encounter whose last change was a Destroy. */
  const [destroyedIn, setDestroyedIn] = useState<string | null>(null);
  const [open, setOpen] = useState<{ card: string; item?: string; give?: string; qty?: number | undefined } | null>(null);
  const read = useMemo(() => setting && { ...hoardSettingOf(setting.all, [], setting.packs), order: setting.packs.map((p) => p.packId), revs: new Map(setting.packs.flatMap((p) => (p.contentRev === undefined ? [] : [[p.packId, p.contentRev] as const]))) }, [setting]);
  const found = useMemo(() => {
    const out = new Map<string, EncounterTreasure>();
    if (!read || !setting) return out;
    for (const card of cards ?? []) {
      const treasure = encounterTreasure(card, tables, { ...read, entries: setting.all });
      if (treasure) out.set(card.encounter.id, treasure);
    }
    return out;
  }, [cards, tables, read, setting]);
  const any = found.size > 0;
  useEffect(() => {
    if (!any) return;
    let live = true;
    // A first read that fails leaves the rows to give: the database counts too, and refuses what is gone. A later one
    // keeps what the last read said.
    void Promise.all([loadCommandLog(db, campaignId, giveFind.name), loadDestroyed(db, campaignId).catch(() => null), loadCarriers(db, campaignId)]).then(([events, destroyed, carriers]) => {
      if (!live) return;
      setWent((was) => ({ gone: was && (!events || !destroyed) ? was.gone : goneUnits(events ?? [], destroyed ?? [], ''), carriers: carriers ?? was?.carriers ?? [] }));
    });
    return () => {
      live = false;
    };
  }, [db, campaignId, any, refresh, tick]);

  const again = () => setTick((t) => t + 1);
  const toasts = useGiveToasts({ db, user, campaignId, refresh: again, whileUndoing });
  const logChanged = useLogChanged();
  /**
   * Undo of a give whose encounter has ended since: the last thing given ends it (Resolve), and only a waiting
   * encounter shows its treasure, so the Undo brings the encounter back too. One that still waits is left as it is.
   */
  const reopened = (card: WaitingCard) => async (): Promise<string | null> => {
    const on = { table: 'waiting_encounters', id: card.encounter.id } as const;
    // An end asked for just after the Undo may still be on its way.
    await whenQueueEmpty(db, campaignId);
    const ended = await encounterHasEnded(db, card.encounter.id);
    if (ended === false) return null;
    if (ended === null) return REOPEN_UNREAD;
    const back = whyNotUndone(await undoLatest(registry, db, user, campaignId, startEncounter.name, on)) === null;
    logChanged();
    if (back) onReopened?.(card);
    return back ? null : NOT_REOPENED;
  };
  const nameOf = (id: string) => went?.carriers.find((c) => c.actorId === id)?.name ?? 'someone';
  const stacksOf = (treasure: EncounterTreasure): TreasureStack[] => (went ? stacksLeft(treasure.rows, went.gone, read?.coins ?? [], treasure.keyOf) : []);
  const entryOf = (treasure: EncounterTreasure, stack: TreasureStack): CampaignEntry | undefined => {
    const id = stack.kind === 'thing' ? stack.row.itemId : null;
    if (!id) return undefined;
    const held = treasure.libraryIds.get(id);
    return held ? setting?.all.find((e) => e.entryId === held) : read?.entries.get(id);
  };
  const magicOf = (treasure: EncounterTreasure, stack: TreasureStack) => (stack.kind === 'thing' ? (treasure.magic.get(stack.id) ?? null) : null);

  /** The place a give is logged at, or null after saying why there is none. */
  function placeFor(card: WaitingCard, button: Element | null): string | null {
    const at = placeOf(card);
    if (at === null) blocked.explain(NO_PLACE_TO_GIVE.title, NO_PLACE_TO_GIVE.why, button);
    return at;
  }

  /** Sends some of one stack, or all that is left, in one request: one Undo takes it all back. */
  async function send(card: WaitingCard, treasure: EncounterTreasure, to: string | null, giving: readonly { stack: GivableStack; qty: number }[], button: Element | null = null): Promise<boolean> {
    if (busy || !went || !read || giving.length === 0) return false;
    const placeId = placeFor(card, button);
    if (placeId === null) return false;
    const one = giving.length === 1 ? giving[0]! : null;
    const what = sendOf(treasure.rows, new Map([...read.libraryIds, ...treasure.libraryIds]), one ? takeOf(one.stack, one.qty) : leftOf(went.gone), treasure.keyOf, treasure.fromOf);
    // A coin row that the setting can't hand out goes with nothing; `sendOf` names it by its key alone.
    const rows = what.rows.filter((row) => typeof row !== 'string');
    setBusy(true);
    const result = await runCommand(registry, db, user, giveFind, { campaignId, to, placeId, things: what.things, coins: what.coins, rows, ...(card.encounter.who ? { encounterId: card.encounter.id } : {}) });
    setBusy(false);
    if (!result.ok) {
      show({ text: result.message, error: true });
      return false;
    }
    setOpen(null);
    setDestroyedIn(null);
    again();
    void toasts.sent(result.value.eventId, to, `${to === null ? 'Put in the party stash' : `Sent to ${nameOf(to)}`}: ${giving.map((g) => stackWords(g.stack, g.qty)).join(', ')}.`, reopened(card));
    return true;
  }

  /** Given to someone outside the party (#1732): the app tracks it no further. */
  async function sendOutside(card: WaitingCard, to: string, stack: GivableStack, qty: number) {
    const units = taken(stack.units, () => qty);
    const placeId = busy || !units ? null : placeFor(card, null);
    if (!units || placeId === null) return;
    const words = stackWords(stack, qty);
    setBusy(true);
    const result = await runCommand(registry, db, user, giveOutside, { campaignId, placeId, to, units: [units], name: words });
    setBusy(false);
    if (!result.ok) return show({ text: result.message, error: true });
    setOpen(null);
    setDestroyedIn(null);
    again();
    toasts.gaveAway(result.target ?? null, to, words, reopened(card));
  }

  /** Some of a thing of the encounter destroyed, as one found at a place (#1674, #2384), with Undo in the toast; its sheet stays open on what is left. */
  async function destroy(card: WaitingCard, stack: ThingStack, qty: number): Promise<boolean> {
    const units = taken(stack.units, () => qty);
    const placeId = busy || !units ? null : placeFor(card, null);
    if (!units || placeId === null) return false;
    setBusy(true);
    const result = await runCommand(registry, db, user, destroyTreasure, { campaignId, placeId, units, name: stack.row.text.replace(/\.$/, '') });
    setBusy(false);
    if (!result.ok) {
      show({ text: result.message, error: true });
      return false;
    }
    if (qty >= stack.left) setOpen(null);
    setDestroyedIn(card.encounter.id);
    again();
    toasts.destroyed(result.target ?? null, theStack(stack, qty));
    return true;
  }

  const openGive = (card: WaitingCard, stack: TreasureStack, button: Element, qty?: number) => {
    if (!canGive(stack)) return blocked.explain(CANNOT_SEND_COIN_WORDS, '', button);
    if (placeFor(card, button) !== null) setOpen((was) => ({ card: card.encounter.id, ...(was?.item ? { item: was.item } : {}), give: stack.id, qty }));
  };

  const treasureFor = (card: WaitingCard): TreasureToGive | null => {
    const treasure = found.get(card.encounter.id);
    if (!treasure) return null;
    const stacks = stacksOf(treasure);
    return {
      stacks,
      ready: went !== null,
      busy,
      destroyed: destroyedIn === card.encounter.id,
      infoOf: (stack) => treasureInfoOf(stack, entryOf(treasure, stack), magicOf(treasure, stack)?.does ?? null, read?.coins ?? []),
      onOpen: (stack) => setOpen({ card: card.encounter.id, item: stack.id }),
      onGive: (stack, button) => openGive(card, stack, button),
      onStash: (button) => send(card, treasure, null, stacks.filter(canGive).map((stack) => ({ stack, qty: stack.left })), button),
    };
  };

  const card = open ? (cards ?? []).find((c) => c.encounter.id === open.card) : undefined;
  const treasure = card && found.get(card.encounter.id);
  const stacks = treasure ? stacksOf(treasure) : [];
  const item = open?.item ? stacks.find((s) => s.id === open.item) : undefined;
  const giving = open?.give ? stacks.filter(canGive).find((s) => s.id === open.give) : undefined;
  const entry = treasure && item ? entryOf(treasure, item) : undefined;
  const fields = entry && read ? itemFields(entry, { rulesSets: read.rulesSets, acStyle: setting && acStyleOf(setting) }) : null;
  const { rows: magicRows, words: magicWords } = (treasure && item && magicOf(treasure, item)) || { rows: null, words: '' };
  // A row shown here is shown for the item wherever it is (#2090): on its sheet in the Pack once given, and for another
  // encounter with the same row.
  const at = card && placeOf(card);
  const eyes = useMagicEyes({ db, user, campaignId, at: magicRows && item ? { ...(at ? { placeId: at } : {}), itemKey: item.id } : null, explain: blocked.explain });
  const sameItem = !!magicRows && !!eyes.eyes && sameRows(magicRows, eyes.eyes.rows);
  const sheets = (
    <SheetScope.Provider value>
      {card && item && (
        <TreasureItemSheet
          db={db}
          campaignId={campaignId}
          words={stackWords(item)}
          left={item.left}
          paragraphs={[...(magicWords ? [magicWords] : []), ...(fields?.paragraphs ?? []), ...(printedOf(item) ? [printedOf(item)] : [])]}
          home={entry?.packId ?? null}
          fields={fields}
          worth={stackWorth(item, read?.coins ?? [])}
          worthOf={(n) => someWorth(item, n, read?.coins ?? [])}
          magic={magicRows && { name: magicRows.rows[0]!.text, face: magicRows.face, rows: magicRows.rows, eyes: sameItem ? eyes.eyes : null, retry: eyes.failed || (eyes.eyes && !sameItem) ? eyes.retry : null }}
          onGive={(button, qty) => openGive(card, item, button, qty)}
          onDestroy={item.kind === 'thing' ? (qty) => destroy(card, item, qty) : null}
          onClose={() => setOpen(null)}
        />
      )}
      {card && treasure && giving && (
        <GiveSheet
          db={db}
          campaignId={campaignId}
          titleOf={(qty) => giveTitle(giving, qty)}
          of={giving.left}
          startAt={open?.qty}
          remember={giving.kind === 'coin' ? 'coin' : 'treasure'}
          people={treasureTakers(went?.carriers ?? [], giving.kind === 'coin')}
          busy={busy}
          onGive={(qty, to) => void send(card, treasure, to.actorId!, [{ stack: giving, qty }])}
          onStash={(qty) => void send(card, treasure, null, [{ stack: giving, qty }])}
          onSomeoneElse={(qty, to) => void sendOutside(card, to, giving, qty)}
          onClose={() => setOpen((was) => (was?.item ? { card: was.card, item: was.item } : null))}
        />
      )}
      {blocked.sheet}
    </SheetScope.Provider>
  );
  return { treasureFor, sheets };
}
