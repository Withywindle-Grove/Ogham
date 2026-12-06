// A patch into a list (cl-3, ZS-T1; docs/specs/creation-loop.md, ticket #607): a member named by id or name (set
// only), `append` and `remove` on a list the entry has, and a set that makes a missing section holding lists. A member
// the entry lacks is never guessed: that change isn't made there, and the applier returns a line naming it.
// Invented names throughout: the Reed zine changes the Fen rules' Lantern warden.
import { describe, expect, it } from 'vitest';
import { applyPatches, missingMemberLines, readPatches } from './patches.ts';
import { planSet, readPath } from './patchPath.ts';

const packs = [
  { packId: 'reed', name: 'The Reed Zine' },
  { packId: 'mire', name: 'Mire notes' },
  { packId: 'fen', name: 'Fen rules' },
];
type Raw = { packId?: string; id?: string; kind?: string; ids?: string[]; change: Record<string, unknown> };
const read = (...raws: Raw[]) =>
  readPatches(
    raws.map((r, i) => ({ kind: 'patch', packId: r.packId ?? 'reed', packEntryId: r.id ?? `patch-${i + 1}`, data: { byOption: 'lamps=on', match: { kind: r.kind ?? 'class', ...(r.ids ? { ids: r.ids } : {}) }, change: r.change } })),
    packs,
  );
const warden = () => ({
  kind: 'class',
  packEntryId: 'lantern-warden',
  data: {
    name: 'Lantern Warden',
    abilities: [
      { id: 'read-script', name: 'Read old script', level: 3 },
      { id: 'wade', name: 'Wade', level: 1 },
    ],
    rites: [{ name: 'Lamp vigil', uses: 1 }],
    usableBy: ['fen-guard', 'reed-cutter'],
    weapons: { allowed: ['staff', 'sling'] },
  } as Record<string, unknown>,
});
const bogman = () => ({ kind: 'class', packEntryId: 'bogman', data: { name: 'Bogman', abilities: [{ id: 'wade', name: 'Wade', level: 2 }] } as Record<string, unknown> });

describe('a member step (ZS-T1 form 1)', () => {
  // Purpose: a supplement's change to one ability of a setting's class, named by its id, is made on that ability only.
  it('sets a field of the member named by id', () => {
    const done = applyPatches(warden(), read({ change: { 'abilities[id=read-script].level': 1 } }));
    expect(done.data.abilities).toEqual([
      { id: 'read-script', name: 'Read old script', level: 1 },
      { id: 'wade', name: 'Wade', level: 1 },
    ]);
    expect(done.missing).toEqual([]);
    expect(done.lines.map((l) => l.text)).toEqual(['Level 1: lamps=on, The Reed Zine']);
  });

  // Purpose: a member of a list whose members have no id is named by its name.
  it('sets a field of the member named by name', () => {
    const done = applyPatches(warden(), read({ change: { 'rites[name=Lamp vigil].uses': 2 } }));
    expect(done.data.rites).toEqual([{ name: 'Lamp vigil', uses: 2 }]);
  });

  // Purpose: the entry the pack wrote is never changed in place: the applier works on a copy.
  it('leaves the pack’s own entry as written', () => {
    const entry = warden();
    applyPatches(entry, read({ change: { 'abilities[id=read-script].level': 1 } }));
    expect((entry.data.abilities as { level: number }[])[0]!.level).toBe(3);
  });

  // Purpose: the path reader follows a member step, and finds nothing where the member isn't there.
  it('reads through a member step', () => {
    expect(readPath(warden().data, 'abilities[name=Wade].level')).toEqual({ found: true, value: 1 });
    expect(readPath(warden().data, 'abilities[id=swim].level')).toEqual({ found: false, value: undefined });
  });

  // Purpose: a delta or a multiplier through a member step changes nothing (set only).
  it('changes nothing with a delta or a multiplier through a member', () => {
    const entry = warden();
    const done = applyPatches(entry, read({ change: { 'abilities[id=read-script].level': { delta: -2 }, 'abilities[id=wade].level': { times: 2 } } }));
    expect(done.data).toBe(entry.data);
    expect(done.lines).toEqual([]);
  });
});

describe('append and remove (ZS-T1 form 2)', () => {
  // Purpose: a supplement's additions to a setting's list are added at the end.
  it('appends at the end', () => {
    const done = applyPatches(warden(), read({ change: { usableBy: { append: ['lantern-warden'] }, 'weapons.allowed': { append: 'reed spear' } } }));
    expect(done.data.usableBy).toEqual(['fen-guard', 'reed-cutter', 'lantern-warden']);
    expect(done.data.weapons).toEqual({ allowed: ['staff', 'sling', 'reed spear'] });
    expect(done.lines.map((l) => l.text)).toEqual(['UsableBy adds lantern-warden: lamps=on, The Reed Zine', 'Allowed adds reed spear: lamps=on, The Reed Zine']);
  });

  // Purpose: several packs append to one list in stack order, the lowest first.
  it('appends in stack order, lowest first', () => {
    const done = applyPatches(warden(), read({ packId: 'reed', change: { usableBy: { append: 'top' } } }, { packId: 'mire', change: { usableBy: { append: 'middle' } } }));
    expect(done.data.usableBy).toEqual(['fen-guard', 'reed-cutter', 'middle', 'top']);
  });

  // Purpose: a remove takes out each member named by its id, its name, or its value.
  it('removes by id, by name and by value', () => {
    expect(applyPatches(warden(), read({ change: { abilities: { remove: ['wade'] } } })).data.abilities).toEqual([{ id: 'read-script', name: 'Read old script', level: 3 }]);
    expect(applyPatches(warden(), read({ change: { abilities: { remove: 'Read old script' } } })).data.abilities).toEqual([{ id: 'wade', name: 'Wade', level: 1 }]);
    expect(applyPatches(warden(), read({ change: { rites: { remove: ['Lamp vigil'] } } })).data.rites).toEqual([]);
    expect(applyPatches(warden(), read({ change: { usableBy: { remove: ['fen-guard'] } } })).data.usableBy).toEqual(['reed-cutter']);
  });

  // Purpose: an append to a list the entry lacks changes nothing (a list is never made by an append).
  it('changes nothing appending to a list the entry lacks', () => {
    const entry = warden();
    const done = applyPatches(entry, read({ change: { perks: { append: 'lamp-lore' }, name: { append: 'x' } } }));
    expect(done.data).toBe(entry.data);
  });
});

describe('a new section holding lists (ZS-T1 form 3)', () => {
  // Purpose: a set may add a whole section the entry lacks, lists and all.
  it('adds a missing section that holds lists', () => {
    const done = applyPatches(warden(), read({ change: { perks: { picked: [], offered: ['lamp-lore'] } } }));
    expect(done.data.perks).toEqual({ picked: [], offered: ['lamp-lore'] });
    expect(planSet(warden().data, 'perks', 'class', { picked: [] })).toEqual({ kind: 'create', from: 'perks' });
  });

  // Purpose: a list as the value itself, where the entry has nothing, is still never made (pf-19c).
  it('still refuses a bare list where the entry has nothing', () => {
    const entry = warden();
    expect(applyPatches(entry, read({ change: { titles: ['Lamp'] } })).data).toBe(entry.data);
    expect(planSet(entry.data, 'titles', 'class', ['Lamp'])).toMatchObject({ kind: 'refused', reason: 'list' });
  });
});

describe('a member the entry lacks (never guessed)', () => {
  // Purpose: a change naming a member the entry doesn't have is not made, and a line names the patch, the entry, the
  // list and the member; the patch's other changes are still made.
  it('names the member and makes the other changes', () => {
    const done = applyPatches(warden(), read({ change: { 'abilities[name=Read runes].level': 1, usableBy: { append: 'lantern-warden' } } }));
    expect(done.data.abilities).toEqual(warden().data.abilities);
    expect(done.data.usableBy).toEqual(['fen-guard', 'reed-cutter', 'lantern-warden']);
    expect(done.missing).toEqual(['The Reed Zine’s change to Lantern Warden can’t find “Read runes” in its abilities, so it isn’t made.']);
  });

  // Purpose: a remove naming a member the list doesn't have takes nothing out, and names it.
  it('names a remove’s missing member and takes nothing out', () => {
    const done = applyPatches(warden(), read({ change: { usableBy: { remove: ['fen-guard', 'swamp-hag'] } } }));
    expect(done.data.usableBy).toEqual(['fen-guard', 'reed-cutter']);
    expect(done.missing).toEqual(['The Reed Zine’s change to Lantern Warden can’t find “swamp-hag” in its usableBy, so it isn’t made.']);
  });

  // Purpose: a remove on a list the entry lacks takes nothing out and names each member, as `pack:check --stack` does
  // (review finding 4 of the creation loop); an append there still changes nothing and names nothing.
  it('names a remove on a list the entry lacks', () => {
    const done = applyPatches(warden(), read({ change: { perks: { remove: ['bane', 'Mire sight'] } } }));
    expect(done.data).toEqual(warden().data);
    expect(done.missing).toEqual([
      'The Reed Zine’s change to Lantern Warden can’t find “bane” in its perks, so it isn’t made.',
      'The Reed Zine’s change to Lantern Warden can’t find “Mire sight” in its perks, so it isn’t made.',
    ]);
    expect(applyPatches(warden(), read({ change: { perks: { append: ['bane'] } } })).missing).toEqual([]);
  });

  // Purpose: a member step into a list the entry lacks is named the same way.
  it('names a member of a list the entry lacks', () => {
    expect(applyPatches(warden(), read({ change: { 'perks[id=bane].level': 1 } })).missing).toEqual(['The Reed Zine’s change to Lantern Warden can’t find “bane” in its perks, so it isn’t made.']);
  });

  // Purpose: other entries the patch matches still take the change where their member is there.
  it('still changes the other entries the patch matches', () => {
    const patches = read({ change: { 'abilities[id=read-script].level': 1 } });
    expect(applyPatches(warden(), patches).missing).toEqual([]);
    expect(applyPatches(bogman(), patches).missing).toEqual(['The Reed Zine’s change to Bogman can’t find “read-script” in its abilities, so it isn’t made.']);
  });

  // Purpose: the import preview reads the same lines for a pack's patches against the packs it would sit with,
  // whatever the choice, once each.
  it('gives the import preview its lines', () => {
    const zine = { name: 'The Reed Zine', entries: [{ kind: 'patch', packEntryId: 'p1', name: 'p1', data: { byOption: 'lamps=on', match: { kind: 'class' }, change: { 'abilities[name=Read runes].level': 1 } } }] };
    const fen = { name: 'Fen rules', entries: [{ kind: 'class', packEntryId: 'lantern-warden', name: 'Lantern Warden', data: warden().data }] };
    expect(missingMemberLines(zine, [fen])).toEqual(['The Reed Zine’s change to Lantern Warden can’t find “Read runes” in its abilities, so it isn’t made.']);
    expect(missingMemberLines(zine, [])).toEqual([]);
  });
  // Purpose: the member's name sits in curly double quotes, never straight ones (sitting C of the creation loop,
  // Francis, 6 Dec: the "Good to know" line reads “Read runes”).
  it('quotes the member in curly double quotes', () => {
    const [line] = applyPatches(warden(), read({ change: { 'abilities[name=Read runes].level': 1 } })).missing;
    expect(line).toContain('“Read runes”');
    expect(line).not.toContain('"');
  });
});

describe('every pf-19 and F3 refusal still holds (ZS-T1)', () => {
  // Purpose: a forbidden name as a list or a step is never followed, by a member step or a list change.
  it('refuses __proto__, constructor and prototype', () => {
    const entry = warden();
    const done = applyPatches(entry, read({ change: { '__proto__[id=x].level': 1, 'constructor[name=x].level': 1, 'abilities[id=wade].prototype': 1, prototype: { append: 'x' } } }));
    expect(done.data).toBe(entry.data);
    expect(({} as Record<string, unknown>).level).toBeUndefined();
    expect(planSet(entry.data, '__proto__[id=x].level', 'class', 1)).toMatchObject({ kind: 'refused', reason: 'forbidden' });
  });

  // Purpose: a field a kind hides from players is never touched through a member step or a list change (pf-19a).
  it('never touches a hidden field', () => {
    const patron = { kind: 'patron', packEntryId: 'eel-mother', data: { name: 'Eel mother', cult: [{ id: 'eel', name: 'Eel kin' }] } as Record<string, unknown> };
    const done = applyPatches(patron, read({ kind: 'patron', change: { 'cult[id=eel].name': 'Pike kin', cult: { append: 'x' } } }));
    expect(done.data).toBe(patron.data);
    expect(done.missing).toEqual([]);
  });

  // Purpose: a rules set never gains a section, even one holding lists (pf-19a).
  it('never adds a section to a rules set', () => {
    const rules = { kind: 'rulesSet', packEntryId: 'fen', data: { name: 'Fen rules', combat: {} } as Record<string, unknown> };
    expect(applyPatches(rules, read({ kind: 'rulesSet', change: { lamps: { kinds: ['oil'] } } })).data).toBe(rules.data);
  });

  // Purpose: a list is never padded or made by a numeric step (pf-19c), member steps or not.
  it('never pads a list by a numeric step', () => {
    const entry = warden();
    expect(applyPatches(entry, read({ change: { 'usableBy.2': 'x', 'perks.0': ['x'] } })).data).toBe(entry.data);
  });
});
