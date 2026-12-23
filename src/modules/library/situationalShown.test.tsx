// @vitest-environment jsdom
// Where a figure that depends on the situation, and pursuit in parts, reach the app (spec setting-format, A-D5, A-D6;
// ⚑ A-2 and ⚑ A-5 ruled 2026-12-01): the pack reader keeps both as written; every place that shows a stat block's field
// shows its words ("7, 10 in its lair, 12 at night"), never "[object Object]"; the editor keeps the figure as the pack
// wrote it unless its words are changed; no screen shows pursuit's parts yet. Every name is invented (hard rule 2).
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EntryEditor } from '../../app/EntryEditor.tsx';
import { StatBlock, StatLine } from '../../app/StatBlock.tsx';
import { describeEntry, type Line } from './describe.ts';
import { buildReference, type ReferencePackInput } from './gmReference.ts';
import { readPackFile } from './packMarkdown.ts';
import type { PackEntry } from './packFile.ts';
import { layOutStatBlock, type StatBlockShown } from './statBlockLayout.ts';

afterEach(cleanup);

const MORALE = { value: 7, when: [{ value: 10, when: 'in its lair' }, { value: 12, when: 'at night' }] };
const WORDS = '7, 10 in its lair, 12 at night';

const lurker: Record<string, unknown> = {
  id: 'bog-lurker',
  name: 'Bog lurker',
  hp: '2d8',
  fields: { Armour: '7', Morale: MORALE, Speed: '60 swimming' },
  variants: [{ name: 'Elder', fields: { Armour: '5', Morale: MORALE } }],
};

const layout = { descriptor: [], groups: [[['Armour', 'hp'], ['Morale', 'Speed']]], hide: [] };

const flat = (lines: Line[]): string[] => lines.flatMap((l) => [l.label, l.value ?? '', ...flat(l.lines ?? [])]);
const shownText = (shown: StatBlockShown) => [
  shown.descriptor ?? '',
  ...shown.groups.flat(2).map((f) => `${f.label} ${f.value}`),
  ...shown.line.map((f) => `${f.label} ${f.value}`),
  ...flat(shown.rest),
];

describe('the pack reader keeps both as written', () => {
  // Purpose: a pack file in, the stat block's situational field and the rules set's pursuit parts come out as written, a
  // part's own table (`tableId`, #1943) among them.
  it('reads the field and pursuit.parts unchanged', () => {
    const parts = [
      { heading: 'In the reeds', text: 'Pursuers lose the trail on a 1 in 6.' },
      { heading: 'On open water', text: 'The faster boat closes each round.', tableId: 'fen-boat-chance' },
    ];
    const file = {
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { id: 'fen-rules', name: 'Fen rules' },
      rulesSets: [{ id: 'fen-rules', name: 'Fen rules', pursuit: { note: 'The fleeing side rolls first.', evade: 'Slip away on a 1 in 6.', parts } }],
      statBlocks: [lurker],
    };
    const read = readPackFile('fen.json', JSON.stringify(file));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    const block = read.pack.entries.find((e) => e.kind === 'statBlock')!;
    expect((block.data.fields as Record<string, unknown>).Morale).toEqual(MORALE);
    const rules = read.pack.entries.find((e) => e.kind === 'rulesSet')!;
    expect((rules.data.pursuit as Record<string, unknown>).parts).toEqual(parts);
    expect((rules.data.pursuit as Record<string, unknown>).evade).toBe('Slip away on a 1 in 6.');
  });
});

describe('every place that shows a stat block field shows its words', () => {
  // Purpose: laid out by its pack's layout, the figure reads as its words in its group and on the waiting card's line.
  it('with a layout: the group and the stat line', () => {
    const shown = layOutStatBlock(lurker, layout);
    expect(shown.groups[0]![1]).toEqual([
      { label: 'Morale', value: WORDS },
      { label: 'Speed', value: '60 swimming' },
    ]);
    expect(shown.line).toContainEqual({ label: 'Morale', value: WORDS });
    expect(shownText(shown).join(' ')).not.toContain('[object Object]');
  });

  // Purpose: with no layout (one compact group), and on a variant (shown with the rest), the words show the same.
  it('with no layout, and on a variant', () => {
    const shown = layOutStatBlock(lurker, null);
    expect(shown.groups[0]![0]).toContainEqual({ label: 'Morale', value: WORDS });
    expect(shown.line).toContainEqual({ label: 'Morale', value: WORDS });
    const text = shownText(shown);
    expect(text.filter((t) => t === WORDS || t === `Morale ${WORDS}`).length).toBeGreaterThanOrEqual(3);
    expect(flat(shown.rest)).toContain(WORDS);
    expect(text.join(' ')).not.toContain('[object Object]');
  });

  // Purpose: the stat block part and the stat line, drawn, show the words and no "[object Object]".
  it('drawn: the stat block and the stat line', () => {
    const shown = layOutStatBlock(lurker, layout);
    const html = renderToStaticMarkup(
      <>
        <StatBlock shown={shown} source={null} />
        <StatLine figures={shown.line} />
      </>,
    );
    expect(html).toContain(WORDS);
    expect(html).not.toContain('[object Object]');
  });

  // Purpose: the Rules browser's lines for an entry with such a field read its words.
  it('described as lines', () => {
    const entry: PackEntry = { kind: 'statBlock', packEntryId: 'bog-lurker', name: 'Bog lurker', data: lurker };
    const lines = flat(describeEntry(entry, () => undefined, { gm: true }).lines);
    expect(lines).toContain(WORDS);
    expect(lines.join(' ')).not.toContain('[object Object]');
  });

  // Purpose: a plain field reads as it did, with or without a situational one beside it.
  it('a plain field reads as before', () => {
    const shown = layOutStatBlock({ name: 'Reed wisp', fields: { Armour: 9, Morale: '6' } }, null);
    expect(shown.groups[0]![0]).toEqual([
      { label: 'Armour', value: '9' },
      { label: 'Morale', value: '6' },
    ]);
  });
});

describe("the editor's stat line", () => {
  const editing = () => {
    const onSave = vi.fn<(data: Record<string, unknown>) => Promise<string | null>>(async () => null);
    render(
      <EntryEditor
        kind="statBlock"
        entry={{ kind: 'statBlock', packEntryId: 'bog-lurker', name: 'Bog lurker', data: { id: 'bog-lurker', name: 'Bog lurker', fields: { Armour: '7', Morale: MORALE } } }}
        entries={[]}
        usedIds={new Set(['bog-lurker'])}
        onSave={onSave}
        onCancel={() => {}}
      />,
    );
    return onSave;
  };

  // Purpose: the editor shows the figure's words, and editing another line saves the figure as the pack wrote it.
  it('shows the words and keeps the figure when another line is edited', async () => {
    const onSave = editing();
    expect(screen.getByLabelText('Stat line 2: value')).toHaveProperty('value', WORDS);
    expect(document.body.innerHTML).not.toContain('[object Object]');
    const armour = screen.getByLabelText('Stat line 1: value');
    await userEvent.clear(armour);
    await userEvent.type(armour, '6');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]![0].fields).toEqual({ Armour: '6', Morale: MORALE });
  });

  // Purpose: words the GM changes are saved as the words typed.
  it('saves changed words as words', async () => {
    const onSave = editing();
    const morale = screen.getByLabelText('Stat line 2: value');
    await userEvent.clear(morale);
    await userEvent.type(morale, '8');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave.mock.calls[0]![0].fields).toEqual({ Armour: '7', Morale: '8' });
  });

  // Purpose: a figure written another way (no everyday value, or its condition as words) shows as its words, never
  // "[object Object]", and is kept as the pack wrote it while its words are not changed (review finding 3).
  it('shows a figure written another way as words, and keeps it', async () => {
    const noValue = { when: [{ value: 10, when: 'in its lair' }] };
    const whenAsWords = { value: 7, when: 'in its lair' };
    const onSave = vi.fn<(data: Record<string, unknown>) => Promise<string | null>>(async () => null);
    render(
      <EntryEditor
        kind="statBlock"
        entry={{ kind: 'statBlock', packEntryId: 'bog-lurker', name: 'Bog lurker', data: { id: 'bog-lurker', name: 'Bog lurker', fields: { Armour: '7', Morale: noValue, Speed: whenAsWords } } }}
        entries={[]}
        usedIds={new Set(['bog-lurker'])}
        onSave={onSave}
        onCancel={() => {}}
      />,
    );
    expect(document.body.innerHTML).not.toContain('[object Object]');
    expect(screen.getByLabelText('Stat line 2: value')).toHaveProperty('value', '10 in its lair');
    expect(screen.getByLabelText('Stat line 3: value')).toHaveProperty('value', '7 in its lair');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave.mock.calls[0]![0].fields).toEqual({ Armour: '7', Morale: noValue, Speed: whenAsWords });
  });
});

describe('no screen shows pursuit.parts yet (⚑ A-2)', () => {
  const pack: ReferencePackInput = { packId: 'fen', name: 'Fen rules', shortName: 'Fen rules', kind: 'setting' };
  const rules = (pursuit: Record<string, unknown>) => ({ packId: 'fen', kind: 'rulesSet' as const, packEntryId: 'fen-rules', name: 'Fen rules', data: { id: 'fen-rules', name: 'Fen rules', pursuit } });
  const plain = { note: 'The fleeing side rolls first.', evade: 'Slip away on a 1 in 6.', drop: 'Dropped food slows them.' };
  const parts = [{ heading: 'In the reeds', text: 'Pursuers lose the trail in the reeds.' }];

  // Purpose: the GM reference's Pursuit entry is the same with and without parts.
  it('the GM reference', () => {
    const pursuitOf = (p: Record<string, unknown>) => buildReference([pack], [rules(p)])[0]!.panels.find((panel) => panel.id === 'combat')!.entries.find((e) => e.heading === 'Pursuit');
    expect(pursuitOf({ ...plain, parts })).toEqual(pursuitOf(plain));
    expect(pursuitOf(plain)).toBeDefined();
  });

  // Purpose: the Rules browser's lines for the rules set leave the parts out and keep the rest of pursuit.
  it("the Rules browser's lines", () => {
    const withParts = describeEntry(rules({ ...plain, parts }), () => undefined, { gm: true });
    expect(withParts).toEqual(describeEntry(rules(plain), () => undefined, { gm: true }));
    expect(flat(withParts.lines).join(' ')).not.toContain('In the reeds');
  });
});
