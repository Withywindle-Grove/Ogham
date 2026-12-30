// Lodgings and food, the GM's (#2269; docs/specs/town.md, TWN11; picture M91): the rows that a player of this inn can
// read, who sleeps in each room, and an eye on each special line. It has no other button. A line that sells a thing for
// a pack is a service of the town, not the inn's (#2264), so it is not here.
import { useRef, useState } from 'react';
import { ok, runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { PartyMember } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import { hideBookRow, showBookRow } from '../modules/expedition/bookRowShows.ts';
import { loadGmInn, type GmInn, type GmInnRow } from '../modules/requests/townInn.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { EyeToggle } from '../ui/parts.tsx';
import { useEyeTaps } from './eyeTaps.tsx';
import { INN_TITLE, InnList, priceLine, RowName, useInn, useRowWords } from './innParts.tsx';
import { circleInitials } from './partyCircles.ts';
import { Portrait } from './Portrait.tsx';
import { registry } from './services.ts';

/** A town's lines are shown for the whole campaign: the database keeps them under no group, whichever is named. */
const GROUP = 1;

export interface GmInnPlace {
  /** The inn's row in the town's names (`TownPlaceRef.key`). */
  key: string;
  /** The inn's own places row; null while it is not in the campaign. */
  placeId: string | null;
  /** Makes that row: the first eye that opens needs it. */
  make: () => Promise<CommandResult<{ id: string }>>;
}

export function GmInnPopUp({ db, user, campaignId, townId, place, onClose }: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The settlement's places row. */
  townId: string;
  place: GmInnPlace;
  onClose: () => void;
}) {
  const { held, online, instead, change } = useInn<GmInn>({
    db,
    user,
    campaignId,
    at: `${townId}|${place.key}`,
    load: () => loadGmInn(db, { campaignId, townId, key: place.key }),
    needsPeople: (inn) => inn.sleepers.length > 0,
  });
  const { explain, sheet } = useBlockedSheet();
  const { asked, tap, glowClass } = useEyeTaps(explain);
  const [made, setMade] = useState<string | null>(null);
  const making = useRef<Promise<CommandResult<{ id: string }>> | null>(null);
  const words = useRowWords(db, campaignId, held?.setting ?? null);

  /** The inn's row, made once however many eyes are tapped. */
  async function placeId(): Promise<CommandResult<string>> {
    const known = place.placeId ?? made;
    if (known) return ok(known);
    making.current ??= place.make();
    const done = await making.current;
    making.current = done.ok ? making.current : null;
    if (!done.ok) return done;
    setMade(done.value.id);
    return ok(done.value.id);
  }

  function tapEye(row: GmInnRow) {
    if (!online) return explain('This needs a connection.', 'Nothing changed.', tappedButton());
    if (row.item === null) return explain('Players can’t read this line.', 'The pack names no item for it.', tappedButton());
    void tap(
      row.ref,
      row.shown,
      async (show) => {
        const at = await placeId();
        return at.ok ? runCommand(registry, db, user, show ? showBookRow : hideBookRow, { campaignId, placeId: at.value, group: GROUP, rowId: row.ref }) : at;
      },
      (shown) => {
        const seen = (rows: GmInnRow[]) => rows.map((one) => (one.ref === row.ref ? { ...one, shown } : one));
        change((inn) => ({ ...inn, rooms: seen(inn.rooms), food: seen(inn.food) }));
      },
    );
  }

  function list(label: 'Rooms' | 'Food and more', heads: readonly string[], rows: GmInnRow[], inn: GmInn) {
    if (rows.length === 0) return null;
    const { setting, party } = held!;
    const guests = guestsOf(inn, party);
    const letters = circleInitials([...guests.values()].flat());
    return (
      <InnList label={label} kind="gm" heads={heads}>
        {rows.map((row) => {
          const here = guests.get(row.ref) ?? [];
          return (
            <div key={row.ref} role="row" className={glowClass('inn-list__row', row.ref)}>
              <RowName row={row} room={label === 'Rooms'} onOpen={words.open(row)} />
              <span role="cell" className="inn-list__who">
                {here.map((one) => (
                  <span key={one.id} role="img" aria-label={one.name} title={one.name}>
                    <Portrait db={db} campaignId={campaignId} assetId={one.portraitAssetId} name={one.name} initials={letters.get(one.id) ?? '?'} size="small" />
                  </span>
                ))}
              </span>
              <span role="cell" className="inn-list__price">
                {row.price ? priceLine(setting, row.price) : 'Ask'}
              </span>
              <span role="cell" className="inn-list__eye">
                {row.special && <EyeToggle label={`Players see ${row.name}`} shown={asked.get(row.ref) ?? row.shown} onChange={() => tapEye(row)} />}
              </span>
            </div>
          );
        })}
      </InnList>
    );
  }

  const inn = held?.inn;
  const sold = (rows: GmInnRow[]) => rows.filter((row) => !row.thing);
  // A room that the inn no longer offers still has its guests.
  const rooms = inn ? [...lostRooms(inn), ...sold(inn.rooms)] : [];
  const food = inn ? sold(inn.food) : [];
  return (
    <>
      <Dialog label={INN_TITLE} wide onClose={onClose}>
        <div className="inn">
          {instead}
          {inn && list('Rooms', ['Room', '', 'A night', ''], rooms, inn)}
          {inn && list('Food and more', ['Food and more', '', 'Price', ''], food, inn)}
          {inn && rooms.length === 0 && food.length === 0 && <p className="inn__empty">The pack gives this inn no rooms and no food.</p>}
        </div>
      </Dialog>
      {words.sheet}
      {sheet}
    </>
  );
}

/** Who sleeps in each room, by the room's row: the one who took it, then those who share it. */
function guestsOf(inn: GmInn, party: readonly PartyMember[]): Map<string, PartyMember[]> {
  const guests = new Map<string, PartyMember[]>();
  for (const { ref, actorId, sharerIds } of inn.sleepers) {
    const found = [actorId, ...sharerIds].flatMap((id) => party.find((one) => one.id === id) ?? []);
    guests.set(ref, [...(guests.get(ref) ?? []), ...found]);
  }
  return guests;
}

function lostRooms(inn: GmInn): GmInnRow[] {
  const lost = inn.sleepers.filter((room, n) => !inn.rooms.some((row) => row.ref === room.ref) && inn.sleepers.findIndex((one) => one.ref === room.ref) === n);
  return lost.map(({ ref, name, price }) => ({ ref, name, price, item: null, note: '', per: '', sleeps: null, quality: null, special: false, shown: true, face: null, thing: false }));
}
