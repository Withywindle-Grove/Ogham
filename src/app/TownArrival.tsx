// The arrival in a town (#2252; docs/specs/town.md, TWN6; M103, M104 and M105, approved 2026-12-27): the town's picture and
// name over the whole screen, on any tab, for the GM and for each player whose character came.
//   * It is shown only from an answer of the database, never from what this device kept from before: a device that opens
//     late shows no arrival that the GM has answered.
//   * The GM's End expedition or Not now ends it for all. A player's tap closes it on that device alone, kept by the
//     arrival's id (closedHere.ts), so nothing of the town is kept there.
//   * With a split party, End expedition brings the other groups to the town too, so it asks first (twn-87).
//   * It lies over the page and any open pop-up and takes none away: what a person typed is still there after it. The keys
//     go to it, and it answers none of them but Escape (a player's), so a word half typed can't close it.
//   * With no picture, or until it comes, the drawn skyline stands there; the words stand first and never move.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { campaignStore } from '../core/campaignStore.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { assetPath, fileLinks } from '../core/files.ts';
import { groupName, groupsOf } from '../core/partyGroups.ts';
import type { Db } from '../core/supabase.ts';
import { andList } from '../modules/characters/kindredTables.ts';
import { addPictureCopy } from '../modules/expedition/pictureShows.ts';
import { loadPackPicture } from '../modules/expedition/placeMap.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { campaignDay } from '../modules/expedition/sceneReading.ts';
import type { GmScene } from '../modules/expedition/sceneForGm.ts';
import { addArrivalPicture, arrivalNotNow, type GmArrival, type PlayersArrival } from '../modules/expedition/townArrival.ts';
import { BookFacesScope, Dialog, giveFocusBack, useStackedFeet } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { useRefusal } from '../ui/refusal.tsx';
import { CloseButton } from '../ui/parts.tsx';
import { Skyline } from '../ui/Skyline.tsx';
import { skylineSizeOf } from '../ui/skyline.ts';
import { SmallName } from '../ui/SmallName.tsx';
import { ArrivalEndProvider, useArrivalEnd } from './arrivalEnd.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { useClosedHere } from './closedHere.ts';
import { NotRead } from './NotRead.tsx';
import { sinceWords } from './patronStandingRead.ts';
import { registry } from './services.ts';
import { GM_SCENE_SLICE, SCENE_SLICE } from './storeSlices.ts';
import { useGmScene, usePlayersScene } from './useCampaignStore.ts';
import './TownArrival.css';

interface Reader {
  db: Db;
  user: CurrentUser;
  campaignId: string;
}

/** The campaign's screens, with the arrival over them. */
export function TownArrival({ db, user, campaign, children }: { db: Db; user: CurrentUser; campaign: { id: string; role: string }; children: ReactNode }) {
  const reader = { db, user, campaignId: campaign.id };
  return (
    <ArrivalEndProvider>
      {children}
      {campaign.role === 'gm' ? <GmTownArrival {...reader} /> : <PlayersTownArrival {...reader} />}
    </ArrivalEndProvider>
  );
}

/** Whether the slice holds an answer of the database got while this device showed it, not one kept from before. */
function answered({ db, user, campaignId }: Reader, slice: string): boolean {
  const store = campaignStore(db, user.id, campaignId);
  return store.snapshot(slice).status === 'read' && !store.showsCopy(slice) && !store.fromBefore(slice);
}

function GmTownArrival(reader: Reader) {
  const { value } = useGmScene(reader.db, reader.user.id, reader.campaignId);
  const found = answered(reader, GM_SCENE_SLICE) ? (value?.town?.arrival ?? null) : null;
  // Answered here: it goes at once, until the answer of a read sent after it. So an Undo of the end shows it again.
  const store = campaignStore(reader.db, reader.user.id, reader.campaignId);
  const [done, setDone] = useState<{ id: string; reads: number } | null>(null);
  if (!found || (found.id === done?.id && store.answeredSeq(GM_SCENE_SLICE) <= done.reads)) return null;
  return <GmArrivalScreen key={found.id} {...reader} arrival={found} others={groupsElsewhere(value!, found)} now={value!.scene.clock?.seconds ?? null} onAnswered={() => setDone({ id: found.id, reads: store.readsSent() })} />;
}

/** The groups that an end at this arrival brings to its town from elsewhere. One who stays behind in a town is moved by no end. */
function groupsElsewhere({ place, town }: GmScene, { townId, groups }: GmArrival): number[] {
  if (!place.time || !town) return [];
  const going = place.time.marchers.filter((m) => m.kind === 'pc' && !town.where.has(m.id)).map((m) => m.id);
  return groupsOf(place.time.members, going).flatMap(({ number, ids }) => (ids.length > 0 && !groups.includes(number) && town.here.get(number) !== townId ? [number] : []));
}

function GmArrivalScreen({ arrival, others, now, onAnswered, ...reader }: Reader & { arrival: GmArrival; others: readonly number[]; now: number | null; onAnswered: () => void }) {
  const { db, user, campaignId } = reader;
  const { ask, forget } = useArrivalEnd();
  const { tip, failed } = useRefusal();
  const [busy, setBusy] = useState<'end' | 'notNow' | null>(null);
  // An end that waits for the Scene goes with its arrival.
  useEffect(() => forget, [forget]);
  const picture = useGmPicture(reader, arrival);
  /** The End expedition that asks first, tapped with a split party. */
  const [asking, setAsking] = useState<HTMLElement | null>(null);
  // The other group came, or joined up, on another device: there is nothing to ask any more.
  if (asking && others.length === 0) setAsking(null);
  // The keys go back to its button first, also with a pop-up under the arrival.
  function closeAsk() {
    asking?.focus({ preventScroll: true });
    setAsking(null);
  }

  async function end(button: Element) {
    if (busy) return;
    setBusy('end');
    if (await ask(arrival.townId, button)) onAnswered();
    else setBusy((was) => (was === 'end' ? null : was));
  }
  // Not held by an end that still waits for the Scene.
  async function notNow(button: Element) {
    if (busy === 'notNow') return;
    forget();
    setBusy('notNow');
    const saved = await runCommand(registry, db, user, arrivalNotNow, { campaignId, arrivalId: arrival.id });
    if (saved.ok) return onAnswered();
    setBusy(null);
    failed(saved.message, button);
  }
  const date = useArrivalDate(reader, now);
  return (
    <>
      <ArrivalScreen name={arrival.name} region={arrival.region} size={arrival.size} picture={picture} date={date}>
        <div className="arrival__buttons">
          <div className="dialog__actions dialog__actions--near">
            <button type="button" className="button-secondary" aria-busy={busy === 'notNow'} onClick={(event) => void notNow(event.currentTarget)}>
              Not now
            </button>
            <button type="button" className="button-primary" aria-busy={busy === 'end'} onClick={(event) => (others.length > 0 && !busy ? setAsking(event.currentTarget) : void end(event.currentTarget))}>
              <Icon name="campfire" size={24} />
              End expedition
            </button>
          </div>
        </div>
        {tip}
      </ArrivalScreen>
      {asking && (
        <BookFacesScope.Provider value>
          <Dialog label="End expedition?" onClose={closeAsk}>
            <p className="arrival-ask">
              The party is split. {andList(others.map(groupName))} also {others.length === 1 ? 'comes' : 'come'} to {arrival.name}.
            </p>
            <div className="dialog__actions">
              <button type="button" className="button-secondary" onClick={closeAsk}>
                <Icon name="cancel" size={24} />
                Cancel
              </button>
              <button
                type="button"
                className="button-primary"
                onClick={() => {
                  closeAsk();
                  void end(asking);
                }}
              >
                <Icon name="campfire" size={24} />
                End expedition
              </button>
            </div>
          </Dialog>
        </BookFacesScope.Provider>
      )}
    </>
  );
}

function PlayersTownArrival(reader: Reader) {
  const { value } = usePlayersScene(reader.db, reader.user.id, reader.campaignId);
  const { closed, close } = useClosedHere(reader.user.id, reader.campaignId);
  const marked = (arrival: PlayersArrival) => `arrival:${arrival.id}`;
  const found = answered(reader, SCENE_SLICE) ? value?.town.arrivals.find((arrival) => !closed(marked(arrival))) : undefined;
  if (!found) return null;
  return <PlayersArrivalScreen key={found.id} {...reader} arrival={found} now={value!.time?.scene.clock?.seconds ?? null} onClose={() => close(marked(found))} />;
}

function PlayersArrivalScreen({ arrival, now, onClose, ...reader }: Reader & { arrival: PlayersArrival; now: number | null; onClose: () => void }) {
  const picture = usePlayersPicture(reader, arrival.copyId);
  return <ArrivalScreen name={arrival.name} region={arrival.region} size={arrival.size} picture={picture} date={useArrivalDate(reader, now)} onClose={onClose} />;
}

/** On the arrival, or on the pop-up that asks over it. */
const ofArrival = (el: Element) => !!el.closest('.arrival') || !!el.closest('.dialog')?.querySelector('.arrival-ask');

/** Where the focus was before the arrivals that stand now, the newest first: the second of two gives it back for both. */
let cameFrom: HTMLElement[] = [];

/** The look of both. `onClose`: a tap anywhere closes it (a player's). */
function ArrivalScreen({ name, region, size, picture, date, onClose, children }: { name: string; region: string | null; size: string | null; picture: string | null; date: ReactNode; onClose?: () => void; children?: ReactNode }) {
  const screen = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<string | null>(null);
  useStackedFeet(screen);
  // The keys come here while it stands, then go back to where they were: a field half typed in, the button just tapped.
  // A pop-up that opens under it by itself gets them after it, not before: nobody sees its buttons.
  const [was] = useState(() => ({ focus: [document.activeElement, ...cameFrom].filter((el) => el instanceof HTMLElement && !ofArrival(el)) as HTMLElement[] }));
  useLayoutEffect(() => {
    const own = screen.current!;
    own.focus({ preventScroll: true });
    const taken = ({ target }: FocusEvent) => {
      if (!(target instanceof HTMLElement) || ofArrival(target)) return;
      was.focus = [target, ...was.focus];
      (document.querySelector('.arrival-ask')?.closest<HTMLElement>('.dialog') ?? own).focus({ preventScroll: true });
    };
    document.addEventListener('focusin', taken);
    cameFrom = was.focus;
    return () => {
      document.removeEventListener('focusin', taken);
      cameFrom = was.focus;
      queueMicrotask(() => {
        // Another arrival has come in its place: that one gives the focus back.
        if (document.querySelector('.arrival')) return;
        cameFrom = [];
        giveFocusBack(was.focus);
      });
    };
  }, [was]);
  function keys(event: KeyboardEvent) {
    event.stopPropagation();
    if (event.key === 'Escape') return onClose?.();
    if (event.key !== 'Tab') return;
    const buttons = [...screen.current!.querySelectorAll('button')];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    event.preventDefault();
    buttons[(at + (event.shiftKey ? Math.max(at, 0) - at + buttons.length - 1 : 1)) % buttons.length]!.focus();
  }
  return createPortal(
    <div ref={screen} className="arrival book-faces" role="dialog" aria-modal="true" aria-labelledby="arrival-name" tabIndex={-1} onClick={onClose} onKeyDown={keys}>
      <div className="arrival__art">
        <Skyline name={name} size={skylineSizeOf(size)} />
        {picture && <img className={`arrival__picture${shown === picture ? ' arrival__picture--shown' : ''}`} src={picture} alt="" onLoad={() => setShown(picture)} />}
      </div>
      <div className="arrival__foot">
        <div className="arrival__words">
          {region && (
            <p className="arrival__line">
              <SmallName>{region}</SmallName>
            </p>
          )}
          <h1 id="arrival-name" className="arrival__name" style={{ '--arrival-letters': lettersOnLine(name) } as CSSProperties}>
            {name}
          </h1>
          {typeof date === 'string' || date === null ? (
            <p className="arrival__line">
              <SmallName>{date}</SmallName>
            </p>
          ) : (
            date
          )}
        </div>
        {children}
      </div>
      {onClose && <CloseButton className="arrival__close" onClose={onClose} />}
    </div>,
    document.body,
  );
}

/** How many letters the name's longest line needs, on three lines at most: its size follows (TownArrival.css). */
export function lettersOnLine(name: string): number {
  const words = name.split(/\s+|(?<=-)/).map((word) => word.length);
  return Math.max(Math.ceil(name.length / 3), name.length <= 14 ? name.length : 14, ...words);
}

/** "Day 14, 14 Reedmonth"; "Day 14" with no calendar; null until read; with no answer it says so, with Try again. */
function useArrivalDate({ db, user, campaignId }: Reader, now: number | null): ReactNode {
  const [words, setWords] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (now === null) return;
    let live = true;
    void Promise.all([loadCampaignSetting(db, user.id, campaignId), loadCampaignSettings(db, campaignId)]).catch(() => [null, null] as const).then(([setting, settings]) => {
      if (!live) return;
      // Without the settings the day would be counted in another unit of time.
      setFailed(!setting || !settings);
      if (!setting || !settings) return;
      const day = `Day ${campaignDay(now, campaignUnits(settings, setting.rulesSets))}`;
      const date = sinceWords(now, setting, settings);
      setWords(date === null || date === day ? day : `${day}, ${date}`);
    });
    return () => {
      live = false;
    };
  }, [db, user.id, campaignId, now, tries]);
  if (words === null && failed)
    return (
      // A player's tap anywhere closes the arrival; this one reads again.
      <div onClick={(event) => event.stopPropagation()}>
        <NotRead
          what="the date"
          onRetry={() => {
            setFailed(false);
            setTries((n) => n + 1);
          }}
        />
      </div>
    );
  return words;
}

/** How long a failed copy of the picture waits before it is made again (ms). */
const COPY_AGAIN = 3000;

/**
 * The town's own picture, read from the pack; and, once for an arrival that has none, the copy that players get. A step
 * that fails leaves the skyline, here or with the players: the arrival waits for no picture.
 */
function useGmPicture({ db, user, campaignId }: Reader, { id, picturePath, copied }: GmArrival): string | null {
  const [src, setSrc] = useState<string | null>(null);
  const copyWanted = useRef(!copied);
  useEffect(() => {
    if (!picturePath) return;
    let live = true;
    let made: string | null = null;
    void loadPackPicture(db, picturePath)
      .catch(() => null)
      .then(async (image) => {
        if (!live || !image) return;
        made = URL.createObjectURL(image);
        setSrc(made);
        if (!copyWanted.current) return;
        copyWanted.current = false;
        // Three tries at most, while the arrival stands: after them the players keep the skyline.
        let copyId: string | null = null;
        for (let tries = 0; live && tries < 3; tries += 1) {
          if (tries > 0) await new Promise((resolve) => setTimeout(resolve, COPY_AGAIN));
          if (!copyId) {
            const copy = await runCommand(registry, db, user, addPictureCopy, { campaignId, image });
            if (!copy.ok) continue;
            copyId = copy.value;
          }
          if ((await runCommand(registry, db, user, addArrivalPicture, { campaignId, arrivalId: id, copyId })).ok) return;
        }
      });
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [db, user, campaignId, id, picturePath]);
  return src;
}

/** The players' copy, by its link; null: none yet, or it can't be read. */
function usePlayersPicture({ db, campaignId }: Reader, copyId: string | null): string | null {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!copyId) return;
    let live = true;
    const path = assetPath(campaignId, copyId);
    void fileLinks(db, [path]).then(
      (links) => live && setSrc(links.get(path) ?? null),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [db, campaignId, copyId]);
  return src;
}
