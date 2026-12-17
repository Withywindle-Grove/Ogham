// Keep lit goes (#1132): the stand-in database burns lights out as supabase/migrations/…_keep_lit_goes_1132.sql does,
// so the journey tests that click through the app stand on the same ground. Invented names only. Purposes:
//   A rushlight stored as kept lit burns out with the clock and stays out: the one that burnt is used up, no other is
//   taken from the pack, and nothing lights it again.
//   A reed lamp stored as kept lit burns out and stays out: no flask is used, and its line is marked as needing fuel.
import { beforeEach, describe, expect, it } from 'vitest';
import { createFakeDb, type FakeWorld } from './fakeDb.ts';

const TURN = 600;

let world: FakeWorld;
let gm: string;
let sam: string;
let campaign: string;
let wren: string;

beforeEach(() => {
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
});

const carry = (id: string, name: string, qty: number, extra: Record<string, unknown>) =>
  world.tables.inventory_lines.push({ id, campaign_id: campaign, actor_id: wren, location_id: null, name, category: 'light', qty, stack: 10, approval: 'approved', item_data: {}, source_entry_id: null, version: 1, ...extra });
const lightOf = () => world.tables.character_lights.find((l) => l.actor_id === wren)!;
const lineOf = (id: string) => world.tables.inventory_lines.find((l) => l.id === id);

/** Sam lights Wren's light from a line and stores it as kept lit, as the old switch did. */
async function lightKept(line: string, type: string, name: string, consumed: boolean, fuel: string | null) {
  world.signInAs(sam);
  const lit = await world.db.rpc('light_light', { actor: wren, line, light_type: type, light_name: name, burn_seconds: 4 * TURN, warn_seconds: TURN, consumed, fuel_item: fuel });
  expect(lit.error).toBeNull();
  const kept = await world.db.rpc('keep_light_lit', { actor: wren, keep: true });
  expect(kept.error).toBeNull();
  expect(lightOf().keep_lit).toBe(true);
}

/** The GM's clock moves on; lights burn out in the same move. */
async function gmMoves(turns: number) {
  world.signInAs(gm);
  const moved = await world.db.rpc('advance_clock', { campaign, by_seconds: turns * TURN });
  expect(moved.error).toBeNull();
}

describe('Keep lit goes (#1132): the stand-in burns a kept light out', () => {
  it('leaves a kept rushlight out: the one that burnt is used up, no other is taken', async () => {
    carry('line-rush', 'Rushlights', 3, { item_data: { lightTypeId: 'rushlight' } });
    await lightKept('line-rush', 'rushlight', 'Rushlight', true, null);
    await gmMoves(5);
    expect(lightOf()).toMatchObject({ lit_at: null, out_at: 4 * TURN, keep_lit: true });
    expect(lineOf('line-rush')?.qty).toBe(2);
  });

  it('leaves a kept reed lamp out: no flask used, its line marked as needing fuel', async () => {
    carry('line-lamp', 'Reed lamp', 1, { item_data: { lightTypeId: 'reed-lamp' } });
    carry('line-oil', 'Fen oil', 2, { source_entry_id: 'fen-oil' });
    await lightKept('line-lamp', 'reed-lamp', 'Reed lamp', false, 'fen-oil');
    await gmMoves(9);
    expect(lightOf()).toMatchObject({ lit_at: null, out_at: 4 * TURN });
    expect(lineOf('line-oil')?.qty).toBe(2);
    expect(lineOf('line-lamp')?.needs_fuel).toBe(true);
  });
});
