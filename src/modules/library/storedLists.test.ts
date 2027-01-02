// A pack's `parts` and `groups` are stored with it (review R2 of spec A, docs/specs/supplement-format.md): the import
// keeps both lists in the pack's extra meta under the app's own keys, spec C reads them back for a stored pack, an entry
// edit keeps them, "About this file" doesn't show them, and an export writes them back at the file's top level. No
// migration. Invented content only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { loadCurrentUser } from '../../core/currentUser.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { aboutFile } from './aboutFile.ts';
import { ruleSourcesOf } from './attachedPacks.ts';
import { loadPackFile, packFile } from './exportPack.ts';
import { editPackEntry, importPack } from './library.ts';
import { readPackJson, type PackEntry } from './packFile.ts';
import { STORED_GROUPS, STORED_OPTION_ORDER, STORED_PARTS, storedGroups, storedOptionOrder, storedParts } from './storedLists.ts';

const PARTS = [
  { id: 'mire-beasts', name: 'Beasts of the mire', kind: 'toolkit' },
  { id: 'drowned-chapel', name: 'The drowned chapel', kind: 'adventure', blurb: 'A short delve under the reeds.' },
];
const GROUPS = [{ id: 'mire-lures', name: 'Mire lures', mode: 'pickMany', of: 'items' }];

/** An invented zine with two parts and one pick-many group. */
const zine = (lists: Record<string, unknown> = { parts: PARTS, groups: GROUPS }) =>
  JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { name: 'Fen Zine', version: '1', kind: 'setting', id: 'fen-zine', author: 'Wren of the Reeds' },
    ...lists,
    items: [
      { id: 'eel-lure', name: 'Eel lure', part: 'mire-beasts', group: 'mire-lures' },
      { id: 'reed-lure', name: 'Reed lure', part: 'mire-beasts', group: 'mire-lures' },
    ],
    options: [{ id: 'chapel-tide', name: 'Chapel tide', part: 'drowned-chapel', choices: [{ id: 'on' }, { id: 'off' }] }],
  });

/** The zine with three optional rules, in an order that neither their ids nor their names give. */
const rulesZine = () =>
  JSON.stringify({ ...(JSON.parse(zine()) as object), options: ['tides', 'bells', 'ash'].map((id) => ({ id, name: id, choices: [{ id: 'on' }, { id: 'off' }] })) });

const read = (text: string) => {
  const result = readPackJson(text);
  if (!result.ok) throw new Error(result.message);
  return result.pack;
};

async function imported(text: string) {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  world.signInAs(gm);
  const user = (await loadCurrentUser(world.db)) as CurrentUser;
  const made = await runCommand(createAppRegistry(), world.db, user, importPack, { pack: read(text) });
  if (!made.ok) throw new Error(made.message);
  const stored = () => world.tables.packs.find((p) => p.id === made.value)!.extra_meta as Record<string, unknown>;
  return { world, user, packId: made.value, stored };
}

describe("a pack's parts and groups, stored (R2)", () => {
  // Purpose: importing a pack with parts and groups stores both lists with it, and spec C's readers get them back as
  // the reader read them (each part's kind, each group's mode), with the file's own meta kept beside them.
  it('stores both lists with the pack, and reads them back', async () => {
    const { stored } = await imported(zine());
    expect(stored()).toMatchObject({ id: 'fen-zine', author: 'Wren of the Reeds' });
    expect(storedParts(stored())).toEqual(read(zine()).parts);
    expect(storedParts(stored())?.map((p) => [p.id, p.kind])).toEqual([
      ['mire-beasts', 'toolkit'],
      ['drowned-chapel', 'adventure'],
    ]);
    expect(storedGroups(stored())).toEqual(read(zine()).groups);
  });

  // Purpose: a pack written without parts or groups stores neither key, and the readers say "none" (undefined), so it
  // reads as before.
  it('stores nothing for a pack without them', async () => {
    const { stored } = await imported(zine({}));
    expect(stored()).not.toHaveProperty(STORED_PARTS);
    expect(stored()).not.toHaveProperty(STORED_GROUPS);
    expect(storedParts(stored())).toBeUndefined();
    expect(storedGroups(stored())).toBeUndefined();
  });

  // Purpose: an export writes both lists back at the file's top level, never inside its meta, and the exported file
  // reads to the same parts and groups (a round trip).
  it('writes them back on export, and the file reads the same', async () => {
    const { world, packId } = await imported(zine());
    const exported = await loadPackFile(world.db, packId);
    if (!exported) throw new Error('no export');
    const file = exported.file as { meta: Record<string, unknown>; parts?: unknown; groups?: unknown };
    expect(file.meta).not.toHaveProperty(STORED_PARTS);
    expect(file.meta).not.toHaveProperty(STORED_GROUPS);
    expect(file.parts).toEqual(read(zine()).parts);
    expect(file.groups).toEqual(read(zine()).groups);
    const again = read(JSON.stringify(exported.file));
    expect(again.parts).toEqual(read(zine()).parts);
    expect(again.groups).toEqual(read(zine()).groups);
    expect(again.meta.extra).not.toHaveProperty(STORED_PARTS);
  });

  // Purpose: editing one entry of the pack in the library keeps its stored parts and groups.
  it('keeps them through an entry edit', async () => {
    const { world, user, packId, stored } = await imported(zine());
    const edited = await runCommand(createAppRegistry(), world.db, user, editPackEntry, {
      packId,
      ownerUserId: user.id,
      kind: 'item',
      packEntryId: 'eel-lure',
      data: { name: 'Eel lure, bone', part: 'mire-beasts', group: 'mire-lures' },
    });
    expect(edited).toMatchObject({ ok: true });
    expect(storedParts(stored())).toEqual(read(zine()).parts);
    expect(storedGroups(stored())).toEqual(read(zine()).groups);
  });

  // Purpose (#462): the file's order of its optional rules is stored with the pack, because the database gives its entries
  // back in no set order; a campaign's list, its supplement's entries among them, then draws the rules in that order. A
  // rule the order does not name comes after those it names, and every other entry stays where it was.
  it("keeps the file's order of its optional rules, and the lists draw them in it", async () => {
    const { stored } = await imported(rulesZine());
    expect(storedOptionOrder(stored())).toEqual(['tides', 'bells', 'ash']);
    const scrambled = ['ash', 'new-rule', 'bells', 'tides'].map((id): PackEntry => ({ kind: 'option', packEntryId: id, name: id, data: { id, choices: [{ id: 'on' }, { id: 'off' }] } }));
    const lure: PackEntry = { kind: 'item', packEntryId: 'eel-lure', name: 'Eel lure', data: {} };
    const link = { packId: 'p-fen', name: 'Fen Zine', shortName: 'Fen Zine', kind: 'setting' as const, optionChoices: {}, priority: 1, parts: [] };
    const drawn = (optionOrder?: string[]) => ruleSourcesOf([{ ...link, ...(optionOrder ? { optionOrder } : {}) }], () => [scrambled[0]!, lure, ...scrambled.slice(1)])[0]!;
    const source = drawn(storedOptionOrder(stored()));
    expect(source.rules.map((r) => r.id)).toEqual(['tides', 'bells', 'ash', 'new-rule']);
    expect(source.supplement?.entries.map((e) => e.packEntryId)).toEqual(['tides', 'eel-lure', 'bells', 'ash', 'new-rule']);
    // A pack stored before the order was kept draws as it did.
    expect(drawn().rules.map((r) => r.id)).toEqual(['ash', 'new-rule', 'bells', 'tides']);
  });

  // Purpose (#462): an entry edit keeps the stored order, an export writes the rules in it and never the key itself, and
  // "About this file" does not show it. A pack with one rule stores none.
  it('keeps the order through an entry edit and an export', async () => {
    const { world, user, packId, stored } = await imported(rulesZine());
    const edited = await runCommand(createAppRegistry(), world.db, user, editPackEntry, {
      packId, ownerUserId: user.id, kind: 'option', packEntryId: 'bells', data: { name: 'Bells at dusk', default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] },
    });
    expect(edited).toMatchObject({ ok: true });
    expect(storedOptionOrder(stored())).toEqual(['tides', 'bells', 'ash']);
    world.tables.library_entries.reverse();
    const entries = ['ash', 'bells', 'tides'].map((id) => ({ kind: 'option' as const, packEntryId: id, name: id, data: { id, choices: [{ id: 'on' }] } }));
    const { file } = packFile({ name: 'Fen Zine', version: '1', kind: 'setting', extra: stored() }, entries);
    expect((file.options as { id: string }[]).map((o) => o.id)).toEqual(['tides', 'bells', 'ash']);
    expect(file.meta).not.toHaveProperty(STORED_OPTION_ORDER);
    expect(aboutFile(stored()).map((line) => line.label)).toEqual(['Made by', 'Id']);
    expect((await imported(zine())).stored()).not.toHaveProperty(STORED_OPTION_ORDER);
  });

  // Purpose: "About this file" shows what the file said about itself, never the stored lists (no visible change).
  it('leaves them out of About this file', async () => {
    const { stored } = await imported(zine());
    const about = aboutFile(stored());
    expect(about.map((line) => line.label)).toEqual(['Made by', 'Id']);
  });
});
