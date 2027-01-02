// @vitest-environment jsdom
// The taps on a place's book, asked of their own module (#2303), not of the whole page. In plain words:
//   * what is refused where the reader stands (at the party's place, reading ahead, between expeditions), one table;
//   * a town's page can ask for eyes that work wherever the reader stands (#2246), and nothing else changes with it;
//   * a tap on a box, a row or a table does what it names, or says why not and does nothing.
// Invented names only.
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { BookTap } from '../modules/expedition/bookRows.ts';
import type { PlaceRule } from '../modules/expedition/placeRules.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import type { GoneLog } from './bookGiving.tsx';
import type { BookEntry } from './PlaceBook.tsx';
import { NOT_HERE, NOT_SHOWN_YET, NOT_THERE, NOT_UNDER_WAY, refusedAt, type BookDeed, type Standing } from './bookStanding.ts';
import { useBookTaps, type BookTaps } from './placeBookHere.tsx';
import type { AtHandRead } from './placeLinesAtHand.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(cleanup);

const HERE: Standing = { ahead: false, underWay: true };
const AHEAD: Standing = { ahead: true, underWay: true };
const BETWEEN: Standing = { ahead: false, underWay: false };
const AHEAD_BETWEEN: Standing = { ahead: true, underWay: false };

describe('what is refused where the reader stands (#2303)', () => {
  // Purpose: the whole table: at the party's place on an expedition nothing is refused; reading ahead everything that
  // changes the place is, but a line's eye, which waits for the party (#2388); between expeditions, what the database refuses then, and no more. A share between expeditions
  // says that first, ahead or not.
  it.each<[BookDeed, string | null, string | null, string | null]>([
    ['eye', NOT_HERE.title, NOT_SHOWN_YET.title, NOT_HERE.title],
    ['line', null, NOT_SHOWN_YET.title, null],
    ['section', NOT_HERE.title, NOT_SHOWN_YET.title, NOT_SHOWN_YET.title],
    ['region', NOT_HERE.title, null, NOT_HERE.title],
    ['fight', NOT_HERE.title, NOT_UNDER_WAY.title, NOT_HERE.title],
    ['hoard', NOT_HERE.title, null, NOT_HERE.title],
    ['hit', NOT_HERE.title, NOT_UNDER_WAY.title, NOT_HERE.title],
    ['trap', NOT_HERE.title, NOT_UNDER_WAY.title, NOT_HERE.title],
    ['use', NOT_HERE.title, null, NOT_HERE.title],
    ['tell', NOT_HERE.title, null, NOT_HERE.title],
  ])('%s: ahead %s, between %s, both %s', (deed, ahead, between, both) => {
    const title = (standing: Standing) => refusedAt(standing, deed)?.title ?? null;
    expect([title(HERE), title(AHEAD), title(BETWEEN), title(AHEAD_BETWEEN)]).toEqual([null, ahead, between, both]);
  });

  // Purpose (#2278): with `fightsAnywhere` a fight starts wherever the reader stands but while a move is saved, and every
  // other deed is refused as before.
  it('lets a town between expeditions start a fight, and refuses the same deeds as before', () => {
    for (const standing of [HERE, AHEAD, BETWEEN, AHEAD_BETWEEN]) {
      const town = { ...standing, fightsAnywhere: true };
      expect(refusedAt(town, 'fight')).toBeNull();
      expect(refusedAt({ ...town, coming: true }, 'fight')).not.toBeNull();
      for (const deed of ['eye', 'section', 'region', 'hoard', 'hit', 'trap', 'use'] as const) expect(refusedAt(town, deed)).toEqual(refusedAt(standing, deed));
    }
  });

  // Purpose (#2246): with `eyesAnywhere` an eye works reading ahead and between expeditions; everything else is refused
  // as before, and reading ahead the words no longer say that nothing can be shown.
  it('lets a town ask for eyes that work anywhere, and refuses the same deeds as before', () => {
    for (const standing of [HERE, AHEAD, BETWEEN, AHEAD_BETWEEN]) {
      const town = { ...standing, eyesAnywhere: true };
      expect(refusedAt(town, 'eye')).toBeNull();
      expect(refusedAt(town, 'line')).toBeNull();
      for (const deed of ['section', 'region', 'fight', 'hoard', 'hit', 'trap', 'use', 'tell'] as const) expect(refusedAt(town, deed)).toEqual(refusedAt(standing, deed) === NOT_HERE ? NOT_THERE : refusedAt(standing, deed));
    }
  });
});

const entry = (kind: string, packEntryId: string, name: string, data: Record<string, unknown>) => ({ packId: 'pack-fen', kind, packEntryId, name, data: { id: packEntryId, name, ...data } });
const READ: AtHandRead = {
  packs: [{ packId: 'pack-fen' }],
  entries: [
    entry('statBlock', 'bog-lurker', 'Bog lurker', { description: 'A grey shape.' }),
    entry('item', 'reed-flute', 'Reed flute', { description: 'It hums in the rain.' }),
    entry('table', 'fen-finds', 'Finds in the fen', { die: 'd4', rows: [{ min: 1, max: 4, result: 'Bog lurkers rise', statBlockId: 'bog-lurker' }] }),
  ],
};
const LURKER = READ.entries[0]!;
const RULE: PlaceRule = { id: 'slick-steps', name: 'Slick steps', blocks: [], button: null, gmOnly: false };

const fight: BookTap<BookEntry> = { kind: 'fight', foes: [{ statBlockId: 'bog-lurker', count: '2', entry: LURKER }] } as unknown as BookTap<BookEntry>;
const box = (id: string): BookTap<BookEntry> => ({ kind: 'item', id, entry: null });
const hoard: BookTap<BookEntry> = { kind: 'hoard', name: 'The sunken chest', found: true };

let taps: BookTaps;
const explain = vi.fn();
const meet = vi.fn();
const openHoard = vi.fn();
const openItem = vi.fn();
const openPerson = vi.fn();

beforeEach(() => {
  for (const spy of [explain, meet, openHoard, openItem, openPerson]) spy.mockReset();
});

const NOTHING_GONE: GoneLog = { events: [], destroyed: [] };

function Host({ standing, read, cardData, log }: { standing: Standing; read: AtHandRead | null; cardData: Record<string, unknown>; log: GoneLog | null }) {
  const world = createFakeDb();
  const now = useBookTaps({
    db: world.db,
    user: { id: 'gm', roles: { fen: 'gm' } } as unknown as CurrentUser,
    campaignId: 'fen',
    group: 1,
    standing,
    place: { id: 'place-jetty', pack: { packId: 'pack-fen', entryId: 'jetty' } } as never,
    pieces: [],
    chain: [],
    read,
    packs: { card: 'pack-fen', party: 'pack-fen' },
    linked: { places: [], shown: null, onPlace: () => undefined },
    cardData,
    hoards: {
      hoardNamed: (name) => (name === 'The sunken chest' ? openHoard : null),
      itemNamed: (id) => (id === 'reed-flute' ? openItem : null),
      hoardGiving: (name) => (name === 'The sunken chest' ? 'toGive' : null),
      itemGiving: (id) => (id === 'reed-flute' ? 'given' : null),
      log,
      reread: () => undefined,
    },
    person: { open: openPerson, close: () => undefined, log: null, reread: () => undefined } as never,
    meeting: { meet },
    units: null,
    calls: { read: null, again: () => undefined },
    explain,
    onChanged: () => undefined,
  });
  useEffect(() => {
    taps = now;
  });
  return <>{now.sheets}</>;
}

/** The module alone, with a button to tap from. */
function stand(standing: Standing, read: AtHandRead | null = READ, cardData: Record<string, unknown> = {}, log: GoneLog | null = NOTHING_GONE) {
  render(
    <ToastHost>
      <button type="button">Box</button>
      <Host standing={standing} read={read} cardData={cardData} log={log} />
    </ToastHost>,
  );
  return screen.getByRole('button', { name: 'Box' });
}

describe('a tap on the book (#2303)', () => {
  // Purpose: at the party's place on an expedition a Danger box meets who it names, and a treasure's box opens its hoard.
  it('acts at the party’s place', () => {
    const button = stand(HERE);
    act(() => taps.tapBox(fight, button));
    expect(meet).toHaveBeenCalledTimes(1);
    expect(meet.mock.calls[0]![0].map((m: { name: string }) => m.name)).toEqual(['Bog lurker']);
    act(() => taps.tapBox(hoard, button));
    act(() => taps.tapBox(box('reed-flute'), button));
    expect([openHoard.mock.calls.length, openItem.mock.calls.length]).toEqual([1, 1]);
    expect(explain).not.toHaveBeenCalled();
  });

  // Purpose: reading ahead, a box that would change something says that the party isn't here, in the middle of the
  // screen, and does nothing; an item is read, not handed out.
  it('says that the party isn’t here, and still reads an item, reading ahead', () => {
    const button = stand(AHEAD);
    for (const tap of [fight, hoard, { kind: 'rule', id: RULE.id, rule: RULE } as BookTap<BookEntry>]) act(() => taps.tapBox(tap, button));
    expect(explain.mock.calls.map((c) => [c[0], c[2] ?? null])).toEqual([
      [NOT_HERE.title, null],
      [NOT_HERE.title, null],
      [NOT_HERE.title, null],
    ]);
    expect([meet.mock.calls.length, openHoard.mock.calls.length]).toEqual([0, 0]);
    act(() => taps.tapBox(box('reed-flute'), button));
    expect(openItem).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Reed flute' })).toBeTruthy();
  });

  // Purpose (#2356): a thing that a person in the place's words holds opens as that person's thing; a thing the place's
  // own treasure has too opens the treasure; read ahead and between expeditions, where nobody can be given it, its words.
  it('opens a held thing from its box, after the place’s treasure, and only where it can be given', () => {
    const magicItem = { name: 'Drowned bell', properties: [{ id: 'toll', lead: 'Toll', text: 'It tolls once.' }] };
    const holds = ['tin-bell', 'reed-flute'].map((itemId) => ({ itemId, text: 'A thing on a cord', magicItem }));
    const read = { ...READ, entries: [...READ.entries, entry('item', 'tin-bell', 'Tin bell', { description: 'It is cracked.' }), entry('npc', 'old-hamo', 'Old Hamo', { holds })] };
    const words = { gm: { text: { blocks: [{ title: 'Old Hamo', box: [{ p: 'He mends nets.' }], tap: { npc: 'old-hamo' } }] } } };
    const button = stand(HERE, read, words);
    act(() => taps.tapBox(box('reed-flute'), button));
    expect([openItem.mock.calls.length, openPerson.mock.calls.length]).toEqual([1, 0]);
    act(() => taps.tapBox(box('tin-bell'), button));
    expect(openPerson).toHaveBeenCalledTimes(1);
    expect(openPerson.mock.calls[0]![0].words.name).toBe('Old Hamo');
    expect(openPerson.mock.calls[0]![1]).toMatchObject({ itemId: 'tin-bell' });
    expect(screen.queryByRole('dialog')).toBeNull();
    for (const standing of [AHEAD, BETWEEN]) {
      cleanup();
      const there = stand(standing, read, words);
      act(() => taps.tapBox(box('tin-bell'), there));
      expect(openPerson).toHaveBeenCalledTimes(1);
      expect(within(screen.getByRole('dialog', { name: 'Tin bell' })).queryByRole('button', { name: 'Give' })).toBeNull();
    }
  });

  // Purpose (#2383): what each tap can give, where the reader stands. A hoard and a thing of the place's treasure answer
  // as the treasure does; a thing that a person holds can be given on an expedition only; a fight, a rule and a thing
  // that nobody here has give nothing; read ahead, nothing does.
  it('says what each tap can give, by where the reader stands', () => {
    const read = { ...READ, entries: [...READ.entries, entry('item', 'tin-bell', 'Tin bell', {}), entry('npc', 'old-hamo', 'Old Hamo', { holds: [{ itemId: 'tin-bell', text: 'A bell on a cord' }] })] };
    const words = { gm: { text: { blocks: [{ title: 'Old Hamo', box: [{ p: 'He mends nets.' }], tap: { npc: 'old-hamo' } }] } } };
    const tapped = [hoard, box('reed-flute'), box('tin-bell'), box('lost-crown'), fight, { kind: 'rule', id: RULE.id, rule: RULE } as BookTap<BookEntry>];
    const giving = (standing: Standing, log?: GoneLog | null) => {
      cleanup();
      stand(standing, read, words, log);
      return tapped.map((tap) => taps.giving(tap));
    };
    expect(giving(HERE)).toEqual(['toGive', 'given', 'toGive', null, null, null]);
    expect(giving(BETWEEN)).toEqual(['toGive', 'given', null, null, null, null]);
    expect(giving(AHEAD)).toEqual([null, null, null, null, null, null]);
    // What went is not read yet: the held thing may have gone.
    expect(giving(HERE, null)[2]).toBe('unread');
    // The party is on its way there: nothing can be given yet.
    expect(giving({ ...HERE, coming: true })).toEqual(['unread', 'unread', 'unread', null, null, null]);
  });

  // Purpose: between expeditions an encounter and a rule say so from their box; a hoard still opens.
  it('says that no expedition is under way, and still opens a hoard, between expeditions', () => {
    const button = stand(BETWEEN);
    act(() => taps.tapBox(fight, button));
    act(() => taps.tapBox({ kind: 'rule', id: RULE.id, rule: RULE }, button));
    expect(explain.mock.calls.map((c) => [c[0], c[2]])).toEqual([
      [NOT_UNDER_WAY.title, button],
      [NOT_UNDER_WAY.title, button],
    ]);
    expect(meet).not.toHaveBeenCalled();
    act(() => taps.tapBox(hoard, button));
    expect(openHoard).toHaveBeenCalledTimes(1);
  });

  // Purpose: a box, a table or a rule that no attached pack has says so, and one tapped before the entries are read says
  // that they are being read.
  it('says when a thing isn’t in the packs, and when they are still being read', () => {
    const button = stand(HERE);
    act(() => taps.tapBox(box('lost-crown'), button));
    act(() => taps.openRows('no-such-table', 'card', button));
    act(() => taps.openEntry('statBlock', 'no-such-beast', button));
    act(() => taps.tapBox({ kind: 'rule', id: 'gone', rule: null }, button));
    expect(explain.mock.calls.map((c) => c[0])).toEqual(Array(4).fill('That isn’t in your packs.'));
    cleanup();
    explain.mockReset();
    const early = stand(HERE, null);
    act(() => taps.tapBox(box('reed-flute-two'), early));
    act(() => taps.openRows('fen-finds', 'card', early));
    act(() => taps.openEntry('statBlock', 'bog-lurker', early));
    expect(explain.mock.calls.map((c) => c[0])).toEqual(Array(3).fill('Still reading the pack…'));
  });

  // Purpose: a creature's line opens its sheet, and the page is told, since the sheet's button then holds the accent.
  it('opens a creature’s sheet and says that it is open', () => {
    const button = stand(HERE);
    expect(taps.holdsAccent).toBe(false);
    act(() => taps.openEntry('statBlock', 'bog-lurker', button));
    expect(screen.getByRole('dialog', { name: 'Bog lurker' })).toBeTruthy();
    expect(taps.holdsAccent).toBe(true);
  });

  // Purpose (#2385): a thing that a sentence names answers as a box of it does. The details of one that nobody here has,
  // from its link, have Give at the party's place on an expedition, and the page is told that it holds the accent; read
  // ahead, between expeditions and with the party on its way there they are its words alone, and no link has a sign.
  it('gives a named thing that nobody has, and only where the party is', () => {
    const link = (id: string) => ({ kind: 'item', packId: '', id, label: id });
    const read = { ...READ, entries: [...READ.entries, entry('item', 'tin-bell', 'Tin bell', {}), entry('item', 'eel-pie', 'Eel pie', {}), entry('npc', 'old-hamo', 'Old Hamo', { holds: [{ itemId: 'tin-bell' }] })] };
    const words = { gm: { text: { blocks: [{ title: 'Old Hamo', box: [{ p: 'He mends nets.' }], tap: { npc: 'old-hamo' } }] } } };
    const at = (standing: Standing) => {
      cleanup();
      const button = stand(standing, read, words);
      const signs = ['reed-flute', 'tin-bell', 'eel-pie'].map((id) => taps.links.giving!(link(id)));
      act(() => taps.links.onOpen(link('eel-pie'), button, []));
      return [signs, within(screen.getByRole('dialog', { name: 'Eel pie' })).queryByRole('button', { name: 'Give' }) !== null, taps.holdsAccent];
    };
    expect(at(HERE)).toEqual([['given', 'toGive', null], true, true]);
    expect(at(AHEAD)).toEqual([[null, null, null], false, false]);
    expect(at(BETWEEN)).toEqual([['given', null, null], false, false]);
    expect(at({ ...HERE, coming: true })).toEqual([['unread', 'unread', null], false, false]);
  });

  // Purpose: reading ahead, a row of the card's own table says that the party isn't here; a row of the party's own table
  // (Tables, under the card) still meets who it names.
  it('holds the rows of a table read ahead, and not those of the party’s own', () => {
    const button = stand(AHEAD);
    act(() => taps.openRows('fen-finds', 'card', button));
    act(() => screen.getByRole('radio').click());
    expect(explain.mock.calls.map((c) => c[0])).toEqual([NOT_HERE.title]);
    expect(meet).not.toHaveBeenCalled();
    cleanup();
    explain.mockReset();
    const again = stand(AHEAD);
    act(() => taps.openRows('fen-finds', 'party', again));
    act(() => screen.getByRole('radio').click());
    expect(explain).not.toHaveBeenCalled();
    expect(meet).toHaveBeenCalledTimes(1);
  });
});
