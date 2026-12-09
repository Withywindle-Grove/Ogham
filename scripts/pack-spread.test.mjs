// Tests for the pack checker's spread fields (FX2-10, #751; fx2-19, fx2-23; scripts/pack-spread.mjs, seam 3): a class's
// and a kindred's `spread` and `afterLevel`, a passing and a failing invented fixture each. Every name is made up.
import { describe, expect, it } from 'vitest';
import { formatNotes } from './pack-format.mjs';
import { ruleTextErrors, ruleTextNotes } from './pack-rule-text.mjs';
import { spreadNotes } from './pack-spread.mjs';

const spread = { blocks: [{ lead: 'Requirement', text: 'None.' }, { h: 'Keeping the lamps' }, { p: 'A lantern warden tends the lamps of the fen road.' }, { source: 'p. 18' }] };
const afterLevel = [
  { level: 5, text: 'The warden lights a lamp with a word.' },
  { level: 9, text: { blocks: [{ p: 'The warden may build a lamp house.' }] } },
];
const warden = (more = {}) => ({ id: 'lantern-warden', name: 'Lantern Warden', ...more });
const reedFolk = (more = {}) => ({ id: 'reed-folk', name: 'Reed folk', ...more });

describe('the spread field', () => {
  // Purpose: a class's and a kindred's spread written in blocks as 07 says passes with no error and no note.
  it('passes a spread in blocks, on a class and a kindred', () => {
    const pack = { classes: [warden({ spread })], races: [reedFolk({ spread })] };
    expect(ruleTextErrors(pack)).toEqual([]);
    expect(ruleTextNotes(pack)).toEqual([]);
    expect(spreadNotes(pack)).toEqual([]);
  });

  // Purpose: a spread goes through the rule text checks: a block the reader can't use is an error, an empty one a note.
  it('fails a spread the rule text reader cannot use', () => {
    const pack = { classes: [warden({ spread: { blocks: [{ p: 'Fine.' }, { lead: 'Requirement' }] } })], races: [reedFolk({ spread: { blocks: [] } })] };
    expect(ruleTextErrors(pack)).toEqual(['classes[0].spread: block 2 (lead "Requirement") has no text; left out.']);
    expect(ruleTextNotes(pack)).toEqual(['races[0].spread: has no blocks; the app shows nothing. Leave the text out, or give it blocks.']);
  });

  // Purpose: a spread that holds an "After reaching level N" heading while afterLevel is also given is noted (the app
  // adds that heading itself); the same heading with no afterLevel is not.
  it('notes an after-level heading in the spread when afterLevel is also given', () => {
    const twice = { blocks: [{ p: 'Lamps.' }, { box: [{ h: 'After Reaching Level 5' }, { p: 'A word.' }] }] };
    expect(spreadNotes({ classes: [warden({ spread: twice, afterLevel })] })).toEqual([
      'classes[0].spread holds the heading "After Reaching Level 5" while afterLevel is also given; the app adds that heading itself, so leave the after-level text out of the spread.',
    ]);
    expect(spreadNotes({ classes: [warden({ spread: twice })] })).toEqual([]);
  });
});

describe('the after-level field', () => {
  // Purpose: after-level entries with whole levels of 1 or more and words or blocks pass with no error and no note.
  it('passes after-level text in words and in blocks', () => {
    const pack = { classes: [warden({ spread, afterLevel })], races: [reedFolk({ spread, afterLevel: [{ level: 1, text: 'Reed folk wade without a check.' }] })] };
    expect(ruleTextErrors(pack)).toEqual([]);
    expect(ruleTextNotes(pack)).toEqual([]);
    expect(spreadNotes(pack)).toEqual([]);
  });

  // Purpose: the checker notes a level that is not a whole number of 1 or more, two entries of one level, an entry with
  // no text, an entry that isn't an object, and an afterLevel that isn't a list; a text in bad blocks is an error.
  it('notes bad levels, a level given twice, and a malformed list', () => {
    const pack = {
      classes: [
        warden({
          spread,
          afterLevel: [{ level: 0, text: 'Zero.' }, { level: 2.5, text: 'Half.' }, { level: '3', text: 'Words.' }, { text: 'No level.' }, { level: 5, text: 'Once.' }, { level: 5, text: 'Twice.' }, { level: 6 }, 'odd', { level: 7, text: { blocks: [{ list: 'not a list' }] } }],
        }),
      ],
      races: [reedFolk({ spread, afterLevel: { 5: 'Words.' } })],
    };
    const notes = [
      "classes[0].afterLevel[0]: level 0 isn't a whole number of 1 or more; the app leaves the entry out.",
      "classes[0].afterLevel[1]: level 2.5 isn't a whole number of 1 or more; the app leaves the entry out.",
      'classes[0].afterLevel[2]: level "3" isn\'t a whole number of 1 or more; the app leaves the entry out.',
      'classes[0].afterLevel[3] has no level; the app leaves the entry out.',
      'classes[0].afterLevel[5]: level 5 is given twice (also classes[0].afterLevel[4]); the pages show both, one after the other.',
      'classes[0].afterLevel[6] has no text; the app leaves the entry out.',
      'classes[0].afterLevel[7] should be { "level", "text" }; the app reads none of that entry.',
      'races[0].afterLevel should be a list of { "level", "text" }; the app reads none of it.',
    ];
    expect(spreadNotes(pack)).toEqual(notes);
    expect(formatNotes(pack)).toEqual(expect.arrayContaining(notes));
    expect(ruleTextErrors(pack)).toEqual(['classes[0].afterLevel[8].text: block 1 (list) should be a list of words; left out.']);
  });
});
