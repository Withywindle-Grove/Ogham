import { describe, expect, it } from 'vitest';
import { carriedLoad, combineEncumbrance, speedOf } from '../modules/inventory/encumbrance.ts';
import { nameLevels } from '../modules/inventory/burdenWords.ts';
import type { Mode } from '../modules/expedition/modes.ts';
import type { Db } from '../core/supabase.ts';
import type { Marcher } from '../modules/expedition/marchingPlay.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { loadPlayersTurnDistance, loadTurnTravellers, speedFromTier, terrainOf } from './travelView.ts';

// Invented tiers: a carrier's load tier carries its movement as the pack words it ("115 ft", "Move 95 ft (25 ft)").
const coinTiers = [
  { label: 'Light', max: 450, effect: 'Nothing slows you', movement: '115 ft' },
  { label: 'Heavy', max: 900, effect: 'You labour', movement: 'Move 95 ft (25 ft)' },
  { label: 'Stuffed', max: 1200, effect: 'You crawl' },
];
const slotTiers = [
  { label: 'Few things', maxSlots: 8, effect: '', movement: '55 ft' },
  { label: 'Many things', maxSlots: 14, effect: '', movement: '25 ft' },
];
const rules = combineEncumbrance([
  { mode: 'coin', coin: { tiers: coinTiers }, slot: { tiers: slotTiers }, armour: { movement: [{ armour: 'none', withoutTreasure: '115 ft', withTreasure: '95 ft' }] } },
]);

describe('speedFromTier', () => {
  // Purpose: in coin mode a carrier's speed is the first whole number in the movement of the tier they stand in.
  it('reads the first number of the matching tier in coin mode', () => {
    expect(speedFromTier(rules, 'coin', 'Light')).toBe(115);
    expect(speedFromTier(rules, 'coin', 'Heavy')).toBe(95);
  });

  // Purpose: in slot mode the same reading works on the slot tiers, not the coin ones.
  it('reads the first number of the matching tier in slot mode', () => {
    expect(speedFromTier(rules, 'slot', 'Few things')).toBe(55);
    expect(speedFromTier(rules, 'slot', 'Many things')).toBe(25);
    expect(speedFromTier(rules, 'slot', 'Light')).toBeNull();
  });

  // Purpose: in armour mode the database's line is "Move " and the armour row's movement, so the speed is its first
  // whole number, the same as speedOf reads from the load; over the limit (no number) leaves it to the GM.
  it("reads the armour row's movement in armour mode, as speedOf does", () => {
    const load = carriedLoad([], rules, 'armour');
    expect(load.mode === 'armour' && load.movement).toBe('115 ft');
    expect(speedFromTier(rules, 'armour', `Move ${load.mode === 'armour' ? load.movement : ''}`)).toBe(speedOf(load));
    expect(speedFromTier(rules, 'armour', 'Move 115 ft')).toBe(115);
    expect(speedFromTier(rules, 'armour', "Move 95' (25')")).toBe(95);
    expect(speedFromTier(rules, 'armour', 'Over the limit')).toBeNull();
    expect(speedFromTier(rules, 'armour', '')).toBeNull();
  });

  // Purpose: with no load tracked, an unknown tier, no tier or a tier with no movement, the budget asks the GM.
  it('is null in armour mode without a move line, for "not tracked", for an unknown tier, for no tier and for a tier with no movement', () => {
    expect(speedFromTier(rules, 'armour', 'Light')).toBeNull();
    expect(speedFromTier(rules, 'none', 'Light')).toBeNull();
    expect(speedFromTier(rules, 'coin', 'Bottomless')).toBeNull();
    expect(speedFromTier(rules, 'coin', null)).toBeNull();
    expect(speedFromTier(rules, 'coin', 'Stuffed')).toBeNull();
  });

  // Purpose: a coin level renamed from a pack's levelNames (fx2-17) still gives its speed from the word the database
  // keeps for it, its label as the pack wrote it; a level with a name of its own keeps reading by that name (#764,
  // review comment 7514656817, item 1).
  it("reads a renamed level's speed from the database's word, and an unrenamed level's from its own name", () => {
    const kept = nameLevels(rules, [{ pack: 'Fen rules', section: { coin: { tiers: coinTiers }, levelNames: ['A', 'B', 'C'] } }]);
    expect(kept.coin?.tiers.map((t) => t.label)).toEqual(['Light', 'Heavy', 'Stuffed']);
    expect(speedFromTier(kept, 'coin', 'Light')).toBe(115);
    expect(speedFromTier(kept, 'coin', 'Heavy')).toBe(95);
    const own = { mode: 'coin', coin: { tiers: [{ label: 'Up to 450 coins', max: 450, effect: '', movement: '115 ft' }, { label: 'Up to 900 coins', max: 900, effect: '', movement: '95 ft' }] } };
    const named = nameLevels(combineEncumbrance([own]), [{ pack: 'Fen rules', section: { ...own, levelNames: ['Unburdened', 'Laden'] } }]);
    expect(named.coin?.tiers.map((t) => t.label)).toEqual(['Unburdened', 'Laden']);
    expect(speedFromTier(named, 'coin', 'Up to 450 coins')).toBe(115);
    expect(speedFromTier(named, 'coin', 'Up to 900 coins')).toBe(95);
  });

  // Purpose: a rules set that gives no tiers at all leaves every speed unknown instead of throwing.
  it('is null when the rules give no tiers', () => {
    expect(speedFromTier(combineEncumbrance([]), 'coin', 'Light')).toBeNull();
  });
});

describe('terrainOf', () => {
  const mode = { terrain: [{ id: 'bog', name: 'Bog' }, { id: 'sedge', name: 'Sedge' }] } as unknown as Pick<Mode, 'terrain'>;

  // Purpose: a terrain id finds the mode's terrain of that id.
  it('finds a terrain by id', () => {
    expect(terrainOf(mode, 'sedge')?.name).toBe('Sedge');
  });

  // Purpose: no id, or an id the pack doesn't have, is "no terrain" rather than an error.
  it('is null for no id and for an id the pack lacks', () => {
    expect(terrainOf(mode, null)).toBeNull();
    expect(terrainOf(mode, undefined)).toBeNull();
    expect(terrainOf(mode, 'glacier')).toBeNull();
  });
});

describe("the travellers of the feet left on the GM's map (DT1; #946)", () => {
  const marcher = (id: string, name: string, archived = false): Marcher => ({ id, campaignId: 'c', name, kind: 'pc', ownerUserId: null, level: 1, hpCurrent: 4, hpMax: 4, archived });
  const party = [marcher('wenna', 'Wenna'), marcher('orrin', 'Orrin'), marcher('pell', 'Pell'), marcher('gone', 'Gone', true)];
  const setting = (rulesSets: Record<string, unknown>[]) => ({ rulesSets, encumbrance: rules }) as unknown as CampaignSetting;

  // Purpose: with a load tracked, each member's speed is the one their load gives, as the travel card reads it; an
  // archived character is left out and each member is in their own group.
  it("reads each member's speed from their load, by group", async () => {
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const campaign = world.addCampaign('The Gull Tower', gm);
    world.signInAs(gm);
    const wenna = world.addCharacter(campaign, 'Wenna', { approval: 'approved' });
    const orrin = world.addCharacter(campaign, 'Orrin', { approval: 'approved' });
    const pell = world.addCharacter(campaign, 'Pell', { approval: 'approved' });
    world.tables.carrier_loads.push({ actor_id: wenna, campaign_id: campaign, tier: 'Light', load: 0, version: 1 }, { actor_id: orrin, campaign_id: campaign, tier: 'Heavy', load: 0, version: 1 });
    const marchers = [marcher(wenna, 'Wenna'), marcher(orrin, 'Orrin'), marcher(pell, 'Pell'), marcher('gone', 'Gone', true)];
    const found = await loadTurnTravellers(world.db as unknown as Db, campaign, setting([]), { encumbrance: { mode: 'coin' } }, new Map([[orrin, 2]]), marchers);
    expect(found.get(1)).toEqual([
      { id: wenna, name: 'Wenna', ownerUserId: null, speed: 115 },
      { id: pell, name: 'Pell', ownerUserId: null, speed: null },
    ]);
    expect(found.get(2)).toEqual([{ id: orrin, name: 'Orrin', ownerUserId: null, speed: 95 }]);
  });

  // Purpose (#1020): with two levels that have no name the database's word is the same for both, so the GM's device reads
  // the level from each load; a player's device does so for its own character and leaves the other's speed unknown.
  // Where every word tells its level, no pack is read.
  it('reads the level by the load where two levels have no name', async () => {
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Gull Tower', gm);
    const wenna = world.addCharacter(campaign, 'Wenna', { approval: 'approved', ownerId: sam });
    const orrin = world.addCharacter(campaign, 'Orrin', { approval: 'approved' });
    world.addMember(campaign, sam, 'player', wenna);
    world.signInAs(gm);
    await world.db.from('purses' as never).select('*'); // the purse rows are made on the first read
    const coins = (actor: string, n: number) => (world.tables.purses.find((p) => p.actor_id === actor)!.coins = { heron: n });
    coins(wenna, 700);
    coins(orrin, 350);
    world.tables.carrier_loads.push(...[wenna, orrin].map((actor_id) => ({ actor_id, campaign_id: campaign, tier: '', load: 0, version: 1 })));
    const unnamed = (last: string) => combineEncumbrance([{ mode: 'coin', coin: { maxLoadCoin: 900, tiers: [{ label: 'Spry', max: 300, movement: '60 ft' }, { label: '', max: 600, movement: '45 ft' }, { label: last, max: 900, movement: '20 ft' }] } }]);
    const marchers = [{ ...marcher(wenna, 'Wenna'), ownerUserId: sam }, marcher(orrin, 'Orrin')];
    const read = async (encumbrance: ReturnType<typeof unnamed>, viewer: { userId: string; gm: boolean }) => {
      const tables: string[] = [];
      const db = new Proxy(world.db, { get: (target, key, receiver) => (key === 'from' ? (name: string) => (tables.push(name), target.from(name as never)) : Reflect.get(target, key, receiver)) });
      const found = await loadTurnTravellers(db as unknown as Db, campaign, { rulesSets: [], encumbrance } as unknown as CampaignSetting, { encumbrance: { mode: 'coin' } }, new Map(), marchers, viewer);
      return { speeds: found.get(1)!.map((t) => t.speed), purses: tables.includes('purses') };
    };
    expect(await read(unnamed(''), { userId: gm, gm: true })).toEqual({ speeds: [20, 45], purses: true });
    expect(await read(unnamed('Bent'), { userId: gm, gm: true })).toEqual({ speeds: [45, 45], purses: false });
    world.signInAs(sam);
    expect(await read(unnamed(''), { userId: sam, gm: false })).toEqual({ speeds: [20, null], purses: true });
    // In slots with no coin counted, the lines tell another's load too, and every member may read those.
    const slots = combineEncumbrance([{ mode: 'slot', slot: { tiers: [{ label: '', maxSlots: 4, movement: '45 ft' }, { label: '', maxSlots: 9, movement: '20 ft' }] } }]);
    const bySlots = await loadTurnTravellers(world.db as unknown as Db, campaign, { rulesSets: [], encumbrance: slots } as unknown as CampaignSetting, { encumbrance: { mode: 'slot' } }, new Map(), marchers, { userId: sam, gm: false });
    expect(bySlots.get(1)!.map((t) => t.speed)).toEqual([45, 45]);
  });

  // Purpose (#1020, the review of PR 2717): when what the load is read from can't be read, nobody's speed is known, as when
  // the words can't be: the budget takes the slowest known speed, and one left out would give the group too much.
  it('knows no speed at all when a load it needs cannot be read', async () => {
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const campaign = world.addCampaign('The Gull Tower', gm);
    world.signInAs(gm);
    const wenna = world.addCharacter(campaign, 'Wenna', { approval: 'approved' });
    const orrin = world.addCharacter(campaign, 'Orrin', { approval: 'approved' });
    await world.db.from('purses' as never).select('*'); // the purse rows are made on the first read
    world.tables.carrier_loads.push({ actor_id: wenna, campaign_id: campaign, tier: 'Spry', load: 0, version: 1 }, { actor_id: orrin, campaign_id: campaign, tier: '', load: 0, version: 1 });
    const encumbrance = combineEncumbrance([{ mode: 'coin', coin: { maxLoadCoin: 900, tiers: [{ label: 'Spry', max: 300, movement: '60 ft' }, { label: '', max: 600, movement: '45 ft' }, { label: '', max: 900, movement: '20 ft' }] } }]);
    const speeds = async () => (await loadTurnTravellers(world.db as unknown as Db, campaign, { rulesSets: [], encumbrance } as unknown as CampaignSetting, { encumbrance: { mode: 'coin' } }, new Map(), [marcher(wenna, 'Wenna'), marcher(orrin, 'Orrin')])).get(1)!.map((t) => t.speed);
    expect((await speeds())[0]).toBe(60);
    for (const table of ['purses', 'inventory_lines'] as const) {
      world.failTable(table, 'no answer');
      expect(await speeds()).toEqual([null, null]);
      world.failTable(table, null);
    }
  });

  // Purpose (#1872): with slot bands that count coin and a score, the coin and the score are read and set the speed; when
  // either read fails the speed is unknown, never that of an empty purse; bands that count neither need no such read.
  it('counts coin and the score with slot bands, and gives no speed when one of them cannot be read', async () => {
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const campaign = world.addCampaign('The Gull Tower', gm);
    world.signInAs(gm);
    const wenna = world.addCharacter(campaign, 'Wenna', { approval: 'approved' });
    await world.db.from('purses' as never).select('*'); // the purse rows are made on the first read
    world.tables.purses.find((p) => p.actor_id === wenna)!.coins = { heron: 201 };
    const bands = { equipped: [{ maxSlots: 4, speed: 50 }], stowed: [{ maxSlots: 2, speed: 50 }, { maxSlots: 6, speed: 15 }] };
    const speed = async (section: Record<string, unknown>) => {
      const banded = { rulesSets: [], encumbrance: combineEncumbrance([{ mode: 'slot', ...section }]) } as unknown as CampaignSetting;
      return (await loadTurnTravellers(world.db as unknown as Db, campaign, banded, { encumbrance: { mode: 'slot' } }, new Map(), [marcher(wenna, 'Wenna')])).get(1)![0]!.speed;
    };
    const counted = { slot: { bands, coinsPerSlot: 100 } };
    const scored = { ...counted, scoreLimit: { ability: 'GRIT', table: [{ min: 13, add: 1 }] } };
    Object.assign(world.tables.actors.find((a) => a.id === wenna)!, { fields: { grit: 13 } });
    expect(await speed({ slot: { bands } })).toBe(50);
    expect(await speed(counted)).toBe(15); // 3 slots of coin, past 2
    expect(await speed(scored)).toBe(50); // the score makes it 3
    world.failTable('purses', 'no answer');
    expect(await speed(counted)).toBeNull();
    expect(await speed({ slot: { bands } })).toBe(50);
    world.failTable('purses', null);
    world.failTable('actors', 'no answer');
    expect(await speed(scored)).toBeNull();
    expect(await speed(counted)).toBe(15);
  });

  // Purpose: where the campaign tracks no load, everyone moves at the setting's own speed, so the tile still has a figure.
  it("gives everyone the setting's own speed when no load is tracked", async () => {
    const world = createFakeDb();
    const found = await loadTurnTravellers(world.db as unknown as Db, 'c', setting([{ movement: { default: 90 } }]), {}, new Map(), party);
    expect(found.get(1)!.map((t) => t.speed)).toEqual([90, 90, 90]);
  });

  // Purpose (SB23, #1794): on a player's device the slowest of the group's own members sets how far a turn goes, and
  // where one of them has no speed that this device may read there is no figure, not the others' figure.
  it("gives a player the group's distance only where every member's speed is known", async () => {
    const world = createFakeDb();
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const campaign = world.addCampaign('The Gull Tower', gm);
    const player = world.addPerson('wenna@lantern.example', 'Wenna');
    world.addMember(campaign, player, 'player');
    world.signInAs(gm);
    const wenna = world.addCharacter(campaign, 'Wenna', { approval: 'approved' });
    const orrin = world.addCharacter(campaign, 'Orrin', { approval: 'approved' });
    const pell = world.addCharacter(campaign, 'Pell', { approval: 'approved' });
    world.tables.carrier_loads.push({ actor_id: wenna, campaign_id: campaign, tier: 'Light', load: 0, version: 1 }, { actor_id: orrin, campaign_id: campaign, tier: 'Heavy', load: 0, version: 1 });
    world.signInAs(player);
    const marchers = [marcher(wenna, 'Wenna'), marcher(orrin, 'Orrin'), marcher(pell, 'Pell')];
    const turn = (groups: [string, number][], group: number) =>
      loadPlayersTurnDistance(world.db as unknown as Db, campaign, setting([]), { encumbrance: { mode: 'coin' } }, new Map(groups), marchers, { perStep: { formula: 'speed', familiarFormula: 'speed * 2', unit: 'ft' }, group, userId: player });
    expect(await turn([[pell, 2]], 1)).toBe(95);
    expect(await turn([[orrin, 2], [pell, 2]], 1)).toBe(115);
    expect(await turn([], 1)).toBeNull();
    expect(await turn([[pell, 2]], 2)).toBeNull();
  });
});
