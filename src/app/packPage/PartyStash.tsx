// The Party Stash (docs/specs/pack-tab.md, PKT9; #1881; page 100, 100-P16 to P19, Q16 to Q19, approved 2026-12-22): one
// pop-up over the Pack page. The coin first, the loose things, then a box for each container; a plus on each row takes one
// for the page's character (`useStashTakes`), and Divide stands at the foot. A tap on a row, the coin's plus and Divide
// each open their own pop-up in this one's place, and their ✕ comes back here. The GM's own stash has no taker: no plus,
// and a thing's pop-up has Give alone. Offline, "As last seen" stands at the ✕'s left (#2687; page 108, 108-2).
import { useState } from 'react';
import { isGm, type CurrentUser } from '../../core/commands.ts';
import { mayBeOld } from '../../core/comingBack.ts';
import type { Db } from '../../core/supabase.ts';
import { coinLine, denominationsOf, metalHeld } from '../../modules/inventory/coinWords.ts';
import { living, type InventoryLine, type NamedCarrier } from '../../modules/inventory/inventory.ts';
import { markerOf, shownName, typeHidden } from '../../modules/inventory/packView.ts';
import type { Coins } from '../../modules/inventory/purse.ts';
import { stashPlaces } from '../../modules/inventory/stashPlaces.ts';
import { TAKE_OFFLINE_TITLE, TAKE_OFFLINE_WHY } from '../../modules/inventory/stashTake.ts';
import { entryByRef } from '../../modules/library/stack.ts';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { useOnline } from '../../ui/creation.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Icon } from '../../ui/icons.tsx';
import { tappedButton } from '../../ui/onScreen.ts';
import { Spark, StackedButton, WarningLine } from '../../ui/parts.tsx';
import { ThingRow } from '../../ui/ThingRow.tsx';
import type { OpenCampaign } from '../Campaigns.tsx';
import { CarrierItems } from '../CarrierItems.tsx';
import { mayHaveTowns } from '../innWaits.ts';
import { itemKindIcon } from '../itemKindIcon.ts';
import type { Run } from '../packHelpers.ts';
import type { StoredPack } from '../storedPack.ts';
import type { useLeftPack } from '../playerPage/useLeftPack.tsx';
import { usePlayerView } from '../playerView.ts';
import { thingRulesOf } from '../thingRules.ts';
import { usePackReadAt } from '../useCampaignStore.ts';
import { DivideStash } from './DivideStash.tsx';
import { PackBagTile } from './PackPlace.tsx';
import { StashCoin } from './StashCoin.tsx';
import { useStashCoin } from './useStashCoin.tsx';
import { useStashTakes } from './useStashTakes.tsx';
import './PartyStash.css';

type LeftPack = ReturnType<typeof useLeftPack>;

/** What stands in the list's place: the coin's boxes, Divide, or a thing's pop-up by its line. */
type Over = { on: 'coin' | 'divide' } | { on: 'thing'; id: string } | null;

function Plus({ name, onTake }: { name: string; onTake: () => void }) {
  return (
    <button type="button" className="party-stash__plus" aria-label={name} onClick={onTake}>
      <Icon name="plus" size={24} />
    </button>
  );
}

export function PartyStash({
  db,
  user,
  campaign,
  stash,
  taker,
  has = null,
  pack,
  left,
  stored,
  onClose,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  stash: NamedCarrier;
  /** The character of the page; null in the GM's own stash. */
  taker: NamedCarrier | null;
  /** The taker's coin, for their load and "You have 30"; null when it couldn't be read. */
  has?: Coins | null;
  pack: NonNullable<LeftPack['pack']>;
  left: LeftPack;
  stored: StoredPack | null | undefined;
  onClose: () => void;
  onChanged?: (() => void) | undefined;
}) {
  const [over, setOver] = useState<Over>(null);
  const online = useOnline();
  const blocked = useBlockedSheet();
  const locationId = stash.locationId ?? '';
  const coin = useStashCoin({ db, campaignId: campaign.id, locationId, stored });
  const storeReadAt = usePackReadAt(db, stored === undefined ? null : user.id, campaign.id);
  // Offline, and after that until the things and the coin were both read again (#2687). `online` draws it anew.
  const lastSeen = mayBeOld(Math.min(storeReadAt, pack.readAt, coin.readAt));
  const changed = () => {
    left.readAgain();
    onChanged?.();
  };
  const takes = useStashTakes({
    db,
    user,
    campaignId: campaign.id,
    stash,
    taker,
    lines: pack.lines,
    loadWith: (lines) => left.loadOf(taker?.actorId ?? '', has, lines),
    onChanged: changed,
  });

  const { setting, mode } = pack;
  const rules = setting.encumbrance;
  const word = mode === 'slot' ? (rules.slot?.unit?.many ?? 'slots') : 'weight';
  // The GM's view of a character reads as the player does: a hidden type shows no icon of its own (hard rule 5).
  const inView = usePlayerView() !== null;
  const gm = isGm(user, campaign.id) && !inView;
  const places = stashPlaces({ lines: takes.lines, locationId, mode, rules });
  const rows = [...places.loose, ...places.bags.flatMap((b) => b.rows)];
  const denominations = denominationsOf(setting.rulesSets);
  const coins = coin.coins && Object.values(coin.coins).some((n) => n > 0) ? coin.coins : null;
  const empty = !coins && !coin.failed && rows.length === 0 && places.bags.length === 0;
  const toList = () => setOver(null);

  /** What waits goes first, so the pop-up opens on what is left. */
  const open = (next: Over) => {
    takes.flush();
    setOver(next);
  };
  /** Taking needs the party's latest: offline, a tap says why it waits. */
  const whenOnline = (act: () => void) => (online ? act() : blocked.explain(TAKE_OFFLINE_TITLE, TAKE_OFFLINE_WHY, tappedButton()));

  const rowOf = ({ line }: { line: InventoryLine }) => {
    // The GM reads the true name, as on the page; its player the face (K22e).
    const truth = gm && line.identified === false ? entryByRef(setting.items.filter((e) => e.packId === line.sourcePackId), 'item', line.sourceEntryId) : null;
    const name = shownName(truth?.name ?? line.name);
    const icon = itemKindIcon(line, { rules, typeHidden: typeHidden(line, gm) });
    return (
      <li key={line.id}>
        <ThingRow
          star={false}
          icon={icon}
          tone={icon === 'crystal-wand' ? 'magic' : 'quiet'}
          name={
            <>
              {markerOf(line, rules, { gm }) === 'magic' && <Spark />}
              {name}
            </>
          }
          count={line.qty > 1 ? line.qty : null}
          line={(line.conditions ?? []).map((c) => c.name).join(', ')}
          onOpen={() => open({ on: 'thing', id: line.id })}
          end={taker && <Plus name={line.qty > 1 ? `Take one: ${name}` : `Take ${name}`} onTake={() => whenOnline(() => takes.takeOne(line))} />}
        />
      </li>
    );
  };

  // A thing that left the stash while its pop-up is open (taken here, or by another): the list again.
  // Set while rendering on purpose, as React advises for a component's own state; the lint refuses the same in an effect.
  const shown = over?.on === 'thing' ? [...rows.map((r) => r.line), ...places.bags.map((b) => b.container)].find((l) => l.id === over.id) : undefined;
  if (over?.on === 'thing' && !shown) toList();

  if (over?.on === 'coin' && taker && coin.coins) {
    return (
      <StashCoin
        db={db}
        user={user}
        stash={stash}
        taker={taker}
        denominations={denominations}
        coins={coin.coins}
        has={has}
        onClose={toList}
        onChanged={() => {
          coin.readAgain();
          changed();
        }}
      />
    );
  }
  if (over?.on === 'divide') {
    return (
      <DivideStash
        db={db}
        user={user}
        campaignId={campaign.id}
        stash={stash}
        lines={[...rows.map((r) => r.line), ...places.bags.map((b) => b.container)]}
        setting={setting}
        onClose={toList}
        onDivided={() => {
          coin.readAgain();
          changed();
        }}
      />
    );
  }
  if (shown) {
    const change: Run = async (write, close) => {
      const done = await left.run(write);
      if (done && close) toList();
      return done;
    };
    const fact = [...rows, ...places.bags.map((b) => ({ line: b.container, weight: b.weight }))].find((r) => r.line.id === shown.id);
    return (
      <>
        {/* Its pop-up alone, which stands over the page: the empty group draws nothing here. */}
        <div hidden>
          <CarrierItems
            placeRow={() => ({
              weight: null,
              weightWord: word,
              states: [],
              total: fact?.weight ?? 0,
              holds: places.bags.find((b) => b.container.id === shown.id)?.holds ?? null,
              useThese: null,
              // Its conditions are read here, never changed: no Alter condition and no way back in the stash.
              thingRules: thingRulesOf(setting),
              setting,
              towns: mayHaveTowns(setting),
              follow: () => undefined,
              stash: {
                onTake: taker
                  ? (qty) =>
                      whenOnline(() => {
                        takes.takeMany(shown, qty);
                        toList();
                      })
                  : null,
              },
            })}
            sheetOnly={shown.id}
            sheetAlone
            lines={[shown]}
            carrier={stash}
            allLines={takes.lines.filter((l) => l.locationId === locationId)}
            mode={mode}
            rules={rules}
            user={user}
            campaign={campaign}
            others={living(pack.carriers).filter((c) => c.locationId !== stash.locationId)}
            open={shown.id}
            setOpen={toList}
            busy={left.busy}
            run={change}
            db={db}
            items={setting.items}
            charges={setting.charges}
            rechargeDefault={pack.rechargeDefault}
            onNote={(text) => blocked.explain(text, '', tappedButton())}
            hidden={pack.hidden}
            packs={setting.packs}
            setting={setting}
          />
        </div>
        {blocked.sheet}
      </>
    );
  }

  const coinWords = coins && coinLine(denominations, coins);
  const metal = metalHeld(denominations, coins);
  const coinTone = metal ? (`coin-${metal}` as const) : 'quiet';
  return (
    <Dialog label="Party Stash" firstRow={lastSeen ? <p role="status" className="party-stash__last-seen">As last seen</p> : null} wide onClose={onClose}>
      {/* On a phone a take's toast stands over the pop-up, not on its rows. */}
      <div className="party-stash" data-toast-above>
        {(coins || coin.failed || places.loose.length > 0 || empty) && (
          <section className="tile-surface pack-place" aria-label="Loose in the stash">
            {coin.failed && !coins && (
              <p className="party-stash__none">
                <WarningLine>The stash’s coin couldn’t be read.</WarningLine>
              </p>
            )}
            {empty ? (
              <p className="party-stash__none">Nothing in the stash. Give sends a thing here.</p>
            ) : (
              <ul className="party-stash__rows">
                {coinWords && (
                  <li>
                    {taker ? (
                      <ThingRow star={false} icon="two-coins" tone={coinTone} name={coinWords} onOpen={() => open({ on: 'coin' })} end={<Plus name="Take coin" onTake={() => open({ on: 'coin' })} />} />
                    ) : (
                      <ThingRow icon="two-coins" tone={coinTone} name={coinWords} star={false} />
                    )}
                  </li>
                )}
                {places.loose.map(rowOf)}
              </ul>
            )}
          </section>
        )}
        {places.bags.map(({ container, rows: inIt, holds, weight }) => (
          <PackBagTile key={container.id} id={container.id} name={shownName(container.name)} holds={holds} weight={weight} word={word} onOpen={() => open({ on: 'thing', id: container.id })}>
            {inIt.length > 0 && <ul className="party-stash__rows">{inIt.map(rowOf)}</ul>}
          </PackBagTile>
        ))}
      </div>
      <div className="dialog__actions">
        <StackedButton variant="primary" icon="three-friends" label="Divide" onClick={() => open({ on: 'divide' })} />
      </div>
      {blocked.sheet}
    </Dialog>
  );
}
