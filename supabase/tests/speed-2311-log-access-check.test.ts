// #2311: the log's access check gives its cheap answers first (supabase/migrations/20270102000020_speed_2311_log_access_
// check.sql). It decides which log lines a person may read (hard rule 5), so the answers may not move by one line, more
// or fewer. The rule as it was is kept in logAccessBefore.ts and asked beside the one the database has now, about every
// log line of a campaign that holds the awkward kinds. TEST project or a local database only; invented content.
//
// The fixture: six stacks of arrows whose true name the GM tells, each left at another step (told; told and hidden; told,
// hidden and told again; told and undone; told and hidden, with the hide undone; removed while told, then put back and
// hidden); a told part merged into a stack that is then hidden; another person's draft with an item, still there and
// deleted; a held check result; a trap that sprang, not shown; and lines for a group, an owner and the GM, told now or
// in Downtime.
//
// Purposes, one sentence each:
//   1. The campaign holds each kind of line named above, so the comparison means something.
//   2. Before Downtime, the GM, each player, a member with no character, an outsider and nobody signed in get the same
//      answer from the check on every line, and read the same lines of the log, as before #2311.
//   3. The same after Downtime, which tells what was held.
//   4. The check still tells people apart: the GM does not read the draft, a player reads fewer lines than the GM, and an
//      outsider reads none.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { createCharacter } from '../../src/modules/characters/commands.ts';
import { loadGroupPlaces } from '../../src/modules/expedition/placePlay.ts';
import { endExpedition, startDowntime, startExpedition } from '../../src/modules/expedition/play.ts';
import { recordCheck } from '../../src/modules/expedition/reminderPlay.ts';
import { trapKey } from '../../src/modules/expedition/traps.ts';
import { addItem, moveItem, removeItem, tellItem, untellItem, type CarrierRef, type InventoryLine } from '../../src/modules/inventory/inventory.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { compareWithBefore, type Compared } from './logAccessBefore.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const KINDS = ['told', 'hidden', 'told-again', 'tell-undone', 'hide-undone', 'removed', 'merged'] as const;

let world: World;
let packId = '';
let before: Compared;
let after: Compared;
const draftLines: string[] = [];
let types: string[] = [];
let audiences: string[] = [];

const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function ok<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
  return done.value;
}
const holder = (actorId: string, owner: Person): CarrierRef => ({ campaignId: world.campaignId, actorId, locationId: null, ownerUserId: owner.id, archived: false });
const wren = () => holder(world.wrenId, world.playerA);
const ash = () => holder(world.ashId, world.playerB);
/** The newest log line of a type on a row, as the database keeps it. */
const newest = async (type: string, target: string) =>
  must(await world.admin.from('events').select('id').eq('target_id', target).eq('type', type).order('seq', { ascending: false }).limit(1))[0]!.id as string;
const undo = (eventId: string, author = world.gm) => ok(world.gm, undoChange, { campaignId: world.campaignId, eventId, authorUserId: author.id });
const lineNow = async (id: string, carrier: CarrierRef) => {
  const row = must(await world.admin.from('inventory_lines').select('id, version').eq('id', id).single()) as { id: string; version: number };
  return { ...row, carrier };
};

async function items() {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Ember Hollow Rules' },
      rulesSets: [{ id: 'hollow-rules', name: 'Hollow rules', itemCategories: [{ id: 'magic-arrows', name: 'Arrows of power', singular: 'Arrow of power', unidentified: true }] }],
      // One entry for each stack, so none joins another.
      items: KINDS.map((key) => ({ id: `arrows-${key}`, name: `Ember-moth arrows ${key}`, category: 'magic-arrows', stack: 20 })),
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await ok(world.gm, importPack, { pack: read.pack });
  await ok(world.gm, attachPack, { campaignId: world.campaignId, packId });
  const rows = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId));
  const entry = (key: string) => rows.find((r) => r.pack_entry_id === `arrows-${key}`)!.id as string;
  const add = (key: string, carrier: CarrierRef, qty: number) =>
    ok(world.gm, addItem, { carrier, item: { libraryEntryId: entry(key), name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty, howGot: 'found' }) as Promise<InventoryLine>;
  const tell = async (id: string, carrier = wren()) => ok(world.gm, tellItem, { line: await lineNow(id, carrier), fact: 'name' });
  const hide = async (id: string, carrier = wren()) => ok(world.gm, untellItem, { line: await lineNow(id, carrier), fact: ['name', 'magic'] });

  const made = {} as Record<(typeof KINDS)[number], string>;
  for (const key of KINDS) {
    made[key] = (await add(key, wren(), 6)).id;
    await tell(made[key]);
  }
  await hide(made.hidden);
  await hide(made['told-again']);
  await tell(made['told-again']);
  await undo(await newest('inventory.tell', made['tell-undone']));
  await hide(made['hide-undone']);
  await undo(await newest('inventory.untell', made['hide-undone']));

  // Removed while told (its log line keeps the whole row), put back by the Undo, then hidden.
  await ok(world.playerA, removeItem, { line: await lineNow(made.removed, wren()), qty: 6, of: 6 });
  await undo(await newest('inventory.remove', made.removed), world.playerA);
  await hide(made.removed);

  // Two told arrows of Ash's handed to Wren: they join the stack, their own line goes, and the stack is hidden.
  const part = await add('merged', ash(), 2);
  await tell(part.id, ash());
  await ok(world.playerB, moveItem, { line: await lineNow(part.id, ash()), to: wren(), qty: 2, of: 2 });
  await hide(made.merged);
}

/** Player A's draft with an item: one that stays, and one that is deleted. */
async function drafts() {
  for (const name of ['Moss of the Sedge', 'Fern of the Sedge']) {
    const draft = await ok(world.playerA, createCharacter, { campaignId: world.campaignId, kind: 'pc' as const, name, level: 1, draft: true });
    const lamp = await ok(world.playerA, addItem, { carrier: holder(draft.id, world.playerA), item: { libraryEntryId: null, name: 'Reed lamp', category: 'gear', weightCoin: 5, slots: null, stack: 1 }, qty: 1, howGot: 'bought' as const, cost: '2 sp' });
    draftLines.push(draft.id, lamp.id);
    if (name.startsWith('Fern')) must(await world.admin.from('actors').delete().eq('id', draft.id).select('id'));
  }
}

/** Lines written straight into the log, one for each reader it can be for, told now or in Downtime. */
async function audienceLines() {
  const lines: Record<string, unknown>[] = ['now', 'downtime'].flatMap((reveal_at) =>
    [
      { audience: 'all' },
      { audience: 'gm' },
      { audience: 'owner', owner_user_id: world.playerA.id },
      { audience: 'group', group_number: 1, group_user_ids: [world.playerB.id] },
    ].map((who) => ({ campaign_id: world.campaignId, type: 'campaigns.update', target_table: 'campaigns', target_id: world.campaignId, after: { made: 'up' }, reveal_at, ...who })),
  );
  for (const line of lines) must(await world.admin.from('events').insert(line).select('id'));
}

const everyone = () => [world.gm.id, world.playerA.id, world.playerB.id, world.newcomer.id, world.outsider.id, null];

beforeAll(async () => {
  world = await buildWorld();
  const { campaignId } = world;
  must(await world.admin.from('members').insert({ campaign_id: campaignId, user_id: world.newcomer.id, base_role: 'player' }).select());
  await items();
  await drafts();

  const placeId = must(await world.admin.from('places').insert({ campaign_id: campaignId, name: 'Flooded crypt (GM)', pack_key: '3' }).select('id').single()).id as string;
  must(await world.admin.from('place_pieces').insert({ campaign_id: campaignId, place_id: placeId, kind: 'hazard', body: 'A seam of loose flagstones', position: 1, gm_value: 'The pit', gm_trigger: 'Stepped on' }).select('id'));
  const expedition = await ok(world.gm, startExpedition, { campaignId, mode: 'dungeon', placeId });
  const visit = (await loadGroupPlaces(asDb(world.gm), campaignId, expedition.id))!.get(1)!.id;
  const record = (checkKey: string, name: string, source: 'gm' | 'location', outcome: 'hit' | 'miss') =>
    ok(world.gm, recordCheck, { campaignId, record: { checkKey, name, source, outcome, modifiers: [] } });
  await record(trapKey(visit, 'hazard-0'), 'The pit in 3', 'location', 'hit');
  await record('gm:listen', 'Listen for bog lurkers', 'gm', 'miss');
  await audienceLines();

  before = compareWithBefore(campaignId, everyone());
  await ok(world.gm, endExpedition, { campaignId, expedition });
  await ok(world.gm, startDowntime, { campaignId, refills: {} });
  after = compareWithBefore(campaignId, everyone());

  const all = must(await world.admin.from('events').select('type, audience, reveal_at').eq('campaign_id', campaignId).limit(1000));
  types = all.map((e) => e.type as string);
  audiences = all.map((e) => `${e.audience as string} ${e.reveal_at as string}`);
}, 300_000);

afterAll(async () => {
  await world.admin.from('campaign_packs').delete().eq('campaign_id', world.campaignId);
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe("#2311: the log's access check is faster and no different", () => {
  it('the campaign holds every awkward kind of line', () => {
    expect(types).toEqual(expect.arrayContaining(['inventory.tell', 'inventory.untell', 'inventory.remove', 'inventory.move', 'character.create', 'check.record']));
    expect(audiences).toEqual(expect.arrayContaining(['now', 'downtime'].flatMap((told) => ['all', 'gm', 'owner', 'group'].map((who) => `${who} ${told}`))));
  });

  it('before Downtime, every reader gets the same answer on every line, and reads the same log, as before', () => {
    expect(before.differences).toEqual([]);
    expect(before.sameLines).toBe(true);
    expect(before.answers).toBeGreaterThan(before.lines * 6);
  });

  it('after Downtime, the same', () => {
    expect(after.differences).toEqual([]);
    expect(after.sameLines).toBe(true);
    // Downtime told what was held: the comparison saw the check's other answer too.
    expect(after.read[world.playerB.id]! - before.read[world.playerB.id]!).toBeGreaterThan(after.lines - before.lines);
  });

  it('still tells people apart: the draft from the GM, the hidden lines from the players, the whole log from an outsider', async () => {
    expect(must(await world.gm.db.from('events').select('id').in('target_id', draftLines))).toEqual([]);
    expect(must(await world.playerA.db.from('events').select('id').in('target_id', draftLines)).length).toBeGreaterThan(0);
    expect(after.read[world.playerA.id]!).toBeGreaterThan(0);
    expect(after.read[world.playerA.id]!).toBeLessThan(after.read[world.gm.id]!);
    expect(after.read[world.outsider.id]).toBe(0);
  });
});
