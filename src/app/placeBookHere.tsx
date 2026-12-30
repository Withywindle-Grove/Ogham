// The book of the place a page shows: what is read of it, and what a tap on it opens (#2303; it stood in GmPlacePage.tsx).
// The page keeps the drawing. The GM's place page uses it; a town's page (#2246) uses the same, and copies nothing.
//   * `Standing` says where the reader stands, and `refusedAt` what is refused there: the one place that says it.
//   * `usePlaceReads` reads the entry of the party's place, its tables, the chain of places above the card's own place, and
//     the place read ahead.
//   * `useBookTaps` opens what a box, a row or a table of the book names, and holds the sheets it opened.
import { useEffect, useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { BookTap } from '../modules/expedition/bookRows.ts';
import { readPlaceFacts, type PlaceFacts } from '../modules/expedition/placeFacts.ts';
import { readablePlaceEntry, type WholePlaceEntry } from '../modules/expedition/placeFromPack.ts';
import { shownLineFirst } from '../modules/expedition/pieceNames.ts';
import { loadPackTables, placeEntryAtHand, type CouldNotRead, type Piece, type Place } from '../modules/expedition/placePlay.ts';
import { loadPlaceChain, type ChainEntry, type PlaceRule } from '../modules/expedition/placeRules.ts';
import type { PackPlace } from '../modules/expedition/placeTree.ts';
import { loadReadAhead, type ReadAhead } from '../modules/expedition/readAhead.ts';
import type { ReadTable } from '../modules/expedition/tables.ts';
import type { BookLinks } from '../ui/bookLinks.ts';
import { useBookGiving, type BookGiving, type GoneLog } from './bookGiving.tsx';
import { useBookDetail } from './bookItemTap.tsx';
import { useRulesEpoch } from './campaignSetting.ts';
import { CreatureSheet, type EntrySheetAt } from './EntrySheet.tsx';
import { entryWordsOf, type EntryWords } from './entryWords.ts';
import { useBookLinks } from './bookLinkTaps.ts';
import type { useHoards } from './HoardSheet.tsx';
import type { useMeetAtPlace } from './MeetAtPlace.tsx';
import { personIdOf, type HeldThingAt, type usePersonThings } from './PersonSheet.tsx';
import type { BookEntry } from './PlaceBook.tsx';
import type { AtHandRead } from './placeLinesAtHand.ts';
import { entryToMeet, foesToMeet, type Meetable } from './placeMeet.ts';
import { openedTable, PlaceTableSheet, type OpenedTable, type RowFoes } from './PlaceTableSheet.tsx';
import { WhoSlippedSheet } from './WhoSlippedSheet.tsx';

/** Where the reader of the book stands. */
export interface Standing {
  /** Reading a place the party isn't in. */
  ahead: boolean;
  /** An expedition is under way. */
  underWay: boolean;
  /** The party's move is shown and its answer is not in: nothing of the new place may be shown or changed yet (#2302). */
  coming?: boolean;
  /** The eyes work wherever the reader stands (a town's page, #2246). Left out: only where the party is, on an expedition. */
  eyesAnywhere?: boolean;
}

/** What a tap on the book asks for. */
export type BookDeed =
  /** Show something to the players. */
  | 'eye'
  /** Share a Knowledge section, on the Region sheet; its rules and switches are `region`. */
  | 'section'
  | 'region'
  /** Start an encounter with who a box or a row names. */
  | 'fight'
  /** Open the treasure that stands here. */
  | 'hoard'
  /** Say who a rule caught. */
  | 'hit'
  /** Change a trap. */
  | 'trap'
  /** Use what a creature's or a person's sheet, or a table read ahead, hands out. */
  | 'use';

/** A refusal's pop-up: a short title, and why. */
export interface Refusal {
  title: string;
  why: string;
}

/**
 * The pop-up a tap on an eye (or on any change to the place) opens while reading ahead (the driver's ruling "A",
 * 2026-11-19: never a disabled button; the blocked action's pattern in 06: a short title, why, the way forward). The
 * words are a ⚑ for Francis.
 */
export const NOT_HERE = { title: "The party isn't here", why: "You're reading ahead. Show and change what is here once the party arrives." } as const;
/**
 * In town between expeditions (piece E, TC1; story 8): Move on and an eye stay tappable and open these pop-ups, which
 * write nothing (the database refuses a show while no expedition is under way). The words are a ⚑ for Francis.
 */
export const NOT_UNDER_WAY = { title: 'No expedition under way', why: 'The party is in town. Move on works on an expedition: open ⋯ and tap Start expedition.' } as const;
/** A tap at a place the party's move has shown before the database agreed (#2302): the strip's own words for a save under way. */
export const STILL_SAVING = { title: 'Still saving…', why: '' } as const;
export const NOT_SHOWN_YET = { title: 'Not shown yet', why: 'Players are shown things during an expedition: open ⋯ and tap Start expedition.' } as const;

/** What is refused between expeditions, and the words that say so. Treasure still opens, and a sheet's buttons work. */
const BETWEEN: Partial<Record<BookDeed, Refusal>> = {
  eye: NOT_SHOWN_YET,
  section: NOT_SHOWN_YET,
  fight: { title: NOT_UNDER_WAY.title, why: 'Encounters start during an expedition: open ⋯ and tap Start expedition.' },
  hit: { title: NOT_UNDER_WAY.title, why: 'A place’s rules catch people during an expedition: open ⋯ and tap Start expedition.' },
  trap: { title: NOT_UNDER_WAY.title, why: 'A trap changes during an expedition: open ⋯ and tap Start expedition.' },
};

/** Why `deed` does nothing where the reader stands; null when it works. */
export function refusedAt({ ahead, underWay, coming = false, eyesAnywhere = false }: Standing, deed: BookDeed): Refusal | null {
  if (coming) return STILL_SAVING;
  if (deed === 'eye' && eyesAnywhere) return null;
  const between = underWay ? null : (BETWEEN[deed] ?? null);
  // The database refuses a share between expeditions wherever the section belongs, so that is what is said first.
  if (deed === 'section') return between ?? (ahead ? NOT_HERE : null);
  return ahead ? NOT_HERE : between;
}

/** A box that names what no attached pack has, and a hoard with nothing to hand out. */
const NOT_IN_PACKS = 'That isn’t in your packs.';
const NO_FIND = 'There is nothing to hand out here.';
const STILL_READING = 'Still reading the pack…';

/** A pack's place, as its ids name it. */
type PackAt = Pick<PackPlace, 'packId' | 'entryId'>;

/** What is read of the party's place and of the place read ahead. */
export interface PlaceReads {
  /** The party's place's entry; null while it is read, when it can't be, and at a place that is no pack's. */
  entry: WholePlaceEntry | null;
  /** The entry's read has not ended. */
  entryComing: boolean;
  facts: PlaceFacts | null;
  /** The tables the place names; null while they are read. */
  tables: Map<string, ReadTable> | CouldNotRead | null;
  /** The place read ahead: its entry and its page; null while they are read. */
  ahead: { entry: WholePlaceEntry | null; page: ReadAhead | null } | null;
  retryAhead: () => void;
  /** The card's own place (the one read ahead, else the party's) and the places it sits in; none while they are read. */
  chain: ChainEntry[];
  chainComing: boolean;
  /** The party's own place's, whatever the card reads. */
  partyChain: ChainEntry[];
  /** The same; null while it is read or when it can't be (the ⋯ menu's Exploration row then can't tell a town). */
  partyChainRead: ChainEntry[] | null;
  /** Counts the tries, for a page's own reads of the pack; `retry` reads the pack's parts again (#969). */
  tries: number;
  retry: () => void;
}

/** What a sheet's buttons and its picture's eye say in place of acting where the reader stands; null: they work. */
export function sheetHeld(standing: Standing, explain: (title: string, why: string, button?: Element | null) => void): Pick<EntrySheetAt, 'held' | 'eyeHeld'> {
  const heldFor = (deed: BookDeed) => {
    const no = refusedAt(standing, deed);
    return no && ((from: Element | null) => explain(no.title, no.why, from));
  };
  return { held: heldFor('use'), eyeHeld: heldFor('eye') };
}

const NO_CHAIN: ChainEntry[] = [];

export function usePlaceReads({ db, userId, campaignId, party, reading, again = false }: { db: Db; userId: string; campaignId: string; party: PackAt | null; reading: PackAt | null; /** The Exploration pop-up is open: as it opens or shuts, a chain of the party's place that failed is read again. */ again?: boolean }): PlaceReads {
  // The kept entries were forgotten (a pack changed, attached or removed): the place's words are read again (#2299).
  const rulesEpoch = useRulesEpoch(campaignId);
  // The place read ahead: its pack entry, and its page (the campaign's place for it, else composed from the pack).
  const aheadKey = reading ? `${reading.packId}/${reading.entryId}` : '';
  const [aheadTry, setAheadTry] = useState(0);
  const [ahead, setAhead] = useState<{ key: string; entry: WholePlaceEntry | null; page: ReadAhead | null } | null>(null);
  useEffect(() => {
    if (!reading) return;
    let live = true;
    void (async () => {
      const found = await placeEntryAtHand(db, { userId, campaignId }, reading.packId, reading.entryId);
      // The page is composed from what players may read, as a place made from it is; the card shows the GM the whole entry.
      const page = found ? await loadReadAhead(db, campaignId, readablePlaceEntry(found)) : null;
      if (live) setAhead({ key: `${aheadKey}#${aheadTry}`, entry: found, page });
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack and entry; a try, or a change of the rules, reads it again
  }, [db, userId, campaignId, aheadKey, aheadTry, rulesEpoch]);

  // The party's place's entry: the place's line, its Knowledge, its tables, its page.
  const [tries, setTries] = useState(0);
  const partyKey = party ? `${party.packId}/${party.entryId}` : '';
  const [read, setRead] = useState<{ key: string; entry: WholePlaceEntry | null } | null>(null);
  useEffect(() => {
    if (!party) return;
    let live = true;
    void placeEntryAtHand(db, { userId, campaignId }, party.packId, party.entryId).then((found) => live && setRead({ key: partyKey, entry: found }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack and entry; a try, or a change of the rules, reads it again
  }, [db, userId, campaignId, partyKey, tries, rulesEpoch]);
  const entry = read?.key === partyKey ? read.entry : null;
  const facts = entry ? readPlaceFacts(entry.data) : null;

  const tableKey = facts && party ? `${party.packId}:${facts.tableIds.join(',')}#${tries}` : '';
  const [tables, setTables] = useState<{ key: string; tables: Map<string, ReadTable> | CouldNotRead } | null>(null);
  useEffect(() => {
    if (!tableKey || !facts || !party) return;
    let live = true;
    void loadPackTables(db, party.packId, facts.tableIds).then((found) => live && setTables({ key: tableKey, tables: found }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack, the tables and the try
  }, [db, tableKey]);

  // The place's rules and its own check, and those of the places it sits in (rg-4, mc-51): the card's own place, so
  // reading ahead shows the read place's Rules.
  const chainOf = reading ?? party;
  const chainKey = chainOf ? `${chainOf.packId}/${chainOf.entryId}` : '';
  const [chains, setChains] = useState<Readonly<Record<string, ChainEntry[] | null>>>({});
  useEffect(() => {
    if (!chainOf) return;
    let live = true;
    void loadPlaceChain(db, chainOf.packId, chainOf.entryId).then((found) => live && setChains((had) => ({ ...had, [chainKey]: found })));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the pack and entry
  }, [db, chainKey]);
  // The party's own place too, for the ⋯ menu's Exploration row: while the card reads ahead, and again as its pop-up opens
  // or shuts where the read failed (null).
  useEffect(() => {
    if (!party || chains[partyKey] || (partyKey === chainKey && chains[partyKey] === undefined)) return;
    let live = true;
    void loadPlaceChain(db, party.packId, party.entryId).then((found) => live && setChains((had) => ({ ...had, [partyKey]: found })));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the keys name the places; the pop-up's opening tries again
  }, [db, partyKey, chainKey, again]);

  return {
    entry,
    entryComing: read?.key !== partyKey,
    facts,
    tables: tables?.key === tableKey ? tables.tables : null,
    ahead: reading && ahead?.key === `${aheadKey}#${aheadTry}` ? ahead : null,
    retryAhead: () => setAheadTry((n) => n + 1),
    chain: chains[chainKey] ?? NO_CHAIN,
    chainComing: chains[chainKey] === undefined,
    partyChain: chains[partyKey] ?? NO_CHAIN,
    partyChainRead: chains[partyKey] ?? null,
    tries,
    retry: () => setTries((n) => n + 1),
  };
}

export interface BookTaps {
  /** A tap on a box of the card's words. */
  tapBox: (tap: BookTap<BookEntry>, button: Element) => void;
  /** A creature's or a person's sheet, from the card's pack first. Its Fight closes it, unless it says why not. */
  openEntry: (kind: 'statBlock' | 'npc', id: string, button: Element, box?: RowFoes, home?: string | null) => void;
  /** A table's rows (97-G34): one the card's words name, or one of the party's own place (Tables). */
  openRows: (tableId: string, from: 'card' | 'party', button: Element | null, home?: string | null) => void;
  /** What a link in the card's words opens (#2355), and which it can. */
  links: BookLinks;
  /** What a tap on a box or a row can give (#2383): the card draws its sign. */
  giving: BookGiving;
  /** A creature's sheet is open: it holds the accent. */
  creatureOpen: boolean;
  /** What the taps opened; drawn once on the page. */
  sheets: ReactNode;
}

/** What a tap on the book opens until its own ticket (#1673 to #1675, #1678): what stands behind it today. */
export function useBookTaps({
  db,
  user,
  campaignId,
  group,
  standing,
  place,
  pieces,
  chain,
  read,
  packs,
  linked,
  cardData,
  hoards,
  person,
  meeting,
  explain,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  group: number;
  standing: Standing;
  /** The party's place and its pieces. */
  place: Pick<Place, 'id' | 'pack'> | null;
  pieces: readonly Piece[];
  /** The card's own place first, then those it sits in (`PlaceReads.chain`). */
  chain: readonly ChainEntry[];
  /** The campaign's entries; null while they are read. */
  read: AtHandRead | null;
  /** The pack of the card's own words, and of the party's place. */
  packs: { card: string | null; party: string | null };
  /** The packs' places, the card's own (`shown`), and what a linked one opens: its page read ahead. */
  linked: { places: readonly PackPlace[] | null; shown: PackPlace | null; onPlace: (place: PackPlace) => void };
  /** The card's own entry. */
  cardData: Record<string, unknown> | null;
  hoards: Pick<ReturnType<typeof useHoards>, 'itemNamed' | 'hoardNamed' | 'hoardGiving' | 'itemGiving'> & { log: GoneLog | null };
  person: Pick<ReturnType<typeof usePersonThings>, 'open' | 'close' | 'log'>;
  meeting: Pick<ReturnType<typeof useMeetAtPlace>, 'meet'>;
  explain: (title: string, why: string, button?: Element | null) => void;
  onChanged: () => void;
}): BookTaps {
  const [creature, setCreature] = useState<{ words: EntryWords; who: Meetable[] } | null>(null);
  const [openTable, setOpenTable] = useState<(OpenedTable & { ahead: boolean }) | null>(null);
  /** The rule whose box asks who it caught, at the place it was opened at. */
  const [hitting, setHitting] = useState<{ placeId: string; entryId: string; rule: PlaceRule } | null>(null);

  const say = (refusal: Refusal, button?: Element | null) => explain(refusal.title, refusal.why, button);
  /** Says why the deed does nothing here; false when it works. Read ahead, the pop-up stands in the middle. */
  const refuses = (deed: BookDeed, button: Element | null): boolean => {
    const no = refusedAt(standing, deed);
    if (no) say(no, standing.ahead ? null : button);
    return no !== null;
  };
  // Where the reader stands now, not when a sheet opened: a move's answer lets its buttons go.
  const sheetAt: EntrySheetAt = { db, user, campaignId, group, explain, ...sheetHeld(standing, explain) };

  /** Opens the encounter panel with them, wherever the card reads; false when it says why not. */
  const meetWho = (foes: Meetable[], button: Element | null): boolean => {
    const no = refusedAt({ ...standing, ahead: false }, 'fight');
    if (no) say(no, button);
    else if (foes.length === 0) explain(NOT_IN_PACKS, '', button);
    else meeting.meet(foes, button, false);
    return !no && foes.length > 0;
  };
  const meetFoes = (named: RowFoes, button: Element | null) => meetWho(foesToMeet(named), button);

  /** `held`: a thing of the person's, opened in place of their sheet (#2356). */
  const openEntry = (kind: 'statBlock' | 'npc', id: string, button: Element, box?: RowFoes, home = packs.card, held?: HeldThingAt) => {
    if (!read) return explain(STILL_READING, '', button);
    const words = entryWordsOf(read, home, kind, id);
    const who = entryToMeet(read, home, cardData ?? {}, kind, id, box);
    if (!words) return explain(NOT_IN_PACKS, '', button);
    if (kind === 'statBlock') return setCreature({ words, who });
    const piece = standing.ahead ? null : shownLineFirst(pieces.filter((p) => personIdOf(p) === id));
    person.open({ words, piece, at: sheetAt, onFight: (from) => fight(who, from, person.close) }, held);
  };
  /** A sheet's Fight: the panel opens with them and the sheet closes, unless it says why not. */
  const fight = (who: Meetable[], from: Element, close: () => void) => {
    if (sheetAt.held) sheetAt.held(from);
    else if (meetWho(who, from)) close();
  };

  /** An item's own words, from the card's pack first; the pop-up from the box where no attached pack has it. */
  const detail = useBookDetail(read, { reading: (at) => explain(STILL_READING, '', at), notInPacks: (at) => explain(NOT_IN_PACKS, '', at) });

  const openRows: BookTaps['openRows'] = (tableId, from, button, home = packs[from]) => {
    if (!read) return explain(STILL_READING, '', button);
    const opened = openedTable(read, home, tableId);
    if (opened) setOpenTable({ ...opened, ahead: from === 'card' && standing.ahead });
    else explain(NOT_IN_PACKS, '', button);
  };

  /** Asks who a rule's box caught (97-G33); for a rule of the party's own place, as `rule.hit` takes it. */
  const openHits = (rule: PlaceRule | null, button: Element) => {
    if (!rule) return explain(NOT_IN_PACKS, '', button);
    if (refuses('hit', button)) return;
    if (place?.pack) setHitting({ placeId: place.id, entryId: chain[0]?.entryId ?? place.pack.entryId, rule });
  };

  /** Treasure still here is given or destroyed from its own sheet (#1674), a thing a person here holds is given from its own words (#2356); any other is read. */
  const openItem = (id: string, button: Element, home = packs.card) => {
    const open = refusedAt(standing, 'hoard') ? null : hoards.itemNamed(id);
    if (open) return open();
    const people = cardData && standing.underWay && !refusedAt(standing, 'hoard') ? { pack: packs.party, data: cardData, pieces } : null;
    detail.readItem(id, button, home, people, (personId, thing) => openEntry('npc', personId, button, undefined, packs.party, thing));
  };
  const links = useBookLinks({ read, card: packs.card, ...linked }, { openEntry, openItem, openDetail: detail.open, openTable: (id, at, home) => openRows(id, 'card', at, home) });

  const giving = useBookGiving({ read, packs, cardData, pieces, placeId: place?.id ?? null, standing, hoards, log: person.log ?? hoards.log });

  const tapBox: BookTaps['tapBox'] = (tap, button) => {
    switch (tap.kind) {
      case 'fight':
        if (!refuses('fight', button)) meetFoes(tap.foes, button);
        return;
      case 'npc':
        return openEntry('npc', tap.id, button);
      case 'item':
        return openItem(tap.entry?.packEntryId ?? tap.id, button);
      case 'rule':
        return openHits(tap.rule, button);
      case 'hoard': {
        if (refuses('hoard', button)) return;
        const open = hoards.hoardNamed(tap.name);
        return open ? open() : explain(NO_FIND, '', button);
      }
    }
  };

  const sheets = (
    <>
      {detail.sheet}
      {creature && <CreatureSheet words={creature.words} at={sheetAt} onFight={(from) => fight(creature.who, from, () => setCreature(null))} onClose={() => setCreature(null)} />}
      {openTable && <PlaceTableSheet db={db} user={user} campaignId={campaignId} opened={openTable} held={openTable.ahead || standing.coming ? () => say(refusedAt(standing, 'use') ?? NOT_HERE) : null} onFoes={meetFoes} explain={explain} onClose={() => setOpenTable(null)} />}
      {hitting && hitting.placeId === place?.id && !refusedAt(standing, 'hit') && (
        <WhoSlippedSheet db={db} user={user} campaignId={campaignId} group={group} {...hitting} explain={explain} onDone={onChanged} onClose={() => setHitting(null)} />
      )}
    </>
  );
  return { tapBox, openEntry, openRows, links, giving, creatureOpen: creature !== null, sheets };
}
