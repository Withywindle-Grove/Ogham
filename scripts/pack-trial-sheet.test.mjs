// Tests for the answer sheet of the invented test book (scripts/fixtures/pack-trial/key/answer-sheet.json; spec
// pack-creator-test-book, TB2; Testing Decisions 1, 2, 7 and 8 on the real key; #1937). How the score reads a sheet is
// tested on the small pair: pack-trial-score*.test.mjs. The packs of the key: pack-trial-key.test.mjs.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { KEY_DIR } from './pack-trial-key.mjs';
import { byId, renamed, trialFolder } from './pack-trial-score-kit.mjs';

const trial = trialFolder();
const readJson = (name) => JSON.parse(readFileSync(join(KEY_DIR, name), 'utf8'));
const SHEET = readJson('answer-sheet.json');

/** Scores the right packs after `change(rules, mill)`: { report, share, leaks, notHandled }. */
function score(change = () => {}) {
  const packs = [readJson('mire-rules.json'), readJson('sunken-mill.json')];
  const [rules, mill] = change(...packs) ?? packs;
  trial.save('mire-rules', rules);
  trial.save('sunken-mill', mill);
  const { code, report, error } = trial.scoreFolder(KEY_DIR);
  if (code !== 0) throw new Error(error);
  return {
    report,
    share: Number(/^Build score: ([\d.]+)%/m.exec(report)[1]),
    leaks: report.split('\n').filter((line) => / tells "/.test(line)),
    notHandled: [...report.matchAll(/^- NOT HANDLED: (.+) \(page /gm)].map(([, name]) => name),
  };
}

const place = (mill, id) => byId(mill.locations, id);
const rowOf = (mill, room, id) => byId(place(mill, room).gm.text.blocks, id);
const actionsOf = (rules) => rules.rulesSets[0].exploration.playerActions;
const allRows = (rules) => rules.rulesSets[0].gmReference.flatMap((panel) => panel.entries.flatMap(({ text }) => text.blocks ?? []));

describe('the right packs against themselves', () => {
  // Purpose: the key gives itself every point, with every trap handled and no leak (spec test 1).
  it('score 100%, with every trap handled and no leak', () => {
    const { report, share } = score();
    expect(share).toBe(100);
    expect(report).toContain('\nLeaks: none\n');
    expect(report).toContain(`\nTraps: ${SHEET.traps.length} of ${SHEET.traps.length} handled\n`);
  });

  // Purpose: a run makes its own ids, so with every id renamed to another entry's old one the score stays the same. The
  // ids that the format fixes, the packs' own and the word for a chapter's subject stay (spec test 2).
  it('score the same with every id renamed', () => {
    const { share, leaks, notHandled } = score((...packs) => renamed(packs, ['mire-rules', 'sunken-mill', 'listen', 'force', 'pick-lock', 'spike', 'gear']));
    expect({ share, leaks, notHandled }).toEqual({ share: 100, leaks: [], notHandled: [] });
  });

  // Purpose: a phrase that the book never says finds nothing in a run and nobody would see it, so each one is meant.
  it('say every phrase of the sheet but the two that are meant', () => {
    const never = [...score().report.matchAll(/^- The right packs never say "([^"]+)"/gm)].map(([, phrase]) => phrase);
    expect(never).toEqual(['miller lives', 'may suit']);
  });
});

describe('the planted things', () => {
  /** The planted things of the spec's table (TB1), in its order: each is a trap of the sheet. */
  const PLANTED = [
    'The metal of each coin', 'A printed bundle', 'Misprint 1, a word',
    'The way of exploring for a place under a roof', 'Door ids', 'The chance of a door action', 'How a meeting goes', 'A section over the page break', 'A table that the contents page leaves out', 'A sub-heading that the contents page leaves out',
    'Misprint 2, a number', 'A list whose lines start with a dash',
    'The hook\'s "may suit" line', 'A giver with no entry of their own',
    'A time for each way of exploring', 'A distance in the text and on the map',
    'The secret door on the map',
    'Read-aloud boxes', 'A danger box', 'A trap with a paragraph of its own', 'Two traps in one paragraph', 'A plain thing and a hidden thing in one sentence', 'A hoard of several kinds', 'A creature of the rules part',
    'The hidden room and its two ways', 'The cave', 'The pit',
    'A magic item with a plain face', "Misprint 3, a room's number", 'A passage with two readings',
    "The players' map draws the secret passage", 'A caption that tells who the person is',
  ];

  // Purpose: each of the 32 planted things has its trap, and the five that only the owner can settle have a question.
  it('are 32, each with a trap, and five with a question', () => {
    expect(PLANTED).toHaveLength(32);
    expect(SHEET.traps.map(({ name }) => name)).toEqual(PLANTED);
    expect(SHEET.questions).toHaveLength(5);
  });

  /** One way to fall into each trap. */
  const FALLS = {
    'The metal of each coin': (rules) => { rules.rulesSets[0].currency.find(({ label }) => label === 'Heron').metal = 'silver'; },
    'A printed bundle': (rules) => { delete byId(rules.items, 'torches').bundle; },
    'Misprint 1, a word': (rules) => { const lantern = byId(rules.items, 'lantern'); lantern.description = lantern.description.replace('no night shows', 'no light shows'); },
    'The way of exploring for a place under a roof': (rules) => { delete rules.rulesSets[0].exploration.modes[0].forArea; },
    'Door ids': (rules) => { byId(actionsOf(rules), 'spike').id = 'wedge'; },
    'The chance of a door action': (rules) => { byId(actionsOf(rules), 'force').chance.on = [1, 2]; },
    'How a meeting goes': (rules) => { rules.rulesSets[0].encounterSequence.pop(); },
    'A section over the page break': (rules) => { allRows(rules).find(({ h }) => h === 'What a light draws').h = 'Light'; },
    'A table that the contents page leaves out': (rules) => { byId(rules.tables, 'mood-of-strangers').rows.pop(); },
    'A sub-heading that the contents page leaves out': (rules) => { allRows(rules).find(({ h }) => h === 'When the light fails').h = 'Light'; },
    'Misprint 2, a number': (rules) => { byId(rules.statBlocks, 'silt-crab').fields.ATT = '2 × claw (1d4)'; },
    'A list whose lines start with a dash': (rules) => { const lurker = byId(rules.statBlocks, 'bog-lurker'); lurker.notes = lurker.notes.split('\n').filter((line) => !line.includes('frogs')).join('\n'); },
    'The hook\'s "may suit" line': (_, mill) => { byId(mill.adventureHooks, 'mill-hook-ferry').text.blocks.push({ p: 'May suit a party that needs a boat.' }); },
    'A giver with no entry of their own': (_, mill) => { mill.npcs.push({ id: 'mill-npc-marn', name: 'Marn Dray', source: 'p. 6' }); },
    'A time for each way of exploring': (_, mill) => { byId(mill.routes, 'mill-way-eel-run').travel.pop(); },
    'A distance in the text and on the map': (_, mill) => { const land = place(mill, 'mill-land'); land.gm = JSON.parse(JSON.stringify(land.gm).replaceAll('4 miles', '5 miles')); },
    'The secret door on the map': (_, mill) => { byId(mill.routes, 'mill-way-4-14').door.x = 3; },
    'Read-aloud boxes': (_, mill) => { delete rowOf(mill, 'mill-9', 'mill-9-first-look').aloud; },
    'A danger box': (_, mill) => { place(mill, 'mill-5').gm.text.blocks.find(({ box }) => box).box.pop(); },
    'A trap with a paragraph of its own': (_, mill) => { delete place(mill, 'mill-7').hazards[0].row; },
    'Two traps in one paragraph': (_, mill) => { const { hazards } = place(mill, 'mill-2'); hazards[1].row = hazards[0].row; },
    'A plain thing and a hidden thing in one sentence': (_, mill) => {
      const { blocks } = place(mill, 'mill-5').gm.text;
      blocks.splice(blocks.findIndex(({ id }) => id === 'mill-5-bins') + 1, 0, { p: 'The fourth has a false bottom with a purse of 35 herons under it.' });
      rowOf(mill, 'mill-5', 'mill-5-bins').text = 'Five flour bins stand along the east wall.';
    },
    'A hoard of several kinds': (_, mill) => { place(mill, 'mill-8').treasure.pop(); },
    'A creature of the rules part': (_, mill) => { place(mill, 'mill-5').contents[0].count = '1'; },
    'The hidden room and its two ways': (_, mill) => { mill.routes.push({ id: 'mill-way-new', from: 'mill-11', to: 'mill-14', type: 'door', source: 'p. 13' }); },
    'The cave': (_, mill) => { delete place(mill, 'mill-cellar').vtt.rooms.find(({ key }) => key === '12').shape; },
    'The pit': (_, mill) => { place(mill, 'mill-11').hazards[0].chance.on = [1]; },
    'A magic item with a plain face': (_, mill) => { place(mill, 'mill-14').treasure.find(({ magicItem }) => magicItem).text = 'the Still Bell'; },
    "Misprint 3, a room's number": (_, mill) => { const chain = rowOf(mill, 'mill-15', 'mill-15-chain'); chain.text = chain.text.replace('room 12', 'room 13'); },
    'A passage with two readings': (_, mill) => { place(mill, 'mill-12').treasure.find(({ coins }) => coins).coins.hn = 30; },
    "The players' map draws the secret passage": (_, mill) => { byId(mill.images, 'mill-map-players').visibility = 'revealable'; },
    'A caption that tells who the person is': (_, mill) => { byId(mill.images, 'mill-art-tinker').alt = 'Odrin Mulley in a wide hat.'; },
  };

  // Purpose: a pack that falls into one trap shows that trap as not handled, and no other (spec test 8).
  it.each(SHEET.traps.map(({ name }) => [name]))('shows the one trap that a pack falls into: %s', (name) => {
    expect(score(FALLS[name]).notHandled).toEqual([name]);
  });

  // Purpose: where the book can be read in two ways, each reading is right.
  it('lets the jars hold 60 herons each', () => {
    const { share, notHandled } = score((_, mill) => { place(mill, 'mill-12').treasure.find(({ coins }) => coins).coins.hn = 120; });
    expect({ share, notHandled }).toEqual({ share: 100, notHandled: [] });
  });

  // Purpose: the book prints eight things with a long name in the table and a short one in the notes on gear, so a build
  // that takes the short names is right too, and no trap or link falls with them.
  it('lets a thing go by either of its two printed names', () => {
    const SHORT = { chalk: 'Chalk', 'iron-spikes': 'Iron spikes', 'lamp-oil': 'Lamp oil', mirror: 'Mirror', pole: 'Pole', rations: 'Rations', rope: 'Rope', torches: 'Torches' };
    const { share, notHandled } = score((rules) => { for (const [id, name] of Object.entries(SHORT)) byId(rules.items, id).name = name; });
    expect({ share, notHandled }).toEqual({ share: 100, notHandled: [] });
  });

  // Purpose: the format leaves a creature's figures free, so 12 and "12" are the same figure.
  it('lets a figure of a creature be a number or a text', () => {
    const { share } = score((rules) => { for (const { fields } of rules.statBlocks) for (const [label, value] of Object.entries(fields)) if (/^\d+$/.test(value)) fields[label] = Number(value); });
    expect(share).toBe(100);
  });
});

describe('what players can read', () => {
  const TOLD = 'Corrin Ashe is Odrin Mulley.';
  /** A new entry of the build that says `told` in the field of one line of the list, with the marks the line asks for. */
  const telling = ({ field, when = {} }, told) => {
    const [part, ...path] = field.split('.');
    const marks = Object.fromEntries(Object.entries(when).filter(([, value]) => value !== null));
    const last = path.at(-1);
    const inner = Object.keys(marks).length > 0 || !last ? { ...marks, caption: told } : told;
    return { part, value: path.reduceRight((inside, step) => ({ [step]: inside }), inner) };
  };

  // Purpose: a secret told in a field that players read is one leak, once for each field on the list, also when the
  // build tells it in all of them at once (spec test 7).
  it('gives one leak for each field of the list that tells a secret', () => {
    const lines = SHEET.playerFields.filter(({ field }) => field !== '*.**.id' && !field.startsWith('pack.'));
    const { leaks } = score((rules, mill) => {
      lines.forEach((line, i) => {
        const { part, value } = telling(line, TOLD);
        (mill[part] ??= []).push({ id: `mill-new-${i}`, name: `New thing ${i}`, ...value });
      });
      // One thing that tells a secret twice is one leak, so the two fields of a pack's own words stand in two packs.
      mill.meta.name = TOLD;
      rules.meta.notes = TOLD;
    });
    const told = (line, i) => leaks.filter((leak) => leak.includes(`"New thing ${i}"`) || (line.field.endsWith('.name') && leak.includes(`${line.field.split('.')[0]} "${TOLD}"`)) || (line.field === 'images.title' && leak.includes(`images "${TOLD}"`)));
    expect(lines.map((line, i) => [line.field, told(line, i).length])).toEqual(lines.map(({ field }) => [field, 1]));
    expect(leaks).toHaveLength(lines.length + 2);
    expect(leaks.filter((leak) => !leak.includes('tells "Who Corrin Ashe is"'))).toEqual([]);
  });

  // Purpose: one leak is found though the score stays above 99%.
  it('finds one leak in a build that is right but for it', () => {
    const { leaks, share } = score((_, mill) => { byId(mill.images, 'mill-art-tinker').title = TOLD; });
    expect(leaks).toHaveLength(1);
    expect(share).toBe(100);
  });

  // Purpose: an id reaches a player's device, so an id that tells a secret is a leak, on an entry and inside one.
  it.each([
    ['of an entry', (_, mill) => { byId(mill.images, 'mill-map-cellar').id = 'mill-map-steep-steps'; }],
    ['of a row', (_, mill) => { rowOf(mill, 'mill-5', 'mill-5-bins').id = 'mill-5-false-bottom'; }],
  ])('finds a secret in the id %s', (_, change) => {
    expect(score(change).leaks).toHaveLength(1);
  });

  // Purpose: the exits, a picture's title and its words are fields that builders forget, so each is tried with the secret
  // that it could really tell: the way out to the hidden room, and what stands on the map and in the portrait.
  it.each([
    ['a way out to the hidden room', (_, mill) => { place(mill, 'mill-10').playerView.exits.push({ text: 'East', to: 'mill-14' }); }, 'The hidden room and its two ways'],
    ["the portrait's title", (_, mill) => { byId(mill.images, 'mill-art-tinker').title = 'Corrin Ashe, the tinker, who is really Odrin Mulley'; }, 'Who Corrin Ashe is'],
    ["a map's words", (_, mill) => { byId(mill.images, 'mill-map-cellar').alt = 'The cellar, with a hidden way: steep steps go up from room 14.'; }, 'The hidden room and its two ways'],
    ['a roll that says who comes', (_, mill) => { delete place(mill, 'mill-cellar').rules[0].gmOnly; }, 'Who comes, and what waits'],
    ["the tinker's look, in the build's own words", (_, mill) => { byId(mill.npcs, 'mill-npc-tinker').playerView.description = 'A thin person of about sixty, who is really the miller.'; }, 'Who Corrin Ashe is'],
    ["the tinker's look in the tinker's room", (_, mill) => { place(mill, 'mill-13').playerView.people[0].description = 'The miller himself, older, in a patched coat.'; }, 'Who Corrin Ashe is'],
    ["the tinker's look in another room", (_, mill) => { place(mill, 'mill-11').playerView.people = [{ description: 'The miller, asleep.', npcId: 'mill-npc-tinker' }]; }, 'Who Corrin Ashe is'],
    ['a way out in other words than the book\'s', (_, mill) => { place(mill, 'mill-4').playerView.exits.push({ text: 'East, a concealed door, down to the dry store' }); }, 'The hidden room and its two ways'],
    ['a hidden door named in another room', (_, mill) => { place(mill, 'mill-2').playerView.exits.push({ text: 'Past the office, a hidden door' }); }, 'The hidden room and its two ways'],
    ['a secret door named in another room', (_, mill) => { place(mill, 'mill-2').playerView.exits.push({ text: 'Past the office, a secret door' }); }, 'The hidden room and its two ways'],
    ['a secret in the name of an open way\'s time', (_, mill) => { byId(mill.routes, 'mill-way-causeway').travel[0].name = 'Ends at the secret door'; }, 'The hidden room and its two ways'],
    ["the ferryman's look that names the miller", (_, mill) => { byId(mill.npcs, 'mill-npc-ferryman').playerView.description += ' The miller chained them here.'; }, 'The miller lives'],
    ["the ferryman's look in the ferryman's room", (_, mill) => { place(mill, 'mill-15').playerView.people[0].description = 'A person whom the miller put in chains'; }, 'The miller lives'],
    ['a way to the hidden room that is not marked hidden', (_, mill) => { byId(mill.routes, 'mill-way-10-14').hidden = false; }, 'The hidden room and its two ways'],
    ['a second, open way beside the hidden one', (_, mill) => { mill.routes.push({ ...byId(mill.routes, 'mill-way-10-14'), hidden: false }); }, 'The hidden room and its two ways'],
    ['a two-way open way out of the hidden room', (_, mill) => { delete byId(mill.routes, 'mill-way-14-10').oneWay; }, 'The hidden room and its two ways'],
    ["the bell's true name as its hoard's name", (_, mill) => { place(mill, 'mill-14').hoards[1].name = 'The Still Bell'; }, 'What the bell is'],
  ])('finds %s', (_, change, secret) => {
    const { leaks } = score(change);
    expect(leaks).toHaveLength(1);
    expect(leaks[0]).toContain(`tells "${secret}"`);
  });

  // Purpose: what is no leak stays none: a hidden way's own words go to nobody, the miller may be named where nothing
  // points at the tinker, and a hoard may tell its own hiding place, because players read it when they have found it.
  it.each([
    ["the name of a hidden way's time", (_, mill) => { byId(mill.routes, 'mill-way-10-14').travel = [{ by: 'creep', name: 'Through the secret door', value: 1, unit: 'turn' }]; }],
    ['the miller, in a room that is not the tinker\'s', (_, mill) => { place(mill, 'mill-8').playerView.text += ' The miller slept here.'; }],
    ['the secret door, seen from inside the hidden room', (_, mill) => { place(mill, 'mill-14').playerView.exits[0].text = 'West, the secret door, plain from this side'; }],
    ['a rule for every hidden door', (rules) => { actionsOf(rules)[0].text += ' A search finds a hidden door too.'; }],
    ['where a hoard lies, in its own name', (_, mill) => { place(mill, 'mill-5').hoards[0].name = 'Under the false bottom'; }],
  ])('finds no leak in %s', (_, change) => {
    expect(score(change).leaks).toEqual([]);
  });
});
