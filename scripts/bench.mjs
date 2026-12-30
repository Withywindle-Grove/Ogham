// The Pack bench (spec supplement-import, sp-18, I1, I6; ticket #321): what the two bench scripts share. The bench is an
// account on the TEST project only and its standing "Pack bench" campaign, where the Pack Creator sees a pack in the
// app before Francis does. The account comes from the environment (`.env.bench`, git-ignored); its password lives in
// the owner's private notes, never in the repository. The project comes from `.env.test`, checked as the seed script
// checks it: neither setting may name the main project, and both must name the same one.
import { createClient } from '@supabase/supabase-js';
import { patientFetch } from './patient-fetch.mjs';
import { checkTestProject, SeedStop } from './seed-test-campaigns.mjs';

/** The bench's one campaign, found by this name and kept between runs. */
export const BENCH_CAMPAIGN = 'Pack bench';

export class BenchStop extends Error {}

/** Stops unless every sign says the TEST project (the seed script's guard), in the bench's own words. */
export function checkBenchProject(env) {
  try {
    return checkTestProject(env);
  } catch (error) {
    if (error instanceof SeedStop) throw new BenchStop(error.message);
    throw error;
  }
}

/** The bench account, from the environment: BENCH_EMAIL and BENCH_PASSWORD (never printed). */
export function readBenchAccount(env) {
  const email = env.BENCH_EMAIL?.trim() ?? '';
  const password = env.BENCH_PASSWORD ?? '';
  if (!email || !password) throw new BenchStop('.env.bench needs BENCH_EMAIL and BENCH_PASSWORD (see docs/testing.md, The Pack bench).');
  return { email, password };
}

/** Where the app keeps a signed-in session in the browser: supabase-js's default key for the project's address. */
export const sessionKeyFor = (url) => `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;

/**
 * True when a request from the browser may go out: anything not at Supabase, or the test project itself. The run
 * aborts every other Supabase request (the main project above all), so the app it serves cannot reach it.
 */
export function allowedRequest(requestUrl, testUrl) {
  let host;
  try {
    host = new URL(requestUrl).hostname;
  } catch {
    return true;
  }
  const atSupabase = host === 'supabase.co' || host.endsWith('.supabase.co') || host === 'supabase.in' || host.endsWith('.supabase.in');
  return !atSupabase || host === new URL(testUrl).hostname;
}

/** Signs the bench account in with its password; the session comes back for the browser. */
export async function signInBench(project, account) {
  const db = createClient(project.url, project.key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: patientFetch() } });
  const result = await db.auth.signInWithPassword(account);
  if (result.error || !result.data.session) {
    throw new BenchStop(`Couldn't sign the bench account in: ${result.error?.message ?? 'no session'}. Run npm run bench:setup first, or check .env.bench.`);
  }
  return { db, session: result.data.session };
}

/** Loads `.env.test` and `.env.bench` into the environment when a bench script is run by hand; each is required. */
export function loadBenchEnv(name) {
  for (const file of ['.env.test', '.env.bench']) {
    try {
      process.loadEnvFile(file);
    } catch {
      console.error(`${name} stopped: ${file} not found (see docs/testing.md, The Pack bench).`);
      process.exit(1);
    }
  }
  return { ...process.env };
}
