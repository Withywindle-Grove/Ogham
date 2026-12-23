// #1632 (hard rule 5; #1585): the sandbox copy (scripts/sandbox-copy.mjs) cuts a note's link to its log line, so a note
// that is hidden only because its line is hidden must be copied as the GM's alone, or the sandbox's player reads it.
// A campaign is seeded, then copied for a third account, as the tool runs it, on the test project or CI's local
// Supabase, never the main project. Invented names only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { toCharacterRef } from '../../src/modules/characters/commands.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { addStatus, hideStatusPart, showStatusPart, type CharacterStatus, type Condition } from '../../src/modules/expedition/statusPlay.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { copyCampaign } from '../../scripts/sandbox-copy-lib.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let copy = '';
let packId = '';
const registry = createAppRegistry();

async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const db = person.db as unknown as Db;
  const user = await loadCurrentUser(db);
  if (!user) throw new Error('Not signed in');
  const done = await runCommand(registry, db, user, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

/** A log line on Wren, stored as everyone's, as the database would keep it. */
const lineOf = async (values: Record<string, unknown> = {}) =>
  must(
    await world.admin
      .from('events')
      .insert({
        campaign_id: world.campaignId, type: 'actor.update', level: 'simple', actor_user_id: world.gm.id, target_table: 'actors', target_id: world.wrenId,
        before: null, after: { name: 'Wren of the Lantern Wardens' }, fiat: false, audience: 'all', reveal_at: 'now', ...values,
      })
      .select('id')
      .single(),
  ).id as string;
const noteOn = async (person: Person, line: string | null, text: string) =>
  must(await person.db.from('notes').insert({ campaign_id: world.campaignId, text, annotates_event_id: line }).select('id').single()).id as string;
const newestLine = async (table: string, target: string, type: string) =>
  must(await world.admin.from('events').select('id').eq('target_table', table).eq('target_id', target).eq('type', type).order('seq', { ascending: false }).limit(1).single()).id as string;

/** The notes a player of the source reads, and those only the GM reads there. */
const OPEN = ['The ferry runs at dawn.', 'The heron watches the ford.', 'We camped by the reeds.'];
const HIDDEN = [
  'It is the ring of the still pool.',
  'The lure is what calls Wren.',
  'The mill is the one by the ford.',
  'The toll was never paid.',
  'They never looked down.',
];

beforeAll(async () => {
  world = await buildWorld();
  const { gm, playerA } = world;

  // Open: a GM's note and a player's on a line both read, and a note on no line.
  const open = await lineOf();
  await noteOn(gm, open, 'The heron watches the ford.');
  await noteOn(playerA, open, 'We camped by the reeds.');
  await noteOn(gm, null, 'The ferry runs at dawn.');

  // Hidden when read: the change of a hidden item's look (private.gm_only_event), and a note on that note's own log line.
  const look = await lineOf({ type: 'inventory.editLook', target_table: 'inventory_lines', target_id: crypto.randomUUID(), before: { appears_as: 'Plain silver ring' }, after: { appears_as: 'Green ring' } });
  const onLook = await noteOn(gm, look, 'It is the ring of the still pool.');
  await noteOn(gm, await newestLine('notes', onLook, 'notes.insert'), 'The mill is the one by the ford.');

  // Made the GM's after its note was written.
  const later = await lineOf();
  await noteOn(gm, later, 'The toll was never paid.');
  must(await world.admin.from('events').update({ audience: 'gm' }).eq('id', later).select('id'));

  // Not revealed yet, though recorded open: the answer of a trap that was never shown (private.event_revealed, #1193).
  const answer = must(
    await world.admin
      .from('check_results')
      .insert({ campaign_id: world.campaignId, check_key: `trap:${crypto.randomUUID()}:hazard-1`, name: 'A falling grate', source: 'location', outcome: 'miss' })
      .select('id')
      .single(),
  ).id as string;
  await noteOn(gm, await lineOf({ type: 'check.record', target_table: 'check_results', target_id: answer, after: { name: 'A falling grate' } }), 'They never looked down.');

  // Hidden when read: a line that holds a status's hidden name (private.status_line_hidden).
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Mill Pond Sandbox' }, rulesSets: [{ id: 'mill-rules', name: 'Mill rules' }],
      conditions: [{ id: 'fen-lure', name: 'Fen lure', appearsAs: 'Restless', gmOnly: ['name'] }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await as(gm, importPack, { pack: read.pack });
  await as(gm, attachPack, { campaignId: world.campaignId, packId });
  await as(gm, startExpedition, { campaignId: world.campaignId, mode: 'dungeon' });
  const wren = toCharacterRef(must(await world.admin.from('actors').select('*').eq('id', world.wrenId).single()) as Parameters<typeof toCharacterRef>[0]);
  const condition: Condition = { id: 'fen-lure', name: 'Fen lure', icon: null, stacks: false, levels: null, defaultRounds: null, note: null };
  const put = await as(gm, addStatus, { target: { campaignId: world.campaignId, characters: [wren], secret: false }, status: { name: 'Fen lure', condition, timer: null, secret: false } });
  const status = put[0] as CharacterStatus;
  const shown = await as(gm, showStatusPart, { character: wren, status, part: 'name' });
  await noteOn(gm, await newestLine('character_statuses', status.id, 'status.show'), 'The lure is what calls Wren.');
  await as(gm, hideStatusPart, { character: wren, status: shown, part: 'name' });

  const done = await copyCampaign({ target: sqlTarget(), storage: world.admin.storage, source: world.campaignId, player: world.outsider.email });
  copy = done.campaignId!;
}, 300_000);

afterAll(async () => {
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 120_000);

const textsRead = async (person: Person, campaign: string) =>
  (must(await person.db.from('notes').select('text').eq('campaign_id', campaign)) as { text: string }[]).map((n) => n.text).sort();

describe('the sandbox copy and a note on a hidden line (#1632)', () => {
  // Purpose: the set-up holds: every note is stored as everyone's, and a player of the source reads only the open ones.
  it('every note of the source is stored as everyone’s, and its player reads only those on open lines', async () => {
    const stored = must(await world.admin.from('notes').select('audience').eq('campaign_id', world.campaignId)) as { audience: string }[];
    expect(stored.map((n) => n.audience)).toEqual(Array(OPEN.length + HIDDEN.length).fill('all'));
    expect(await textsRead(world.playerA, world.campaignId)).toEqual(OPEN);
  });

  // Purpose: the sandbox's player reads no note whose line a player of the source may not read, and still reads the others.
  it('the sandbox’s player reads the notes a player of the source reads, and no other', async () => {
    expect(await textsRead(world.outsider, copy)).toEqual(OPEN);
  });

  // Purpose: nothing is lost: the GM reads every note in the copy, the hidden ones stored as the GM's alone.
  it('the GM reads every note in the copy, those on hidden lines as the GM’s alone', async () => {
    expect(await textsRead(world.gm, copy)).toEqual([...OPEN, ...HIDDEN].sort());
    const forGm = must(await world.admin.from('notes').select('text').eq('campaign_id', copy).eq('audience', 'gm')) as { text: string }[];
    expect(forGm.map((n) => n.text).sort()).toEqual(HIDDEN);
  });
});
