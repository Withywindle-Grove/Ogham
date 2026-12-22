// PF1 of spec pack-format-for-the-scene (#1558; G-304): the pack checker's notes on the marks in a place's book text,
// run on the invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json (the test seam, pfs-1). Its
// arrival holds every mark written right; its loft holds each written wrong. Every name is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { bookMarkNotes } from './pack-book-marks.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES = join(CHECKOUT, 'scripts', 'fixtures');
const FIXTURE = join(FIXTURES, 'pack-format-for-the-scene.fixture.json');
const pack = () => JSON.parse(readFileSync(FIXTURE, 'utf8'));
const run = (...args) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), ...args], { cwd: CHECKOUT, encoding: 'utf8' });
const LOFT = 'locations: "sl-loft": gm.text';

describe('the checker on the test pack', () => {
  // Purpose: pack:check prints one note for each wrong mark in the loft, none for the arrival, and the exit code stays 0.
  it('notes each wrong mark, and only those, with exit code 0', () => {
    const result = run(FIXTURE);
    expect(result.status).toBe(0);
    for (const note of [
      `${LOFT} block 2: id "sl-beam" is also an earlier block's in this place`,
      `${LOFT} block 3: id "Sl_Ladder" should be lower-case letters, digits and dashes`,
      `${LOFT} block 4: aloud is read on a p or a box only`,
      `${LOFT} block 4: tap is read on a box, a lead or a p only`,
      `${LOFT} block 5: aloud is read on a p or a box only`,
      `${LOFT} block 6: tap should have one key (fight, npc, item, rule, hoard); it has none.`,
      `${LOFT} block 7: tap should have one key (fight, npc, item, rule, hoard); it has 2 (npc, item).`,
      `${LOFT} block 8: tap should have one key (fight, npc, item, rule, hoard); "open" isn't one of them.`,
      `${LOFT} block 9: a danger box (tap fight) is never shown to the players; its id is not read.`,
      `${LOFT} block 9 (box) block 2: a statLine block is never a row; its id is not read.`,
      `${LOFT} block 9 (box) block 3: the statLine has no statBlockId`,
      `${LOFT} block 9: tap fight names stat block "sl-ghost-lurker", which isn't in this pack`,
      `${LOFT} block 9: statLine names stat block "sl-eaves-lurker", which isn't in this pack`,
      `${LOFT} block 10: tap npc names person "sl-npc-nobody", which isn't in this pack`,
      `${LOFT} block 11: tap item names item "sl-no-such-item", which isn't in this pack`,
      `${LOFT} block 12: tap rule names "sl-no-rule", which isn't a rule of this place`,
      `${LOFT} block 13: tap hoard names "No such hoard", which no treasure line of this place names`,
      `${LOFT} block 14: a statLine stands only inside a box`,
      `${LOFT} block 15: a source block is never a row; its id is not read.`,
      `${LOFT} block 16: a danger box (tap fight) is never shown to the players; its id is not read.`,
      `${LOFT} block 16: tap fight should list stat block ids; the tap starts no fight.`,
      'locations[3].gm.sections[0].text.blocks[0]: a mark (id, aloud, tap, statLine) is read in a place\'s book text (gm.text) only; here an id, aloud or tap means nothing, and a statLine reads as its words.',
    ])
      expect(result.stdout).toContain(note);
    expect(result.stdout).not.toContain('"sl-arrival": gm.text');
    expect(result.stdout).not.toContain('Not ready for the new Scene');
    expect(bookMarkNotes(pack())).toHaveLength(22);
  });

  // Purpose: the checker says "a danger box … its id is not read" for every block the app keeps from the rows for its
  // tap: a fight beside a second key too, where the tap itself can't be read.
  it('says the id is not read on a fight beside a second key', () => {
    const file = pack();
    file.locations[3].gm.text.blocks = [{ id: 'sl-two', box: [{ p: 'A lurker waits.' }], tap: { fight: ['sl-bog-lurker'], npc: 'sl-npc-wren' } }];
    file.locations[3].hazards = [];
    expect(bookMarkNotes(file).filter((n) => n.startsWith(`${LOFT} block 1:`))).toEqual([
      `${LOFT} block 1: a danger box (tap fight) is never shown to the players; its id is not read.`,
      `${LOFT} block 1: tap should have one key (fight, npc, item, rule, hoard); it has 2 (fight, npc). The tap is not read.`,
    ]);
  });

  // Purpose: with --previous, a row id the earlier version had and this one lacks is named (a shown row would be
  // lost); a row it still has is not, and the exit code stays 0.
  it('names a row id the previous version had and this one lacks', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pf1-'));
    try {
      const earlier = pack();
      earlier.locations[2].gm.text.blocks.push({ id: 'sl-gone', p: 'A hook on the wall.' });
      const previous = join(dir, 'earlier.pack.json');
      writeFileSync(previous, JSON.stringify(earlier));
      const result = run('--previous', previous, FIXTURE);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('locations: "sl-arrival": gm.text: the previous version has row id "sl-gone", which this one lacks; a row the GM showed would be lost.');
      expect(result.stdout).not.toContain('"sl-arrive", which this one lacks');
      expect(run(FIXTURE).stdout).not.toContain('which this one lacks');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // Purpose: with --stack, a tap naming a person another pack of the stack holds is not named, and one no pack holds
  // is named once, across the stack.
  it('checks a name against every pack of a stack', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pf1-'));
    try {
      const other = join(dir, 'reed-folk.pack.json');
      writeFileSync(other, JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'reed-folk', name: 'Reed folk', kind: 'adventure', code: 'rf' }, npcs: [{ id: 'sl-npc-nobody', name: 'Nobody' }] }));
      const result = run('--stack', other, FIXTURE);
      expect(result.status).toBe(0);
      expect(result.stdout).not.toContain('tap npc names person "sl-npc-nobody"');
      expect(result.stdout).toContain('pack-format-for-the-scene: locations: "sl-loft": gm.text block 11: tap item names item "sl-no-such-item", which isn\'t in this stack');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('an adventure not ready for the new Scene', () => {
  // Purpose: an adventure none of whose places marks its book text gets the one "Not ready" note, listing the places
  // with book text; one marked block anywhere makes it ready; a setting pack never gets the note.
  it('gives one note listing the places with unmarked book text', () => {
    const file = pack();
    file.locations = [
      { id: 'sl-arrival', name: 'Arrival', type: 'location', gm: { text: { blocks: [{ p: 'A damp hut.' }] } } },
      { id: 'sl-loft', name: 'The Loft', type: 'location', gm: { text: 'A low loft.' } },
      { id: 'sl-yard', name: 'The Yard', type: 'location' },
    ];
    expect(bookMarkNotes(file)).toEqual(["Not ready for the new Scene: no place's book text (gm.text) carries a mark (id, aloud, tap or statLine). Places with book text and no mark (2): sl-arrival, sl-loft."]);
    file.locations[0].gm.text.blocks[0].id = 'sl-hut';
    expect(bookMarkNotes(file)).toEqual([]);
    file.locations[0].gm.text.blocks[0] = { p: 'A damp hut.' };
    expect(bookMarkNotes({ ...file, meta: { ...file.meta, kind: 'setting' } })).toEqual([]);
  });
});

describe('the existing pack fixtures', () => {
  // Purpose: no existing fixture gets a PF1 note but the one "Not ready" note on an adventure, so old packs still pass
  // (the note never changes the exit code).
  it('give no new note but "Not ready"', () => {
    const others = readdirSync(FIXTURES).filter((f) => f.endsWith('.fixture.json') && f !== 'pack-format-for-the-scene.fixture.json');
    expect(others.length).toBeGreaterThan(10);
    for (const name of others) {
      const notes = bookMarkNotes(JSON.parse(readFileSync(join(FIXTURES, name), 'utf8')));
      expect(notes.filter((n) => !n.startsWith('Not ready for the new Scene')), name).toEqual([]);
    }
  });
});
