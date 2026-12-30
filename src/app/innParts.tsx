// What the two pop-ups of an inn share (#2269; docs/specs/town.md, TWN11; pictures M90 to M92): the read when they open
// and its states, and the parts of a row. InnPopUp.tsx is the player's, GmInnPopUp.tsx the GM's.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import { loadParty, type PartyMember } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import { denominationsOf, priceWords } from '../modules/inventory/coinWords.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/settingInPlay.ts';
import type { Coins } from '../modules/requests/townShops.ts';
import type { InnRow } from '../modules/requests/townInn.ts';
import { useOnline } from '../ui/creation.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { ItemEntry } from './ItemEntry.tsx';
import { circleInitials } from './partyCircles.ts';
import { Portrait } from './Portrait.tsx';
import { LinkedNote, useLinkDetails } from './LinkedNote.tsx';
import './InnPopUp.css';

export const INN_TITLE = 'Lodgings and food';

interface Held<T> {
  /** Null: there is nothing to read, and nobody says why. */
  inn: T | null;
  setting: CampaignSetting;
  /** The party's names and portraits; empty when `needsPeople` said that none is drawn. */
  party: PartyMember[];
}

/**
 * An inn, read when its pop-up opens. `at` names what `load` reads. A read again after a change (`again`) keeps what is
 * drawn until its answer, and keeps it too when that read fails.
 */
export function useInn<T>({ db, user, campaignId, at, load, needsPeople }: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  at: string;
  load: () => Promise<{ inn: T | null } | null>;
  needsPeople: (inn: T) => boolean;
}) {
  const online = useOnline();
  const [held, setHeld] = useState<Held<T> | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!online) return;
    let live = true;
    const read = async (): Promise<Held<T> | null> => {
      const [answer, setting] = await Promise.all([load(), loadCampaignSetting(db, user.id, campaignId)]);
      if (!answer || !setting) return null;
      const party = answer.inn && needsPeople(answer.inn) ? await loadParty(db, campaignId) : [];
      return party && { inn: answer.inn, setting, party };
    };
    void read()
      .catch(() => null)
      .then((found) => {
        if (!live) return;
        if (found) setHeld(found);
        setFailed(!found);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `at` names all that `load` reads
  }, [db, user.id, campaignId, at, online, tries]);
  const again = useCallback(() => setTries((n) => n + 1), []);
  return {
    held,
    online,
    /** What stands in the pop-up while there is no inn to draw; null: there is one. */
    instead: held?.inn ? null : held ? (
      <p className="inn__empty">Nothing is offered here now.</p>
    ) : !online ? (
      <p className="inn__empty">You’re offline. {INN_TITLE} needs a connection.</p>
    ) : failed ? (
      <div className="inn__failed">
        <ErrorLine>Couldn’t read what this inn offers.</ErrorLine>
        <button
          type="button"
          className="button-secondary"
          onClick={() => {
            setFailed(false);
            again();
          }}
        >
          Try again
        </button>
      </div>
    ) : (
      <SkeletonRows rows={5} label="Reading the inn" />
    ),
    again,
    /** Draws a change that an answer told, with no read. */
    change: useCallback((next: (inn: T) => T) => setHeld((was) => (was?.inn ? { ...was, inn: next(was.inn) } : was)), []),
  };
}

export const isFree = (price: Coins): boolean => Object.values(price).every((amount) => amount === 0);
/** The setting's words for a price; "Free" for a price of 0. */
export const innPrice = (setting: CampaignSetting, price: Coins, times = 1): string => priceWords(denominationsOf(setting.rulesSets), price, times) || 'Free';
/** The price in a row's own column: it breaks between two coins, never between a number and its coin. */
export const priceLine = (setting: CampaignSetting, price: Coins): string => innPrice(setting, price).replace(/(\d) /g, '$1\u00a0');

/** The words of a row, opened by a tap on its name: its item's entry, its own note, or both. */
export function useRowWords(db: Db, campaignId: string, setting: CampaignSetting | null) {
  const [reading, setReading] = useState<InnRow | null>(null);
  const links = useLinkDetails(db, campaignId);
  const itemOf = (row: InnRow) => entryByRef(setting?.all, 'item', row.item);
  const item = reading && itemOf(reading);
  const note = reading?.note ? <LinkedNote text={reading.note} home={item?.packId ?? null} links={links} /> : null;
  const close = () => setReading(null);
  return {
    open: (row: InnRow) => (row.note || itemOf(row) ? () => setReading(row) : null),
    // It keeps its own form: a pop-up, not a part of the sheet that it opens from.
    sheet: reading && setting && (
      <SheetScope.Provider value={false}>
        {item ? (
          <ItemEntry item={{ ...item, name: reading.name }} rulesSets={setting.rulesSets} {...(reading.price ? { cost: innPrice(setting, reading.price) } : {})} extra={note ? <p>{note}</p> : undefined} links={links} onClose={close} />
        ) : (
          <Dialog label={reading.name} onClose={close}>
            <p>{note}</p>
          </Dialog>
        )}
      </SheetScope.Provider>
    ),
  };
}

/** One of the inn's two lists. `heads`: the words over its columns; '' for a column that has none. */
export function InnList({ label, kind, heads, children }: { label: string; kind: 'rooms' | 'food' | 'gm'; heads: readonly string[]; children: ReactNode }) {
  return (
    <div role="table" aria-label={label} className="inn-list" data-kind={kind}>
      <div role="row" className="inn-list__row inn-list__row--head">
        {heads.map((head, n) => (
          <span key={n} role="columnheader" className="inn-list__head">
            {head}
          </span>
        ))}
      </div>
      {children}
    </div>
  );
}

/** A row's name with a room's beds; a tap opens its words, where it has any. Under it its unit and `under`. */
export function RowName({ row, room = false, onOpen, under }: { row: Pick<InnRow, 'name' | 'sleeps' | 'per'>; room?: boolean; onOpen: (() => void) | null; under?: string }) {
  const words = row.sleeps ? `${row.name} (${row.sleeps}\u00a0${row.sleeps === 1 ? 'bed' : 'beds'})` : row.name;
  // The column over a room's price says "A night".
  const unit = row.per && !(room && /^nights?$/i.test(row.per)) ? `Per ${row.per}` : '';
  return (
    <div role="cell" className="inn-list__name">
      {onOpen ? (
        <button type="button" className="inn-list__open" onClick={onOpen}>
          <span>{words}</span>
        </button>
      ) : (
        <span>{words}</span>
      )}
      {[unit, under].filter(Boolean).map((line) => (
        <span key={line} className="inn-list__under">
          {line}
        </span>
      ))}
    </div>
  );
}

/** Who sleeps in a room that is shared, the one who pays first, the others in the party's order; nobody for a room that is not. */
export const sleepersOf = (party: readonly PartyMember[], room: { payerId: string; sharerIds: readonly string[] } | null): PartyMember[] =>
  room && room.sharerIds.length > 0 ? [...party.filter((one) => one.id === room.payerId), ...party.filter((one) => one.id !== room.payerId && room.sharerIds.includes(one.id))] : [];

/** Small circles, each with its name for a screen reader. `letters`: where more circles stand beside these. */
export function Sleepers({ db, campaignId, people, letters = circleInitials(people) }: { db: Db; campaignId: string; people: readonly PartyMember[]; letters?: ReadonlyMap<string, string> }) {
  return people.map((one) => (
    <span key={one.id} role="img" aria-label={one.name} title={one.name}>
      <Portrait db={db} campaignId={campaignId} assetId={one.portraitAssetId} name={one.name} initials={letters.get(one.id) ?? '?'} size="small" />
    </span>
  ));
}
