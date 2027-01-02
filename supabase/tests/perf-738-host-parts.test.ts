// The Player screen's host and the status book's casters in the players' one read (Perf P3d, #738;
// docs/specs/performance-store.md, The store (How many readers; the border) and Seam 1; rulings pa-5, pa-9; sitting B
// ⚑ 17; hard rule 5). Tested on what the DATABASE sends, never on what a screen draws. TEST project or CI's local
// database; invented names and words only.
//
// The fixture: the core world (the GM, player A with Wren, player B with Ash), a second character of player A still a
// draft, a character of player B waiting for the GM, one character field, an alignment for each character, and player
// A's active character chosen. What it checks:
//   * each player's six new parts equal, part by part, what today's reads give that player (each read as the screen
//     made it: loadMyCharacters' three, the fields, the companies, the casters' party), and between the two players
//     every part sends real rows;
//   * a player never gets the other player's characters, alignments or active character (hard rule 5), and the party
//     holds only the approved, active characters;
//   * the GM reading as a player gets none of the new parts (they would be his rows, not the player's, ⚑ 17); reading
//     as himself he gets his own.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { smallReadsAsTheWhole } from './sceneSmallReads.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaignId = '';
let draftId = '';
let waitingId = '';

const WREN_ALIGNMENT = 'Weir-bound';
const ASH_ALIGNMENT = 'Reed-sworn';

/** The new parts, each named as the answer names it. */
const PARTS = ['my_characters', 'my_member', 'my_alignments', 'field_definitions', 'companies', 'party'] as const;

/** loadMyCharacters' columns (src/core/myCharacters.ts). */
const MY_COLUMNS =
  'id, campaign_id, owner_type, owner_user_id, approval, status, name, level, hp_current, hp_max, backstory, review_note, review_sections, fields, portrait_asset_id, company_id, created_at, classes, race_ref, creation, edited_fields, spell_book, weapon_skills, expertise, bonus_hp, bonus_hp_source, bonus_hp_until_rest, bonus_hp_ends_at, spell_books(id, name, state, spells, place), spell_failures(spell, again_at_level)';
/** loadWhoWent's columns (src/modules/expedition/play.ts). */
const PARTY_COLUMNS = 'id, campaign_id, owner_type, owner_user_id, approval, status, name, level, classes, race_ref, hp_current, hp_max';
const FIELD_COLUMNS = 'id, campaign_id, key, label, type, choices, field_group, sort_order, show_on_card, hidden, created_at, fill, required, from_list';

interface Answer {
  parts: Record<string, unknown>;
}
const sceneOf = async (person: Person, asPlayer?: string) =>
  must(await person.db.rpc('scene_for_players', asPlayer ? { campaign: campaignId, as_player: asPlayer } : { campaign: campaignId })) as Answer;

/** Rows in a stable order (by the named key), so two reads with no order of their own compare. */
const sorted = (rows: unknown, key = 'id') => [...((rows ?? []) as Record<string, unknown>[])].sort((a, b) => String(a[key]).localeCompare(String(b[key])));
/** The parts read with no order of their own, by the key they are compared on. */
const UNORDERED: Record<string, string> = { my_alignments: 'actor_id', field_definitions: 'id', companies: 'id' };

/** What today's reads give this person, one read each, as the screens made them. */
async function todaysReads(person: Person): Promise<Record<string, unknown>> {
  const db = person.db;
  const c = campaignId;
  const mine = must(await db.from('actors').select(MY_COLUMNS).eq('campaign_id', c).eq('kind', 'pc').eq('owner_user_id', person.id)) as { id: string; created_at: string }[];
  const member = await db.from('members').select('active_actor_id').eq('campaign_id', c).eq('user_id', person.id).maybeSingle();
  if (member.error) throw new Error(member.error.message);
  const watched = await db.rpc('watched_group', { campaign: c });
  if (watched.error) throw new Error(watched.error.message);
  return {
    // loadMyCharacters sorts by created_at on the device.
    my_characters: [...mine].sort((a, b) => a.created_at.localeCompare(b.created_at)),
    my_member: member.data ? [{ ...member.data, watches: watched.data }] : [], // the group they only watch (#2685): none for these three
    my_alignments: sorted(mine.length === 0 ? [] : must(await db.from('character_alignments').select('actor_id, alignment').in('actor_id', mine.map((a) => a.id))), 'actor_id'),
    field_definitions: sorted(must(await db.from('field_definitions').select(FIELD_COLUMNS).eq('campaign_id', c).eq('applies_to', 'pc'))),
    companies: sorted(must(await db.from('companies').select('id, name').eq('campaign_id', c))),
    party: must(await db.from('actors').select(PARTY_COLUMNS).eq('campaign_id', c).eq('kind', 'pc').eq('approval', 'approved').eq('status', 'active').order('created_at')),
  };
}

/** The answer's new parts, the unordered ones in the same stable order. */
const partsOf = (answer: Answer): Record<string, unknown> =>
  Object.fromEntries(PARTS.map((name) => [name, UNORDERED[name] ? sorted(answer.parts[name], UNORDERED[name]) : answer.parts[name]]));

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
  must(await world.admin.from('field_definitions').insert({ campaign_id: campaignId, key: 'muscle', label: 'Muscle', type: 'number', sort_order: 1 }).select('id'));
  for (const [actor, owner, alignment] of [
    [world.wrenId, world.playerA.id, WREN_ALIGNMENT],
    [world.ashId, world.playerB.id, ASH_ALIGNMENT],
  ] as const) {
    must(await world.admin.from('character_alignments').upsert({ actor_id: actor, campaign_id: campaignId, owner_user_id: owner, alignment }, { onConflict: 'actor_id' }).select('actor_id'));
  }
  const [draft, waiting] = must(
    await world.admin
      .from('actors')
      .insert([
        { campaign_id: campaignId, kind: 'pc', name: 'Tamsin Eel-Ward', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'draft' },
        { campaign_id: campaignId, kind: 'pc', name: 'Corran of the Sluice', owner_type: 'user', owner_user_id: world.playerB.id, approval: 'pending' },
      ])
      .select('id'),
  ) as { id: string }[];
  draftId = draft!.id;
  waitingId = waiting!.id;
  // A book and a failed spell (#996): each part carries both.
  must(await world.admin.from('actors').update({ spell_book: ['glimmer'] }).in('id', [world.wrenId, world.ashId]).select('id'));
  must(await world.admin.from('spell_failures').insert([world.wrenId, world.ashId].map((actor_id) => ({ actor_id, campaign_id: campaignId, spell: 'mud-wink', again_at_level: 5 }))).select('id'));
  must(await world.admin.from('members').update({ active_actor_id: world.wrenId }).eq('campaign_id', campaignId).eq('user_id', world.playerA.id).select('user_id'));
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("the Player screen's host and the casters in the players' one read (P3d)", () => {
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
      expect(partsOf(answer)).toEqual(await todaysReads(player));
      answers.push(answer);
    }
    for (const name of PARTS) {
      const count = answers.reduce((sum, answer) => sum + ((answer.parts[name] as unknown[]) ?? []).length, 0);
      expect([name, count > 0]).toEqual([name, true]);
    }
  });

  // Purpose (hard rule 5): a player gets their own characters (a draft included), alignments and active character,
  // never the other player's; the party holds only the approved, active characters.
  it("never sends a player the other player's characters, and keeps the party to those in play", async () => {
    const a = await sceneOf(world.playerA);
    const b = await sceneOf(world.playerB);
    const ids = (rows: unknown, key = 'id') => ((rows ?? []) as Record<string, unknown>[]).map((row) => String(row[key]));
    expect(ids(a.parts.my_characters).sort()).toEqual([world.wrenId, draftId].sort());
    expect(ids(b.parts.my_characters).sort()).toEqual([world.ashId, waitingId].sort());
    expect(ids(a.parts.my_alignments, 'actor_id')).toEqual([world.wrenId]);
    expect(ids(b.parts.my_alignments, 'actor_id')).toEqual([world.ashId]);
    expect(a.parts.my_member).toEqual([{ active_actor_id: world.wrenId, watches: null }]);
    expect(b.parts.my_member).toEqual([{ active_actor_id: null, watches: null }]);
    for (const answer of [a, b]) expect(ids(answer.parts.party).sort()).toEqual([world.wrenId, world.ashId].sort());
  });

  // Purpose (⚑ 17): the GM reading as a player gets none of the new parts (they would be his own rows, not the
  // player's); reading as himself he gets his own.
  it('leaves the new parts out for the GM reading as a player, and gives the GM his own', async () => {
    const asA = await sceneOf(world.gm, world.playerA.id);
    for (const name of PARTS) expect(Object.keys(asA.parts), name).not.toContain(name);
    const his = await sceneOf(world.gm);
    expect(partsOf(his)).toEqual(await todaysReads(world.gm));
    expect(his.parts.my_characters).toEqual([]);
  });
});
