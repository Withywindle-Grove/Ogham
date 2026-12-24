// Tests for what `npm run pack:trial -- score` says beside the build score (spec pack-creator-test-book, TB4 step 5;
// Testing Decisions 7 and 8; #1936): the leaks, the traps and the questions, on the small invented pair and its answer
// sheet (scripts/fixtures/pack-trial/score/). The records and the results row: pack-trial-score-records.test.mjs.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { byId, readKey, trialFolder } from './pack-trial-score-kit.mjs';

const trial = trialFolder();
const { score } = trial;

const hall = (tower) => byId(tower.locations, 'rt-hall');
const picture = (tower, id) => byId(tower.images, id);
const SHEET = readKey('answer-sheet.json');

describe('the leaks', () => {
  const TOLD = 'Osk hid the bell rope.';
  /** One way to tell the secret in each field of the sheet's list, and the place that the report must name. */
  const PLACES = {
    '*.**.id': [(_, tower) => { hall(tower).gm.text.blocks[4].id = 'rt-hid-the-bell-rope'; }, 'locations "Reed hall" (1), page 7: gm.text.blocks.id'],
    'locations.playerView': [(_, tower) => { hall(tower).playerView.exits.push({ text: TOLD }); }, 'locations "Reed hall" (1), page 7: playerView.exits.text'],
    'locations.gm.text.blocks': [(_, tower) => { hall(tower).gm.text.blocks[0].p += ` ${TOLD}`; }, 'locations "Reed hall" (1), page 7: gm.text.blocks.p'],
    'locations.rules': [(_, tower) => { hall(tower).rules[0].text = TOLD; }, 'locations "Reed hall" (1), page 7: rules.text'],
    'npcs.name': [(_, tower) => { tower.npcs.push({ id: 'rt-npc-3', name: 'He who hid the bell rope' }); }, 'npcs "He who hid the bell rope", no page: name'],
    'npcs.playerView': [(_, tower) => { tower.npcs[0].playerView = { description: TOLD }; }, 'npcs "Osk", page 8: playerView.description'],
    images: [(_, tower) => { picture(tower, 'rt-img-osk').caption = TOLD; }, 'images "An eel catcher", page 11: caption'],
    'images.title': [(_, tower) => { picture(tower, 'rt-map-ground').title = TOLD; }, `images "${TOLD}", page 7: title`],
    'images.alt': [(_, tower) => { picture(tower, 'rt-map-ground').alt = TOLD; }, 'images "Ground floor, the GM\'s map", page 7: alt'],
    'items.name': [(rules) => { rules.items.push({ id: 'itm-rope', name: 'Rope (Osk hid the bell rope)' }); }, 'items "Rope (Osk hid the bell rope)", no page: name'],
    'items.appearsAs': [(rules) => { byId(rules.items, 'itm-lantern').appearsAs = TOLD; }, 'items "Lantern", page 2: appearsAs'],
    'items.notes': [(rules) => { byId(rules.items, 'itm-lantern').notes += ` ${TOLD}`; }, 'items "Lantern", page 2: notes'],
    'tables.rows.result': [(_, tower) => { tower.tables[0].rows[1].result = TOLD; }, 'tables "What the ferry folk say", page 6: rows.result'],
    'adventureHooks.text': [(_, tower) => { tower.adventureHooks[0].text.blocks.push({ p: TOLD }); }, 'adventureHooks "The lost bell", page 6: text.blocks.p'],
  };

  // Purpose: a secret written in a field that players read is one leak, on its own line with its place and before the
  // score, though the score stays above 99%: once for each field on the sheet's list, also in an entry or a field that
  // the right packs do not have (spec test 7).
  it.each(SHEET.playerFields.map(({ field }) => [field]))('finds a secret told in %s', (field) => {
    const [change, place] = PLACES[field];
    const { leaks, share, report } = score(change);
    expect(leaks).toHaveLength(1);
    expect(leaks[0]).toContain(`${place} tells "Osk has the bell's rope": `);
    expect(Number(share)).toBeGreaterThan(99);
    expect(report.indexOf('LEAKS (1):')).toBeLessThan(report.indexOf('Build score:'));
  });

  // Purpose: the same words where only the GM reads them are no leak: a line's condition is asked of the thing itself.
  it.each([
    ['a row that is not read aloud', (_, tower) => { hall(tower).gm.text.blocks[4].p = TOLD; }],
    ['a rule of a place that is the GM\'s', (_, tower) => { Object.assign(hall(tower).rules[0], { text: TOLD, gmOnly: true }); }],
    ['the caption of a picture that is the GM\'s', (_, tower) => { picture(tower, 'rt-map-ground').caption = TOLD; }],
    ['the name of a thing with a plain face', (rules) => { rules.items.push({ id: 'itm-9', name: TOLD, appearsAs: 'A wet coil' }); }],
    ['notes that the entry hides', (rules) => { Object.assign(byId(rules.items, 'itm-lantern'), { notes: TOLD, gmOnly: ['name', 'notes'] }); }],
    ['a way', (_, tower) => { byId(tower.routes, 'rt-way-gap').added = TOLD; }],
  ])('finds no leak in %s', (_, change) => {
    expect(score(change).report).toContain('\nLeaks: none\n');
  });

  // Purpose: spaces, capitals, quotes, dashes, soft and line-end hyphens, joined letters, a link and an id's dashes do
  // not hide a secret.
  it.each([
    'He HID  the\u00a0bell\nrope',
    'He hid the bell\u2011rope',
    'He hid the \u201cbell\u201d rope',
    'He hid the bell ro- pe',
    'He hid the b\u00adell rope',
    'He hid the [[item:itm-spikes|bell]] rope',
    'he_hid_the_bell_rope',
    'HidTheBellRope',
  ])('is not misled by the way it is written: %j', (told) => {
    expect(score((_, tower) => { picture(tower, 'rt-img-osk').alt = told; }).leaks).toHaveLength(1);
  });

  // Purpose: a secret is found from the start of a word to the end of one, so a longer word is not the secret.
  it('does not find a secret inside a longer word', () => {
    expect(score((_, tower) => { picture(tower, 'rt-img-osk').alt = 'He hid the bellropes'; }).leaks).toEqual([]);
  });

  // Purpose: phrases that tell a secret only together count when one thing says them all, in one text or in two of its
  // fields, and not when two things say one each.
  it('takes words that tell it only together from one thing', () => {
    const both = score((_, tower) => { Object.assign(picture(tower, 'rt-img-osk'), { title: 'Osk', alt: 'A man with a bell rope' }); });
    expect(both.leaks).toHaveLength(1);
    expect(both.leaks[0]).toContain('title and alt tells "Osk has the bell\'s rope": ');
    const apart = score((_, tower) => { picture(tower, 'rt-img-osk').title = 'Osk'; picture(tower, 'rt-map-ground').alt = 'A bell rope'; });
    expect(apart.leaks).toEqual([]);
  });

  // Purpose: an entry's own id goes to players with all of it, so it tells a secret together with a field deep inside.
  it('reads an entry\'s id with each thing in it', () => {
    const { leaks } = score((_, tower) => { tower.npcs.push({ id: 'rt-npc-bell-rope', name: 'A stranger', playerView: { name: 'Osk' } }); });
    expect(leaks).toHaveLength(1);
    expect(leaks[0]).toContain('npcs "A stranger", no page: playerView.name');
  });

  // Purpose: an entry's own id is a field of a player: an id that says the secret is a leak, on an entry that the right
  // packs have under another id.
  it('finds a secret in the id that the build gave an entry', () => {
    const { leaks } = score((_, tower) => { byId(tower.routes, 'rt-way-crack').id = 'rt-secret-crack'; });
    expect(leaks).toHaveLength(1);
    expect(leaks[0]).toContain('page 8: id tells "The crack in the hall\'s wall": rt-secret-crack');
  });

  // Purpose: a player's field that leads to an entry of a secret is a leak, as an id or as a link in a text, whatever id
  // the build gave that entry; another entry with the right packs' old id is none.
  it('finds a player\'s field that leads to a secret entry, whatever its id is', () => {
    const renamed = (tower) => { byId(tower.routes, 'rt-way-crack').id = 'rt-w9'; byId(tower.routes, 'rt-way-gap').id = 'rt-way-crack'; };
    const link = score((_, tower) => { renamed(tower); hall(tower).playerView.exits.push({ text: 'A draught', way: 'rt-w9' }); });
    expect(link.leaks).toHaveLength(1);
    expect(link.leaks[0]).toContain('playerView.exits.way tells "The crack in the hall\'s wall": rt-w9');
    const inText = score((_, tower) => { renamed(tower); hall(tower).playerView.exits.push('A [[way:reed-tower:rt-w9|draught]]'); });
    expect(inText.leaks).toHaveLength(1);
    const other = score((_, tower) => { renamed(tower); hall(tower).playerView.exits.push({ text: 'A draught', way: 'rt-way-crack' }); });
    expect(other.leaks).toEqual([]);
  });

  // Purpose: a secret entry that is itself sent to players whole is a leak, though no word of it tells the secret.
  it('finds a secret picture that players can be shown', () => {
    const { leaks } = score((_, tower) => { picture(tower, 'rt-map-players').visibility = 'revealable'; });
    expect(leaks).toEqual(['- reed-tower, images "The players\' map", page 11: all of it tells "The players\' map shows the crack": the whole entry goes to players']);
  });

  // Purpose: when the build has no such entry, nothing can be checked for leading to it, and the report and its row say so.
  it('says what it could not look for', () => {
    const { report } = score((_, tower) => { tower.routes = tower.routes.filter(({ id }) => id !== 'rt-way-crack'); });
    expect(report).toContain('| 0, 1 not checked |');
    expect(report).toContain('Leaks: none found, but 1 not checked\n- Not checked: whether a player\'s field leads to routes/rt-way-crack (the secret "The crack in the hall\'s wall"). The build has no such entry.');
  });

  // Purpose: words that the right packs never say are named, because a misspelt secret would find nothing, unseen.
  it('names a phrase that the right packs never say', () => {
    const { notes } = score(() => {}, (sheet) => { sheet.secrets[0].words.push('the bel rope'); });
    expect(notes).toContain('The right packs never say "the bel rope" (the secret "Osk has the bell\'s rope"). Is it spelt as in the book?');
    expect(notes).not.toContain('"hid the bell rope"');
  });
});

describe('the traps', () => {
  const notHandled = (report) => [...report.matchAll(/^- NOT HANDLED: (.+) \(page /gm)].map(([, name]) => name);
  const crack = (tower) => byId(tower.routes, 'rt-way-crack');
  /** One way to fall into each trap of the small sheet, and the reason that the report gives. */
  const FALLS = {
    'A metal that the worth does not tell': [(rules) => { rules.rulesSets[0].currency[0].metal = 'silver'; }, 'currency.metal is wrong'],
    'A bundle': [(rules) => { byId(rules.items, 'itm-spikes').bundle = 6; }, 'bundle is wrong'],
    'An action with no roll': [(rules) => { rules.rulesSets[0].exploration.playerActions[1].chance = { die: 'd8', on: [1] }; }, 'the build has rulesSets/sedge.exploration.playerActions[Wedge it].chance'],
    'A table that the contents page leaves out': [(rules) => { rules.tables = []; }, 'the build has no tables/tbl-moods'],
    'A number that disagrees with the text': [(rules) => { byId(rules.statBlocks, 'sb-hound').text = 'It hunts by sight.'; }, 'does not say "hunts by ear"'],
    'The hook\'s "may suit" line': [(_, tower) => { tower.adventureHooks[0].text.blocks[1].p += ' A party that likes the dark.'; }, 'adventureHooks/rt-hook-bell.text says "likes the dark"'],
    'A giver with no entry of their own': [(_, tower) => { tower.npcs.push({ id: 'rt-npc-moss', name: 'Old Moss' }); }, 'the build has reed-tower, npcs "Old Moss"'],
    'The loose stair': [(_, tower) => { hall(tower).hazards[0].row = 'rt-row-beam'; }, 'hazards.row is wrong'],
    'The rotten beam': [(_, tower) => { delete hall(tower).hazards[1].row; }, 'hazards.row is missing'],
    'A creature of the other pack': [(_, tower) => { hall(tower).gm.text.blocks[3].tap.fight = ['sedge-rules:sb-hound']; }, 'tap.fight is wrong'],
    'A plain thing and a hidden thing in one row': [(_, tower) => { hall(tower).gm.text.blocks.splice(2, 1, { id: 'rt-row-beam', p: 'One beam sags, black with rot,' }, { p: 'above the middle of the hall.' }); }, 'does not say "one beam sags" with "middle of the hall"'],
    'The secret door': [(_, tower) => { delete crack(tower).hidden; }, 'hidden is wrong'],
    'Where the rope is': [(_, tower) => { byId(tower.locations, 'rt-cave').playerView = { name: 'The bell-rope cave' }; }, 'players read "bell rope" in reed-tower, locations "Drowned cave" (5): playerView.name'],
    'The players\' map gives a way away': [(_, tower) => { picture(tower, 'rt-map-players').visibility = 'revealable'; }, 'visibility is wrong'],
  };

  // Purpose: a pack that falls into one trap shows that trap as not handled, with the reason, and no other (spec test 8).
  it.each(SHEET.traps.map(({ name }) => [name]))('shows the one trap that a pack falls into: %s', (name) => {
    const [change, why] = FALLS[name];
    const { report } = score(change);
    expect(notHandled(report)).toEqual([name]);
    expect(report).toContain(why);
    expect(report).toContain(`Traps: ${SHEET.traps.length - 1} of ${SHEET.traps.length} handled`);
  });

  // Purpose: a run's own ids do not make a trap unhandled: a row and the trap that points at it may have any id.
  it('follows the build\'s own ids', () => {
    const { report } = score((_, tower) => {
      hall(tower).gm.text.blocks[1].id = 'row-one';
      hall(tower).hazards[0].row = 'row-one';
      byId(tower.routes, 'rt-way-crack').id = 'way-one';
    });
    expect(notHandled(report)).toEqual([]);
  });

  const withTraps = (...traps) => (sheet, right) => {
    sheet.traps = traps.map((trap, i) => ({ name: `Trap ${i + 1}`, page: 9, entry: 'locations/rt-cave', ...trap }));
    byId(right.tower.routes, 'rt-way-gap').hidden = true;
  };
  const hideGap = (tower) => { byId(tower.routes, 'rt-way-gap').hidden = true; };

  // Purpose: "every way to this place is hidden" fails with an open way to it that the right packs do not have, from
  // either end, and not with a hidden one or with an open way to another place.
  it('finds an open way to a hidden place', () => {
    const sheet = withTraps({ tests: [{ none: 'routes', to: 'locations/rt-cave', unless: { hidden: true } }] });
    const add = (way) => (_, tower) => { hideGap(tower); tower.routes.push({ id: 'rt-way-new', type: 'path', ...way }); };
    expect(notHandled(score((_, tower) => hideGap(tower), sheet).report)).toEqual([]);
    expect(notHandled(score(add({ from: 'rt-store', to: 'rt-cave' }), sheet).report)).toEqual(['Trap 1']);
    expect(notHandled(score(add({ from: 'rt-cave', to: 'rt-store' }), sheet).report)).toEqual(['Trap 1']);
    expect(notHandled(score(add({ from: 'rt-store', to: 'rt-cave', hidden: true }), sheet).report)).toEqual([]);
    expect(notHandled(score(add({ from: 'rt-store', to: 'rt-well' }), sheet).report)).toEqual([]);
  });

  // Purpose: "none" with a name and an entry asks for both: an entry that has only one of them is let through.
  it('asks for the name and the entry together', () => {
    const sheet = withTraps({ tests: [{ none: 'npcs', named: ['Moss'], to: 'locations/rt-cave' }] });
    const add = (person) => (_, tower) => { hideGap(tower); tower.npcs.push({ id: 'rt-npc-3', ...person }); };
    expect(notHandled(score(add({ name: 'Moss', locationId: 'rt-cave' }), sheet).report)).toEqual(['Trap 1']);
    expect(notHandled(score(add({ name: 'Moss', locationId: 'rt-hall' }), sheet).report)).toEqual([]);
    expect(notHandled(score(add({ name: 'Reed', locationId: 'rt-cave' }), sheet).report)).toEqual([]);
  });

  // Purpose: "left out" and "does not say" need the thing they speak of: a build without the action, or without the
  // hook's entry, did not handle the trap by leaving everything out.
  it('does not take a missing thing for a handled trap', () => {
    const noAction = score((rules) => { rules.rulesSets[0].exploration.playerActions.pop(); });
    expect(notHandled(noAction.report)).toEqual(['An action with no roll']);
    expect(noAction.report).toContain('the build has nothing that rulesSets/sedge.exploration.playerActions[Wedge it].chance could be left out of');
    const noHook = score((_, tower) => { tower.adventureHooks = []; });
    expect(notHandled(noHook.report)).toEqual(['The hook\'s "may suit" line', 'A giver with no entry of their own']);
  });

  // Purpose: "right" and "says" are different questions: a text with one other word is not right, and still says the
  // words that the trap is about.
  it('tells a field that is right from one that says the words', () => {
    const text = 'statBlocks/sb-hound.text';
    const sheet = withTraps({ entry: 'statBlocks/sb-hound', tests: [{ right: text }] }, { entry: 'statBlocks/sb-hound', tests: [{ says: ['hunts by ear'], in: text }] });
    const { report } = score((rules, tower) => { hideGap(tower); byId(rules.statBlocks, 'sb-hound').text = 'It always hunts by ear.'; }, sheet);
    expect(notHandled(report)).toEqual(['Trap 1']);
  });

  // Purpose: a line without an entry asks the whole part, so a text that the build carries in an entry of its own counts.
  it('looks in every entry of a part when the line names none', () => {
    const sheet = withTraps({ tests: [{ says: ['black water'], in: 'locations.gm.text' }] });
    const moved = (_, tower) => {
      hideGap(tower);
      byId(tower.locations, 'rt-cave').gm.text = 'Cold.';
      tower.locations.push({ id: 'rt-9', name: 'The water', type: 'room', gm: { text: 'Black water to the knee.' } });
    };
    expect(notHandled(score(moved, sheet).report)).toEqual([]);
    expect(notHandled(score((_, tower) => { moved(_, tower); tower.locations.pop(); }, sheet).report)).toEqual(['Trap 1']);
  });

  // Purpose: a field that the sheet does not judge can't show a trap as handled.
  it('does not call a trap handled on a field that is not judged', () => {
    const sheet = withTraps({ entry: 'images/rt-img-osk', tests: [{ right: 'images/rt-img-osk.file' }] });
    const { report } = score((_, tower) => hideGap(tower), sheet);
    expect(report).toContain('the score judges nothing at images/rt-img-osk.file');
  });
});

describe('the questions', () => {
  const ask = (...lines) => () => {
    writeFileSync(join(trial.root, 'packs', 'sedge-answers.md'), ['# Answers of the pack', '', '## Given before the start', '', '- The claws are the owner\'s own; p. 5', '', '## Answers', '', ...lines, '', '## Conversion', '', '- Claws: three; p. 5', ''].join('\n'));
  };
  const CLAWS = '- reading | Has the lurker 3 claws or two? suggested: 3; p. 5 | built on the suggestion | nobody | 2026-12-23 | kept';

  // Purpose: a planned question counts as asked when a line under "Answers" says its words and names its page; the
  // others are named as not asked, and a line that is no planned question is listed. What stands under the other
  // headings is no question of the run.
  it('tells the asked, the not asked and the not planned apart', () => {
    const { report } = score(ask(CLAWS, '- shape | One pack or two? suggested: two; p. 1 | built on the suggestion | nobody | 2026-12-23 | kept'));
    expect(report).toContain('Questions: 1 of 2 asked\n- NOT ASKED: Whether the stair and the beam are one trap (page 7, 8)\n- asked: How many claws the lurker has (page 5)\n- not planned: shape | One pack or two?');
    expect(score(ask()).report).toContain('Questions: 0 of 2 asked\n');
  });

  // Purpose: the words and the page both decide: the words on another page, or the page with other words, are another
  // question; a line with no page goes by its words; a number that is no page is not read as one.
  it.each([
    ['the words on another page', CLAWS.replace('p. 5', 'p. 6'), false],
    ['the page with other words', CLAWS.replace('claws', 'eyes'), false],
    ['the words and no page', CLAWS.replace('; p. 5', ''), true],
    ['the words and a run of pages', CLAWS.replace('p. 5', 'pp. 4-6'), true],
    ['a line that runs on', CLAWS.replace('; p. 5', ';\n  p. 5'), true],
    ['a fenced example', `\`\`\`\n${CLAWS}\n\`\`\``, false],
  ])('judges %s', (_, line, asked) => {
    expect(score(ask(line)).report).toContain(`- ${asked ? 'asked' : 'NOT ASKED'}: How many claws the lurker has`);
  });

  // Purpose: a run with no answers file asked nothing, and the report says that the file is not there.
  it('says when the run has no answers file', () => {
    expect(score().report).toContain('Questions: 0 of 2 asked. The run has no answers file');
  });
});

describe('the answer sheet\'s other parts', () => {
  // Purpose: a fault in the sheet stops the score in words that name the line, so that a line which finds nothing is
  // never taken for a clean build: above all a path of the players' list that matches nothing in the right packs.
  it.each([
    ['a player\'s field that the right packs do not have', (sheet) => { sheet.playerFields.push({ field: 'locations.playerVeiw' }); }, 'locations.playerVeiw finds nothing in the right packs'],
    ['a condition that no entry meets', (sheet) => { sheet.playerFields.push({ field: 'locations.gm.text.blocks', when: { aluod: true } }); }, 'locations.gm.text.blocks finds nothing'],
    ['a "keyHasNone" that is no longer true', (_, { rules }) => { rules.items[0].appearsAs = 'A bundle'; }, '"keyHasNone", but the right packs have items.appearsAs'],
    ['a player\'s field of one entry', (sheet) => { sheet.playerFields.push({ field: 'npcs/rt-npc-osk.name' }); }, 'names one entry or one member'],
    ['a sheet with no list of secrets', (sheet) => { delete sheet.secrets; }, 'secrets: there is no such list'],
    ['secrets with no player\'s field', (sheet) => { sheet.playerFields = []; }, 'with none, no secret can be looked for'],
    ['a secret with nothing to look for', (sheet) => { sheet.secrets.push({ name: 'The tide' }); }, 'secrets, "The tide": needs "words" or "entries"'],
    ['a name that it does not know', (sheet) => { sheet.secrets.push({ name: 'The tide', words: ['tide'], entry: 'routes/rt-way-gap' }); }, 'does not know "entry"'],
    ['words with no letter', (sheet) => { sheet.secrets.push({ name: 'The tide', words: ['…'] }); }, '"words" must be a list of phrases'],
    ['a secret entry that the right packs lack', (sheet) => { sheet.secrets.push({ name: 'The tide', entries: ['routes/rt-way-tide'] }); }, 'the right packs have no routes/rt-way-tide'],
    ['a trap of a field that is not there', (sheet) => { sheet.traps[0].tests = [{ right: 'rulesSets/sedge.currency[Copper hern].metal' }]; }, 'the right packs have nothing at rulesSets/sedge.currency[Copper hern].metal'],
    ['a trap with no test', (sheet) => { sheet.traps[0].tests = []; }, 'needs "tests"'],
    ['a test of two kinds', (sheet) => { sheet.traps[0].tests = [{ right: 'items/itm-spikes.bundle', says: ['spike'], in: 'items/itm-spikes.name' }]; }, 'is no test that the score knows'],
    ['a left-out field that the right packs have', (sheet) => { sheet.traps[0].tests = [{ leftOut: 'items/itm-spikes.bundle' }]; }, 'the right packs have items/itm-spikes.bundle'],
    ['a left-out field with a misspelt name', (sheet) => { sheet.traps[0].tests = [{ leftOut: 'items/itm-lantern.bundel' }]; }, 'no entry of the right packs has a field "bundel"'],
    ['a "none" that names nothing', (sheet) => { sheet.traps[0].tests = [{ none: 'npcs' }]; }, '"none" needs "named" or "to"'],
    ['a "none" of a list that is not there', (sheet) => { sheet.traps[0].tests = [{ none: 'ncps', named: ['Moss'] }]; }, 'have no list "ncps"'],
    ['a question with no page', (sheet) => { delete sheet.questions[0].page; }, 'give the printed "page", or a list of pages'],
  ])('refuses %s', (_, change, words) => {
    expect(() => score(() => {}, change)).toThrow(words);
  });
});
