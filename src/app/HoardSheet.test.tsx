// @vitest-environment jsdom
// B15 (page 30, HM1 to HM5; the Pack page's PK5 and PK5b): the hoard's sheet and the words around it. Invented things.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Hoard, HoardRow } from '../modules/expedition/hoard.ts';
import type { Piece } from '../modules/expedition/placePlay.ts';
import { PieceRow } from './PlaceCard.tsx';
import { hoardRows, oneThing } from '../modules/expedition/hoard.ts';
import { sendOf } from '../modules/expedition/findSend.ts';
import { HoardSheetView, hoardLine, hoardSettingOf, sendListWords, SendSheet, sentPieceWords, sheetHoard, takenBackWords, truthToastWords } from './HoardSheet.tsx';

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
    expect(hoardLine(ROWS, new Map([['0:coin', { to: 'wren' }]]), nameOf)).toEqual({ text: '1 of 4 sent', tick: false });
    const toWren = new Map(ROWS.map((r) => [`${r.entry}:${r.kind}`, { to: 'wren' }]));
    expect(hoardLine(ROWS, toWren, nameOf)).toEqual({ text: 'Sent to Wren', tick: true });
    const stash = new Map(ROWS.map((r) => [`${r.entry}:${r.kind}`, { to: null as string | null }]));
    expect(hoardLine(ROWS, stash, nameOf)).toEqual({ text: 'In the party stash', tick: true });
    const mixed = new Map<string, { to: string | null }>([['0:coin', { to: 'wren' }], ['1:thing', { to: 'ash' }], ['2:thing', { to: null }], ['3:thing', { to: 'wren' }]]);
    expect(hoardLine(ROWS, mixed, nameOf)).toEqual({ text: 'All sent: Wren, Ash, the party stash', tick: true });
  });

  // Purpose: what a send carries is said once, with counts, coin in its words (PK5b's toast).
  it('says what a send carries', () => {
    expect(sendListWords(ROWS)).toBe('240 herons, 2 moon opals, 4 swords, hooded lantern');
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
  it.fails("tells the hoard each item's bundle", () => {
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

describe("the hoard's sheet (HM2, HM5)", () => {
  // Purpose: the book's line once, one row a thing with its count, "Send all" and "Edit the piece's words"; a tap on a
  // row and on Send all reach their handlers.
  it('lists the things with counts and sends', async () => {
    const onRow = vi.fn();
    const onSendAll = vi.fn();
    const onEdit = vi.fn();
    render(<HoardSheetView hoard={HOARD} over="2. The Wreck" sent={new Map()} nameOf={nameOf} onRow={onRow} onSendAll={onSendAll} onEdit={onEdit} onClose={() => undefined} />);
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).getByText(HOARD.words!)).toBeTruthy();
    for (const words of ['240 herons', 'Moon opals ×2', 'Swords ×4', 'Hooded lantern']) expect(within(sheet).getByText(words)).toBeTruthy();
    expect(within(sheet).queryByText('Lantern of the Drowned')).toBeNull();
    await userEvent.click(within(sheet).getByText('Swords ×4'));
    expect(onRow).toHaveBeenCalledWith(ROWS[2]);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Send all' }));
    expect(onSendAll).toHaveBeenCalled();
    await userEvent.click(within(sheet).getByText("Edit the piece's words"));
    expect(onEdit).toHaveBeenCalled();
  });

  // Purpose: once everything is sent "Send all" is gone (never a disabled button) and each row says where it went.
  it('after everything was sent', () => {
    const sent = new Map(ROWS.map((r) => [`${r.entry}:${r.kind}`, { to: r.entry === 2 ? null : 'wren' }]));
    render(<HoardSheetView hoard={HOARD} over="2. The Wreck" sent={sent} nameOf={nameOf} onRow={() => undefined} onSendAll={null} onEdit={() => undefined} onClose={() => undefined} />);
    expect(screen.queryByRole('button', { name: 'Send all' })).toBeNull();
    expect(screen.getAllByText('Sent to Wren')).toHaveLength(3);
    expect(screen.getByText('In the party stash')).toBeTruthy();
  });

  // Purpose (K21b; page 45's FD5 B, pk-11): a coin the book prints oddly keeps the book's words as its row's name, with
  // the pack's note as the quiet line under it, word for word; once sent, the row says where it went instead.
  it('keeps an oddly printed coin as the book prints it, with the pack’s note', () => {
    const note = 'Printed “hn.” in the book: read as 200 herons.';
    const chest: Hoard = {
      name: 'Sea chest',
      words: '200 hn. and a brass spyglass, under the bunk.',
      rows: [
        { kind: 'coin', entry: 0, text: '200 hn.', amounts: [{ key: 'heron', amount: 200, words: '200 herons' }], coins: { heron: 200 }, readAs: { printed: '200 hn.', note }, notCoins: [] },
        thing(1, 'Brass spyglass'),
      ],
    };
    const view = (sent: Map<string, { to: string | null }>) => (
      <HoardSheetView hoard={chest} over="5. The Purser's Cabin" sent={sent} nameOf={nameOf} onRow={() => undefined} onSendAll={null} onEdit={() => undefined} onClose={() => undefined} />
    );
    const { rerender } = render(view(new Map()));
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).getByText('200 hn.')).toBeTruthy();
    expect(within(sheet).getByText(note)).toBeTruthy();
    expect(within(sheet).queryByText('200 herons')).toBeNull();
    rerender(view(new Map([['0:coin', { to: 'wren' }]])));
    expect(within(screen.getByRole('dialog')).getByText('200 hn.')).toBeTruthy();
    expect(screen.getByText('Sent to Wren')).toBeTruthy();
    expect(screen.queryByText(note)).toBeNull();
  });

  // Purpose (⚑ 5 of #158, B, 28 Nov; FD5, TR2): each thing's and coin's name on the hoard's sheet is in the bold name
  // part and the edit row's words are not; what a screen reader hears for a row is unchanged (the name, then the
  // pack's note); and a sent row says "Sent to Wren" with no full stop.
  it('draws each thing’s name in bold, the edit row plain, and the sent line with no full stop', () => {
    const note = 'Printed “hn.” in the book: read as 200 herons.';
    const odd: HoardRow = { kind: 'coin', entry: 0, text: '200 hn.', amounts: [{ key: 'heron', amount: 200, words: '200 herons' }], coins: { heron: 200 }, readAs: { printed: '200 hn.', note }, notCoins: [] };
    const chest: Hoard = { name: 'Sea chest', words: null, rows: [odd, thing(1, 'Moon opals', 2), thing(2, 'Brass spyglass')] };
    const view = (sent: Map<string, { to: string | null }>) => (
      <HoardSheetView hoard={chest} sent={sent} nameOf={nameOf} onRow={() => undefined} onSendAll={() => undefined} onEdit={() => undefined} onClose={() => undefined} />
    );
    const { rerender } = render(view(new Map()));
    const sheet = screen.getByRole('dialog');
    for (const words of ['200 hn.', 'Moon opals ×2', 'Brass spyglass']) expect(within(sheet).getByText(words).classList.contains('hoard-sheet__name')).toBe(true);
    expect(within(sheet).getByText("Edit the piece's words").closest('.hoard-sheet__name')).toBeNull();
    expect(within(sheet).getByRole('button', { name: `200 hn., ${note}` })).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: 'Moon opals ×2' })).toBeTruthy();
    rerender(view(new Map([['1:thing', { to: 'wren' }]])));
    expect(screen.getByText('Sent to Wren')).toBeTruthy();
    expect(screen.queryByText('Sent to Wren.')).toBeNull();
  });

  // Purpose: the Send sheet says what is sent once and offers the two equal answers (PK5).
  it('offers the two answers', async () => {
    const onStash = vi.fn();
    render(<SendSheet back="Strongbox" words={sendListWords(ROWS)} onBack={() => undefined} onCharacter={() => undefined} onStash={onStash} onClose={() => undefined} />);
    expect(screen.getByText('240 herons, 2 moon opals, 4 swords, hooded lantern.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'To a character' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'To the party stash' }));
    expect(onStash).toHaveBeenCalled();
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
  // Purpose: one thing is a single thing row of one; several rows, a count over 1, or coin make a count.
  it('tells one thing from a count', () => {
    expect(oneThing({ rows: [thing(4, 'Bronze ring')] })).toEqual(thing(4, 'Bronze ring'));
    expect(oneThing({ rows: [thing(4, 'Lamp oil', 8)] })).toBeNull();
    expect(oneThing({ rows: [coin] })).toBeNull();
    expect(oneThing({ rows: ROWS })).toBeNull();
    expect(oneThing({ rows: [] })).toBeNull();
  });

  // Purpose: the sheet is headed by the hoard's name, else the piece's lead word, else its one row's words; under it
  // the hoard's words, else the piece's, never the head said twice.
  it("heads the sheet by the hoard's name, the piece's lead or its one thing", () => {
    expect(sheetHoard(HOARD, { text: HOARD.words!, lead: 'Strongbox' })).toEqual(HOARD);
    const ring = { name: null, words: null, rows: [thing(4, 'Bronze ring')] };
    expect(sheetHoard(ring, { text: 'Bronze ring', lead: '' })).toMatchObject({ name: 'Bronze ring', words: null });
    expect(sheetHoard(ring, { text: 'A plain band of old bronze.', lead: 'Bronze ring' })).toMatchObject({ name: 'Bronze ring', words: 'A plain band of old bronze.' });
    expect(sheetHoard({ name: null, words: null, rows: [thing(5, 'Lamp oil', 8)] }, { text: 'Lamp oil' })).toMatchObject({ name: 'Lamp oil ×8', words: 'Lamp oil' });
  });

  // Purpose: a sent piece's line and "Take it back"'s toast name where it went, a character or the party stash; the
  // line names the turn of the send when it is known (TR1, "Sent to Wren, turn 3.").
  it("words a sent piece's line and Take it back's toast", () => {
    expect(sentPieceWords('wren', nameOf)).toBe('Sent to Wren.');
    expect(sentPieceWords(null, nameOf)).toBe('In the party stash.');
    expect(sentPieceWords('wren', nameOf, 'turn 3')).toBe('Sent to Wren, turn 3.');
    expect(sentPieceWords(null, nameOf, 'turn 3')).toBe('In the party stash, turn 3.');
    expect(takenBackWords('wren', nameOf, [thing(4, 'Bronze ring')])).toBe('Taken back from Wren: bronze ring.');
    expect(takenBackWords(null, nameOf, [thing(4, 'Lamp oil', 8)])).toBe('Taken back from the party stash: 8 lamp oil.');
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
