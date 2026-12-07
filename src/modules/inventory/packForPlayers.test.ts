// The Pack tab's one read, turned into what each of the tab's own reads gave (perf P5, #729;
// docs/specs/performance-store.md, The read functions). Pure, and through the fake database; invented names and coins
// only (hard rule 2). What it checks, in plain words:
//   1. The answer's parts read as loadTreasureSwitches, loadPurse and loadStashCoin give them: each character's switch;
//      a character's coin and a stash's coin by their owner, whole numbers of 1 or more only.
//   2. The answer has no part when someone is named (the GM's view as a player, ⚑ 17): no tab, not an empty one.
//   3. Through the fake database: the player's read equals, part by part, what today's reads give that player (their
//      own coin, the stash's, and no other living character's); a refusal is 'refused', and an error is no answer (null).
import { describe, expect, it } from 'vitest';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { packForPlayersOf, readPackForPlayers } from './packForPlayers.ts';
import { loadPurse, loadStashCoin } from './purse.ts';
import { loadTreasureSwitches } from './treasureSwitch.ts';

describe("the Pack tab's one read (P5)", () => {
  // Purpose 1.
  it("reads each part as the tab's own read gives it", () => {
    const pack = packForPlayersOf({
      role: 'player',
      parts: {
        treasure_switches: [{ id: 'wren', carrying_treasure: true }, { id: 'ash', carrying_treasure: null }],
        purses: [
          { id: 'p1', actor_id: 'wren', location_id: null, coins: { heron: 30, crown: 0, bit: 2.5 } },
          { id: 'p2', actor_id: null, location_id: 'stash', coins: { crown: 7 } },
          { id: 'p3', actor_id: 'reed', location_id: null, coins: null },
        ],
      },
    })!;
    expect(pack.role).toBe('player');
    expect(pack.treasure).toEqual(new Map([['wren', true], ['ash', null]]));
    expect(pack.purses).toEqual(new Map([['wren', { heron: 30 }], ['reed', {}]]));
    expect(pack.stashCoins).toEqual(new Map([['stash', { crown: 7 }]]));
  });

  // Purpose 2.
  it('has no tab when the answer has no part', () => {
    expect(packForPlayersOf({ role: 'gm', parts: {} })).toBeNull();
  });

  // Purpose 3.
  it("gives the player, through the fake database, exactly today's reads; refused and no answer told apart", async () => {
    const world = createFakeDb();
    const gm = world.addPerson('priya@weirs.example', 'Priya');
    const sam = world.addPerson('sam@weirs.example', 'Sam');
    const tess = world.addPerson('tess@weirs.example', 'Tess');
    const campaign = world.addCampaign('The Eel Weirs', gm);
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    const moss = world.addCharacter(campaign, 'Moss', { ownerId: tess });
    world.addMember(campaign, sam, 'player', wren);
    world.addMember(campaign, tess, 'player', moss);
    // The purse rows are made on the first read; then each holds coin.
    world.signInAs(gm);
    await world.db.from('purses' as never).select('*');
    world.tables.purses.find((p) => p.actor_id === wren)!.coins = { heron: 30 };
    world.tables.purses.find((p) => p.actor_id === moss)!.coins = { crown: 7 };
    const stashPurse = world.tables.purses.find((p) => p.location_id !== null)!;
    stashPurse.coins = { bit: 4 };
    const stash = String(stashPurse.location_id);
    world.tables.actors.find((a) => a.id === wren)!.carrying_treasure = true;
    world.signInAs(sam);
    const read = await readPackForPlayers(world.db, campaign);
    if (!read || read === 'refused') throw new Error('no answer');
    const pack = read.value;
    expect(pack.treasure).toEqual(await loadTreasureSwitches(world.db, campaign));
    expect(pack.purses.get(wren)).toEqual(await loadPurse(world.db, campaign, wren));
    expect(pack.purses.get(wren)).toEqual({ heron: 30 });
    expect(pack.stashCoins.get(stash)).toEqual(await loadStashCoin(world.db, campaign, stash));
    expect(pack.stashCoins.get(stash)).toEqual({ bit: 4 });
    // Moss's purse is Tess's: her read rule sends Sam none, here as on his own read.
    expect(pack.purses.has(moss)).toBe(false);
    expect(await loadPurse(world.db, campaign, moss)).toBeNull();
    // Someone outside the campaign: refused.
    const outsider = world.addPerson('ola@weirs.example', 'Ola');
    world.signInAs(outsider);
    expect(await readPackForPlayers(world.db, campaign)).toBe('refused');
    // An error is no answer.
    const failing = { rpc: async () => ({ data: null, error: { message: 'Failed to fetch' } }) } as unknown as Parameters<typeof readPackForPlayers>[0];
    expect(await readPackForPlayers(failing, campaign)).toBeNull();
  });
});
