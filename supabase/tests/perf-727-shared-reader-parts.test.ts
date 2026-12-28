// The shared readers' parts in the players' one read (Perf P3b, #727; docs/specs/performance-store.md, The store (the
// five shared readers), The read functions and Seam 1; rulings pa-1, pa-5, pa-9; sitting B ⚑ 14, ⚑ 17; hard rule 5).
// Tested on what the DATABASE sends, never on what a screen draws. TEST project or CI's local database; invented names
// and words only.
//
// The fixture: the core world (the GM, player A with Wren, player B with Ash), messages both ways in each thread (one
// taken back), lines in each pack and in the stash (one pointing at a truth), a play row for each character and a finds
// mark for Wren. What it checks:
//   * each player's new parts equal, part by part, what today's reads give that player (each read as the screen made
//     it), and between the two players every part sends real rows;
//   * the campaign's name and sigil id come with its mode;
//   * the GM reading as a player gets none of the new parts (they would be his rows, not the player's, ⚑ 17);
//   * a player never gets the other player's messages.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { smallReadsAsTheWhole } from './sceneSmallReads.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaignId = '';

const TO_WREN = 'The weir gate sticks at the third turn.';
const FROM_WREN = 'Can Wren take the ferry at dawn?';
const TO_ASH = 'Ash hears the eel-wife singing.';
const TAKEN_BACK = 'Never mind the ferry.';

/** The new parts, each named as the answer names it. */
const PARTS = ['messages', 'actors', 'character_play', 'inventory_lines', 'stashes', 'item_truths', 'finds_seen', 'members', 'purses'] as const;

const MESSAGE_COLUMNS = 'id, campaign_id, actor_id, player_user_id, from_gm, sender_user_id, body, attachment_name, attachment_type, attachment_size, disappears, read_at, created_at';
const LINE_COLUMNS =
  'id, campaign_id, actor_id, location_id, library_entry_id, name, category, weight_coin, slots, stack, qty, container_line_id, equipped, how_got, cost, notes, item_data, source_pack_id, source_entry_id, charges_left, charges_hidden, charges_used, spent_shown, pinned, at_hand_hidden, approval, per_units, version, base_armour_id, needs_fuel, fuel_left_seconds, mode_id, identified, appears_as, noticed, revealed_fields, conditions';

interface Answer {
  role: string;
  as_player: string | null;
  campaign: Record<string, unknown>;
  parts: Record<string, unknown>;
}
const sceneOf = async (person: Person, asPlayer?: string) =>
  must(await person.db.rpc('scene_for_players', asPlayer ? { campaign: campaignId, as_player: asPlayer } : { campaign: campaignId })) as Answer;

/** Rows in a stable order (by the named key), so two reads with no order of their own compare. */
const sorted = (rows: unknown, key = 'id') => [...((rows ?? []) as Record<string, unknown>[])].sort((a, b) => String(a[key]).localeCompare(String(b[key])));
const KEY: Record<string, string> = { character_play: 'actor_id', finds_seen: 'actor_id', members: 'user_id', item_truths: 'line_id' };

/** What today's reads give this person, one read each, as the screens made them. */
async function todaysReads(person: Person): Promise<Record<string, unknown>> {
  const db = person.db;
  const c = campaignId;
  return {
    // Ordered reads: compared in their own order.
    messages: must(await db.from('messages').select(MESSAGE_COLUMNS).eq('campaign_id', c).eq('undone', false).order('created_at', { ascending: true }).limit(500)),
    actors: must(await db.from('actors').select('id, campaign_id, name, kind, owner_type, owner_user_id, approval, status').eq('campaign_id', c).order('name')),
    inventory_lines: must(await db.from('inventory_lines').select(LINE_COLUMNS).eq('campaign_id', c).order('created_at')),
    // Unordered reads: compared by key.
    character_play: sorted(must(await db.from('character_play').select('actor_id, pins, prepared, uses_spent, ac_override, form_id, chosen, spells_cast, rested_once').eq('campaign_id', c)), 'actor_id'),
    stashes: sorted(must(await db.from('locations').select('id, name').eq('campaign_id', c).eq('kind', 'stash'))),
    item_truths: sorted(must(await db.rpc('item_truths', { campaign: c })), 'line_id'),
    finds_seen: sorted(must(await db.from('finds_seen').select('actor_id, seen_at').eq('campaign_id', c)), 'actor_id'),
    members: sorted(must(await db.from('members').select('user_id, base_role').eq('campaign_id', c)), 'user_id'),
    purses: sorted(must(await db.from('purses').select('id, actor_id').eq('campaign_id', c))),
  };
}

/** The answer's new parts, the unordered ones in the same stable order. */
function newParts(answer: Answer): Record<string, unknown> {
  const ordered = new Set(['messages', 'actors', 'inventory_lines']);
  return Object.fromEntries(PARTS.map((name) => [name, ordered.has(name) ? answer.parts[name] : sorted(answer.parts[name], KEY[name] ?? 'id')]));
}

const insert = async (table: string, row: Record<string, unknown>) => {
  const made = await world.admin.from(table).insert({ campaign_id: campaignId, ...row }).select('id').single();
  if (made.error) throw new Error(`${table}: ${made.error.message}`);
  return made.data.id as string;
};
const message = (row: Record<string, unknown>) => insert('messages', { disappears: false, ...row });

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
  await message({ actor_id: world.wrenId, player_user_id: world.playerA.id, from_gm: true, sender_user_id: world.gm.id, body: TO_WREN });
  await message({ actor_id: world.wrenId, player_user_id: world.playerA.id, from_gm: false, sender_user_id: world.playerA.id, body: FROM_WREN });
  // Taken back after it was made (a row is always made not undone).
  const takenBack = await message({ actor_id: world.wrenId, player_user_id: world.playerA.id, from_gm: false, sender_user_id: world.playerA.id, body: TAKEN_BACK });
  must(await world.admin.from('messages').update({ undone: true }).eq('id', takenBack).select('id'));
  await message({ actor_id: world.ashId, player_user_id: world.playerB.id, from_gm: true, sender_user_id: world.gm.id, body: TO_ASH });
  await insert('inventory_lines', { actor_id: world.wrenId, name: 'Eel-skin lantern', qty: 1, how_got: 'bought', equipped: true });
  await insert('inventory_lines', { actor_id: world.ashId, name: 'Reed rope', qty: 2, how_got: 'given' });
  await insert('inventory_lines', { actor_id: world.ashId, name: 'Grey stone', qty: 1, how_got: 'given', item_data: { truthPiece: 'stone-truth' } });
  const stash = must(await world.admin.from('locations').select('id').eq('campaign_id', campaignId).eq('kind', 'stash').single()) as { id: string };
  await insert('inventory_lines', { location_id: stash.id, name: 'Smoked eel', qty: 3, how_got: 'found' });
  for (const actor of [world.wrenId, world.ashId]) {
    must(await world.admin.from('character_play').upsert({ actor_id: actor, campaign_id: campaignId, uses_spent: { 'Reed whistle': 1 } }, { onConflict: 'actor_id' }).select('actor_id'));
  }
  must(await world.admin.from('finds_seen').upsert({ campaign_id: campaignId, actor_id: world.wrenId }, { onConflict: 'actor_id' }).select('id'));
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("the shared readers' parts in the players' one read (P3b)", () => {
  // Purpose (#2318, #2336): the two small reads give each reader these same parts, at the same tick, less exactly eight.
  it('#2318:gives each player and the GM the same parts in the two small reads', async () => {
    for (const person of [world.playerA, world.playerB, world.gm]) await smallReadsAsTheWhole(person, campaignId);
  });

  // Purpose: each player's new parts equal, part by part, what today's reads give that player, and between the two
  // players every part sends real rows.
  it("gives each player, part by part, exactly today's reads", async () => {
    const answers: Answer[] = [];
    for (const player of [world.playerA, world.playerB]) {
      const answer = await sceneOf(player);
      for (const name of PARTS) expect(Object.keys(answer.parts), name).toContain(name);
      const today = await todaysReads(player);
      const parts = newParts(answer);
      for (const name of PARTS) expect(parts[name], name).toEqual(today[name]);
      answers.push(answer);
    }
    // Not the item truths: no truth was shown (its part is compared with today's read, empty, above).
    for (const name of PARTS.filter((n) => n !== 'item_truths')) {
      const count = answers.reduce((sum, answer) => sum + ((answer.parts[name] as unknown[]) ?? []).length, 0);
      expect([name, count > 0]).toEqual([name, true]);
    }
  });

  // Purpose (the top row's heading, the driver's answer to #727 ⚑ 1): the campaign's name and sigil id come with its
  // mode, to the GM and to a player.
  it("gives the campaign's name and sigil id", async () => {
    const row = must(await world.admin.from('campaigns').select('name, sigil_asset_id').eq('id', campaignId).single()) as { name: string; sigil_asset_id: string | null };
    for (const person of [world.gm, world.playerA]) {
      const answer = await sceneOf(person);
      expect(answer.campaign.name).toBe(row.name);
      expect(answer.campaign.sigil_asset_id).toBe(row.sigil_asset_id);
      expect(Object.keys(answer.campaign)).toContain('mode');
    }
  });

  // Purpose (⚑ 17): the GM reading as a player gets none of the new parts (they would be his own rows, not the
  // player's); reading as himself he gets his own.
  it('leaves the new parts out for the GM reading as a player, and gives the GM his own', async () => {
    const asA = await sceneOf(world.gm, world.playerA.id);
    for (const name of PARTS) expect(Object.keys(asA.parts), name).not.toContain(name);
    expect(newParts(await sceneOf(world.gm))).toEqual(await todaysReads(world.gm));
  });

  // Purpose (hard rule 5): a player never gets the other player's messages, nor one taken back.
  it("never sends a player the other player's messages", async () => {
    const a = JSON.stringify((await sceneOf(world.playerA)).parts.messages);
    const b = JSON.stringify((await sceneOf(world.playerB)).parts.messages);
    expect(a).toContain(TO_WREN);
    expect(a).toContain(FROM_WREN);
    expect(a).not.toContain(TO_ASH);
    expect(a).not.toContain(TAKEN_BACK);
    expect(b).toContain(TO_ASH);
    expect(b).not.toContain(TO_WREN);
    expect(b).not.toContain(FROM_WREN);
  });

  // Purpose: the time of the read with seven callers at once is printed, with the shared readers' parts (the stop rule
  // is read from the request counter in CI, #727).
  it('answers seven callers at once, and prints the slowest time', async () => {
    const callers = [world.playerA, world.playerB, world.gm, world.playerA, world.playerB, world.playerA, world.playerB];
    const times = await Promise.all(
      callers.map(async (person) => {
        const started = performance.now();
        expect((await sceneOf(person)).parts.messages).toBeDefined();
        return performance.now() - started;
      }),
    );
    console.log(`scene_for_players with the shared readers' parts: slowest of seven callers at once ${Math.round(Math.max(...times))} ms (each: ${times.map((t) => Math.round(t)).join(', ')})`);
  });
});
