// Ticket #2459 (std-29): the roll keeps the rolled row's own icon (supabase/migrations/20270102000980_scene_2459_weather_icon.sql).
// TEST project or a local stack only; invented weather. Which icon shows, Change weather, Undo and what a player is sent
// run on both databases in src/testing/scenarios/weatherIcons.scenario.ts; here, what only a raw request can try.
//   Purpose: the icon is the database's to read: what a player's or the GM's device sends for it never counts, at the
//   entry or after.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let packId = '';

beforeAll(async () => {
  world = await buildWorld();
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Reed skies' }).select('id').single()).id as string;
  const row = (kind: string, id: string, data: Record<string, unknown>) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  must(
    await world.admin
      .from('library_entries')
      .insert([row('rulesSet', 'reed-rules', { weather: { tables: { any: 'reed-sky' } } }), row('table', 'reed-sky', { die: 'd2', rows: [{ roll: 1, result: 'Open sky', icon: 'clear' }, { roll: 2, result: 'Dull' }] })])
      .select('id'),
  );
}, 300_000);

afterAll(async () => {
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

/** A fresh campaign on the pack, its expedition under way. */
async function trip() {
  const campaign_id = must(await world.admin.from('campaigns').insert({ name: 'The Reed Road', created_by: world.gm.id, settings: { weatherRolledBy: 'players' } }).select('id').single()).id as string;
  must(await world.admin.from('members').insert([{ campaign_id, user_id: world.gm.id, base_role: 'gm' }, { campaign_id, user_id: world.playerA.id, base_role: 'player' }]).select());
  must(await world.admin.from('campaign_packs').insert({ campaign_id, pack_id: packId, option_choices: {}, priority: 1 }).select());
  const expedition_id = must(await world.admin.from('expeditions').insert({ campaign_id, mode: 'wilderness' }).select('id').single()).id as string;
  return { campaign_id, expedition_id };
}

/** A device's own insert, past the app: a roll with an icon of its choosing. */
const send = (person: Person, x: { campaign_id: string; expedition_id: string }, roll: string) =>
  person.db.from('weather_rolls').insert({ ...x, period: 0, starts_at: 0, table_id: 'reed-sky', roll, result: 'Mine', icon: 'storm' }).select('id, icon, result').single();

describe('the icon of a roll is the database’s to read', () => {
  it.each([['1', 'clear'], ['2', null]] as const)("a player's own insert with an icon keeps the row's, not theirs (roll %s)", async (roll, icon) => {
    const made = must(await send(world.playerA, await trip(), roll));
    expect(made).toMatchObject({ icon, result: roll === '1' ? 'Open sky' : 'Dull' });
  });

  it("the GM's own update of the icon alone changes nothing; a player's is refused", async () => {
    const { id } = must(await send(world.playerA, await trip(), '1'));
    const byGm = await world.gm.db.from('weather_rolls').update({ icon: 'storm' }).eq('id', id).select('icon').single();
    expect(must(byGm)).toEqual({ icon: 'clear' });
    const byPlayer = await world.playerA.db.from('weather_rolls').update({ icon: 'storm' }).eq('id', id).select('icon');
    expect(byPlayer.error?.message).toBe("Only the GM changes the weather once it's in.");
    expect(must(await world.admin.from('weather_rolls').select('icon').eq('id', id).single())).toEqual({ icon: 'clear' });
  });
});
