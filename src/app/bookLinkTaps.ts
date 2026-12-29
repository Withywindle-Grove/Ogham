// What a link in the GM's place text opens (#2355; Francis, 2026-12-28): a place its page read ahead, a creature its stat
// block, a person their sheet, a thing what its box's tap opens, a table its rows, a call to adventure the pop-up that
// asks who hears it (#2417), any other kind the words that a note's link opens (`linkDetail`). A link to what no pack in
// the campaign has, to a place not in play or to the place the card already shows opens nothing: it is words.
import { useMemo } from 'react';
import type { BookFoe } from '../modules/expedition/bookRows.ts';
import { tableEntriesOf } from '../modules/expedition/placeRules.ts';
import { listedPlaces, placeOf, type PackPlace } from '../modules/expedition/placeTree.ts';
import { readTable } from '../modules/expedition/tables.ts';
import type { Giving } from '../modules/expedition/treasureHere.ts';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import type { BookLinks } from '../ui/bookLinks.ts';
import { bookReader, linkDetail, type AtHandRead } from './placeLinesAtHand.ts';

/** The calls to adventure that the words link (#2417), by their pack's row and their id. */
export interface RequestLinks {
  /** Whether the campaign has this call to adventure. */
  has: (packId: string, id: string) => boolean;
  /** Whether it can be told here, or was told to anyone; 'none' at a place read ahead. */
  telling: (packId: string, id: string) => Giving;
  open: (packId: string, id: string, at: Element) => void;
}

/** The words that a note's link opens. */
type BookDetail = NonNullable<ReturnType<typeof linkDetail>>;

/** What a link opens; `home` the pack it is looked for in first. */
export type LinkTarget = { kind: 'place'; place: PackPlace } | { kind: 'statBlock' | 'npc' | 'item' | 'table'; id: string; home: string | null } | { kind: 'adventureHook'; id: string; packId: string } | { kind: 'detail'; detail: BookDetail };

/** Where the links of one card lead: each is looked up once and kept. `card` the pack of its words, `shown` its own place, `hasHook` the calls to adventure (`RequestLinks`). */
export function linkTargetsOf(read: AtHandRead | null, places: readonly PackPlace[] | null, card: string | null, shown: PackPlace | null, hasHook: RequestLinks['has'] = () => false): (link: LinkMark) => LinkTarget | null {
  const inPlay = listedPlaces(places ?? []);
  const targetOf = (link: LinkMark): LinkTarget | null => {
    const { kind, packId, id } = link;
    // Another pack is named by its `meta.id`; the entry must then be that pack's.
    const home = packId ? (read?.packs.find((p) => p.refId === packId || p.packId === packId)?.packId ?? null) : card;
    if (!read || (packId && home === null)) return null;
    const held = (found: { packId?: string } | null) => found !== null && (!packId || found.packId === home);
    switch (kind) {
      case 'place': {
        const place = home === null ? undefined : placeOf(inPlay, home, id);
        return place && place !== shown ? { kind, place } : null;
      }
      case 'statBlock':
      case 'npc':
      case 'item': {
        const { byRef, lineOf } = bookReader(read, home);
        const ref = `${kind}/${id}`;
        return held(byRef(ref)) && lineOf(ref) ? { kind, id, home } : null;
      }
      case 'table': {
        const table = tableEntriesOf(read.entries, home)(id);
        return table && held(table) && readTable(table.packEntryId, table.name, table.data) ? { kind, id, home } : null;
      }
      // In the pack that the link names, else the text's own, and in no other.
      case 'adventureHook':
        return home !== null && hasHook(home, id) ? { kind, id, packId: home } : null;
      default: {
        const detail = linkDetail(link, card, read);
        return detail && { kind: 'detail', detail };
      }
    }
  };
  const kept = new Map<string, LinkTarget | null>();
  return (link) => {
    const key = `${link.kind}/${link.packId}:${link.id}`;
    const known = kept.get(key);
    if (known !== undefined) return known;
    const target = targetOf(link);
    kept.set(key, target);
    return target;
  };
}

type Foes = readonly BookFoe<AtHandRead['entries'][number]>[];

/** What opens each kind: the same as a box's, a stat line's or a table's own tap. */
export interface LinkOpeners {
  openEntry: (kind: 'statBlock' | 'npc', id: string, at: Element, box: Foes | undefined, home: string | null) => void;
  openItem: (id: string, at: Element, home: string | null) => void;
  openTable: (id: string, at: Element, home: string | null) => void;
  openDetail: (detail: BookDetail) => void;
  /** What an item can give here (#2385). */
  itemGiving: (id: string, home: string | null) => Giving | null;
  /** The calls to adventure that the words link (#2417). */
  requests: RequestLinks;
}

export function useBookLinks({ read, card, places, shown, onPlace }: { read: AtHandRead | null; card: string | null; places: readonly PackPlace[] | null; shown: PackPlace | null; onPlace: (place: PackPlace) => void }, { openEntry, openItem, openTable, openDetail, itemGiving, requests }: LinkOpeners): BookLinks {
  const { has } = requests;
  const targetOf = useMemo(() => linkTargetsOf(read, places, card, shown, has), [read, places, card, shown, has]);
  return {
    canOpen: (link) => targetOf(link) !== null,
    giving: (link) => {
      const target = targetOf(link);
      return target?.kind === 'item' ? itemGiving(target.id, target.home) : null;
    },
    telling: (link) => {
      const target = targetOf(link);
      return target?.kind === 'adventureHook' ? requests.telling(target.packId, target.id) : null;
    },
    onOpen: (link, at, box) => {
      const target = targetOf(link);
      switch (target?.kind) {
        case 'place':
          return onPlace(target.place);
        case 'statBlock':
        case 'npc':
          // The card's own foes, so their entries are the campaign's.
          return openEntry(target.kind, target.id, at, box as Foes, target.home);
        case 'item':
          return openItem(target.id, at, target.home);
        case 'table':
          return openTable(target.id, at, target.home);
        case 'adventureHook':
          return requests.open(target.packId, target.id, at);
        case 'detail':
          return openDetail(target.detail);
      }
    },
  };
}
