// #2628: the one payment of the starting coin to characters that were approved before the repair (Francis, 30 Dec 2026,
// "Pay the 83 with empty purses"). Migration *_fix_2628_pay_characters_in_play.sql; its own statement is taken from the
// file and run here on this file's two campaigns alone. TEST project or a local database only; invented names.
//
// Purposes, one sentence each:
//   P1 A character that was never paid and whose purse is empty gets what its creation left, with the payment's own log
//      line, for its player and the GM only, and nobody named as the one who did it.
//   P2 A purse that holds coin, one that got coin by hand and is empty again, a dead or archived character, one that waits,
//      one with nothing left, and one in a retired campaign: each stays as it is, with no new line.
//   P3 A second run pays nobody.
//   P4 The Undo of the old approval takes the coin back, and the next approval pays it once.
//   P5 The statement in the file's header, with the times of the first and the last line in it, takes back each purse
//      nobody has touched, and leaves one that has changed and one that an approval paid.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { describeEntry, groupEntries, loadLog, loadLogNames } from '../../src/core/events.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { reviewCharacter, toCharacterRef } from '../../src/modules/characters/commands.ts';
import { addCoin, spendCoin } from '../../src/modules/inventory/purse.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const [MIGRATION = ''] = Object.values(import.meta.glob<string>('../migrations/*_fix_2628_pay_characters_in_play.sql', { query: '?raw', import: 'default', eager: true }));
const PAY = /^do \$pay\$[\s\S]*?^\$pay\$;/m.exec(MIGRATION)?.[0] ?? '';
const BACK = (/^-- {3}do \$back\$[\s\S]*?^-- {3}end \$back\$;/m.exec(MIGRATION)?.[0] ?? '').replace(/^-- {3}/gm, '');
const PAID = 'character.startingCoin';

type Row = Record<string, unknown>;
let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function ok<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
  return done.value;
}
const once = (text: string, from: string, to: string) => {
  expect(text.split(from)).toHaveLength(2);
  return text.replace(from, to);
};
const mine = () => `('${world.campaignId}', '${world.otherCampaignId}')`;
/** The file's statement, on this file's campaigns alone. */
const pay = () => runSql(sqlTarget(), once(PAY, "where a.kind = 'pc'", `where a.campaign_id in ${mine()} and a.kind = 'pc'`));

const LEFT = { startingMoney: 15, moneyCoin: { key: 'heron', valueInBase: 10 }, spentBase: 30 };
/** A character as it stood before the repair: approved, with its coin only written down. */
const old = async (name: string, more: Row = {}) =>
  must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: world.campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', creation: LEFT, ...more })
      .select('id')
      .single(),
  ).id as string;
const purse = async (id: string) => must(await world.admin.from('purses').select('id, coins').eq('actor_id', id).single()) as { id: string; coins: Row };
const lines = async (id: string) => must(await world.admin.from('events').select('*').eq('target_id', (await purse(id)).id).order('seq')) as Row[];
const carrier = (id: string) => ({ campaignId: world.campaignId, actorId: id, locationId: null, ownerUserId: world.playerA.id, archived: false });

let wren = '';
let moss = '';
let osier = '';
let tamsin = '';
let approval = { id: '', actor_user_id: null as string | null };
const asTheyAre: Record<string, string> = {};

beforeAll(async () => {
  world = await buildWorld();
  wren = await old('Wren Reedwalker');
  moss = await old('Moss of the Weir');
  osier = await old('Osier of the Bank');
  // Approved by the GM before the repair: the payment that the repair now makes is taken out, as if it had not been there.
  tamsin = await old('Tamsin of the Lock', { approval: 'pending' });
  await ok(world.gm, reviewCharacter, { character: toCharacterRef(must(await world.admin.from('actors').select('*').eq('id', tamsin).single())), decision: 'approved' as const });
  approval = must(await world.admin.from('events').select('id, actor_user_id').eq('target_id', tamsin).eq('type', 'character.review').single()) as typeof approval;
  runSql(
    sqlTarget(),
    `do $plant$ begin
       alter table public.purses disable trigger user;
       update public.purses set coins = '{}' where actor_id = '${tamsin}';
       alter table public.purses enable trigger user;
       delete from public.events where type = '${PAID}' and target_id = (select id from public.purses where actor_id = '${tamsin}');
     end $plant$;`,
  );
  asTheyAre.holds = await old('Sedge with a purse');
  await ok(world.gm, addCoin, { to: carrier(asTheyAre.holds), coins: { heron: 1 } });
  asTheyAre.byHand = await old('Rush who spent it');
  await ok(world.gm, addCoin, { to: carrier(asTheyAre.byHand), coins: { heron: 2 } });
  await ok(world.playerA, spendCoin, { from: carrier(asTheyAre.byHand), coins: { heron: 2 } });
  asTheyAre.dead = await old('Alder the Late', { status: 'dead' });
  asTheyAre.archived = await old('Tern of Old', { status: 'archived' });
  asTheyAre.waits = await old('Eel who waits', { approval: 'pending' });
  asTheyAre.spentAll = await old('Reed who bought it all', { creation: { ...LEFT, spentBase: 150 } });
  asTheyAre.retired = await old('Heron of the Mill', { campaign_id: world.otherCampaignId });
  // The record stands whole in the row, as it did in those days, whatever a later rule of the database does with it.
  runSql(
    sqlTarget(),
    `do $plant$ begin
       alter table public.actors disable trigger user;
       update public.actors set creation = '${JSON.stringify({ ...LEFT, spentBase: 150 })}' where id = '${asTheyAre.spentAll}';
       update public.actors set creation = '${JSON.stringify(LEFT)}' where id in ('${[wren, moss, osier, tamsin, asTheyAre.holds, asTheyAre.byHand, asTheyAre.dead, asTheyAre.archived, asTheyAre.retired].join("', '")}');
       alter table public.actors enable trigger user;
     end $plant$;`,
  );
  must(await world.admin.from('campaigns').update({ retired_at: new Date().toISOString() }).eq('id', world.otherCampaignId).select('id').single());
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

it('P1, P2 and P3: pays the empty purses once, and leaves every other one', async () => {
  const before = await Promise.all(Object.values(asTheyAre).map(async (id) => ({ purse: await purse(id), lines: await lines(id) })));
  pay();
  for (const id of [wren, moss, osier, tamsin]) {
    expect((await purse(id)).coins).toEqual({ heron: 12 });
    const made = (await lines(id)).filter((l) => l.type === PAID);
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ actor_user_id: null, audience: 'owner', owner_user_id: world.playerA.id, reason: null, fiat: false });
  }
  expect(await Promise.all(Object.values(asTheyAre).map(async (id) => ({ purse: await purse(id), lines: await lines(id) })))).toEqual(before);

  const words = async (person: Person) => {
    const events = await loadLog(asDb(person), world.campaignId);
    const names = await loadLogNames(asDb(person), world.campaignId, person.id);
    return groupEntries(events!.events).map((entry) => describeEntry(entry, names!, registry));
  };
  for (const person of [world.gm, world.playerA]) expect(await words(person)).toContain('Wren Reedwalker started with 12 heron');
  expect((await words(world.playerB)).join('\n')).not.toContain('started with');

  const all = async () => Promise.all([wren, moss, osier, tamsin,...Object.values(asTheyAre)].map(async (id) => ({ purse: await purse(id), lines: await lines(id) })));
  const after = await all();
  pay();
  expect(await all()).toEqual(after);
});

it('P4: the Undo of the old approval takes the coin back, and the next approval pays it once', async () => {
  await ok(world.gm, undoChange, { campaignId: world.campaignId, eventId: approval.id, authorUserId: approval.actor_user_id });
  expect((await purse(tamsin)).coins).toEqual({});
  await ok(world.gm, reviewCharacter, { character: toCharacterRef(must(await world.admin.from('actors').select('*').eq('id', tamsin).single())), decision: 'approved' as const });
  expect((await purse(tamsin)).coins).toEqual({ heron: 12 });
});

it("P5: the header's statement takes back each untouched purse and leaves a changed one", async () => {
  expect(BACK).not.toBe('');
  await ok(world.playerA, spendCoin, { from: carrier(moss), coins: { heron: 1 } });
  const times = (await Promise.all([wren, moss, osier, tamsin].map(lines))).flat().filter((l) => l.type === PAID && l.actor_user_id === null).map((l) => String(l.created_at)).sort();
  // Each line has its own time.
  expect(new Set(times).size).toBe(4);
  runSql(sqlTarget(), once(once(BACK, 'THE FIRST', times[0]!), 'THE LAST', times.at(-1)!));
  for (const id of [wren, osier]) {
    expect((await purse(id)).coins).toEqual({});
    expect((await lines(id)).at(-1)).toMatchObject({ type: 'event.undo' });
  }
  expect((await purse(moss)).coins).toEqual({ heron: 11 });
  // Tamsin's coin came with an approval, which has the GM's name.
  expect((await purse(tamsin)).coins).toEqual({ heron: 12 });
});
