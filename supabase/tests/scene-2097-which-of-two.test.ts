// Which of two magic things on one item (#2097; migration 20261226021633_scene_2097_which_of_two.sql; hard rule 5). The
// rules as a player and a GM meet them are the shared scenarios of heldTwice.scenario.ts (src/testing/scenarios, run on
// this database by scenarios.test.ts). Here: what only the real database can answer. A local stack or the TEST project;
// invented names.
//   Purpose:
//   1. An Update of the pack that runs while the GM gives is stamped with its start, before the send. Its line in the log
//      comes after the send, so a thing under its item's own name is not taken for the magic item its key names now: it has
//      no eyes in the GM's Pack, and its owner reads nothing of that item. From a place's treasure and from a person.
//   2. The campaign's own homebrew can have a table with other treasure (a copy with a row less). What an encounter gave
//      from it is not the thing the pack's own table has in that row, once the homebrew's is gone. (The stand-in does not
//      stamp a pack when an entry of it is saved: docs/health/fakedb-drift.md.)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { meetEncounter } from '../../src/modules/expedition/encounterPlay.ts';
import { encounterRowKey } from '../../src/modules/expedition/encounterTreasure.ts';
import { giveFind } from '../../src/modules/expedition/findSend.ts';
import { loadCarriedMagicEyes, loadShownMagicRows, showMagicRow } from '../../src/modules/expedition/magicItemRows.ts';
import { runSqlLater } from './sqlHold.mjs';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let pack = '';
let place = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;

async function ok<I, T, O>(person: Person, command: Command<I, T, O>, input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const entry = async (kind: string, id: string, data: Row) =>
  must(await world.admin.from('library_entries').insert({ pack_id: pack, kind, pack_entry_id: id, name: String(data.name), data: { id, ...data } as never }).select('id').single()).id as string;
const comb = (name: string): Row => ({ itemId: 'sl-comb', magicItem: { name, properties: [{ id: 'sl-keen', lead: 'Keen', text: 'It never dulls.' }] } });

beforeAll(async () => {
  world = await buildWorld();
  pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Sedge Hall', kind: 'adventure' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
  place = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: 'The Sedge Hall', pack_id: pack, pack_entry_id: 'sedge-hall' }).select('id').single()).id as string;
  const expedition = must(await world.admin.from('expeditions').insert({ campaign_id: world.campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: world.campaignId, expedition_id: expedition, group_number: 1, place_id: place }).select('id'));
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

/** The newest line of Wren's has no eyes in the GM's Pack, and the name shown of what the key names now is not on it. */
async function expectNothingOf(itemKey: string): Promise<void> {
  const line = (must(await world.admin.from('inventory_lines').select('id').eq('actor_id', world.wrenId).order('created_at', { ascending: false }).limit(1)) as { id: string }[])[0]!.id;
  expect(await loadCarriedMagicEyes(asDb(world.gm), world.campaignId, line)).toBe('none');
  await ok(world.gm, showMagicRow, { campaignId: world.campaignId, placeId: place, itemKey, rowId: '' });
  expect((await loadShownMagicRows(asDb(world.playerA), world.campaignId))!.get(line)).toBeUndefined();
}

describe("a thing an encounter gave from the campaign's own homebrew table", () => {
  // Purpose 2.
  it("is not what the pack's own table has in that row, once the homebrew's is gone", async () => {
    const item = await entry('item', 'sl-comb', { name: 'Comb', category: 'gear' });
    const finds = (name: string) => ({ id: 'sl-finds', name: 'Finds', die: '1d4', rows: [{ min: 1, max: 4, result: 'A comb', treasure: [comb(name)] }] });
    await entry('table', 'sl-finds', finds('Comb of the Heron'));
    const home = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, campaign_id: world.campaignId, name: 'Our homebrew', kind: 'homebrew' }).select('id').single()).id as string;
    must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: home, option_choices: {}, priority: 90 }).select('id'));
    const copy = must(await world.admin.from('library_entries').insert({ pack_id: home, kind: 'table', pack_entry_id: 'sl-finds', name: 'Finds', data: finds('Comb of Nine Tides') as never }).select('id').single()).id as string;
    const met = await ok(world.gm, meetEncounter, { campaignId: world.campaignId, placeId: place, pieces: [{ npcId: 'sl-marda' }] });
    const itemKey = encounterRowKey(String(met.id), 'sl-finds', 0, 0, 'thing');
    await ok(world.gm, giveFind, { campaignId: world.campaignId, to: world.wrenId, placeId: place, things: [{ libraryEntryId: item, qty: 1 }], coins: {}, rows: [itemKey] });

    must(await world.admin.from('library_entries').delete().eq('id', copy).select('id'));
    await expectNothingOf(itemKey);
  });
});

describe('a thing given while an Update of its pack runs', () => {
  // Purpose 1.
  it.each(['0:thing', 'held:sl-marda:sl-comb'])('is not the magic item its key names after it (%s)', async (itemKey) => {
    must(await world.admin.from('library_entries').delete().eq('pack_id', pack).select('id'));
    const item = await entry('item', 'sl-comb', { name: 'Comb', category: 'gear' });
    const list = itemKey === '0:thing' ? 'treasure' : 'holds';
    const hall = await entry('location', 'sedge-hall', { name: 'The Sedge Hall', treasure: [comb('Comb of the Heron')] });
    const marda = await entry('npc', 'sl-marda', { name: 'Marda', holds: [comb('Comb of the Heron')] });

    // The Update: it saves the entry, is still at work while the GM gives, then writes its line (import_pack's order).
    const mark = `scene-2097 hold ${crypto.randomUUID()}`;
    const none = { added: [], removed: [], gm_added: [], gm_changed: [], gm_removed: [] };
    const update = runSqlLater(
      sqlTarget(),
      `do $$ begin /* ${mark} */ perform set_config('request.jwt.claims', '${JSON.stringify({ sub: world.gm.id, role: 'authenticated' })}', true);
        update public.library_entries set data = jsonb_set(data, '{${list}}', '${JSON.stringify([comb('Comb of Nine Tides')])}') where id = '${list === 'treasure' ? hall : marda}';
        perform pg_sleep(6);
        perform private.log_pack_update('${pack}', '1', '2', 'The Sedge Hall', '${JSON.stringify({ ...none, changed: ['The Sedge Hall'] })}'); end $$`,
    );
    for (let tries = 0; ; tries += 1) {
      const [seen] = JSON.parse(runSql(sqlTarget(), `select exists (select 1 from pg_stat_activity h where h.wait_event = 'PgSleep' and h.query like '%${mark}%') as yes`)) as { yes: boolean }[];
      if (seen?.yes) break;
      if (tries > 20) throw new Error('The Update never started.');
      await new Promise((next) => setTimeout(next, 50));
    }
    await ok(world.gm, giveFind, { campaignId: world.campaignId, to: world.wrenId, placeId: place, things: [{ libraryEntryId: item, qty: 1 }], coins: {}, rows: [itemKey] });
    await update;

    // The case itself: the pack's stamp is before the send, and the Update's line is after it.
    const [sent] = must(await world.admin.from('events').select('seq, created_at').eq('campaign_id', world.campaignId).eq('type', 'find.give').order('seq', { ascending: false }).limit(1));
    const [logged] = must(await world.admin.from('events').select('seq').eq('campaign_id', world.campaignId).eq('type', 'library.update').order('seq', { ascending: false }).limit(1));
    const { updated_at } = must(await world.admin.from('packs').select('updated_at').eq('id', pack).single());
    expect(Date.parse(updated_at)).toBeLessThan(Date.parse(sent!.created_at));
    expect(logged!.seq).toBeGreaterThan(sent!.seq);
    await expectNothingOf(itemKey);
  }, 60_000);
});
