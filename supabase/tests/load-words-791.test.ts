// Ticket #791 (FX3-17, spec fixes-loop-3): the database's load words follow the app's burden levels
// (supabase/migrations/20261210120000_load_words_791.sql). TEST project only (CI: a local Supabase); invented content.
//   Purpose: the app and the database read the same stack of two packs and give a character the same level for the same
//   load, in the kept load line and in the log's "… is now <level>" line. The stack holds the three cases the app learnt
//   in fixes loop 2 (FX2-5, #746): the higher pack's rules set of the same id gives no coin levels, so the lower pack's
//   levels are read; a level with no label is kept and named from the higher pack's `levelNames`; a level whose label
//   only says its own limit ("Up to 400 coins") is renamed from that list too.
//   And (20261210130000_load_words_unnamed_791.sql, Francis's ruling of 10 Dec, "Match the app exactly"): a load moving
//   into a level with no name anywhere clears the kept word as the tile reads none, writes no "is now" line, and travel
//   reads that level's speed, as the sheet does.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadCampaignSetting } from '../../src/app/campaignSetting.ts';
import { tierWords } from '../../src/app/packHelpers.ts';
import type { Db } from '../../src/core/supabase.ts';
import { loadInventory } from '../../src/modules/inventory/inventory.ts';
import { carrierLoad } from '../../src/modules/inventory/packView.ts';
import { speedOf } from '../../src/modules/inventory/encumbrance.ts';
import { speedFromTier } from '../../src/app/travelView.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
let campaignId: string;
const made: string[] = [];

/** The lower pack's levels: one with no label, one whose label is its own limit, one named. */
const LOWER = {
  encumbrance: {
    coin: {
      maxLoadCoin: 600,
      tiers: [
        { label: 'Bowed', max: 600, movement: '20 ft' },
        { max: 200, movement: '40 ft' },
        { label: 'Up to 400 coins', max: 400, movement: '30 ft' },
      ],
    },
  },
};
/** The higher pack's rules set of the same id: its names for the levels, and no coin levels of its own. */
const HIGHER = { encumbrance: { heading: 'Burden', levelNames: ['Nimble', 'Laden', 'Weighed down'], armour: { maxLoadCoin: 800, movement: [] } } };

async function makePack(name: string, rules: Record<string, unknown>, entry = 'fen-load'): Promise<string> {
  const id = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name }).select('id').single()).id as string;
  made.push(id);
  must(await world.admin.from('library_entries').insert({ pack_id: id, kind: 'rulesSet', pack_entry_id: entry, name: 'Fen load', data: { id: entry, name: 'Fen load', ...rules } }).select('id'));
  return id;
}

beforeAll(async () => {
  world = await buildWorld();
  const lower = await makePack('Fen load', LOWER);
  const higher = await makePack('Reed names', HIGHER);
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Lamp Road', created_by: world.gm.id, settings: { encumbrance: { mode: 'coin' } } }).select('id').single()).id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' },
      ])
      .select(),
  );
  must(
    await world.admin
      .from('campaign_packs')
      .insert([
        { campaign_id: campaignId, pack_id: lower, option_choices: {}, priority: 1 },
        { campaign_id: campaignId, pack_id: higher, option_choices: {}, priority: 2 },
      ])
      .select(),
  );
}, 300_000);

afterAll(async () => {
  for (const id of made) await world.admin.from('packs').delete().eq('id', id);
  await tearDownWorld(world);
}, 60_000);

/** A new character carrying one thing of this weight: the database's kept word, its last log line's word, and the app's. */
async function wordsFor(weight: number): Promise<{ kept: unknown; logged: unknown; app: string }> {
  const actorId = must(
    await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name: 'Sedge', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved' }).select('id').single(),
  ).id as string;
  must(await world.admin.from('inventory_lines').insert({ campaign_id: campaignId, actor_id: actorId, name: 'Reed bundle', category: 'gear', weight_coin: weight, qty: 1, how_got: 'found' }).select('id'));
  const [kept] = must(await world.admin.from('carrier_loads').select('tier').eq('actor_id', actorId));
  const lines = must(await world.admin.from('events').select('after').eq('type', 'load.tier').eq('target_id', actorId).order('seq', { ascending: false }).limit(1));
  const db = world.gm.db as unknown as Db;
  const setting = await loadCampaignSetting(db, world.gm.id, campaignId);
  const inventory = await loadInventory(db, campaignId);
  const app = tierWords(carrierLoad(inventory!.lines, actorId, setting!.encumbrance, 'coin', null, null));
  return { kept: kept?.tier, logged: (lines[0]?.after as { tier?: unknown } | undefined)?.tier ?? null, app };
}

describe("the database's load words follow the app's burden levels (#791)", () => {
  it('a load in the level with no label reads its name from the higher pack, in the kept line and in the app alike', async () => {
    // The first level is also an empty pack's, so the character starts there and no "is now" line is written.
    expect(await wordsFor(100)).toEqual({ kept: 'Nimble', logged: null, app: 'Nimble' });
  });

  it("a load in the level whose label only says its limit reads the level's name, and the log line says it too", async () => {
    expect(await wordsFor(300)).toEqual({ kept: 'Laden', logged: 'Laden', app: 'Laden' });
  });

  it('a load in a level with its own name keeps that name, though the higher pack lists another', async () => {
    expect(await wordsFor(500)).toEqual({ kept: 'Bowed', logged: 'Bowed', app: 'Bowed' });
  });
});

describe('a level with no name anywhere reads as the app reads it (#791, ruled 10 Dec)', () => {
  /** One pack, no `levelNames` anywhere: a named level, one with no label between, a named one. */
  const PLAIN = {
    encumbrance: {
      coin: {
        maxLoadCoin: 600,
        tiers: [
          { label: 'Light', max: 200, movement: '40 ft' },
          { max: 400, movement: '30 ft' },
          { label: 'Bowed', max: 600, movement: '20 ft' },
        ],
      },
    },
  };
  let plainCampaign: string;

  beforeAll(async () => {
    const pack = await makePack('Marsh load', PLAIN, 'marsh-load');
    plainCampaign = must(await world.admin.from('campaigns').insert({ name: 'The Peat Road', created_by: world.gm.id, settings: { encumbrance: { mode: 'coin' } } }).select('id').single()).id as string;
    must(
      await world.admin
        .from('members')
        .insert([
          { campaign_id: plainCampaign, user_id: world.gm.id, base_role: 'gm' },
          { campaign_id: plainCampaign, user_id: world.playerA.id, base_role: 'player' },
        ])
        .select(),
    );
    must(await world.admin.from('campaign_packs').insert({ campaign_id: plainCampaign, pack_id: pack, option_choices: {}, priority: 1 }).select());
  }, 300_000);

  // Purpose: a character moving from a named level into the unnamed one keeps no word (the tile reads none), gets no
  // "is now" line, and travel reads the unnamed level's speed, the sheet's; moving on to a named level logs it again.
  it('clears the kept word, writes no line, and gives travel the speed the sheet gives', async () => {
    const actorId = must(
      await world.admin.from('actors').insert({ campaign_id: plainCampaign, kind: 'pc', name: 'Rush', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved' }).select('id').single(),
    ).id as string;
    const lineId = must(
      await world.admin.from('inventory_lines').insert({ campaign_id: plainCampaign, actor_id: actorId, name: 'Peat sack', category: 'gear', weight_coin: 100, qty: 1, how_got: 'found' }).select('id').single(),
    ).id as string;
    const db = world.gm.db as unknown as Db;
    const setting = await loadCampaignSetting(db, world.gm.id, plainCampaign);
    const read = async () => {
      const [kept] = must(await world.admin.from('carrier_loads').select('tier').eq('actor_id', actorId));
      const logged = must(await world.admin.from('events').select('after').eq('type', 'load.tier').eq('target_id', actorId).order('seq', { ascending: true }));
      const load = carrierLoad((await loadInventory(db, plainCampaign))!.lines, actorId, setting!.encumbrance, 'coin', null, null);
      const tier = String(kept?.tier);
      return { kept: tier, logged: logged.map((l) => (l.after as { tier?: unknown }).tier), app: tierWords(load), travel: speedFromTier(setting!.encumbrance, 'coin', tier), sheet: speedOf(load) };
    };
    expect(await read()).toEqual({ kept: 'Light', logged: [], app: 'Light', travel: 40, sheet: 40 });

    must(await world.admin.from('inventory_lines').update({ qty: 3 }).eq('id', lineId).select('id'));
    expect(await read()).toEqual({ kept: '', logged: [], app: '', travel: 30, sheet: 30 });

    must(await world.admin.from('inventory_lines').update({ qty: 5 }).eq('id', lineId).select('id'));
    expect(await read()).toEqual({ kept: 'Bowed', logged: ['Bowed'], app: 'Bowed', travel: 20, sheet: 20 });
  });
});
