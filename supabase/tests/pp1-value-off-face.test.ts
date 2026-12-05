// Spec player-pack-loop, ticket #619 (PP1; pp-3, pp-21; hard rule 5): an item that starts unidentified keeps its value
// from players until its true name is told. Migration 20261205210000_pp1_value_off_face.sql. Tests on what the database
// sends, never on what a screen draws. CI's local database or the TEST project; invented names only (the Ring of the
// Quiet Heron, a Tin ring, a reed lamp, herons for coin).
//
// Purposes, each a test below:
//   As a player, not allowed: neither the holder's nor another player's read of an unidentified ring's line, its log
//     lines or the campaign library's face of its entry carries its value; the GM's read of the entry has it.
//   As a player, allowed: a plain lamp's line and library entry carry its value, as before.
//   The tell: telling the true name brings the value to the line; the GM's Undo takes it away, and while undone no
//     player's read of the line or its log carries it; "Tell them everything" brings it too.
//   A value the pack keeps GM-only (`gmOnly` lists `value`) stays off the line even when everything is told.
//   A patch that changes the ring's value reaches no player (library, plain read) until its name is told on a line of
//     it; a patch on the plain lamp's value reaches them.
//   The clean-up of lines made before the fix (pp-21, the migration's block replayed, then the block of the fix-forward
//     20261205230000_pp1_value_log_clean_up.sql for log lines that don't say `identified`): an unidentified line
//     holding a value, and its log lines, carry none after it; the GM still reads the value on the entry, or, where the entry is
//     gone, on the line's GM-only part, which no player reads; a log line of an identified line keeps its value; the
//     seen stamp moves for the campaign using such an item and not for one without.
//   The same clean-up of shop asks made before the fix (Francis's ⚑ 2, "Clean up"): an ask for the ring with its price
//     written on it, and its log line, carry no price after it, for the asker and the GM alike; an ask for the plain
//     lamp keeps its price.
//   Shop asks answered at once with a price before the fix (Francis's ⚑ 5 to ⚑ 8): one the player left ("Leave it")
//     loses the price on its request row, for the asker and the GM, while its log line keeps its words ("In stock: …");
//     one still waiting for Buy it or Leave it, one bought (and its bought line's cost), and one the GM priced later
//     and the player left, keep theirs.
// The shop's answer for such an item: supabase/tests/dec-16-tc12-ask-at-once.test.ts (its town is set up there).
// Not tested here: the log's and a pack update's reads of a patch (they read the same check as the library's,
//   private.patch_hides_target_field, through private.patch_touches_face).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { addItem, tellItem, type CarrierRef, type InventoryLine } from '../../src/modules/inventory/inventory.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { answerRequest, loadRequests } from '../../src/modules/requests/requests.ts';
import { askFor, replyRequest } from '../../src/modules/requests/townRequests.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const MIGRATION = Object.values(
  import.meta.glob<string>('../migrations/20261205210000_pp1_value_off_face.sql', { query: '?raw', import: 'default', eager: true }),
)[0]!;
const LOG_CLEAN_UP = Object.values(
  import.meta.glob<string>('../migrations/20261205230000_pp1_value_log_clean_up.sql', { query: '?raw', import: 'default', eager: true }),
)[0]!;

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const RING = (id: string, extra: Record<string, unknown> = {}) => ({ id, name: `Ring of the Quiet Heron (${id})`, category: 'ring', appearsAs: 'Tin ring', value: { herons: 40 }, ...extra });
const ITEMS = [
  RING('tin-ring'),
  RING('tin-ring-all'),
  RING('pale-ring'),
  RING('old-ring', { value: { herons: 30 } }),
  RING('lost-ring', { value: { herons: 25 } }),
  RING('gm-ring', { value: { herons: 12 }, gmOnly: ['value'] }),
  { id: 'reed-lamp', name: 'Reed lamp', category: 'gear', value: { herons: 2 } },
];

let packId = '';
let entries: Record<string, string> = {};
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const add = async (key: string) =>
  ok(
    as(world.gm, addItem, {
      carrier: wren(),
      item: { libraryEntryId: entries[key]!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 },
      qty: 1,
      howGot: 'found',
    }),
  );
const refOf = (line: InventoryLine) => ({ id: line.id, carrier: wren() });
const lineRow = async (person: Person, id: string) => must(await person.db.from('inventory_lines').select('*').eq('id', id))[0]!;
const logOf = async (person: Person, id: string) => must(await person.db.from('events').select('*').eq('target_id', id).order('seq'));
const libraryOf = async (person: Person) => (await loadCampaignEntries(asDb(person), world.campaignId)) ?? [];
const PLAYERS = () => [world.playerA, world.playerB];

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Heron Mere' },
      rulesSets: [{ id: 'mere-rules', name: 'Mere rules', itemCategories: [{ id: 'ring', name: 'Rings', singular: 'Ring', unidentified: true }, { id: 'gear', name: 'Gear' }] }],
      items: ITEMS,
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await ok(as(world.gm, importPack, { pack: read.pack }));
  await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId }));
  const rows = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId));
  entries = Object.fromEntries(rows.map((r) => [r.pack_entry_id as string, r.id as string]));
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('pp-3: the value stays with the GM until the name is told', () => {
  it('as a player, not allowed: no read of an unidentified ring’s line, log or library face carries its value; the GM’s entry has it', async () => {
    const ring = await add('tin-ring');
    for (const person of PLAYERS()) {
      const line = await lineRow(person, ring.id);
      expect(line).toMatchObject({ identified: false, name: 'Tin ring' });
      expect(line.item_data).not.toHaveProperty('value');
      for (const event of await logOf(person, ring.id)) expect(JSON.stringify([event.before, event.after])).not.toMatch(/"value"/);
      const face = (await libraryOf(person)).find((e) => e.packEntryId === 'tin-ring');
      expect(face).toMatchObject({ name: 'Tin ring' });
      expect(face!.data).not.toHaveProperty('value');
    }
    expect((await libraryOf(world.gm)).find((e) => e.packEntryId === 'tin-ring')?.data).toMatchObject({ value: { herons: 40 } });
  });

  it('as a player, allowed: a plain lamp’s line and library entry carry its value, as before', async () => {
    const lamp = await add('reed-lamp');
    for (const person of PLAYERS()) {
      expect((await lineRow(person, lamp.id)).item_data).toMatchObject({ value: { herons: 2 } });
      expect((await libraryOf(person)).find((e) => e.packEntryId === 'reed-lamp')?.data).toMatchObject({ value: { herons: 2 } });
    }
  });

  it('the name told brings the value; the Undo takes it away and no player reads it while undone; everything brings it too', async () => {
    const ring = await add('tin-ring');
    await ok(as(world.gm, tellItem, { line: refOf(ring), fact: 'name' }));
    for (const person of PLAYERS()) expect((await lineRow(person, ring.id)).item_data).toMatchObject({ value: { herons: 40 } });
    const tell = (await logOf(world.gm, ring.id)).find((e) => e.type === 'inventory.tell')!;
    await ok(as(world.gm, undoChange, { campaignId: world.campaignId, eventId: tell.id as string, authorUserId: world.gm.id }));
    for (const person of PLAYERS()) {
      const line = await lineRow(person, ring.id);
      expect(line).toMatchObject({ identified: false });
      expect(line.item_data).not.toHaveProperty('value');
      for (const event of await logOf(person, ring.id)) expect(JSON.stringify([event.before, event.after])).not.toMatch(/"value"/);
    }
    const all = await add('tin-ring-all');
    await ok(as(world.gm, tellItem, { line: refOf(all), fact: 'everything' }));
    for (const person of PLAYERS()) expect((await lineRow(person, all.id)).item_data).toMatchObject({ value: { herons: 40 } });
  });

  it('a value the pack keeps GM-only stays off the line when everything is told', async () => {
    const ring = await add('gm-ring');
    await ok(as(world.gm, tellItem, { line: refOf(ring), fact: 'everything' }));
    for (const person of PLAYERS()) {
      const line = await lineRow(person, ring.id);
      expect(line).toMatchObject({ identified: true });
      expect(line.item_data).not.toHaveProperty('value');
    }
  });

  it('a patch on the ring’s value reaches no player until its name is told; one on the lamp’s value does', async () => {
    const ring = await add('pale-ring');
    must(
      await world.admin
        .from('library_entries')
        .insert([
          { pack_id: packId, kind: 'patch', pack_entry_id: 'dearer-pale', name: 'Dearer pale', data: { match: { kind: 'item', ids: ['pale-ring'] }, change: { value: { herons: 50 } } } },
          { pack_id: packId, kind: 'patch', pack_entry_id: 'dearer-lamp', name: 'Dearer lamp', data: { match: { kind: 'item', ids: ['reed-lamp'] }, change: { value: { herons: 3 } } } },
        ])
        .select('id'),
    );
    const patchesFor = async (person: Person) => {
      const library = must(await person.db.rpc('campaign_library', { campaign: world.campaignId, packs: [packId] })) as { kind: string; pack_entry_id: string }[];
      const plain = must(await person.db.from('library_entries').select('pack_entry_id').eq('pack_id', packId).eq('kind', 'patch')).map((e) => e.pack_entry_id as string);
      return { library: library.filter((e) => e.kind === 'patch').map((e) => e.pack_entry_id), plain };
    };
    for (const person of PLAYERS()) {
      const { library, plain } = await patchesFor(person);
      expect(library).toContain('dearer-lamp');
      expect(plain).toContain('dearer-lamp');
      expect(library).not.toContain('dearer-pale');
      expect(plain).not.toContain('dearer-pale');
    }
    await ok(as(world.gm, tellItem, { line: refOf(ring), fact: 'name' }));
    for (const person of PLAYERS()) expect((await patchesFor(person)).library).toContain('dearer-pale');
  });
});

describe('pp-21: lines and log lines made before the fix are cleaned', () => {
  /** The migration's own clean-up, the block between its two marker lines. */
  const cleanUp = (() => {
    const from = MIGRATION.indexOf('-- The clean-up (pp-21)');
    const to = MIGRATION.indexOf('-- The clean-up ends.');
    return MIGRATION.slice(from, to);
  })();
  /** The fix-forward's clean-up of log lines that don't say `identified`, the block between its two marker lines. */
  const logCleanUp = LOG_CLEAN_UP.slice(LOG_CLEAN_UP.indexOf('-- The log clean-up (pp-21)'), LOG_CLEAN_UP.indexOf('-- The log clean-up ends.'));
  const seenRev = async (campaign: string) => (must(await world.admin.from('campaign_rules_revs').select('seen_rev').eq('campaign_id', campaign))[0]?.seen_rev as number | undefined) ?? 0;

  it('replays the block: values off unidentified lines and their log lines, kept for the GM; the seen stamp moves once', async () => {
    expect(cleanUp).toMatch(/^-- The clean-up \(pp-21\)\r?\ndo \$cleanup\$/);
    expect(logCleanUp).toMatch(/^-- The log clean-up \(pp-21\)\r?\nwith state_at as/);
    // Lines as the database stored them before the fix: the face with its value, in the line and in its log lines.
    const old = await add('old-ring');
    const lost = await add('lost-ring');
    const lamp = await add('reed-lamp');
    for (const [line, herons] of [[old, 30], [lost, 25]] as const) {
      const face = (await lineRow(world.gm, line.id)).item_data as Record<string, unknown>;
      must(await world.admin.from('inventory_lines').update({ item_data: { ...face, value: { herons } } }).eq('id', line.id).select('id'));
      must(await world.admin.from('inventory_lines').update({ notes: 'Found under the mere’s jetty.' }).eq('id', line.id).select('id'));
      expect(JSON.stringify(await logOf(world.gm, line.id))).toMatch(new RegExp(`"herons": ?${herons}`));
    }
    // Shop asks as the database stored them before the fix: the ring's with its price on the request and in its log
    // line (seeded with the request's rules off, as nothing may change a stored prompt); the lamp's as asked.
    const askAs = async (itemId: string, item: string) =>
      ok(as(world.playerA, askFor, { character: { id: world.wrenId, campaignId: world.campaignId, ownerUserId: world.playerA.id }, text: `${item}, The Mere Stall`, day: 1, prompt: { serviceId: 'pp1-mere-stall', shop: 'The Mere Stall', itemId, item, price: '' } }));
    const ringAsk = await askAs('old-ring', 'Tin ring');
    const lampAsk = await askAs('reed-lamp', 'Reed lamp');
    runSql(
      sqlTarget(),
      `do $seed$ begin
  alter table public.requests disable trigger user;
  update public.requests set prompt = prompt || '{"price": "30 herons"}'::jsonb where id = '${ringAsk.id}';
  update public.events set after = jsonb_set(after, '{prompt,price}', '"30 herons"') where target_table = 'requests' and target_id = '${ringAsk.id}' and jsonb_typeof(after -> 'prompt') = 'object';
  set constraints all immediate;
  alter table public.requests enable trigger user;
end $seed$;`,
    );
    const askRead = async (person: Person, id: string) => JSON.stringify([must(await person.db.from('requests').select('prompt').eq('id', id)), (await logOf(person, id)).map((e) => [e.before, e.after])]);
    expect(await askRead(world.gm, ringAsk.id)).toMatch(/"price": ?"30 herons".*"price": ?"30 herons"/);
    expect(await askRead(world.gm, lampAsk.id)).toMatch(/"price": ?"2 herons"/);
    // Asks for the ring answered at once with a price, as ask_for_thing answered them before the fix: the row and its
    // town.askFor line made "In stock" (seeded with the request's rules off); then the player's real Buy it and Leave it.
    const answerAtOnce = async (id: string, price: string) => {
      const answer = JSON.stringify({ kind: 'buy', result: 'inStock', price, note: '' });
      runSql(
        sqlTarget(),
        `do $seed$ begin
  alter table public.requests disable trigger user;
  update public.requests set status = 'answered', answer = '${answer}'::jsonb, answered_at = now(), prompt = prompt || jsonb_build_object('price', '${price}') where id = '${id}';
  update public.events set after = after || jsonb_build_object('status', 'answered', 'answer', '${answer}'::jsonb, 'answered_at', to_jsonb(now()), 'prompt', (after -> 'prompt') || jsonb_build_object('price', '${price}'))
    where type = 'town.askFor' and target_table = 'requests' and target_id = '${id}' and before is null;
  set constraints all immediate;
  alter table public.requests enable trigger user;
end $seed$;`,
      );
      return (await loadRequests(asDb(world.playerA), world.campaignId))!.find((r) => r.id === id)!;
    };
    const pending = await answerAtOnce((await askAs('old-ring', 'Tin ring')).id, '27 herons');
    const bought = await answerAtOnce((await askAs('old-ring', 'Tin ring')).id, '28 herons');
    const left = await answerAtOnce((await askAs('old-ring', 'Tin ring')).id, '29 herons');
    expect(left).toMatchObject({ status: 'answered', answer: { kind: 'buy', result: 'inStock', price: '29 herons' } });
    const ringCopy = { libraryEntryId: entries['old-ring']!, name: 'Tin ring', category: 'ring', weightCoin: null, slots: null, stack: 1 };
    await ok(as(world.playerA, replyRequest, { request: bought, accept: true, buy: { carrier: wren(), item: ringCopy, cost: '28 herons' } }));
    await ok(as(world.playerA, replyRequest, { request: left, accept: false }));
    // An ask that waited and the GM priced later, then left: not an at-once answer.
    const gmAsk = await askAs('old-ring', 'Tin ring');
    await ok(as(world.gm, answerRequest, { request: gmAsk, answer: { kind: 'buy', result: 'inStock', price: '31 herons', note: '' } }));
    const gmPriced = (await loadRequests(asDb(world.playerA), world.campaignId))!.find((r) => r.id === gmAsk.id)!;
    await ok(as(world.playerA, replyRequest, { request: gmPriced, accept: false }));
    // The lost ring's entry leaves its setting rules.
    must(await world.admin.from('library_entries').delete().eq('id', entries['lost-ring']!).select('id'));
    const before = { here: await seenRev(world.campaignId), other: await seenRev(world.otherCampaignId) };

    runSql(sqlTarget(), cleanUp);
    runSql(sqlTarget(), logCleanUp);

    for (const person of PLAYERS()) {
      for (const line of [old, lost]) {
        expect((await lineRow(person, line.id)).item_data).not.toHaveProperty('value');
        for (const event of await logOf(person, line.id)) expect(JSON.stringify([event.before, event.after])).not.toMatch(/"value"/);
      }
      expect(must(await person.db.from('inventory_line_secrets').select('*').eq('id', lost.id))).toEqual([]);
    }
    for (const line of [old, lost]) {
      for (const event of await logOf(world.gm, line.id)) expect(JSON.stringify([event.before, event.after])).not.toMatch(/"value"/);
    }
    // The GM still reads the value: on the entry, or on the line's GM-only part where the entry is gone.
    expect((await libraryOf(world.gm)).find((e) => e.packEntryId === 'old-ring')?.data).toMatchObject({ value: { herons: 30 } });
    expect(must(await world.gm.db.from('inventory_line_secrets').select('value').eq('id', lost.id))).toEqual([{ value: { herons: 25 } }]);
    expect(must(await world.gm.db.from('inventory_line_secrets').select('id').eq('id', old.id))).toEqual([]);
    // An identified line and its log lines keep their value.
    expect((await lineRow(world.playerA, lamp.id)).item_data).toMatchObject({ value: { herons: 2 } });
    expect(JSON.stringify(await logOf(world.gm, lamp.id))).toMatch(/"value"/);
    // The ring's ask and its log line hold no price, for the asker and the GM; the lamp's ask keeps its price.
    for (const person of [world.playerA, world.gm]) {
      expect(await askRead(person, ringAsk.id)).not.toContain('30 herons');
      expect(must(await person.db.from('requests').select('prompt').eq('id', ringAsk.id))[0]?.prompt).toMatchObject({ itemId: 'old-ring', item: 'Tin ring', price: '' });
      expect(await askRead(person, lampAsk.id)).toMatch(/"price": ?"2 herons"/);
    }
    // At-once answers (⚑ 5 to ⚑ 8): the one left loses its price on the request row, its log line keeps its words; the
    // one waiting for a reply, the one bought and the GM's priced one keep theirs.
    const answerOf = async (person: Person, id: string) => must(await person.db.from('requests').select('status, reply, answer').eq('id', id))[0];
    const saidAtOnce = async (person: Person, id: string) =>
      (must(await person.db.from('events').select('after').eq('target_id', id).eq('type', 'town.askFor'))[0]?.after as { answer?: { price?: string } } | undefined)?.answer?.price;
    for (const person of [world.playerA, world.gm]) {
      expect(await answerOf(person, left.id)).toEqual({ status: 'answered', reply: 'decline', answer: { kind: 'buy', result: 'inStock', price: '', note: '' } });
      expect(JSON.stringify(must(await person.db.from('requests').select('*').eq('id', left.id)))).not.toContain('29 herons');
      expect(await saidAtOnce(person, left.id)).toBe('29 herons');
      expect(await answerOf(person, pending.id)).toEqual({ status: 'answered', reply: null, answer: { kind: 'buy', result: 'inStock', price: '27 herons', note: '' } });
      expect(await saidAtOnce(person, pending.id)).toBe('27 herons');
      expect(await answerOf(person, bought.id)).toEqual({ status: 'answered', reply: 'accept', answer: { kind: 'buy', result: 'inStock', price: '28 herons', note: '' } });
      expect(await saidAtOnce(person, bought.id)).toBe('28 herons');
      expect(await answerOf(person, gmPriced.id)).toMatchObject({ status: 'answered', reply: 'decline', answer: { kind: 'buy', price: '31 herons' } });
    }
    expect(must(await world.playerA.db.from('inventory_lines').select('cost').eq('campaign_id', world.campaignId).eq('cost', '28 herons'))).toEqual([{ cost: '28 herons' }]);
    // The seen stamp moves once for the campaign using such an item, and not for one without.
    expect(await seenRev(world.campaignId)).toBe(before.here + 1);
    expect(await seenRev(world.otherCampaignId)).toBe(before.other);
    // Five CLI runs of about 2 s each and many calls: about 45 s against the test project, more than the 20 s default.
  }, 120_000);
});
