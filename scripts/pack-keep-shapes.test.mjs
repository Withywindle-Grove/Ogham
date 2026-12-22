// pack:check knows the island keep's shapes (spec island-keep-rebuild, "Pack checker"; ticket #592; the shapes are the
// spec's format table): each new field passes with no note; a common thing two people hold raises no warning (AS-T3);
// a held line may be a treasure entry (AS-T4); with --stack, an item category no pack defines and a reference into
// another pack's toolkit part are noted (survey notes 1 and 2); a table with no rows is noted and one with no
// description listed (07 G-44). Invented packs and names only.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { toolkitRefNotes, undefinedCategoryNotes } from './pack-stack-parts.mjs';

const run = (packs, stack = false) => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-keep-'));
  const files = packs.map((pack, i) => {
    const file = join(dir, `${i + 1}-${pack.meta.id}.pack.json`);
    writeFileSync(file, JSON.stringify(pack));
    return file;
  });
  return execFileSync('node', ['scripts/check-pack.mjs', ...(stack ? ['--stack'] : []), ...files], { encoding: 'utf8' });
};
const notesOf = (out) => (out.match(/\nFormat notes \(\d+\):\n((?: {2}- .*\n?)*)/)?.[1] ?? '').split('\n').filter(Boolean);

/** An invented setting with a rules part and a GM toolkit part. */
const setting = () => ({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'fen-rules', code: 'fr', name: 'Fen rules', version: '0.7.1', kind: 'setting' },
  parts: [
    { id: 'rules', name: 'Rules', kind: 'rules' },
    { id: 'gm-kit', name: 'GM kit', kind: 'toolkit', startsOn: true },
  ],
  rulesSets: [{ id: 'fen', name: 'Fen', part: 'rules', itemCategories: [{ id: 'misc', name: 'Odds', singular: 'Trinket', unidentified: true }, { id: 'gear', name: 'Gear' }] }],
  classes: [{ id: 'lantern-warden', name: 'Lantern Warden', hitDie: 'd6', part: 'rules' }],
  items: [{ id: 'rope', name: 'Rope', category: 'gear', part: 'rules' }, { id: 'reed-charm', name: 'Reed charm', category: 'gear', part: 'rules' }],
  statBlocks: [{ id: 'gull-swarm', name: 'Gull swarm', description: 'Loud and hungry', part: 'gm-kit' }],
  conditions: [{ id: 'soaked', name: 'Soaked', notes: 'Wet through.', part: 'rules' }],
});

/** An invented adventure on that setting carrying every new field of the spec's format table, each written as the table says. */
const keep = () => ({
  format: 'tabletop-pack',
  formatVersion: 3,
  meta: { id: 'reed-keep', code: 'rk', name: 'Reed keep', version: '0.1.0', kind: 'adventure', requires: [{ packId: 'fen-rules', min: '0.7' }] },
  parts: [
    { id: 'rk-kit', name: 'Keep toolkit', kind: 'toolkit' },
    { id: 'rk-harbour', name: 'Harbour', kind: 'adventure' },
  ],
  // AS-T1: a condition's duration in the spell's shape; AS-F4: a lasting change, a condition with no length.
  conditions: [
    { id: 'rk-dazed', name: 'Dazed', notes: 'Reeling.', duration: { value: 1, unit: 'turn' }, part: 'rk-harbour' },
    { id: 'rk-eel-marked', name: 'Eel-marked', notes: 'A lasting scar.', part: 'rk-harbour' },
  ],
  // ZS-S5 kept: a hidden item's id with the pack's code first.
  items: [{ id: 'rk-misc-01', name: 'Bone whistle of the Reedwife', category: 'misc', startsUnidentified: true, part: 'rk-harbour' }],
  npcs: [
    // AS-T4: a held line as a treasure entry; AS-T3: a common charm two people hold.
    { id: 'rk-pell', name: 'Pell', part: 'rk-harbour', holds: [{ itemRef: 'fen-rules:reed-charm' }, { text: 'A purse of tarnished coins', value: { heron: 12 } }] },
    { id: 'rk-hild', name: 'Hild', part: 'rk-harbour', holds: [{ itemRef: 'fen-rules:reed-charm' }] },
  ],
  locations: [
    {
      id: 'rk-quay',
      name: 'Quay',
      part: 'rk-harbour',
      playerView: { text: 'Wet planks.', people: [{ npcId: 'rk-pell' }, { npcId: 'rk-hild' }] },
      // AS-F1: a place's own checks, beside the area's.
      checks: [
        { every: { value: 1, unit: 'turn' }, chance: { die: 'd6', on: [1] }, name: 'Gulls', onHit: { tableId: 'rk-quay-events' } },
        { every: { value: 1, unit: 'hour' }, chance: { die: 'd6', on: [1, 2] }, name: 'Water', onHit: { note: 'The tide turns.' } },
      ],
    },
  ],
  tables: [
    {
      id: 'rk-quay-events',
      name: 'Quay events',
      description: 'What happens on the quay',
      die: 'd6',
      part: 'rk-harbour',
      // AS-F2: a row that happens once; AS-F3: a row naming a person.
      rows: [{ min: 1, max: 3, result: 'A gull steals a fish.', once: true }, { min: 4, max: 6, result: 'Pell waves.', npcId: 'rk-pell' }],
    },
  ],
  // AS-T2 and AS-F7: a pre-made's sheet, its uses as a list, its person and place.
  premades: [
    {
      id: 'rk-pre-nell',
      name: 'Nell',
      classRef: 'fen-rules:lantern-warden',
      level: 1,
      items: [{ itemRef: 'fen-rules:rope', qty: 2 }, { name: 'A bent spoon', qty: 1 }],
      itemRefs: ['fen-rules:rope'],
      coins: { heron: 3 },
      alignment: 'Neutral',
      spells: [{ name: 'Glimmer' }],
      npcId: 'rk-pell',
      locationId: 'rk-quay',
    },
  ],
});

describe("the island keep's shapes, one pack", () => {
  // Purpose: each new field of the spec's format table is read with no note: no "isn't a field", no "unknown", no
  // "isn't a part", and no format note on this pack but the one "Not ready for the new Scene" (PF1, #1558: none of its
  // places marks its book text).
  it('reads every new field with no note', () => {
    const out = run([keep()]);
    expect(out).not.toMatch(/isn't a field|unknown field|isn't a part|kept but not read/);
    expect(notesOf(out).filter((n) => !n.startsWith('  - Not ready for the new Scene:'))).toEqual([]);
  });

  // Purpose (AS-T3, AS-T4): a common thing two people hold and a held line in words raise no warning in a real run.
  it('says nothing of a common charm two people hold, or of a held purse in words', () => {
    const out = run([keep()]);
    expect(out).not.toContain('one home');
    expect(out).not.toContain('names no item');
  });

  // Purpose: a table with an empty rows list is a format note; a table with no description is listed apart (07 G-44).
  it('notes a table with no rows and lists one with no description', () => {
    const pack = keep();
    pack.tables.push({ id: 'rk-empty', name: 'Empty pool', part: 'rk-harbour', die: 'd6', rows: [] });
    const out = run([pack]);
    expect(notesOf(out)).toContain('  - tables: "rk-empty" has no rows; a roll on it finds nothing.');
    expect(out).toContain("Tables with no description; the GM's list shows a bare name (1):\n  - rk-empty (Empty pool)");
  });
});

describe("the island keep's shapes, a stack", () => {
  const at = (pack) => ({ name: pack.meta.name, file: pack });

  // Purpose: in a stack whose setting defines every category the adventure's items use, and whose references reach the
  // setting's rules part only, neither new check says anything.
  it('says nothing when every category is defined and nothing names a toolkit entry', () => {
    expect(undefinedCategoryNotes([at(setting()), at(keep())])).toEqual([]);
    expect(toolkitRefNotes([at(setting()), at(keep())])).toEqual([]);
  });

  // Purpose (survey note 1): an item whose category no pack of the stack defines is noted, with its pack (on main's
  // checker before #592 this was silent).
  it('notes an item category no pack of the stack defines', () => {
    const pack = keep();
    pack.items.push({ id: 'rk-tide-lamp', name: 'Tide lamp', category: 'lamp', part: 'rk-harbour' });
    expect(undefinedCategoryNotes([at(setting()), at(pack)])).toEqual([
      'Reed keep, items: "rk-tide-lamp": category "lamp" isn\'t defined by any pack of this stack (a rules set\'s itemCategories), so the app shows a tidied id and reads no unidentified mark from it.',
    ]);
  });

  // Purpose (survey note 2): a reference into another pack's toolkit part is noted, whether written "<pack>:<id>" on any
  // field or found by the one walk across the stack; a reference to the setting's rules part is not.
  it("notes a reference into another pack's toolkit part", () => {
    const rules = setting();
    rules.items.push({ id: 'gull-feather', name: 'Gull feather', category: 'gear', part: 'gm-kit' });
    const pack = keep();
    pack.locations[0].contents = [{ name: 'Gulls on the roof', statBlockRef: 'fen-rules:gull-swarm' }];
    pack.npcs[1].holds.push({ itemRef: 'fen-rules:gull-feather' });
    expect(toolkitRefNotes([at(rules), at(pack)])).toEqual([
      'Reed keep: npcs: "rk-hild": holds line 2 names "fen-rules:gull-feather", in Fen rules\'s toolkit part "GM kit"; the GM can switch that part off, and then it names nothing. Carry the entry in this pack, or name one outside the toolkit.',
      'Reed keep: locations: "rk-quay": contents line 1 names "fen-rules:gull-swarm", in Fen rules\'s toolkit part "GM kit"; the GM can switch that part off, and then it names nothing. Carry the entry in this pack, or name one outside the toolkit.',
    ]);
  });

  // Purpose: item categories are optional (07), so a stack where no pack lists any says nothing of an item's category.
  it('says nothing of categories when no pack of the stack lists any', () => {
    const rules = setting();
    delete rules.rulesSets[0].itemCategories;
    const pack = keep();
    pack.items.push({ id: 'rk-tide-lamp', name: 'Tide lamp', category: 'lamp', part: 'rk-harbour' });
    expect(undefinedCategoryNotes([at(rules), at(pack)])).toEqual([]);
  });

  // Purpose: a "<pack>:<id>" value is looked for in the list its field names, so where another pack has an item and a
  // stat block with the same id, a statBlockRef finds the stat block (in the toolkit, noted) and an itemRef the item
  // (in the rules part, not noted).
  it("reads a reference's kind from its field when two kinds share an id", () => {
    const rules = setting();
    rules.items.push({ id: 'heron-call', name: 'Heron call', category: 'gear', part: 'rules' });
    rules.statBlocks.push({ id: 'heron-call', name: 'Heron call', description: 'A grey shape that answers', part: 'gm-kit' });
    const pack = keep();
    pack.locations[0].contents = [{ name: 'Something on the mud', statBlockRef: 'fen-rules:heron-call' }, { name: 'A whistle', itemRef: 'fen-rules:heron-call' }];
    expect(toolkitRefNotes([at(rules), at(pack)])).toEqual([
      'Reed keep: locations: "rk-quay": contents line 1 names "fen-rules:heron-call", in Fen rules\'s toolkit part "GM kit"; the GM can switch that part off, and then it names nothing. Carry the entry in this pack, or name one outside the toolkit.',
    ]);
  });

  // Purpose: pack:check --stack prints both under their own headings and keeps the exit code (notes only).
  it('prints them in a stack run', () => {
    const pack = keep();
    pack.items.push({ id: 'rk-tide-lamp', name: 'Tide lamp', category: 'lamp', part: 'rk-harbour' });
    pack.locations[0].contents = [{ name: 'Gulls on the roof', statBlockRef: 'fen-rules:gull-swarm' }];
    const out = run([setting(), pack], true);
    expect(out).toContain('Item categories no pack of the stack defines (1):');
    expect(out).toContain("References into another pack's toolkit part (1; the GM can switch it off):");
  });
});
