// PF1 of spec pack-format-for-the-scene (#1558; G-304): the pack checker's notes on the marks in a place's book text,
// run on the invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json (the test seam, pfs-1). Its
// arrival holds every mark written right; its loft holds each written wrong. Every name is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { bookMarkNotes, bookMarkStackNotes } from './pack-book-marks.mjs';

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
      `${LOFT} block 4: tap is read on a box, a lead, a p or a list only; it is not read here.`,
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

  // Purpose (#2382): a list takes a tap that opens a treasure or an item. Any other kind on one is noted with its place
  // and the two kinds a list takes, and what it names is not looked for; a right one that names nothing is noted as ever.
  it('notes a tap that a list does not take, and names the two it does', () => {
    const file = pack();
    const list = ['Under the bed: 40 herons.'];
    const taps = [{ hoard: 'Under the bed' }, { item: 'sl-tin-whistle' }, { npc: 'sl-npc-nobody' }, { rule: 'sl-no-rule' }, { fight: ['sl-ghost-lurker'] }, { hoard: 'Under the bed', item: 'sl-tin-whistle' }, { hoard: 'No such hoard' }, { item: 'sl-no-such-item' }];
    file.locations[3].treasure = [{ text: 'Heron', qty: 40, hoard: 'Under the bed' }];
    file.locations[3].hazards = [];
    file.locations[3].gm.text.blocks = taps.map((tap, i) => ({ id: `sl-point-${i + 1}`, list, tap }));
    expect(bookMarkNotes(file).filter((n) => n.startsWith(`${LOFT} block`))).toEqual([
      `${LOFT} block 3: tap on a list should have one key (item, hoard); "npc" isn't one of them. The tap is not read.`,
      `${LOFT} block 4: tap on a list should have one key (item, hoard); "rule" isn't one of them. The tap is not read.`,
      `${LOFT} block 5: a danger box (tap fight) is never shown to the players; its id is not read.`,
      `${LOFT} block 5: tap on a list should have one key (item, hoard); "fight" isn't one of them. The tap is not read.`,
      `${LOFT} block 6: tap on a list should have one key (item, hoard); it has 2 (hoard, item). The tap is not read.`,
      `${LOFT} block 7: tap hoard names "No such hoard", which no treasure line of this place names; a tap opens no hoard.`,
      `${LOFT} block 8: tap item names item "sl-no-such-item", which isn't in this pack; a tap opens nothing.`,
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

describe('groups of one creature that stand apart (#2096)', () => {
  const AT = 'locations: "sl-arrival"';
  /** The notes on an arrival with these creatures, whose danger box meets `fight`. */
  const notes = (contents, fight) => {
    const file = pack();
    file.locations = [{ id: 'sl-arrival', name: 'Arrival', type: 'location', contents, gm: { text: { blocks: [{ box: [{ p: 'A lurker waits.' }], tap: { fight } }] } } }];
    return bookMarkNotes(file);
  };
  const lurker = (more) => ({ statBlockId: 'sl-bog-lurker', ...more });
  const DAY = lurker({ id: 'by-day', count: '1d4' });
  const NIGHT = lurker({ id: 'by-night', count: '2d6' });

  // Purpose: groups marked right, and a box that names one of them, get no note: the group's id is no missing stat block.
  it('says nothing of a group marked and named right', () => {
    expect(notes([DAY, NIGHT], ['by-night'])).toEqual([]);
  });

  // Purpose: an id the app reads as no mark is named, with why: badly written, or an earlier line's.
  it('notes an id that marks no group', () => {
    expect(notes([DAY, lurker({ id: 'By Night', count: 2 }), lurker({ id: 'by-day', count: 3, hp: 4 })], ['by-day'])).toEqual([
      `${AT}: contents line 2: id "By Night" should be lower-case letters, digits and dashes; the line marks no group.`,
      `${AT}: contents line 3: id "by-day" is also an earlier line's in this place; the line marks no group.`,
    ]);
  });

  // Purpose: the app reads the mark on a creature's line only, so the same id on a line that names none takes nothing from
  // the group; and a box that meets the adventure's own creature is not said to meet a required pack's with the same id.
  it('reads the lines as the app does', () => {
    expect(notes([{ id: 'by-day', note: 'an empty nest' }, DAY], ['by-day'])).toEqual([]);
    expect(notes([lurker({ count: 1 }), { statBlockRef: 'fen:sl-bog-lurker', count: 2 }], ['sl-bog-lurker'])).toEqual([]);
  });

  // Purpose: an id that is also a stat block's in the pack is named: a box here that names it meets the group.
  it('notes a group whose id is a stat block’s too', () => {
    expect(notes([lurker({ id: 'sl-reed-hag', count: 2 })], ['sl-reed-hag'])).toEqual([`${AT}: contents line 1: id "sl-reed-hag" is also a stat block's; a tap fight that names it in this place meets this group.`]);
  });

  // Purpose: a box that names the stat block of marked groups meets them all, which the pack may not mean.
  it('notes a box that names a creature with marked groups', () => {
    expect(notes([DAY, NIGHT], ['sl-bog-lurker'])).toEqual([
      `${AT}: gm.text block 1: tap fight names stat block "sl-bog-lurker", which has groups with an id in this place ("by-day", "by-night"); the box meets every group. Name the group it means.`,
    ]);
  });

  // Purpose: two lines of one creature with nothing to tell them apart are met together by the box that names it, so the
  // note asks; one with hit points of its own, or a creature no box names, gets none.
  it('notes lines of one creature that a box meets together', () => {
    const two = [lurker({ count: '1d4' }), lurker({ count: '2d6' })];
    expect(notes(two, ['sl-bog-lurker'])).toEqual([`${AT}: contents lines 1 and 2 name stat block "sl-bog-lurker" with no id and no hp, and a danger box names it; they are met together. If they are never there together, give each an id.`]);
    expect(notes([two[0], lurker({ count: 1, hp: 9 })], ['sl-bog-lurker'])).toEqual([]);
    expect(notes(two, ['sl-reed-hag'])).toEqual([]);
  });

  // Purpose (#2446): a creature met only by chance that a danger box names, by its stat block or by its group's id, gets no
  // note; one that no box names does, since the GM then finds its fight only on its own sheet.
  it('notes a creature met only by chance that no danger box names', () => {
    const chance = (c, more = {}) => ({ ...c, ...more, ifMet: true });
    const alone = (lines, name) => [`${AT}: contents ${lines}: "${name}" is met only by chance (ifMet), and no danger box of the place names it; the GM starts that fight only from the creature's own sheet.`];
    expect(notes([chance(lurker({ count: '4d6' }))], ['sl-bog-lurker'])).toEqual([]);
    expect(notes([DAY, chance(NIGHT)], ['by-night'])).toEqual([]);
    expect(notes([DAY, chance(NIGHT)], ['by-day'])).toEqual(alone('line 2', 'by-night'));
    expect(notes([chance(lurker({ count: 1 })), chance(lurker({ count: 2 }))], ['sl-reed-hag'])).toEqual(alone('lines 1, 2', 'sl-bog-lurker'));
  });

  // Purpose (#2446): the box that names an id of two packs meets the adventure's own creature, or else the first line's pack's,
  // so the other pack's marked line is still noted, as no box meets it.
  it('notes a required pack’s creature that another pack’s hides from the box', () => {
    const far = { statBlockRef: 'reed-folk:sl-bog-lurker', count: 2, ifMet: true };
    expect(notes([far], ['sl-bog-lurker'])).toEqual([]);
    expect(notes([lurker({ count: 1, hp: 3 }), far], ['sl-bog-lurker'])).toHaveLength(1);
    expect(notes([{ statBlockRef: 'marsh-folk:sl-bog-lurker', count: 1 }, far], ['sl-bog-lurker'])).toHaveLength(1);
  });

  // Purpose (#2052): a marked line whose ref has the adventure's own prefix is the adventure's own creature, so a box that
  // names its id beside a plain line of it meets it, and it gets no note.
  it('reads a marked line with the adventure’s own prefix as its own', () => {
    const own = { statBlockRef: `${pack().meta.id}:sl-bog-lurker`, count: 2, hp: 4, ifMet: true };
    expect(notes([lurker({ count: 1, hp: 3 }), own], ['sl-bog-lurker'])).toEqual([]);
  });

  // Purpose (#2446): an `ifMet` the app reads as no mark is named; true and false are not.
  it('notes an ifMet that is not true or false', () => {
    expect(notes([lurker({ count: 2, ifMet: false })], ['sl-bog-lurker'])).toEqual([]);
    expect(notes([lurker({ count: 2, ifMet: 'yes' })], ['sl-bog-lurker'])).toEqual([`${AT}: contents line 1: ifMet "yes" should be true or false; the creature counts as there now.`]);
  });

  // Purpose: with --stack too, a group's id is no name another pack must hold; a name that is no group's is still noted.
  it('checks a stack’s boxes against the groups of their own place', () => {
    const place = (id, contents, fight) => ({ id, name: id, type: 'location', contents, gm: { text: { blocks: [{ box: [{ p: 'A lurker waits.' }], tap: { fight } }] } } });
    const file = { ...pack(), locations: [place('sl-arrival', [NIGHT], ['by-night']), place('sl-yard', [], ['by-night'])] };
    const found = bookMarkStackNotes([file]);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('"sl-yard": gm.text block 1: tap fight names stat block "by-night", which isn\'t in this stack');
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
