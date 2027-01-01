// The pack checker on a light type's `rule` (#2463). Invented packs only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { formatNotes } from './pack-format.mjs';
import { lightRuleFields, lightRuleNotes } from './pack-light-rules.mjs';
import { ruleTextErrors, ruleTextNotes } from './pack-rule-text.mjs';

const pack = (rule) => ({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'fen', name: 'Fen Rules', version: '1', kind: 'setting' }, lightTypes: [{ id: 'reed-lamp', name: 'Reed lamp', duration: 6, unit: 'turn', ...(rule === undefined ? {} : { rule }) }] });
const GOOD = { text: { blocks: [{ lead: 'Wick', text: 'Trim it [[mark:b|each dawn]].' }, { list: ['It floats.'] }] }, source: 'p. 12' };

describe('a light type’s rule in the pack checker', () => {
  // Purpose: a good rule, in blocks or in plain words, and a light with none give no error and no note.
  it('takes a good rule', () => {
    for (const rule of [GOOD, { text: 'Trim it each dawn.' }, undefined]) {
      expect([lightRuleNotes(pack(rule)), ruleTextErrors(pack(rule)), ruleTextNotes(pack(rule))]).toEqual([[], [], []]);
    }
    expect(lightRuleFields(pack(GOOD)).map(([path]) => path)).toEqual(['lightTypes[0].rule.text']);
  });

  // Purpose: a block the app leaves out is an error with its place, as in any other rule text.
  it('names a block the app can’t read as an error', () => {
    expect(ruleTextErrors(pack({ text: { blocks: [{ lead: 'Wick' }] } }))).toEqual([expect.stringMatching(/^lightTypes\[0\]\.rule\.text: block 1 \(lead "Wick"\) has no text/)]);
  });

  // Purpose: a shape the app reads past is a note, which the whole format check says too.
  it('notes a rule of another shape', () => {
    expect(lightRuleNotes(pack('Trim it.'))).toEqual([expect.stringMatching(/^lightTypes\[0\]\.rule should be \{ "text", "source"\? \}/)]);
    expect(lightRuleNotes(pack({ source: 'p. 12' }))).toEqual([expect.stringMatching(/has no text/)]);
    expect(lightRuleNotes(pack({ text: 'Trim it.', source: 12 }))).toEqual([expect.stringMatching(/source should be the page in words/)]);
    expect(formatNotes(pack('Trim it.')).join('\n')).toContain('lightTypes[0].rule should be');
  });
});
