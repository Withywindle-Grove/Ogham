// Issue #771, review of pull request #778: what the sandbox copy (scripts/sandbox-copy.mjs) does with a GM's note
// held back for Downtime (finding 1, Francis's ruling A of 7 Dec 2026), with a homebrew pack's override, option
// choice and GM-only picks (finding 2), and with a table it doesn't know that links to a copied table (finding 6).
// A campaign is seeded, then copied for a third account, as the tool runs it, on the test project or CI's local
// Supabase, never the main project.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';
import { sqlTarget } from './sqlTarget.ts';
import { copyCampaign, copySql, rowsOf, runSqlFile } from '../../scripts/sandbox-copy-lib.mjs';

let world: World;
let source = '';
let copy = '';
let homebrew = '';

const run = (sql: string) => runSqlFile(sqlTarget(), sql);
const one = <Row>(result: { data: unknown; error: unknown }) => must(result) as Row;

beforeAll(async () => {
  world = await buildWorld();
  source = world.campaignId;
  const { admin } = world;
  const c = source;

  // Two log lines on Wren: one everyone reads now, one held back for Downtime; a GM's note on each.
  const line = (reveal_at: string) => ({
    campaign_id: c, type: 'actor.update', level: 'simple', actor_user_id: world.gm.id, target_table: 'actors', target_id: world.wrenId,
    before: null, after: { name: 'Wren of the Lantern Wardens' }, fiat: false, audience: 'all', reveal_at,
  });
  const now = one<{ id: string }>(await admin.from('events').insert(line('now')).select('id').single()).id;
  const held = one<{ id: string }>(await admin.from('events').insert(line('downtime')).select('id').single()).id;
  must(await world.gm.db.from('notes').insert({ campaign_id: c, text: 'The heron watches the ford.', annotates_event_id: now }).select('id'));
  must(await world.gm.db.from('notes').insert({ campaign_id: c, text: 'The weir-keeper lied about the toll.', annotates_event_id: held }).select('id'));

  // Two sprung traps (#1796), the row of the second shown to the party, and a GM's note on the line of each; the first was
  // disarmed since.
  const mill = one<{ id: string }>(await admin.from('places').insert({ campaign_id: c, name: 'The Sunken Mill' }).select('id').single()).id;
  must(await admin.from('place_row_shows').insert({ campaign_id: c, place_id: mill, group_number: 1, row_id: 'net', words: { blocks: [{ p: 'A net hangs.' }] }, book_order: 1 }).select('id'));
  for (const [row_id, text] of [['plank', 'The plank was sawn through.'], ['net', 'The net was the ferryman’s.']] as const) {
    const change = one<{ id: string }>(await admin.from('trap_changes').insert({ campaign_id: c, place_id: mill, row_id, state: 'sprung', trap_name: text, caught: [{ actor: world.wrenId, name: 'Wren', damage: 0, words: [] }] }).select('id').single()).id;
    const told = one<{ id: string }>(await admin.from('trap_spring_lines').insert({ campaign_id: c, change_id: change, caught: ['Wren'] }).select('id').single()).id;
    const on = one<{ id: string }>(await admin.from('events').select('id').eq('target_table', 'trap_spring_lines').eq('target_id', told).single()).id;
    must(await world.gm.db.from('notes').insert({ campaign_id: c, text, annotates_event_id: on }).select('id'));
  }
  must(await admin.from('trap_changes').insert({ campaign_id: c, place_id: mill, row_id: 'plank', state: 'disarmed', trap_name: 'The plank' }).select('id'));

  // The homebrew, attached with an option choice and an override on its own entry, and a GM-only pick.
  homebrew = one<{ id: string }>(await admin.from('packs').insert({ owner_user_id: world.gm.id, campaign_id: c, name: 'Reedmouth homebrew', kind: 'homebrew' }).select('id').single()).id;
  must(await admin.from('library_entries').insert({ pack_id: homebrew, kind: 'item', pack_entry_id: 'eel-trap', name: 'Eel trap' }).select('id'));
  const link = one<{ id: string }>(
    await admin
      .from('campaign_packs')
      .insert({ campaign_id: c, pack_id: homebrew, option_choices: { weirs: 'open' }, priority: 50 })
      .select('id')
      .single(),
  ).id;
  // Every override is the GM's, in campaign_pack_secrets (campaign_packs.overrides stays empty: m4b rulings fixes).
  must(
    await admin
      .from('campaign_pack_secrets')
      .upsert({ id: link, campaign_id: c, overrides: { 'item:eel-trap': 'Eel trap', 'statBlock:bog-lurker': 'Bog lurker' } })
      .select('id'),
  );

  const done = await copyCampaign({ target: sqlTarget(), storage: admin.storage, source, player: world.outsider.email });
  copy = done.campaignId!;
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 120_000);

describe('the sandbox copy, after review (#778)', () => {
  // Purpose (finding 1, ruling A): a GM's note held back for Downtime is copied, but only the GM reads it: the copy
  // cuts its link to the log line, which alone kept it hidden.
  it("copies a held-back GM note as the GM's alone", async () => {
    const forPlayer = must(await world.outsider.db.from('notes').select('text').eq('campaign_id', copy).order('text'));
    const forGm = must(await world.gm.db.from('notes').select('text, audience, annotates_event_id').eq('campaign_id', copy).order('text'));
    expect(forPlayer).toEqual([{ text: 'The heron watches the ford.' }, { text: 'The net was the ferryman’s.' }]);
    expect(forGm).toEqual([
      { text: 'The heron watches the ford.', audience: 'all', annotates_event_id: null },
      // A note on the line of a sprung trap (#1796) is the GM's alone too, until the trap's row was shown.
      { text: 'The net was the ferryman’s.', audience: 'all', annotates_event_id: null },
      { text: 'The plank was sawn through.', audience: 'gm', annotates_event_id: null },
      { text: 'The weir-keeper lied about the toll.', audience: 'gm', annotates_event_id: null },
    ]);
  });

  // Purpose (#1796): a trap in the copy is as it was, sprung or disarmed; who it caught, its alerts and its lines are
  // history and stay behind.
  it("keeps each trap's state, and nobody it caught", async () => {
    const mill = one<{ id: string }>(await world.admin.from('places').select('id').eq('campaign_id', copy).eq('name', 'The Sunken Mill').single()).id;
    const changes = must(await world.admin.from('trap_changes').select('place_id, row_id, state, caught').eq('campaign_id', copy).order('created_at')) as { row_id: string; state: string }[];
    expect(changes).toEqual([['plank', 'sprung'], ['net', 'sprung'], ['plank', 'disarmed']].map(([row_id, state]) => ({ place_id: mill, row_id, state, caught: null })));
    for (const table of ['trap_spring_lines', 'trap_alerts'] as const) expect(must(await world.admin.from(table).select('id').eq('campaign_id', copy)), table).toEqual([]);
  });

  // Purpose (finding 2): the homebrew's option choice, its override (on the copy's own homebrew, whose entry it
  // names) and the GM-only pick come across, and the sandbox player can't read the pick.
  it("keeps the homebrew's choices, override and GM-only pick", async () => {
    const own = one<{ id: string }>(await world.admin.from('packs').select('id').eq('campaign_id', copy).single()).id;
    expect(own).not.toBe(homebrew);
    const attached = one<{ id: string; option_choices: unknown }>(
      await world.admin.from('campaign_packs').select('id, option_choices').eq('campaign_id', copy).eq('pack_id', own).single(),
    );
    expect(attached.option_choices).toEqual({ weirs: 'open' });
    const secrets = must(await world.admin.from('campaign_pack_secrets').select('id, overrides').eq('campaign_id', copy)) as { id: string; overrides: Record<string, string> }[];
    expect(secrets).toEqual([{ id: attached.id, overrides: { 'item:eel-trap': 'Eel trap', 'statBlock:bog-lurker': 'Bog lurker' } }]);
    const named = must(await world.admin.from('library_entries').select('pack_id, name').eq('pack_entry_id', 'eel-trap').eq('kind', 'item').in('pack_id', [own, homebrew]));
    expect(named.filter((entry) => entry.pack_id === own)).toEqual([{ pack_id: own, name: secrets[0]?.overrides['item:eel-trap'] }]);
    expect(must(await world.gm.db.from('campaign_pack_secrets').select('id').eq('campaign_id', copy))).toEqual([{ id: attached.id }]);
    expect(must(await world.outsider.db.from('campaign_pack_secrets').select('id').eq('campaign_id', copy))).toEqual([]);
  });

  // Purpose (finding 6): a table the copy doesn't know, linked to a copied table but holding no campaign id, stops the
  // copy. The table is made inside the same statement, so it is gone again when the copy stops.
  it("stops at a table it doesn't know that links to a copied table", () => {
    const target = crypto.randomUUID();
    const copying = copySql({ source, player: world.outsider.id, preset: { [source]: target } }).trim().replace(/;$/, '');
    const probe =
      'do $probe$ begin create table public.sandbox_probe_771 (id uuid primary key default gen_random_uuid(), place_id uuid references public.places (id)); ' +
      `execute '${copying.replaceAll("'", "''")}'; end $probe$;`;
    try {
      expect(() => run(probe)).toThrow(/doesn't know them: sandbox_probe_771\./);
    } finally {
      expect(rowsOf(run("select to_regclass('public.sandbox_probe_771') is null as gone"))).toEqual([{ gone: true }]);
    }
  });
});
