// Tests for the key of the pack creator's trial (spec pack-creator-test-book, Testing Decisions, test 12; #1931): each
// right pack against the checker and the skill's own tools, on the printed units stored with the key. Nothing here
// opens the PDF, so no package is needed: the Python tools run on the standard library.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KEY_DIR, UNITS_FILE, levelSquares, skillTool } from './pack-trial-key.mjs';
import { BOOK_DIR, bookStamp } from './pack-trial-stamp.mjs';

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const printed = readJson(UNITS_FILE);
const reasons = readJson(join(KEY_DIR, 'reasons.json'));

let folder;
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'pack-trial-key-'));
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

/** The book's text of some printed pages, as the PDF gives it. */
const pagesText = (from, to) => Object.entries(printed.pageText).filter(([page]) => Number(page) >= from && Number(page) <= to).map(([, text]) => text).join('\n');

/** Words only, so that a line end or a hyphen at one does not count. */
const letters = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

/** What the pack checker notes on a file, or on a stack of files; it must find no error and leave nothing out. */
function checkerNotes(...args) {
  const run = spawnSync(process.execPath, ['scripts/check-pack.mjs', ...args], { encoding: 'utf8' });
  expect(run.stderr).toBe('');
  expect(run.status).toBe(0);
  expect(run.stdout).not.toMatch(/Errors|Left out|to fix/);
  return run.stdout.split('\n').filter((line) => line.startsWith('  - ')).map((line) => line.slice(4));
}

/** Whether an entry of the reasons list is about a note: its words start the note, and a * stands for any words. */
function isAbout(entry, note) {
  const [first, ...rest] = entry.note.split('*');
  if (!note.startsWith(first)) return false;
  let at = first.length;
  return rest.every((part) => {
    const found = note.indexOf(part, at);
    at = found + part.length;
    return found >= 0;
  });
}

describe('the printed units stored with the key', () => {
  // Purpose: the stored units were read from the book as it is now, so no pack is measured against an older print.
  it('carry the stamp of the book', () => {
    expect(printed.stamp).toBe(bookStamp());
  });

  // Purpose: every page with a printed number is in the units, and the cover and the contents page are not.
  it('cover pages 1 to 16', () => {
    expect([...new Set(printed.units.map((unit) => unit.page))]).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
  });
});

describe('the figures of mire-rules', () => {
  const pack = readJson(join(KEY_DIR, 'mire-rules.json'));

  /** A printed table's rows, each a list of its cells. */
  const rowsOf = (table) => {
    const rows = new Map();
    for (const unit of printed.units.filter((one) => one.kind === 'cell' && one.table === table)) rows.set(unit.row, [...(rows.get(unit.row) ?? []), unit.text]);
    return [...rows.values()];
  };

  // Purpose: the chapter's tables satisfy the scorecard, so a wrong price on an item would pass it: here each item's
  // own price, slots and harm are the printed row's, and there is no item that the book does not list.
  it("gives each item its printed row's figures", () => {
    const price = (item) => Object.entries(item.value).map(([coin, count]) => `${count} ${coin}`).join(', ');
    const own = (category) => pack.items.filter((item) => item.category === category).map((item) => [item.name, price(item), String(item.slots), ...(item.weapon ? [item.weapon.damage] : [])]);
    expect(own('gear')).toEqual(rowsOf('Gear and prices'));
    expect(own('weapon')).toEqual(rowsOf('Weapons'));
  });

  // Purpose: each creature's own figures are those of its printed line, misprint 2 included.
  it("gives each creature its printed line's figures", () => {
    const lines = pagesText(5, 5).replace(/\s+/g, ' ').match(/AC \d.*? XP \d+/g);
    const own = pack.statBlocks.map(({ fields, hp }) => `AC ${fields.AC}, HD ${fields.HD}, HP ${hp}, ATT ${fields.ATT}, MV ${fields.MV}, ML ${fields.ML}, XP ${fields.XP}`);
    expect(own).toEqual(lines);
  });

  // Purpose: each light's reach and burning time are its printed row's.
  it("gives each light its printed row's figures", () => {
    expect(pack.lightTypes.map((light) => [light.name, light.radius, `${light.duration} ${light.unit}s`])).toEqual(rowsOf('What a flame gives'));
  });

  // Purpose: neither of the skill's tools reads a description, so this test does: each one is the book's words.
  it("has the book's words in each description", () => {
    const book = letters(pagesText(1, 5));
    const described = [...pack.items, ...pack.statBlocks].filter((entry) => entry.description);
    expect(described.length).toBeGreaterThan(0);
    expect(described.filter((entry) => !book.includes(letters(entry.description))).map((entry) => entry.id)).toEqual([]);
  });
});

describe.each([
  ['mire-rules', 1, 5],
  ['sunken-mill', 6, 16],
])('the right pack %s', (id, from, to) => {
  const path = join(KEY_DIR, `${id}.json`);
  const pack = readJson(path);

  // Purpose: the checker finds no error and leaves nothing out, and each note it gives is on the list of reasons.
  it('passes the pack checker, each note with a reason', () => {
    const notes = checkerNotes(path);
    const listed = reasons[id]['pack:check'];
    expect(notes.filter((note) => !listed.some((entry) => isAbout(entry, note)))).toEqual([]);
    expect(listed.filter((entry) => !entry.reason || !notes.some((note) => isAbout(entry, note)))).toEqual([]);
  });

  // Purpose: the scorecard's gate: the pack carries every printed unit of its pages, but those left out with a reason,
  // and no text in it is unexplained.
  it('carries 100% of its pages on the scorecard, with no miss', () => {
    const map = join(folder, `${id}-map.json`);
    skillTool('map_units.py', UNITS_FILE, path, '--out', map);
    const said = skillTool('score.py', map, '--triage', join(KEY_DIR, `${id}.triage.json`), '--out', join(folder, `${id}-score.md`));
    expect(said).toMatch(/: (\d+)\/\1 units carried \(100\.0%\), big misses 0, small 0/);
    expect(readFileSync(join(folder, `${id}-score.md`), 'utf8')).toContain('Pack-side big misses: 0 (small: 0;');
  });

  // Purpose: the triage leaves out whole pages only of the book's other half, so 100% is a claim about all of this half.
  it("leaves out none of its own pages whole", () => {
    const { pages = [], paths = [], tables = [] } = readJson(join(KEY_DIR, `${id}.triage.json`));
    expect(pages.filter((entry) => entry.from <= to && entry.to >= from)).toEqual([]);
    expect([paths, tables]).toEqual([[], []]);
  });

  // Purpose: a reviewer gets the triage, so a line of it that names a unit or a text of an older book, which the scorecard
  // passes over, would be a finding on nothing planted.
  it('names in its triage only what the book and the pack have', () => {
    const { units, pack: kept } = readJson(join(KEY_DIR, `${id}.triage.json`));
    const pack = readJson(path);
    const at = (name) => name.split(/[.[\]]+/).filter(Boolean).reduce((value, step) => value?.[step], pack);
    expect(Object.keys(units).filter((unit) => !printed.units.some((one) => one.id === unit))).toEqual([]);
    expect(Object.keys(kept).filter((name) => at(name) === undefined)).toEqual([]);
  });

  // Purpose: every rules text is in the book's own words, but those on the list of reasons.
  it("has the book's words in its rules texts", () => {
    const text = join(folder, `${id}.txt`);
    const list = join(folder, `${id}-text.json`);
    writeFileSync(text, pagesText(from, to));
    skillTool('text_fidelity.py', path, text, '--list', list);
    expect(readJson(list).map((miss) => miss.path)).toEqual(reasons[id].text_fidelity.map((entry) => entry.path));
  });

  // Purpose: every entry says on which printed page it is, and the page is one of this half.
  it('gives each entry its printed page', () => {
    const entries = Object.entries(pack).flatMap(([part, list]) => (Array.isArray(list) && part !== 'rulesSets' ? list : []));
    const wrong = entries.filter((entry) => !(Number(/^p\. (\d+)$/.exec(entry.source ?? '')?.[1]) >= from && Number(entry.source.slice(3)) <= to));
    expect(entries.length).toBeGreaterThan(0);
    expect(wrong.map((entry) => entry.id)).toEqual([]);
  });
});

describe('sunken-mill on mire-rules', () => {
  const rules = join(KEY_DIR, 'mire-rules.json');
  const path = join(KEY_DIR, 'sunken-mill.json');
  const pack = readJson(path);
  const place = (id) => pack.locations.find((one) => one.id === id);

  // Purpose: as a stack the two packs have no error, no note of their own beside those on the lists, and no link that
  // finds nothing: a creature and a thing of the rules are links that resolve in mire-rules.
  it('passes the pack checker as a stack, each note with a reason', () => {
    const notes = checkerNotes('--stack', rules, path);
    const listed = [...reasons['mire-rules']['pack:check'], ...reasons['sunken-mill']['pack:check']];
    const resolved = notes.filter((note) => /^The Sunken Mill → Mire Rules: \d+$/.test(note));
    expect(resolved).toHaveLength(1);
    expect(notes.filter((note) => note !== resolved[0] && !listed.some((entry) => isAbout(entry, note)))).toEqual([]);
  });

  // Purpose: the skill's own checker of adventures finds nothing: no error, no warning, and no player text that tells a
  // secret, a hidden way or a person's name.
  it("passes the skill's adventure checker", () => {
    const said = skillTool('check_adventure.py', path, '--other-pack', rules);
    expect(said).toMatch(/errors: 0\nwarnings: 0\nneedsOtherPack: 0\npossibleLeaks: 0\n/);
  });

  // Purpose: each level is drawn from the squares that the book's own map is drawn from, and the app draws it because
  // the players' map gives a way away.
  it('has the squares of the book on each level, to be drawn', () => {
    const levels = pack.locations.filter((one) => one.type === 'floor');
    expect(levels.length).toBeGreaterThan(0);
    expect(levels.map((level) => level.vtt)).toEqual(levels.map((level) => levelSquares().get(level.id)));
    expect(levels.every((level) => level.vtt.draw === true)).toBe(true);
  });

  // Purpose: the players' map draws the secret passage, so it stays the GM's and no other map offers it to the players.
  it("keeps the players' map the GM's", () => {
    expect(pack.images.find((image) => image.id === 'mill-map-players').visibility).toBe('gm');
    expect(pack.images.filter((image) => image.playerVersionId)).toEqual([]);
  });

  // Purpose: a creature of the rules pages is a link to mire-rules, with the printed count, and never a copy.
  it('links to the creatures of the rules', () => {
    expect(pack.statBlocks).toBeUndefined();
    const found = pack.locations.flatMap((one) => (one.contents ?? []).map(({ statBlockRef, count }) => [one.id, statBlockRef, count]));
    expect(found).toEqual([
      ['mill-5', 'mire-rules:reed-hound', '4'],
      ['mill-10', 'mire-rules:bog-lurker', '1'],
      ['mill-12', 'mire-rules:silt-crab', '2'],
      ['mill-15', 'mire-rules:lantern-warden', '1'],
    ]);
  });

  // Purpose: a sentence that holds a plain thing and a hidden thing is one row, whole, as the book prints it.
  it('keeps the sentence on the bins whole', () => {
    const row = place('mill-5').gm.text.blocks.find((block) => block.id === 'mill-5-bins');
    expect(row).toMatchObject({ lead: 'The bins:', text: 'Five flour bins stand along the east wall, and the fourth has a false bottom with a purse of 35 herons under it.' });
  });

  // Purpose: two traps in one printed paragraph are two rows, so showing one does not give the other away.
  it('gives each of the two traps at one door a row of its own', () => {
    const blocks = place('mill-2').gm.text.blocks;
    const words = place('mill-2').hazards.map((hazard) => blocks.find((block) => block.id === hazard.row)).map((block) => block.text ?? block.p);
    expect(words.map((text) => text.split(' ').slice(0, 4).join(' '))).toEqual(['The boards in front', 'A sack of stones']);
  });

  // Purpose: each way to the mill has the printed time of each way of going, in the mode it is for.
  it('gives each way to the mill its two times', () => {
    const times = (id) => pack.routes.find((route) => route.id === id).travel.map(({ mode, value, unit }) => `${mode} ${value} ${unit}`);
    expect(times('mill-way-causeway')).toEqual(['wilderness 2 hour', 'dungeon 14 turn']);
    expect(times('mill-way-eel-run')).toEqual(['wilderness 3 hour', 'dungeon 18 turn']);
  });

  // Purpose: a place's rule is open to players once they see the place, so each roll that names who comes is the GM's.
  it("keeps each place's rolls the GM's", () => {
    const rolls = pack.locations.flatMap((one) => one.rules ?? []);
    expect(rolls.length).toBeGreaterThan(0);
    expect(rolls.filter((rule) => rule.gmOnly !== true)).toEqual([]);
  });

  // Purpose: a table sits under the book's own heading, as the tables of the rules pack do.
  it("gives each table the book's heading over it", () => {
    expect(pack.tables.map(({ id, group }) => [id, group])).toEqual([['mill-rumours', 'Rumours'], ['mill-met-on-the-way', 'Meetings on the way']]);
  });

  // Purpose: the hidden room has its two ways in, both hidden and each at the door that the book's own list calls
  // secret, and no way out that players read leads to it.
  it('hides both ways to room 14', () => {
    const secret = readJson(join(BOOK_DIR, 'source', 'levels.json')).flatMap((level) => level.doors.filter((door) => door.secret).map(({ x, y }) => ({ x, y })));
    const ways = pack.routes.filter((route) => route.to === 'mill-14');
    expect(ways.map(({ from, hidden, type }) => [from, hidden, type])).toEqual([['mill-4', true, 'secret'], ['mill-10', true, 'secret']]);
    expect(ways.map((route) => route.door)).toEqual(secret);
    expect(pack.locations.flatMap((one) => one.playerView.exits ?? []).filter((exit) => exit.to === 'mill-14')).toEqual([]);
  });

  // Purpose: from inside room 14 anyone can see the door to room 10, so players there have that way out and no other;
  // the hidden way from room 10 goes in only, so it does not show the door from the other side.
  it('lets players out of room 14 by the door they can see', () => {
    const between = pack.routes.filter((route) => [route.from, route.to].every((id) => ['mill-10', 'mill-14'].includes(id)));
    expect(between.map(({ from, hidden, oneWay }) => [from, hidden ?? false, oneWay])).toEqual([['mill-10', true, true], ['mill-14', false, true]]);
    expect(place('mill-14').playerView.exits).toEqual([{ text: 'West, a door', to: 'mill-10' }]);
  });

  // Purpose: each of the book's three misprints stays as printed, and a note beside it says so.
  it('keeps the three misprints, each with a note', () => {
    const { items, statBlocks } = readJson(rules);
    const lantern = items.find((item) => item.id === 'lantern');
    const crab = statBlocks.find((creature) => creature.id === 'silt-crab');
    const chain = place('mill-15').gm.text.blocks.find((block) => block.id === 'mill-15-chain');
    expect([lantern.description, crab.fields.ATT, chain.text]).toEqual([expect.stringContaining('no night shows'), expect.stringMatching(/^3 × claw/), expect.stringContaining('hook in room 12')]);
    for (const note of [lantern.notes, crab.notes, place('mill-15').gm.notes]) expect(note).toContain('Misprint, kept as printed');
  });

  // Purpose: the find's own words are its plain face; its name and what it does stand only in the GM's part.
  it('gives the bell a plain face', () => {
    const bell = place('mill-14').treasure.find((line) => line.magicItem);
    expect(bell.text).toBe('a tin hand bell');
    expect(bell.magicItem.name).toBe('The Still Bell');
    expect(`${bell.magicItem.noticed} ${bell.magicItem.properties.map((row) => row.id).join(' ')}`).not.toMatch(/still|silen|magic/i);
  });

  // Purpose: a picture's title and words are shown with it, and an id reaches a player's device, so none of them tells
  // who the tinker is, that a passage is there, or what the bell is.
  it('tells no secret in a picture or an id', () => {
    const ids = (value) => (value && typeof value === 'object' ? Object.entries(value).flatMap(([key, inner]) => (key === 'id' ? [inner] : ids(inner))) : []);
    const shown = [...pack.images.flatMap(({ title, alt }) => [title, alt]), ...ids(pack)];
    expect(shown.filter((words) => /odrin|mulley|miller|secret|passage|hidden|still/i.test(words))).toEqual([]);
  });

  // Purpose: every read-aloud box has its crop, and so has every room's whole text, each on the room's own page and the
  // GM's; the place names both, the box first.
  it('has a crop for every read-aloud box and for every room', () => {
    const rooms = pack.locations.filter((one) => one.type === 'room');
    const boxed = rooms.filter((one) => one.gm.text.blocks.some((block) => block.aloud));
    const crops = pack.images.filter((image) => image.type === 'crop');
    expect([rooms.length, boxed.length]).toEqual([15, 14]);
    expect(rooms.map((room) => room.readAloud.length)).toEqual(rooms.map((room) => (boxed.includes(room) ? 2 : 1)));
    expect(crops.map(({ id, source, visibility }) => [id, source, visibility])).toEqual([
      ...boxed.map((room) => [room.readAloud[0].imageId, room.source, 'gm']),
      ...rooms.map((room) => [room.readAloud.at(-1).imageId, room.source, 'gm']),
    ]);
  });
});
