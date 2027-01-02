// The Pack page's top row (docs/specs/pack-tab.md, PKT4; #1874; page 100, 100-P1, P2, P29, G1, Q2, Q29, H1): the portrait
// (a tap opens the Player tab), Load, Purse, Stash, Equipment and Add item, the page's one accent.
//   - Equipment opens Rules and Lists under the row. A phone has Add item under the row, after those two.
//   - Load opens LoadSheet (#1885), and by armour or with two bands the built levels; Purse the Purse (#1880); Add item its
//     own pop-up (PackAdd.tsx, #1883), whose Make opens the custom item's form (#1884). Stash opens the Party Stash (#1881).
// The GM's own acts stand here too, outside the GM's view of a character: the charges to roll after Add item, and the
// treasure switch, on the levels' pop-up.
import { useContext, useEffect, useState } from 'react';
import { isGm, runCommand, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { undoLatest } from '../../core/undo.ts';
import { coinsOf } from '../../modules/characters/startingGear.ts';
import { chargesOf } from '../../modules/inventory/charges.ts';
import { coinParts, denominationsOf, metalHeld, NO_COIN } from '../../modules/inventory/coinWords.ts';
import type { CarriedLoad, EncumbranceRules } from '../../modules/inventory/encumbrance.ts';
import { living, mayChangeCarrier, takeBackItem, type InventoryLine, type NamedCarrier } from '../../modules/inventory/inventory.ts';
import { countWords } from '../../modules/inventory/packView.ts';
import { coinKey } from '../../modules/inventory/purse.ts';
import { nextTreasureSwitch, setCarryingTreasure } from '../../modules/inventory/treasureSwitch.ts';
import { entryByRef } from '../../modules/library/stack.ts';
import { Icon } from '../../ui/icons.tsx';
import { OpenTiles } from '../../ui/OpenTiles.tsx';
import { LoadBar, SyncTag, ValueReturn } from '../../ui/parts.tsx';
import { RaisedTile, RaisedTiles } from '../../ui/RaisedTile.tsx';
import { useTabRef, useTabShown, useTabState } from '../../ui/tabShown.ts';
import { useToast } from '../../ui/ToastHost.tsx';
import type { OpenCampaign } from '../Campaigns.tsx';
import { CustomItem } from '../CustomItem.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';
import { ChargesDialog } from '../ChargesDialog.tsx';
import { EquipmentLists, EquipmentRules } from '../EquipmentSheets.tsx';
import { barBands, BurdenSheet, loadTileWords } from '../LoadSummary.tsx';
import { tierWords } from '../packHelpers.ts';
import { NewTag } from '../PackParts.tsx';
import type { useLeftPack } from '../playerPage/useLeftPack.tsx';
import { useSeesAsGm } from '../playerView.ts';
import { Portrait } from '../Portrait.tsx';
import { purchaseToast } from '../purchaseToast.ts';
import { PursePopUp } from '../PursePopUp.tsx';
import { registry } from '../services.ts';
import { AtOnce, useTapState } from '../tapShown.tsx';
import { undoAnswered, whyNotUndone } from '../undoWords.ts';
import { usePhone } from '../useWide.ts';
import { hasLoadSheet, LoadSheet } from './LoadSheet.tsx';
import { PackAdd } from './PackAdd.tsx';
import { useDropOne } from './useDropOne.tsx';
import type { PackCoin } from './usePackCoin.tsx';
import './PackTopRow.css';

type LeftPack = ReturnType<typeof useLeftPack>;

/** Load: the level, one line under it and the bar. Past the limit the app's own words, never the pack's (pkb-26, pkb-34). */
function PackLoadTile({ load, rules, onOpen }: { load: Exclude<CarriedLoad, { mode: 'none' }>; rules: EncumbranceRules; onOpen: () => void }) {
  const said = loadTileWords(load, rules);
  const level = load.over ? 'Overburdened' : said.words;
  const line = load.over ? `${said.line}. Cannot move!` : said.line;
  const bar = said.bar ?? (load.mode === 'slot' && !load.bands ? barBands(load, rules) : null);
  return (
    <button type="button" className={load.over ? 'tile-surface pack-load pack-load--over' : 'tile-surface pack-load'} aria-haspopup="dialog" aria-label={`Load: ${[level, line].filter(Boolean).join(', ')}`} onClick={onOpen}>
      {/* A setting whose levels have no name: the figures stand in the name's place. */}
      <span className="pack-load__level">{level || line}</span>
      {level && <span className="pack-load__line">{line}</span>}
      {bar && <LoadBar load={load.load} limits={bar.limits} over={load.over} />}
    </button>
  );
}

/** How slow a level is, 0 the lightest: the note is in the warning colour only when the load got slower. */
function slowness(load: CarriedLoad, rules: EncumbranceRules): number {
  if (load.mode === 'none') return 0;
  if (load.mode === 'armour') return load.over ? 2 : load.carriesTreasure ? 1 : 0;
  const tiers = (load.mode === 'coin' ? rules.coin : rules.slot)?.tiers ?? [];
  return load.over ? tiers.length : tiers.findIndex((t) => t.label === load.tier?.label);
}

/** "Wren is now Laden", for six seconds after the level changes, to the character's own player. */
function useLevelNote({ name, load, rules, on }: { name: string; load: CarriedLoad; rules: EncumbranceRules; on: boolean }) {
  const shown = useTabShown();
  const lastRef = useTabRef<{ level: string; slow: number } | null>(null);
  const [note, setNote] = useTabState<{ text: string; slower: boolean } | null>(null);
  const level = load.mode !== 'none' && load.over ? 'Overburdened' : tierWords(load);
  const slow = slowness(load, rules);
  useEffect(() => {
    if (!on || !shown) return;
    const was = lastRef.current;
    lastRef.current = { level, slow };
    if (was && was.level !== level && level) setNote({ text: `${name} is now ${level}`, slower: slow > was.slow });
  }, [on, shown, lastRef, level, slow, name, setNote]);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 6000);
    return () => clearTimeout(timer);
  }, [note, setNote]);
  return note;
}

export function PackTopRow({
  db,
  user,
  campaign,
  mine,
  pack,
  left,
  coin,
  coinNew,
  onPlayer,
  onStash,
  onThing,
  onAdded,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  mine: NamedCarrier;
  pack: NonNullable<LeftPack['pack']>;
  left: LeftPack;
  coin: PackCoin;
  /** Coin came since the last Got it (K20b). */
  coinNew: boolean;
  onPlayer: (name: string) => void;
  onStash: () => void;
  /** A thing's row on Load: its own pop-up. */
  onThing: (line: InventoryLine) => void;
  /** A thing was added and the sheet has shut. */
  onAdded: () => void;
  onChanged: (() => void) | undefined;
}) {
  const phone = usePhone();
  const show = useToast();
  // What the GM sees and does as the GM, not in the GM's view of a character (pg32-3, pg32-4).
  const asGm = useSeesAsGm(user, campaign.id);
  const [equipment, setEquipment] = useTabState(false);
  const [sheet, setSheet] = useTabState<'load' | 'purse' | 'rules' | 'lists' | 'add' | null>(null);
  /** The name the custom item's form is open with; null: shut. */
  const [making, setMaking] = useTabState<string | null>(null);
  const [askCharges, setAskCharges] = useState<InventoryLine | null>(null);
  const atOnce = useContext(AtOnce);
  const actorId = mine.actorId ?? '';
  const coinTap = useTapState(atOnce?.db ?? null, campaign.id, [coinKey(actorId)]);

  const { setting, mode } = pack;
  const rules = setting.encumbrance;
  const load = left.loadOf(actorId, coin.coins);
  const own = mine.ownerUserId === user.id;
  const note = useLevelNote({ name: mine.name, load, rules, on: own && left.settled });
  const lines = pack.lines.filter((l) => l.actorId === actorId);
  const others = living(pack.carriers).filter((c) => c !== mine);
  const gmsPurse = isGm(user, campaign.id) && !own;
  const denominations = denominationsOf(setting.rulesSets);
  const { coins } = coin;
  // The largest coin first (the spec); a coin that the setting does not list comes last.
  const largest = coinsOf(setting.rulesSets).map((c) => c.key);
  const [most, ...rest] = coinParts([...denominations].sort((a, b) => largest.indexOf(a.key) - largest.indexOf(b.key)), coins);
  const metal = metalHeld(denominations, coins);
  const purse = (own || gmsPurse) && coins !== null && (denominations.length > 0 || most !== undefined);
  const stash = pack.carriers.find((c) => c.locationId !== null);
  const close = () => setSheet(null);
  const stopMaking = () => setMaking(null);
  /** Handed out by the GM with its charges not set yet: ask for them now. */
  const askIfCharged = (added: InventoryLine) => {
    if (asGm && chargesOf(added, setting.charges) && added.chargesLeft === null) setAskCharges(added);
  };
  const loadThings = left.loadThingsOf(actorId, coin.coins);
  const dropOne = useDropOne({ db, user, campaignId: campaign.id, carrier: mine, run: left.run });

  const flipTreasure = () => {
    if (load.mode !== 'armour') return;
    const on = nextTreasureSwitch(load.treasureSuggested ?? load.carriesTreasure, pack.treasure.get(actorId) ?? null);
    void left.run(() => runCommand(registry, db, user, setCarryingTreasure, { carrier: mine, on }));
  };
  const coinMoved = () => {
    coin.readAgain();
    onChanged?.();
  };
  /** A toast's Undo of the add, on the row it answered (#711). */
  const undoAdd = async (on: Parameters<typeof undoAnswered>[1]) => {
    const notUndone = whyNotUndone(await undoAnswered((row) => undoLatest(registry, db, user, campaign.id, 'inventory.add', row), on));
    left.readAgain();
    onChanged?.();
    if (notUndone) show({ text: notUndone, error: true });
  };

  /** A new thing's way back (#2229): an add that made a line has no Undo in the log, so the line is taken away again. */
  const takeBack = async (added: InventoryLine) => {
    const gone = await runCommand(registry, db, user, takeBackItem, { line: { id: added.id, carrier: mine, version: added.version }, qty: added.qty, of: added.qty });
    left.readAgain();
    onChanged?.();
    if (!gone.ok) show({ text: gone.message, error: true });
  };

  const addTile = mayChangeCarrier(user, mine) && <RaisedTile look="accent" beside={phone} icon={<Icon name="plus" />} word="Add item" onClick={() => setSheet('add')} />;
  const count = [purse, stash, true, addTile && !phone].filter(Boolean).length as 2 | 3 | 4;

  return (
    <>
      <div className="pack-top">
        <div className="pack-top__lead">
          <button type="button" className="pack-top__portrait" aria-label={`${mine.name}, open the Player tab`} onClick={() => onPlayer(mine.name)}>
            <Portrait db={db} campaignId={campaign.id} assetId={mine.portraitAssetId ?? null} name={mine.name} size="head" />
          </button>
          {load.mode !== 'none' && <PackLoadTile load={load} rules={rules} onOpen={() => setSheet('load')} />}
        </div>
        <RaisedTiles columns={count}>
          {purse && (
            <RaisedTile
              tone={metal ? `coin-${metal}` : 'muted'}
              icon={<Icon name="two-coins" />}
              word={<ValueReturn at={coinTap.returnedAt}>{most ?? NO_COIN}</ValueReturn>}
              line={
                (rest.length > 0 || coinNew || coinTap.waiting) && (
                  <>
                    {rest.join(', ')}
                    {coinNew && <NewTag />}
                    {coinTap.waiting && <SyncTag waiting />}
                  </>
                )
              }
              name={`Purse: ${[most ?? NO_COIN, ...rest].join(', ')}${coinNew ? ', new' : ''}${coinTap.waiting ? ', waiting' : ''}`}
              onClick={() => setSheet('purse')}
            />
          )}
          {stash && <RaisedTile tone="goods" icon={<Icon name="open-chest" />} word="Stash" name="Party Stash" onClick={onStash} />}
          <RaisedTile tone="rules" icon={<Icon name="open-book-full" />} word="Equipment" open={equipment} onClick={() => setEquipment(!equipment)} />
          {!phone && addTile}
        </RaisedTiles>
        {equipment && (
          <OpenTiles label="Equipment" columns={2}>
            <RaisedTile icon={<Icon name="scroll-unfurled" />} tone="rules" word="Rules" onClick={() => setSheet('rules')} />
            <RaisedTile icon={<Icon name="spell-book" />} tone="rules" word="Lists" onClick={() => setSheet('lists')} />
          </OpenTiles>
        )}
        {phone && addTile}
      </div>
      {/* Its place stays in the page, so a screen reader hears the words as they come. */}
      <div role="status" className="pack-top__note">
        {note && <p className={note.slower ? 'pack__banner pack__banner--warn' : 'pack__banner'}>{note.text}</p>}
      </div>

      {sheet === 'load' && hasLoadSheet(load) && loadThings && (
        <LoadSheet
          load={load}
          rules={rules}
          things={loadThings}
          setting={setting}
          gm={asGm}
          acts={{
            onThing: (line) => {
              close();
              onThing(line);
            },
            onPurse: purse ? () => setSheet('purse') : null,
            onDrop: mayChangeCarrier(user, mine) ? dropOne : null,
          }}
          onClose={close}
        />
      )}
      {sheet === 'load' && load.mode !== 'none' && !hasLoadSheet(load) && (
        <BurdenSheet
          load={load}
          rules={rules}
          from={setting.encumbranceFrom}
          {...(load.mode === 'armour' ? { treasure: { gmSwitch: pack.treasure.get(actorId) ?? null, onSwitch: asGm ? flipTreasure : null } } : {})}
          switchHere
          onClose={close}
        />
      )}
      {sheet === 'purse' && coins && (
        <PursePopUp db={db} user={user} carrier={mine} recipients={others} denominations={denominations} coins={coins} gm={gmsPurse} onClose={close} onChanged={coinMoved} />
      )}
      {sheet === 'rules' && <EquipmentRules setting={setting} gm={asGm} onClose={close} />}
      {sheet === 'lists' && <EquipmentLists setting={setting} gm={asGm} lines={lines} onClose={close} />}
      {sheet === 'add' && (
        <PackAdd
          db={db}
          user={user}
          campaign={campaign}
          carrier={mine}
          setting={setting}
          mode={mode}
          lines={lines}
          onClose={close}
          onCustom={(name) => {
            close();
            setMaking(name);
          }}
          onChanged={() => {
            left.readAgain();
            onChanged?.();
          }}
          onAdded={askIfCharged}
        />
      )}
      {making !== null && (
        <CustomItem
          name={making}
          db={db}
          user={user}
          campaign={campaign}
          carrier={mine}
          setting={setting}
          mode={mode}
          lines={lines}
          onClose={stopMaking}
          onAdded={(_bought, added, made) => {
            forgetCampaignSetting(campaign.id);
            left.readAgain();
            onChanged?.();
            stopMaking();
            onAdded();
            // What was added, and Undo (K7; B25), the GM's too (#2229).
            show(
              purchaseToast({
                who: mine.name,
                what: countWords(added, made.qty),
                cost: '',
                denominations,
                coins: null,
                onSpend: () => undefined,
                onUndo: made.stopped?.undo ?? (() => void (made.joined ? undoAdd(made.on) : takeBack(added))),
                stopped: made.stopped?.short,
              }),
            );
            askIfCharged(added);
          }}
        />
      )}
      {askCharges && (
        <ChargesDialog
          line={askCharges}
          entry={entryByRef(setting.items.filter((e) => e.packId === askCharges.sourcePackId), 'item', askCharges.sourceEntryId) ?? null}
          rules={setting.charges}
          campaignId={campaign.id}
          busy={left.busy}
          onDone={() => setAskCharges(null)}
          run={left.run}
          db={db}
          user={user}
          carrier={mine}
        />
      )}
    </>
  );
}
