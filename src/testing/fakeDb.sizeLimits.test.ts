// The stand-in refuses a value over its size limit as the database does (#1605;
// supabase/tests/db-1605-member-size-limits.test.ts proves the real rule), so a screen's test meets the same refusal.
//   Purpose:
//   1. A new row and a changed one are refused over a limit, with the database's code, and nothing is stored.
//   2. A row stored over a limit earlier is refused until that value is made shorter.
//   3. The limit on an item's details is for one-offs only.
import { beforeEach, expect, it } from 'vitest';
import { createFakeDb, type FakeWorld } from './fakeDb.ts';
import { overSize } from './fakeDb/sizeLimits.ts';

type Answer = { data: unknown; error: { message: string; code?: string } | null };

let world: FakeWorld;
let wren: string;
let campaign: string;
beforeEach(() => {
  world = createFakeDb();
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', world.addPerson('priya@lantern.example', 'Priya'));
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  world.signInAs(sam);
});

const actor = () => world.tables.actors.find((a) => a.id === wren)!;
const update = async (patch: Record<string, unknown>) => ((await world.db.from('actors').update(patch as never).eq('id', wren).select('id')) as unknown as Answer).error;

it('#1605:a changed row over a limit is refused and keeps what it had; one at the limit is stored', async () => {
  expect(await update({ notes: 'é'.repeat(20_001) })).toMatchObject({ code: '23514', message: expect.stringContaining('actors_notes_size') });
  expect(actor().notes ?? '').toBe('');
  expect(await update({ notes: 'é'.repeat(20_000) })).toBeNull();
});

it('#1605:a new row over a limit is refused and not stored', async () => {
  const row = { campaign_id: campaign, actor_id: wren, name: 'Odd lantern', how_got: 'found', item_data: { a: 'x'.repeat(70_000) } };
  const made = (await world.db.from('inventory_lines').insert(row as never).select('id')) as unknown as Answer;
  expect(made.error).toMatchObject({ code: '23514' });
  expect(world.tables.inventory_lines).toHaveLength(0);
});

it('#1605:a row over a limit already is refused until that value is shorter', async () => {
  actor().notes = 'x'.repeat(20_500);
  expect(await update({ backstory: 'A ferryman’s child.' })).toMatchObject({ code: '23514' });
  expect(await update({ notes: 'x'.repeat(19_000) })).toBeNull();
});

it('#1605:a pack’s own item may be larger than a one-off', () => {
  const line = { library_entry_id: null, source_pack_id: 'pack-fen', item_data: { a: 'x'.repeat(70_000) } };
  expect(overSize('inventory_lines', [line])).toBeNull();
  expect(overSize('inventory_lines', [{ ...line, source_pack_id: null }])).toMatchObject({ code: '23514' });
});
