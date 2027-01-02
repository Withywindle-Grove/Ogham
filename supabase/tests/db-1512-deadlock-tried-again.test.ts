// Issue #1512: when two saves block each other, the database stops one of them ("deadlock detected", 40P01) and undoes
// all that it did. The app's own connection (createDb) sends that request again, so the tap goes through, once.
// TEST project or CI's local database; invented names.
//   Purpose:
//   1. A hit point change that the database stops as a deadlock's loser is saved all the same, with one log line, and
//      the person is told nothing of it.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { createDb, type Db } from '../../src/core/supabase.ts';
import { setHp } from '../../src/modules/characters/hp.ts';
import { deadlocks, stopTheNextChange } from './sendTwice.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
/** The player's connection as the app makes it; the test world's own clients send nothing again. */
let app: Db;

beforeAll(async () => {
  world = await buildWorld();
  app = createDb({ supabaseUrl: world.project.url, supabasePublishableKey: world.project.publishableKey });
  const { data } = await world.playerA.db.auth.getSession();
  const signedIn = await app.auth.setSession({ access_token: data.session!.access_token, refresh_token: data.session!.refresh_token });
  if (signedIn.error) throw signedIn.error;
}, 300_000);
afterAll(async () => {
  await app?.auth.stopAutoRefresh();
  await tearDownWorld(world);
}, 60_000);

it('a hit point change that the database stops for another save goes through, once', async () => {
  const user = (await loadCurrentUser(app)) as CurrentUser;
  const before = deadlocks();
  const other = await stopTheNextChange(world.campaignId, `public.actors where id = '${world.wrenId}'`);
  const requestId = crypto.randomUUID();
  const character = { id: world.wrenId, campaignId: world.campaignId, ownerType: 'user', ownerUserId: world.playerA.id, approval: 'approved', archived: false } as const;
  const changed = await runCommand(createAppRegistry(), app, user, setHp, { character, hpCurrent: 4 }, { requestId });
  await other.ended;
  expect(changed.ok ? 'saved' : changed.message).toBe('saved');
  expect(must(await world.admin.from('actors').select('hp_current').eq('id', world.wrenId).single())).toEqual({ hp_current: 4 });
  expect(must(await world.admin.from('events').select('type').eq('request_id', requestId))).toEqual([{ type: 'character.setHp' }]);
  // The proof that the change was stopped (the other session ended well).
  await expect.poll(deadlocks, { timeout: 10_000 }).toBeGreaterThan(before);
}, 90_000);
