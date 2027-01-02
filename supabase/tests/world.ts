// A small invented test world in the TEST project: a GM, two players, an outsider,
// one campaign, two approved characters and a company. Built with the secret key
// (which skips the access rules), then each person gets their own signed-in client
// so the tests see exactly what that person would see.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { patientFetch } from '../../scripts/patient-fetch.mjs';
import { runSqlLater } from './sqlHold.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { adminClient, readTestProject, type TestProject } from './testProject.ts';

export const BUCKET = 'campaign-files';
export const MESSAGE_BUCKET = 'message-files';
export const PACK_BUCKET = 'pack-files';

export interface Person {
  id: string;
  email: string;
  db: SupabaseClient;
}

export interface World {
  project: TestProject;
  admin: SupabaseClient;
  gm: Person;
  playerA: Person;
  playerB: Person;
  outsider: Person;
  newcomer: Person;
  latecomer: Person;
  campaignId: string;
  otherCampaignId: string;
  wrenId: string; // Player A's approved character
  ashId: string; // Player B's approved character
  companyId: string;
}

const runId = Math.random().toString(36).slice(2, 8);
// Counts people made in this module, so a second buildWorld() in one file gets new emails.
let personCount = 0;
const password = `T-${crypto.randomUUID()}`;
/** Each person's new minute under way: writes refused side by side wait for one, and nobody else's stand still (#1533). */
const newMinutes = new Map<string, Promise<unknown>>();
/** Starts a new minute for a person's writes (#1606). A test of hundreds of writes may ask for it before the limit. */
export function newMinuteOf(userId: string): Promise<unknown> {
  const begun = newMinutes.get(userId) ?? runSqlLater(sqlTarget(), `delete from private.recent_writes where user_id = '${userId}'`).finally(() => newMinutes.delete(userId));
  newMinutes.set(userId, begun);
  return begun;
}

async function createPerson(project: TestProject, admin: SupabaseClient, label: string): Promise<Person> {
  personCount += 1;
  const email = `${label}-${runId}-${personCount}@grimoire.test`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  // A test writes faster than a person may (120 a minute, #1606). At the limit it starts a new minute for this person
  // and the refused write is sent again; db-1606-write-limit.test.ts, which tests the limit, uses a plain client.
  const newMinute = () => newMinuteOf(created.data.user.id);
  const db = createClient(project.url, project.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: patientFetch(fetch, newMinute) },
  });
  // The test project limits sign-ins per few minutes; when a run hits it, wait and try again.
  for (let attempt = 1; ; attempt += 1) {
    const signedIn = await db.auth.signInWithPassword({ email, password });
    if (!signedIn.error) break;
    if (signedIn.error.status !== 429 || attempt >= 6) throw signedIn.error;
    await new Promise((resolve) => setTimeout(resolve, 15_000 * attempt));
  }
  return { id: created.data.user.id, email, db };
}

/** Throws with the database's message if a setup step fails. */
export function must<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) throw result.error;
  if (result.data === null || result.data === undefined) throw new Error('setup step returned nothing');
  return result.data as NonNullable<T>;
}

export async function buildWorld(): Promise<World> {
  const project = readTestProject();
  const admin = adminClient(project);
  const people = await Promise.all(
    ['gm', 'player-a', 'player-b', 'outsider', 'newcomer', 'latecomer'].map((label) =>
      createPerson(project, admin, label),
    ),
  );
  try {
    return await buildCampaign(project, admin, people);
  } catch (error) {
    // Don't leave test users behind if setup fails partway.
    await Promise.all(people.map((person) => admin.auth.admin.deleteUser(person.id)));
    throw error;
  }
}

async function buildCampaign(project: TestProject, admin: SupabaseClient, people: Person[]): Promise<World> {
  const [gm, playerA, playerB, outsider, newcomer, latecomer] = people as [Person, Person, Person, Person, Person, Person];

  const campaign = must(
    await admin.from('campaigns').insert({ name: 'The Reedmouth Delve', created_by: gm.id }).select().single(),
  );
  // A second campaign run by the same GM, used to check nothing crosses between campaigns.
  const other = must(await admin.from('campaigns').insert({ name: 'The Ash Barrows', created_by: gm.id }).select().single());

  must(
    await admin
      .from('members')
      .insert([
        { campaign_id: campaign.id, user_id: gm.id, base_role: 'gm' },
        { campaign_id: campaign.id, user_id: playerA.id, base_role: 'player' },
        { campaign_id: campaign.id, user_id: playerB.id, base_role: 'player' },
        { campaign_id: other.id, user_id: gm.id, base_role: 'gm' },
      ])
      .select(),
  );

  const company = must(
    await admin.from('companies').insert({ campaign_id: campaign.id, name: 'The Sluice Gate Company' }).select().single(),
  );

  const [wren, ash] = must(
    await admin
      .from('actors')
      .insert([
        {
          campaign_id: campaign.id,
          kind: 'pc',
          name: 'Wren of the Lantern Wardens',
          owner_type: 'user',
          owner_user_id: playerA.id,
          approval: 'approved',
          hp_current: 7,
          hp_max: 9,
        },
        {
          campaign_id: campaign.id,
          kind: 'pc',
          name: 'Ash the Reed Cutter',
          owner_type: 'user',
          owner_user_id: playerB.id,
          approval: 'approved',
          hp_current: 5,
          hp_max: 5,
        },
      ])
      .select(),
  );

  return {
    project,
    admin,
    gm,
    playerA,
    playerB,
    outsider,
    newcomer,
    latecomer,
    campaignId: campaign.id,
    otherCampaignId: other.id,
    wrenId: wren.id,
    ashId: ash.id,
    companyId: company.id,
  };
}

/** Removes everything this run created: campaigns (and all their rows and files), then the users. */
export async function tearDownWorld(world: World | undefined): Promise<void> {
  if (!world) return;
  const { admin } = world;
  const people = [world.gm, world.playerA, world.playerB, world.outsider, world.newcomer, world.latecomer];
  // The world's two campaigns, plus any campaign a test person created during the run.
  const made = await admin.from('campaigns').select('id').in('created_by', people.map((person) => person.id));
  const campaignIds = new Set([world.campaignId, world.otherCampaignId, ...(made.data ?? []).map((row) => row.id as string)]);
  // The pictures kept with these people's packs (B14): each pack's files in the pack-files bucket.
  const packs = await admin.from('packs').select('id').in('owner_user_id', people.map((person) => person.id));
  for (const pack of packs.data ?? []) {
    const files = await admin.storage.from(PACK_BUCKET).list(pack.id as string);
    const names = (files.data ?? []).map((file) => `${pack.id as string}/${file.name}`);
    if (names.length > 0) await admin.storage.from(PACK_BUCKET).remove(names);
  }
  for (const campaignId of campaignIds) {
    // Its files: portraits and the like, and messages' pictures (M5b g4), each in their bucket.
    for (const bucket of [BUCKET, MESSAGE_BUCKET]) {
      const files = await admin.storage.from(bucket).list(campaignId);
      const names = (files.data ?? []).map((file) => `${campaignId}/${file.name}`);
      if (names.length > 0) await admin.storage.from(bucket).remove(names);
    }
    await admin.from('campaigns').delete().eq('id', campaignId);
  }
  for (const person of people) {
    await admin.auth.admin.deleteUser(person.id);
  }
}
