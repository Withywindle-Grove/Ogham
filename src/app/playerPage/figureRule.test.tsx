// The rule behind the book at Scores and at Saves (#1834), where an option can switch it off (#1840). Invented names.
import { describe, expect, it } from 'vitest';
import { readOptions } from '../../modules/library/options.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import type { ChapterSetting } from '../RuleChapter.tsx';
import { figureRule } from './FigureRule.tsx';

const mark = { rulesFor: 'character', chapter: 'Harm' };
const file = {
  format: 'tabletop-pack',
  formatVersion: 3,
  meta: { id: 'fen', name: 'Fen', kind: 'setting' },
  parts: [{ id: 'luck', name: 'Luck', kind: 'rules', ...mark }],
  options: [{ id: 'saves', name: 'Saves', part: 'luck', notes: 'Roll against the marsh.', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] }],
};

describe('the rule behind Saves', () => {
  // Purpose: Reference reads a switched-off rule, marked so; the book at Saves says how the campaign plays, so it does not.
  it('is a rule in force, never one an option switches off', () => {
    const read = readPackJson(JSON.stringify(file));
    if (!read.ok) throw new Error(read.message);
    const entries = read.pack.entries.map((e) => ({ ...e, packId: 'fen' }));
    const setting = (choice: string) =>
      ({ packs: [], all: entries, ruleSources: [{ packId: 'fen', name: 'Fen', shortName: 'Fen', kind: 'setting', rules: readOptions(entries), choices: { saves: choice }, supplement: { parts: read.pack.parts ?? [], entries, writtenFor: '' } }] }) as unknown as ChapterSetting;
    expect(figureRule('saves', setting('on'))?.section.title).toBe('Saves');
    expect(figureRule('saves', setting('off'))).toBeNull();
  });
});
