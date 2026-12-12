// Keep pack gaps (#1062; Francis, 12 Dec 2026: "add it by name"): the stand-in's add_status, like the database
// (…_kpg_rest_by_name.sql). A rest (Push on, the Next turn's rest) naming a condition id the campaign's packs don't
// hold goes on by its name with no condition id; a status from the conditions with such an id is still refused.
// Invented: "Footsore", "Weary".
import { describe, expect, it } from 'vitest';
import { createFakeDb } from './fakeDb.ts';

function table() {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.tables.library_entries.push({ id: 'entry-weary', pack_id: 'pack-fen', kind: 'condition', pack_entry_id: 'weary', name: 'Weary', data: { id: 'weary', name: 'Weary' } });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen afflictions', option_choices: {}, overrides: {}, priority: 1 });
  world.signInAs(gm);
  const add = (source: string, conditionId: string, name: string) =>
    world.db.rpc('add_status', { campaign, actors: [wren], status_name: name, condition_id: conditionId, source } as never) as unknown as Promise<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>;
  return { add, world };
}

describe('a rest naming a condition the setting lacks, in the stand-in', () => {
  // Purpose: a rest naming an unknown condition id puts the status on by its name, with no condition id.
  it('a rest with an unknown id goes on by its name, with no condition id', async () => {
    const { add } = table();
    const { data, error } = await add('rest', 'footsore', 'Footsore');
    expect(error).toBeNull();
    expect(data).toMatchObject([{ name: 'Footsore', condition_id: null, source: 'rest' }]);
  });

  // Purpose: a rest naming a known condition keeps its id on the row, as before.
  it('a rest with a known id keeps it', async () => {
    const { add } = table();
    const { data } = await add('rest', 'weary', 'Weary');
    expect(data).toMatchObject([{ name: 'Weary', condition_id: 'weary' }]);
  });

  // Purpose (driver's rule, 12 Dec): a rest naming an old id two conditions both claim (one of them secret) is
  // refused, and nothing is put on; by name is only for an id nothing in the setting claims.
  it('a rest naming an old id two conditions both claim is refused', async () => {
    const { add, world } = table();
    world.tables.library_entries.push(
      { id: 'entry-chill', pack_id: 'pack-fen', kind: 'condition', pack_entry_id: 'bog-chill', name: 'Bog chill', data: { id: 'bog-chill', name: 'Bog chill', replaces: ['bog-cold'] } },
      { id: 'entry-wrack', pack_id: 'pack-fen', kind: 'condition', pack_entry_id: 'reed-wrack', name: 'Reed wrack', data: { id: 'reed-wrack', name: 'Reed wrack', replaces: ['bog-cold'] } },
    );
    const { data, error } = await add('rest', 'bog-cold', 'Bog cold');
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    expect(world.tables.character_statuses.filter((st) => st.name === 'Bog cold')).toEqual([]);
  });

  // Purpose (driver's ruling, round 4 of PR 1062's local review): an old id two secret conditions claim only in the
  // `replaces` their gmOnly lists keep apart is still a claim, so a rest naming it is refused, never put on by name.
  it('a rest naming an old id two conditions claim in a replaces kept apart is refused', async () => {
    const { add, world } = table();
    for (const id of ['grey-veil', 'grey-shroud']) {
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: 'condition', pack_entry_id: id, name: 'Hazy', data: { id, appearsAs: 'Hazy' } });
      world.tables.library_entry_secrets.push({ id: `entry-${id}`, pack_id: 'pack-fen', data: { name: `True ${id}`, replaces: ['grey-haze'], gmOnly: ['name', 'replaces'] } });
    }
    const { data } = await add('rest', 'grey-haze', 'Grey haze');
    expect(data).toBeNull();
    expect(world.tables.character_statuses.filter((st) => st.name === 'Grey haze')).toEqual([]);
  });

  // Purpose (as above): an old id two conditions list with spaces round it is still a claim, so a rest naming it is
  // refused.
  it('a rest naming an old id two conditions list with spaces round it is refused', async () => {
    const { add, world } = table();
    for (const id of ['reed-moan', 'reed-sigh'])
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: 'condition', pack_entry_id: id, name: id, data: { id, name: id, replaces: [' reed-wraith '] } });
    const { data } = await add('rest', 'reed-wraith', 'Reed wraith');
    expect(data).toBeNull();
    expect(world.tables.character_statuses.filter((st) => st.name === 'Reed wraith')).toEqual([]);
  });

  // Purpose (local review 4 of PR 1062; the database's case set): an old id two conditions list with a tab, or with a
  // no-break space, is still a claim, so a rest naming it is refused.
  it('a rest naming an old id two conditions list with a tab or a no-break space is refused', async () => {
    const { add, world } = table();
    const nbsp = String.fromCodePoint(0xa0);
    const claims: [string, string][] = [['dune-moan', '\tdune-wraith'], ['dune-sigh', 'dune-wraith\t'], ['marsh-wail', `${nbsp}marsh-keen`], ['marsh-howl', `marsh-keen${nbsp}`]];
    for (const [id, old] of claims)
      world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: 'condition', pack_entry_id: id, name: id, data: { id, name: id, replaces: [old] } });
    for (const [old, name] of [['dune-wraith', 'Dune wraith'], ['marsh-keen', 'Marsh keen']]) {
      const { data, error } = await add('rest', old!, name!);
      expect(data).toBeNull();
      expect(error?.message).toMatch(/^More than one condition/);
    }
    expect(world.tables.character_statuses).toEqual([]);
  });

  // Purpose: the GM's + Status from the conditions with an unknown id is still refused.
  it('a status from the conditions with an unknown id is still refused', async () => {
    const { add } = table();
    const { data, error } = await add('condition', 'footsore', 'Footsore');
    expect(data).toBeNull();
    expect(error?.message).toMatch(/setting rules/);
  });
});
