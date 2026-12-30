// npm run pack:check on an adventure's hooks (pf-7, pf-7a) and links to them (pf-5a), dec-12 pieces A and B. Notes
// only: the exit code stays. Invented packs only.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { adventureHookNotes } from './pack-adventure-hooks.mjs';
import { formatNotes } from './pack-format.mjs';
import { packFile } from '../src/modules/library/exportPack.ts';
import { readPackJson } from '../src/modules/library/packFile.ts';

/** An invented adventure pack written the way pf-7a and pf-5a say: no notes. */
const good = () => ({
  format: 'tabletop-pack',
  formatVersion: 3,
  meta: { id: 'eel-weirs', name: 'The eel weirs', kind: 'adventure', code: 'ew' },
  tables: [{ id: 'ew-quay-rumours', name: 'Quay rumours', die: 'd6', rows: [{ min: 1, max: 6, result: 'Eels in the well' }] }],
  npcs: [{ id: 'ew-marda', name: 'Marda the weir-keeper', gm: { notes: 'Offers [[adventureHook:ew-lost-lantern|the lost lantern]].' } }],
  adventureHooks: [
    { id: 'ew-lost-lantern', name: 'The lost lantern', text: 'A Lantern Warden never came back from the weirs.', pays: 'A boat of your own', giverNpcId: 'ew-marda' },
    { id: 'ew-bog-bounty', name: 'Bounty on the Bog lurker', text: 'Nailed to the quay post.', pays: 'Ten silver a head' },
  ],
});

const check = (pack) => {
  const file = join(mkdtempSync(join(tmpdir(), 'pack-adventure-hooks-')), 'hooks.pack.json');
  writeFileSync(file, JSON.stringify(pack));
  return execFileSync('node', ['scripts/check-pack.mjs', file], { encoding: 'utf8' });
};

describe("pack:check on an adventure's hooks", () => {
  // Purpose: a pack written as the rulings say has nothing said about its hooks or its links to them.
  it('has nothing to say about a pack written as the rulings say', () => {
    expect(adventureHookNotes(good())).toEqual([]);
    expect(formatNotes(good()).filter((n) => n.includes('adventureHook'))).toEqual([]);
  });

  // Purpose: each entry's shape is checked the way the app reads it, once: by the importer, whose warnings the
  // checker prints (dec-12 B), and not again in the format notes.
  it("warns on an entry's shape, once", () => {
    const pack = good();
    pack.adventureHooks.push({ id: 'ew-bare' }, 'a hook');
    const read = readPackJson(JSON.stringify(pack));
    expect(read.ok && read.pack.warnings.filter((w) => w.startsWith('adventureHooks'))).toEqual([
      'adventureHooks: "ew-bare" has no name; the GM sees its id.',
      'adventureHooks: "ew-bare" has no text (the hook in the book\'s own words); it reads as empty.',
      "adventureHooks: entry 4 isn't a hook; skipped.",
    ]);
    expect(adventureHookNotes(pack)).toEqual([]);
    const out = check(pack);
    expect(out.split('has no text (the hook in the book').length - 1).toBe(1);
  });

  /** The invented pack with a request Odo Marsh makes at his hut, written as 07 §7a says (#2418). */
  const withRequest = (person = {}, hook = {}) => {
    const pack = good();
    pack.npcs.push({ id: 'ew-odo', name: 'Odo Marsh', locationId: 'ew-hut', ...person });
    pack.locations = [
      { id: 'ew-hut', name: 'The hut', gm: { text: { blocks: [{ id: 'requests', p: '[[adventureHook:ew-odo-request|Requests]]: Bring back my eel trap (it lies in the mill, p. 9). I will pay five silver.' }] } } },
    ];
    pack.adventureHooks.push({ id: 'ew-odo-request', name: 'Odo Marsh: Requests', text: 'Bring back my eel trap. I will pay five silver.', suits: 'It lies in the mill, p. 9.', giverNpcId: 'ew-odo', givenAt: 'ew-hut', ...hook });
    return pack;
  };
  const hiddenName = 'adventureHooks: "ew-odo-request": its name has its giver\'s name in it, which the pack keeps from players; sent, players read it. Write the person\'s playerView.name in its place, or the book\'s label alone ("Requests").';

  // Purpose: a person's request written as a hook, with no pays and the place's text linked to it, has no note, and an
  // export gives the hook back as the pack wrote it (#2418).
  it("has nothing to say about a person's request, and an export gives it back", () => {
    const pack = withRequest();
    const read = readPackJson(JSON.stringify(pack));
    if (!read.ok) throw new Error('the pack should import');
    expect(read.pack.warnings).toEqual([]);
    expect(formatNotes(pack).filter((n) => /adventureHook|ew-hut/.test(n))).toEqual([]);
    expect(check(pack)).not.toContain('ew-odo-request');
    const { file } = packFile({ name: 'The eel weirs', version: '1', kind: 'adventure' }, read.pack.entries);
    expect(file.adventureHooks).toEqual(pack.adventureHooks);
    expect(file.locations[0].gm).toEqual(pack.locations[0].gm);
  });

  // Purpose: the label's link in a place's text to a hook the pack lacks is said with its place (#2418).
  it("warns on a place's request whose hook isn't in the pack, with its place", () => {
    const pack = withRequest();
    pack.adventureHooks.pop();
    expect(formatNotes(pack).filter((n) => n.includes('ew-odo-request'))).toEqual([
      'locations[0].gm.text.blocks[0].p: the link to adventureHook "ew-odo-request" names nothing in this pack (fine if another attached pack has it); the app shows "Requests" as plain text.',
    ]);
  });

  // Purpose: a send copies a hook's name to the player's device, so a name with its giver's hidden name in it is said,
  // however the pack hides it: any mark that hides the name, a name for players, or the hook's own mark (raq-5, #2418).
  it("warns on a hook named after a giver whose name is the GM's", () => {
    for (const person of [{ gmOnly: true }, { gmOnly: ['name'] }, { gmOnly: null }, { playerView: { name: 'The eel man' } }]) {
      expect(adventureHookNotes(withRequest(person))).toEqual([hiddenName]);
      expect(adventureHookNotes(withRequest(person, { name: 'Requests' }))).toEqual([]);
    }
    expect(adventureHookNotes(withRequest({}, { gmOnly: ['giver'] }))).toEqual([hiddenName]);
    expect(adventureHookNotes(withRequest({ gmOnly: ['name'], shortName: 'Odo' }, { name: 'Odo: Requests' }))).toEqual([hiddenName]);
    expect(adventureHookNotes(withRequest({}, { giverNpcId: undefined, giver: { name: 'Old Moss' }, gmOnly: ['giver'], name: 'Old Moss: Requests' }))).toEqual([hiddenName]);
  });

  // Purpose: a hook named after a giver players may read, by the name they read, has no note (raq-5, #2418).
  it('has nothing to say about a hook named with the name players read', () => {
    expect(adventureHookNotes(withRequest({ gmOnly: ['role'] }))).toEqual([]);
    expect(adventureHookNotes(withRequest({ gmOnly: ['name'], playerView: { name: 'The eel man' } }, { name: 'The eel man: Requests' }))).toEqual([]);
  });

  // Purpose: a giver who isn't an npc of this pack is said; no giver at all is fine (a posted hook, pf-7a).
  it('warns on a giverNpcId that names no npc in the pack', () => {
    const pack = good();
    pack.adventureHooks[0].giverNpcId = 'ew-halewyn';
    expect(adventureHookNotes(pack)).toEqual(['adventureHooks: "ew-lost-lantern": giverNpcId "ew-halewyn" names no npc in this pack; the GM sees no one giving it.']);
  });

  // Purpose: a link to a hook the pack doesn't have is said, like any link that resolves to nothing.
  it('warns on an [[adventureHook:id]] link that names no hook', () => {
    const pack = good();
    pack.npcs[0].gm.notes = 'Offers [[adventureHook:ew-drowned-bell|the drowned bell]].';
    expect(formatNotes(pack)).toContain('npcs[0].gm.notes: the link to adventureHook "ew-drowned-bell" resolves to nothing in this pack; the app shows "the drowned bell" as plain text.');
  });

  // Purpose: a link to a hook the reader skipped (a repeated id) resolves to nothing, as the app would find it: the
  // link check reads the hooks as the app does, not the raw ids (#690's review).
  it('warns on a link to a hook the reader skipped', () => {
    const pack = good();
    pack.adventureHooks.push({ id: 'Bad Hook', name: 'Skipped', text: 't', pays: 'p' });
    pack.npcs[0].gm.notes = 'Offers [[adventureHook:Bad Hook|the skipped one]].';
    expect(formatNotes(pack)).toContain('npcs[0].gm.notes: the link to adventureHook "Bad Hook" resolves to nothing in this pack; the app shows "the skipped one" as plain text.');
  });

  // Purpose: the giver note reaches the checker through formatNotes.
  it('reaches the checker through formatNotes', () => {
    const pack = good();
    pack.adventureHooks[1].giverNpcId = 'ew-nobody';
    expect(formatNotes(pack)).toContain('adventureHooks: "ew-bog-bounty": giverNpcId "ew-nobody" names no npc in this pack; the GM sees no one giving it.');
  });

  // Purpose: run as npm run pack:check, the hooks are counted as the importer keeps them (a skipped entry, here a
  // repeated id, isn't counted: #690's review), checked, never called an unknown part, and the notes leave the exit
  // code at 0.
  it('counts and checks the hooks from the command line, without calling them unknown', () => {
    const pack = good();
    pack.adventureHooks[0].giverNpcId = 'ew-halewyn';
    pack.adventureHooks.push({ ...pack.adventureHooks[1] });
    const out = check(pack);
    expect(out).toContain('adventureHook: 2');
    expect(out).toContain('entry 3 repeats "ew-bog-bounty"');
    expect(out).toContain('giverNpcId "ew-halewyn" names no npc in this pack');
    expect(out).not.toContain('"adventureHooks" isn\'t a part');
  });
});
