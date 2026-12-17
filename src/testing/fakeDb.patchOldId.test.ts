// Keep pack gaps (local review 2 of PR 1062, Important 1; hard rule 5): the stand-in's read of a patch, like the
// database (…_kpg_patch_old_id_per_pack.sql). A patch naming a secret condition by an old id (one its `replaces`
// lists) reaches that condition, tested pack by pack: a plain entry holding the id in another pack doesn't clear the
// secret, and an old id two secret conditions of one pack claim reaches both. `replaces` is read from the whole entry
// (its hidden part too), each old id trimmed, and a removed holder of the id clears nothing (local review 3 of PR 1062).
// Invented: "Bog chill", "Fen shade", "Bog mist", "Reed haunt", "Marsh wisp".
import { describe, expect, it } from 'vitest';
import { createFakeDb } from './fakeDb.ts';

/** A secret condition (its name kept apart), as the database stores it: the readable part and the hidden part. */
function secretCondition(world: ReturnType<typeof createFakeDb>, pack: string, id: string, replaces: string[]) {
  world.tables.library_entries.push({ id: `entry-${id}`, pack_id: pack, kind: 'condition', pack_entry_id: id, name: 'Shivering', data: { id, appearsAs: 'Shivering', replaces, gmOnly: ['name'] } });
  world.tables.library_entry_secrets.push({ id: `entry-${id}`, pack_id: pack, data: { name: `True ${id}` } });
}

/** A patch renaming whatever its ids reach (a change to a secret condition's hidden name). */
function patch(world: ReturnType<typeof createFakeDb>, pack: string, id: string, ids: string[]) {
  world.tables.library_entries.push({ id: `entry-${id}`, pack_id: pack, kind: 'patch', pack_entry_id: id, name: id, data: { id, match: { kind: 'condition', ids }, change: { name: 'Warmed' } } });
}

function table() {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const ola = world.addPerson('ola@lantern.example', 'Ola');
  const wharf = world.addCampaign('The Saltmarsh Wharf', gm);
  const ferry = world.addCampaign('The Saltmarsh Ferry', gm);
  world.addMember(wharf, sam, 'player', world.addCharacter(wharf, 'Wren', { ownerId: sam }));
  world.addMember(ferry, ola, 'player', world.addCharacter(ferry, 'Ash', { ownerId: ola }));
  const attach = (campaign: string, pack: string) =>
    world.tables.campaign_packs.push({ id: `link-${campaign}-${pack}`, campaign_id: campaign, pack_id: pack, pack_name: pack, option_choices: {}, overrides: {}, priority: 1 });
  const patchesRead = async (person: string, pack: string) => {
    world.signInAs(person);
    const { data } = await world.db.from('library_entries').select('*').eq('pack_id', pack).eq('kind', 'patch');
    return JSON.stringify(data ?? []);
  };
  return { world, wharf, ferry, sam, ola, attach, patchesRead };
}

describe('a patch by a secret condition’s old id, in the stand-in', () => {
  // Purpose: a plain condition holding the old id in another campaign's pack doesn't clear the secret, so the player
  // of a campaign with the secret pack alone never reads the patch.
  it('a plain holder of the old id in another campaign’s pack leaves the patch the GM’s', async () => {
    const { world, wharf, ferry, ola, attach, patchesRead } = table();
    secretCondition(world, 'pack-chills', 'bog-chill', ['bog-cold']);
    patch(world, 'pack-chills', 'chill-mark', ['bog-cold']);
    world.tables.library_entries.push({ id: 'entry-bog-cold', pack_id: 'pack-weather', kind: 'condition', pack_entry_id: 'bog-cold', name: 'Bog cold', data: { id: 'bog-cold', name: 'Bog cold' } });
    attach(wharf, 'pack-chills');
    attach(wharf, 'pack-weather');
    attach(ferry, 'pack-chills');
    expect(await patchesRead(ola, 'pack-chills')).not.toContain('bog-cold');
  });

  // Purpose: an old id two secret conditions of one pack both claim could name either secret, so the patch is the GM's.
  it('an old id two secret conditions both claim leaves the patch the GM’s', async () => {
    const { world, wharf, sam, attach, patchesRead } = table();
    secretCondition(world, 'pack-chills', 'bog-chill', ['marsh-ague']);
    secretCondition(world, 'pack-chills', 'fen-shade', ['marsh-ague']);
    patch(world, 'pack-chills', 'ague-mark', ['marsh-ague']);
    attach(wharf, 'pack-chills');
    expect(await patchesRead(sam, 'pack-chills')).not.toContain('marsh-ague');
  });

  // Purpose: an id a plain condition of the same pack still has is that condition, so a patch on it stays the players'.
  it('a plain condition of the same pack holding the id keeps the patch the players’', async () => {
    const { world, wharf, sam, attach, patchesRead } = table();
    secretCondition(world, 'pack-chills', 'bog-chill', ['reed-itch']);
    world.tables.library_entries.push({ id: 'entry-reed-itch', pack_id: 'pack-chills', kind: 'condition', pack_entry_id: 'reed-itch', name: 'Reed itch', data: { id: 'reed-itch', name: 'Reed itch' } });
    patch(world, 'pack-chills', 'itch-mark', ['reed-itch']);
    attach(wharf, 'pack-chills');
    expect(await patchesRead(sam, 'pack-chills')).toContain('reed-itch');
  });

  // Purpose (local review 3 of PR 1062, Important 1): a secret condition whose gmOnly list keeps its `replaces` apart is
  // still reached by a patch naming its old id, so no player reads the patch.
  it('a patch by an old id the secret condition keeps apart (gmOnly lists replaces) is the GM’s', async () => {
    const { world, wharf, sam, attach, patchesRead } = table();
    world.tables.library_entries.push({ id: 'entry-bog-mist', pack_id: 'pack-chills', kind: 'condition', pack_entry_id: 'bog-mist', name: 'Damp', data: { id: 'bog-mist', appearsAs: 'Damp' } });
    world.tables.library_entry_secrets.push({ id: 'entry-bog-mist', pack_id: 'pack-chills', data: { name: 'Bog mist', replaces: ['grey-mist'], gmOnly: ['name', 'replaces'] } });
    patch(world, 'pack-chills', 'mist-mark', ['grey-mist']);
    attach(wharf, 'pack-chills');
    expect(await patchesRead(sam, 'pack-chills')).not.toContain('grey-mist');
  });

  // Purpose (local review 3 of PR 1062, Important 1): an old id written with spaces round it is the same old id, as the
  // app reads it (src/modules/library/replaces.ts trims each), so a patch naming it is the GM's.
  it('a patch by an old id the secret condition lists with spaces round it is the GM’s', async () => {
    const { world, wharf, sam, attach, patchesRead } = table();
    secretCondition(world, 'pack-chills', 'reed-haunt', [' reed-ghost ']);
    patch(world, 'pack-chills', 'ghost-mark', ['reed-ghost']);
    attach(wharf, 'pack-chills');
    expect(await patchesRead(sam, 'pack-chills')).not.toContain('"reed-ghost"');
  });

  // Purpose (local review 4 of PR 1062, Important 1; the database's case set): an old id padded with a tab or a no-break
  // space is the same old id, so a patch naming it is the GM's.
  it('a patch by an old id the secret condition lists with a tab or a no-break space round it is the GM’s', async () => {
    const { world, wharf, sam, attach, patchesRead } = table();
    const nbsp = String.fromCodePoint(0xa0);
    secretCondition(world, 'pack-chills', 'tide-mist', ['\tsea-mist\t']);
    secretCondition(world, 'pack-chills', 'salt-haunt', [`${nbsp}salt-ghost${nbsp}`]);
    patch(world, 'pack-chills', 'sea-mark', ['sea-mist']);
    patch(world, 'pack-chills', 'salt-mark', ['salt-ghost']);
    attach(wharf, 'pack-chills');
    const read = await patchesRead(sam, 'pack-chills');
    expect(read).not.toContain('sea-mark');
    expect(read).not.toContain('salt-mark');
  });

  // Purpose: an entry holding the id exactly but marked removed doesn't clear the claim, so a patch naming that id still
  // reaches the secret condition whose `replaces` lists it.
  it('a removed condition holding the old id leaves the patch the GM’s', async () => {
    const { world, wharf, sam, attach, patchesRead } = table();
    secretCondition(world, 'pack-chills', 'marsh-wisp', ['fen-wisp']);
    world.tables.library_entries.push({ id: 'entry-fen-wisp', pack_id: 'pack-chills', kind: 'condition', pack_entry_id: 'fen-wisp', name: 'Fen wisp', removed: true, data: { id: 'fen-wisp', name: 'Fen wisp' } });
    patch(world, 'pack-chills', 'wisp-mark', ['fen-wisp']);
    attach(wharf, 'pack-chills');
    expect(await patchesRead(sam, 'pack-chills')).not.toContain('wisp-mark');
  });
});
