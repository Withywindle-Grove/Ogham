// A player's town (M5b step 6e; docs/plans/m5b-6-settlements.md "Step 6e"; ruled 2026-10-30, ST5–ST9; dt-11 and
// st-3; 06 "Town on Scene" and Components "Buy request", "Sale offer", "Lodging picker", "Town activities",
// "Overnight summary", "Town tile"). Under the places in town the GM shows (TownLine), for the player's own character,
// as tiles (town-rest K2, l5b-4, 54-7):
//   Ask for… (ST5): a shop the GM shows (the setting's, or a pack's by its map number: town-rest piece C), then an
//   item from the town's list (the setting's items for sale) or
//   Something not listed…; it goes through the at-once answer (town.askFor, TC12; tn-7, tn-8; TC13 piece A): where the
//   day's stock has decided the thing, the answer card shows it straight away, with no toast (sb5-6) and no GM card;
//   else it waits for the GM, with no toast: the player's "Sent to the GM" card shows it, with Cancel (page 92 part 2,
//   92-T, a confirmation; story 66; nfg-7h). Every send here is the same; a refusal while the pop-up's button stands is
//   the pop-up from that button (92-8), else the error toast.
//   Sell… (ST6): an item from the character's pack (how many, for a stack), and the buyer (a shop the GM shows that
//   buys, or someone by name); the GM makes an offer.
//   Where you stay (ST7, dt-11): the lodgings the GM shows, open, with their rates (picked at once, Undo on the
//   toast), or Somewhere else… (waits for the GM's yes). Off the screen from town-rest K2 (l5b-4, finding 10) until
//   lodging is drawn: no door and no stay line; the pop-up and the command are kept (`stayOpen`).
//   Things to do (ST8): the town mode's activities and the setting's town services, each rule behind ›, and
//   Something else…; each goes to the GM, who narrates.
//   The overnight card (ST9): each morning in town, last night's lodging and its cost, and the statuses that changed
//   overnight, until Got it. Costs are text until purses (M7b).
import { useEffect, useId, useMemo, useState } from 'react';
import { isGm, runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import { undoAnswered, whyNotUndone } from './undoWords.ts';
import { readClock, type TimeUnits } from '../modules/expedition/clock.ts';
import type { Activity } from '../modules/expedition/modes.ts';
import { inTownOrder, shownInPlay, townPlaceName, townPlacesOf, type TownRules } from '../modules/expedition/town.ts';
import type { SceneTown } from '../modules/expedition/townPlaces.ts';
import { loadInventoryAsShown } from '../modules/expedition/magicItemRows.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { loadRequests, sendRequest, type Request } from '../modules/requests/requests.ts';
import { askFor, chooseStay, currentStay, type BuyPrompt, loadStatusChanges, morningOf, overnightLines, stayFor, type StatusChange } from '../modules/requests/townRequests.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { HowMany } from '../ui/LimitStepper.tsx';
import { OptionRow } from '../ui/parts.tsx';
import { Icon, type IconName } from '../ui/icons.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { forSale } from '../modules/library/forSale.ts';
import { priceText } from '../modules/inventory/coinWords.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { usePlayerOnly } from './playerOnly.tsx';
import { registry } from './services.ts';
import { usePlayersScene } from './useCampaignStore.ts';
import { searchDone } from '../ui/searchDone.ts';
import './TownScreen.css';
import { sayFailed } from '../ui/onScreen.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';

export interface TownActionsProps {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** The town as the player's group sees it (the places the GM shows). */
  town: SceneTown;
  rules: TownRules | null;
  setting: CampaignSetting | null;
  /** The player's own character on this screen. */
  character: { id: string; name: string };
  /** The town mode's activities (the mode the party is in, or was last in), and its step's words ("a part of the day"). */
  activities: readonly Activity[];
  stepWords: (steps: number) => string;
  /** The campaign clock now, and its units (the overnight card's morning). */
  now: number;
  units: TimeUnits | null;
  /**
   * The lodging pop-up open from the start. Off the screen until lodging is drawn (l5b-4, finding 10), so nothing in
   * the app sets it; the GM's-view specimen (`?as=gm&viewPopUps=stay`) does, to keep the pop-up drawn and checked.
   */
  stayOpen?: boolean;
}

type Open = 'ask' | 'sell' | 'stay' | 'todo' | null;

/** The services of a kind the GM shows in this town (by their place-in-town key), open or closed. */
function shownServices(town: SceneTown, rules: TownRules | null, kind: 'buy' | 'sell') {
  return town.places.flatMap((p) => {
    if (!p.key.startsWith('service:')) return [];
    const service = rules?.services.find((s) => `service:${s.id}` === p.key);
    return service && service.kind === kind ? [{ ...p, service }] : [];
  });
}

/**
 * A pack's shop as the GM's town list stores it (town-rest piece C; sh-1): its own `place:<entry id>` key, of kind
 * `shop` (the list's TownGroup). The shop entry itself is the GM's and never read here: the device knows a pack's
 * shop only by this kind, as public.scene_town sends it.
 */
const isPackShop = (place: SceneTown['places'][number]) => place.key.startsWith('place:') && place.kind === 'shop';

/** A shop Ask for… offers: the stock key it is asked at (a setting's service id, or a pack's `place:` key) and its note. */
interface AskShop {
  key: string;
  name: string;
  open: boolean;
  mapNumber?: string | null;
  stockKey: string;
  note: string;
}

/** The shops Ask for… offers (tsn-2, sh-1): the setting's shops and the pack's the GM shows, in the town's order (l.450). */
function askShops(town: SceneTown, rules: TownRules | null): AskShop[] {
  const shops = town.places.flatMap((p): AskShop[] => {
    if (isPackShop(p)) return [{ ...p, stockKey: p.key, note: '' }];
    if (!p.key.startsWith('service:')) return [];
    const service = rules?.services.find((s) => `service:${s.id}` === p.key);
    return service && service.kind === 'buy' ? [{ ...p, stockKey: service.id, note: service.note }] : [];
  });
  return inTownOrder(shops, (s) => s.mapNumber, (s) => s.name);
}

export function TownActions(props: TownActionsProps) {
  const { db, user, campaign, town, rules, character } = props;
  const show = useToast();
  const blocked = useBlockedSheet();
  // A refusal, at once or back from the server: the pop-up from the tapped button while it stands (92-8), else the error toast.
  const refuse = (words: string, button: Element | null) => (sayFailed(blocked.explain, show, words, button));
  const logVersion = useLogVersion();
  const [open, setOpen] = useState<Open>(props.stayOpen ? 'stay' : null);
  const [ownRequests, setRequests] = useState<Request[]>([]);
  const [version, setVersion] = useState(0);
  // A player's own Scene reads the requests from the campaign store (perf P3c, #733), its newest 200 as the read below;
  // the GM's view as the player keeps its own read (⚑ 17). After this device's own change it reads again at once.
  const onStore = !isGm(user, campaign.id);
  const fromStore = usePlayersScene(db, onStore ? user.id : null, campaign.id);
  const stored = fromStore.value?.shared?.requests;
  const storedMine = useMemo(() => (stored ? stored.filter((r) => r.actorId === character.id) : null), [stored, character.id]);
  const requests = onStore ? (storedMine ?? ownRequests) : ownRequests;
  const storeRetry = fromStore.retry;
  const reread = () => (onStore ? storeRetry() : setVersion((v) => v + 1));
  // In the GM's view as the player, sending a request and choosing a lodging are the player's: a pop-up says so (pg32-6).
  const playerOnly = usePlayerOnly();

  useEffect(() => {
    if (onStore) return;
    let current = true;
    void loadRequests(db, campaign.id, { limit: 200 }).then((found) => current && setRequests((found ?? []).filter((r) => r.actorId === character.id)));
    return () => {
      current = false;
    };
  }, [db, campaign.id, character.id, logVersion, version, onStore]);

  const buyers = shownServices(town, rules, 'sell');
  const shops = askShops(town, rules);
  const lodgings = shownInPlay(town.places, rules).filter((p) => p.kind === 'lodging');
  const todo = [...props.activities.map((a) => ({ id: a.id, name: a.name, rule: plainLinks([a.result, a.note].filter(Boolean).join(', ')), cost: a.cost && 'steps' in a.cost && a.cost.steps > 0 ? props.stepWords(a.cost.steps) : '' })), ...(rules?.services ?? []).filter((s) => s.kind === 'other').map((s) => ({ id: `service:${s.id}`, name: s.name, rule: s.note, cost: '' }))];
  const stay = currentStay(requests, character.id, town.name);
  const asking = { id: character.id, campaignId: campaign.id, ownerUserId: user.id };

  /** A request to the GM (Sell, Somewhere else, Things to do): no toast once sent (92-T); the card says it waits. */
  async function send(kind: 'sell' | 'lodging' | 'askGm', text: string, prompt: Record<string, unknown>, costText = '', button: Element | null = null) {
    if (playerOnly.blocked('sendRequest')) return false;
    const done = await runCommand(registry, db, user, sendRequest, { character: asking, kind, text, costText, prompt });
    reread();
    if (!done.ok) {
      refuse(done.message, button);
      return false;
    }
    setOpen(null);
    return true;
  }

  /** The log's own Undo of this player's newest change of a command on the request it answered (#711, FX3-15); each failure is shown. */
  async function undoNewest(command: string, on: ChangeTarget | null) {
    const notUndone = whyNotUndone(await undoAnswered((row) => undoLatest(registry, db, user, campaign.id, command, row), on));
    if (notUndone) show({ text: notUndone, error: true });
    reread();
  }

  /**
   * Ask for… (TC13 piece A): through town.askFor, with the campaign day as the clock counts it (as stock.set's). An ask
   * answered at once raises no toast: its answer card is the news (sb5-6; tn-8, an answer given is not unsent). An ask
   * that waits has none either (92-T): the player's "Sent to the GM" card shows it, and its Cancel is the way back
   * (town.askFor itself is not undoable in the log). A failed ask sends nothing and keeps the dialog open.
   */
  async function askForThing(text: string, prompt: BuyPrompt, button: Element | null = null) {
    if (playerOnly.blocked('sendRequest')) return false;
    // Ask for… needs the campaign's units to name the day; without them there is no day to name.
    if (!props.units) {
      refuse("Couldn't read the campaign's clock. Nothing was sent. Try again.", button);
      return false;
    }
    const done = await runCommand(registry, db, user, askFor, { character: asking, text, day: readClock(props.now, props.units).day, prompt });
    reread();
    if (!done.ok) {
      refuse(done.message, button);
      return false;
    }
    setOpen(null);
    return true;
  }

  /** A listed lodging, picked at once: its toast with Undo stays (92-T), since Where you stay is off the screen (finding 10). */
  async function stayAt(key: string, name: string, rate: string, button: Element | null = null) {
    if (playerOnly.blocked('stayHere')) return;
    const done = await runCommand(registry, db, user, chooseStay, { character: asking, stay: { listed: true, key, name, rate, at: props.now, town: town.name } });
    reread();
    if (!done.ok) return refuse(done.message, button);
    setOpen(null);
    show({ text: `Staying at ${name}${rate ? `, ${rate}` : ''}`, onUndo: () => void undoNewest(chooseStay.name, done.target ?? null) });
  }

  return (
    <section className="town-actions" aria-label={`In ${town.name}: ${character.name}`}>
      <Overnight {...props} requests={requests} storeAnswer={onStore ? (fromStore.value ?? null) : undefined} />
      {/* "In town" as three tiles (l5b-4, 54-7). "Where you stay" and the stay line are off the screen until lodging is
          drawn (finding 10): its pop-up and the command stay as built, opened only by `stayOpen`. */}
      <div className="town-actions__tiles">
        {shops.length > 0 && <TownTile icon="sack" name="Ask for" line="Buy something" onOpen={() => playerOnly.blocked('sendRequest') || setOpen('ask')} />}
        <TownTile icon="sack" name="Sell" line="An item, to a buyer" onOpen={() => playerOnly.blocked('sendRequest') || setOpen('sell')} />
        <TownTile icon="star" name="Things to do" line={todo.length > 0 ? `${todo.length} here` : ''} onOpen={() => setOpen('todo')} />
      </div>
      {open === 'ask' && <AskFor shops={shops} setting={props.setting} onAsk={askForThing} onClose={() => setOpen(null)} />}
      {open === 'sell' && <SellItem db={db} campaignId={campaign.id} characterId={character.id} buyers={buyers} onSend={send} onClose={() => setOpen(null)} />}
      {open === 'stay' && (
        <WhereYouStay
          lodgings={lodgings}
          rules={rules}
          current={stay?.name ?? null}
          onStay={(key, name, rate, button) => void stayAt(key, name, rate, button)}
          onElsewhere={(name, button) => send('lodging', `Staying at ${name}`, { listed: false, key: '', name, rate: '', at: props.now, town: town.name }, '', button)}
          onClose={() => setOpen(null)}
        />
      )}
      {playerOnly.sheet}
      {/* The pop-up from a pop-up's button keeps its own form. */}
      <SheetScope.Provider value={false}>{blocked.sheet}</SheetScope.Provider>
      {open === 'todo' && <ThingsToDo todo={todo} onSend={(t, text, button) => send('askGm', text, { townActivity: t?.id ?? null, name: t?.name ?? '', rule: t?.rule ?? '' }, t?.cost ?? '', button)} onClose={() => setOpen(null)} />}
    </section>
  );
}

/**
 * A town tile (06 "Town tile"; l5b-4, l5b-5a, 54-7): the mark, the name and one quiet line under it; the whole tile is
 * the target and opens its pop-up. Its name is the button's name and its line describes it, so "Ask for…" reads as
 * itself. No line at all when there is none ("Things to do" with nothing listed).
 */
export function TownTile({ icon, name, line, onOpen }: { icon: IconName; name: string; line: string; onOpen: () => void }) {
  const id = useId();
  return (
    <button type="button" className="button-secondary town-tile" aria-labelledby={`${id}name`} aria-describedby={line ? `${id}line` : undefined} onClick={onOpen}>
      <Icon name={icon} size={24} />
      <span className="town-tile__words">
        <span id={`${id}name`}>{name}</span>
        {line && (
          <span id={`${id}line`} className="town-tile__line">
            {line}
          </span>
        )}
      </span>
    </button>
  );
}

type Send = (kind: 'sell' | 'lodging' | 'askGm', text: string, prompt: Record<string, unknown>, costText?: string, button?: Element | null) => Promise<boolean>;

function SomethingField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="field">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <input id={id} className="field__input" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function Problem({ text }: { text: string | null }) {
  return text ? (
    <p className="form-error" role="alert">
      {text}
    </p>
  ) : null;
}

/** Ask for… (ST5): the shop, then an item from the town's list or Something not listed…. */
function AskFor({ shops, setting, onAsk, onClose }: { shops: readonly AskShop[]; setting: CampaignSetting | null; onAsk: (text: string, prompt: BuyPrompt, button: Element) => Promise<boolean>; onClose: () => void }) {
  const findId = useId();
  const [shop, setShop] = useState(shops.length === 1 ? shops[0]!.key : null);
  const [find, setFind] = useState('');
  const [item, setItem] = useState<string | null>(null);
  const [other, setOther] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const items = entriesInPlay(setting?.items ?? []).filter(forSale);
  const query = find.trim().toLowerCase();
  const matches = (query ? items.filter((e) => e.name.toLowerCase().includes(query)) : items).slice(0, 30);
  const picked = items.find((e) => e.packEntryId === item);
  const chosen = shops.find((s) => s.key === shop);
  return (
    <Dialog label="Ask for…" onClose={onClose}>
      {shops.length > 1 && (
        <div role="radiogroup" aria-label="Which shop">
          {shops.map((s) => (
            <OptionRow key={s.key} name={townPlaceName(s)} summary={s.open ? s.note : s.note ? `Closed: ${s.note}` : 'Closed'} selected={shop === s.key} onPick={() => setShop(s.key)} />
          ))}
        </div>
      )}
      <div className="field">
        <label className="label" htmlFor={findId}>
          Find an item
        </label>
        <input id={findId} className="field__input" {...searchDone} autoComplete="off" value={find} onChange={(e) => setFind(e.target.value)} />
      </div>
      <div role="radiogroup" aria-label="Items">
        {matches.map((e) => (
          <OptionRow
            key={e.packEntryId}
            name={e.name}
            summary={priceText(e.data.value)}
            selected={item === e.packEntryId && other === null}
            onPick={() => {
              setItem(e.packEntryId);
              setOther(null);
            }}
          />
        ))}
        {matches.length === 0 && <p className="place-card__hint">{query ? 'Nothing on the list by that name.' : 'The setting lists nothing for sale.'}</p>}
        <OptionRow name="Something not listed" summary="Say what you're after; the GM prices it" selected={other !== null} onPick={() => setOther(other ?? find.trim())} />
      </div>
      {other !== null && <SomethingField label="What you're after" value={other} onChange={setOther} />}
      <Problem text={problem} />
      <div className="dialog__actions">
        <button
          type="button"
          className="button-primary"
          onClick={(event) => {
            if (!chosen) return setProblem('Pick a shop first.');
            if (!chosen.open) return setProblem(`${chosen.name} is closed just now.`);
            const name = other !== null ? other.trim() : picked?.name;
            if (!name) return setProblem(other !== null ? 'Say what you’re after.' : 'Pick an item, or Something not listed.');
            setProblem(null);
            const price = other === null && picked ? priceText(picked.data.value) : '';
            // The shop by its numbered name where it has a map number, its plain name where not (townPlaceName).
            const shop = townPlaceName(chosen);
            void onAsk(`${name}, ${shop}`, { serviceId: chosen.stockKey, shop, itemId: other === null ? (picked?.packEntryId ?? null) : null, item: name, price }, event.currentTarget);
          }}
        >
          Send to the GM
        </button>
      </div>
    </Dialog>
  );
}

/** Sell… (ST6): the item (how many), then the buyer: a shop that buys, or someone by name. */
function SellItem({ db, campaignId, characterId, buyers, onSend, onClose }: { db: Db; campaignId: string; characterId: string; buyers: ReturnType<typeof shownServices>; onSend: Send; onClose: () => void }) {
  const [lines, setLines] = useState<InventoryLine[] | null | 'error'>(null);
  const [line, setLine] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [buyer, setBuyer] = useState<string | null>(buyers.length === 1 ? buyers[0]!.key : null);
  const [person, setPerson] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    void loadInventoryAsShown(db, campaignId).then((found) => current && setLines(found ? found.lines.filter((l) => l.actorId === characterId && l.approval === 'approved') : 'error'));
    return () => {
      current = false;
    };
  }, [db, campaignId, characterId]);
  const picked = lines && lines !== 'error' ? lines.find((l) => l.id === line) : undefined;
  return (
    <Dialog label="Sell…" onClose={onClose}>
      <h3 className="label">What you sell</h3>
      {lines === null && <p className="place-card__hint">Loading your pack…</p>}
      {lines === 'error' && <ErrorLine>Couldn't load your pack. Check your connection and try again.</ErrorLine>}
      {lines !== null && lines !== 'error' && lines.length === 0 && <p className="place-card__hint">Your pack is empty.</p>}
      {lines !== null && lines !== 'error' && (
        <div role="radiogroup" aria-label="What you sell">
          {lines.map((l) => (
            <OptionRow
              key={l.id}
              name={l.qty > 1 ? `${l.name} ×${l.qty}` : l.name}
              summary={l.equipped ? 'In use' : ''}
              selected={line === l.id}
              onPick={() => {
                setLine(l.id);
                setQty(l.qty);
              }}
            />
          ))}
        </div>
      )}
      {picked && picked.qty > 1 && <HowMany of={picked.qty} value={Math.min(qty, picked.qty)} onChange={setQty} />}
      <h3 className="label">Who buys it</h3>
      <div role="radiogroup" aria-label="Who buys it">
        {buyers.map((b) => (
          <OptionRow key={b.key} name={b.name} summary={b.open ? b.service.note : `Closed: ${b.service.note}`} selected={buyer === b.key} onPick={() => setBuyer(b.key)} />
        ))}
        <OptionRow name="Someone else" summary="A person you name" selected={buyer === 'person'} onPick={() => setBuyer('person')} />
      </div>
      {buyer === 'person' && <SomethingField label="Who" value={person} onChange={setPerson} />}
      <Problem text={problem} />
      <div className="dialog__actions">
        <button
          type="button"
          className="button-primary"
          onClick={(event) => {
            if (!picked) return setProblem('Pick what you sell.');
            const shop = buyers.find((b) => b.key === buyer);
            if (!shop && buyer !== 'person') return setProblem('Pick who buys it.');
            if (shop && !shop.open) return setProblem(`${shop.name} is closed just now.`);
            const who = shop ? shop.name : person.trim();
            if (!who) return setProblem('Say who buys it.');
            setProblem(null);
            const count = Math.min(qty, picked.qty);
            void onSend('sell', `${picked.name}${count > 1 ? ` ×${count}` : ''} to ${who}`, { lineId: picked.id, item: picked.name, itemId: picked.sourceEntryId, qty: count, of: picked.qty, serviceId: shop?.service.id ?? null, buyer: who }, '', event.currentTarget);
          }}
        >
          Send to the GM
        </button>
      </div>
    </Dialog>
  );
}

/** Where you stay (ST7, dt-11): the lodgings the GM shows, with their rates; Somewhere else… waits for the GM. */
function WhereYouStay({
  lodgings,
  rules,
  current,
  onStay,
  onElsewhere,
  onClose,
}: {
  lodgings: SceneTown['places'];
  rules: TownRules | null;
  current: string | null;
  onStay: (key: string, name: string, rate: string, button: Element) => void;
  onElsewhere: (name: string, button: Element) => Promise<boolean>;
  onClose: () => void;
}) {
  const known = townPlacesOf(rules);
  const rateOf = (key: string) => rules?.lodgings.find((l) => `lodging:${l.name.toLowerCase()}` === key)?.rate ?? '';
  const [pick, setPick] = useState<string | null>(lodgings.find((l) => l.name === current)?.key ?? null);
  const [elsewhere, setElsewhere] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <Dialog label="Where you stay" onClose={onClose}>
      <div role="radiogroup" aria-label="Where you stay">
        {lodgings.map((l) => (
          <OptionRow key={l.key} name={l.name} summary={[rateOf(l.key) || known.find((k) => k.key === l.key)?.words || '', l.open ? '' : 'Closed'].filter(Boolean).join(', ')} selected={pick === l.key} onPick={() => setPick(l.key)} />
        ))}
        <OptionRow name="Somewhere else" summary="A friend, a temple cot, your own hall: the GM says yes" selected={pick === 'elsewhere'} onPick={() => setPick('elsewhere')} />
      </div>
      {pick === 'elsewhere' && <SomethingField label="Where" value={elsewhere} onChange={setElsewhere} />}
      <Problem text={problem} />
      <div className="dialog__actions">
        <button
          type="button"
          className="button-primary"
          onClick={(event) => {
            if (pick === 'elsewhere') {
              if (!elsewhere.trim()) return setProblem('Say where you stay.');
              setProblem(null);
              return void onElsewhere(elsewhere.trim(), event.currentTarget);
            }
            const l = lodgings.find((x) => x.key === pick);
            if (!l) return setProblem('Pick where you stay.');
            if (!l.open) return setProblem(`${l.name} is closed just now.`);
            setProblem(null);
            onStay(l.key, l.name, rateOf(l.key), event.currentTarget);
          }}
        >
          Stay here
        </button>
      </div>
    </Dialog>
  );
}

interface TodoItem {
  id: string;
  name: string;
  rule: string;
  cost: string;
}

/** Things to do (ST8): each with its rule one tap away, and Something else…; the GM narrates what comes of it. */
function ThingsToDo({ todo, onSend, onClose }: { todo: readonly TodoItem[]; onSend: (t: TodoItem | null, text: string, button: Element) => Promise<boolean>; onClose: () => void }) {
  const [pick, setPick] = useState<string | null>(null);
  const [other, setOther] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const chosen = todo.find((t) => t.id === pick);
  return (
    <Dialog label="Things to do" onClose={onClose}>
      <div role="radiogroup" aria-label="Things to do">
        {todo.map((t) => (
          <OptionRow key={t.id} name={t.name} summary={t.cost} selected={pick === t.id} onPick={() => setPick(t.id)} />
        ))}
        <OptionRow name="Something else" summary="Say what you do; the GM tells you what comes of it" selected={pick === 'other'} onPick={() => setPick('other')} />
      </div>
      {chosen?.rule && <p className="request__note">{chosen.rule}</p>}
      {pick === 'other' && <SomethingField label="What you do" value={other} onChange={setOther} />}
      <Problem text={problem} />
      <div className="dialog__actions">
        <button
          type="button"
          className="button-primary"
          onClick={(event) => {
            if (pick === 'other') {
              if (!other.trim()) return setProblem('Say what you do.');
              setProblem(null);
              return void onSend(null, other.trim(), event.currentTarget);
            }
            if (!chosen) return setProblem('Pick something to do.');
            setProblem(null);
            void onSend(chosen, chosen.name, event.currentTarget);
          }}
        >
          Send to the GM
        </button>
      </div>
    </Dialog>
  );
}

// The mornings this device has read (Got it), newest last: kept on the device (like Not now on the arrival card), so
// the card comes once per morning even after the app is opened again.
const SEEN_KEY = 'grimoire.overnightSeen';
function readSeen(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as unknown;
    return Array.isArray(saved) ? saved.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}
function useSeen(): [string[], (key: string) => void] {
  const [seen, setSeen] = useState<string[]>(readSeen);
  const add = (key: string) => {
    const next = [...readSeen().filter((k) => k !== key), key].slice(-50);
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(next));
    } catch {
      // Not kept: the card comes back next time the app opens.
    }
    setSeen(next);
  };
  return [seen, add];
}

/** The overnight card (ST9): the morning's short card, until Got it (kept on this device, one per morning). */
/**
 * `storeAnswer` (a player's own Scene on the campaign store, perf P3c): the store's newest answer. The night's status
 * changes are a history the store does not hold (it holds the statuses on now), so they keep their own read, made
 * again with each answer of the store instead of each log version (every change ticks it); null: no answer yet.
 */
function Overnight({ db, user, campaign, town, character, now, units, requests, storeAnswer }: TownActionsProps & { requests: Request[]; storeAnswer?: object | null }) {
  const logVersion = useLogVersion();
  const readKey = storeAnswer === undefined ? logVersion : storeAnswer;
  const morning = units ? morningOf(now, units) : null;
  const [seen, markSeen] = useSeen();
  const [changes, setChanges] = useState<StatusChange[] | null>(null);
  const key = morning ? `${user.id}:${campaign.id}:${character.id}:${morning.index}` : '';
  useEffect(() => {
    let current = true;
    if (!morning || seen.includes(key)) return;
    void loadStatusChanges(db, campaign.id, character.id, morning.nightStart, morning.start).then((found) => current && setChanges(found ?? []));
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, campaign.id, character.id, key, readKey]);
  if (!morning || !morning.showing || seen.includes(key) || changes === null) return null;
  const lines = overnightLines(stayFor(requests, character.id, town.name, morning.start), changes);
  if (lines.length === 0) return null;
  return (
    <article className="request request--answered" aria-label="Overnight">
      <p className="request__title">{`Morning in ${town.name}`}</p>
      {lines.map((line) => (
        <p key={line} className="request__text">
          {line}
        </p>
      ))}
      <button type="button" className="button-secondary button-secondary--small" onClick={() => markSeen(key)}>
        Got it
      </button>
    </article>
  );
}
