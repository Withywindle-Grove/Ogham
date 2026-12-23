// @vitest-environment jsdom
// B15 (page 30, HM1 to HM5): the words around a hoard, and its piece on the GM's card. Its sheet is Treasure here
// (TreasureHere.test.tsx). Invented things.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Hoard, HoardRow } from '../modules/expedition/hoard.ts';
import type { Piece } from '../modules/expedition/placePlay.ts';
import { PieceRow } from './PlaceCard.tsx';
import { hoardRows } from '../modules/expedition/hoard.ts';
import { sendOf } from '../modules/expedition/findSend.ts';
import { findName, hoardLine, hoardSettingOf, sentPieceWords, truthToastWords } from './HoardSheet.tsx';

afterEach(cleanup);

const coin: HoardRow = { kind: 'coin', entry: 0, text: '240 herons', amounts: [{ key: 'heron', amount: 240, words: '240 herons' }], coins: { heron: 240 }, readAs: null, notCoins: [] };
const thing = (entry: number, text: string, qty = 1, magic: string | null = null): HoardRow => ({ kind: 'thing', entry, text, itemId: null, worth: null, valuedAs: 'lot', qty, magic, noticed: null });
const ROWS = [coin, thing(1, 'Moon opals', 2), thing(2, 'Swords', 4), thing(3, 'Hooded lantern', 1, 'Lantern of the Drowned')];
const HOARD: Hoard = { name: 'Strongbox', words: '240 herons, two moon opals, four swords and a hooded lantern.', rows: ROWS };
const names: Record<string, string> = { wren: 'Wren', ash: 'Ash' };
const nameOf = (id: string) => names[id] ?? 'someone';

describe("the line under a hoard's piece (HM1, HM3, HM5)", () => {
  // Purpose: nothing sent says nothing; part sent counts; all to one names them; all to several names each once.
  it('says where the hoard went', () => {
    expect(hoardLine(ROWS, new Map(), nameOf)).toBeNull();
    expect(hoardLine(ROWS, new Map([['0:coin', ['wren']]]), nameOf)).toEqual({ text: '1 of 4 sent', tick: false });
    const toWren = new Map(ROWS.map((r) => [`${r.entry}:${r.kind}`, ['wren']]));
    expect(hoardLine(ROWS, toWren, nameOf)).toEqual({ text: 'Sent to Wren', tick: true });
    const stash = new Map(ROWS.map((r) => [`${r.entry}:${r.kind}`, [null]]));
    expect(hoardLine(ROWS, stash, nameOf)).toEqual({ text: 'In the party stash', tick: true });
    const mixed = new Map<string, (string | null)[]>([['0:coin', ['wren']], ['1:thing', ['ash']], ['2:thing', [null]], ['3:thing', ['wren']]]);
    expect(hoardLine(ROWS, mixed, nameOf)).toEqual({ text: 'All sent: Wren, Ash, the party stash', tick: true });
  });

  // Purpose (#1672): a thing destroyed or given outside the party has no taker to name: the line counts it as gone, and
  // says only that nothing is left once every row went.
  it('says nothing is left when some of it went to no one the app knows', () => {
    const one = new Map<string, (string | null)[] | 'none'>([['0:coin', 'none']]);
    expect(hoardLine(ROWS, one, nameOf)).toEqual({ text: '1 of 4 gone', tick: false });
    const all = new Map<string, (string | null)[] | 'none'>(ROWS.map((r) => [`${r.entry}:${r.kind}`, r.entry === 0 ? 'none' : ['wren']]));
    expect(hoardLine(ROWS, all, nameOf)).toEqual({ text: 'Nothing left here.', tick: false });
  });

  // Purpose: the eye's toast names what was shown and the item where it is held (HM3), the stash its own way, and
  // says the first sentence alone while the thing is still in the hoard; it never names a group, since a revealed name
  // is every player's (Francis, 2026-11-21).
  it("words the eye's toast", () => {
    expect(truthToastWords('Lantern of the Drowned', 'Hooded lantern', ['Wren'])).toBe('Shown to the players: Lantern of the Drowned. The hooded lantern Wren holds now carries its name.');
    expect(truthToastWords('Lantern of the Drowned', 'Hooded lantern', [null])).toBe('Shown to the players: Lantern of the Drowned. The hooded lantern in the party stash now carries its name.');
    expect(truthToastWords('Lantern of the Drowned', 'Hooded lantern', [])).toBe('Shown to the players: Lantern of the Drowned.');
  });


  // Purpose (Home Two's alternative, Francis picked B, 24 Nov): the toast names the item, then its holder by their full
  // name with no possessive ("The hooded lantern Wren of the Lantern Wardens holds now carries its name."), the same way
  // for a character and a hireling; the party stash its own way; and with the holder unknown, the item alone.
  it("words the eye's toast as the item its holder holds", () => {
    const shown = 'Shown to the players: Lantern of the Drowned.';
    expect(truthToastWords('Lantern of the Drowned', 'Hooded lantern', ['Wren of the Lantern Wardens'])).toBe(`${shown} The hooded lantern Wren of the Lantern Wardens holds now carries its name.`);
    expect(truthToastWords('Lantern of the Drowned', 'Hooded lantern', ['Brask the Torchbearer'])).toBe(`${shown} The hooded lantern Brask the Torchbearer holds now carries its name.`);
    expect(truthToastWords('Lantern of the Drowned', 'Hooded lantern', [null])).toBe(`${shown} The hooded lantern in the party stash now carries its name.`);
    expect(truthToastWords('Lantern of the Drowned', 'Hooded lantern', [''])).toBe(`${shown} The hooded lantern now carries its name.`);
  });

  // Purpose (words rule 13, Francis, 26 Nov): a thing whose name starts with "The" keeps its own article at the
  // sentence's start, never "The the Drowned Crown", for the stash, a holder and an unknown holder alike.
  it("words the eye's toast for a thing named \"The …\"", () => {
    const shown = 'Shown to the players: Crown of Reeds.';
    expect(truthToastWords('Crown of Reeds', 'The Drowned Crown', [null])).toBe(`${shown} The Drowned Crown in the party stash now carries its name.`);
    expect(truthToastWords('Crown of Reeds', 'The Drowned Crown', ['Wren'])).toBe(`${shown} The Drowned Crown Wren holds now carries its name.`);
    expect(truthToastWords('Crown of Reeds', 'The Drowned Crown', [''])).toBe(`${shown} The Drowned Crown now carries its name.`);
  });

  // Purpose (words rule 13): sent to several holders, "Each" takes the thing's bare name, never "Each the Drowned
  // Crown sent"; a plain thing reads as before.
  it("words the eye's toast for a thing sent to several holders", () => {
    const shown = 'Shown to the players: Crown of Reeds.';
    expect(truthToastWords('Crown of Reeds', 'The Drowned Crown', ['Wren', null])).toBe(`${shown} Each Drowned Crown sent now carries its name.`);
    expect(truthToastWords('Crown of Reeds', 'Hooded lantern', ['Wren', 'Ash'])).toBe(`${shown} Each hooded lantern sent now carries its name.`);
  });
});

describe("the setting a hoard reads", () => {
  // Purpose: an item kept only because a character still holds it (marked removed, #316) is no longer the pack's, so a
  // find in a hoard is never matched to it (review of spec supplement-import, finding 4).
  it('leaves out a kept, removed item', () => {
    const item = (id: string, removed?: true) => ({ packId: 'pack-reed', kind: 'item' as const, packEntryId: id, name: id, data: {}, entryId: `row-${id}`, ...(removed ? { removed } : {}) });
    const setting = hoardSettingOf([item('hooded-lantern'), item('mud-boots', true)], []);
    expect([...setting.items]).toEqual(['hooded-lantern']);
    expect([...setting.libraryIds.keys()]).toEqual(['hooded-lantern']);
  });

  // Purpose (EB5, #802): a find that names the setting's item (`itemRef`, "<meta.id>:<id>") is given as that library
  // entry, so its weight counts; one of a pack not attached goes as a one-off by its words, as built.
  it("gives a find named from the setting as the setting's own item", () => {
    const flask = { packId: 'pack-isle', kind: 'item' as const, packEntryId: 'oil-flask', name: 'Flask of lamp oil', data: { weight: 1 }, entryId: 'row-oil-flask' };
    const setting = hoardSettingOf([flask], [], [{ packId: 'pack-isle', refId: 'saltwick' }]);
    const place = {
      treasure: [
        { text: 'Eight flasks of lamp oil, dry.', itemRef: 'saltwick:oil-flask', qty: 8 },
        { text: 'A rag doll.', itemRef: 'farshore:rag-doll' },
      ],
    };
    const crate = hoardRows({ kind: 'treasure', text: 'Eight flasks of lamp oil, dry.' }, place, setting.coins, setting.items);
    expect(sendOf(crate.rows, setting.libraryIds).things).toEqual([{ libraryEntryId: 'row-oil-flask', qty: 8 }]);
    const doll = hoardRows({ kind: 'treasure', text: 'A rag doll.' }, place, setting.coins, setting.items);
    expect(sendOf(doll.rows, setting.libraryIds).things).toEqual([{ name: 'A rag doll.', qty: 1 }]);
  });

  // Purpose (KG-6, P-7): the setting tells the hoard each item's bundle, by its bare id and by the setting's "<meta.id>:
  // <id>", so a find of one bundle of ten reed arrows sends ten; an item with no bundle, or one that isn't a whole
  // number over 1, counts one.
  it("tells the hoard each item's bundle", () => {
    const arrows = { packId: 'pack-isle', kind: 'item' as const, packEntryId: 'reed-arrow', name: 'Arrow', data: { bundle: 10 }, entryId: 'row-reed-arrow' };
    const odd = { packId: 'pack-isle', kind: 'item' as const, packEntryId: 'odd-bundle', name: 'Odd bundle', data: { bundle: 2.5 }, entryId: 'row-odd' };
    const setting = hoardSettingOf([arrows, odd], [], [{ packId: 'pack-isle', refId: 'saltwick' }]) as ReturnType<typeof hoardSettingOf> & { bundles: ReadonlyMap<string, number> };
    const rowsWith = hoardRows as (p: { kind: string; text: string }, place: Record<string, unknown>, coins: ReturnType<typeof hoardSettingOf>['coins'], items: ReadonlySet<string>, bundles: ReadonlyMap<string, number>) => ReturnType<typeof hoardRows>;
    const place = {
      treasure: [
        { text: 'A quiver of reed arrows.', itemId: 'reed-arrow' },
        { text: 'Two quivers, by the setting.', itemRef: 'saltwick:reed-arrow', qty: 2 },
        { text: 'An odd bundle.', itemId: 'odd-bundle', qty: 3 },
      ],
    };
    const sends = (text: string) => sendOf(rowsWith({ kind: 'treasure', text }, place, setting.coins, setting.items, setting.bundles).rows, setting.libraryIds).things;
    expect(sends('A quiver of reed arrows.')).toEqual([{ libraryEntryId: 'row-reed-arrow', qty: 10 }]);
    expect(sends('Two quivers, by the setting.')).toEqual([{ libraryEntryId: 'row-reed-arrow', qty: 20 }]);
    expect(sends('An odd bundle.')).toEqual([{ libraryEntryId: 'row-odd', qty: 3 }]);
  });
});

describe("the hoard's piece on the GM's card (HM1)", () => {
  // Purpose (fxl-1; page 67, 67-2 A): the Strongbox piece's one button is Give…, whose spoken name carries the piece
  // ("Strongbox: give its things"); its words are plain words, no button, and a tap on them opens nothing.
  it('carries Give…, named for the piece; its words open nothing', async () => {
    const onOpen = vi.fn();
    const piece: Piece = { id: 'p-box', kind: 'treasure', lead: 'Strongbox', text: '240 herons and a hooded lantern.', shown: false, shownAt: null, gm: { value: '', trigger: '', statLine: '' }, version: 1 };
    render(
      <ul>
        <PieceRow page piece={piece} onToggle={() => undefined} onEdit={() => undefined} find={{ name: 'Strongbox', left: true, open: false, onOpen }} />
      </ul>,
    );
    const words = document.querySelector('.place-page__piece-words') as HTMLElement;
    expect(words.tagName).toBe('DIV');
    await userEvent.click(words);
    expect(onOpen).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Strongbox: give its things' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.place-page__opens')).toBeNull();
  });
});

describe("a Treasure piece's find sheet (sf-8; page 44, TR1)", () => {
  // Purpose: the piece's button is named by the hoard's name, else the piece's lead word, else its one row's words, else
  // the piece's own.
  it("names the piece by the hoard's name, the piece's lead or its one thing", () => {
    expect(findName(HOARD, { text: HOARD.words!, lead: 'Strongbox' })).toBe('Strongbox');
    const ring = { name: null, rows: [thing(4, 'Bronze ring')] };
    expect(findName(ring, { text: 'Bronze ring', lead: '' })).toBe('Bronze ring');
    expect(findName(ring, { text: 'A plain band of old bronze.', lead: 'Old band' })).toBe('Old band');
    expect(findName({ name: null, rows: [thing(5, 'Lamp oil', 8)] }, { text: 'Lamp oil' })).toBe('Lamp oil ×8');
    expect(findName({ name: null, rows: ROWS }, { text: 'A heap of goods.' })).toBe('A heap of goods.');
  });

  // Purpose: a sent thing's line names where it went, a character or the party stash, and the turn of the send when it is
  // known (TR1, "Sent to Wren, turn 3.").
  it("words a sent thing's line", () => {
    expect(sentPieceWords('wren', nameOf)).toBe('Sent to Wren.');
    expect(sentPieceWords(null, nameOf)).toBe('In the party stash.');
    expect(sentPieceWords('wren', nameOf, 'turn 3')).toBe('Sent to Wren, turn 3.');
    expect(sentPieceWords(null, nameOf, 'turn 3')).toBe('In the party stash, turn 3.');
  });

  // Purpose (fxl-1): with everything sent the piece's arrow is its one button, named for the piece and in the keyboard's
  // way, opening where the thing went; the words open nothing, and a piece's GM line still shows beside them.
  it("a sent piece's arrow opens its sheet, and the piece's value line stays", async () => {
    const onOpen = vi.fn();
    const piece: Piece = { id: 'p-ring', kind: 'treasure', text: 'Bronze ring', shown: false, shownAt: null, gm: { value: '40 herons', trigger: '', statLine: '' }, version: 1 };
    render(
      <ul>
        <PieceRow page piece={piece} onToggle={() => undefined} onEdit={() => undefined} find={{ name: 'Bronze ring', left: false, open: false, onOpen }} />
      </ul>,
    );
    const arrow = screen.getByRole('button', { name: 'Bronze ring: sent. Open it' });
    expect(arrow.classList.contains('place-page__opens')).toBe(true);
    expect(arrow.tabIndex).toBe(0);
    expect(screen.queryByRole('button', { name: /give its things/ })).toBeNull();
    await userEvent.click(document.querySelector('.place-page__piece-words') as HTMLElement);
    expect(onOpen).not.toHaveBeenCalled();
    await userEvent.click(arrow);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Value stays yours (40 herons).')).toBeTruthy();
  });

  // Purpose (fxl-1, the 24 Nov pick "focus back on the piece"): when the last thing goes, Give… becomes the arrow; focus
  // that fell to the page as Give… went comes to the arrow, and back to Give… once the thing is taken back and the
  // sheet closes. Focus somewhere on purpose stays where it is.
  it('focus follows the swap between Give… and the arrow', async () => {
    const piece: Piece = { id: 'p-ring', kind: 'treasure', text: 'Bronze ring', shown: false, shownAt: null, gm: { value: '', trigger: '', statLine: '' }, version: 1 };
    const row = (left: boolean, open: boolean) => (
      <ul>
        <PieceRow page piece={piece} onToggle={() => undefined} onEdit={() => undefined} find={{ name: 'Bronze ring', left, open, onOpen: () => undefined }} />
        <li>
          <button type="button">Elsewhere</button>
        </li>
      </ul>
    );
    const { rerender } = render(row(true, false));
    screen.getByRole('button', { name: 'Bronze ring: give its things' }).focus();
    rerender(row(false, false));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Bronze ring: sent. Open it' })));
    // The sheet open from the arrow, focus inside it (here elsewhere); taken back, Give… is back; the sheet closes with
    // focus fallen: Give… takes it.
    rerender(row(false, true));
    rerender(row(true, true));
    (document.activeElement as HTMLElement).blur();
    rerender(row(true, false));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Bronze ring: give its things' })));
    // Focus on purpose elsewhere: left alone.
    screen.getByRole('button', { name: 'Elsewhere' }).focus();
    rerender(row(false, false));
    await new Promise((done) => setTimeout(done, 0));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Elsewhere' }));
  });
});
