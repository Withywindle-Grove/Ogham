// The Settlement tab (STL5, #1143; docs/specs/town-settlement.md SM3; ts-1 to ts-3, ts-23, ts-34, ts-45; page 87,
// frames 87-A1, 87-B1, 87-B2 and 87-P1, approved 2026-12-11). A character in a settlement sees this tab in the Scene's
// place; the GM's tab follows the party (Scene while an expedition is open, Settlement while the party is in a
// settlement), and the GM's ⋯ opens the other tab and holds the Asynchronous toggle (87-B2).
//
// The tab is the bento of 87-A1 (a player) and 87-B1 (the GM): its tiles, under the top bar that names the settlement
// and its size (⚑1 of #1143). STL6 (#1144) fills Places (the GM's town list in its Settlement tile variant; the
// player's places they know in theirs) and the map tile (the place's map, About and Settlement rules), and draws Purse
// and Rumours empty (Francis, 2026-12-20, ⚑3 of #1143). The others are later tickets' (STL8 the time tile; STL14 Waiting
// on the GM; STL18 the lodging; STL23 what About and Settlement rules open), each drawn with its name only, as the frame
// names it; the time tile, which the frame draws with no name, takes no room until STL8 fills it (TileGrid's empty tile).
// The GM's Waiting for you tile left 87-B1 for Notices (D11, `redraw-17-dec`, approved 2026-12-17).
import { useEffect, useMemo, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import { loadAsynchronous, loadPartyPlace, loadWhereabouts, loadSettlementSize, setAsynchronous, type PartyPlace, type Whereabouts } from '../modules/expedition/play.ts';
import type { Place } from '../modules/expedition/placePlay.ts';
import { anyoneAtAPlace, loadSettlementPlace, peopleAtPlaces } from '../modules/expedition/settlementPlaces.ts';
import { readTown, type TownRules } from '../modules/expedition/town.ts';
import { settledChoices } from '../modules/library/settingInPlay.ts';
import { loadCharactersInPlay } from '../modules/messages/messages.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { MenuItem } from '../ui/MoreMenu.tsx';
import { SkeletonRows, StackedButton, StackedGroup, Switch } from '../ui/parts.tsx';
import { Tile, TileGrid } from '../ui/TileGrid.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { useLogVersion, useWhereaboutsVersion } from './campaignLog.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { GmTownParts } from './GmTownParts.tsx';
import { circleInitials } from './partyCircles.ts';
import { PlaceMapPart, PlayersMapCard, usePlayersMaps } from './PlaceMap.tsx';
import { PlacesYouKnow } from './PlayersTown.tsx';
import type { PlayTab } from './navTabs.ts';
import { DepartButton } from './SceneBand.tsx';
import { registry } from './services.ts';
import { undoAnswered, whyNotUndone } from './undoWords.ts';
import './SettlementTab.css';

/** The settlement a tab shows: the place, and its name as `public.campaign_whereabouts` gives it. */
export interface ShownSettlement {
  placeId: string;
  name: string;
}

/** A character's settlement, from where each character is; null when it is in none (on an expedition, or never placed). */
export function settlementOf(whereabouts: readonly Whereabouts[] | null, actorId: string | null): ShownSettlement | null {
  const row = actorId ? whereabouts?.find((w) => w.actorId === actorId) : undefined;
  return row ? { placeId: row.placeId, name: row.placeName } : null;
}

/**
 * The party's settlement, for the GM's tab: the one most characters are in (the first read, on a tie); null when no
 * character is in one.
 */
export function partySettlement(whereabouts: readonly Whereabouts[] | null): ShownSettlement | null {
  const counts = new Map<string, { at: ShownSettlement; n: number }>();
  for (const w of whereabouts ?? []) {
    const seen = counts.get(w.placeId);
    if (seen) seen.n += 1;
    else counts.set(w.placeId, { at: { placeId: w.placeId, name: w.placeName }, n: 1 });
  }
  let best: { at: ShownSettlement; n: number } | null = null;
  for (const c of counts.values()) if (!best || c.n > best.n) best = c;
  return best?.at ?? null;
}

/**
 * The GM's play tab (ts-3): Scene while an expedition is open; Settlement when none is and a character is in a
 * settlement. A party in no settlement and on no expedition (a new campaign; an expedition ended before End expedition
 * named a place) keeps the Scene, where Depart stands. Unread: Scene, as before.
 */
export const gmPlayTab = (party: PartyPlace | null): PlayTab => (party && !party.expedition && party.whereabouts.length > 0 ? 'settlement' : 'scene');

/**
 * Where the party plays, read again only after a log line that can change it (`useWhereaboutsVersion`, STL27 #1464:
 * a Next turn reads nothing here); null until read, and after a failed read the last good answer.
 */
export function usePartyPlace(db: Db, campaignId: string, on = true): PartyPlace | null {
  const logVersion = useWhereaboutsVersion();
  const [party, setParty] = useState<PartyPlace | null>(null);
  useEffect(() => {
    if (!on) return;
    let current = true;
    void loadPartyPlace(db, campaignId).then((found) => current && found && setParty(found));
    return () => {
      current = false;
    };
  }, [db, campaignId, on, logVersion]);
  return party;
}

/**
 * Where each character is, read again only after a log line that can move one (`useWhereaboutsVersion`, STL27 #1464):
 * a player's tab follows its character (ts-3). Null until read.
 */
export function useWhereabouts(db: Db, campaignId: string): Whereabouts[] | null {
  const logVersion = useWhereaboutsVersion();
  const [rows, setRows] = useState<Whereabouts[] | null>(null);
  useEffect(() => {
    let current = true;
    void loadWhereabouts(db, campaignId).then((found) => current && found && setRows(found));
    return () => {
      current = false;
    };
  }, [db, campaignId, logVersion]);
  return rows;
}

/**
 * The settlement's size, read again only after a log line that can move where the party is (`useWhereaboutsVersion`,
 * STL27 #1464; STL6 #1144: a Next turn reads nothing here); null while unread, unreadable (a player: hard rule 5) or with
 * no settlement. The top bar shows it beside the name on the Settlement tab (⚑1 of #1143).
 */
export function useSettlementSize(db: Db, placeId: string | null): string | null {
  const logVersion = useWhereaboutsVersion();
  const [size, setSize] = useState<{ placeId: string; size: string | null } | null>(null);
  useEffect(() => {
    if (!placeId) return;
    let current = true;
    void loadSettlementSize(db, placeId).then((found) => current && setSize({ placeId, size: found }));
    return () => {
      current = false;
    };
  }, [db, placeId, logVersion]);
  return placeId && size?.placeId === placeId ? size.size : null;
}

/** What the setting says about towns (readTown), read once with the campaign's setting rules (kept, so no new request). */
function useTownRules(db: Db, userId: string, campaignId: string): TownRules | null {
  const [rules, setRules] = useState<TownRules | null>(null);
  useEffect(() => {
    let current = true;
    void loadCampaignSetting(db, userId, campaignId).then((setting) => current && setting && setRules(readTown(setting.rulesSets, settledChoices(setting))));
    return () => {
      current = false;
    };
  }, [db, userId, campaignId]);
  return rules;
}

/**
 * The names of the characters in play, read only while a character stands at one of the settlement's places (`spot`;
 * until "Go here" sets one, never), again when where the party is changes. Empty until read.
 */
function useNamesWhenNeeded(db: Db, campaignId: string, needed: boolean): ReadonlyMap<string, string> {
  const logVersion = useWhereaboutsVersion();
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    if (!needed) return;
    let current = true;
    void loadCharactersInPlay(db, campaignId).then((rows) => current && rows && setNames(new Map(rows.map((c) => [c.id, c.name]))));
    return () => {
      current = false;
    };
  }, [db, campaignId, needed, logVersion]);
  return names;
}

/**
 * The settlement's own row, for the GM's tiles: read again only after a log line that can move the party
 * (`useWhereaboutsVersion`), or after the GM's own change on the tab (`round`). Null until read.
 */
function useSettlementPlace(db: Db, placeId: string, on: boolean, round: number): Place | null {
  const logVersion = useWhereaboutsVersion();
  const [read, setRead] = useState<Place | null>(null);
  useEffect(() => {
    if (!on) return;
    let current = true;
    void loadSettlementPlace(db, placeId).then((found) => current && found && setRead(found));
    return () => {
      current = false;
    };
  }, [db, placeId, on, round, logVersion]);
  return read?.id === placeId ? read : null;
}

/** What About and Settlement rules say until STL23 (#1161) opens the settlement's overview and its book (hard rule 10). */
const NOT_YET_WHY = 'Not built yet: it comes in a later step of the settlement build.';

export interface SettlementTabProps {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  gm: boolean;
  settlement: ShownSettlement;
  /** Where each character is (the tab's host reads it): who stands at which place. */
  whereabouts: readonly Whereabouts[] | null;
  /** The reader's own character, whose place carries the pin (ts-31); none for the GM. */
  ownActorId?: string | null;
  /** The player read as (the GM's view of a player); left out on a player's own screen. */
  asPlayer?: string;
  phone?: boolean;
  /** The GM's: the Scene's Depart, reused (ts-34); the host opens the Scene with its Depart sheet. */
  onStartExpedition?: () => void;
}

/**
 * The tab: its tiles. Its name and size are in the app's top bar, between the start and the end (⚑1 of #1143, ruled
 * 2026-12-20; 87-A1, 87-B1), so the tab has no head of its own.
 */
export function SettlementTab({ db, user, campaign, gm, settlement, whereabouts, ownActorId = null, asPlayer, phone = false, onStartExpedition }: SettlementTabProps) {
  const blocked = useBlockedSheet();
  const rules = useTownRules(db, user.id, campaign.id);
  const [round, setRound] = useState(0);
  const place = useSettlementPlace(db, settlement.placeId, gm, round);
  const names = useNamesWhenNeeded(db, campaign.id, anyoneAtAPlace(whereabouts, settlement.placeId));
  const people = useMemo(() => {
    const letters = circleInitials([...names].map(([id, name]) => ({ id, name })));
    return peopleAtPlaces(whereabouts, settlement.placeId, names, letters, new Set(ownActorId ? [ownActorId] : []));
  }, [whereabouts, settlement.placeId, names, ownActorId]);
  // A player's own screen reads the places and the map from the campaign store (perf P2, P3c); the GM's view as a player
  // reads its own places and no map, as its Scene does (⚑ 17).
  const storeUser = !gm && asPlayer === undefined ? user.id : null;
  const maps = usePlayersMaps(db, campaign.id, !gm && asPlayer === undefined, storeUser);
  const map = maps.maps ? [...maps.maps].sort(([a], [b]) => a - b)[0]?.[1] : undefined;
  const mapTitle = `Map of ${settlement.name}`;

  const places = gm ? (
    !place ? (
      <SkeletonRows rows={3} label="Reading the town's places" />
    ) : (
      <GmTownParts
        key={place.id}
        db={db}
        user={user}
        campaign={campaign}
        place={place}
        visit={null}
        rules={rules}
        checks={[]}
        switches={null}
        offerSwitches={false}
        underWay={false}
        phone={phone}
        tile
        people={people}
        onChanged={() => setRound((n) => n + 1)}
      />
    )
  ) : (
    <PlacesYouKnow key={settlement.placeId} db={db} campaignId={campaign.id} group={null} townName={settlement.name} rules={rules} {...(asPlayer ? { asPlayer } : {})} storeUser={storeUser} tile people={people} />
  );

  const mapTile = (
    <Tile cols={2} phone="full" label={mapTitle} className="settlement-tab__map">
      {gm
        ? place && <PlaceMapPart key={place.id} db={db} user={user} campaignId={campaign.id} place={place} phone={phone} />
        : map && <PlayersMapCard db={db} campaignId={campaign.id} map={map} label={mapTitle} />}
      <StackedGroup>
        <StackedButton icon="scroll-unfurled" label={`About ${settlement.name}`} aria-haspopup="dialog" onClick={() => blocked.explain(`About ${settlement.name}`, NOT_YET_WHY)} />
        <StackedButton icon="open-book" label="Settlement rules" aria-haspopup="dialog" onClick={() => blocked.explain('Settlement rules', NOT_YET_WHY)} />
      </StackedGroup>
    </Tile>
  );

  return (
    <section className="settlement-tab" aria-label={settlement.name}>
      {blocked.sheet}
      <TileGrid className="settlement-tab__tiles">
        {/* The time tile (87-A1, 87-B1): STL8's. Empty, it takes no room. */}
        <Tile cols={4} phone="full" className="settlement-tab__time" />
        <Tile cols={2} rows={2} phone="full" className="settlement-tab__places">
          {places}
        </Tile>
        {mapTile}
        {gm ? (
          onStartExpedition && (
            <Tile cols={2} phone="full" className="settlement-tab__start">
              <DepartButton label="Start expedition" accent={false} onTap={onStartExpedition} />
            </Tile>
          )
        ) : (
          <>
            <Tile label="Your lodging" className="settlement-tab__lodging" />
            {/* Purse and Rumours (87-A1), empty and named until loop 11b Money and a rumours ticket fill them (⚑3 of #1143). */}
            <Tile label="Purse" className="settlement-tab__purse" />
            <Tile label="Waiting on the GM" className="settlement-tab__asked" />
            <Tile label="Rumours" className="settlement-tab__rumours" />
          </>
        )}
      </TileGrid>
    </section>
  );
}

/**
 * The GM's ⋯ items for the play tab (87-B2): the way to the other tab; on the Settlement tab, Asynchronous, at once,
 * with Undo (ts-45; `settlement.asynchronous`).
 */
export function PlayTabMenuItems({ db, user, campaign, showing, onView }: { db: Db; user: CurrentUser; campaign: OpenCampaign; showing: PlayTab; onView: () => void }) {
  const logVersion = useLogVersion();
  const show = useToast();
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    if (showing !== 'settlement') return;
    let current = true;
    void loadAsynchronous(db, campaign.id).then((found) => current && found !== null && setOn(found));
    return () => {
      current = false;
    };
  }, [db, campaign.id, showing, logVersion]);

  async function undo(target: ChangeTarget | null) {
    const notUndone = whyNotUndone(await undoAnswered((row) => undoLatest(registry, db, user, campaign.id, setAsynchronous.name, row), target));
    if (notUndone) show({ text: notUndone, error: true });
  }

  async function flip(next: boolean) {
    setOn(next);
    const done = await runCommand(registry, db, user, setAsynchronous, { campaignId: campaign.id, on: next });
    if (!done.ok) {
      setOn(!next);
      return show({ text: done.message, error: true });
    }
    show({ text: next ? 'Asynchronous on' : 'Asynchronous off', onUndo: () => void undo(done.target ?? null) });
  }

  return (
    <>
      {showing === 'settlement' ? (
        <MenuItem icon="scene" onClick={onView}>
          View the Scene tab
        </MenuItem>
      ) : (
        <MenuItem icon="knight-banner" onClick={onView}>
          View the Settlement tab
        </MenuItem>
      )}
      {showing === 'settlement' && on !== null && <Switch label="Asynchronous" on={on} onChange={(next) => void flip(next)} />}
    </>
  );
}
