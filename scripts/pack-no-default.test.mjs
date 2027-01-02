// npm run pack:check's notes and list for an option's `noDefault` mark (PB1, #2545; brl-3). Every name is invented.
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { noDefaultLines, noDefaultNotes } from './pack-no-default.mjs';

const check = (name) => execFileSync(process.execPath, ['scripts/check-pack.mjs', `scripts/fixtures/${name}.fixture.json`], { encoding: 'utf8' });

describe('options whose book prefers no choice (noDefault)', () => {
  // Purpose: each way to write the mark wrongly is noted by its option's id, and a mark set to false is not.
  it('notes each fault of the fixture, and nothing on a mark set to false', () => {
    const out = check('no-default-faults');
    expect(out).toContain('Format notes (4):');
    expect(out).toContain('"mark-in-words": noDefault should be true or false');
    expect(out).toContain('"no-default": noDefault needs a default beside it');
    expect(out).toContain('"one-choice": noDefault on an option with fewer than two choices');
    expect(out).toContain('"marked-overlay": noDefault on an option that extends another does nothing');
    expect(out).not.toContain('"plain-mark"');
  });

  // Purpose: the marked options are listed by name and id, in the pack's order, and a pack that writes the mark well gets no note.
  it('lists the marked options of a sound pack, with no note', () => {
    const out = check('pick-1-river-setting');
    expect(out).toContain('The book prefers no choice, a new campaign must pick one (3):\n  - What fits in the hold (hold-room)\n  - Who boards first (ferry-order)\n  - Losing the current (lost-current)\n');
    expect(out).not.toContain('Format notes');
    expect(out).not.toContain('Left out');
  });

  // Purpose: a pack with no mark gets neither a note nor a list.
  it('says nothing about a pack with no mark', () => {
    const entries = [{ kind: 'option', packEntryId: 'songs', name: 'Reed songs', data: { choices: [] } }, { kind: 'item', packEntryId: 'rope', name: 'Rope', data: { noDefault: 'yes' } }];
    expect(noDefaultNotes(entries)).toEqual([]);
    expect(noDefaultLines(entries)).toEqual([]);
  });
});
