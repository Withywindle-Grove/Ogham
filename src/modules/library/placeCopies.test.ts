// Copies keep each place what it is (place-words E-D4, ticket #359): an export, a Copy to library and a homebrew
// version of a place write each place's type in the words of the version they write. A pack holding places is written
// as version 4, every type in the new words; a pack with no places exports as before; the one path that still writes
// an old version (the campaign's homebrew, stored as version 2) writes through the one inverse of `placeTypeOf`.
// Invented content only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { loadCurrentUser } from '../../core/currentUser.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { placeTypeOf } from '../expedition/placeTree.ts';
import { loadPackFile, packFile } from './exportPack.ts';
import { saveHomebrewEntry } from './homebrew.ts';
import { copyHomebrewToLibrary, editPackEntry, importPack } from './library.ts';
import { readPackJson, type ReadPack } from './packFile.ts';

/** "Mirefen", an invented version 3 pack: an Area, "Old Sluice" (`site`), holding a Location, "The Weir" (`area`). */
const MIREFEN_V3 = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 3,
  meta: { name: 'Mirefen', version: '1', kind: 'adventure', id: 'mirefen' },
  locations: [
    { id: 'old-sluice', name: 'Old Sluice', type: 'site' },
    { id: 'the-weir', name: 'The Weir', type: 'area', parent: 'old-sluice' },
  ],
});

const read = (text: string): ReadPack => {
  const result = readPackJson(text);
  if (!result.ok) throw new Error(result.message);
  return result.pack;
};

/** Each place's name and type in the new words, read by the pack's own version. */
const placesOf = (pack: ReadPack) =>
  pack.entries.filter((e) => e.kind === 'location').map((e) => [e.name, placeTypeOf(e.data.type, pack.meta.formatVersion)]);

async function gmWorld() {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  world.signInAs(gm);
  const user = (await loadCurrentUser(world.db)) as CurrentUser;
  return { world, gm, user, registry: createAppRegistry() };
}

describe('an export keeps each place what it is', () => {
  // Purpose: a version 3 pack's export reads back as version 4, "Old Sluice" an `area` and "The Weir" a `location`: the
  // same places, each the same Area or Location, as the original.
  it('writes a pack holding places as version 4, every type in the new words', async () => {
    const { world, user, registry } = await gmWorld();
    const made = await runCommand(registry, world.db, user, importPack, { pack: read(MIREFEN_V3) });
    if (!made.ok) throw new Error(made.message);
    const exported = await loadPackFile(world.db, made.value);
    if (!exported) throw new Error('no export');
    const again = read(JSON.stringify(exported.file));
    expect(again.meta.formatVersion).toBe(4);
    expect(again.entries.filter((e) => e.kind === 'location').map((e) => [e.name, e.data.type])).toEqual([
      ['Old Sluice', 'area'],
      ['The Weir', 'location'],
    ]);
    expect(placesOf(again)).toEqual(placesOf(read(MIREFEN_V3)));
  });

  // Purpose (review of #387, finding 1): a version 3 word with blanks around it (`site `, which the database trims and
  // reads as an Area) exports as version 4's `area`, so the export reads as the same Area; it is not carried padded
  // into version 4, where `site` is no type.
  it('reads a padded word trimmed, as the database does', () => {
    const { file } = packFile({ name: 'Mirefen', version: '1', kind: 'adventure', formatVersion: 3 }, [
      { kind: 'location', packEntryId: 'old-sluice', name: 'Old Sluice', data: { id: 'old-sluice', name: 'Old Sluice', type: 'site ' } },
      { kind: 'location', packEntryId: 'mill-race', name: 'Mill race', data: { id: 'mill-race', name: 'Mill race', type: ' location' } },
    ]);
    expect(file.formatVersion).toBe(4);
    expect((file.locations as { type?: string }[]).map((l) => l.type)).toEqual(['area', undefined]);
  });

  // Purpose: a pack with no places exports exactly as it did before this change (version 2, entries as stored).
  it('writes a pack with no places as before', () => {
    const { file } = packFile({ name: 'Reed Rules', version: '1', kind: 'setting', formatVersion: 3 }, [
      { kind: 'item', packEntryId: 'reed-lantern', name: 'Reed lantern', data: { id: 'reed-lantern', name: 'Reed lantern', type: 'area' } },
    ]);
    expect(file.formatVersion).toBe(2);
    expect(file.items).toEqual([{ id: 'reed-lantern', name: 'Reed lantern', type: 'area' }]);
  });
});

/** A campaign whose homebrew (stored as version 2, as every homebrew starts) holds "The Weir", a Location (`area`). */
async function campaignWithHomebrewWeir() {
  const { world, gm, registry } = await gmWorld();
  const campaignId = world.addCampaign('The Mire Road', gm);
  const user = (await loadCurrentUser(world.db)) as CurrentUser;
  world.tables.packs.push({ id: 'pack-home', owner_user_id: gm, campaign_id: campaignId, name: 'The Mire Road homebrew', version: '1', kind: 'homebrew', format_version: 2, source: '', notes: '', extra_meta: {}, updated_at: '2026-12-01T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'link-home', campaign_id: campaignId, pack_id: 'pack-home', pack_name: 'The Mire Road homebrew', option_choices: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'e-weir', pack_id: 'pack-home', kind: 'location', pack_entry_id: 'the-weir', name: 'The Weir', data: { id: 'the-weir', name: 'The Weir', type: 'area' } });
  return { world, user, registry, campaignId };
}

describe('a Copy to library keeps each place what it is', () => {
  // Purpose: copying a campaign's homebrew holding "The Weir" (a Location, in the old words) to the library writes the
  // copy as version 4 with "The Weir" a `location`, so it is still a Location there.
  it('writes the copy as version 4, "The Weir" still a Location', async () => {
    const { world, user, registry, campaignId } = await campaignWithHomebrewWeir();
    const copied = await runCommand(registry, world.db, user, copyHomebrewToLibrary, { campaignId, packId: 'pack-home', name: 'The Mire Road homebrew' });
    if (!copied.ok) throw new Error(copied.message);
    const copy = world.tables.packs.find((p) => p.id === copied.value)!;
    const weir = world.tables.library_entries.find((e) => e.pack_id === copied.value && e.pack_entry_id === 'the-weir')!;
    expect(copy.format_version).toBe(4);
    expect((weir.data as Record<string, unknown>).type).toBe('location');
    expect(placeTypeOf((weir.data as Record<string, unknown>).type, Number(copy.format_version))).toBe('location');
  });
});

describe('an entry edit keeps the pack\'s version', () => {
  // Purpose: editing an item of a version 4 pack in the library saves the pack as version 4 still, so its "The Weir"
  // (`location`) stays a Location rather than reading as no type under an older version.
  it('keeps a version 4 pack at version 4', async () => {
    const { world, user, registry } = await gmWorld();
    const text = JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 4,
      meta: { name: 'Mirefen', version: '1', kind: 'adventure', id: 'mirefen' },
      items: [{ id: 'eel-trap', name: 'Eel trap' }],
      locations: [{ id: 'the-weir', name: 'The Weir', type: 'location' }],
    });
    const made = await runCommand(registry, world.db, user, importPack, { pack: read(text) });
    if (!made.ok) throw new Error(made.message);
    const edited = await runCommand(registry, world.db, user, editPackEntry, { packId: made.value, ownerUserId: user.id, kind: 'item', packEntryId: 'eel-trap', data: { name: 'Eel trap', weightCoin: 20 } });
    if (!edited.ok) throw new Error(edited.message);
    const pack = world.tables.packs.find((p) => p.id === made.value)!;
    const weir = world.tables.library_entries.find((e) => e.pack_id === made.value && e.pack_entry_id === 'the-weir')!;
    expect(pack.format_version).toBe(4);
    expect(placeTypeOf((weir.data as Record<string, unknown>).type, Number(pack.format_version))).toBe('location');
  });
});

describe('a homebrew version of a place keeps it what it is', () => {
  // Purpose: the GM's homebrew version of "The Weir", given as a Location in the new words, is stored in the campaign's
  // homebrew (version 2) in that version's words, so it still reads as a Location; an Area alike stays an Area.
  it('writes the place in the homebrew\'s version, through the one inverse', async () => {
    const { world, user, registry, campaignId } = await campaignWithHomebrewWeir();
    for (const [id, name, type] of [['the-weir', 'The Weir', 'location'], ['old-sluice', 'Old Sluice', 'area'], ['sluice-tower', 'Sluice tower', 'building']] as const) {
      const saved = await runCommand(registry, world.db, user, saveHomebrewEntry, { campaignId, campaignName: 'The Mire Road', kind: 'location', data: { id, name, type } });
      if (!saved.ok) throw new Error(saved.message);
    }
    const home = world.tables.packs.find((p) => p.id === 'pack-home')!;
    const typeOf = (id: string) => (world.tables.library_entries.find((e) => e.pack_id === 'pack-home' && e.pack_entry_id === id)!.data as Record<string, unknown>).type;
    expect([typeOf('the-weir'), typeOf('old-sluice'), typeOf('sluice-tower')]).toEqual(['area', 'site', 'building']);
    expect(['the-weir', 'old-sluice', 'sluice-tower'].map((id) => placeTypeOf(typeOf(id), Number(home.format_version)))).toEqual(['location', 'area', 'building']);
  });
});
