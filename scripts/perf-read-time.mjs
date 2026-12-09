// The stop rule's measure (pa-5; spec performance-store, Moving the screens; ticket #727), a step of the request
// counter (scripts/perf-run.mjs): public.scene_for_players called by the seven people at once, round after round. Its
// lines in the report are scripts/perf-count.mjs's `readTimeLines`. Reported, never gated (ruling B7).
import { createClient } from '@supabase/supabase-js';

/** The read function the stop rule times, and how many rounds: the first is cold, the others count. */
export const TIMED_READ = 'scene_for_players';
export const READ_ROUNDS = 5;

/**
 * Times `call` for every caller at once, `rounds` times, one round after another: each round is one { ms } per
 * caller, or { ms, error } when the call answered an error (its words, given back by `call`) or threw. `call(caller)`
 * gives back null on an answer.
 */
export async function timeCallers(call, callers, rounds) {
  const out = [];
  for (let i = 0; i < rounds; i += 1) {
    out.push(
      await Promise.all(
        callers.map(async (caller) => {
          const started = performance.now();
          let error = null;
          try {
            error = await call(caller);
          } catch (thrown) {
            error = thrown?.message ?? String(thrown);
          }
          const ms = performance.now() - started;
          return error ? { ms, error: String(error) } : { ms };
        }),
      ),
    );
  }
  return out;
}

/**
 * The measure: each of the seven people signed in as themselves and naming nobody (the GM reads his own Scene, each
 * player theirs), called from this process, not the browsers (only three of them read it), on the campaign as the
 * drive left it (an expedition under way). A refused answer counts as a failed call.
 */
export async function timeRead(project, world) {
  const callers = world.people.map((person) =>
    createClient(project.url, project.key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${person.session.access_token}` } },
    }),
  );
  const call = async (db) => {
    const { data, error } = await db.rpc(TIMED_READ, { campaign: world.campaignId });
    if (error) return error.message;
    return data?.refused === true ? 'refused' : null;
  };
  return { name: TIMED_READ, rounds: await timeCallers(call, callers, READ_ROUNDS) };
}
