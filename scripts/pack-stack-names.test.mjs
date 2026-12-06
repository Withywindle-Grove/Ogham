// Tests for the stack's checks on names a pack gives into a pack it requires (scripts/pack-stack-names.mjs; spec
// zine-rebuild, ticket #587): a byOption naming a required pack's option (ZS-T3), a choice's requires (ZS-T4), a patch's
// list member (ZS-T1). Two invented packs, a setting and a supplement that requires it; every name is made up.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { choiceRequiresNotes, crossOptionNotes, listMemberNotes } from './pack-stack-names.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const KINDS = { options: 'option', classes: 'class', races: 'race', items: 'item' };
/** A pack as the checker hands it on: its name, its entries as the reader gives them, its file. */
const packOf = (file) => ({
  name: file.meta.name,
  file,
  entries: Object.entries(KINDS).flatMap(([part, kind]) => (file[part] ?? []).map((data) => ({ kind, packEntryId: data.id, name: data.name, data }))),
});
const SETTING = {
  meta: { id: 'fen-rules', name: 'Invented fen rules', version: '1.0.0', kind: 'setting' },
  format: 'tabletop-pack',
  formatVersion: 2,
  options: [
    { id: 'lift-kindred-limits', name: 'Lift kindred limits', default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] },
    { id: 'reroll-low-hp', name: 'Reroll low hit points', default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] },
  ],
  classes: [{ id: 'fen-warden', name: 'Fen warden', abilities: [{ id: 'read-script', name: 'Read old script', text: 'Reads old marks.' }, { name: 'Wade', text: 'Wades the mire.' }] }],
};
const supplement = (extra) => ({
  meta: { id: 'mire-notes', name: 'Invented mire notes', version: '0.1.0', kind: 'homebrew', requires: [{ packId: 'fen-rules' }] },
  format: 'tabletop-pack',
  formatVersion: 2,
  ...extra,
});
const stack = (extra) => [packOf(SETTING), packOf(supplement(extra))];

describe("a byOption naming a required pack's option (ZS-T3)", () => {
  // Purpose: a supplement's byOption key "<pack id>:<option id>=<choice>" that names a required pack's option and choice
  // passes; one naming an unknown option or choice, a pack it doesn't require, or a pack not in the stack is noted.
  it('resolves a known option and choice, and notes an unknown pack, option or choice', () => {
    const race = (byOption) => ({ races: [{ id: 'reed-kin', name: 'Reed kin', byOption }] });
    expect(crossOptionNotes(stack(race({ 'fen-rules:lift-kindred-limits=on': { classMaxLevels: {} } })))).toEqual([]);
    expect(crossOptionNotes(stack(race({ 'fen-rules:lift-kin-limits=on': {} })))).toEqual([
      'Invented mire notes, races: "reed-kin": byOption "fen-rules:lift-kin-limits=on" names option "lift-kin-limits", which Invented fen rules doesn\'t have.',
    ]);
    expect(crossOptionNotes(stack(race({ 'fen-rules:lift-kindred-limits=half': {} })))).toEqual([
      'Invented mire notes, races: "reed-kin": byOption "fen-rules:lift-kindred-limits=half" names choice "half", which isn\'t one of option "lift-kindred-limits"\'s choices in Invented fen rules (on, off).',
    ]);
    expect(crossOptionNotes(stack(race({ 'bog-rules:lift-kindred-limits=on': {} })))).toEqual([
      'Invented mire notes, races: "reed-kin": byOption "bog-rules:lift-kindred-limits=on" names pack "bog-rules", which Invented mire notes doesn\'t require; a byOption reaches only a required pack\'s options (ZS-T3).',
    ]);
    expect(crossOptionNotes([packOf(supplement(race({ 'fen-rules:lift-kindred-limits=on': {} })))])).toEqual([
      'Invented mire notes, races: "reed-kin": byOption "fen-rules:lift-kindred-limits=on" names pack "fen-rules", which isn\'t in this stack, so its option can\'t be checked; name its file too.',
    ]);
  });

  // Purpose: a patch's byOption is read the same way, and a key of the pack's own options is left to the option gate
  // checks (no note here).
  it("reads a patch's byOption too, and passes over a key of the pack's own options", () => {
    const patches = [{ byOption: 'fen-rules:reroll-low-hp=sometimes', match: { kind: 'class', ids: ['fen-warden'] }, change: { hitDie: 'd8' } }];
    expect(crossOptionNotes(stack({ patches }))).toEqual([
      'Invented mire notes, patches #1: byOption "fen-rules:reroll-low-hp=sometimes" names choice "sometimes", which isn\'t one of option "reroll-low-hp"\'s choices in Invented fen rules (on, off).',
    ]);
    expect(crossOptionNotes(stack({ classes: [{ id: 'reed-warden', name: 'Reed warden', byOption: { 'own-rule=on': {} } }] }))).toEqual([]);
  });
});

describe("a choice's requires (ZS-T4)", () => {
  // Purpose: a choice whose requires names a known option's choice (its own pack's or a required pack's) passes; one
  // naming no option, no such choice, or written in another shape is noted.
  it('passes a known choice and notes one that names no choice', () => {
    const option = (requires) => ({ options: [{ id: 'draining', name: 'Draining wounds', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On', requires }] }] });
    expect(choiceRequiresNotes(stack(option({ 'reroll-low-hp': 'on' })))).toEqual([]);
    expect(choiceRequiresNotes(stack(option({ 'reroll-low-hp': ['on', 'off'], draining: 'off' })))).toEqual([]);
    expect(choiceRequiresNotes(stack(option({ 'reroll-low-hp': 'twice' })))).toEqual([
      'Invented mire notes, options: "draining": choice "on": requires names choice "twice", which isn\'t one of option "reroll-low-hp"\'s choices (on, off).',
    ]);
    expect(choiceRequiresNotes(stack(option({ 'reroll-high-hp': 'on' })))).toEqual([
      'Invented mire notes, options: "draining": choice "on": requires names option "reroll-high-hp", which no pack of this stack has.',
    ]);
    expect(choiceRequiresNotes(stack(option('reroll-low-hp=on')))).toEqual([
      'Invented mire notes, options: "draining": choice "on": requires should be { "<option id>": "<choice id>" } or { "<option id>": ["<choice id>", …] }, as an option\'s (ZS-T4).',
    ]);
  });
});

describe("a patch's list member in the required pack (ZS-T1)", () => {
  // Purpose: a patch path naming a list member by id or by name that the matched entry in the required pack has passes;
  // one whose member, or whose list, isn't there is named with the entry and the pack that holds it.
  it('passes a member that is there and names one that matches nothing', () => {
    const patch = (change) => ({ patches: [{ byOption: 'fen-rules:reroll-low-hp=on', match: { kind: 'class', ids: ['fen-warden'] }, change }] });
    expect(listMemberNotes(stack(patch({ 'abilities[id=read-script].level': 2, 'abilities[name=Wade].text': 'Wades deep water.' })))).toEqual([]);
    expect(listMemberNotes(stack(patch({ 'abilities[id=read-runes].level': 2 })))).toEqual([
      'Invented mire notes: patches #1: change "abilities[id=read-runes].level": class "fen-warden" in Invented fen rules: "abilities" has no member with id "read-runes", so the patch changes nothing there (ZS-T1).',
    ]);
    expect(listMemberNotes(stack(patch({ 'abilities[name=Swim].text': 'x' })))).toEqual([
      'Invented mire notes: patches #1: change "abilities[name=Swim].text": class "fen-warden" in Invented fen rules: "abilities" has no member with name "Swim", so the patch changes nothing there (ZS-T1).',
    ]);
    expect(listMemberNotes(stack(patch({ 'perks[id=bane].level': 1 })))).toEqual([
      'Invented mire notes: patches #1: change "perks[id=bane].level": class "fen-warden" in Invented fen rules: no list "perks", so the patch changes nothing there (ZS-T1).',
    ]);
    // An append, a plain path and a malformed bracket aren't this check's.
    expect(listMemberNotes(stack(patch({ usableBy: { append: 'reed-warden' }, hitDie: 'd8', 'abilities[rank=1].note': 'x' })))).toEqual([]);
  });

  // Purpose: a remove naming a member the list lacks (by id, name or value), or a list the entry lacks, is named too:
  // the app doesn't make that change (cl-3, #607); one whose members are all there passes.
  it("names a remove's member that matches nothing", () => {
    const patch = (change) => ({ patches: [{ byOption: 'fen-rules:reroll-low-hp=on', match: { kind: 'class', ids: ['fen-warden'] }, change }] });
    expect(listMemberNotes(stack(patch({ abilities: { remove: ['read-script', 'Wade'] } })))).toEqual([]);
    expect(listMemberNotes(stack(patch({ abilities: { remove: ['read-script', 'Swim'] } })))).toEqual([
      'Invented mire notes: patches #1: change "abilities": class "fen-warden" in Invented fen rules: "abilities" has no member "Swim", so the patch changes nothing there (ZS-T1).',
    ]);
    expect(listMemberNotes(stack(patch({ perks: { remove: 'bane' } })))).toEqual([
      'Invented mire notes: patches #1: change "perks": class "fen-warden" in Invented fen rules: no list "perks", so the patch changes nothing there (ZS-T1).',
    ]);
  });
});

describe('pack:check --stack prints the checks', () => {
  // Purpose: the command prints each new check under its own heading, and the library check no longer calls a
  // required pack's option "not in any of these packs".
  it('prints the notes and leaves out the false library note', () => {
    const dir = mkdtempSync(join(tmpdir(), 'stack-names-'));
    const extra = {
      races: [{ id: 'reed-kin', name: 'Reed kin', byOption: { 'fen-rules:lift-kin-limits=on': {} } }],
      classes: [{ id: 'reed-warden', name: 'Reed warden', byOption: { 'fen-rules:lift-kindred-limits=on': {} } }],
      options: [{ id: 'draining', name: 'Draining wounds', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On', requires: { 'reroll-low-hp': 'twice' } }] }],
      patches: [{ byOption: 'fen-rules:reroll-low-hp=on', match: { kind: 'class', ids: ['fen-warden'] }, change: { 'abilities[id=read-runes].level': 2 } }],
    };
    writeFileSync(join(dir, '1-fen.pack.json'), JSON.stringify(SETTING));
    writeFileSync(join(dir, '2-mire.pack.json'), JSON.stringify(supplement(extra)));
    const out = spawnSync(process.execPath, [join(CHECKOUT, 'scripts', 'check-pack.mjs'), '--stack', dir], { cwd: CHECKOUT, encoding: 'utf8' });
    expect(out.stdout).toContain("byOption naming a required pack's option that finds nothing (1):");
    expect(out.stdout).toContain('names option "lift-kin-limits", which Invented fen rules doesn\'t have.');
    expect(out.stdout).toContain("A choice's requires that names no choice (1):");
    expect(out.stdout).toContain('Patch list members that match nothing (1):');
    expect(out.stdout).not.toMatch(/fen-rules:[^"]*" names (an )?option.*isn't in any of these packs/);
  });
});
