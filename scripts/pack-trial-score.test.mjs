// Tests for `npm run pack:trial -- score` (spec pack-creator-test-book, TB4; Testing Decisions 1 to 6 and 9; #1935), on
// a small invented pair of right packs (scripts/fixtures/pack-trial/score/): a setting, and an adventure that leans on
// it. Each test writes a "built" pair into a folder, runs the step on it and reads the report, as a person does.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { run } from './pack-trial-score.mjs';

const KEY = resolve(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'pack-trial', 'score');
const readKey = (name) => JSON.parse(readFileSync(join(KEY, name), 'utf8'));
const byId = (list, id) => list.find((entry) => entry.id === id);
const without = (list, id) => list.filter((entry) => entry.id !== id);

let root;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pack-trial-score-'));
  mkdirSync(join(root, 'packs'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  vi.restoreAllMocks();
});

/** Runs the step on the folder and gives { code, report, error }. */
function scoreFolder(key = KEY) {
  const said = { log: [], error: [] };
  const spies = Object.keys(said).map((way) => vi.spyOn(console, way).mockImplementation((text) => said[way].push(text)));
  const code = run([root, '--key', key]);
  for (const spy of spies) spy.mockRestore();
  return { code, report: said.log.join('\n'), error: said.error.join('\n') };
}

const save = (name, pack) => writeFileSync(join(root, 'packs', `${name}.pack.json`), JSON.stringify(pack));

/** Scores the right packs after `change(rules, tower)`: { report, counts, wrong, missing, extra, notes }. */
function score(change = () => {}, sheet = null) {
  const [rules, tower] = [readKey('1-sedge-rules.json'), readKey('2-reed-tower.json')];
  let key = KEY;
  if (sheet) {
    key = join(root, 'key');
    mkdirSync(key);
    const answers = readKey('answer-sheet.json');
    const right = { rules: readKey('1-sedge-rules.json'), tower: readKey('2-reed-tower.json') };
    sheet(answers, right);
    writeFileSync(join(key, 'answer-sheet.json'), JSON.stringify(answers));
    writeFileSync(join(key, '1.json'), JSON.stringify(right.rules));
    writeFileSync(join(key, '2.json'), JSON.stringify(right.tower));
  }
  const changed = change(rules, tower) ?? [rules, tower];
  save('sedge', changed[0]);
  save('tower', changed[1]);
  const { code, report, error } = scoreFolder(key);
  if (code !== 0) throw new Error(error);
  const [, share, ...counts] = /^Build score: ([\d.]+)% \((\d+) right, (\d+) wrong, (\d+) missing, (\d+) extra\)/m.exec(report);
  const section = (title) => new RegExp(`\\n${title}[^\\n]*:\\n((?:.+\\n?)*)`).exec(`${report}\n`)?.[1].trimEnd() ?? '';
  return { report, share, counts: counts.map(Number), wrong: section('Wrong fields'), missing: section('Missing fields'), extra: section('Extra fields'), notes: section('Notes') };
}

/** The fields of the right pair. A change to its files changes this number. */
const ALL_RIGHT = 307;

/** Every id of the pair renamed, with each link to it, an id in a text or as a field's name included. */
function renamed(packs) {
  const names = new Map();
  const collect = (value, field) => {
    if (Array.isArray(value)) value.forEach((member) => collect(member, field));
    else if (value && typeof value === 'object') {
      if (typeof value.id === 'string' && field !== 'meta') names.set(value.id, null);
      if (field === 'currency') names.set(value.key, null);
      Object.entries(value).forEach(([name, inner]) => collect(inner, name));
    }
  };
  packs.forEach((pack) => collect(pack));
  // Each id takes the next one's place, so an id compared as a word would point at another thing.
  const ids = [...names.keys()];
  ids.forEach((id, i) => names.set(id, ids[(i + 1) % ids.length]));
  const word = (text) =>
    names.get(text) ??
    text
      .replace(/^(sedge-rules|reed-tower):(.+)$/, (all, pack, id) => (names.has(id) ? `${pack}:${names.get(id)}` : all))
      .replace(/\[\[(\w+):([^|\]]+)\|/g, (all, kind, id) => (names.has(id) ? `[[${kind}:${names.get(id)}|` : all));
  const change = (value) => {
    if (typeof value === 'string') return word(value);
    if (Array.isArray(value)) return value.map(change);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([name, inner]) => [names.get(name) ?? name, change(inner)]));
    return value;
  };
  return packs.map(change);
}

describe('the build score', () => {
  // Purpose: the right packs, scored against themselves, are all right, and a second run prints the same report (spec
  // test 1).
  it('gives the right packs 100%, twice in the same words', () => {
    const first = score();
    expect(first.share).toBe('100.0');
    expect(first.counts).toEqual([ALL_RIGHT, 0, 0, 0]);
    expect(scoreFolder().report).toBe(first.report);
  });

  // Purpose: a run makes its own ids: with every id renamed to another entry's old id, and all links with them, the
  // score stays 100% (spec test 2).
  it('gives 100% when every id is another one and the links follow', () => {
    const { share, counts, wrong } = score((...packs) => renamed(packs));
    expect(wrong).toBe('');
    expect(counts).toEqual([ALL_RIGHT, 0, 0, 0]);
    expect(share).toBe('100.0');
  });

  // Purpose: one changed number is one wrong field, named with its page, the right value and the built one, and the
  // score never rounds up to 100% (spec test 3).
  it('names the one wrong field of a changed number', () => {
    const { counts, wrong, share } = score((rules) => { byId(rules.items, 'itm-spikes').weightCoin = 54; });
    expect(counts).toEqual([ALL_RIGHT - 1, 1, 0, 0]);
    expect(wrong).toBe('- sedge-rules, items "Iron spikes (8)", page 2: weightCoin\n    right: 45\n    built: 54');
    expect(share).toBe('99.6');
  });

  // Purpose: an entry that is not there counts all its fields as missing, and only the links to it turn wrong (spec
  // test 4). The reed hound has 5 fields and no link points at it; the bog lurker is named in a room and in its box.
  it('counts the fields of a missing entry, and the links to it', () => {
    const hound = score((rules) => { rules.statBlocks = without(rules.statBlocks, 'sb-hound'); });
    expect(hound.counts).toEqual([ALL_RIGHT - 5, 0, 5, 0]);
    expect(hound.missing).toBe('- sedge-rules, statBlocks "Reed hound", page 5: the whole entry, 5 fields');
    const lurker = score((rules) => { rules.statBlocks = without(rules.statBlocks, 'sb-lurker'); });
    expect(lurker.counts).toEqual([ALL_RIGHT - 7, 2, 5, 0]);
    expect(lurker.wrong).toContain('locations "Reed hall" (1), page 7: contents.statBlockRef');
    expect(lurker.wrong).toContain('locations "Reed hall" (1), page 7: gm.text.blocks.tap.fight');
    expect(lurker.wrong).toContain('built: sedge-rules:sb-lurker (names nothing in the packs)');
  });

  // Purpose: an invented entry adds extra fields and lowers the score, so that a skill cannot gain by adding things
  // (spec test 5).
  it('counts the fields of an invented entry as extra', () => {
    const { counts, extra, share } = score((rules) => { rules.items.push({ id: 'itm-net', name: 'Eel net', category: 'cat-tools', weightCoin: 12, source: 'p. 2' }); });
    expect(counts).toEqual([ALL_RIGHT, 0, 0, 4]);
    expect(extra).toBe('- sedge-rules, items "Eel net", page 2: the whole entry, 4 fields');
    expect(share).toBe('98.7');
  });

  // Purpose: the report gives the score of each role, by the answer sheet's list, and of each kind of entry: a wrong
  // map square is the Images role's, though it stands on a place.
  it('gives the score by role and by kind', () => {
    const { report } = score((_, tower) => { byId(tower.locations, 'rt-cellar').vtt.rows = 10; });
    expect(report).toMatch(/By role:\n- Images: 98\.\d% \(\d+ right, 1 wrong, 0 missing, 0 extra\)\n- Mechanics: 100\.0%.*\n- Pack Creator: 100\.0%.*\n- Places: 100\.0%/);
    expect(report).toMatch(/- locations: 99\.\d% \(\d+ right, 1 wrong/);
    expect(report).toMatch(/- npcs: 100\.0%/);
  });

  // Purpose: a field that no document names yet is compared and counted like any other, on an entry and in a new list,
  // so that the score cannot hide a field the format gains.
  it('compares a field it does not know', () => {
    const grown = (rules) => {
      byId(rules.items, 'itm-lantern').glimmer = { reach: 35 };
      rules.moonPhases = [{ id: 'mp-dark', name: 'Dark moon', nights: 4 }];
    };
    const same = score(grown, (_, right) => grown(right.rules));
    expect(same.counts).toEqual([ALL_RIGHT + 3, 0, 0, 0]);
    rmSync(join(root, 'key'), { recursive: true });
    const other = score((rules) => { grown(rules); rules.moonPhases[0].nights = 5; byId(rules.items, 'itm-lantern').glimmer.reach = 30; }, (_, right) => grown(right.rules));
    expect(other.counts).toEqual([ALL_RIGHT + 1, 2, 0, 0]);
    expect(other.wrong).toContain('glimmer.reach');
    expect(other.wrong).toContain('moonPhases "Dark moon"');
  });
});

describe('the answer sheet', () => {
  // Purpose: a field with two right answers passes with each of them and fails with a third (spec test 6); where null is
  // an answer, leaving the field out passes too.
  it.each([
    ['the key\'s own answer', (claws) => { claws.Claws = 3; }, [ALL_RIGHT, 0, 0, 0]],
    ['the other answer', (claws) => { claws.Claws = 2; }, [ALL_RIGHT, 0, 0, 0]],
    ['no answer, which is allowed', (claws) => { delete claws.Claws; }, [ALL_RIGHT, 0, 0, 0]],
    ['a third answer', (claws) => { claws.Claws = 4; }, [ALL_RIGHT - 1, 1, 0, 0]],
  ])('judges a field with two right answers: %s', (_, change, counts) => {
    const result = score((rules) => change(byId(rules.statBlocks, 'sb-lurker').fields));
    expect(result.counts).toEqual(counts);
    if (counts[1] === 1) expect(result.wrong).toContain('right: 3, or 2\n    built: 4');
  });

  // Purpose: another right answer for a name also finds the entry by that name, so that it does not count as one entry
  // missing and one invented.
  it('finds an entry by another right answer for its name', () => {
    const change = (rules) => { byId(rules.items, 'itm-spikes').name = 'Iron spikes'; };
    expect(score(change).counts[2]).toBeGreaterThan(0);
    const widened = score(change, (sheet) => { sheet.fields.push({ field: 'items/itm-spikes.name', judge: 'one of', values: ['Iron spikes'], why: 'The count is in the bundle' }); });
    expect(widened.counts).toEqual([ALL_RIGHT, 0, 0, 0]);
  });

  // Purpose: the pack's own words are judged by presence alone: other words pass, no words are missing.
  it('judges the pack\'s own words by presence', () => {
    expect(score((_, tower) => { tower.images[0].alt = 'A plan of the hall and the store'; }).counts).toEqual([ALL_RIGHT, 0, 0, 0]);
    expect(score((_, tower) => { delete tower.images[0].alt; }).counts).toEqual([ALL_RIGHT - 1, 0, 1, 0]);
  });

  // Purpose: a field that is not judged counts nowhere, and the report says so with the sheet's reason.
  it('leaves out a field that is not judged, and says why', () => {
    const { counts, notes } = score((_, tower) => { tower.images[0].file = 'pictures/one.webp'; });
    expect(counts).toEqual([ALL_RIGHT, 0, 0, 0]);
    expect(notes).toContain('Not judged: images.file, 3 times. The build names its own files');
  });

  // Purpose: where the sheet says what a left-out field means, writing that value out is right, and the other value is
  // wrong.
  it('reads a field that is left out as the value the sheet gives', () => {
    const plain = score((_, tower) => { byId(tower.routes, 'rt-way-gap').hidden = false; });
    expect(plain.counts.slice(1)).toEqual([0, 0, 0]);
    const wrong = score((_, tower) => { delete byId(tower.routes, 'rt-way-crack').hidden; });
    expect(wrong.wrong).toContain('hidden\n    right: true\n    built: false');
  });

  // Purpose: a list whose order says nothing is right in any order, and only where the sheet says so.
  it('takes the members of a list in any order where the sheet says so', () => {
    const turned = (_, tower) => { byId(tower.locations, 'rt-store').gm.text.blocks[0].list.reverse(); };
    expect(score(turned).counts).toEqual([ALL_RIGHT, 0, 0, 0]);
    const plain = score(turned, (sheet) => { sheet.fields = sheet.fields.filter((line) => line.judge !== 'any order'); });
    expect(plain.counts[0]).toBeLessThan(ALL_RIGHT);
  });

  // Purpose: the narrowest line of the sheet wins, one member of a list can be picked by its id or its name, and an id
  // that the format fixes can be judged as a word.
  it('takes the narrowest line, down to one member of a list', () => {
    const change = (rules, tower) => {
      byId(tower.locations, 'rt-hall').hazards[0].effect = 'It rolls';
      byId(tower.locations, 'rt-hall').hazards[1].effect = 'It falls';
      rules.rulesSets[0].exploration.playerActions[0].id = 'listen';
    };
    const sheet = (answers) => {
      answers.fields.push(
        { field: 'locations/rt-hall.hazards[Loose stair].effect', judge: 'one of', values: ['It rolls'], why: 'Two readings' },
        { field: 'rulesSets.exploration.playerActions.id', judge: 'equal' },
      );
    };
    const { counts, wrong } = score(change, sheet);
    expect(counts.slice(1)).toEqual([2, 0, 0]);
    expect(wrong).toContain('right: It snaps\n    built: It falls');
    expect(wrong).toContain('right: act-ear\n    built: listen');
  });

  // Purpose: a fault in the answer sheet stops the score in words that name the line, so a line that judges nothing is
  // never taken for one that found nothing.
  it.each([
    ['an entry that the right packs lack', { field: 'items/itm-lamp.name', judge: 'own words', why: 'x' }, 'the right packs have no items/itm-lamp'],
    ['a way to judge that does not exist', { field: 'items.name', judge: 'roughly', why: 'x' }, '"judge" is none of'],
    ['no reason', { field: 'items.name', judge: 'not judged' }, 'give the reason in "why"'],
    ['no values', { field: 'items.name', judge: 'one of', why: 'x' }, 'needs a list of "values"'],
  ])('refuses %s', (_, line, words) => {
    expect(() => score(() => {}, (sheet) => { sheet.fields.push(line); })).toThrow(words);
  });
});

describe('which entry is which', () => {
  // Purpose: a place is known by its level and its map key before its name: a room that took another room's name is
  // still that room, with a wrong name.
  it('knows a place by its level and key, not by its name', () => {
    const { counts, wrong } = score((_, tower) => {
      [byId(tower.locations, 'rt-hall').name, byId(tower.locations, 'rt-store').name] = ['Store', 'Reed hall'];
    });
    expect(counts).toEqual([ALL_RIGHT - 2, 2, 0, 0]);
    expect(wrong).toContain('locations "Reed hall" (1), page 7: name\n    right: Reed hall\n    built: Store');
  });

  // Purpose: the same key on another level is another room: the level is part of the rule.
  it('tells two rooms with one key apart by their level', () => {
    const twin = (tower) => { Object.assign(byId(tower.locations, 'rt-well'), { key: '1', name: 'Reed hall', source: 'p. 7' }); byId(tower.locations, 'rt-cellar').vtt.rooms[0].key = '1'; };
    const { counts } = score((_, tower) => { twin(tower); tower.locations.reverse(); }, (_, right) => twin(right.tower));
    // The two levels stand in another order; nothing else is wrong.
    expect(counts).toEqual([ALL_RIGHT, 1, 0, 0]);
  });

  // Purpose: a level is known by its name before its rooms: where the build put the names on the wrong floors, the
  // names still say which level is which, and the maps are what is wrong.
  it('knows a level by its name before its rooms', () => {
    const { wrong } = score((_, tower) => {
      [byId(tower.locations, 'rt-cellar').name, byId(tower.locations, 'rt-ground').name] = ['Ground floor', 'Cellar'];
    });
    expect(wrong).toContain('locations "Cellar", page 9: source\n    right: p. 9\n    built: p. 7');
    expect(wrong).not.toContain(': name\n');
  });

  // Purpose: a place whose key is wrong is found by its name.
  it('falls back on the name of a place whose key is wrong', () => {
    const { counts, wrong } = score((_, tower) => { byId(tower.locations, 'rt-store').key = '3'; });
    expect(counts).toEqual([ALL_RIGHT - 1, 1, 0, 0]);
    expect(wrong).toContain('locations "Store" (2), page 8: key\n    right: 2\n    built: 3');
  });

  // Purpose: a level that the build named in its own way is known by its rooms' keys, so one name does not cost every
  // room of the level.
  it('knows a level by its rooms when its name is another one', () => {
    const { counts } = score((_, tower) => {
      byId(tower.locations, 'rt-cellar').name = 'Lower level';
      byId(tower.locations, 'rt-well').name = 'Dry room';
    });
    expect(counts).toEqual([ALL_RIGHT - 2, 2, 0, 0]);
  });

  // Purpose: a way is known by its two ends, also when the build wrote it from the other end; one that can be walked
  // one way only must have its ends the right way round.
  it('knows a way by its two ends, whichever way round', () => {
    const turn = (way) => Object.assign(way, { from: way.to, to: way.from, fromSquare: way.toSquare, toSquare: way.fromSquare });
    expect(score((_, tower) => { turn(byId(tower.routes, 'rt-way-stairs')); }).counts).toEqual([ALL_RIGHT, 0, 0, 0]);
    const oneWay = (tower) => { byId(tower.routes, 'rt-way-gap').oneWay = true; };
    const wrong = score((_, tower) => { oneWay(tower); turn(byId(tower.routes, 'rt-way-gap')); }, (_, right) => oneWay(right.tower));
    expect(wrong.counts).toEqual([ALL_RIGHT - 1, 2, 0, 0]);
  });

  // Purpose: of two ways between the same two rooms the one on the nearer page wins, though the other one is likelier by
  // its words, and the report says that there were two.
  it('takes the nearer page of two candidates, and says so', () => {
    const { wrong, notes } = score((_, tower) => {
      const [door, crack] = [byId(tower.routes, 'rt-way-door'), byId(tower.routes, 'rt-way-crack')];
      [door.source, crack.source] = [crack.source, door.source];
    });
    expect(notes).toContain('Two candidates: reed-tower, routes "rt-hall to rt-store" was matched with the built "rt-way-crack" of page 7. The nearer page won.');
    expect(wrong).toContain('type\n    right: door\n    built: secret');
  });

  // Purpose: two candidates on one page are told apart by their words, and the report says that the page did not decide.
  it('says when the page did not decide between two candidates', () => {
    const { counts, notes } = score((_, tower) => { tower.routes.reverse(); byId(tower.routes, 'rt-way-crack').source = 'p. 7'; });
    expect(counts).toEqual([ALL_RIGHT - 1, 1, 0, 0]);
    expect(notes).toContain('The pages did not decide; the likelier words did.');
  });

  // Purpose: a picture is known by its type, page and place before its title: two maps that changed titles stay
  // themselves, and one on a wrong page is found by its title.
  it('knows a picture by its type, page and place, then by its title', () => {
    const equalTitles = (sheet) => { sheet.fields = sheet.fields.filter((line) => line.field !== 'images.title'); };
    const swapped = score((_, tower) => { [tower.images[0].title, tower.images[1].title] = [tower.images[1].title, tower.images[0].title]; }, equalTitles);
    expect(swapped.counts).toEqual([ALL_RIGHT - 2, 2, 0, 0]);
    expect(swapped.wrong).toContain('title');
    const moved = score((_, tower) => { tower.images[1].source = 'p. 12'; });
    expect(moved.counts).toEqual([ALL_RIGHT - 1, 1, 0, 0]);
    expect(moved.wrong).toContain('source\n    right: p. 11\n    built: p. 12');
  });

  // Purpose: a table is known by its title, though its page is wrong; a table with another title is another table.
  it('knows a table by its title', () => {
    expect(score((rules) => { rules.tables[0].source = 'p. 9'; }).counts).toEqual([ALL_RIGHT - 1, 1, 0, 0]);
    const other = score((rules) => { rules.tables[0].name = 'Moods'; });
    expect(other.missing).toContain('tables "The mood of strangers", page 4: the whole entry');
    expect(other.extra).toContain('tables "Moods", page 4: the whole entry');
  });

  // Purpose: of two things with one name the nearer page wins.
  it('takes the nearer page of two entries with one name', () => {
    const { counts, notes, extra } = score((rules) => { rules.items.unshift({ id: 'itm-old', name: 'Lantern', weightCoin: 25, source: 'p. 5' }); });
    expect(counts).toEqual([ALL_RIGHT, 0, 0, 3]);
    expect(notes).toContain('items "Lantern" was matched with the built "Lantern" of page 2. The nearer page won.');
    expect(extra).toContain('items "Lantern", page 5: the whole entry');
  });

  // Purpose: the one rules set of a pack needs no name to be known, so a setting's own name does not cost every rule.
  it('knows the one rules set of a pack whatever its name', () => {
    expect(score((rules) => { rules.rulesSets[0].name = 'The Sedge Book'; }).counts).toEqual([ALL_RIGHT - 1, 1, 0, 0]);
  });
});

describe('field by field', () => {
  const hall = (tower) => byId(tower.locations, 'rt-hall');
  const blocks = (tower) => hall(tower).gm.text.blocks;

  // Purpose: a block of book text is known by its words, not by its place or its id: one changed word is one wrong
  // block, a block left out is missing alone, and blocks in another order are one wrong order.
  it('compares a block of book text by its words', () => {
    const word = score((_, tower) => { blocks(tower)[2].p = blocks(tower)[2].p.replace('rot', 'mould'); });
    expect(word.counts).toEqual([ALL_RIGHT - 1, 1, 0, 0]);
    expect(word.wrong).toContain('gm.text.blocks.p');
    const gone = score((_, tower) => { hall(tower).hazards[1].row = undefined; blocks(tower).splice(2, 1); });
    expect(gone.counts).toEqual([ALL_RIGHT - 3, 0, 3, 0]);
    const order = score((_, tower) => { blocks(tower).splice(1, 2, blocks(tower)[2], blocks(tower)[1]); });
    expect(order.counts).toEqual([ALL_RIGHT, 1, 0, 0]);
    expect(order.wrong).toContain('right: in the order');
  });

  // Purpose: a trap whose row points at another trap's words is one wrong link, shown with both ids.
  it('finds a link that points at the wrong thing', () => {
    const { counts, wrong } = score((_, tower) => { hall(tower).hazards[0].row = 'rt-row-beam'; });
    expect(counts).toEqual([ALL_RIGHT - 1, 1, 0, 0]);
    expect(wrong).toContain('hazards.row\n    right: rt-row-stair\n    built: rt-row-beam');
  });

  // Purpose: a link inside a text counts as part of it: the same words with a link to another thing are wrong.
  it('follows a link inside a text', () => {
    const { counts } = score((rules) => { byId(rules.statBlocks, 'sb-lurker').text = 'A grey thing of reeds and mud. It fears a [[item:itm-spikes|lantern]].'; });
    expect(counts).toEqual([ALL_RIGHT - 1, 1, 0, 0]);
  });

  // Purpose: a mark on a block that is left out counts: a row without its id can never be shown to the players.
  it('counts a block that lost its id', () => {
    const { counts, missing } = score((_, tower) => { delete blocks(tower)[0].id; });
    expect(counts).toEqual([ALL_RIGHT - 1, 0, 1, 0]);
    expect(missing).toContain('gm.text.blocks.id');
  });

  // Purpose: quotes, dashes, spaces and line-end hyphens do not make a text wrong.
  it('evens out a text before it compares', () => {
    const { counts } = score((rules) => { byId(rules.items, 'itm-lantern').notes = 'Burns "oil" for a long  watch - no more.'; });
    expect(counts).toEqual([ALL_RIGHT, 0, 0, 0]);
  });

  // Purpose: rooms and corridors are compared as the squares they cover: another way to cut the same squares is right,
  // and one square too many is one wrong field that names the square.
  it('compares a level by the squares it covers', () => {
    const vtt = (tower) => byId(tower.locations, 'rt-ground').vtt;
    const cut = score((_, tower) => { vtt(tower).rooms[0].squares = [[1, 1, 7, 3], [1, 3, 5, 5]]; });
    expect(cut.counts).toEqual([ALL_RIGHT, 0, 0, 0]);
    const wide = score((_, tower) => { vtt(tower).rooms[0].squares = [[1, 1, 7, 3], [1, 3, 5, 5], [5, 3, 6, 4]]; });
    expect(wide.counts).toEqual([ALL_RIGHT - 1, 1, 0, 0]);
    expect(wide.wrong).toContain('vtt.rooms.squares\n    right: 20 squares\n    built: 21 squares, with (5,3)');
  });

  // Purpose: the two ways a pack may write plain words, alone or as one paragraph block, are the same.
  it('takes plain words and one paragraph as the same text', () => {
    const { counts } = score((_, tower) => { byId(tower.locations, 'rt-cave').gm.text = { blocks: [{ p: 'Black water to the knee.' }] }; });
    expect(counts).toEqual([ALL_RIGHT, 0, 0, 0]);
  });

  // Purpose: a dungeon's levels go lowest first and a place's people go in the pack's order: the other way round is one
  // wrong field each.
  it('finds levels and people in the wrong order', () => {
    const { counts, wrong } = score((_, tower) => { tower.locations.splice(1, 2, tower.locations[2], tower.locations[1]); tower.npcs.reverse(); });
    expect(counts).toEqual([ALL_RIGHT, 2, 0, 0]);
    expect(wrong).toContain('right: Cellar | Ground floor\n    built: Ground floor | Cellar');
    expect(wrong).toContain('right: Osk | Fern\n    built: Fern | Osk');
  });

  // Purpose: a field named like something every object inherits is only a field.
  it('is not misled by a field named "constructor"', () => {
    const { counts, extra } = score((rules) => { byId(rules.statBlocks, 'sb-hound').fields.constructor = 'Reed cutters'; });
    expect(counts).toEqual([ALL_RIGHT, 0, 0, 1]);
    expect(extra).toContain('fields.constructor, 1 field: Reed cutters');
  });
});

describe('a run with no score', () => {
  const both = () => { save('sedge', readKey('1-sedge-rules.json')); save('tower', readKey('2-reed-tower.json')); };

  // Purpose: a pack that is missing, broken, of another format or there twice gives an error in plain words, exit code 1
  // and no score, never 0% (spec test 9).
  it.each([
    ['one pack is missing', () => rmSync(join(root, 'packs', 'tower.pack.json')), 'The run built no pack with the id "reed-tower". It built: "sedge-rules".'],
    ['no pack is there', () => rmSync(join(root, 'packs'), { recursive: true }), 'has no pack'],
    ['a pack is cut off', () => writeFileSync(join(root, 'packs', 'tower.pack.json'), '{ "format": "tabletop'), "can't be read"],
    ['a pack is no pack', () => writeFileSync(join(root, 'packs', 'tower.pack.json'), '{ "format": "shopping-list" }'), "can't be read as a pack"],
    ['run.json names no finished pack', () => writeFileSync(join(root, 'run.json'), '{ "packs": null }'), 'names no finished pack'],
    ['run.json is no object', () => writeFileSync(join(root, 'run.json'), 'null'), 'names no finished pack'],
    ['run.json names a pack that is not there', () => writeFileSync(join(root, 'run.json'), '{ "packs": ["packs/sedge.pack.json", "packs/mill.pack.json"] }'), 'There is no file at'],
    ['a pack is there twice',() => save('tower-2', readKey('2-reed-tower.json')), 'Two packs of the run have the id "reed-tower"'],
    ['the folder is not there', () => rmSync(root, { recursive: true }), 'There is no folder at'],
  ])('says so when %s', (_, change, words) => {
    both();
    change();
    const { code, report, error } = scoreFolder();
    expect(code).toBe(1);
    expect(report).toBe('');
    expect(error).toMatch(/^No score\. /);
    expect(error).toContain(words);
  });

  // Purpose: the command itself reaches the step, and reads its folders from the folder it was typed in.
  it('runs as a command, from the folder it was typed in', () => {
    both();
    const command = join(KEY, '..', '..', '..', 'pack-trial.mjs');
    const env = { ...process.env, npm_lifecycle_event: 'pack:trial', INIT_CWD: root };
    const out = spawnSync(process.execPath, [command, 'score', '.', '--key', KEY], { env, encoding: 'utf8' });
    expect(out.status).toBe(0);
    expect(out.stdout).toContain('Build score: 100.0%');
  });

  // Purpose: a run that names its finished packs in run.json is scored on those, whatever else its folder holds.
  it('scores the packs that run.json names', () => {
    both();
    const early = readKey('2-reed-tower.json');
    early.npcs = [];
    save('tower-early', early);
    writeFileSync(join(root, 'run.json'), JSON.stringify({ packs: ['packs/sedge.pack.json', 'packs/tower.pack.json'] }));
    expect(scoreFolder().report).toContain('Build score: 100.0%');
  });

  // Purpose: the key without its answer sheet, and a call with no folder, are refused, each in its own words.
  it('refuses a key with no answer sheet, and a call with no folder', () => {
    both();
    mkdirSync(join(root, 'key'));
    writeFileSync(join(root, 'key', '1.json'), readFileSync(join(KEY, '1-sedge-rules.json')));
    expect(scoreFolder(join(root, 'key')).error).toContain('answer-sheet.json');
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(run([])).toBe(2);
    expect(said.mock.calls[0][0]).toContain('npm run pack:trial -- score');
  });
});
