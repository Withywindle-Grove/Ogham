// @vitest-environment jsdom
// First spells in the book's own words (#2501; std-40; the pictures approved on 2026-12-29): the class's casting rule as a
// rules tile, each spell a tile with its name and Pick, the other kinds of first spells, and what a pack without the marks
// or without the texts reads. The pack is src/testing/firstSpellsPack.ts. Invented content only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { NO_PICKS, firstSpellsPlan, type FirstSpellsPicks } from '../modules/characters/firstSpells.ts';
import { firstSpellsPack } from '../testing/firstSpellsPack.ts';
import { BookType } from '../ui/creation.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';
import { FirstSpellsStep } from './FirstSpellsStep.tsx';

afterEach(cleanup);

type Row = Record<string, unknown>;
const plain = JSON.parse(fixture) as Record<string, Row[]>;
const LINE = 'The spells you carry out of your training.';

/** The step's plan for a character of this class (and kindred), from this pack. */
function planFor(pack: Record<string, Row[]>, klass: string, kin?: string) {
  const kinds: [string, string][] = [['classes', 'class'], ['races', 'race'], ['spells', 'spell'], ['spellLists', 'spellList'], ['tables', 'table']];
  const all = kinds.flatMap(([list, kind]) => pack[list]!.map((data) => ({ packId: 'fen', kind, packEntryId: String(data.id), name: String(data.name), data })));
  const of = (kind: string) => all.filter((e) => e.kind === kind);
  const plan = firstSpellsPlan(of('class').find((c) => c.packEntryId === klass)!, 1, { spells: of('spell'), lists: of('spellList'), tables: of('table'), choices: {} }, kin ? of('race').find((r) => r.packEntryId === kin) : undefined)!;
  return { plan, all };
}

function show(pack: Record<string, Row[]>, klass: string, kin?: string) {
  const { plan, all } = planFor(pack, klass, kin);
  const saved: string[][] = [];
  function Step() {
    const [picks, setPicks] = useState<FirstSpellsPicks>(NO_PICKS);
    const onSave = async (book: string[]) => {
      saved.push(book);
      return true;
    };
    return (
      // In the book's type, as creation opens the step.
      <ToastHost>
        <BookType>
          <FirstSpellsStep plan={plan} picks={picks} onPicks={setPicks} title="First spells" counter={{ at: 7, of: 9 }} why={LINE} help={null} level={1} tables={all} onBack={() => undefined} onSave={onSave} />
        </BookType>
      </ToastHost>
    );
  }
  render(<Step />);
  return { user: userEvent.setup(), saved };
}

const rulesTiles = () => screen.queryAllByRole('list', { name: 'Rules' }).flatMap((l) => within(l).getAllByRole('button'));
const group = (name: RegExp) => within(screen.getByRole('group', { name }));
const hint = () => screen.getByRole('status', { name: 'Step status' }).textContent;
const headings = () => [...document.querySelectorAll('.pick-group__title')].map((t) => t.textContent);

describe("First spells in the book's words", () => {
  // Purpose: a spell is a tile with its name and Pick alone; the name opens it and says so, Pick picks, in the tile and in
  // the pop-up; the count and Next follow each pick.
  it('draws each spell as a tile; the name opens it, Pick picks, and the foot and Next follow', async () => {
    const { user, saved } = show(firstSpellsPack(plain), 'reed-witch');
    const spells = group(/^Pick 2/);
    const grip = spells.getByRole('button', { name: 'Mire grip' });
    expect(grip.getAttribute('aria-haspopup')).toBe('dialog');
    expect(document.querySelector('.pick-row svg, .pick-row__blurb, .pick-row__source')).toBeNull();
    await user.click(spells.getByRole('checkbox', { name: 'Pick Mire grip' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(spells.getByText('1 of 2 picked')).toBeTruthy();
    expect(hint()).toBe('1 spell, 1 roll and 2 level 0 spells to go');

    await user.click(spells.getByRole('button', { name: 'Reed whisper' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Reed whisper' })).getByRole('button', { name: 'Pick Reed whisper' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(spells.getByText('2 of 2 picked')).toBeTruthy();
    for (const name of ['Pick Frog chorus', 'Pick Dry boots']) await user.click(screen.getByRole('checkbox', { name }));
    // Only the roll is left: the line over its table says it, so the foot is empty; Next still says why it stops.
    expect(hint()).toBe('');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText(/^Roll d4 at the table, then tap what it shows/)).toBeTruthy();
    expect(saved).toEqual([]);
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('radio', { name: /^3 Damp wick/ }));
    expect(hint()).toBe('6 spells in your book');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(saved).toHaveLength(1));
  });

  // Purpose: the facts stand over the book's text, and a spell of two ways shows every word of both.
  it('puts the facts over the text in the pop-up, and shows both ways of a spell whole', async () => {
    const { user } = show(firstSpellsPack(plain), 'reed-witch');
    await user.click(group(/^From your class/).getByRole('button', { name: 'Glimmer' }));
    const open = await screen.findByRole('dialog', { name: 'Glimmer' });
    const said = open.textContent!;
    for (const words of ['Yes: Dousing', 'is as bright as one candle.', 'One light in range goes out, and stays out for a turn.', 'Fen rules p. 40']) expect(said).toContain(words);
    const order = ['Level', 'Range', 'Duration', 'Reversible', 'A small light is lit.', 'Lit.', 'Doused (the other way).', 'Fen rules p. 40'].map((words) => said.indexOf(words));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order).not.toContain(-1);
  });

  // Purpose: the tile is the picked class's own paragraph: a mark inside a longer ability gives that paragraph alone,
  // under its lead; the app's line goes; another class has another tile.
  it("opens the class's own paragraph from the rules tile, and changes with the class", async () => {
    const { user } = show(firstSpellsPack(plain), 'reed-witch');
    expect(rulesTiles().map((b) => b.textContent)).toEqual(['Keeping whispers']);
    expect(screen.queryByText(LINE)).toBeNull();
    await user.click(rulesTiles()[0]!);
    const open = await screen.findByRole('dialog', { name: 'Keeping whispers' });
    expect(open.textContent).toContain('A new witch knows two whispers of their choice');
    expect(open.textContent).not.toMatch(/Reed sense|tower/);
    cleanup();
    show(firstSpellsPack(plain), 'fen-cantor');
    expect(rulesTiles().map((b) => b.textContent)).toEqual(['Humming']);
    expect(screen.queryByText('Roll on both tables; a charm and a whisper.')).toBeNull();
  });

  // Purpose: two marks are two tiles, in the pack's order.
  it('has one tile for each mark, in the pack’s order', () => {
    show(firstSpellsPack(plain, ['two']), 'reed-witch');
    expect(rulesTiles().map((b) => b.textContent)).toEqual(['Keeping whispers', 'Whispers and iron']);
  });

  // Purpose: a class without the mark keeps the app's line and the pack's note; a pack without spell texts keeps the rows
  // with their short lines and ⓘ.
  it('reads as before without the mark, and without the spell texts', () => {
    show(firstSpellsPack(plain, ['nomark']), 'fen-cantor');
    expect(rulesTiles()).toEqual([]);
    for (const line of [LINE, 'Roll on both tables; a charm and a whisper.']) expect(screen.getByText(line)).toBeTruthy();
    cleanup();
    show({ ...plain, spells: plain.spells!.map((s) => ({ ...s, notes: undefined })) }, 'reed-witch');
    expect(screen.getByText(LINE)).toBeTruthy();
    const whisper = group(/^Pick 2/).getByRole('button', { name: /^Reed whisper/ });
    expect(whisper.getAttribute('aria-haspopup')).toBeNull();
    expect(whisper.querySelector('svg')).toBeTruthy();
    expect(screen.getByText('A message carried by the reeds.')).toBeTruthy();
  });

  // Purpose: a class that prays has no book: its given prayers are "always yours", with no Pick, and the foot counts spells.
  it('says "always yours" and "8 spells" for a class that prays, each prayer a tile that opens', async () => {
    const { user } = show(firstSpellsPack(plain, ['prays']), 'marsh-chaplain');
    const given = group(/^From your class/);
    expect(given.getByText('always yours')).toBeTruthy();
    expect(given.getAllByText('Given')).toHaveLength(8);
    expect(given.queryByRole('checkbox')).toBeNull();
    expect(hint()).toBe('8 spells');
    await user.click(given.getByRole('button', { name: 'Mend a wick' }));
    expect((await screen.findByRole('dialog', { name: 'Mend a wick' })).textContent).toContain('The whole of what the book says of Mend a wick.');
  });

  // Purpose: a class with two tables and a kindred with one have one heading each, and the kindred's rule is under its own.
  it('gathers three tables under two headings, with the kindred’s rule under its own', () => {
    show(firstSpellsPack(plain, ['kindred']), 'fen-cantor', 'stone-kin');
    expect(headings()).toEqual(['From your class', 'From your kindred']);
    expect(document.querySelectorAll('.book-tap-table')).toHaveLength(3);
    expect(group(/^From your class$/).queryByRole('button', { name: 'Old charms' })).toBeNull();
    expect(group(/^From your kindred$/).getByRole('button', { name: 'Old charms' })).toBeTruthy();
    expect(screen.queryByText('Each of the stone kin has one charm.')).toBeNull();
    expect(hint()).toBe('');
  });

  // Purpose: a kindred without the mark keeps its note as today, beside a class with its tile.
  it('keeps the note of a kindred without the mark', () => {
    const pack = firstSpellsPack(plain, ['kindred']);
    show({ ...pack, races: pack.races!.map((r) => ({ ...r, abilities: [] })) }, 'fen-cantor', 'stone-kin');
    expect(rulesTiles().map((b) => b.textContent)).toEqual(['Humming']);
    expect(screen.getByText('Each of the stone kin has one charm.')).toBeTruthy();
  });

  // Purpose: powers of the class's own list, and the level 0 spells, are the same tiles.
  it('draws powers and level 0 spells as the same tiles', () => {
    show(firstSpellsPack(plain, ['powers']), 'lantern-warden');
    expect(group(/^Warden lights: pick 2/).getAllByRole('checkbox')).toHaveLength(4);
    expect(document.querySelector('.pick-row svg')).toBeNull();
    cleanup();
    show(firstSpellsPack(plain), 'reed-witch');
    expect(group(/^Level 0: pick 2/).getByRole('button', { name: 'Frog chorus' }).getAttribute('aria-haspopup')).toBe('dialog');
  });
});
