// The Pack tab (docs/specs/pack-tab.md, PKT4; #1873; page 100, 100-P1, P3, P4, U1, W1, Q1, Q3, Q4, Q28, approved
// 2026-12-22): what is worn, in hand and loose at the left, one
// box for each bag at the right. The columns never balance; a phone has one. A tap on a row or on a bag's head opens the
// one pop-up of a thing (#1875; ItemRow, ItemSheet, ItemPopUp), and the star pins. The top row over the places is
// PackTopRow.tsx (#1874).
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { isGm, runCommand, type CurrentUser } from '../../core/commands.ts';
import { possessive } from '../../core/nameWords.ts';
import type { Db } from '../../core/supabase.ts';
import type { FindEntry } from '../../modules/characters/findsSeen.ts';
import { living, mayChangeCarrier, pinItem, setWeaponMode, type InventoryLine, type NamedCarrier } from '../../modules/inventory/inventory.ts';
import { packPlaces, type PackPlace } from '../../modules/inventory/packPlaces.ts';
import { HIDDEN_TYPE, type PackTabRow } from '../../modules/inventory/packTabView.ts';
import { isWornSlot, shownName } from '../../modules/inventory/packView.ts';
import { handsOf } from '../../modules/inventory/wieldHands.ts';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { SheetScope } from '../../ui/Dialog.tsx';
import { tappedButton } from '../../ui/onScreen.ts';
import { PinStar } from '../../ui/parts.tsx';
import { useTabState } from '../../ui/tabShown.ts';
import { ErrorToast } from '../../ui/ToastHost.tsx';
import type { OpenCampaign } from '../Campaigns.tsx';
import { CarrierItems, newFirst, type WeaponLine, type WeaponRolls } from '../CarrierItems.tsx';
import { OverLimitScope } from '../GiveSheet.tsx';
import type { PlaceRow } from '../ItemRow.tsx';
import { litLineOf, type CharacterLightView } from '../LightSection.tsx';
import { mayHaveTowns } from '../innWaits.ts';
import type { Run } from '../packHelpers.ts';
import { PackDress } from '../PackParts.tsx';
import type { StoredPack } from '../storedPack.ts';
import { useLeftPack } from '../playerPage/useLeftPack.tsx';
import { usePlayerView } from '../playerView.ts';
import { registry } from '../services.ts';
import { thingRulesOf } from '../thingRules.ts';
import { useTapGlow } from '../tapGlow.ts';
import { AtOnce } from '../tapShown.tsx';
import { PackBagTile, PackPlaceTile } from './PackPlace.tsx';
import { PackTopRow } from './PackTopRow.tsx';
import { PartyStash } from './PartyStash.tsx';
import { useEyeStays } from './useEyeStays.ts';
import { usePackCoin } from './usePackCoin.tsx';
import './PackPage.css';

export interface PackPageProps {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  carrierId: string;
  /** The campaign store's reads on a player's own screen (perf P5), null until its first answer; left out, the page reads its own. */
  stored: StoredPack | null | undefined;
  /** The character's light; null where none is read (the GM's "Whose pack", as built). */
  light: CharacterLightView | null;
  /** The portrait's tap: the Player tab. */
  onPlayer: (name: string) => void;
  /** The Party Stash over the page (#1881): its tile opens it, and a toast elsewhere may. */
  stashOpen: boolean;
  onStash: (open: boolean) => void;
  /** Over the page, from the campaign's carriers: the GM's "Whose pack" (WhosePack.tsx). */
  above?: (carriers: readonly NamedCarrier[]) => ReactNode;
  /** What is new until Got it (K20b): each has its tag, and stands first in its place. */
  finds: readonly FindEntry[];
  /** Open at the new rows ("and N more" on the find card); `onToNew` says it is done. */
  toNew: boolean;
  onToNew: () => void;
  onChanged?: () => void;
  /** The character's figures for a weapon; not in the GM's "Whose pack", which reads no character sheet. */
  weaponLine?: WeaponLine;
  weaponRolls?: WeaponRolls;
}


/** The heading for things not carried whose type is hidden from who looks (delta review of PR 1060, finding 1). */
const OTHER_THINGS = 'Other things';
export function PackPage(props: PackPageProps) {
  // On the store a spend shows at once (perf P7b), as on today's tab.
  const { db, campaign } = props;
  const onStore = props.stored !== undefined;
  const atOnce = useMemo(() => (onStore ? { db, campaignId: campaign.id } : null), [onStore, db, campaign.id]);
  return (
    <AtOnce.Provider value={atOnce}>
      <PackDress>
        <Page {...props} />
      </PackDress>
    </AtOnce.Provider>
  );
}

function Page({ db, user, campaign, carrierId, stored, light, onPlayer, stashOpen, onStash, above, finds, toNew, onToNew, onChanged, weaponLine, weaponRolls }: PackPageProps) {
  const left = useLeftPack({ db, user, campaignId: campaign.id, stored, onChanged });
  const { pack, busy, problem, run, overLimit } = left;
  const coin = usePackCoin({ db, campaignId: campaign.id, carrierId, stored });
  const asPlayer = usePlayerView() !== null;
  const blocked = useBlockedSheet();
  const { glow, glowClass } = useTapGlow();
  const [open, setShown] = useTabState<string | null>(null);
  // A thing's pop-up opened from Load stands alone: its row may be in a bag that is folded.
  const [alone, setAlone] = useTabState(false);
  // The line a condition's change answered (#1877): the pop-up goes to it once the pack that has it is read.
  const [next, setNext] = useTabState<string | null>(null);
  const setOpen = (id: string | null) => {
    setNext(null);
    setShown(id);
  };
  const place = useRef<HTMLDivElement | null>(null);

  if (next !== null && pack?.lines.some((l) => l.id === next)) setOpen(next);
  // A thing that leaves the pack while its pop-up is open (the GM's Undo) closes it.
  else if (open !== null && pack && !pack.lines.some((l) => l.id === open)) setOpen(null);

  const settingNow = pack?.setting ?? null;
  const thingRules = useMemo(() => (settingNow ? thingRulesOf(settingNow) : null), [settingNow]);
  const towns = useMemo(() => mayHaveTowns(settingNow), [settingNow]);
  const ready = pack !== null;
  useEffect(() => {
    if (!toNew || !ready) return;
    place.current?.querySelector('.pack__new')?.closest('li')?.scrollIntoView?.({ block: 'center' });
    onToNew();
  }, [toNew, ready, onToNew]);
  // The finds and the pack are two reads: a find counts again once its row is in the pack.
  const inPack = new Set(pack?.lines.map((l) => l.id));
  const findsKey = finds
    .map((e) => [e.kind === 'thing' ? [e.lineId, e.arrived, e.lineId !== null && inPack.has(e.lineId)] : [e.purseId, JSON.stringify(e.coins)], e.takenBack !== null].join(':'))
    .join('|');
  useEyeStays(place, findsKey);

  if (!left.answered || (pack && !coin.answered)) return <p role="status">Opening…</p>;
  const mine = pack?.carriers.find((c) => c.actorId === carrierId) ?? null;
  if (!pack || !mine || !thingRules) {
    return (
      <p className="form-error" role="alert">
        Couldn’t open the pack. Check your connection and try again.
      </p>
    );
  }

  const { setting, mode } = pack;
  const rules = setting.encumbrance;
  const word = mode === 'slot' ? (rules.slot?.unit?.many ?? 'slots') : 'weight';
  const { left: places, bags } = packPlaces({ lines: pack.lines, carrierId, mode, rules, gm: isGm(user, campaign.id) && !asPlayer });
  const lines = pack.lines.filter((l) => l.actorId === carrierId);
  const newLines = finds.flatMap((e) => (e.kind === 'thing' && e.lineId && e.takenBack === null ? [e.lineId] : []));
  const lit = light && litLineOf(light);
  const may = mayChangeCarrier(user, mine);
  const stash = pack.carriers.find((c) => c.locationId !== null);
  const coinChanged = () => {
    coin.readAgain();
    onChanged?.();
  };

  /** A change that closes its pop-up goes back to the top of the pack (ruled 2026-10-24). */
  const change: Run = async (write, close) => {
    const done = await run(write);
    if (done && close) {
      setOpen(null);
      window.scrollTo?.({ top: 0 });
    }
    return done;
  };
  /** The star (pt-6): pins or unpins at once and glows (92-6); the log keeps the Undo. */
  const togglePin = (line: InventoryLine) => {
    if (busy) return;
    void run(() => runCommand(registry, db, user, pinItem, { line: { id: line.id, carrier: mine, version: line.version }, pinned: !line.pinned })).then((done) => {
      if (done) glow(line.id);
    });
  };

  /** Another kind in the quiver (pt-29): its weapon fires it from now on. The row shows it, so no toast. */
  const fireThese = ({ weaponLineId, modeId }: { weaponLineId: string; modeId: string }) => {
    const weapon = lines.find((l) => l.id === weaponLineId);
    if (!weapon || busy) return;
    void change(() => runCommand(registry, db, user, setWeaponMode, { line: { id: weapon.id, carrier: mine, version: weapon.version }, modeId }), true);
  };

  const facts = new Map([...places, ...bags].flatMap((p) => p.rows.map((r) => [r.line.id, r] as const)));
  const factsOf = (line: InventoryLine): PlaceRow => {
    const row: PackTabRow | undefined = facts.get(line.id);
    return {
      weight: row && row.weight > 0 ? row.weight.toLocaleString('en') : null,
      weightWord: word,
      states: [lit?.lit && lit.lineId === line.id ? 'lit' : '', line.equipped && !isWornSlot(line.details.slot) && handsOf(line) > 1 ? 'both hands' : '', row?.inUse ? 'in use' : ''],
      total: row?.weight ?? 0,
      holds: bags.find((b) => b.container.id === line.id)?.holds ?? null,
      useThese: row?.fires && may ? { icon: 'striking-arrows', word: 'Use these', name: `Use these ${shownName(line.name)}`, onAct: () => fireThese(row.fires!) } : null,
      thingRules,
      setting,
      towns,
      follow: setNext,
    };
  };

  const openThing = (id: string | null) => {
    setAlone(false);
    setOpen(id);
  };
  const things = (shown: InventoryLine[], sheetOnly?: string): ReactNode => (
    <CarrierItems
      placeRow={factsOf}
      {...(sheetOnly ? { sheetOnly, sheetAlone: true } : {})}
      lines={newFirst(shown, newLines)}
      carrier={mine}
      allLines={lines.filter((l) => l.approval !== 'pending')}
      equip={stored?.equip}
      mode={mode}
      rules={rules}
      user={user}
      campaign={campaign}
      others={living(pack.carriers).filter((c) => c !== mine)}
      open={alone && sheetOnly !== open ? null : open}
      setOpen={openThing}
      busy={busy}
      run={change}
      db={db}
      items={setting.items}
      charges={setting.charges}
      rechargeDefault={pack.rechargeDefault}
      onNote={(text) => blocked.explain(text, '', tappedButton())}
      hidden={pack.hidden}
      packs={setting.packs}
      setting={setting}
      // For the pop-up (#1875): a weapon's rolls, a thing's own act, the light that burns.
      atHand
      light={light}
      weaponLine={weaponLine}
      weaponRolls={weaponRolls}
      newLines={newLines}
      rowStart={(line) =>
        may && line.approval !== 'pending' ? (
          <PinStar pinned={line.pinned} name={shownName(line.name)} className={glowClass('pack__pin', line.id)} onToggle={() => togglePin(line)} />
        ) : null
      }
    />
  );
  const rowsOf = (rows: readonly PackTabRow[]) => things(rows.map((r) => r.line));
  const aloneLine = alone ? lines.find((l) => l.id === open) : undefined;

  const nameOf = (p: PackPlace) => {
    if (p.kind === 'worn') return 'Worn and in hand';
    if (p.kind === 'loose') return 'Carried loose';
    if (p.kind === 'gear') return 'Gear';
    const category = p.category ?? HIDDEN_TYPE;
    // A type hidden from who looks is headed by a plain word (hard rule 5).
    if (category === HIDDEN_TYPE) return OTHER_THINGS;
    return setting.itemCategories.get(category)?.name ?? `${category.charAt(0).toUpperCase()}${category.slice(1).replace(/[-_]+/g, ' ')}`;
  };

  return (
    // Every pop-up here is a Sheet: it rises from the foot on a phone.
    <SheetScope.Provider value>
      <OverLimitScope.Provider value={overLimit}>
        <ErrorToast message={problem} />
        {blocked.sheet}
        {above?.(pack.carriers)}
        {stashOpen && stash && (
          <PartyStash db={db} user={user} campaign={campaign} stash={stash} taker={mine} has={coin.coins} pack={pack} left={left} stored={stored} onClose={() => onStash(false)} onChanged={coinChanged} />
        )}
        {/* One block, so the row keeps its own 12 px to the places. */}
        <div>
          <PackTopRow
            db={db}
            user={user}
            campaign={campaign}
            mine={mine}
            pack={pack}
            left={left}
            coin={coin}
            coinNew={finds.some((e) => e.kind === 'coin' && e.takenBack === null)}
            onPlayer={onPlayer}
            onStash={() => onStash(true)}
            onThing={(line) => {
              setOpen(line.id);
              // A bag's own pop-up is always drawn.
              setAlone(!bags.some((b) => b.container.id === line.id));
            }}
            onAdded={() => {
              setOpen(null);
              window.scrollTo?.({ top: 0 });
            }}
            onChanged={onChanged}
          />
          {/* Its row draws nothing, and takes no room on the page. */}
          {aloneLine && <div className="visually-hidden">{things([aloneLine], aloneLine.id)}</div>}
          <div className="pack-page" ref={place}>
            <h1 className="visually-hidden">{possessive(mine.name)} pack</h1>
            <div className="pack-page__column">
              {places.map((p) => (
                <PackPlaceTile key={`${p.kind}:${p.category ?? ''}`} name={nameOf(p)} weight={p.weight} word={word} apart={p.kind === 'other'}>
                  {p.rows.length > 0 ? rowsOf(p.rows) : null}
                </PackPlaceTile>
              ))}
            </div>
            {bags.length > 0 && (
              <div className="pack-page__column">
                {bags.map(({ container, rows, holds, weight }) => (
                  <div key={container.id}>
                    <PackBagTile id={container.id} name={shownName(container.name)} holds={holds} weight={weight} word={word} onOpen={() => openThing(container.id)}>
                      {rows.length > 0 && rowsOf(rows)}
                    </PackBagTile>
                    {/* The bag's own pop-up, which no row draws. */}
                    {things([container], container.id)}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </OverLimitScope.Provider>
    </SheetScope.Provider>
  );
}
