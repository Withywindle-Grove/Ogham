// Marching order on Scene (M5 step 8; docs/05 "Expeditions, time and light", docs/06 "Marching order"; ruled M5-6,
// 2026-10-25): a column of rows, front to back, each holding 1–3 characters side by side. Each character shows its
// light symbol first, then up to 2 status symbols, then "+N" (M5 step 9). Hold a row to move it (no handles); tap a character for the
// character overview, which also holds "Join the row ahead" and "A row of their own". Saved orders: Save as… and use
// one, or delete one (Undo puts it back). No lock (B11, p2p-21). Every move happens at once with an Undo toast and is
// logged; a move made from an old copy (another device moved it first) is refused, said, and the latest shown, so
// nothing is lost silently. Per party group (DG14, ruled 2026-10-30): it shows one group's order (`group`; 1 is the
// party), with only that group's characters; saved orders are the campaign's.
// As circles (S12 of the whole-Scene plan, 2026-11-14; mc-1 to mc-6, mo-1, ds-12; pictures R1 and page 16 T10): one
// card for the GM and the players alike, in place of the name chips and the players' tiles. Over the ranks, the lights
// lit in a line; "Front", the ranks of one to three party circles (PartyCircle.tsx: portrait or initials, the light's
// ring and halo, hit points under each circle by "Show each other's HP", the light or "No light", the statuses), then
// "Rear". No "You" tag (ds-12). Hold a rank to move it, as before; a circle opens the overview.
// As a player sees it on their Scene (P8 of plan dec-9-the-players-scene; page 18, PL1 and PL6, approved 2026-11-14,
// ap-10): the same card, at the bottom of the page's right column; in a split party a player's own group alone is
// plain "Marching order", with one line naming who is elsewhere, never where (`ownGroup`).
// As ranks left to right (LA-T7 #899; la-13, 79-12, approved 2026-12-09): on the players' Scene (and the GM's view as
// a player) "Front → Rear" shares the title line, one column per rank, front first, and the one to three characters
// of a rank stacked in its column, each circle with the name and hit points beside it (under it below 600 px). Hold a
// rank to move it, sideways now (SortableList's across variant). The GM's own card keeps its ranks top to bottom,
// but on the GM's place page (82-1; #1133 B, G4: the whole place page).
// Circles only (#1128; Francis, 11 Dec 2026, in for 20 Dec without a drawing): on every card each marcher is the
// circle alone, its light's ring and flame kept; the name, hit points, light and statuses leave the card for the
// circle's label (a screen reader hears them, only what this viewer may see) and the overview a tap opens, which also
// shows the hit-point bar and any bonus held. A hold still moves a rank; a tap opens the overview.
// In tiles (LA-T6 #902; la-7, 79-12): on the players' Scene the card stands as tiles of the right column's grid: the
// caller (its banner, group 1 only) and the tile beside it (`beside`: Campaign Rules, sl-12) side by side, then the
// order itself across. No "Marching" tile and no Saved orders there (sl-2, sl-4; 81-1): the Rest button moved to the
// turn tile, shown only while rest is due.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { loadCampaignSettings, updateCampaign } from '../core/campaignCommands.ts';
import type { Json } from '../core/database.types.ts';
import { isGm, runCommand, type ChangeTarget, type CurrentUser } from '../core/commands.ts';
import { arrange, joinRow, moveRow, moveWords, ownRow, rowOf, type Rows } from '../core/marchingRows.ts';
import type { Db } from '../core/supabase.ts';
import { findLatestChange, undoChange, undoLatest, type UndoLatest } from '../core/undo.ts';
import { answeredRow, whyNotUndone } from './undoWords.ts';
import { bonusHpNow } from '../modules/characters/hp.ts';
import { leftWords, lightState, loadClockNow, loadLights, secondsLeft, unitOf, type CharacterLight } from '../modules/expedition/lightPlay.ts';
import {
  applyMarchingPreset,
  deleteMarchingPreset,
  loadMarchers,
  loadMarchingOrders,
  marchingKey,
  playersReorderOf,
  playersSeeHpOf,
  saveMarchingPreset,
  setMarchingOrder,
  whyNot,
  type Marcher,
  type MarchingOrder as Order,
  type MarchingTarget,
} from '../modules/expedition/marchingPlay.ts';
import { loadGroupMembers } from '../modules/expedition/groupPlay.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { groupName, groupOf, type GroupOf } from '../core/partyGroups.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { Tile } from '../ui/TileGrid.tsx';
import { InfoButton, SkeletonRows, StackedButton, SyncTag, ValueReturn } from '../ui/parts.tsx';
import { useTapState } from './tapShown.tsx';
import { SortableList } from '../ui/SortableList.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { CharacterOverview } from './CharacterOverview.tsx';
import { PartyCircle, type CircleLight } from './PartyCircle.tsx';
import { CallerBanner } from './CallerBanner.tsx';
import { callerOf, circleInitials, elsewhereLine, litSummary } from './partyCircles.ts';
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

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function MarchingOrder({
  db,
  user,
  campaign,
  group = 1,
  split = false,
  ownGroup = false,
  footer,
  dark = false,
  player,
  tiles = false,
  beside,
  across: acrossWanted = false,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** The party group whose order it shows (1: the party). */
  group?: number;
  /** The party has split: the title names the group. */
  split?: boolean;
  /**
   * A player seeing their own group alone in a split party (page 18, PL6; ap-10): the title is plain "Marching order"
   * and one line names who is elsewhere, never where, in the lights' line's place.
   */
  ownGroup?: boolean;
  /** Under the tiles: the players' Rest button (B5). */
  footer?: ReactNode;
  /** The group is in darkness (05: the "in darkness" symbol): each tile reads "◑ No light" (SC-g6-2, ruled B 2026-11-03). */
  dark?: boolean;
  /**
   * The GM's view as the player (C15f, pg32-3): whose order this is, so the tiles show what that player sees (hit points
   * by the player's rules, statuses as a player reads them). What the GM may do here stays his.
   */
  player?: string;
  /**
   * The players' Scene (la-7; 79-12; 81-1): the card as tiles of its column's grid, the caller and `beside` side by
   * side, then the order across, with no Saved orders and no `footer`. Only where the ranks run across (not the GM's own).
   */
  tiles?: boolean;
  /** In tiles: the tile beside the caller's (sl-12: Campaign Rules), across where the caller has none. */
  beside?: ReactNode;
  /**
   * The ranks across for the GM too (la-13; frame 82-1: the GM's place page in a dungeon, DT6, #952): "Front → Rear" on
   * the title line, a column a rank. The players' card is across whatever this says.
   */
  across?: boolean;
}) {
  const show = useToast();
  const blocked = useBlockedSheet();
  const logVersion = useLogVersion();
  const [ownLoaded, setLoaded] = useState<Loaded | null | 'error'>(null);
  const [setting, setSetting] = useState<CampaignSetting | null>(null);
  const [version, setVersion] = useState(0);
  // The rows as just moved on this device, shown at once while the move is saved.
  const [moving, setMoving] = useState<Rows | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [about, setAbout] = useState(false);
  const [saved, setSaved] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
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
  /**
   * After this device's own change, and on Try again: read again at once (the store's read too, on the store). On the
   * GM's own Scene the slice is not read from here: his Scene reads it after any command of this device (onOwnWrite),
   * and page 71's Error line on his Scene is the slice's Try again.
   */
  const reread = () => {
    setVersion((v) => v + 1);
    if (onStore) storeRetry();
  };
  const ownKey = onStore ? 0 : logVersion + version;
  const statusStored = onStore ? storeTime : gmOnStore ? (gmPlace?.time ? { ...gmPlace.time, secrets: gmPlace.statusSecrets } : null) : undefined;
  const { book: statusBook } = useStatusBook(db, user, campaign.id, onStore ? version : gmOnStore ? 0 : logVersion + version, statusStored);

  // On the store, the settings are read beside it, again with each of its values, and the order is drawn from their
  // last read: a move shown at once draws at once (review S1 and S2 of the device copy loop).
  const [settingsAside, setSettingsAside] = useState<Awaited<ReturnType<typeof loadCampaignSettings>> | undefined>(undefined);
  useEffect(() => {
    if (!onStore || !storeTime || !storeShared) return;
    let current = true;
    void loadCampaignSettings(db, campaign.id).then((found) => current && setSettingsAside(found));
    return () => {
      current = false;
    };
  }, [db, campaign.id, onStore, storeTime, storeShared]);
  useEffect(() => {
    if (onStore && (!storeTime || !storeShared || settingsAside === undefined)) return;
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
  }, [db, campaign.id, ownKey, onStore, storeTime, storeShared, settingsAside]);
  // A refused store read, or none answered before anything was read, is the error state (with Try again).
  const loaded = storeEmpty ? 'error' : ownLoaded;

  useEffect(() => {
    let current = true;
    void loadCampaignSetting(db, user.id, campaign.id).then((found) => current && setSetting(found));
    return () => {
      current = false;
    };
  }, [db, user.id, campaign.id]);

  // In tiles (la-7) the card's own box is its tile: across the column, the tile's tint and corner.
  const inTile = (card: ReactNode) =>
    tiles ? (
      <Tile cols={4} phone="full" flush className="players-marching__order">
        {card}
      </Tile>
    ) : (
      card
    );
  if (loaded === null) {
    return inTile(
      <section className="marching" aria-label="Marching order">
        <SkeletonRows rows={3} label="Loading the marching order" />
      </section>,
    );
  }
  if (loaded === 'error') {
    return inTile(
      <section className="marching" aria-labelledby="marching-title">
        <h2 id="marching-title" className="label">
          Marching order
        </h2>
        <p className="marching__note" role="alert">
          Couldn't load the marching order. Check your connection and try again.
        </p>
        <StackedButton icon="refresh" label="Try again" onClick={() => reread()} />
      </section>,
    );
  }

  const { orders, members, lights, now, settings } = loaded;
  // Only this group's characters; the saved orders are the campaign's (group 1's row).
  const party = loaded.party.filter((m) => groupOf(members, m.id) === group);
  const order = orders.find((o) => o.group === group) ?? null;
  const partyOrder = orders.find((o) => o.group === 1) ?? null;
  const gm = isGm(user, campaign.id);
  // In the GM's view the circles' labels and the overview read as the player's (C15f): hit points as that player sees them.
  const seesAsGm = gm && player === undefined;
  // The players' card reads front to rear from left to right (la-13); the GM's own stays top to bottom, but on the GM's place page (82-1; #1133 B, G4: in any mode).
  const across = !seesAsGm || acrossWanted;
  const target: MarchingTarget = { campaignId: campaign.id, group, playersReorder: playersReorderOf(settings) };
  const why = whyNot(user, target);
  const rows = moving ?? arrange(order?.rows ?? [], party.map((m) => m.id));
  // PL6: a player's own group alone needs no group name; one line says who is elsewhere (their names only).
  const elsewhere = split && ownGroup;
  const title = split && !elsewhere ? `Marching order: ${groupName(group)}` : 'Marching order';
  const othersLine = elsewhere ? elsewhereLine(loaded.party.filter((m) => groupOf(members, m.id) !== group).map((m) => m.name)) : null;
  const byId = new Map(party.map((m) => [m.id, m]));
  const nameOf = (id: string) => byId.get(id)?.name ?? 'someone';
  const units = campaignUnits(settings, setting?.rulesSets ?? []);
  const lightTypes = new Map((setting?.all ?? []).filter((e) => e.kind === 'lightType').map((e) => [e.packEntryId, e.data]));
  const seesHp = (m: Marcher) => seesAsGm || m.ownerUserId === (player ?? user.id) || playersSeeHpOf(settings);

  /** After either Undo below: reads again, then says why nothing was undone. */
  const afterUndo = (undone: UndoLatest) => {
    reread();
    const notUndone = whyNotUndone(undone);
    if (notUndone) show({ text: notUndone, error: true });
  };
  /** Undoes this person's newest change of a kind on the row the command answered, a group's order (#711; FX3-15, #939). */
  const undoNewest = async (type: string, on: ChangeTarget | null | undefined) => afterUndo(on ? await undoLatest(registry, db, user, campaign.id, type, on) : { kind: 'nothing' });
  /** Undoes one logged change by its event (the caller's toast keeps its own, so a later settings change isn't the one undone). */
  const undoEvent = async (eventId: string | null) =>
    afterUndo(eventId ? { kind: 'undone', result: await runCommand(registry, db, user, undoChange, { campaignId: campaign.id, eventId, authorUserId: user.id }) } : { kind: 'nothing' });

  // The caller (mc-76): the party's characters, no hirelings (a caller is a person); kept in the campaign's settings,
  // written by the GM through the settings' own command (the lead, 2026-11-14), with its Undo.
  const callers = loaded.party.filter((m) => m.kind === 'pc');
  const callerInitials = circleInitials(callers);
  const caller = callerOf(settings, callers.map((m) => m.id));
  async function chooseCaller(id: string | null) {
    setChoosing(false);
    // The caller picked again: nothing to write.
    if (id === caller) return;
    // Read the settings fresh, so a switch changed elsewhere since this loaded is kept.
    const latest = await loadCampaignSettings(db, campaign.id);
    if (!latest) return show({ text: "Couldn't change the caller. Check your connection and try again.", error: true });
    const result = await runCommand(registry, db, user, updateCampaign, { campaignId: campaign.id, settings: { ...latest, caller: id } as Json });
    reread();
    if (!result.ok) return show({ text: result.message, error: true });
    // This change's own event, on the row the command answered (FX3-15, #849), kept for its Undo.
    const on = answeredRow(result);
    const found = on ? await findLatestChange(db, campaign.id, updateCampaign.name, user.id, on) : null;
    const eventId = found?.kind === 'found' ? found.eventId : null;
    const who = callers.find((m) => m.id === id)?.name;
    show({ text: who ? `${who} is the caller` : 'No caller now', onUndo: () => void undoEvent(eventId) });
  }

  /** A move: shown at once, saved, then an Undo toast. From an old copy it's refused, said, and the latest shown. */
  async function move(next: Rows) {
    if (why) return show({ text: why, error: true });
    // On the store a move is never held by the one before (review S1): it queues behind it, shown at once.
    if (busy && !onStore) return;
    const before = rows;
    setMoving(next);
    if (!onStore) setBusy(true);
    const result = await runCommand(registry, db, user, setMarchingOrder, { target, order, rows: next });
    if (!onStore) setBusy(false);
    // A later move made meanwhile stays shown.
    setMoving((shown) => (shown === next ? null : shown));
    reread();
    if (!result.ok) return show({ text: result.message, error: true });
    show({ text: capital(moveWords(before, next, nameOf)), onUndo: () => void undoNewest('marching.set', result.target) });
  }

  // The overview's marching moves for one character (only for those who may move it).
  const movesFor = (id: string) => {
    if (why) return [];
    const at = rowOf(rows, id);
    const joinWay = at > 0 ? 'ahead' : 'behind';
    const neighbours = rows[joinWay === 'ahead' ? at - 1 : at + 1];
    const found: { label: string; run: () => void }[] = [];
    if (neighbours) {
      found.push({
        label: `Walk beside ${neighbours.map(nameOf).join(', ')}`,
        run: () => {
          const joined = joinRow(rows, id, joinWay);
          setOpen(null);
          if (joined === 'full') show({ text: 'That row has 3 already. Move someone out of it first.', error: true });
          else if (joined) void move(joined);
        },
      });
    }
    const alone = ownRow(rows, id);
    if (alone) {
      found.push({
        label: 'A row of their own',
        run: () => {
          setOpen(null);
          void move(alone);
        },
      });
    }
    return found;
  };

  const overview = open ? byId.get(open) : undefined;
  const items = rows.map((row) => ({ key: row.join('|'), label: row.map(nameOf).join(', '), row }));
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
  const said = litSummary(
    rows.flat().flatMap((id) => {
      const light = lightOf(id);
      return light ? [{ who: nameOf(id), light: light.name, words: light.words }] : [];
    }),
  );
  const titleId = `marching-title-${group}`;
  const inTiles = tiles && across;
  const callerBanner = group === 1 && (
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
  // The unrolled scroll (ic-4, S17).
  const savedButton = <StackedButton icon="scroll-unfurled" label="Saved orders" onClick={() => setSaved(true)} />;

  const card = (
    <section className={across ? 'marching marching--across' : 'marching'} aria-labelledby={titleId}>
      {!inTiles && callerBanner}
      <div className="marching__head">
        <h2 id={titleId} className="marching__title">
          {title}
        </h2>
        <InfoButton label="the marching order" onOpen={() => setAbout(true)} />
        <span className="marching__spacer" />
        {/* la-13: the direction on the title line, once there are ranks to read. */}
        {across && rows.length > 0 && (
          <span className="marching__direction">
            Front <span aria-hidden="true">→</span>
            <span className="visually-hidden">to</span> Rear
            {marchTap.waiting && (
              <>
                {' '}
                <SyncTag waiting />
              </>
            )}
          </span>
        )}
        {!inTiles && savedButton}
      </div>
      {why && rows.length > 0 && <p className="marching__note">{why}</p>}
      {blocked.sheet}

      {rows.length === 0 ? (
        <p className="marching__note">{split ? `No one in ${groupName(group)} now.` : 'No characters yet. Approved characters join the marching order here.'}</p>
      ) : (
        <>
          {/* PL6: in a split party a player's own group reads who is elsewhere, in the lights' line's place. */}
          {othersLine ? <p className="marching__say">{othersLine}</p> : said && <p className="marching__say">{said}</p>}
          {!across && (
            <p className="marching__way">
              <span aria-hidden="true">↑</span> Front
              {marchTap.waiting && (
                <>
                  {' '}
                  <SyncTag waiting />
                </>
              )}
            </p>
          )}
          <ValueReturn at={marchTap.returnedAt} className="marching__rows">
          <SortableList
            items={items}
            label="Marching order, front to back"
            across={across}
            blocked={!!why}
            onBlocked={() => why && blocked.explain("Can't move them now", why)}
            onMove={(from, to) => void move(moveRow(rows, from, to))}
            render={(item, index) => (
              <div className="marching__rank">
                {/* Across, the rank's place is its column: no number (79-12). */}
                {!across && (
                  <span className="marching__place" aria-hidden="true">
                    {index + 1}
                  </span>
                )}
                <div className="marching__abreast">
                  {item.row.map((id) => {
                    const marcher = byId.get(id);
                    const light = lightOf(id);
                    const bonus = bonusOf(marcher);
                    const hp = marcher && seesHp(marcher) && marcher.hpMax !== null ? { current: marcher.hpCurrent, max: marcher.hpMax, bonus } : null;
                    const statuses = statusWordsOf(statusBook, id);
                    const noLight = dark && !light;
                    return (
                      <PartyCircle
                        key={id}
                        db={db}
                        campaignId={campaign.id}
                        name={nameOf(id)}
                        initials={initials.get(id) ?? '?'}
                        portraitAssetId={marcher?.portraitAssetId ?? null}
                        light={light}
                        label={`${nameOf(id)}${light ? `, ${light.name} lit, ${light.words}` : noLight ? ', no light' : ''}${hp ? `, ${hp.current ?? 'not set'} of ${hp.max} hit points${hp.bonus ? `, and ${hp.bonus} bonus` : ''}` : ''}${statuses ? `, ${statuses}` : ''}. Details`}
                        onOpen={() => setOpen(id)}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          />
          </ValueReturn>
          {!across && <p className="marching__way">Rear</p>}
        </>
      )}
      {!inTiles && footer}

      {overview && (
        <CharacterOverview
          db={db}
          user={user}
          character={overview}
          setting={setting}
          settings={settings}
          showHp={seesHp(overview)}
          refresh={logVersion + version}
          bonus={bonusOf(overview)}
          moves={movesFor(overview.id)}
          onClose={() => setOpen(null)}
        />
      )}

      {about && (
        <Dialog label="Marching order" onClose={() => setAbout(false)}>
          <p>
            {across ? 'Front to rear, from left to right. Each row holds 1 to 3 characters, one above the other.' : 'Front to back. Each row holds 1 to 3 characters side by side.'}
            {elsewhere ? " This is your group's order; each group has its own." : split ? ` This is ${groupName(group)}'s order; each group has its own.` : ''}
          </p>
          <p>Hold a row for a moment to move it. Tap a character for their details, and to walk beside the row ahead or take a row of their own.</p>
          <p>{gm ? 'You can always move it.' : (why ?? 'Anyone at the table can move it. Every move is in the log.')}</p>
        </Dialog>
      )}

      {saved && (
        <SavedOrders
          order={partyOrder}
          why={why}
          hasRows={(order?.rows.length ?? 0) > 0}
          onClose={() => setSaved(false)}
          onUse={async (name) => {
            setSaved(false);
            if (why) return show({ text: why, error: true });
            const result = await runCommand(registry, db, user, applyMarchingPreset, { target, order, name });
            reread();
            if (!result.ok) return show({ text: result.message, error: true });
            show({ text: `Marching as “${name}”`, onUndo: () => void undoNewest('marching.usePreset', result.target) });
          }}
          onSave={async (name) => {
            if (why) {
              show({ text: why, error: true });
              return false;
            }
            const result = await runCommand(registry, db, user, saveMarchingPreset, { target, order: partyOrder, name });
            reread();
            if (!result.ok) {
              show({ text: result.message, error: true });
              return false;
            }
            setSaved(false);
            show({ text: `Saved as “${name.trim()}”`, onUndo: () => void undoNewest('marching.savePreset', result.target) });
            return true;
          }}
          onDelete={async (name) => {
            if (why) return show({ text: why, error: true });
            const result = await runCommand(registry, db, user, deleteMarchingPreset, { target, order: partyOrder, name });
            reread();
            if (!result.ok) return show({ text: result.message, error: true });
            show({ text: `Deleted “${name}”`, onUndo: () => void undoNewest('marching.deletePreset', result.target) });
          }}
        />
      )}
    </section>
  );
  if (!inTiles) return card;
  // la-7 (81-1): the caller and the tile beside it side by side (each across when alone), then the order across.
  return (
    <>
      {callerBanner && (
        <Tile look="outlined" cols={beside ? 2 : 4} phone={beside ? 'half' : 'full'} flush className="players-marching__caller">
          {callerBanner}
        </Tile>
      )}
      {beside && (
        <Tile look="outlined" cols={callerBanner ? 2 : 4} phone={callerBanner ? 'half' : 'full'} className="players-marching__beside">
          {beside}
        </Tile>
      )}
      <Tile cols={4} phone="full" flush className="players-marching__order">
        {card}
      </Tile>
    </>
  );
}

/** Saved orders: each one to march in (or delete, with Undo), and Save as… for the order as it is. */
function SavedOrders({
  order,
  why,
  hasRows,
  onClose,
  onUse,
  onSave,
  onDelete,
}: {
  order: Order | null;
  why: string | null;
  hasRows: boolean;
  onClose: () => void;
  onUse: (name: string) => void;
  onSave: (name: string) => Promise<boolean>;
  onDelete: (name: string) => void;
}) {
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const presets = order?.presets ?? [];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (why) return setProblem(why);
    if (!hasRows) return setProblem("Move someone first: there's no order to save yet.");
    if (!name.trim()) return setProblem('Give it a name, like “Tunnel” or “Open road”.');
    if (name.trim().length > 60) return setProblem('Keep the name to 60 characters.');
    await onSave(name);
  }

  return (
    <Dialog label="Saved orders" onClose={onClose}>
      {presets.length === 0 ? (
        <p className="marching__note">None yet. Save the order as it is now, then march in it again with one tap.</p>
      ) : (
        <ul className="marching__presets">
          {presets.map((p) => (
            <li key={p.name} className="marching__preset-row">
              <button type="button" className="button-secondary marching__preset" onClick={() => onUse(p.name)}>
                {p.name}
              </button>
              <button type="button" className="button-secondary button-secondary--small" aria-label={`Delete ${p.name}`} onClick={() => onDelete(p.name)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="marching__save" onSubmit={(event) => void submit(event)}>
        <label className="field">
          <span className="label">Save as…</span>
          <input
            className="field__input"
            value={name}
            maxLength={60}
            onChange={(event) => {
              setName(event.target.value);
              setProblem(null);
            }}
            placeholder="Tunnel"
          />
        </label>
        {problem && (
          <p className="form-error" role="alert">
            {problem}
          </p>
        )}
        <div className="marching__save-actions">
          <button type="submit" className="button-secondary">
            Save
          </button>
        </div>
      </form>
    </Dialog>
  );
}
