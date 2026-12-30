// Issue #1233: an Update that leaves out a secret condition keeps it, marked removed, while someone still has it. The
// status players read names no condition (hard rule 5); the GM's own row of it does (public.status_hidden_parts).
// A local database, CI's or the TEST project; invented content.
//   Purpose:
//   1. The GM puts Fen lure, a secret condition, on Wren and an Update drops it: the entry stays, marked removed, and its
//      name still reaches no player. Mire dread, a secret condition no one has, is gone.
//   2. Once Wren's status has ended, the next Update lets Fen lure go.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { addStatus, removeStatus, toCharacterStatus } from '../../src/modules/expedition/statusPlay.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
let packId = '';
const registry = createAppRegistry();

async function asGm<I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const db = world.gm.db as unknown as Db;
  const done = await runCommand(registry, db, await loadCurrentUser(db), command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const secret = (id: string, name: string) => ({ id, name, appearsAs: 'Restless', gmOnly: ['name'] });
function file(version: string, conditions: Record<string, unknown>[]) {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Fenreach Afflictions', version }, conditions }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}
const wren = () => ({ id: world.wrenId, campaignId: world.campaignId, ownerUserId: world.playerA.id, name: 'Wren' });
const SOAKED = { id: 'soaked', name: 'Soaked' };
const stored = async () =>
  (must(await world.admin.from('library_entries').select('pack_entry_id, removed').eq('pack_id', packId).order('pack_entry_id')) as { pack_entry_id: string; removed: boolean }[]).map((r) => [r.pack_entry_id, r.removed]);

beforeAll(async () => {
  world = await buildWorld();
  packId = await asGm(importPack, { pack: file('1', [SOAKED, secret('fen-lure', 'Fen lure'), secret('mire-dread', 'Mire dread')]) });
  await asGm(attachPack, { campaignId: world.campaignId, packId });
  await asGm(addStatus, {
    target: { campaignId: world.campaignId, characters: [wren()], secret: false },
    status: { name: 'Fen lure', condition: { id: 'fen-lure', name: 'Fen lure', icon: null, stacks: false, levels: null, defaultRounds: null, note: null }, timer: null, secret: false },
  });
}, 300_000);
afterAll(async () => {
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('a secret condition an Update leaves out (#1233)', () => {
  it('stays, marked removed, while someone has it, and no player reads its name', async () => {
    const status = must(await world.admin.from('character_statuses').select('id, condition_id').eq('actor_id', world.wrenId).single());
    expect(status.condition_id).toBeNull();
    expect(must(await world.admin.from('status_hidden_parts').select('condition_id').eq('id', status.id).single()).condition_id).toBe('fen-lure');

    await asGm(updatePack, { packId, ownerUserId: world.gm.id, pack: file('2', [SOAKED]) });
    expect(await stored()).toEqual([['fen-lure', true], ['soaked', false]]);
    const read = must(await world.playerA.db.rpc('campaign_library', { campaign: world.campaignId }));
    expect(JSON.stringify(read)).toContain('Soaked');
    expect(JSON.stringify(read)).not.toMatch(/fen.lure/i);
    // Nor does a player's own read of the entries, or of the log lines the Update wrote.
    const entries = must(await world.playerA.db.from('library_entries').select('*').eq('pack_id', packId));
    expect(JSON.stringify(entries)).not.toMatch(/fen.lure/i);
    const update = (db: World['admin']) => db.from('events').select('*').eq('campaign_id', world.campaignId).eq('type', 'library.update');
    expect(must(await update(world.admin)).length).toBeGreaterThan(0);
    expect(JSON.stringify(must(await update(world.playerA.db)))).not.toMatch(/fen.lure/i);
  });

  it('goes with the next Update once the status has ended', async () => {
    const status = toCharacterStatus(must(await world.admin.from('character_statuses').select('*').eq('actor_id', world.wrenId).single()));
    await asGm(removeStatus, { character: wren(), status });
    await asGm(updatePack, { packId, ownerUserId: world.gm.id, pack: file('3', [SOAKED]) });
    expect(await stored()).toEqual([['soaked', false]]);
  });
});
