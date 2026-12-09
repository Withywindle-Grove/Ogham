// @vitest-environment jsdom
// Spec scene-pack, piece B (#205; sf-6b, sf-24, l4-2, sb4-4; page 44, DT1, DT2, TR1, approved 2026-11-26 as redrawn;
// page 50, approved 2026-11-28): the place card's detail rows and the book's fold. Seam 2, the parts drawn in a test.
// Invented names only (the Ferryman, Old Harl, Lamp oil, Mother Sedge). In plain words:
//   1. A piece that carries a row says no "Only you see these details." and no "Only you see this.", shown or hidden
//      (fxl-2; page 67, 67-4); its stat line or item no longer stands in the small line, a value does; a piece with
//      no row is as before.
//   2. A tap on any row, full or short, opens its one pop-up.
//   3. A person's Carries line: under her name inside her row on a phone, after her row on a tablet; no label over it.
//   4. The fold ends with the rows left for it, under "Stat line" (one) or "Stat lines" (two or more) and "Items", then
//      the quiet line where pieces carry lines; with nothing left, the quiet line alone. It keeps no eye.
//   5. Count alone (fxl-6; 67-3 B): under a Treasure piece whose words are only the thing's name, its row reads "×12"
//      and its rule, spoken "Lamp oil, 12: read it"; any other word, another kind of piece or the fold keeps the name;
//      no count shows the rule alone; no count and no rule keep the name; ×999 reads whole.
//   6. An item's row (fxl-7; 67-3 A): its weapon's figures, then its rule, each on its own line.
//   7. From the pack's own entry (the card's reader, then the row, then its pop-up): the item's pop-up reads "Slot Hand"
//      and "Category Weapon", by the campaign's word, with no Part or Replaces row, and a category id never reads as
//      another entry's name (fxl-5); a weapon whose range is set out in bands shows it on its row as one figure (FX1
//      ⚑ 1, ruled 2026-12-06, "Bands as one figure"); a long note is cut to two lines on the row by its style, its
//      words whole in the page and in the pop-up (fxl-10).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { HandRow } from '../modules/expedition/pieceNames.ts';
import type { Piece } from '../modules/expedition/placePlay.ts';
import type { BookDetail } from './BookDetail.tsx';
import { PieceRow } from './PlaceCard.tsx';
import { cardLinesAtHand, type AtHandRead } from './placeLinesAtHand.ts';
import { BookTextFold } from './PlaceFacts.tsx';

afterEach(cleanup);

const block = (line: { label: string; value: string }[]) => ({ notes: [], descriptor: null, groups: [[line]], abilities: [], rest: [], line });
const ferryman: BookDetail = { name: 'Ferryman', shown: block([{ label: 'Level', value: '1' }, { label: 'Armour', value: '9' }]), source: null };
const harl: BookDetail = { name: 'Old Harl', kind: 'a ferryman', shown: block([]), source: null, uses: { name: 'Ferryman', shown: ferryman.shown } };
const oil: BookDetail = { name: 'Lamp oil', rule: 'One flask fills a lantern once.', shown: block([]), source: null };
const full = (detail: BookDetail, count: string | null = null): HandRow<BookDetail> => ({ form: 'full', kind: detail.uses !== undefined ? 'npc' : detail.rule ? 'item' : 'statBlock', name: detail.name, count, detail });
const piece = (kind: Piece['kind'], text: string, gm: Partial<Piece['gm']>, shown: boolean): Piece => ({ id: `p-${text}`, kind, text, shown, shownAt: null, gm: { value: '', trigger: '', statLine: '', ...gm }, version: 1 });
const sailcloth = (shown: boolean) => piece('person', 'Three men sleep under a sailcloth.', { statLine: 'reed-ferryman ×3' }, shown);
const draw = (p: Piece, details: HandRow<BookDetail>[] | null, extra: Partial<Parameters<typeof PieceRow>[0]> = {}) =>
  render(
    <ul>
      <PieceRow page piece={p} details={details} onToggle={() => {}} onEdit={() => {}} {...extra} />
    </ul>,
  );

describe('1. no label under a piece (fxl-2, replacing l4-2)', () => {
  // Purpose: a shown piece that carries a row says neither label: its rows follow its words with no mark (⚑ 6 A).
  it('says no "these details" under a shown piece', () => {
    draw(sailcloth(true), [full(ferryman, '3')]);
    expect(screen.queryByText('Only you see these details.')).toBeNull();
    expect(screen.queryByText('Only you see this.')).toBeNull();
    expect(screen.queryByText(/Only you see/)).toBeNull();
  });

  // Purpose: a hidden piece says no "Only you see this.": its closed eye tells it.
  it('says no "this" under a hidden piece', () => {
    draw(sailcloth(false), [full(ferryman, '3')]);
    expect(screen.queryByText(/Only you see/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Show players' })).toBeTruthy();
  });

  // Purpose: the stat line moves to its row, so the small line no longer repeats it; a treasure's value stays.
  it('drops the repeated stat line and keeps a value', () => {
    draw(sailcloth(false), [full(ferryman, '3')]);
    expect(screen.queryByText(/stat line never shows/)).toBeNull();
    cleanup();
    draw(piece('treasure', 'Eight flasks of lamp oil.', { value: '40 gp, Item: reed-lamp-oil' }, false), [full(oil)]);
    expect(screen.getByText('Value stays yours (40 gp).')).toBeTruthy();
  });

  // Purpose: a creature's note ("asleep") is kept: a piece whose stored line carries one keeps its small line, so the
  // note is never lost from the card.
  it("keeps the small line where it carries a creature's note", () => {
    draw(piece('person', 'Three men sleep under a sailcloth.', { statLine: 'reed-ferryman ×3 (asleep)' }, false), [full(ferryman, '3')]);
    expect(screen.getByText(/stat line never shows .*\(asleep\)/)).toBeTruthy();
  });

  // Purpose: a piece with no row is drawn as before: no label, its small line as it was.
  it('leaves a piece with no row as before', () => {
    draw(piece('hazard', 'A loose plank.', { trigger: 'Step on it' }, false), []);
    expect(screen.queryByText(/Only you see/)).toBeNull();
    expect(screen.getByText('Look only; trigger stays yours (Step on it).')).toBeTruthy();
  });
});

describe('2. a tap on a row', () => {
  // Purpose: a full row and a short row each open their one pop-up, named by the row's name.
  it('opens the pop-up from a full row and from a short row', async () => {
    const user = userEvent.setup();
    const short: HandRow<BookDetail> = { form: 'short', kind: 'npc', name: 'Old Harl', count: null, detail: harl, words: 'Same stat line as the Ferryman.' };
    draw(sailcloth(false), [full(ferryman, '3'), short]);
    expect(screen.getByText('Same stat line as the Ferryman.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Ferryman: read it' }));
    expect(within(screen.getByRole('dialog')).getByText('How many: 3')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Old Harl: read it' }));
    expect(screen.getByRole('dialog', { name: 'Old Harl' })).toBeTruthy();
  });

  // Purpose: a line the packs lack says so by its words, with the piece's count, and is no tap.
  it('says a missing line in its place', () => {
    draw(sailcloth(false), [{ form: 'missing', kind: 'statBlock', count: '2', words: 'Not in your packs: a creature' }]);
    expect(screen.getByText('Not in your packs: a creature ×2')).toBeTruthy();
  });
});

describe('3. her Carries line (page 50, finding 5; sb4-4)', () => {
  const sedge = (shown: boolean) => piece('person', 'A tall woman in a salt-stiff coat.', { statLine: 'NPC: reed-mother-sedge' }, shown);
  const sedgeRow = full({ name: 'Mother Sedge', kind: 'the customs warden', shown: block([{ label: 'Level', value: '2' }]), source: null, uses: { name: 'Warden', shown: block([{ label: 'Level', value: '2' }]) } });
  const line = <span className="person-carries">Carries: Warden’s lantern, iron key.</span>;

  // Purpose: on a phone her Carries line sits inside her row, under her name and above her stat line.
  it('puts it under her name on a phone', () => {
    draw(sedge(true), [sedgeRow], { carries: { line, first: true } });
    const row = screen.getByRole('button', { name: 'Mother Sedge: read it' });
    const text = row.textContent ?? '';
    expect(text.indexOf('Carries:')).toBeGreaterThan(text.indexOf('Mother Sedge'));
    expect(text.indexOf('Carries:')).toBeLessThan(text.indexOf('Level'));
    // A shown person: her row and her line under no label (fxl-2, replacing sb4-4).
    expect(screen.queryByText(/Only you see/)).toBeNull();
  });

  // Purpose: on a tablet it follows her row, as its own line.
  it('puts it after her row on a tablet', () => {
    draw(sedge(false), [sedgeRow], { carries: { line, first: false } });
    const items = screen.getAllByRole('listitem');
    expect(items.at(-1)!.textContent).toBe('Carries: Warden’s lantern, iron key.');
    expect(screen.getByRole('button', { name: 'Mother Sedge: read it' }).textContent).not.toContain('Carries:');
  });
});

describe('4. the fold (sf-24, F17, F18)', () => {
  const text = { blocks: [{ kind: 'p' as const, lead: '', text: 'A cog on her side on the bar.' }], firstLine: 'A cog on her side on the bar.' };

  // Purpose: the fold ends with its rows under "Stat line" over one, "Items", then the quiet line; it has no eye.
  it('ends with its rows and the quiet line', async () => {
    const user = userEvent.setup();
    render(<BookTextFold text={text} atHand={{ statLines: [{ form: 'short', kind: 'npc', name: 'Old Harl', count: null, detail: harl, words: 'Same stat line as the Ferryman.' }], items: [full(oil)], onPieces: true }} />);
    await user.click(screen.getByRole('button', { name: /From the book, for the GM/ }));
    expect(screen.getByRole('heading', { name: 'Stat line' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Items' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Old Harl: read it' })).toBeTruthy();
    expect(screen.getByText('The other stat lines and the items are on their own rows.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Show players|Hide from players/ })).toBeNull();
  });

  // Purpose: "Stat lines" over two or more rows.
  it('says "Stat lines" over two rows', async () => {
    const user = userEvent.setup();
    render(<BookTextFold text={text} atHand={{ statLines: [full(ferryman), full(harl)], items: [], onPieces: false }} />);
    await user.click(screen.getByRole('button', { name: /From the book, for the GM/ }));
    expect(screen.getByRole('heading', { name: 'Stat lines' })).toBeTruthy();
    expect(screen.queryByText(/on their own rows/)).toBeNull();
  });

  // Purpose: a fold whose every line is on a piece shows no group, only its quiet line.
  it('shows the quiet line alone when nothing is left', async () => {
    const user = userEvent.setup();
    render(<BookTextFold text={text} atHand={{ statLines: [], items: [], onPieces: true }} />);
    await user.click(screen.getByRole('button', { name: /From the book, for the GM/ }));
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.getByText('The other stat lines and the items are on their own rows.')).toBeTruthy();
  });

  // Purpose: a place with rows for the fold but no book text still has its fold, so no row is lost.
  it('stands with rows and no book text', async () => {
    const user = userEvent.setup();
    render(<BookTextFold text={null} atHand={{ statLines: [full(ferryman)], items: [], onPieces: false }} />);
    await user.click(screen.getByRole('button', { name: /From the book, for the GM/ }));
    expect(screen.getByRole('button', { name: 'Ferryman: read it' })).toBeTruthy();
  });
});

describe('5. Count alone (fxl-6; page 67, 67-3 B)', () => {
  const item = (detail: BookDetail, count: string | null): HandRow<BookDetail> => ({ form: 'full', kind: 'item', name: detail.name, count, detail });
  const loot = (text: string, extra: Partial<Piece> = {}): Piece => ({ ...piece('treasure', text, {}, true), ...extra });

  // Purpose: under a Treasure piece whose words are only the thing's name, the row reads "×12" and the rule, no name;
  // its spoken name still names the thing.
  it('drops the name and keeps the count and the rule', () => {
    draw(loot('Lamp oil.'), [item(oil, '12')]);
    const row = screen.getByRole('button', { name: 'Lamp oil, 12: read it' });
    expect(row.textContent).toBe('×12One flask fills a lantern once.');
  });

  // Purpose: capitals and a closing full stop don't matter; the piece's bold lead counts as its words.
  it('reads "lamp oil" and a lead of "Lamp oil" as the name', () => {
    draw(loot('lamp oil'), [item(oil, '12')]);
    expect(screen.getByRole('button', { name: 'Lamp oil, 12: read it' })).toBeTruthy();
    cleanup();
    draw(loot('', { lead: 'Lamp oil' }), [item(oil, '12')]);
    expect(screen.getByRole('button', { name: 'Lamp oil, 12: read it' })).toBeTruthy();
  });

  // Purpose: any other word in the piece's words keeps the row's name, a hoard's lead word too.
  it('keeps the name when the piece says more', () => {
    draw(loot('Lamp oil, in a wicker hamper.'), [item(oil, '12')]);
    expect(screen.getByRole('button', { name: 'Lamp oil: read it' }).textContent).toContain('Lamp oil ×12');
    cleanup();
    draw(loot('Lamp oil', { lead: 'Crate' }), [item(oil, '12')]);
    expect(screen.getByRole('button', { name: 'Lamp oil: read it' }).textContent).toContain('Lamp oil ×12');
  });

  // Purpose: no count shows the rule alone; no count and no rule keeps the name, so there is still a row to tap.
  it('shows the rule alone with no count, and the name with neither', () => {
    draw(loot('Lamp oil.'), [item(oil, null)]);
    expect(screen.getByRole('button', { name: 'Lamp oil: read it' }).textContent).toBe('One flask fills a lantern once.');
    cleanup();
    draw(loot('Lamp oil.'), [item({ ...oil, rule: null }, null)]);
    expect(screen.getByRole('button', { name: 'Lamp oil: read it' }).textContent).toBe('Lamp oil');
  });

  // Purpose: no count and no rule keeps the name even where the row has figures (a weapon's Damage): the figures
  // alone would not say what the thing is.
  it('keeps the name over figures with no count and no rule', () => {
    const knife: BookDetail = { name: 'Reed cutter', figures: [{ label: 'Damage', value: '1d4' }], rule: null, shown: block([]), source: null };
    draw(loot('Reed cutter.'), [item(knife, null)]);
    expect(screen.getByRole('button', { name: 'Reed cutter: read it' }).textContent).toBe('Reed cutterDamage 1d4');
  });

  // Purpose: a count of 999 reads whole, "×999".
  it('reads ×999 whole', () => {
    draw(loot('Lamp oil'), [item(oil, '999')]);
    expect(screen.getByRole('button', { name: 'Lamp oil, 999: read it' }).textContent).toBe('×999One flask fills a lantern once.');
  });

  // Purpose: only a Treasure piece's row drops its name: the same words on another kind of piece, and the fold, keep it.
  it('keeps the name under any other piece and in the fold', async () => {
    draw({ ...loot('Lamp oil.'), kind: 'other' }, [item(oil, '12')]);
    expect(screen.getByRole('button', { name: 'Lamp oil: read it' }).textContent).toContain('Lamp oil ×12');
    cleanup();
    const user = userEvent.setup();
    render(<BookTextFold text={null} atHand={{ statLines: [], items: [item(oil, '12')], onPieces: false }} />);
    await user.click(screen.getByRole('button', { name: /From the book, for the GM/ }));
    expect(screen.getByRole('button', { name: 'Lamp oil: read it' }).textContent).toContain('Lamp oil ×12');
  });
});

describe("6. an item's row (fxl-7; page 67, 67-3 A)", () => {
  const fire: BookDetail = {
    name: 'Flask of marsh-fire',
    figures: [
      { label: 'Damage', value: '1d8' },
      { label: 'Range', value: '10 / 30 / 50 ft' },
    ],
    rule: 'Thrown and lit, it bursts where it lands.',
    shown: block([]),
    source: null,
  };
  const row = (detail: BookDetail): HandRow<BookDetail> => ({ form: 'full', kind: 'item', name: detail.name, count: '6', detail });
  const crate = piece('treasure', 'Six flasks of marsh-fire, stoppered with wax.', {}, true);

  // Purpose: the row reads its name and count, then the weapon's figures, then its rule, each on its own line.
  it('reads the figures, then the rule', () => {
    draw(crate, [row(fire)]);
    const button = screen.getByRole('button', { name: 'Flask of marsh-fire: read it' });
    expect(button.textContent).toBe('Flask of marsh-fire ×6Damage 1d8 Range 10 / 30 / 50 ftThrown and lit, it bursts where it lands.');
    const figures = button.querySelector('.stat-line')!;
    const rule = button.querySelector('.book-detail__rule')!;
    expect(figures.compareDocumentPosition(rule) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Purpose: an item with figures and no rule still shows its own fields after them, as built; with neither, its name.
  it('keeps its fields line with no rule', () => {
    draw(crate, [row({ ...fire, rule: null, shown: block([{ label: 'Weight', value: '1' }]) })]);
    expect(screen.getByRole('button', { name: 'Flask of marsh-fire: read it' }).textContent).toBe('Flask of marsh-fire ×6Damage 1d8 Range 10 / 30 / 50 ft Weight 1');
    cleanup();
    draw(crate, [row({ ...fire, figures: [], rule: null })]);
    expect(screen.getByRole('button', { name: 'Flask of marsh-fire: read it' }).textContent).toBe('Flask of marsh-fire ×6');
  });
});

describe("7. an item's row and pop-up, from the pack's entry (fxl-5; FX1 ⚑ 1)", () => {
  const PACK = 'pack-fen';
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown> = {}) => ({ packId: PACK, kind, packEntryId: id, name, data: { id, name, ...data } });
  // The setting names its weapons; a creature whose id is the category's word is there to be mistaken for it.
  const rules = entry('rulesSet', 'fen-rules', 'Fen rules', { itemCategories: [{ id: 'weapon', name: 'Weapons', singular: 'Weapon' }] });
  const lurker = entry('statBlock', 'weapon', 'Bog lurker', { fields: { Level: '2' } });
  const bands = [
    { name: 'Short', upTo: 10, toHit: 1 },
    { name: 'Medium', upTo: 30, toHit: 0 },
    { name: 'Long', upTo: 50, toHit: -1 },
  ];
  const cutter = entry('item', 'reed-cutter', 'Reed cutter', {
    category: 'weapon',
    slot: 'hand',
    part: 'fen-arms',
    replaces: ['fen-reed-hook'],
    weapon: { damage: '1d6', range: { unit: 'feet', bands } },
    description: 'A hooked blade on a long pole.',
  });
  const read: AtHandRead = { packs: [{ packId: PACK, shortName: 'Fen', statBlockLayout: null }], entries: [rules, lurker, cutter] };
  const rushes = piece('treasure', 'A reed cutter lies in the rushes.', { value: 'Item: reed-cutter' }, false);
  const rows = () => {
    const lines = cardLinesAtHand([rushes], null, read);
    return lines.pieces[0]!;
  };

  // Purpose: the item's pop-up on the place card reads its Slot and Category in words, "Slot Hand" and "Category
  // Weapon" (the setting's word, never the creature whose id is "weapon"), with no Part and no Replaces row.
  it('reads "Slot Hand" and "Category Weapon" in the pop-up, with no Part or Replaces', async () => {
    const user = userEvent.setup();
    draw(rushes, rows());
    await user.click(screen.getByRole('button', { name: 'Reed cutter: read it' }));
    const dialog = screen.getByRole('dialog', { name: 'Reed cutter' });
    const lines = [...dialog.querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);
    expect(lines).toContainEqual(['Slot', 'Hand']);
    expect(lines).toContainEqual(['Category', 'Weapon']);
    expect(dialog.textContent).not.toMatch(/Part|Replaces|fen-arms|fen-reed-hook|Bog lurker/);
  });

  // Purpose: a weapon whose range is set out in bands shows it on its row as one figure after Damage, "Range 10 / 30 /
  // 50 feet", then its words.
  it('shows a range set out in bands on the row as one figure', () => {
    draw(rushes, rows());
    expect(screen.getByRole('button', { name: 'Reed cutter: read it' }).textContent).toBe('Reed cutterDamage 1d6 Range 10 / 30 / 50 feetA hooked blade on a long pole.');
  });

  // Purpose (fxl-10; page 67, 67-14 to 67-16): a long note on an item's row is cut to two lines ending "…" by the row's
  // own style, and only visually: the row keeps the words whole (a screen reader hears them all), the figures stand
  // apart from the cut, and the pop-up the row opens reads the words whole.
  it('cuts a long note to two lines on the row, and keeps it whole in the pop-up', async () => {
    const long =
      'Read for a turn before a crossing, it tells when the bar is safe to row over and when the ebb will strand a boat on the mud. Its last pages are a smuggler’s notes in a cramped hand.';
    const almanac = entry('item', 'tide-almanac', 'Tide almanac', { category: 'weapon', weapon: { damage: '1d6' }, notes: long });
    const reeds = piece('treasure', 'A tide almanac lies in the reeds.', { value: 'Item: tide-almanac' }, false);
    const user = userEvent.setup();
    draw(reeds, cardLinesAtHand([reeds], null, { ...read, entries: [rules, almanac] }).pieces[0]!);
    const row = screen.getByRole('button', { name: 'Tide almanac: read it' });
    const words = row.querySelector('.book-detail__rule')!;
    expect(words.textContent).toBe(long);
    expect(row.querySelector('.stat-line')!.contains(words)).toBe(false);
    // The cut is the row's: two lines, ending "…" (the browser draws the "…"; the layout check measures the lines).
    const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };
    const rule = /\.book-detail__rule\s*\{([^}]*)\}/.exec(fs.readFileSync('./src/app/BookDetail.css', 'utf8'))![1]!;
    expect(rule).toMatch(/-webkit-line-clamp:\s*2;/);
    expect(rule).toMatch(/\bline-clamp:\s*2;/);
    expect(rule).toMatch(/overflow:\s*hidden;/);
    await user.click(row);
    const dialog = screen.getByRole('dialog', { name: 'Tide almanac' });
    expect(dialog.textContent).toContain(long);
    expect(dialog.querySelector('.book-detail__rule')).toBeNull();
  });
});

// EB5 (#802; 69-14 B and D): an entry of the setting named from a place, drawn on the card as its same-pack twin is.
describe('8. an entry of the setting named from a place (EB5)', () => {
  const isle = (kind: string, id: string, name: string, data: Record<string, unknown>) => ({ packId: 'pack-isle', kind, packEntryId: id, name, data: { id, name, ...data } });
  const lurker = isle('statBlock', 'bog-lurker', 'Bog lurker of the Outer Bar and the Drowned Bell', { fields: { Level: '2' }, hp: '2d8', hpAverage: 9 });
  const setting: AtHandRead = {
    packs: [
      { packId: 'pack-mill', shortName: 'Mill', refId: 'sunken-mill', statBlockLayout: null },
      { packId: 'pack-isle', shortName: 'Saltwick', refId: 'saltwick', statBlockLayout: null },
    ],
    entries: [lurker],
  };
  const hold = piece('person', 'Black water to the knee.', { statLine: 'a creature ×999' }, false);
  const loft = piece('person', 'A nest of rags.', { statLine: 'a creature' }, false);
  const shed = (hp: number) => ({
    packId: 'pack-mill',
    entryId: 'the-shed',
    data: { contents: [{ statBlockRef: 'saltwick:bog-lurker', count: 999, hp, appearance: 'Black water to the knee.' }, { statBlockRef: 'farshore:rag-nester', appearance: 'A nest of rags.' }] },
  });

  // Purpose: the piece's Detail row names the setting's creature (a long name), ×999, with the line's own hit points
  // where the block's stand: 999 and 0 alike.
  it("draws the setting creature's row with the line's own hit points", () => {
    for (const hp of [999, 0]) {
      draw(hold, cardLinesAtHand([hold], shed(hp), setting).pieces[0]!);
      const row = screen.getByRole('button', { name: /^Bog lurker of the Outer Bar and the Drowned Bell/ });
      expect(row.textContent).toContain('×999');
      expect(row.textContent).toContain(`Hit points ${hp}`);
      expect(row.textContent).not.toContain('2d8');
      cleanup();
    }
  });

  // Purpose: a piece made from a line of a pack not attached draws no row and no "Not in your packs" (69-14 D, the Loft).
  it('draws no row for an entry of a pack not attached', () => {
    const rows = cardLinesAtHand([loft], shed(9), setting).pieces[0]!;
    expect(rows).toEqual([]);
    draw(loft, rows);
    expect(screen.queryByText(/Not in your packs/)).toBeNull();
    expect(screen.queryByRole('button', { name: /read it/ })).toBeNull();
  });
});
