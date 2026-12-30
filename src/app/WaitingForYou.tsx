// "Waiting for you" on the GM console (ruled 2026-10-23): players' one-off items waiting for the GM's approval,
// with Approve (and "Also add to the campaign homebrew") or Decline, both logged. Part of the GM inbox from M8. Since MG-3 (#1033) a
// made thing stands as its card (92-2) and opens the GM's made-thing sheet (85-D2, `MadeThingSheet.tsx`): Edit, Send back, Approve.
// M5 step 12 (ruled 2026-10-31, Q6): the same list holds players' Requests (the escape rolls Leave the dungeon asked
// for; lines sent with Describe… before it was removed, A5), each a Request card with its answer kind's buttons;
// never a second list.
// bq3-8 (ruled 2026-11-04): worn magic armour whose base isn't picked yet waits here too, as "Pick the base for
// <armour> (worn by <name>)" (GmBasePickCard).
// One part on Scene and on Players (dec-7 piece 5b; the lead's ruling 4 on 5b's scope checks; page 11 frame 1b, page 12
// W1 to W3): on the GM's place page it stands in the right column (first on a phone); on Players it stands first.
// The one working panel (S8 of docs/plans/dec-9-the-whole-scene.md; st-1, wy-1; page 16, frames T2, T6b, T8b):
// `WaitingPanel` draws everything waiting, from the model (waitingModel.ts) through the provider (sceneWaiting.tsx), fed
// by sources: the time strip's encounter cards and this list's own players' items (S8a); the reminder card, the rest,
// the hit, the weather and the end of an expedition join in S8b. Its heading's count, "1 of 4", names which one is open
// of how many (wy-1); the open item is drawn whole, as its source draws it; the others are one-line rows (the mark, the
// title, its one button), a tap on a row's title opening it; past four, "N more" in the fourth place. "Nothing waits."
// when it is empty, or, where the page leaves it out while empty (`quiet`), nothing at all.
import { useCallback, useEffect, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { readOnceThisMoment } from './Statuses.tsx';
import { readDungeonExit } from '../modules/expedition/dungeonExit.ts';
import { readTable, type ReadTable } from '../modules/expedition/tables.ts';
import { approveItem, declineItem, loadCarriers, loadInventory, loadLineDays, onLine, type ApproveEdits, type InventoryLine, type NamedCarrier } from '../modules/inventory/inventory.ts';
import type { MakeRules } from '../modules/inventory/makeItem.ts';
import { undoLatest } from '../core/undo.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { whyNotUndone } from './undoWords.ts';
import { APPROVE_OFFLINE_WHY, loadMadeRules, MADE_OFFLINE_TITLE, MadeThingCard, MadeThingSheet, SEND_BACK_OFFLINE_WHY } from './MadeThingSheet.tsx';
import { saveHomebrewEntry } from '../modules/library/homebrew.ts';
import { loadRequestNames, loadHirelingsByPlayer, loadRequests, readSecretActivityPrompt, type Request } from '../modules/requests/requests.ts';
import { loadSecretViews, type SecretView } from './secretActivity.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { madeHomebrewItem } from './packHelpers.ts';
import { registry } from './services.ts';
import './PackScreen.css';
import './WaitingForYou.css';
import { loadCampaignSetting } from './campaignSetting.ts';
import { settledChoices } from '../modules/library/settingInPlay.ts';
import { useLogVersion } from './campaignLog.tsx';
import { GmBasePickCard, GmRequestCard, LostBelowDialog, TableDialog } from './RequestCard.tsx';
import { baseArmourChoices } from '../modules/characters/play.ts';
import { waitingForBase } from './pickBase.ts';
import { tradeViewOf } from './townTrade.ts';
import { readBuyPrompt } from '../modules/requests/townRequests.ts';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import type { TradeView } from './TownRequestCards.tsx';
import { tappedButton, useRefusal } from '../ui/refusal.tsx';
import { Icon, StepIcon, type IconName } from '../ui/icons.tsx';
import { ENCOUNTER_MARK } from './encounterMark.ts';
import { isSetIconName } from '../ui/iconSet.ts';
import { StackedButton } from '../ui/parts.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { useOnline } from '../ui/creation.tsx';
import type { WaitingKind, WaitingMark, WaitingRow } from '../modules/expedition/waitingModel.ts';
import { CardHost, SceneWaitingProvider, useHasWaitingProvider, useWaitingFeed, useWaitingPanel, useWaitingPopUps, useWaitingSource, useWaitingState, type WaitingSourceItem } from './sceneWaiting.tsx';
import { possessive } from '../core/nameWords.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { denominationsOf, type Denomination } from '../modules/inventory/coinWords.ts';
import { readTrainingPrompt, TrainingRequestCard, trainingTitle } from './TrainingRequestCard.tsx';

/**
 * What waits for the GM in this list, by kind (for the Players tab's name and glow): one-offs to approve, worn
 * armour's bases to pick, and requests to answer.
 */
export async function countWaiting(db: Db, campaignId: string): Promise<{ oneOffs: number; bases: number; requests: number; asks: number; read: boolean }> {
  const [found, requests] = await Promise.all([inventoryNow(db, campaignId), waitingRequestsNow(db, campaignId)]);
  const lines = found?.lines ?? [];
  return {
    oneOffs: lines.filter((l) => l.approval === 'pending').length,
    bases: lines.filter((l) => l.approval !== 'pending' && waitingForBase(l)).length,
    // The caller's ask is answered on Scene, beside the time strip (CallerAsks.tsx; sl-1, #911).
    requests: (requests ?? []).filter((r) => r.kind !== 'moveOn').length,
    // The asks left out above still wait on the GM: Notices never says "Nothing waits for you." while one does.
    asks: (requests ?? []).filter((r) => r.kind === 'moveOn').length,
    // Whether both reads landed: a failed one counts 0, which is unknown, not "nothing waits" (#1257, review of PR 1262).
    read: found !== null && requests !== null,
  };
}

// Reads of one moment, shared (the request count gate, gm-scene 47 on Next turn): on the GM's campaign screen the
// players' items (PlayersWaitingSource), his count of what waits (countWaiting) and, on Scene, the caller's ask
// (CallerAsks.tsx) read the inventory or the waiting requests again with the same log change, in the same run of effects; the Scene's database functions leave between
// them, so the connection would send each twice (readFetch.ts). Equal answers, never changed by their readers.
const inventoryNow = (db: Db, campaignId: string) => readOnceThisMoment(db, `inventory:${campaignId}`, () => loadInventory(db, campaignId));
export const waitingRequestsNow = (db: Db, campaignId: string) => readOnceThisMoment(db, `waitingRequests:${campaignId}`, () => loadRequests(db, campaignId, { waiting: true }));

export interface WaitingForYouProps {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  onChanged: () => void;
  /**
   * While nothing waits the panel is there but hidden (the place page at a place that holds spots, frame 1a, and on a
   * phone). While its own list is still loading it hides only if nothing else waits either: no "Opening…" that then
   * goes, and never a waiting encounter card hidden behind a slow read (the #785 reviews).
   */
  quiet?: boolean;
  /** A section heading over one raised tile, thin lines between what waits (the Players page, #2461). */
  raised?: boolean;
}

/**
 * The panel. Under a provider it draws everything waiting there; on its own it makes a provider of its own. One panel a
 * provider: a split party's second place page draws none. On the GM's campaign screen the players' items are fed once,
 * above every tab (`PlayersWaitingSource`, notices-for-the-gm "The provider"); elsewhere (a test, the gallery) the panel
 * feeds its own, as before.
 */
export function WaitingForYou(props: WaitingForYouProps) {
  return useHasWaitingProvider() ? (
    <HostedWaiting {...props} />
  ) : (
    <SceneWaitingProvider>
      <HostedWaiting {...props} />
    </SceneWaitingProvider>
  );
}

function HostedWaiting(props: WaitingForYouProps) {
  const panel = useWaitingPanel();
  const fed = useWaitingFeed()?.playersFed ?? false;
  const reading = useWaitingState()?.playersReading ?? false;
  if (!panel?.hosting) return null;
  if (fed) return <WaitingPanel quiet={props.quiet ?? false} loading={reading} raised={props.raised ?? false} />;
  return (
    <>
      <PlayersWaitingSource {...props} />
      <WaitingPanel quiet={props.quiet ?? false} loading={reading} raised={props.raised ?? false} />
    </>
  );
}

/**
 * The players' items (one-offs, armour bases, requests), fed to the provider as the source `players`: drawn by the
 * panel that hosts them (the place page's, the Players tab's) or by the open Notices pop-up, nowhere else. It says
 * while its lists are still being read (`setPlayersReading`).
 */
export function PlayersWaitingSource({ db, user, campaign, onChanged }: Omit<WaitingForYouProps, 'quiet'>) {
  const [waiting, setWaiting] = useState<{ line: InventoryLine; carrier: NamedCarrier }[] | null>(null);
  // Worn magic armour waiting for its base (bq3-8), and the setting's item names for the bases.
  const [bases, setBases] = useState<{ list: { line: InventoryLine; carrier: NamedCarrier; choices: string[] }[]; names: Map<string, string> } | null>(null);
  const [also, setAlso] = useState<string[]>([]);
  // The made thing open in the GM's sheet (85-D2, MG-3), with Edit's form open or not, and what the sheet reads it with.
  const [open, setOpen] = useState<{ id: string; editing: boolean } | null>(null);
  const [made, setMade] = useState<{ rules: MakeRules | null; madeAt: Map<string, string> }>({ rules: null, madeAt: new Map() });
  const show = useToast();
  const [busy, setBusy] = useState(false);
  const { tip, refuse, failed } = useRefusal();
  // Offline, Approve and Send back stay buttons and say why they wait, as Send and Divide do (MG-3; review of PR 1060, 7).
  const online = useOnline();
  const blocked = useBlockedSheet();
  // Requests (M5 step 12): those waiting, whose they are, and the setting's tables (a failed escape roll's doom table).
  const [requests, setRequests] = useState<{
    list: Request[];
    names: Map<string, string>;
    doomTable: ReadTable | 'missing' | null;
    hirelings: Map<string, string[]>;
    /** The secret activities' prompts, by request id (M5b step 3), and the pack's budget words. */
    secrets: Map<string, SecretView>;
    budget: { name: string; unit: string } | null;
    /** Buy and sell requests' views from the pack (M5b step 6e), by request id. */
    trades: Map<string, TradeView>;
    /** The campaign's time units, with a buy request waiting: its flip names the campaign day (TC13 piece B). */
    units: TimeUnits | null;
    /** The setting's coins, for a training request's cost (LU10). */
    coins: Denomination[];
  } | null>(null);
  // A failed escape roll just sent: the pack's table to roll on (held here, since the card leaves the list on Send).
  const [lost, setLost] = useState<{ table: ReadTable; who: string } | null>(null);
  // A secret activity's table the GM opened (S4-8).
  const [tableOpen, setTableOpen] = useState<{ table: ReadTable; who: string } | null>(null);

  const logVersion = useLogVersion();
  // logVersion: an undo from the log reloads the list.
  const load = useCallback(async () => {
    const inventory = await inventoryNow(db, campaign.id);
    if (!inventory) return null;
    const pending = inventory.lines.filter((l) => l.approval === 'pending');
    // Who carries them is read only while one waits (#2304).
    const carriers = pending.length > 0 ? await loadCarriers(db, campaign.id) : [];
    if (!carriers) return null;
    return pending.flatMap((line) => {
      const carrier = carriers.find((c) => (c.actorId ? c.actorId === line.actorId : c.locationId === line.locationId));
      return carrier ? [{ line, carrier }] : [];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, campaign.id, logVersion]);

  const loadBases = useCallback(async () => {
    const unbased = ((await inventoryNow(db, campaign.id))?.lines ?? []).filter(waitingForBase);
    const carriers = unbased.length > 0 ? await loadCarriers(db, campaign.id) : [];
    const list = unbased.flatMap((line) => {
      const carrier = (carriers ?? []).find((c) => c.actorId === line.actorId);
      const choices = baseArmourChoices(line.details.armour);
      return carrier && choices ? [{ line, carrier, choices }] : [];
    });
    const setting = list.length ? await loadCampaignSetting(db, user.id, campaign.id) : null;
    const names = new Map((setting?.all ?? []).filter((e) => e.kind === 'item').map((e) => [e.packEntryId, e.name] as const));
    return { list, names };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, user.id, campaign.id, logVersion]);

  const loadWaitingRequests = useCallback(async () => {
    // The caller's ask is its own item, on Scene beside the time strip (CallerAsks.tsx; sl-1, #911), never a request card.
    const list = ((await waitingRequestsNow(db, campaign.id)) ?? []).filter((r) => r.kind !== 'moveOn');
    const ids = [...new Set(list.flatMap((r) => [r.actorId, ...(r.kind === 'secretActivity' ? (readSecretActivityPrompt(r.prompt)?.actorIds ?? []) : [])]).filter((id): id is string => id !== null))];
    const [names, setting] = await Promise.all([loadRequestNames(db, ids), list.length ? loadCampaignSetting(db, user.id, campaign.id) : Promise.resolve(null)]);
    // The doom table a failed escape roll opens: from the pack's rule, on the GM's side (never in the request).
    const choices = setting ? settledChoices(setting) : {};
    const rule = readDungeonExit(setting?.rulesSets ?? [], choices);
    let doomTable: ReadTable | 'missing' | null = null;
    if (rule?.onFailTable) {
      const entry = entryByRef(setting?.all, 'table', rule.onFailTable);
      doomTable = (entry && readTable(entry.packEntryId, entry.name, entry.data)) || 'missing';
    }
    // C6 (M5 gate): a hireling leaves with its employer and shares their result; the hirelings by their player.
    const hirelings = list.some((r) => r.kind === 'escapeRoll' && r.requesterId) ? await loadHirelingsByPlayer(db, campaign.id) : new Map<string, string[]>();
    const secret = await loadSecretViews(db, campaign.id, setting, list);
    // M5b step 6e: what the pack says about a buy or sell request (on the GM's side only).
    const trades = new Map(list.flatMap((r) => {
      const view = setting ? tradeViewOf(r, setting) : null;
      return view ? [[r.id, view] as const] : [];
    }));
    const settings = setting && list.some((r) => r.kind === 'buy') ? await loadCampaignSettings(db, campaign.id) : null;
    const units = setting && settings ? campaignUnits(settings, setting.rulesSets) : null;
    return { list, names, doomTable, hirelings, secrets: secret.views, budget: secret.budget, trades, units, coins: denominationsOf(setting?.rulesSets ?? []) };
  }, [db, user.id, campaign.id]);

  // What the made things' cards and sheet read them with, once one waits: the setting's coins and the weight mode, and
  // the day each was made (one read of the waiting lines' days; nothing is read while none waits).
  const waitingIds = (waiting ?? []).map((w) => w.line.id).join(',');
  useEffect(() => {
    if (!waitingIds) return;
    let current = true;
    void Promise.all([loadMadeRules(db, user.id, campaign.id), loadLineDays(db, waitingIds.split(','))]).then(([rules, madeAt]) => {
      if (current) setMade({ rules, madeAt });
    });
    return () => {
      current = false;
    };
  }, [db, user.id, campaign.id, waitingIds]);

  useEffect(() => {
    let current = true;
    void load().then((found) => current && setWaiting(found ?? []));
    void loadWaitingRequests().then((found) => current && setRequests(found));
    void loadBases().then((found) => current && setBases(found));
    return () => {
      current = false;
    };
  }, [load, loadWaitingRequests, loadBases, logVersion]);

  // Table 92-T: a refusal (known at once, or back while the tapped button is on screen) is the pop-up from that button;
  // an error back after the card has gone is an error toast.
  // Approve and Send back (MG-3): the card's and the sheet's. Each has its toast with Undo, the log's (85-D2: "Undo on
  // each"; 06, Toasts with Undo: the thing leaves the list).
  async function decide(line: InventoryLine, carrier: NamedCarrier, approve: boolean, edits?: ApproveEdits) {
    const button = tappedButton();
    if (!online) return blocked.explain(MADE_OFFLINE_TITLE, approve ? APPROVE_OFFLINE_WHY : SEND_BACK_OFFLINE_WHY, button);
    setBusy(true);
    const ref = { id: line.id, carrier, version: line.version };
    if (approve && also.includes(line.id)) {
      const saved = await runCommand(registry, db, user, saveHomebrewEntry, { campaignId: campaign.id, campaignName: campaign.name, kind: 'item', data: madeHomebrewItem(line, edits) });
      if (!saved.ok) {
        setBusy(false);
        return failed(saved.message, button);
      }
    }
    const result = approve
      ? await runCommand(registry, db, user, approveItem, { line: ref, edits })
      : await runCommand(registry, db, user, declineItem, { line: ref });
    setBusy(false);
    if (!result.ok) {
      failed(result.message, button);
      // Changed by its player since: show the latest, to decide again.
      if (result.reason === 'stale') setWaiting((await load()) ?? []);
      return;
    }
    setOpen(null);
    const name = edits ? edits.name.trim() : line.name;
    const kind = approve ? approveItem.name : declineItem.name;
    show({
      text: `${approve ? 'Approved' : 'Sent back'} ${name}`,
      onUndo: () =>
        void undoLatest(registry, db, user, campaign.id, kind, result.target ?? onLine(line.id)).then((undone) => {
          const why = whyNotUndone(undone);
          if (why) show({ text: why, error: true });
          void load().then((found) => setWaiting(found ?? []));
          onChanged();
        }),
    });
    setWaiting((await load()) ?? []);
    onChanged();
  }

  async function basesChanged() {
    setBases(await loadBases());
    onChanged();
  }

  async function requestsChanged() {
    setRequests(await loadWaitingRequests());
    onChanged();
  }

  const loading = waiting === null || requests === null || bases === null;
  const setReading = useWaitingFeed()?.setPlayersReading;
  useEffect(() => {
    setReading?.(loading);
  }, [setReading, loading]);
  useEffect(() => () => setReading?.(false), [setReading]);
  // Each of its own items, whole, as it always was: a made thing's card (92-2, MG-3), a base to pick, a request's card.
  const oneOff = (line: InventoryLine, carrier: NamedCarrier) => (
    <MadeThingCard
      line={line}
      carrier={carrier}
      rules={made.rules}
      busy={busy}
      onOpen={(editing) => setOpen({ id: line.id, editing })}
      onSendBack={() => void decide(line, carrier, false)}
      onApprove={() => void decide(line, carrier, true)}
    />
  );
  const opened = open && made.rules ? waiting?.find((w) => w.line.id === open.id) : undefined;
  const items: WaitingSourceItem[] = loading
    ? []
    : [
        ...waiting.map(({ line, carrier }): WaitingSourceItem => ({
          id: `oneOff:${line.id}`,
          kind: 'playerItem',
          player: carrier.name,
          title: `Made: ${line.name}${line.qty > 1 ? ` ×${line.qty}` : ''}, ${carrier.name}`,
          actions: [],
          card: oneOff(line, carrier),
        })),
        ...bases.list.map(({ line, carrier, choices }): WaitingSourceItem => ({
          id: `base:${line.id}`,
          kind: 'playerItem',
          player: carrier.name,
          title: `Pick the base for ${line.name} (worn by ${carrier.name})`,
          actions: [],
          card: (
            <ul className="pack__rows">
              <GmBasePickCard db={db} user={user} line={line} carrier={carrier} choices={choices} nameOf={(id) => bases.names.get(id) ?? id} onChanged={() => void basesChanged()} />
            </ul>
          ),
        })),
        ...requests.list.map((request): WaitingSourceItem => {
          const who = request.actorId ? (requests.names.get(request.actorId) ?? 'A character') : 'The party';
          // A buy request (TC13 piece B, TW8g): the bag's mark and the card's own heading.
          const buying = request.kind === 'buy' ? readBuyPrompt(request.prompt) : null;
          // A training request (LU10, #832; 75-D4): its own card, Not yet and Allow.
          if (request.kind === 'training') {
            return {
              id: `request:${request.id}`,
              kind: 'playerItem',
              title: trainingTitle(who, readTrainingPrompt(request.prompt)),
              actions: [],
              card: (
                <ul className="pack__rows">
                  <TrainingRequestCard db={db} user={user} campaignId={campaign.id} request={request} who={who} coins={requests.coins} onChanged={() => void requestsChanged()} />
                </ul>
              ),
            };
          }
          return {
            id: `request:${request.id}`,
            kind: 'playerItem',
            player: who,
            ...(buying ? { mark: 'bag' as const } : {}),
            title: buying ? `${who} asks for: ${buying.item}` : request.kind === 'escapeRoll' ? `${who}, escape roll` : request.text ? `${who} asks: ${request.text}` : `${who} asks`,
            actions: [],
            card: (
              <ul className="pack__rows">
            <GmRequestCard
              db={db}
              user={user}
              campaign={campaign}
              request={request}
              who={who}
              doomTable={requests.doomTable}
              hirelings={request.kind === 'escapeRoll' && request.requesterId ? (requests.hirelings.get(request.requesterId) ?? []) : []}
              secret={request.kind === 'secretActivity' ? (requests.secrets.get(request.id) ?? null) : undefined}
              acting={request.kind === 'secretActivity' ? (readSecretActivityPrompt(request.prompt)?.actorIds ?? []).map((id) => requests.names.get(id) ?? 'A character') : undefined}
              budget={requests.budget}
              trade={requests.trades.get(request.id) ?? null}
              units={requests.units}
              onChanged={() => void requestsChanged()}
              onLost={(table) => setLost({ table, who })}
              onTable={(table) => setTableOpen({ table, who })}
            />
              </ul>
            ),
          };
        }),
      ];
  const cards = useWaitingSource('players', items, { inPlace: false });
  return (
    <>
      {cards}
      {tip}
      {blocked.sheet}
      {opened && made.rules && (
        <MadeThingSheet
          key={`${opened.line.id}:${open?.editing ? 'edit' : 'view'}`}
          line={opened.line}
          carrier={opened.carrier}
          rules={made.rules}
          madeAt={made.madeAt.get(opened.line.id) ?? null}
          editing={open?.editing ?? false}
          busy={busy}
          also={also.includes(opened.line.id)}
          onAlso={(on) => setAlso(on ? [...also, opened.line.id] : also.filter((id) => id !== opened.line.id))}
          onSendBack={() => void decide(opened.line, opened.carrier, false)}
          onApprove={(edits) => void decide(opened.line, opened.carrier, true, edits)}
          onProblem={(problem) => refuse(problem, tappedButton())}
          onClose={() => setOpen(null)}
        />
      )}
      {lost && <LostBelowDialog table={lost.table} who={lost.who} onClose={() => setLost(null)} />}
      {tableOpen && <TableDialog table={tableOpen.table} title={tableOpen.table.name} intro={`For ${possessive(tableOpen.who)} secret activity. Roll on the pack's table; tell them what comes of it.`} onClose={() => setTableOpen(null)} />}
    </>
  );
}

/**
 * Each kind's mark at a row's left (the step symbols' line icons, as the facts above use them); an encounter's is the
 * set's crossed swords (sf-3; page 44, EN1 and PS2 B), drawn by `KindMark`.
 */
const MARK: Record<Exclude<WaitingKind, 'encounter'>, string> = {
  expeditionEnd: 'camp',
  rest: 'rest',
  weather: 'weather',
  reminder: 'time',
  decision: 'note',
  playerItem: 'note',
  way: 'travel',
  light: 'light',
  // The new version's item stands in the pop-ups only (notices-for-the-gm); the panel never draws it.
  app: 'note',
};

/** An item's own mark, as the app's icons draw it: a buy request's bag is the Pack's tied sack (TW8g). */
const OWN_MARK: Record<WaitingMark, IconName> = { bag: 'sack' };

/** A kind's mark, or the item's own, open (28) or on its row (24). */
function KindMark({ kind, mark = null, size }: { kind: WaitingKind; mark?: WaitingMark | null; size: number }) {
  if (mark) return <Icon name={OWN_MARK[mark]} size={size} />;
  return kind === 'encounter' ? <Icon name={ENCOUNTER_MARK} size={size} /> : <StepIcon name={MARK[kind]} size={size} />;
}

/**
 * The panel (S8; page 16, T2, T6b, T8b): the heading and its count ("1 of 4", wy-1), the open item whole, the others
 * as one-line rows, "N more" past four, "Nothing waits." when empty. `loading`: its own list is still being read (it
 * says "Opening…" under what else waits, and, when `quiet`, stays out while nothing else waits).
 */
export function WaitingPanel({ quiet = false, loading = false, raised = false }: { quiet?: boolean; loading?: boolean; raised?: boolean }) {
  const panel = useWaitingState();
  const popup = useWaitingPopUps()?.popup;
  if (!panel) return null;
  const { view, items, openRow: open, act } = panel;
  // "N more" opens the first it holds after the open one (wrapping round), so taps on it go through them all.
  const at = (id: string) => items.findIndex((i) => i.id === id);
  const nextHeld = (ids: string[]) => ids.find((id) => at(id) > (view.openId ? at(view.openId) : -1)) ?? ids[0]!;
  // While the open Notices holds the cards, no heading and no empty tile stand on the page behind it (#2484).
  const hidden = (quiet && view.empty) || (raised && popup === 'notices');
  const rows = (
    <>
      {view.empty && !loading && <p className="waiting-card__none">Nothing waits.</p>}
      {view.entries.map((entry) =>
        'card' in entry ? (
          <div key={entry.card.id} className="waiting-open" data-kind={entry.card.kind} data-mark={entry.card.mark} data-title={entry.card.title}>
            <span className="waiting-open__mark" aria-hidden="true">
              <KindMark kind={entry.card.kind} mark={entry.card.mark} size={28} />
            </span>
            <CardHost id={entry.card.id} />
          </div>
        ) : 'row' in entry ? (
          <WaitingRowLine key={entry.row.id} row={entry.row} onOpen={() => open(entry.row.id)} onAct={(actionId) => act(entry.row.id, actionId)} />
        ) : (
          <div key="more" className="waiting-row waiting-row--more">
            <span className="waiting-row__mark" aria-hidden="true" />
            <button type="button" className="waiting-row__open" onClick={() => open(nextHeld(entry.more.ids))}>
              <span className="waiting-row__title">{`${entry.more.count} more`}</span>
              <Icon name="chevron" size={20} />
            </button>
          </div>
        ),
      )}
      {loading && (
        <p role="status" className="auth__meta">
          Opening…
        </p>
      )}
    </>
  );
  return (
    <section className={raised ? 'waiting-card waiting-card--raised' : 'waiting-card'} aria-label="Waiting for you" hidden={hidden}>
      <div className="waiting-card__head">
        {raised ? <SectionHeading level={2}>Waiting for you</SectionHeading> : <h2 className="waiting-card__title">Waiting for you</h2>}
        {view.count && <span className="waiting-card__count">{`${view.count.open} of ${view.count.total}`}</span>}
      </div>
      {raised ? <div className="waiting-card__tile tile-surface">{rows}</div> : rows}
    </section>
  );
}

/** A one-line row: the mark, the title (a tap opens the item whole), its one button (never the accent). */
function WaitingRowLine({ row, onOpen, onAct }: { row: WaitingRow; onOpen: () => void; onAct: (actionId: string) => void }) {
  const button = row.button;
  return (
    <div className="waiting-row" data-kind={row.kind}>
      <span className="waiting-row__mark" aria-hidden="true">
        <KindMark kind={row.kind} mark={row.mark} size={24} />
      </span>
      <button type="button" className="waiting-row__open" aria-label={`Open: ${row.title}`} onClick={onOpen}>
        <span className="waiting-row__title">{row.title}</span>
      </button>
      {button &&
        (button.icon && isSetIconName(button.icon) ? (
          <StackedButton icon={button.icon} label={button.label} aria-label={`${button.label}, ${row.title}`} onClick={() => onAct(button.id)} />
        ) : (
          <button type="button" className="button-secondary" aria-label={`${button.label}, ${row.title}`} onClick={() => onAct(button.id)}>
            {button.label}
          </button>
        ))}
    </div>
  );
}
