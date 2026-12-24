// @vitest-environment jsdom
// The rule reader (#1742; scene-build SB17, "Adventure"; page 97, 97-P12, 97-G69, approved 2026-12-22), from packs read by
// the importer's own reader. Invented packs and rules only (hard rule 2). In plain words:
//   * it opens on the first marked part, whole and in the pack's order, with where it stands under it, and a heading
//     tapped opens its page at its top;
//   * it draws no title: "Adventure" is its spoken name only;
//   * the GM reads a GM's part, marked "Only you"; a player's reader has no sign of it;
//   * with no part marked it says so, and shows no contents;
//   * on a phone the headings come first; a tap opens the page alone, and Back returns to the headings.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readOptions } from '../modules/library/options.ts';
import { readPackJson } from '../modules/library/packFile.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import type { ChapterSetting } from './RuleChapter.tsx';
import { RuleReader } from './RuleReader.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** A campaign's setting as the page holds it, from one pack file. */
function settingOf(file: Record<string, unknown>): ChapterSetting {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 3, ...file }));
  if (!read.ok) throw new Error(read.message);
  const { parts, groups, entries, meta } = read.pack;
  return {
    packs: [],
    all: entries.map((e) => ({ ...e, packId: 'fen', alsoIn: [], preferred: false }) as ResolvedEntry),
    ruleSources: [{ packId: 'fen', name: meta.name, shortName: meta.name, kind: 'setting', rules: readOptions(entries), choices: {}, supplement: { parts: parts ?? [], ...(groups ? { groups } : {}), entries, writtenFor: '' } }],
  };
}

const FEN = {
  meta: { id: 'fen', name: 'Fen Rules', kind: 'setting' },
  groups: [{ id: 'travel', name: 'Below ground', rulesFor: 'adventuring' }, { id: 'fights', name: 'Fights' }],
  parts: [
    { id: 'dark', name: 'In the dark', kind: 'rules', group: 'travel' },
    { id: 'blows', name: 'Blows', kind: 'rules', group: 'fights' },
  ],
  gmReference: [
    { id: 'turns', title: 'Turns and time', part: 'dark', entries: [{ text: 'A turn is as long as a candle stub.', source: 'p. 11' }] },
    { id: 'hatches', title: 'Hatches', part: 'dark', entries: [{ heading: 'Stuck hatches', text: 'Lean on it.', source: 'p. 12' }, { heading: 'Barred hatches', text: { blocks: [{ p: 'Find another way.' }] }, source: 'p. 12' }] },
    { id: 'secret', title: 'What listens', part: 'dark', gmOnly: true, entries: [{ text: 'It counts their steps.' }] },
    { id: 'blows-text', title: 'Striking', part: 'blows', entries: [{ text: 'Roll to hit.' }] },
  ],
};

const open = (props: Partial<Parameters<typeof RuleReader>[0]> = {}) => {
  const onClose = vi.fn();
  render(<RuleReader setting={settingOf(FEN)} gm onClose={onClose} {...props} />);
  return { onClose, sheet: within(screen.getByRole('dialog', { name: 'Adventure' })) };
};
const contents = () => within(screen.getByRole('navigation', { name: 'Contents' })).getAllByRole('button').map((b) => b.textContent);
const page = () => screen.getByRole('article').textContent;

describe('the rule reader (97-G69)', () => {
  // Purpose: the marked chapter's headings, in the pack's order, and nothing of another chapter; the first is open, its
  // heading the sheet's only one, and no "Adventure" is drawn (Francis, 2026-12-22).
  it('opens on the first marked part, with no title of its own', () => {
    const { sheet } = open();
    expect(contents()).toEqual(['Turns and time', 'Hatches', 'What listensOnly you']);
    expect(sheet.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Turns and time']);
    expect(page()).toBe('A turn is as long as a candle stub.Fen Rules, Below ground, p. 11');
    expect(sheet.queryByText('Adventure')).toBeNull();
  });

  // Purpose: a heading tapped shows its whole page, each entry under its own heading, its pages named once, from its top.
  it('opens another heading’s page whole, at its top', async () => {
    const { sheet } = open();
    screen.getByRole('dialog').scrollTop = 300;
    await userEvent.click(sheet.getByRole('button', { name: 'Hatches' }));
    expect(sheet.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Hatches', 'Stuck hatches', 'Barred hatches']);
    expect(page()).toBe('Stuck hatchesLean on it.Barred hatchesFind another way.Fen Rules, Below ground, p. 12');
    expect(sheet.getByRole('button', { name: 'Hatches' }).getAttribute('aria-current')).toBe('true');
    expect(screen.getByRole('dialog').scrollTop).toBe(0);
  });

  // Purpose (#1947): a rule whose table the pack names beside its words (`tableId`) shows that table whole under them,
  // whether the words are plain or in blocks, before the book's source line; once, where the words draw it themselves;
  // and a table this reader does not have adds nothing.
  it('shows the table a rule names, under its words', () => {
    const reeds = { id: 'reeds', name: 'Reeds', die: 'd4', rows: [{ min: 1, max: 3, result: 'Wet' }, { min: 4, max: 4, result: 'Dry' }] };
    const entries = [
      { heading: 'Plain', text: 'Roll for reeds.', tableId: 'reeds' },
      { heading: 'Blocks', text: { blocks: [{ p: 'Roll again.' }, { source: 'p. 13' }] }, tableId: ' reeds ' },
      { heading: 'Drawn', text: { blocks: [{ box: [{ tableRef: 'reeds' }] }, { p: 'After it.' }] }, tableId: 'reeds' },
      { heading: 'Lost', text: 'No such thing.', tableId: 'gone' },
    ];
    open({ setting: settingOf({ ...FEN, tables: [reeds], gmReference: [{ id: 'reed-rule', title: 'Reeds underfoot', part: 'dark', entries }] }) });
    const table = 'Reedsd41–3Wet4Dry';
    expect(page()).toBe(`PlainRoll for reeds.${table}BlocksRoll again.${table}p. 13Drawn${table}After it.LostNo such thing.Fen Rules, Below ground`);
  });

  // Purpose (hard rule 5): a player's reader (#1691) has no sign of a part the pack keeps for the GM.
  it('keeps a GM’s part from a player', () => {
    open({ gm: false });
    expect(contents()).toEqual(['Turns and time', 'Hatches']);
  });

  // Purpose (#1691: "With several packs there is one list in the packs' order, and the source line names the pack"): the
  // setting's parts, then each other pack's in the stack's order, in one list with no pack's name in it; two parts of the
  // same title stay two; the open page's last line says whose it is.
  it('shows several packs in one list, and names the pack under the words', async () => {
    const pack = (id: string, name: string, kind: string, title: string, text: string): ChapterSetting => {
      const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 3, meta: { id, name, kind }, gmReference: [{ id: `${id}-rule`, title, rulesFor: 'adventuring', entries: [{ text, source: 'p. 3' }] }] }));
      if (!read.ok) throw new Error(read.message);
      const { entries, meta } = read.pack;
      return {
        packs: [],
        all: entries.map((e) => ({ ...e, packId: id, alsoIn: [], preferred: false }) as ResolvedEntry),
        ruleSources: [{ packId: id, name: meta.name, shortName: meta.name, kind, rules: readOptions(entries), choices: {}, supplement: { parts: [], entries, writtenFor: '' } }],
      } as ChapterSetting;
    };
    const stack = [pack('weirs', 'The eel weirs', 'adventure', 'Weirs', 'Mind the sluice.'), settingOf(FEN), pack('zine', 'Lantern Zine', 'supplement', 'Hatches', 'Oil it first.')];
    const setting: ChapterSetting = { packs: [], all: stack.flatMap((s) => s.all), ruleSources: stack.flatMap((s) => s.ruleSources ?? []) };
    const { sheet } = open({ gm: false, setting });
    expect(contents()).toEqual(['Turns and time', 'Hatches', 'Weirs', 'Hatches']);
    await userEvent.click(sheet.getAllByRole('button', { name: 'Hatches' })[1]!);
    expect(page()).toBe('Oil it first.Lantern Zine, p. 3');
    await userEvent.click(sheet.getByRole('button', { name: 'Weirs' }));
    expect(page()).toBe('Mind the sluice.The eel weirs, p. 3');
  });

  // Purpose (#1679): the parts of a pack's pursuit are the last heading of the GM's reader, with no "Only you" (a player's
  // device has the words), and a player's reader leaves them out.
  it('shows Pursuit to the GM with no "Only you", and leaves it out of a player’s reader', () => {
    const setting = settingOf({ ...FEN, rulesSets: [{ id: 'fen-set', name: 'Fen set', pursuit: { note: 'Whoever is faster gets away.', parts: [{ heading: 'In the reeds', text: 'Pursuers lose a turn at each channel.' }] } }] });
    open({ setting });
    expect(contents().at(-1)).toBe('Pursuit');
    cleanup();
    open({ setting, gm: false });
    expect(contents()).toEqual(['Turns and time', 'Hatches']);
  });

  // Purpose: with no part marked it says so, and the only button is the ✕, which closes it.
  it('says so when no part is marked', async () => {
    const { sheet, onClose } = open({ setting: settingOf({ ...FEN, groups: [{ id: 'travel', name: 'Adventuring' }, { id: 'fights', name: 'Fights' }] }) });
    expect(sheet.getByText('These setting rules have no adventuring rules yet.')).toBeTruthy();
    expect(screen.queryByRole('navigation')).toBeNull();
    await userEvent.click(sheet.getByRole('button'));
    expect(onClose).toHaveBeenCalledOnce();
  });

  // Purpose: on a phone it is one step at a time: the headings alone, then the page alone with Back, and Escape goes back
  // a step before it closes the sheet.
  it('takes one step at a time on a phone', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.startsWith('not all'), media: query, addEventListener: () => {}, removeEventListener: () => {} }));
    const { sheet, onClose } = open();
    expect(contents()).toHaveLength(3);
    expect(screen.queryByRole('article')).toBeNull();
    await userEvent.click(sheet.getByRole('button', { name: 'Hatches' }));
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(page()).toContain('Lean on it.');
    await userEvent.click(sheet.getByRole('button', { name: 'Back' }));
    expect(contents()).toHaveLength(3);
    await userEvent.click(sheet.getByRole('button', { name: 'Hatches' }));
    await userEvent.keyboard('{Escape}');
    expect(contents()).toHaveLength(3);
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });
});
