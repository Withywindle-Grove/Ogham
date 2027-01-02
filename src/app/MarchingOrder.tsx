// Marching order on Scene (SB12, #1656; docs/06 "Marching order"; page 97, frames G1, P1 and H1, approved 2026-12-21): the
// party in one file on an arrow, the front at the right, for the GM and the players alike. Each marcher is a party
// circle (PartyCircle.tsx); a player's own has the accent ring. No title to see, no ranks, no words: the circle's label says
// the name, the light, the hit points and the statuses to a screen reader, only what this viewer may see. A file too
// long for the card shrinks its circles to 44 px, then goes on in a second line under the first.
// Who is hurt (#1284; 137-1): a red skull on a circle that is down, a drop at half of the hit points or less, only where
// this viewer sees those hit points. They are hidden while a circle is dragged, and a bar shows where it lands (137-2).
// Dragging a circle moves it: at once for the GM; after a hold for a player, so the page can still be scrolled (a mouse
// drags at once for both). Without a drag: "Edit marching order", a list with up and down (MarchingOrderList.tsx), whose
// button here shows only with the keyboard's focus and to a screen reader; on the players' Scene it is the ⋯ menu's one
// item instead (#1683; 97-P3), put in the top row (`menuPlace`).
// A tap: a player's own circle opens their Player tab, and the GM's tap opens the character's (`openTab`; gms-2, SB25);
// any other opens its summary (SB17, #1692). On the GM's own Scene a circle with no Player tab (a hireling's) opens the
// overview: it holds the GM's + Status.
// Every move is shown at once and logged, its Undo in the log (92-7); one made from an old copy is refused, said, and the
// latest shown. Per party group (DG14): one group's order (`group`; 1 is the party), with only its characters; in a split
// party a player's own group has one line naming who is elsewhere, never where (`ownGroup`; PL6).
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { isGm, runCommand, type CurrentUser } from '../core/commands.ts';
import { arrange, moveRow, type Rows } from '../core/marchingRows.ts';
import type { Db } from '../core/supabase.ts';
import { bonusHpNow, downAtOf, HURT_WORDS, hurtOf } from '../modules/characters/hp.ts';
import { leftWords, lightState, loadClockNow, loadLights, secondsLeft, unitOf, type CharacterLight } from '../modules/expedition/lightPlay.ts';
import {
  loadMarchers,
  loadMarchingOrders,
  marchingKey,
  playersReorderOf,
  playersSeeHpOf,
  setMarchingOrder,
  whyNot,
  type Marcher,
  type MarchingOrder as Order,
  type MarchingTarget,
} from '../modules/expedition/marchingPlay.ts';
import { loadGroupMembers } from '../modules/expedition/groupPlay.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { groupName, groupOf, type GroupOf } from '../core/partyGroups.ts';
import { MenuItem, MenuItems, MoreMenu } from '../ui/MoreMenu.tsx';
import { SkeletonRows, StackedButton, SyncTag, ValueReturn } from '../ui/parts.tsx';
import { useTapState } from './tapShown.tsx';
import { SortableList } from '../ui/SortableList.tsx';
import { usePartRefusal } from './refusal.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { useLogVersion, useVersionOf } from './campaignLog.tsx';
import { useGmSettings } from './gmSettings.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { CharacterOverview } from './CharacterOverview.tsx';
import { CharacterSummary } from './CharacterSummary.tsx';
import { MarchingOrderList } from './MarchingOrderList.tsx';
import { PartyCircle, type CircleLight } from './PartyCircle.tsx';
import { CallerBanner } from './CallerBanner.tsx';
import { changeCaller } from './callerChange.ts';
import { callerOf, circleInitials, elsewhereLine } from './partyCircles.ts';
import { statusWordsOf, useStatusBook } from './Statuses.tsx';
import { registry } from './services.ts';
import { useGmScene, usePlayersScene } from './useCampaignStore.ts';
import './MarchingOrder.css';

interface Loaded {
  orders: Order[];
  members: GroupOf;
  party: Marcher[];
  lights: CharacterLight[];
  now: number;
  settings: Record<string, unknown> | null;
}


export function MarchingOrder({
  db,
  user,
  campaign,
  group = 1,
  split = false,
  ownGroup = false,
  footer,
  dark = false,
  lightsWait = false,
  player,
  menuPlace = null,
  callerApart = false,
  openTab,
  onInvite,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** The party group whose order it shows (1: the party). */
  group?: number;
  /** The party has split: a line names the group. */
  split?: boolean;
  /**
   * A player seeing their own group alone in a split party (page 18, PL6; ap-10): one line names who is elsewhere,
   * never where, in place of the group's name.
   */
  ownGroup?: boolean;
  /** Under the tiles: the players' Rest button (B5). */
  footer?: ReactNode;
  /** The group is in darkness (05: the "in darkness" symbol): each circle's label says "no light" (SC-g6-2, ruled B 2026-11-03). */
  dark?: boolean;
  /** The GM's: the move's read is out, so the lights drawn may be a turn old: the "waiting" tag (#2357). */
  lightsWait?: boolean;
  /**
   * The GM's view as the player (C15f, pg32-3): whose order this is, so the tiles show what that player sees (hit points
   * by the player's rules, statuses as a player reads them). What the GM may do here stays his.
   */
  player?: string;
  /**
   * The players' Scene (97-P3): the place in the top row for its ⋯, which holds "Edit marching order" only. Null (the
   * GM's Scene; a top row with a ⋯ of its own): the button in the card, for the keyboard and a screen reader.
   */
  menuPlace?: HTMLElement | null;
  /**
   * The caller stands apart from the card (the GM's place page, pp93-1, GP4 #1388; the players' Scene): its tile
   * is the page's: no banner in the card.
   */
  callerApart?: boolean;
  /** What a tap on a marcher's circle opens in place of the overview: their Player tab, or null where this viewer has none to open. */
  openTab?: (marcher: Marcher) => (() => void) | null;
  /** The GM's: "Invite a player" under an empty order (#2381). */
  onInvite?: () => void;
}) {
  const blocked = useBlockedSheet();
  // Refusals and errors back while the tapped button stands: the pop-up from that button (92-8; #1342).
  const refusal = usePartRefusal();
  const logVersion = useLogVersion();
  const [ownLoaded, setLoaded] = useState<Loaded | null | 'error'>(null);
  const [setting, setSetting] = useState<CampaignSetting | null>(null);
  const [version, setVersion] = useState(0);
  // The rows as just moved on this device, shown at once while the move is saved.
  const [moving, setMoving] = useState<Rows | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [choosing, setChoosing] = useState(false);
  // Off the store: whether a move is being saved, and the newest one made meanwhile, sent when that one is answered.
  const sending = useRef(false);
  const queued = useRef<Rows | null>(null);
  // A player's own Scene reads the orders, the groups, the marchers, the lights and the clock from the campaign store
  // (perf P3c, #733); the campaign's settings stay outside (pa-9) and are read again with each answer of the store. The
  // GM, and his view as the player, keep their own reads (⚑ 17).
  const onStore = !isGm(user, campaign.id) && player === undefined;
  const fromStore = usePlayersScene(db, onStore ? user.id : null, campaign.id);
  const storeTime = onStore ? (fromStore.value?.time ?? null) : null;
  const storeShared = onStore ? (fromStore.value?.shared ?? null) : null;
  const storeEmpty = onStore && !fromStore.value && (fromStore.status === 'refused' || fromStore.failed);
  const storeRetry = fromStore.retry;
  // A move shown at once (DC8; page 71's states): the order's "waiting" tag after a second, and its fade when it went
  // back (review S1).
  const marchTap = useTapState(onStore ? db : null, campaign.id, [marchingKey(group)]);
  // The GM's own Scene (beside the full time strip, which reads his Scene's slice: ST3a, #1200): the status book reads
  // from the same slice as the strip's (ST3c, #1203), so both books read the statuses' truths (KG-5) in the same moment
  // and share one request. The store is shared: this asks for no read of its own.
  const gmOnStore = !onStore && player === undefined;
  const fromGm = useGmScene(db, gmOnStore ? user.id : null, campaign.id);
  const gmPlace = gmOnStore ? (fromGm.value?.place ?? null) : null;
  // The groups, the marchers, the lights and the clock come from that slice too (#2304). It holds no marching orders:
  // they are read here, again only after a line about one, and after a read of them that failed, with the next line.
  const gmTime = gmPlace?.time ?? null;
  const gmFailed = gmOnStore && !gmTime && (fromGm.status === 'refused' || fromGm.failed);
  const gmRetry = fromGm.retry;
  const gmSettings = useGmSettings(db, campaign.id, gmOnStore, version);
  const [gmOrders, setGmOrders] = useState<Loaded['orders'] | null | 'error'>(null);
  const orderLines = useVersionOf('marching');
  const ordersAgain = gmOrders === 'error' ? logVersion : 0;
  useEffect(() => {
    if (!gmOnStore) return;
    let current = true;
    void loadMarchingOrders(db, campaign.id).then((found) => current && setGmOrders(found));
    return () => {
      current = false;
    };
  }, [db, campaign.id, gmOnStore, orderLines, version, ordersAgain]);
  const gmLoaded = useMemo((): Loaded | null | 'error' => {
    if (gmFailed || gmOrders === 'error' || (gmSettings && !gmSettings.value)) return 'error';
    if (!gmTime || !gmOrders || !gmSettings?.value) return null;
    return { orders: gmOrders, members: gmTime.members, party: gmTime.marchers, lights: gmTime.lightRows ?? [], now: gmTime.scene.clock?.seconds ?? 0, settings: gmSettings.value };
  }, [gmFailed, gmOrders, gmTime, gmSettings]);
  /**
   * After this device's own change, and on Try again: read again at once (the store's read too, on the store). On the
   * GM's own Scene the slice is not read from here after a change: his Scene reads it after any command of this device
   * (onOwnWrite); Try again reads it.
   */
  const reread = () => {
    setVersion((v) => v + 1);
    if (onStore) storeRetry();
  };
  const ownKey = onStore ? 0 : logVersion + version;
  const statusStored = onStore ? storeTime : gmOnStore ? (gmPlace?.time ? { ...gmPlace.time, secrets: gmPlace.statusSecrets } : null) : undefined;
  const { book: statusBook } = useStatusBook(db, user, campaign.id, onStore ? version : gmOnStore ? 0 : logVersion + version, statusStored);

  // On the store, the settings are read beside it, again with each of its values, and the order is drawn from their
  // last read: a move shown at once draws at once (review S1 and S2 of the device copy loop). Keyed on the time, so the
  // whole answer that follows a small one of the same tick reads them no second time (#2318).
  const [settingsAside, setSettingsAside] = useState<Awaited<ReturnType<typeof loadCampaignSettings>> | undefined>(undefined);
  const sharedRead = storeShared !== null;
  useEffect(() => {
    if (!onStore || !storeTime || !sharedRead) return;
    let current = true;
    void loadCampaignSettings(db, campaign.id).then((found) => current && setSettingsAside(found));
    return () => {
      current = false;
    };
  }, [db, campaign.id, onStore, storeTime, sharedRead]);
  useEffect(() => {
    if (gmOnStore || (onStore && (!storeTime || !storeShared || settingsAside === undefined))) return;
    let current = true;
    void Promise.all([
      storeShared ? storeShared.marchingOrders : loadMarchingOrders(db, campaign.id),
      storeTime ? storeTime.members : loadGroupMembers(db, campaign.id),
      storeTime ? storeTime.marchers : loadMarchers(db, campaign.id),
      storeShared ? storeShared.lights : loadLights(db, campaign.id),
      storeTime ? (storeTime.scene.clock?.seconds ?? 0) : loadClockNow(db, campaign.id),
      onStore ? settingsAside : loadCampaignSettings(db, campaign.id),
    ]).then(([orders, members, party, lights, now, settings]) => {
      if (!current) return;
      if (orders === 'error' || !members || !party || !lights || now === null || !settings) return setLoaded('error');
      setLoaded({ orders, members, party, lights, now, settings });
    });
    return () => {
      current = false;
    };
  }, [db, campaign.id, ownKey, onStore, gmOnStore, storeTime, storeShared, settingsAside]);
  // A refused store read, or none answered before anything was read, is the error state (with Try again).
  const loaded = storeEmpty ? 'error' : gmOnStore ? gmLoaded : ownLoaded;

  useEffect(() => {
    let current = true;
    void loadCampaignSetting(db, user.id, campaign.id).then((found) => current && setSetting(found));
    return () => {
      current = false;
    };
  }, [db, user.id, campaign.id]);

  if (loaded === null) {
    return (
      <section className="marching" aria-label="Marching order">
        <SkeletonRows rows={3} label="Loading the marching order" />
      </section>
    );
  }
  if (loaded === 'error') {
    return (
      <section className="marching" aria-label="Marching order">
        <p className="marching__note" role="alert">
          Couldn't load the marching order. Check your connection and try again.
        </p>
        <StackedButton
          icon="refresh"
          label="Try again"
          onClick={() => {
            reread();
            if (gmOnStore) gmRetry();
          }}
        />
      </section>
    );
  }

  const { orders, members, lights, now, settings } = loaded;
  // Only this group's characters.
  const party = loaded.party.filter((m) => groupOf(members, m.id) === group);
  const order = orders.find((o) => o.group === group) ?? null;
  const gm = isGm(user, campaign.id);
  // In the GM's view the circles' labels and the overview read as the player's (C15f): hit points as that player sees them.
  const seesAsGm = gm && player === undefined;
  const target: MarchingTarget = { campaignId: campaign.id, group, playersReorder: playersReorderOf(settings) };
  const why = whyNot(user, target);
  const rows = moving ?? arrange(order?.rows ?? [], party.map((m) => m.id));
  // PL6: a player's own group alone needs no group name; one line says who is elsewhere (their names only).
  const elsewhere = split && ownGroup;
  const title = split && !elsewhere ? `Marching order: ${groupName(group)}` : 'Marching order';
  const titleId = `marching-title-${group}`;
  const othersLine = elsewhere ? elsewhereLine(loaded.party.filter((m) => groupOf(members, m.id) !== group).map((m) => m.name)) : null;
  const byId = new Map(party.map((m) => [m.id, m]));
  const nameOf = (id: string) => byId.get(id)?.name ?? 'someone';
  const units = campaignUnits(settings, setting?.rulesSets ?? []);
  const lightTypes = new Map((setting?.all ?? []).filter((e) => e.kind === 'lightType').map((e) => [e.packEntryId, e.data]));
  const seesHp = (m: Marcher) => seesAsGm || m.ownerUserId === (player ?? user.id) || playersSeeHpOf(settings);
  // The rules' own mark for down (#1284); none before the setting is read, or where no rules set names one.
  const downAt = downAtOf(setting?.rulesSets ?? []);

  // The caller (mc-76): the party's characters, no hirelings (a caller is a person); kept in the campaign's settings,
  // written by the GM through the settings' own command (the lead, 2026-11-14), with its Undo.
  const callers = loaded.party.filter((m) => m.kind === 'pc');
  const callerInitials = circleInitials(callers);
  const caller = callerOf(settings, callers.map((m) => m.id));
  async function chooseCaller(id: string | null) {
    setChoosing(false);
    // The caller picked again: nothing to write.
    if (id === caller) return;
    const failed = await changeCaller(db, user, campaign.id, caller, id);
    reread();
    // The banner shows the caller (92-7): no toast, its Undo in the log (#1342).
    if (failed) refusal.failed(failed);
  }

  /**
   * A move: shown at once and saved; the order shows it, so no toast, its Undo in the log (92-7; #1342). From an old
   * copy it's refused, said, and the latest shown.
   */
  async function move(next: Rows) {
    if (why) return refusal.refuse(why);
    // On the store a move is never held by the one before (review S1): it queues behind it there, shown at once.
    setMoving(next);
    if (!onStore && sending.current) {
      queued.current = next;
      return;
    }
    sending.current = true;
    let from = order;
    for (let rowsNow: Rows | null = next; rowsNow; ) {
      const sent: Rows = rowsNow;
      queued.current = null;
      const result = await runCommand(registry, db, user, setMarchingOrder, { target, order: from, rows: sent });
      if (!result.ok) {
        // What was queued on top of a refused move goes with it.
        const last: Rows = queued.current ?? sent;
        queued.current = null;
        setMoving((shown) => (shown === last ? null : shown));
        refusal.failed(result.message);
        break;
      }
      rowsNow = queued.current;
      if (!onStore) {
        // The order as answered, so the next move goes from it and nothing jumps back before the read below.
        const answered = result.value;
        from = answered;
        const withAnswer = (orders: Loaded['orders']) => [...orders.filter((o) => o.id !== answered.id), answered];
        if (gmOnStore) setGmOrders((was) => (was && was !== 'error' ? withAnswer(was) : was));
        else setLoaded((was) => (was && was !== 'error' ? { ...was, orders: withAnswer(was.orders) } : was));
      }
      // A later move made meanwhile stays shown.
      if (!rowsNow) setMoving((shown) => (shown === sent ? null : shown));
    }
    sending.current = false;
    reread();
  }

  const overview = open ? byId.get(open) : undefined;
  const items = rows.flat().map((id) => ({ key: id, label: nameOf(id) }));
  const initials = circleInitials(party);
  /** A lit light on a character, as the circle draws it; null when none is lit. */
  const lightOf = (id: string): (CircleLight & { words: string }) | null => {
    const light = lights.find((l) => l.actorId === id) ?? null;
    const state = lightState(light, now);
    if (!light || (state !== 'lit' && state !== 'low')) return null;
    const left = secondsLeft(light, now);
    const of = light.fullSeconds ?? light.burnSeconds;
    const data = light.typeId ? lightTypes.get(light.typeId) : undefined;
    const words = leftWords(left, data ? unitOf(data, units) : null);
    return { name: light.name, fraction: left === null || !of ? 1 : left / of, low: state === 'low', words };
  };
  /** Bonus hit points held now (pp-33, page 66 R4), none past an end on the clock. */
  const bonusOf = (marcher: Marcher | undefined) =>
    marcher?.bonusHp ? (bonusHpNow(marcher.bonusHp, statusBook && statusBook !== 'error' ? statusBook.now : null)?.amount ?? 0) : 0;
  /** What a marcher's circle and its row in the list show: the letters, the portrait, the light and whose it is. */
  const looksOf = (id: string) => ({
    name: nameOf(id),
    initials: initials.get(id) ?? '?',
    portraitAssetId: byId.get(id)?.portraitAssetId ?? null,
    light: lightOf(id),
    you: !seesAsGm && byId.get(id)?.kind === 'pc' && byId.get(id)?.ownerUserId === (player ?? user.id),
  });
  const cantMove = () => why && blocked.explain("Can't move them now", why);
  const edit = () => (why ? cantMove() : setEditing(true));
  const callerBanner = group === 1 && !callerApart && (
    <CallerBanner
      db={db}
      campaignId={campaign.id}
      people={callers.map((m) => ({ id: m.id, name: m.name, initials: callerInitials.get(m.id) ?? '?', portraitAssetId: m.portraitAssetId ?? null }))}
      caller={caller}
      open={choosing}
      onPress={() => (gm ? setChoosing((on) => !on) : blocked.explain("Can't change the caller", 'The GM chooses the caller in this campaign.'))}
      onClose={() => setChoosing(false)}
      onChoose={(id) => void chooseCaller(id)}
    />
  );

  return (
    <section className="marching" aria-labelledby={titleId} onClickCapture={refusal.heard}>
      {/* Heard, never seen: the frames draw the file alone. */}
      <h2 id={titleId} className="visually-hidden">
        {title}
      </h2>
      {callerBanner}
      {blocked.sheet}
      {refusal.sheet}
      {rows.length === 0 ? (
        <>
          <p className="marching__note">{split ? `No one in ${groupName(group)} now.` : 'No characters yet. Approved characters join the marching order here.'}</p>
          {gm && !split && onInvite && (
            <button type="button" className="button-quiet marching__invite" onClick={onInvite}>
              Invite a player ›
            </button>
          )}
        </>
      ) : (
        <>
          {/* A split party: whose order it is, or in a player's own group who is elsewhere (PL6). */}
          {split && <p className="marching__say">{othersLine ?? groupName(group)}</p>}
          <ValueReturn at={marchTap.returnedAt} className="marching__rows">
            <span className="marching__file" style={{ '--count': items.length, '--gaps': Math.max(1, items.length - 1) } as CSSProperties}>
              <SortableList
                items={items}
                label="Marching order, front to back"
                across
                atOnce={gm}
                blocked={!!why}
                onBlocked={cantMove}
                onMove={(from, to) => void move(moveRow(rows, from, to))}
                render={({ key: id }) => {
                  const marcher = byId.get(id);
                  const looks = looksOf(id);
                  const { light } = looks;
                  const hp = marcher && seesHp(marcher) && marcher.hpMax !== null ? { current: marcher.hpCurrent, max: marcher.hpMax, bonus: bonusOf(marcher) } : null;
                  const hurt = marcher && seesHp(marcher) ? hurtOf(marcher.hpCurrent, marcher.hpMax, downAt) : null;
                  const statuses = statusWordsOf(statusBook, id);
                  const tab = (marcher && openTab?.(marcher)) ?? null;
                  const facts = `${looks.name}${hurt ? `, ${HURT_WORDS[hurt]}` : ''}${light ? `, ${light.name} lit, ${light.words}` : dark ? ', no light' : ''}${hp ? `, ${hp.current ?? 'not set'} of ${hp.max} hit points${hp.bonus ? `, and ${hp.bonus} temporary` : ''}` : ''}${statuses ? `, ${statuses}` : ''}`;
                  return (
                    <PartyCircle
                      db={db}
                      campaignId={campaign.id}
                      {...looks}
                      hurt={hurt}
                      label={`${facts}. ${!tab ? 'Details' : looks.you ? 'Open your character' : 'Open their character'}`}
                      onOpen={tab ?? (() => setOpen(id))}
                    />
                  );
                }}
              />
            </span>
          </ValueReturn>
          {(marchTap.waiting || lightsWait) && <SyncTag waiting />}
          {/* Drawn out of the Scene's kept tab into the top row (cs-45). While the tab is hidden it does not show: its
              place is there only while the Scene is the tab (PlayerScreen.tsx, `sceneMenu`), so it goes with the tab and
              is never a dead ⋯. */}
          {menuPlace ? (
            createPortal(
              <MoreMenu label="Scene options">
                <MenuItems>
                  <MenuItem icon="marching" onClick={edit}>
                    Edit marching order
                  </MenuItem>
                </MenuItems>
              </MoreMenu>,
              menuPlace,
            )
          ) : (
            <button type="button" className="button-secondary button-secondary--small marching__edit" onClick={edit}>
              Edit marching order
            </button>
          )}
        </>
      )}
      {footer}

      {editing && (
        <MarchingOrderList
          db={db}
          campaignId={campaign.id}
          marchers={rows.flat().map((id) => ({ id, ...looksOf(id) }))}
          onMove={(from, to) => void move(moveRow(rows, from, to))}
          onClose={() => setEditing(false)}
        />
      )}

      {overview && !seesAsGm && (
        <CharacterSummary
          db={db}
          user={user}
          character={overview}
          initials={initials.get(overview.id) ?? '?'}
          isCaller={overview.id === caller}
          setting={setting}
          showHp={seesHp(overview)}
          bonus={bonusOf(overview)}
          book={statusBook}
          refresh={logVersion + version}
          onChanged={() => reread()}
          onClose={() => setOpen(null)}
        />
      )}
      {overview && seesAsGm && (
        <CharacterOverview
          db={db}
          user={user}
          character={overview}
          setting={setting}
          settings={settings}
          showHp={seesHp(overview)}
          refresh={logVersion + version}
          bonus={bonusOf(overview)}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}
