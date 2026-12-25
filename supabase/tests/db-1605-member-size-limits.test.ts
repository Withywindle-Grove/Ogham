// #1605: no member can store a value so large that it slows every member's screens (each logged edit is copied into the
// log too). The writes go through the player's own client, as a script of theirs would send them, past the app.
// TEST project or a local database only.
//
// Purposes, one sentence each:
//   - For each column, a value at its limit is stored and one a character or a byte over it is refused.
//   - The limit on an item's details is for one-offs only: a pack's own item keeps what its entry says.
//   - A row stored over a limit before the limits came is still read, is refused while it stays over, and can be edited down.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

const NAME = 200;
const WORDS = 20_000;
const BYTES = 65_536;

/** An object of exactly `bytes` in the database's own form (pg_column_size), 17 of them around the text. */
const objectOf = (bytes: number) => ({ a: 'x'.repeat(bytes - 17) });
/** The same for a list of one text, 12 bytes around it. */
const listOf = (bytes: number) => ['x'.repeat(bytes - 12)];
/** An object whose text, as the database writes it ({"a": "…"}), is exactly `chars` characters. */
const wordsOf = (chars: number) => ({ a: 'é'.repeat(chars - 9) });
/** One saved marching order whose one id is `chars` long. */
const presetsOf = (chars: number) => [{ name: 'Tunnel', rows: [['x'.repeat(chars)]] }];

let world: World;
beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

type Refused = { code: string; message: string } | null;
const db = () => world.playerA.db;

const updateWren = async (patch: Record<string, unknown>): Promise<Refused> => (await db().from('actors').update(patch).eq('id', world.wrenId).select('id').single()).error;
const ask = async (row: Record<string, unknown>): Promise<Refused> =>
  (await db().from('requests').insert({ campaign_id: world.campaignId, requester_id: world.playerA.id, actor_id: world.wrenId, kind: 'askGm', direction: 'playerAsks', ...row }).select('id').single()).error;
const addOneOff = async (item_data: Record<string, unknown>): Promise<Refused> =>
  (await db().from('inventory_lines').insert({ campaign_id: world.campaignId, actor_id: world.wrenId, name: 'Odd lantern', how_got: 'found', item_data }).select('id').single()).error;

interface Limit {
  column: string;
  constraint: string;
  limit: number;
  write: (size: number) => Promise<Refused>;
}

const LIMITS: Limit[] = [
  { column: 'actors.name', constraint: 'actors_name_size', limit: NAME, write: (n) => updateWren({ name: 'é'.repeat(n) }) },
  { column: 'actors.notes', constraint: 'actors_notes_size', limit: WORDS, write: (n) => updateWren({ notes: 'é'.repeat(n) }) },
  { column: 'actors.backstory', constraint: 'actors_backstory_size', limit: WORDS, write: (n) => updateWren({ backstory: 'é'.repeat(n) }) },
  { column: 'actors.fields', constraint: 'actors_fields_size', limit: BYTES, write: (n) => updateWren({ fields: objectOf(n) }) },
  {
    column: 'profiles.display_name',
    constraint: 'profiles_display_name_size',
    limit: NAME,
    write: async (n) => (await db().from('profiles').update({ display_name: 'é'.repeat(n) }).eq('id', world.playerA.id).select('id').single()).error,
  },
  { column: 'requests.prompt', constraint: 'requests_prompt_size', limit: WORDS, write: (n) => ask({ prompt: wordsOf(n) }) },
  { column: 'requests.entry', constraint: 'requests_entry_size', limit: WORDS, write: (n) => ask({ entry: wordsOf(n) }) },
  {
    column: 'character_layouts.sections',
    constraint: 'character_layouts_sections_size',
    limit: BYTES,
    write: async (n) =>
      (await db().from('character_layouts').upsert({ actor_id: world.wrenId, campaign_id: world.campaignId, sections: listOf(n) }).select('actor_id').single()).error,
  },
  { column: 'a one-off’s inventory_lines.item_data', constraint: 'inventory_lines_one_off_size', limit: BYTES, write: (n) => addOneOff(objectOf(n)) },
  {
    column: 'an id in marching_orders.presets',
    constraint: 'marching_orders_preset_ids_size',
    limit: NAME,
    write: async (n) => (await db().from('marching_orders').update({ presets: presetsOf(n) }).eq('campaign_id', world.campaignId).select('id').single()).error,
  },
];

describe('#1605:a member’s own values have a size limit', () => {
  it.each(LIMITS)('#1605:$column: one at the limit is stored, one over it is refused', async ({ constraint, limit, write }) => {
    expect(await write(limit)).toBeNull();
    const over = await write(limit + 1);
    expect(over).toMatchObject({ code: '23514' });
    expect(over?.message).toContain(constraint);
  });

  it('#1605:a pack’s own item may be larger than a one-off', async () => {
    const line = { campaign_id: world.campaignId, actor_id: world.wrenId, name: 'Bog lantern', how_got: 'found', source_entry_id: 'bog-lantern', item_data: objectOf(BYTES + 1) };
    const packId = crypto.randomUUID();
    expect((await world.admin.from('inventory_lines').insert({ ...line, source_pack_id: packId })).error).toBeNull();
    expect((await world.admin.from('inventory_lines').insert({ ...line, source_pack_id: null })).error).toMatchObject({ code: '23514' });
  });

  it('#1605:a row stored over a limit earlier is read, refused while it stays over, and edited down', async () => {
    // As before the limits: the rule is taken off, the long text stored, and the rule put back word for word, in one step.
    runSql(
      sqlTarget(),
      `do $old$
       declare rule text := (select pg_get_constraintdef(c.oid) from pg_constraint c where c.conrelid = 'public.actors'::regclass and c.conname = 'actors_notes_size');
       begin
         alter table public.actors drop constraint actors_notes_size;
         update public.actors set notes = repeat('x', ${WORDS + 500}) where id = '${world.wrenId}';
         set constraints all immediate;
         execute 'alter table public.actors add constraint actors_notes_size ' || rule;
       end $old$`,
    );
    const stored = must(await db().from('actors').select('notes').eq('id', world.wrenId).single()) as { notes: string };
    expect(stored.notes).toHaveLength(WORDS + 500);
    expect(await updateWren({ notes: 'x'.repeat(WORDS + 400) })).toMatchObject({ code: '23514' });
    expect(await updateWren({ notes: 'x'.repeat(WORDS) })).toBeNull();
    expect(await updateWren({ backstory: 'A ferryman’s child.' })).toBeNull();
  });
});
