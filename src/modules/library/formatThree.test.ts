// An adventure pack written as format 3 is read as format 3 (I5; spec supplement-format, ticket #311): its adventure
// parts are read by the readers already built for them, no version note fires, and importing it still saves. Invented
// content only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { loadCurrentUser } from '../../core/currentUser.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { editPackEntry, importPack } from './library.ts';
import { readPackJson } from './packFile.ts';

// Written in version 3's place words on purpose (`area` a Location; lb-18): the pack is read as versions 1 and 3 below.
const mireTower = (formatVersion: unknown) =>
  JSON.stringify({
    format: 'tabletop-pack',
    formatVersion,
    meta: { name: 'Mire Tower', version: '0.1', kind: 'adventure', id: 'mire-tower', code: 'mt' },
    locations: [
      { id: 'mt-jetty', name: 'The jetty', type: 'area' },
      { id: 'mt-islet', name: 'The reed islet', type: 'area' },
    ],
    routes: [{ id: 'mt-jetty-islet', from: 'mt-jetty', to: 'mt-islet', travel: [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }] }],
    statBlocks: [{ id: 'mt-bog-lurker', name: 'Bog lurker', hp: '3d8' }],
  });

const read = (text: string) => {
  const result = readPackJson(text);
  if (!result.ok) throw new Error(result.message);
  return result.pack;
};

describe('a format 3 adventure pack', () => {
  // Purpose: a file that says format version 3 reads its places, routes and stat blocks, says it is version 3, and
  // raises no version note.
  it('reads with its parts and no version note', () => {
    const pack = read(mireTower(3));
    expect(pack.meta.formatVersion).toBe(3);
    expect(pack.counts).toMatchObject({ location: 2, route: 1, statBlock: 1 });
    expect(pack.warnings.filter((w) => w.includes('format version'))).toEqual([]);
  });

  // Purpose: a format version the app still doesn't know (5; 4 is known since the place words, E-D1) is named, as
  // before, and read by what the file holds.
  it('still names a version it does not know', () => {
    const pack = read(mireTower(5));
    expect(pack.warnings.some((w) => w.includes('format version 5, which') && w.includes("doesn't know"))).toBe(true);
    expect(pack.meta.formatVersion).toBe(1);
  });

  // Purpose: importing a format 3 pack saves it with its stored version 3 (#311's database half widened the library's
  // check) and keeps its entries; editing one of its entries keeps it 3, never 2.
  it('imports, its stored version 3, and an entry edit keeps it 3', async () => {
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    world.signInAs(gm);
    const user = (await loadCurrentUser(world.db)) as CurrentUser;
    const made = await runCommand(createAppRegistry(), world.db, user, importPack, { pack: read(mireTower(3)) });
    if (!made.ok) throw new Error(made.message);
    const stored = () => world.tables.packs.find((p) => p.id === made.value)!;
    expect(stored().format_version).toBe(3);
    expect(world.tables.library_entries.filter((e) => e.pack_id === made.value && e.kind === 'route')).toHaveLength(1);
    const edited = await runCommand(createAppRegistry(), world.db, user, editPackEntry, {
      packId: made.value,
      ownerUserId: user.id,
      kind: 'location',
      packEntryId: 'mt-jetty',
      data: { name: 'The old jetty', type: 'area' },
    });
    expect(edited).toMatchObject({ ok: true });
    expect(stored().format_version).toBe(3);
  });

  // Purpose: a version 4 pack (the place words, lb-18) is stored as 4 once the library's check takes it (#357), and
  // editing one of its entries keeps it 4: kept as 2, its Areas (`area`) would read as Locations.
  it('imports a format 4 pack as 4, and an entry edit keeps it 4', async () => {
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    world.signInAs(gm);
    const user = (await loadCurrentUser(world.db)) as CurrentUser;
    const made = await runCommand(createAppRegistry(), world.db, user, importPack, { pack: read(mireTower(4)) });
    if (!made.ok) throw new Error(made.message);
    const stored = () => world.tables.packs.find((p) => p.id === made.value)!;
    expect(stored().format_version).toBe(4);
    const edited = await runCommand(createAppRegistry(), world.db, user, editPackEntry, {
      packId: made.value,
      ownerUserId: user.id,
      kind: 'location',
      packEntryId: 'mt-jetty',
      data: { name: 'The old jetty', type: 'area' },
    });
    expect(edited).toMatchObject({ ok: true });
    expect(stored().format_version).toBe(4);
  });
});
