// Tests for how the trial's score reads words (scripts/pack-trial-score-text.mjs; spec pack-creator-test-book, TB4
// step 3, #1935). The rules that even out a text live in the pack creation skill's Python text check; the first test
// holds the two together. Every text is invented.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { evenedOut, pagesOf } from './pack-trial-score-text.mjs';
import { pythonCommand } from './python-tests.mjs';

const SKILL_SCRIPTS = fileURLToPath(new URL('../.claude/skills/pack-creation/scripts', import.meta.url));

/** Texts that between them use every rule of the text check, each rule alone and beside another. */
const TEXTS = [
  'Bog lurker',
  '  The   lamp\tburns\n\nlow.  ',
  'The warden\u2019s lamp, \u2018lit\u2019, and \u201cno night shows\u201d',
  'Rooms 3\u20135 \u2014 all of them',
  'A pole of 8\u2032 and a rope',
  '\u25b6 The bell rings \u25b6 twice',
  'one\u00a0heron',
  'a lan\u00ad tern and a lan\u00adtern',
  'a lan-\ntern and an eel-trap and 2-in-8',
  'a- b- c- d',
  'the reed\u2013 cutter and the reed \u2013 cutter',
  'caf\u00e9- \u00e9tage, \u00c9TAGE, \u0141\u00f3d\u017a- \u0142 and 4- 5_- _6',
  'It waits\u2026 (and waits) \u2020',
  '',
];

describe('the words of a pack, evened out', () => {
  // Purpose: the score and the skill's text check even a text out in the same way, rule by rule, so that the score
  // never calls a text wrong that the skill was told is right; when one side changes alone, this fails.
  it("gives what the skill's Python text check gives", () => {
    const code = 'import json, sys; sys.path.insert(0, sys.argv[1]); from text_fidelity import norm; print(json.dumps([norm(t) for t in json.load(sys.stdin)]))';
    const { command, args } = pythonCommand();
    const python = spawnSync(command, [...args, '-c', code, SKILL_SCRIPTS], { input: JSON.stringify(TEXTS).replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`), encoding: 'utf8' });
    expect(python.stderr).toBe('');
    expect(TEXTS.map(evenedOut)).toEqual(JSON.parse(python.stdout));
  });

  // Purpose: the rules do something: a line-end hyphen, curly quotes and capitals do not make two texts differ, and a
  // changed word does.
  it('makes two copies of one printed text the same, and keeps a changed word apart', () => {
    expect(evenedOut('The War\u00adden\u2019s  lan-\ntern')).toBe("the warden's lantern");
    expect(evenedOut('no light shows')).not.toBe(evenedOut('no night shows'));
  });
});

describe('the pages a source names', () => {
  // Purpose: a page reference is read by its numbers, however the pack words it, and a range holds its inner pages.
  it.each([
    ['p. 4', [4]],
    ['Mire Rules, page 4', [4]],
    ['pp. 4\u20136', [4, 5, 6]],
    [['p. 12', 'p. 5'], [5, 12]],
    ['the back cover', []],
    [undefined, []],
  ])('reads %j', (source, pages) => {
    expect(pagesOf(source)).toEqual(pages);
  });
});
