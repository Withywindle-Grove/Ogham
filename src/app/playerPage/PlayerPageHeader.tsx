// The new Player tab's header (#1833; 99-P1, U1, Q2, H3): the Scene's own parts (SceneBarWords.tsx) in the four places the
// top row leaves for this tab: the session and its turn, the time diagram, the date, and ⋯. The words are the Scene's,
// with none of the GM's taps. On a player's own page the time comes from the campaign store; in the GM's view it is read.
import { useEffect, useState } from 'react';
import type { Db } from '../../core/supabase.ts';
import { calendarStartOf, dateOnClock, monthsOf, startIndex, type TimeUnits } from '../../modules/expedition/clock.ts';
import { isPointToPoint, readExploration } from '../../modules/expedition/modes.ts';
import { expeditionLine, loadScene, stepOfLine, type SceneState } from '../../modules/expedition/play.ts';
import { campaignDay } from '../../modules/expedition/sceneReading.ts';
import { dateWords, sessionStateOf } from '../../modules/expedition/sceneTop.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { MenuItem, MenuItems, MoreMenu, MoreSheet } from '../../ui/MoreMenu.tsx';
import { TimeDiagram } from '../../ui/TimeDiagram.tsx';
import { useLogVersion } from '../campaignLog.tsx';
import { useReferenceMenuItem } from '../GmReference.tsx';
import { useMessaging } from '../Messages.tsx';
import { modeUnderWay } from '../player/underWay.ts';
import { noticesWords } from '../player/PlayerNotices.tsx';
import { SceneHeaderParts, type BarDate, type BarSession } from '../SceneBarWords.tsx';
import { SceneHeaderProvider, type SceneHeader } from '../sceneHeader.tsx';
import { ShellMenuItems } from '../shellMenu.tsx';

export type HeaderData = {
  db: Db;
  campaignId: string;
  /** The places in the top row. */
  header: SceneHeader;
  /** The store's clock, session and expedition; null until its first answer; undefined in the GM's view, which reads its own. */
  stored: SceneState | null | undefined;
  setting: CampaignSetting | null;
  units: TimeUnits;
  settings: Record<string, unknown> | null | undefined;
  /** The GM's view on a phone: its row holds no banner and no Reference, so ⋯ holds them, as it did. */
  inMore: { count: number; onOpen: () => void } | null;
};

/** The header's words at the clock's time: "Session 12, turn 148" and "Day 14, 14 Thawmonth". */
export function headerWords(scene: SceneState, setting: CampaignSetting | null, units: TimeUnits, settings: Record<string, unknown> | null | undefined): { session: BarSession; date: BarDate } {
  const now = scene.clock?.seconds ?? 0;
  const state = sessionStateOf(scene);
  const number = scene.session?.number ?? scene.lastSession ?? null;
  const mode = modeUnderWay(scene, setting);
  // A method that counts days says none here: the day stands at the right. From point to point the count's unit is the
  // Scene's own read, so none is said.
  const line = state === 'running' && scene.expedition && mode && mode.step.unit !== 'day' && !isPointToPoint(mode) ? expeditionLine(mode, scene.expedition, now, units) : null;
  const turn = line && mode ? stepOfLine(line, mode.name) : null;
  const months = monthsOf(setting?.calendar ?? null);
  const start = startIndex(months, calendarStartOf(settings?.calendarStart) ?? calendarStartOf(setting?.calendar?.defaultStart));
  const date = start && units.day ? dateOnClock(months, start, now, 0, units) : null;
  const day = campaignDay(now, units);
  const season = date?.season ? (readExploration(setting?.rulesSets ?? []).seasons.find((s) => s.id === date.season)?.name ?? date.season).toLowerCase() : null;
  return {
    session: { session: state !== 'none' && number !== null ? `Session ${number}` : null, turn: turn === line ? null : turn },
    date: { day: `Day ${day}`, date: date ? dateWords({ date, season: null, dayNumber: day }) : null, season },
  };
}

/** The GM's view's own read of the clock, the session and the expedition; a read that fails keeps the last good one. */
function useSceneRead(db: Db, campaignId: string, on: boolean): SceneState | null {
  const logVersion = useLogVersion();
  const [read, setRead] = useState<SceneState | null>(null);
  useEffect(() => {
    if (!on) return;
    let current = true;
    void loadScene(db, campaignId).then((scene) => {
      if (current && scene) setRead(scene);
    });
    return () => {
      current = false;
    };
  }, [db, campaignId, on, logVersion]);
  return read;
}

export function PlayerPageHeader({ data: { db, campaignId, header, stored, setting, units, settings, inMore }, own: ownMenu }: { data: HeaderData; own?: OwnMenu }) {
  const own = useSceneRead(db, campaignId, stored === undefined);
  const scene = stored === undefined ? own : stored;
  const menu = ownMenu ? <OwnPageMenu {...ownMenu} /> : <PageMenu inMore={inMore} />;
  const words = scene ? headerWords(scene, setting, units, settings) : { session: { session: null }, date: { day: '', date: null, season: null } };
  return (
    <SceneHeaderProvider header={header}>
      <SceneHeaderParts
        session={words.session}
        date={words.date}
        diagram={scene && units.day ? <TimeDiagram seconds={scene.clock?.seconds ?? 0} units={units} hours={units.hour !== undefined} /> : null}
        menu={menu}
      />
    </SceneHeaderProvider>
  );
}

/** `onEdit` is left out where there is nothing to open: an approved character's broken tab (#2694). */
export type OwnMenu = { onEdit?: () => void; onYourCharacters: () => void };

/** ⋯ on a player's own tab (#1844; 99-P27, Q16): Edit and Your characters. Every other row is under ≡, Messages with them. */
function OwnPageMenu({ onEdit, onYourCharacters }: OwnMenu) {
  return (
    <div className="own-page-menu book-faces">
      <MoreMenu label="Character options">
        <MenuItems>
          {onEdit && (
            <MenuItem icon="edit" onClick={onEdit}>
              Edit
            </MenuItem>
          )}
          <MenuItem icon="players" onClick={onYourCharacters}>
            Your characters
          </MenuItem>
        </MenuItems>
      </MoreMenu>
    </div>
  );
}

/** Messages as a menu's row, for a screen whose row has no button for it. */
export function MessagesItem() {
  const messaging = useMessaging();
  if (!messaging) return null;
  return (
    <MenuItem icon="messages" onClick={() => messaging.open()} {...(messaging.unread > 0 ? { sub: `${messaging.unread > 99 ? '99+' : messaging.unread} unread` } : {})}>
      Messages
    </MenuItem>
  );
}

/** ⋯ in the GM's view: today's rows (the campaign's, the device's, the account's), with Messages, which left the row. */
function PageMenu({ inMore }: Pick<HeaderData, 'inMore'>) {
  const messaging = useMessaging();
  const reference = useReferenceMenuItem();
  return (
    <>
      <MoreSheet label="Character options">
        {(inMore || messaging) && (
          <MenuItems>
            {inMore && (
              <MenuItem icon="trumpet-flag" onClick={inMore.onOpen} {...(inMore.count > 0 ? { sub: noticesWords(inMore.count) } : {})}>
                Notices
              </MenuItem>
            )}
            <MessagesItem />
            {inMore && reference.item}
          </MenuItems>
        )}
        <ShellMenuItems />
      </MoreSheet>
      {reference.panel}
    </>
  );
}
