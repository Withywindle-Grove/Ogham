// npm run pack:check on an ability's `roll` (plf-5 to plf-7, ticket #251; seam 2 of docs/specs/player-feedback.md): the
// error for a malformed roll, the three notes, and a note leaving the exit code as it was. Every name is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { abilityRollErrors, abilityRollNotes } from './pack-ability-rolls.mjs';
import { formatNotes } from './pack-format.mjs';

/** The check as its two callers read it: the errors (check-pack.mjs) and the notes (pack-format.mjs). */
const abilityRollCheck = (file) => ({ errors: abilityRollErrors(file), notes: abilityRollNotes(file) });

const FIXTURE = 'scripts/fixtures/ability-rolls.fixture.json';
/** The clean fixture pack, a fresh copy each time, for a test to change. */
const fixture = () => JSON.parse(readFileSync(FIXTURE, 'utf8'));

/** Runs npm run pack:check on a pack as the command does; its output and exit code; the file removed. */
const run = (file) => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-ability-rolls-'));
  const path = join(dir, 'ability-rolls.pack.json');
  writeFileSync(path, JSON.stringify(file));
  const out = spawnSync('node', ['scripts/check-pack.mjs', path], { encoding: 'utf8' });
  rmSync(dir, { recursive: true, force: true });
  return { out: out.stdout, code: out.status };
};

describe("pack:check on an ability's roll (plf-6)", () => {
  // Purpose: good rolls on a class's, a kindred's and a trait-list entry's abilities, with words that agree, pass
  // with nothing said, from the command line too.
  it('says nothing about good rolls', () => {
    expect(abilityRollCheck(fixture())).toEqual({ errors: [], notes: [] });
    const { out, code } = run(fixture());
    expect(code).toBe(0);
    expect(out).not.toMatch(/abilities "|: roll:|its words name|fill\.best/);
  });

  // Purpose: each malformed roll is an error that names the pack's entry and the ability, on all three kinds.
  it('refuses each malformed roll, naming the entry and the ability', () => {
    const pack = fixture();
    pack.classes[0].abilities[1].roll = { die: 'd8', target: 3 };
    pack.classes[0].abilities[0].roll = { die: '%', target: 101 };
    pack.races[0].abilities[0].roll = { die: 'd6', target: 0 };
    pack.races[0].abilities[1].roll = { die: 'd6', target: 5, rollMode: 'over' };
    pack.races[0].abilities[2].roll = '2-in-6';
    pack.traitLists[0].entries[0].abilities[0].roll = { die: 'd6', target: 1.5 };
    expect(abilityRollCheck(pack).errors).toEqual([
      'classes: "lantern-warden": abilities "Lantern oath": roll: target 101 should be a whole number from 1 to 100.',
      'classes: "lantern-warden": abilities "Ward of light": roll: die "d8" should be "d6" or "%".',
      'races: "marsh-born": abilities "Water sense": roll: target 0 should be a whole number from 1 to 6.',
      'races: "marsh-born": abilities "Bog footing": roll: rollMode "over" should be "x-in-6" or "equal-or-over".',
      'races: "marsh-born": abilities "Marsh sight": roll: should be { "die": "d6" | "%", "target": <a whole number>, "rollMode"?: "x-in-6" | "equal-or-over", "when"?: "<the situation>" }.',
      'traitLists: "heron-signs", "grey-heron": abilities "Still water": roll: target 1.5 should be a whole number from 1 to 6.',
    ]);
  });

  // Purpose: a roll that holds in one situation (#2555) passes with nothing said; one whose situation has no words is an
  // error, so a chance is never shown as always true by mistake.
  it('takes a situation in words, and refuses one with no words', () => {
    const pack = fixture();
    pack.races[0].abilities[0].roll.when = 'in a flooded cellar';
    expect(abilityRollCheck(pack)).toEqual({ errors: [], notes: [] });
    expect(run(pack).code).toBe(0);
    pack.races[0].abilities[0].roll.when = ' ';
    expect(abilityRollCheck(pack).errors).toEqual(['races: "marsh-born": abilities "Water sense": roll: when " " should be the situation in words ("wading"); leave it out for a chance that always holds.']);
    expect(run(pack).code).toBe(1);
  });

  // Purpose: from the command line, each malformed roll alone makes the check fail (exit 1) and is printed.
  it('exits 1 on each malformed roll', () => {
    const cases = [
      [(p) => (p.classes[0].abilities[1].roll = { die: 'd20', target: 3 }), 'abilities "Ward of light": roll: die "d20"'],
      [(p) => (p.races[0].abilities[0].roll = { die: 'd6', target: 7 }), 'abilities "Water sense": roll: target 7'],
      [(p) => (p.races[0].abilities[1].roll.rollMode = 'under'), 'abilities "Bog footing": roll: rollMode "under"'],
      [(p) => (p.traitLists[0].entries[0].abilities[0].roll = 2), '"grey-heron": abilities "Still water": roll: should be'],
    ];
    for (const [change, said] of cases) {
      const pack = fixture();
      change(pack);
      const { out, code } = run(pack);
      expect(code).toBe(1);
      expect(out).toContain(said);
    }
  });

  // Purpose: an ability whose words name a chance ("N-in-6", "N %", "N+ on dN") and carry no roll is noted, the
  // entry and the ability named; the note leaves the exit code at 0. That list is the audit.
  it('notes words that name a chance with no roll, exit 0', () => {
    const pack = fixture();
    delete pack.races[0].abilities[0].roll;
    delete pack.races[0].abilities[1].roll;
    delete pack.classes[0].abilities[0].roll;
    delete pack.traitLists[0].entries[0].abilities[0].roll;
    const notes = abilityRollCheck(pack).notes;
    expect(notes).toEqual([
      'classes: "lantern-warden": abilities "Lantern oath": its words name a chance ("35 %") and it has no roll, so its row shows none (07, classes\' abilities: roll; a chance that grows by level stays in the words).',
      'races: "marsh-born": abilities "Water sense": its words name a chance ("2-in-6") and it has no roll, so its row shows none (07, classes\' abilities: roll; a chance that grows by level stays in the words).',
      'races: "marsh-born": abilities "Bog footing": its words name a chance ("5+ on d6") and it has no roll, so its row shows none (07, classes\' abilities: roll; a chance that grows by level stays in the words).',
      'traitLists: "heron-signs", "grey-heron": abilities "Still water": its words name a chance ("1-in-6") and it has no roll, so its row shows none (07, classes\' abilities: roll; a chance that grows by level stays in the words).',
    ]);
    expect(formatNotes(pack)).toEqual(expect.arrayContaining(notes));
    const { out, code } = run(pack);
    expect(code).toBe(0);
    expect(out).toContain('abilities "Water sense": its words name a chance ("2-in-6") and it has no roll');
  });

  // Purpose: "roll", "chance" or "save" alone raise no note, nor does a bonus written as a percentage ("+10 %").
  it('raises no note for roll, chance or save alone', () => {
    const pack = fixture();
    pack.classes[0].abilities.push({ name: 'Quick wick', note: 'Roll again on a chance of fire; earns +10 % more lamp oil. Save or lose it.' });
    pack.races[0].abilities[2].blurb = 'A good chance to roll a save.';
    expect(abilityRollCheck(pack).notes).toEqual([]);
  });

  // Purpose: words that name one chance and a roll that gives another are noted (finding 1), exit 0; the same chance
  // written another way ("1-in-6" and "6+ on d6") agrees.
  it('notes words and roll that disagree, exit 0', () => {
    const pack = fixture();
    pack.races[0].abilities[0].roll = { die: 'd6', target: 3 };
    pack.classes[0].abilities[0].roll = { die: '%', target: 30 };
    pack.traitLists[0].entries[0].abilities[0].roll = { die: 'd6', target: 6, rollMode: 'equal-or-over' };
    const notes = abilityRollCheck(pack).notes;
    expect(notes).toEqual([
      'classes: "lantern-warden": abilities "Lantern oath": its words name "35 %" and its roll gives 30 %; make them agree (or leave a chance that grows by level in the words alone).',
      'races: "marsh-born": abilities "Water sense": its words name "2-in-6" and its roll gives 3-in-6; make them agree (or leave a chance that grows by level in the words alone).',
    ]);
    const { out, code } = run(pack);
    expect(code).toBe(0);
    expect(out).toContain('its words name "2-in-6" and its roll gives 3-in-6');
  });

  // Purpose: a class skill named in an everyone's skill's fill.best whose value can't be compared is noted, with the
  // level, so the Pack Creator knows why both rows still show (plf-2); one written as a chance is not; exit 0.
  it('notes a fill.best class skill whose value cannot be compared, exit 0', () => {
    const pack = fixture();
    pack.classes[0].skills.byLevel = [{ level: 1, 'keen-ear': 'keen' }, { level: 3, 'keen-ear': '2-in-6' }, { level: 5, 'keen-ear': 'very keen' }];
    const note = 'classes: "lantern-warden": skills "keen-ear" (Keen ear), which rulesSets "fen-rules" skill "listening" (Listening) takes through fill.best: its value at levels 1 and 5 ("keen", "very keen") can\'t be compared with Listening\'s chance, so both rows show there (plf-2).';
    expect(abilityRollCheck(pack).notes).toEqual([note]);
    const { out, code } = run(pack);
    expect(code).toBe(0);
    expect(out).toContain('skills "keen-ear" (Keen ear), which rulesSets "fen-rules" skill "listening"');
  });

  // Purpose: a skill to which its class gives its own die (`skills.dice`) is compared on that die, as the app does: "2" on
  // a d6 in a percentage class is a chance, and a note would be false. Without its own die the same "2" is noted.
  it("reads a class skill's own die before the class's", () => {
    const pack = fixture();
    const own = { ...pack.classes[0].skills, die: '%', byLevel: [{ level: 1, 'keen-ear': 2 }] };
    pack.classes[0].skills = { ...own, dice: { 'keen-ear': 'd6' } };
    expect(abilityRollCheck(pack).notes).toEqual([]);
    pack.classes[0].skills = own;
    expect(abilityRollCheck(pack).notes).toEqual([expect.stringContaining('its value at level 1 (2) can\'t be compared')]);
  });

  // Purpose: a pack without the field reads as before: the existing fixtures get no line from these checks.
  it('leaves the existing fixtures as they were', () => {
    for (const name of ['g07-format', 'm5b-creation', 'm7-format', 'options-gates', 'creation-full']) {
      expect(abilityRollCheck(JSON.parse(readFileSync(`scripts/fixtures/${name}.fixture.json`, 'utf8')))).toEqual({ errors: [], notes: [] });
    }
  });
});
