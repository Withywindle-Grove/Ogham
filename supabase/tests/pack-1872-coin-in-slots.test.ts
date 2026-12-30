// Ticket #1872 (spec pack-tab, PKT11, KM4; pkb-40): coin takes slots, and a score moves the limit, in the load word the
// database keeps (supabase/migrations/20261230000030_pack_1872_coin_in_slots.sql). The words themselves, case by case,
// are the shared table's (src/testing/coinSlotCases.ts, run by coinInSlots.scenario.ts). TEST project or a local
// database; invented content.
//   Purpose:
//   1. In slot mode, coin added, given and taken back by the real functions settles the word at once, for both sides, with
//      its "is now" lines; a character who carries coin alone gets a word too.
//   2. A change of the score that the rule names writes the word and its line, and so does its Undo; a change of any other
//      field works nothing out.
//   3. A fault while the word is worked out never stops the change of the score.
//   4. With two bands the database keeps no level's word, whatever the coin.
//   5. A pack above that gives an empty `table` switches the rule off, in the database and the app alike.
//   6. The migration's last step puts a stale word right with no log line, and leaves a retired campaign's as it is.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { forgetCampaignSetting, loadCampaignSetting } from '../../src/app/campaignSetting.ts';
import { tierWords } from '../../src/app/packHelpers.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { editCharacter, toCharacterRef } from '../../src/modules/characters/commands.ts';
import { createField } from '../../src/modules/characters/fields.ts';
import { campaignLoad, readCarried } from '../../src/modules/inventory/carriedReading.ts';
import { loadInventory } from '../../src/modules/inventory/inventory.ts';
import { loadLimitScores } from '../../src/modules/inventory/limitScores.ts';
import { loadPurse } from '../../src/modules/inventory/purse.ts';
import { COIN_SLOT_RULES } from '../../src/testing/coinSlotCases.ts';
import migration from '../migrations/20261230000030_pack_1872_coin_in_slots.sql?raw';
import { tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const registry = createAppRegistry();
const packs: string[] = [];
let world: World;
let campaignId: string;
let packId: string;

async function newPack(name: string, encumbrance: unknown): Promise<string> {
  const id = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name }).select('id').single()).id as string;
  packs.push(id);
  must(await world.admin.from('library_entries').insert({ pack_id: id, kind: 'rulesSet', pack_entry_id: 'heron-load', name, data: { id: 'heron-load', name, encumbrance } as never }).select('id'));
  return id;
}
const attach = async (pack: string, priority: number) =>
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: pack, option_choices: {}, priority }).select());

beforeAll(async () => {
  world = await buildWorld();
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Heron Road', created_by: world.gm.id, settings: { encumbrance: { mode: 'slot' } } }).select('id').single()).id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' },
        { campaign_id: campaignId, user_id: world.playerB.id, base_role: 'player' },
      ])
      .select(),
  );
  packId = await newPack('Heron load', COIN_SLOT_RULES.score);
  await attach(packId, 1);
  for (const label of ['Grit', 'Wits']) expect((await as(world.gm, createField, { campaignId, label, type: 'number' })).ok).toBe(true);
}, 300_000);
afterAll(async () => {
  for (const id of packs) await world.admin.from('packs').delete().eq('id', id);
  await tearDownWorld(world);
}, 60_000);

/** Levels of 2 and 4 slots, 100 coins a slot; the score GRIT moves the limit when `rules` has the score. */
const setRules = async (rules: unknown) =>
  must(await world.admin.from('library_entries').update({ data: { id: 'heron-load', name: 'Heron load', encumbrance: rules } as never }).eq('pack_id', packId).select('id'));
beforeEach(() => setRules(COIN_SLOT_RULES.score));

async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  const db = person.db as unknown as Db;
  return runCommand(registry, db, (await loadCurrentUser(db)) as CurrentUser, command, input);
}
/** A new character of this player's with this score, carrying one thing of 1 slot, or nothing. */
async function newCharacter(name: string, { grit = 4, owner = world.playerA, carries = true } = {}): Promise<string> {
  const id = must(
    await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', fields: { grit } }).select('id').single(),
  ).id as string;
  if (carries) must(await world.admin.from('inventory_lines').insert({ campaign_id: campaignId, actor_id: id, name: 'Reed bundle', category: 'gear', weight_coin: 50, slots: 1, qty: 1, how_got: 'found' }).select('id'));
  return id;
}
async function coin(person: Person, type: string, fn: 'purse_add' | 'purse_give', args: Record<string, unknown>): Promise<string> {
  const requestId = crypto.randomUUID();
  expect((await tagged(person, type, requestId).rpc(fn, { campaign: campaignId, ...args } as never)).error).toBeNull();
  return requestId;
}
const add = (actor: string, herons: number) => coin(world.gm, 'purse.add', 'purse_add', { actor, location: null, coins: { heron: herons } });
const wordOf = async (id: string) => (must(await world.admin.from('carrier_loads').select('tier').eq('actor_id', id)) as { tier: string }[])[0]?.tier;
const linesOf = async (id: string) =>
  (must(await world.admin.from('events').select('after').eq('type', 'load.tier').eq('target_id', id).order('seq', { ascending: true })) as { after: { tier: string } }[]).map((l) => l.after.tier);
async function undoNewest(person: Person, match: Record<string, string>): Promise<void> {
  const line = must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).match(match).order('seq', { ascending: false }).limit(1).single()).id as string;
  expect((await tagged(person, 'event.undo', crypto.randomUUID()).rpc('undo_request', { event_id: line } as never)).error).toBeNull();
}
async function setField(id: string, key: string, value: string): Promise<void> {
  const row = must(await world.admin.from('actors').select('*').eq('id', id).single());
  const done = await as(world.gm, editCharacter, { character: toCharacterRef(row as never), changes: { field: { key, value } } });
  expect(done).toMatchObject({ ok: true });
}
/** The app's word, everything read from the database as the GM's device reads it. */
async function appWord(id: string): Promise<string> {
  const db = world.gm.db as unknown as Db;
  forgetCampaignSetting(); // the rules change here past the app, which keeps its last read of them
  const rules =(await loadCampaignSetting(db, world.gm.id, campaignId))!.encumbrance;
  const scores = (await loadLimitScores(db, campaignId, rules))!;
  return tierWords(readCarried({ campaign: campaignLoad(rules, 'slot'), lines: (await loadInventory(db, campaignId))!.lines, carrierId: id, purse: await loadPurse(db, campaignId, id), scores: scores.get(id) ?? null }).load);
}

describe('1. coin in slots, by the real functions', () => {
  it('a give settles both sides with their lines, and its Undo brings both words back', async () => {
    const wren = await newCharacter('Wren');
    const ash = await newCharacter('Ash', { owner: world.playerB });
    await add(wren, 100);
    expect([await wordOf(wren), await linesOf(wren)]).toEqual(['Free-handed', []]);
    await add(wren, 1);
    expect([await wordOf(wren), await linesOf(wren)]).toEqual(['Full-handed', ['Full-handed']]);
    const give = await coin(world.playerA, 'purse.give', 'purse_give', { from_actor: wren, to_actor: ash, to_location: null, coins: { heron: 101 } });
    expect([await wordOf(wren), await wordOf(ash)]).toEqual(['Free-handed', 'Full-handed']);
    const purse = must(await world.admin.from('purses').select('id').eq('actor_id', wren).single()).id as string;
    await undoNewest(world.playerA, { request_id: give, target_id: purse });
    expect([await wordOf(wren), await wordOf(ash)]).toEqual(['Full-handed', 'Free-handed']);
    expect([await linesOf(wren), await linesOf(ash)]).toEqual([
      ['Full-handed', 'Free-handed', 'Full-handed'],
      ['Full-handed', 'Free-handed'],
    ]);
  });

  it('a character who carries coin and no thing gets the word of the coin', async () => {
    const id = await newCharacter('Rail', { carries: false });
    await add(id, 201);
    expect(await wordOf(id)).toBe('Full-handed');
    expect(await appWord(id)).toBe('Full-handed');
  });
});

describe('2. the score that moves the limit', () => {
  it("writes the word and its line at a change of the score and at its Undo, and works nothing out at another field's", async () => {
    const id = await newCharacter('Teal');
    await add(id, 200);
    expect(await wordOf(id)).toBe('Full-handed');
    await setField(id, 'grit', '13');
    expect([await wordOf(id), await appWord(id)]).toEqual(['Free-handed', 'Free-handed']);
    await undoNewest(world.gm, { type: 'character.edit', target_id: id });
    expect(await wordOf(id)).toBe('Full-handed');
    expect(await linesOf(id)).toEqual(['Full-handed', 'Free-handed', 'Full-handed']);

    // A word written by hand stays until something works it out: another field doesn't, the score does.
    must(await world.admin.from('carrier_loads').update({ tier: 'Marked' }).eq('actor_id', id).select('actor_id'));
    await setField(id, 'wits', '13');
    expect(await wordOf(id)).toBe('Marked');
    await setField(id, 'grit', '14');
    expect(await wordOf(id)).toBe('Free-handed');
  });
});

describe('3. a fault', () => {
  it('while the word is worked out leaves the change of the score standing, and the word as it was', async () => {
    const id = await newCharacter('Coot');
    // The function is broken inside a block that is then taken back whole: its last error carries the answer out.
    const tryIt = `do $try$
      declare answer text := 'not run';
      begin
        begin
          execute 'create or replace function private.load_tier_words(campaign uuid, actor uuid) returns text language plpgsql stable security definer set search_path = '''' as $f$ begin raise exception ''the word broke''; end; $f$';
          update public.actors set fields = jsonb_set(fields, '{grit}', '13') where id = '${id}';
          set constraints all immediate;
          raise exception 'grit is now %, word %', (select fields ->> 'grit' from public.actors where id = '${id}'), (select tier from public.carrier_loads where actor_id = '${id}');
        exception when others then
          answer := sqlerrm;
        end;
        raise exception 'the answer: %', answer;
      end $try$`;
    expect(() => runSql(sqlTarget(), tryIt)).toThrow('the answer: grit is now 13, word Free-handed');
    // Taken back: the real function answers again.
    await setField(id, 'grit', '5');
    await add(id, 100);
    expect(await wordOf(id)).toBe('Full-handed');
  });
});

describe('4. two bands', () => {
  it('keep no level word, whatever the coin', async () => {
    const bands = { equipped: [{ maxSlots: 4, speed: 50 }], stowed: [{ maxSlots: 4, speed: 50 }] };
    await setRules({ slot: { bands, coinsPerSlot: 100, overMax: 'Rooted' } });
    const id = await newCharacter('Snipe');
    await add(id, 999_999);
    expect(await wordOf(id)).toBe('');
    expect(await linesOf(id)).toEqual([]);
  });
});

describe('5. a pack above', () => {
  it('switches the score off with an empty table, in the database and the app alike', async () => {
    const id = await newCharacter('Plover', { grit: 13 });
    await add(id, 200);
    expect([await wordOf(id), await appWord(id)]).toEqual(['Free-handed', 'Free-handed']);
    const above = await newPack('Heron house rules', { scoreLimit: { ability: 'GRIT', table: [] } });
    await attach(above, 9);
    expect([await wordOf(id), await appWord(id)]).toEqual(['Full-handed', 'Full-handed']);
    must(await world.admin.from('campaign_packs').delete().eq('campaign_id', campaignId).eq('pack_id', above).select());
  });
});

describe("6. the migration's last step", () => {
  const lastStep = migration.slice(migration.indexOf('\ndo $$') + 1);
  const mark = async (id: string) => must(await world.admin.from('carrier_loads').update({ tier: 'Stale' }).eq('actor_id', id).select('actor_id'));

  it('puts a stale word right with no log line, and leaves a retired campaign alone', async () => {
    const id = await newCharacter('Godwit');
    await add(id, 101);
    const before = await linesOf(id);
    await mark(id);
    runSql(sqlTarget(), lastStep);
    expect([await wordOf(id), await linesOf(id)]).toEqual(['Full-handed', before]);

    await mark(id);
    must(await world.admin.from('campaigns').update({ retired_at: new Date().toISOString() } as never).eq('id', campaignId).select('id'));
    runSql(sqlTarget(), lastStep);
    expect(await wordOf(id)).toBe('Stale');
    must(await world.admin.from('campaigns').update({ retired_at: null } as never).eq('id', campaignId).select('id'));
  });
});
