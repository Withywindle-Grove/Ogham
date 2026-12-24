// @vitest-environment jsdom
// The detail row and its pop-up as the packs' entries fill them (sf-6b, fx3-13, fxl-7; page 67, 67-3 A; page 77, 77-G1),
// and the book's text on the card. Seam 2, the parts drawn in a test. Invented names only (Lamp oil, Reed cutter, Bog
// lurker). The rows under a place's pieces went with the old card (#1693). In plain words:
//   4. The book's text on the card (bk-1; #1671): every block in its order, under no heading the book does not print.
//   5. A thing's row keeps its name (fx3-13; 77-G1): "Lamp oil ×12" and its rule; with no count, the name; a dice count
//      after a comma; ×999 whole.
//   6. An item's row (fxl-7; 67-3 A): its weapon's figures, then its rule, each on its own line; a magic weapon's
//      "Bonus +1" first (fx3-9; 77-G1).
//   7. From the pack's own entry (the card's reader, then the row, then its pop-up): the item's pop-up reads "Slot Hand"
//      and "Category Weapon", by the campaign's word, with no Part or Replaces row, and a category id never reads as
//      another entry's name (fxl-5); a weapon whose range is set out in bands shows it on its row as one figure (FX1
//      ⚑ 1, ruled 2026-12-06, "Bands as one figure"); a long note is cut to two lines on the row by its style, its
//      words whole in the page and in the pop-up (fxl-10).
//   8. A setting's creature with the line's own hit points (EB5, 69-14 B), and one of a pack not attached (69-14 D).
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { bookCardOf } from '../modules/expedition/bookCard.ts';
import { bookRowsOf } from '../modules/expedition/bookRows.ts';
import { BookRows } from '../ui/BookRows.tsx';
import { BookDetailRow, type BookDetail } from './BookDetail.tsx';
import { bookReader, type AtHandRead } from './placeLinesAtHand.ts';

afterEach(cleanup);

const block = (line: { label: string; value: string }[]) => ({ notes: [], descriptor: null, groups: [[line]], abilities: [], rest: [], line });
const oil: BookDetail = { name: 'Lamp oil', rule: 'One flask fills a lantern once.', shown: block([]), source: null };
const draw = (detail: BookDetail) => render(<BookDetailRow detail={detail} />);

describe('4. the book’s text on the card (bk-1; #1671, replacing book mode)', () => {
  const nothing = () => undefined;
  const drawBook = (gm: Record<string, unknown>) => render(<BookRows card={bookCardOf(bookRowsOf({ id: 'the-wreck', name: 'The Wreck', gm }, []))} tableEntry={() => null} eyes={null} onTap={nothing} onCreature={nothing} />);

  // Purpose: the card keeps every block of the book in its order, a person's "Wants" and "Fears" list after her
  // paragraph, with no sub-heading the book does not print, and no eye where none was read (bk-1, Francis 2026-12-20).
  it('keeps every block of the book in its order, under no heading of its own', () => {
    const { container } = drawBook({ text: { blocks: [{ p: 'A cog on her side on the bar.' }, { list: ['Wants: The eel dead.', 'Fears: The bar at low tide.'] }] } });
    const words = container.textContent ?? '';
    const at = ['A cog on her side on the bar.', 'Wants: The eel dead.', 'Fears: The bar at low tide.'].map((line) => words.indexOf(line));
    expect(at.every((n) => n >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.queryByRole('button', { name: /Show players|Hide from players/ })).toBeNull();
  });
});

describe("5. a thing's row keeps its name (fx3-13; page 77, 77-G1, replacing 67-3 B's count alone)", () => {
  // Purpose: the row reads the thing's name with its count, then its rule.
  it('reads "Lamp oil ×12" and its rule', () => {
    draw({ ...oil, count: '12' });
    expect(screen.getByRole('button', { name: 'Lamp oil: read it' }).textContent).toBe('Lamp oil ×12One flask fills a lantern once.');
  });

  // Purpose: no count keeps the name over the rule; a dice count keeps its comma form; ×999 reads whole.
  it('keeps the name with no count, a dice count and ×999', () => {
    draw(oil);
    expect(screen.getByRole('button', { name: 'Lamp oil: read it' }).textContent).toBe('Lamp oilOne flask fills a lantern once.');
    cleanup();
    draw({ ...oil, count: '1d4' });
    expect(screen.getByRole('button', { name: 'Lamp oil: read it' }).textContent).toBe('Lamp oil, 1d4One flask fills a lantern once.');
    cleanup();
    draw({ ...oil, count: '999' });
    expect(screen.getByRole('button', { name: 'Lamp oil: read it' }).textContent).toBe('Lamp oil ×999One flask fills a lantern once.');
  });
});

describe("6. an item's row (fxl-7; page 67, 67-3 A)", () => {
  const fire: BookDetail = {
    name: 'Flask of marsh-fire',
    count: '6',
    figures: [
      { label: 'Damage', value: '1d8' },
      { label: 'Range', value: '10 / 30 / 50 ft' },
    ],
    rule: 'Thrown and lit, it bursts where it lands.',
    shown: block([]),
    source: null,
  };

  // Purpose: the row reads its name and count, then the weapon's figures, then its rule, each on its own line.
  it('reads the figures, then the rule', () => {
    draw(fire);
    const button = screen.getByRole('button', { name: 'Flask of marsh-fire: read it' });
    expect(button.textContent).toBe('Flask of marsh-fire ×6Damage 1d8 Range 10 / 30 / 50 ftThrown and lit, it bursts where it lands.');
    const figures = button.querySelector('.stat-line')!;
    const rule = button.querySelector('.book-detail__rule')!;
    expect(figures.compareDocumentPosition(rule) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Purpose: a magic weapon's row reads "Bonus +1" before Damage and Range (fx3-9; 77-G1).
  it('reads Bonus +1 first', () => {
    draw({ ...fire, figures: [{ label: 'Bonus', value: '+1' }, ...fire.figures!] });
    expect(screen.getByRole('button', { name: 'Flask of marsh-fire: read it' }).textContent).toBe('Flask of marsh-fire ×6Bonus +1 Damage 1d8 Range 10 / 30 / 50 ftThrown and lit, it bursts where it lands.');
  });

  // Purpose: an item with figures and no rule still shows its own fields after them, as built; with neither, its name.
  it('keeps its fields line with no rule', () => {
    draw({ ...fire, rule: null, shown: block([{ label: 'Weight', value: '1' }]) });
    expect(screen.getByRole('button', { name: 'Flask of marsh-fire: read it' }).textContent).toBe('Flask of marsh-fire ×6Damage 1d8 Range 10 / 30 / 50 ft Weight 1');
    cleanup();
    draw({ ...fire, figures: [], rule: null });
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
  const itemOf = (id: string, from: AtHandRead = read): BookDetail => bookReader(from, PACK).lineOf(`item/${id}`)!.detail!;

  // Purpose: the item's pop-up reads its Slot and Category in words, "Slot Hand" and "Category Weapon" (the setting's
  // word, never the creature whose id is "weapon"), with no Part and no Replaces row.
  it('reads "Slot Hand" and "Category Weapon" in the pop-up, with no Part or Replaces', async () => {
    const user = userEvent.setup();
    draw(itemOf('reed-cutter'));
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
    draw(itemOf('reed-cutter'));
    expect(screen.getByRole('button', { name: 'Reed cutter: read it' }).textContent).toBe('Reed cutterDamage 1d6 Range 10 / 30 / 50 feetA hooked blade on a long pole.');
  });

  // Purpose (fx3-9; 77-G1): from the pack's entry, a magic weapon's row reads "Bonus +1" first.
  it("reads a magic weapon's Bonus +1 on its row, from the pack's entry", () => {
    const blade = entry('item', 'reed-blade', 'Reed blade', { category: 'weapon', weapon: { damage: '1d6', magicBonus: 1 }, description: 'A hooked blade.' });
    draw(itemOf('reed-blade', { ...read, entries: [rules, blade] }));
    expect(screen.getByRole('button', { name: 'Reed blade: read it' }).textContent).toBe('Reed bladeBonus +1 Damage 1d6A hooked blade.');
  });

  // Purpose (fxl-10; page 67, 67-14 to 67-16): a long note on an item's row is cut to two lines ending "…" by the row's
  // own style, and only visually: the row keeps the words whole (a screen reader hears them all), the figures stand
  // apart from the cut, and the pop-up the row opens reads the words whole.
  it('cuts a long note to two lines on the row, and keeps it whole in the pop-up', async () => {
    const long =
      'Read for a turn before a crossing, it tells when the bar is safe to row over and when the ebb will strand a boat on the mud. Its last pages are a smuggler’s notes in a cramped hand.';
    const almanac = entry('item', 'tide-almanac', 'Tide almanac', { category: 'weapon', weapon: { damage: '1d6' }, notes: long });
    const user = userEvent.setup();
    draw(itemOf('tide-almanac', { ...read, entries: [rules, almanac] }));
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

// EB5 (#802; 69-14 B and D): an entry of the setting named from a place, drawn as its same-pack twin is.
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

  // Purpose: the row names the setting's creature (a long name), ×999, with the line's own hit points where the block's
  // stand: 999 and 0 alike.
  it("draws the setting creature's row with the line's own hit points", () => {
    for (const hp of [999, 0]) {
      draw({ ...bookReader(setting, 'pack-mill').lineOf('statBlock/saltwick:bog-lurker', [hp])!.detail!, count: '999' });
      const row = screen.getByRole('button', { name: /^Bog lurker of the Outer Bar and the Drowned Bell/ });
      expect(row.textContent).toContain('×999');
      expect(row.textContent).toContain(`Hit points ${hp}`);
      expect(row.textContent).not.toContain('2d8');
      cleanup();
    }
  });

  // Purpose: a creature of a pack not attached has no row to draw (69-14 D, the Loft).
  it('has no row for an entry of a pack not attached', () => {
    expect(bookReader(setting, 'pack-mill').lineOf('statBlock/farshore:rag-nester')).toBeNull();
  });
});
