// The request counter's app and its quiet (ticket #739; scripts/perf-run.mjs): the production build it serves, and
// when a device, or all of them, has gone quiet.
import { resolve } from 'node:path';

/** Where the counter builds its own copy of the app (never dist/, which the deploy and the layout job use). */
export const APP_DIR = 'test-results/perf-app';

/**
 * This copy of the app, built for production and served on this computer with only this project's address and
 * publishable key: what a player's device is given. Not Vite's development server, whose React StrictMode mounts each
 * screen twice and so sends each opening read twice (the log's double load, #739).
 * `fail` stops the run with a plain message (perf-run.mjs's PerfStop).
 */
export async function startApp(project, fail) {
  const { build, preview } = await import('vite');
  // Set before the build: Vite lets these win over any .env file and bakes them into the app, so no other project
  // reaches it.
  process.env.VITE_SUPABASE_URL = project.url;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = project.key;
  const outDir = resolve(APP_DIR);
  await build({ build: { outDir, emptyOutDir: true }, logLevel: 'warn', clearScreen: false });
  const server = await preview({ build: { outDir }, preview: { port: 5191, strictPort: false }, logLevel: 'warn', clearScreen: false });
  const url = server.resolvedUrls?.local[0];
  if (!url || !/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url)) {
    await server.close();
    fail(`The app was served at ${url ?? 'no address'}, not on this computer.`);
  }
  return { url, stop: () => server.close() };
}

/**
 * Which requests are in flight and when the last one started or ended, in all and per device: quiet (in all, or for
 * one device) when none is in flight and nothing started or ended for quietMs.
 */
export function activity(now = () => Date.now()) {
  const all = { inFlight: 0, last: now() };
  const byDevice = new Map();
  const of = (id) => {
    if (!byDevice.has(id)) byDevice.set(id, { inFlight: 0, last: now() });
    return byDevice.get(id);
  };
  const touch = (id, change) => {
    for (const state of [all, of(id)]) {
      state.inFlight += change;
      state.last = now();
    }
  };
  return {
    began: (id) => touch(id, 1),
    ended: (id) => touch(id, -1),
    inFlight: (id) => (id === undefined ? all : of(id)).inFlight,
    quiet: (quietMs, id) => {
      const state = id === undefined ? all : of(id);
      return state.inFlight <= 0 && now() - state.last >= quietMs;
    },
  };
}

/** The app's settings from `npx supabase status -o env`, under the CLI's new names or its old ones (as CI reads them). */
export function envFromStatus(text) {
  const value = (name) => new RegExp(`^${name}="?([^"\\n]*)"?$`, 'm').exec(text)?.[1] ?? '';
  return {
    VITE_SUPABASE_URL: value('API_URL'),
    VITE_SUPABASE_PUBLISHABLE_KEY: value('PUBLISHABLE_KEY') || value('ANON_KEY'),
    SUPABASE_SECRET_KEY: value('SECRET_KEY') || value('SERVICE_ROLE_KEY'),
  };
}
