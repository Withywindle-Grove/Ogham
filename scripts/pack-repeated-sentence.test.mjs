// A long sentence pasted into several entries of one pack (spec setting-format A-D16, C-R4, ruling lb-26). Every name
// and sentence is invented (hard rule 2).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPEATED_SENTENCE, repeatedSentenceNotes } from './pack-repeated-sentence.mjs';

const PASTE = 'The reeds whisper of a lantern drowned beneath the fen.';
const SHORT = 'The reeds whisper of a drowned lantern.';
const entry = (id, description) => ({ kind: 'item', packEntryId: id, name: id, data: { description } });

describe('a sentence repeated across entries', () => {
  // Purpose: an eight-word sentence in three entries is noted once, its first words and the three entries named.
  it('notes a long sentence in three entries once', () => {
    const notes = repeatedSentenceNotes([entry('fen-a', `A reed cloak. ${PASTE}`), entry('fen-b', PASTE), entry('fen-c', `${PASTE}  Light as mist.`)]);
    expect(notes).toEqual(['"The reeds whisper of a lantern …" appears word for word in 3 entries: fen-a, fen-b, fen-c.']);
  });

  // Purpose: the same sentence in only two entries is no note.
  it('says nothing for two entries', () => {
    expect(repeatedSentenceNotes([entry('fen-a', PASTE), entry('fen-b', PASTE), entry('fen-c', 'A reed cloak.')])).toEqual([]);
  });

  // Purpose: a sentence under eight words is no note, in however many entries.
  it('says nothing for a sentence under eight words', () => {
    expect(SHORT.split(' ').length).toBe(REPEATED_SENTENCE.minWords - 1);
    expect(repeatedSentenceNotes(['a', 'b', 'c', 'd'].map((id) => entry(`fen-${id}`, SHORT)))).toEqual([]);
  });

  // Purpose: the note names the first five entries and counts the rest ("and 2 more"), and a sentence twice in one
  // entry, or deep in a table's rows, counts that entry once.
  it('names the first five entries and counts the rest', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => `fen-${id}`);
    const rows = { kind: 'table', packEntryId: 'fen-g', name: 'Fen sayings', data: { rows: [{ result: PASTE }, { result: PASTE }] } };
    const notes = repeatedSentenceNotes([...ids.map((id) => entry(id, `${PASTE} ${PASTE}`)), rows]);
    expect(notes).toEqual(['"The reeds whisper of a lantern …" appears word for word in 7 entries: fen-a, fen-b, fen-c, fen-d, fen-e and 2 more.']);
  });

  // Purpose: an obstacle's note (a route's barrier.note) is the book's own words for the GM, repeated on purpose, so
  // it is left out; the same sentence elsewhere in those routes is still counted.
  it('leaves out an obstacle\'s note', () => {
    const route = (id, data) => ({ kind: 'route', packEntryId: id, name: id, data });
    const barred = (id) => route(id, { from: 'fen-a', to: 'fen-b', barrier: { name: 'the weir', note: PASTE } });
    expect(repeatedSentenceNotes([barred('way-a'), barred('way-b'), barred('way-c')])).toEqual([]);
    const noted = (id) => route(id, { notes: PASTE, barrier: { note: PASTE } });
    expect(repeatedSentenceNotes([noted('way-a'), noted('way-b'), noted('way-c')])).toEqual(['"The reeds whisper of a lantern …" appears word for word in 3 entries: way-a, way-b, way-c.']);
  });

  // Purpose: the checker prints the note for a pack file, and a note never changes the exit code.
  it('is printed by pack:check, exit 0', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pack-repeated-'));
    try {
      const file = join(dir, 'fen.pack.json');
      const item = (id) => ({ id, name: id, weightCoin: 10, description: PASTE });
      writeFileSync(file, JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-gear', name: 'Fen gear', kind: 'homebrew' }, items: [item('fen-a'), item('fen-b'), item('fen-c')] }));
      const run = spawnSync(process.execPath, ['scripts/check-pack.mjs', file], { encoding: 'utf8' });
      expect(run.stdout).toContain('"The reeds whisper of a lantern …" appears word for word in 3 entries: fen-a, fen-b, fen-c.');
      expect(run.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
