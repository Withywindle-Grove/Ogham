// The Player tab's one read (Perf P4, #728; docs/specs/performance-store.md, The read functions and Seam 1; rulings
// pa-1, pa-5, pa-9; sitting B ⚑ 4, ⚑ 6, ⚑ 17; hard rule 5). Tested on what the DATABASE sends, never on what a screen
// draws. TEST project or CI's local database; invented names and words only.
//
// The fixture: the core world (the GM, player A with Wren, player B with Ash), two character fields (one hidden), an
// alignment and sheet changes for each character (two of Wren's), and Wren's Carrying treasure switch on.
// What it checks:
//   * each player's parts equal, part by part, what today's reads give that player (each read as the screen made it,
//     for their own character), and between the two players every part sends real rows;
//   * the four access cases, as P1's: a player as themselves; a player naming themselves (as themselves); the GM naming
//     a player (no part: they would be his rows, ⚑ 17); a refusal (someone outside, a player naming another, the GM
//     naming someone not in the campaign) is the plain marker with no data (⚑ 6);
//   * a player never gets the other player's sheet, alignment or sheet changes (hard rule 5);
//   * the time of the read with seven callers at once is printed (the stop rule is read from the request counter in CI).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaignId = '';

const WREN_ALIGNMENT = 'Weir-bound';
const ASH_ALIGNMENT = 'Reed-sworn';

/** The parts, each named as the answer names it. */
const PARTS = ['sheets', 'alignments', 'field_definitions', 'companies', 'sheet_changes', 'treasure_switches'] as const;

const SHEET_COLUMNS =
  'id, campaign_id, owner_type, owner_user_id, approval, status, name, level, hp_current, hp_max, backstory, notes, fields, portrait_asset_id, company_id, classes, race_ref, creation, weapon_skills, expertise, spell_book, edited_fields, bonus_hp, bonus_hp_source, bonus_hp_until_rest, bonus_hp_ends_at, spell_books(id, name, state, spells, place), spell_failures(spell, again_at_level)';
const FIELD_COLUMNS = 'id, campaign_id, key, label, type, choices, field_group, sort_order, show_on_card, hidden, created_at, fill, required, from_list';
const CHANGE_COLUMNS = 'id, campaign_id, actor_id, requester_id, field, label, from_value, to_value, status, reason, answered_at, created_at, version';

interface Answer {
  role: string;
  as_player: string | null;
  tick: number;
  parts: Record<string, unknown>;
}
const tabOf = async (person: Person, asPlayer?: string) =>
  must(await person.db.rpc('player_tab_for_players', asPlayer ? { campaign: campaignId, as_player: asPlayer } : { campaign: campaignId })) as Answer;

/** Rows in a stable order (by the named key), so two reads with no order of their own compare. */
const sorted = (rows: unknown, key = 'id') => [...((rows ?? []) as Record<string, unknown>[])].sort((a, b) => String(a[key]).localeCompare(String(b[key])));
const KEY: Record<string, string> = { alignments: 'actor_id' };

/** What today's reads give this person for their own character (`own`), one read each, as the screens made them. */
async function todaysReads(person: Person, own: string): Promise<Record<string, unknown>> {
  const db = person.db;
  const c = campaignId;
  return {
    sheets: sorted([must(await db.from('actors').select(SHEET_COLUMNS).eq('id', own).maybeSingle())]),
    alignments: sorted(must(await db.from('character_alignments').select('actor_id, alignment').in('actor_id', [own])), 'actor_id'),
    field_definitions: sorted(must(await db.from('field_definitions').select(FIELD_COLUMNS).eq('campaign_id', c).eq('applies_to', 'pc'))),
    companies: sorted(must(await db.from('companies').select('id, name').eq('campaign_id', c))),
    // Ordered read: compared in its own order.
    sheet_changes: must(await db.from('sheet_changes').select(CHANGE_COLUMNS).eq('campaign_id', c).eq('undone', false).eq('actor_id', own).order('created_at', { ascending: false }).limit(100)),
    treasure_switches: sorted(must(await db.from('actors').select('id, carrying_treasure').eq('campaign_id', c))),
  };
}

/** The answer's parts, the unordered ones in the same stable order. */
const partsOf = (answer: Answer): Record<string, unknown> =>
  Object.fromEntries(PARTS.map((name) => [name, name === 'sheet_changes' ? answer.parts[name] : sorted(answer.parts[name], KEY[name] ?? 'id')]));

const insert = async (table: string, row: Record<string, unknown>) => {
  const made = await world.admin.from(table).insert({ campaign_id: campaignId, ...row }).select('id').single();
  if (made.error) throw new Error(`${table}: ${made.error.message}`);
  return made.data.id as string;
};
const change = (actor: string, requester: string, label: string, at: string) =>
  insert('sheet_changes', { actor_id: actor, requester_id: requester, field: label.toLowerCase(), label, from_value: 10, to_value: 11, created_by: requester, created_at: at });

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
  await insert('field_definitions', { key: 'muscle', label: 'Muscle', type: 'number', sort_order: 1 });
  await insert('field_definitions', { key: 'omen', label: 'Omen', type: 'text', sort_order: 2, hidden: true });
  for (const [actor, owner, alignment] of [
    [world.wrenId, world.playerA.id, WREN_ALIGNMENT],
    [world.ashId, world.playerB.id, ASH_ALIGNMENT],
  ] as const) {
    must(await world.admin.from('character_alignments').upsert({ actor_id: actor, campaign_id: campaignId, owner_user_id: owner, alignment }, { onConflict: 'actor_id' }).select('actor_id'));
  }
  await change(world.wrenId, world.playerA.id, 'Muscle', '2026-12-01T10:00:00Z');
  await change(world.wrenId, world.playerA.id, 'Grit', '2026-12-02T10:00:00Z');
  await change(world.ashId, world.playerB.id, 'Muscle', '2026-12-01T11:00:00Z');
  must(await world.admin.from('actors').update({ carrying_treasure: true }).eq('id', world.wrenId).select('id'));
  // A book and a failed spell (#996): each sheet carries both.
  must(await world.admin.from('actors').update({ spell_book: ['glimmer'] }).in('id', [world.wrenId, world.ashId]).select('id'));
  for (const actor of [world.wrenId, world.ashId]) await insert('spell_failures', { actor_id: actor, spell: 'mud-wink', again_at_level: 5 });
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("the Player tab's one read (P4)", () => {
  // Purpose: each player's parts equal, part by part, what today's reads give that player for their own character,
  // and between the two players every part sends real rows.
  it("gives each player, part by part, exactly today's reads, with their role and the tick", async () => {
    const answers: Answer[] = [];
    for (const [player, own] of [
      [world.playerA, world.wrenId],
      [world.playerB, world.ashId],
    ] as const) {
      const answer = await tabOf(player);
      expect(answer.role).toBe('player');
      expect(answer.as_player).toBeNull();
      expect(typeof answer.tick).toBe('number');
      expect(Object.keys(answer.parts).sort()).toEqual([...PARTS].sort());
      expect(partsOf(answer)).toEqual(await todaysReads(player, own));
      answers.push(answer);
    }
    for (const name of PARTS) {
      const count = answers.reduce((sum, answer) => sum + ((answer.parts[name] as unknown[]) ?? []).length, 0);
      expect([name, count > 0]).toEqual([name, true]);
    }
    // Wren's two changes, newest first.
    expect((answers[0]!.parts.sheet_changes as { label: string }[]).map((c) => c.label)).toEqual(['Grit', 'Muscle']);
  });

  // Purpose: a player naming themselves reads as themselves (nobody is named).
  it('reads a player naming themselves as that player', async () => {
    const named = await tabOf(world.playerA, world.playerA.id);
    expect(named.as_player).toBeNull();
    expect(partsOf(named)).toEqual(partsOf(await tabOf(world.playerA)));
  });

  // Purpose (⚑ 17): the GM reading as a player gets no part (they would be his own rows, not the player's); his role
  // stays the GM's. Reading as himself he gets his own: no character of his, and the campaign's fields, hidden one too.
  it('gives the GM naming a player no part, and the GM his own', async () => {
    const asA = await tabOf(world.gm, world.playerA.id);
    expect(asA.role).toBe('gm');
    expect(asA.as_player).toBe(world.playerA.id);
    expect(asA.parts).toEqual({});
    const own = await tabOf(world.gm);
    expect(own.parts.sheets).toEqual([]);
    expect((own.parts.field_definitions as { key: string }[]).map((f) => f.key)).toEqual(expect.arrayContaining(['muscle', 'omen']));
    expect(partsOf(own).field_definitions).toEqual(sorted(must(await world.gm.db.from('field_definitions').select(FIELD_COLUMNS).eq('campaign_id', campaignId).eq('applies_to', 'pc'))));
  });

  // Purpose (⚑ 6): a refusal is a plain marker with no data and no error: someone outside, a player naming another,
  // the GM naming someone not in the campaign.
  it('refuses with a plain marker and no data', async () => {
    for (const [person, asPlayer] of [
      [world.outsider, undefined],
      [world.playerA, world.playerB.id],
      [world.gm, world.outsider.id],
    ] as const) {
      const { data, error } = await person.db.rpc('player_tab_for_players', asPlayer ? { campaign: campaignId, as_player: asPlayer } : { campaign: campaignId });
      expect(error).toBeNull();
      expect(data).toEqual({ refused: true });
    }
  });

  // Purpose (hard rule 5): a player never gets the other player's sheet, alignment or sheet changes.
  it("never sends a player the other player's sheet, alignment or changes", async () => {
    const a = await tabOf(world.playerA);
    const b = await tabOf(world.playerB);
    expect((a.parts.sheets as { id: string }[]).map((s) => s.id)).toEqual([world.wrenId]);
    expect((b.parts.sheets as { id: string }[]).map((s) => s.id)).toEqual([world.ashId]);
    expect(JSON.stringify(a.parts.alignments)).toContain(WREN_ALIGNMENT);
    expect(JSON.stringify(a.parts.alignments)).not.toContain(ASH_ALIGNMENT);
    expect(JSON.stringify(b.parts.alignments)).not.toContain(WREN_ALIGNMENT);
    expect((a.parts.sheet_changes as { actor_id: string }[]).every((c) => c.actor_id === world.wrenId)).toBe(true);
    expect((b.parts.sheet_changes as { actor_id: string }[]).every((c) => c.actor_id === world.ashId)).toBe(true);
  });

  // Purpose: the time of the read with seven callers at once is printed (the stop rule is read from the request counter
  // in CI, #727).
  it('answers seven callers at once, and prints the slowest time', async () => {
    const callers = [world.playerA, world.playerB, world.gm, world.playerA, world.playerB, world.playerA, world.playerB];
    const times = await Promise.all(
      callers.map(async (person) => {
        const started = performance.now();
        expect((await tabOf(person)).parts.sheets).toBeDefined();
        return performance.now() - started;
      }),
    );
    console.log(`player_tab_for_players: slowest of seven callers at once ${Math.round(Math.max(...times))} ms (each: ${times.map((t) => Math.round(t)).join(', ')})`);
  });
});
