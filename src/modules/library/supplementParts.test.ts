import { describe, expect, it } from 'vitest';
import { readPackJson } from './packFile.ts';
import { entriesInPlay, optionGate } from './optionGate.ts';
import optionsGatesFixture from '../../../scripts/fixtures/options-gates.fixture.json?raw';

// Invented content only (hard rule 2). The supplement is "the zine" (`zine-compendium`), as in the spec.

describe('a pack without parts', () => {
  // Purpose: a pack written before parts existed reads exactly as it did before this ticket (sp-8: "a pack without
  // parts reads as today"); the snapshot was taken from the reader as it was, before parts were added.
  it('reads exactly as today', () => {
    const read = readPackJson(optionsGatesFixture);
    expect(read).toMatchSnapshot();
  });
});

const zine = (extra: Record<string, unknown> = {}, meta: Record<string, unknown> = {}) =>
  JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { id: 'zine-compendium', name: 'The zine', kind: 'homebrew', ...meta },
    parts: [
      { id: 'tiring-casting', name: 'Tiring casting', kind: 'rules', blurb: 'Casting wears you out.' },
      { id: 'mire-beasts', name: 'Beasts of the mire', kind: 'toolkit', group: 'bestiary', notes: 'Six creatures.', source: 'Issue 3' },
      { id: 'drowned-chapel', name: 'The drowned chapel', kind: 'adventure' },
    ],
    options: [{ id: 'tiring', name: 'Tiring casting', part: 'tiring-casting', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] }],
    statBlocks: [{ id: 'bog-lurker', name: 'Bog lurker', part: 'mire-beasts' }],
    items: [
      { id: 'chapel-bell', name: 'Chapel bell', part: 'drowned-chapel' },
      { id: 'reed-charm', name: 'Reed charm', part: 'tiring-casting' },
    ],
    ...extra,
  });

const readOk = (text: string) => {
  const read = readPackJson(text);
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

describe('a pack with parts', () => {
  // Purpose: a pack's top-level parts list reads into a list of parts, each with its id, name, kind, group, blurb,
  // notes and source, and is not reported as an unknown part of the file (sp-8).
  it('reads its parts', () => {
    const pack = readOk(zine());
    expect(pack.parts).toEqual([
      { id: 'tiring-casting', name: 'Tiring casting', kind: 'rules', blurb: 'Casting wears you out.' },
      { id: 'mire-beasts', name: 'Beasts of the mire', kind: 'toolkit', group: 'bestiary', notes: 'Six creatures.', source: 'Issue 3' },
      { id: 'drowned-chapel', name: 'The drowned chapel', kind: 'adventure' },
    ]);
    expect(pack.warnings).toEqual([]);
  });

  // Purpose: every entry keeps the part it names, so the gate and spec C know which article it came from (sp-8).
  it('keeps each entry\'s part', () => {
    const pack = readOk(zine());
    expect(pack.entries.map((e) => [e.packEntryId, e.data.part])).toEqual([
      ['tiring', 'tiring-casting'],
      ['bog-lurker', 'mire-beasts'],
      ['chapel-bell', 'drowned-chapel'],
      ['reed-charm', 'tiring-casting'],
    ]);
  });

  // Purpose: the setting a supplement was written for and its credits are read into the pack's meta, and kept with the
  // rest of the meta so they are stored and exported (sp-9, F14).
  it('reads meta.prefers and meta.credits', () => {
    const pack = readOk(zine({}, { prefers: 'river-rules', credits: 'Written by the zine\'s readers.' }));
    expect(pack.meta.prefers).toBe('river-rules');
    expect(pack.meta.credits).toBe("Written by the zine's readers.");
    expect(pack.meta.extra).toMatchObject({ prefers: 'river-rules', credits: "Written by the zine's readers." });
  });
});

describe('the notes on parts', () => {
  const notesOf = (extra: Record<string, unknown> = {}, meta: Record<string, unknown> = {}) => readOk(zine(extra, meta)).warnings;

  // Purpose: a part no entry names is noted, as it would show an empty switch.
  it('notes a part no entry names', () => {
    const notes = notesOf({ parts: [{ id: 'mire-beasts', name: 'Beasts of the mire', kind: 'toolkit' }, { id: 'empty-article', name: 'Empty article', kind: 'toolkit' }] });
    expect(notes.filter((n) => n.includes('Empty article'))).toEqual(['parts: "Empty article" is named by no entry, so it holds nothing.']);
  });

  // Purpose: when a pack has parts, an entry naming none (or one the list doesn't have) is noted, so nothing is left
  // outside every article by mistake.
  it('notes an entry naming no part, or an unknown one', () => {
    const notes = notesOf({ tables: [{ id: 'mire-weather', name: 'Mire weather' }, { id: 'fog', name: 'Fog', part: 'no-such-part' }] });
    expect(notes).toContain('tables: "Mire weather" names no part, though this pack has parts. Give it "part".');
    expect(notes).toContain('tables: "Fog" names the part "no-such-part", which isn\'t in this pack\'s parts.');
  });

  // Purpose (#304 ruled "B", 2026-11-30): an adventure's own rule starts "on" with its adventure; one with no "on"
  // choice keeps its default, and the checker says so. One with an "on" choice gets no such note.
  it('notes an adventure rule with no "on" choice', () => {
    const notes = notesOf({
      options: [
        { id: 'beast-rule', name: 'Beast rule', part: 'mire-beasts', choices: [{ id: 'on' }] },
        { id: 'chapel-rule', name: 'Chapel rule', part: 'drowned-chapel', choices: [{ id: 'on' }, { id: 'off' }] },
        { id: 'chapel-tide', name: 'Chapel tide', part: 'drowned-chapel', default: 'low', choices: [{ id: 'low' }, { id: 'mid' }, { id: 'high' }] },
      ],
    });
    expect(notes.filter((n) => n.includes('no "on" choice'))).toEqual([
      'options: "Chapel tide" is an adventure\'s own rule in "The drowned chapel" but has no "on" choice, so it stays at its default when the adventure is switched on. Give it an "on" choice to start it with the adventure.',
    ]);
  });

  // Purpose: a part of a kind the format doesn't know is noted and read as rules, so its entries are never gated by it.
  it('notes an unknown kind and reads the part as rules', () => {
    const pack = readOk(zine({ parts: [{ id: 'mire-beasts', name: 'Beasts of the mire', kind: 'bestiary' }] }));
    expect(pack.parts?.[0]?.kind).toBe('rules');
    expect(pack.warnings).toContain('parts: "Beasts of the mire" has kind "bestiary"; the kinds are rules, toolkit and adventure. It is read as rules.');
  });

  // Purpose: a toolkit part holds no rules of its own, and an adventure part's options are its own rules only when they
  // stand alone (sp-13): an option there that extends another option is noted.
  it('notes options a toolkit or adventure part holds that are not its own rules', () => {
    const notes = notesOf({
      options: [
        { id: 'beast-rule', name: 'Beast rule', part: 'mire-beasts', choices: [{ id: 'on' }] },
        { id: 'chapel-rule', name: 'Chapel rule', part: 'drowned-chapel', choices: [{ id: 'on' }] },
        { id: 'chapel-casting', name: 'Chapel casting', part: 'drowned-chapel', extends: 'tiring', choices: [{ id: 'chapel' }] },
      ],
    });
    expect(notes).toContain('options: "Beast rule" is in "Beasts of the mire", a toolkit part, which holds no rules. Put it in a rules part.');
    expect(notes).toContain('options: "Chapel casting" is in "The drowned chapel", an adventure part, but extends another option, so it isn\'t the adventure\'s own rule. Put it in a rules part.');
    expect(notes.filter((n) => n.includes('Chapel rule'))).toEqual([]);
  });

  // Purpose: a supplement that names itself as the setting it was written for is noted.
  it('notes prefers naming the pack itself', () => {
    expect(notesOf({}, { prefers: 'zine-compendium' })).toContain('meta.prefers names this pack itself ("zine-compendium"); name the setting it was written for.');
  });
});

describe('the part gate', () => {
  const parts = [
    { id: 'tiring-casting', name: 'Tiring casting', kind: 'rules' as const },
    { id: 'mire-beasts', name: 'Beasts of the mire', kind: 'toolkit' as const },
    { id: 'drowned-chapel', name: 'The drowned chapel', kind: 'adventure' as const },
  ];
  const lurker = { kind: 'statBlock', data: { name: 'Bog lurker', part: 'mire-beasts' } };
  const bell = { kind: 'item', data: { name: 'Chapel bell', part: 'drowned-chapel' } };
  const charm = { kind: 'item', data: { name: 'Reed charm', part: 'tiring-casting' } };

  // Purpose: a toolkit or adventure part's entries are out of play while the part is not allowed, and in play when it
  // is (sp-8, sp-12).
  it('keeps out a toolkit or adventure part\'s entries while it is not allowed', () => {
    expect(optionGate(lurker, {}, { parts, allowed: [] })).toMatchObject({ inPlay: false, offPart: 'mire-beasts' });
    expect(optionGate(bell, {}, { parts, allowed: ['mire-beasts'] })).toMatchObject({ inPlay: false, offPart: 'drowned-chapel' });
    expect(optionGate(lurker, {}, { parts, allowed: ['mire-beasts'] })).toMatchObject({ inPlay: true, offPart: '' });
  });

  // Purpose: with no allowed list given, every part counts as allowed, so nothing changes before spec C.
  it('lets every part in when no allowed list is given', () => {
    expect(optionGate(lurker, {}, { parts }).inPlay).toBe(true);
    expect(optionGate(bell, {}).inPlay).toBe(true);
  });

  // Purpose: a rules part's entries are never gated by the part; its options are what switch.
  it('never gates a rules part\'s entries by the part', () => {
    expect(optionGate(charm, {}, { parts, allowed: [] })).toMatchObject({ inPlay: true, offPart: '' });
  });

  // Purpose: an entry gated by its part is out of every list behind the gate, as one switched off by an option is.
  it('leaves the lists behind the gate', () => {
    const marked = [lurker, charm].map((e) => {
      const gated = optionGate(e, {}, { parts, allowed: [] });
      return { ...e, optionOff: gated.inPlay ? undefined : gated.offBy || gated.offPart };
    });
    expect(entriesInPlay(marked).map((e) => e.data.name)).toEqual(['Reed charm']);
  });

  // Purpose: an option that is off keeps naming its option as the reason, whatever the part.
  it('keeps the option as the reason when both switch an entry off', () => {
    const gated = optionGate({ kind: 'item', data: { name: 'Chapel bell', part: 'drowned-chapel', option: 'bells' } }, {}, { parts, allowed: [] });
    expect(gated).toMatchObject({ inPlay: false, offBy: 'bells', offPart: 'drowned-chapel' });
  });
});
