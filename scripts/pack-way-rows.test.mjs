// BT7 (#2437): the pack checker's notes on a hidden way's `rows`, the lines of the book that describe it (07 §3). Every
// name is invented (hard rule 2).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { wayRowFindings } from './pack-way-rows.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LOFT = [
  { id: 'nl-gap', p: 'A gap behind the nets.' },
  { id: 'nl-danger', title: 'Danger', box: [{ p: 'Gulls dive.' }], tap: { fight: ['nl-gull'] } },
  { id: 'nl-drift', table: { title: 'What drifts by', die: 'd2', columns: ['', 'Find'], rows: [['1', 'Rope'], ['2', 'A bell']] } },
  { p: 'A row with no id.' },
];
/** A pack with the net loft, the eel cellar and one hidden way between them. */
const packWith = (way) => ({
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { id: 'net-loft', name: 'The Net Loft', version: '1.0.0', kind: 'adventure' },
  statBlocks: [{ id: 'nl-gull', name: 'Bold gull' }],
  locations: [
    { id: 'nl-loft', name: 'Net loft', type: 'location', gm: { text: { blocks: LOFT } } },
    { id: 'nl-cellar', name: 'Eel cellar', type: 'location', gm: { text: { blocks: [{ id: 'nl-steps', lead: 'Steps', text: 'They go up.' }] } } },
  ],
  routes: [{ id: 'nl-way', from: 'nl-loft', to: 'nl-cellar', type: 'secret', hidden: true, travel: { value: 1, unit: 'turn' }, ...way }],
});
const notes = (way) => wayRowFindings(packWith(way)).map((f) => f.text);
const NO_WAY_TO_SHOW = `routes: "nl-way": a hidden way with neither rows nor a door: the GM can't show it to the players from the app. Name the row of the book's text that describes it: "rows": { "from": "<row id>" }.`;

describe('the notes on a hidden way’s lines', () => {
  // Purpose: a way with a right line at one end or at both is told nothing of, nor is one the GM shows another way: by its
  // door on the map, or by opening it (`onlyAfter`). An open way needs none.
  it.each([
    ['a line at each end', { rows: { from: 'nl-gap', to: 'nl-steps' } }],
    ['a line at one end', { rows: { to: 'nl-steps' } }],
    ['a door', { door: { x: 3, y: 0.5 } }],
    ['a way that waits for the GM', { onlyAfter: { note: 'Once the bell is rung.' } }],
    ['an open way', { type: 'path', hidden: false }],
  ])('says nothing of %s', (_what, way) => {
    expect(notes(way)).toEqual([]);
  });

  // Purpose: with neither, no screen of the app shows the way (#2364), so the pack's maker hears of it; a way that the
  // pack hides by a mark for the GM alone is hidden too, and an empty `rows` is none.
  it.each([
    ['no `rows`', {}],
    ['an empty `rows`', { rows: {} }],
    ['a way hidden by `gmOnly`', { type: 'path', hidden: undefined, gmOnly: ['to'] }],
  ])('notes a hidden way with %s and no door', (_what, way) => {
    expect(notes(way)).toEqual([NO_WAY_TO_SHOW]);
  });

  // Purpose: an id is looked for in the text of its own end alone, and the note names that place.
  it('notes an id that is no row of its end’s place', () => {
    const no = (end, id, place) => `routes: "nl-way": rows.${end} "${id}" (of "${place}") isn't a row of that place's book text (the id of a gm.text block).`;
    expect(notes({ rows: { from: 'nl-gone' } })).toEqual([no('from', 'nl-gone', 'nl-loft')]);
    expect(notes({ rows: { from: 'nl-steps', to: 'nl-gap' } })).toEqual([no('from', 'nl-steps', 'nl-loft'), no('to', 'nl-gap', 'nl-cellar')]);
  });

  // Purpose (hard rule 5): a danger box has no eye, so a way named by it could never be shown.
  it('notes a row that players never see', () => {
    expect(notes({ rows: { from: 'nl-danger' } })).toEqual(['routes: "nl-way": rows.from "nl-danger" (of "nl-loft") is a row that players never see (a danger box, a source, a stat line, or an id used twice), so no eye shows the way.']);
  });

  // Purpose: a table's eyes show one of its rows each, and none of them shows the way (bookRowEyes.tsx).
  it('notes a table', () => {
    expect(notes({ rows: { from: 'nl-drift' } })).toEqual(['routes: "nl-way": rows.from "nl-drift" (of "nl-loft") is a table, whose rows show one at a time, so its eyes show no way; name a lead-in, a paragraph, a list or a box.']);
  });

  // Purpose: what the app leaves out of `rows` is said, and a way left with no line is noted as one.
  it('notes a `rows` that is no pair of ids', () => {
    const odd = 'routes: "nl-way": rows should be { "from": "<row id>", "to": "<row id>" }, each a row of that end\'s text and each optional; anything else in it is left out.';
    expect(notes({ rows: 'nl-gap' })).toEqual([odd, NO_WAY_TO_SHOW]);
    expect(notes({ rows: ['nl-gap'] })).toEqual([odd, NO_WAY_TO_SHOW]);
    expect(notes({ rows: { from: 'nl-gap', at: 'nl-steps' } })).toEqual([odd]);
    expect(notes({ rows: { from: 'nl-gap', to: 4 } })).toEqual([odd]);
    expect(notes({ rows: { from: 'nl-gap', to: null } })).toEqual([]);
  });

  // Purpose: a way that still writes a place's old id is read as the app reads it, through the rename.
  it('follows a renamed place', () => {
    const file = packWith({ from: 'nl-old-loft', rows: { from: 'nl-gap' } });
    file.locations[0].replaces = ['nl-old-loft'];
    expect(wayRowFindings(file)).toEqual([]);
  });

  // Purpose: nothing a pack writes makes the check fail.
  it('is forgiving of what it cannot read', () => {
    for (const file of [null, {}, { routes: 'x' }, { routes: [null, 7, {}, { id: 'a', from: 'b' }] }, { locations: [null, { id: 4 }], routes: [{ id: 'a', from: 'b', to: 'c', rows: { from: 'd' } }] }]) expect(wayRowFindings(file)).toEqual([]);
  });

  // Purpose: `pack:check` prints them as notes, and a note alone leaves the exit code 0.
  it('are printed by the checker, with exit code 0', () => {
    const dir = mkdtempSync(join(tmpdir(), 'way-rows-'));
    try {
      const path = join(dir, 'net-loft.pack.json');
      writeFileSync(path, JSON.stringify(packWith({})));
      const run = spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), path], { cwd: CHECKOUT, encoding: 'utf8' });
      expect(run.stdout).toContain(`Note: ${NO_WAY_TO_SHOW}`);
      expect(run.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
