// Tests for the Pack bench's set-up (scripts/bench-setup.mjs and scripts/bench.mjs; ticket #321). Invented content
// only: the fixture pack is scripts/fixtures/m5b-creation.fixture.json. No network: the steps that reach the test
// project are stand-ins that note when they run.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { allowedRequest, BENCH_CAMPAIGN, BenchStop, checkBenchProject, readBenchAccount, sessionKeyFor } from './bench.mjs';
import { benchSetupSteps, planBench, run } from './bench-setup.mjs';
import { createAppRegistry } from '../src/app/commandRegistry.ts';
import { readPackJson } from '../src/modules/library/packFile.ts';
import { createFakeDb } from '../src/testing/fakeDb.ts';

const fixture = resolve(fileURLToPath(new URL('.', import.meta.url)), 'fixtures/m5b-creation.fixture.json');

const testEnv = {
  VITE_SUPABASE_URL: 'https://inventedtestref.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_invented',
  SUPABASE_SECRET_KEY: 'sb_secret_invented',
  SUPABASE_TEST_DB_URL: 'postgresql://postgres.inventedtestref:pw@host:5432/postgres',
  BENCH_EMAIL: 'bench@example.invalid',
  BENCH_PASSWORD: 'invented-not-a-password',
};
const MAIN = 'nplkqwzjdprpgpklatji';

/** Stand-ins for the steps that reach the test project, each noting its name when it runs, in order. */
function recorder() {
  const calls = [];
  const note = (name, value) => async (...args) => {
    calls.push(name);
    return typeof value === 'function' ? value(...args) : value;
  };
  const steps = {
    ensureAccount: note('make the account if it is not there', { made: true }),
    signIn: note('sign in', { db: {} }),
    session: note('read the account', { user: { id: 'u', roles: {} } }),
    importPacks: note('import the packs', (_ctx, packs) => new Map(packs.map((p) => [p, `id-${p.meta.name}`]))),
    findOrMakeCampaign: note('find or make the campaign', { id: 'c', made: true }),
    refresh: note('read the account again', (ctx) => ctx),
    attachPacks: note('attach the packs', ['Invented creation sample']),
    makeCharacters: note('make a character per class', (_ctx, _c, bench) => ({ made: bench.characters.map((c) => c.name), problems: [] })),
  };
  return { calls, steps };
}

describe('the bench refuses any project but the test one', () => {
  // Purpose: the bench stops, in its own words, when pointed at the main project or when its settings disagree.
  it('accepts the test project, and refuses the main one in either setting', () => {
    expect(checkBenchProject(testEnv).url).toBe('https://inventedtestref.supabase.co');
    expect(() => checkBenchProject({ ...testEnv, VITE_SUPABASE_URL: `https://${MAIN}.supabase.co` })).toThrow(BenchStop);
    expect(() => checkBenchProject({ ...testEnv, SUPABASE_TEST_DB_URL: `postgresql://postgres.${MAIN}:pw@host/postgres` })).toThrow(/main project/);
    expect(() => checkBenchProject({ ...testEnv, SUPABASE_TEST_DB_URL: 'postgresql://postgres.otherref:pw@host/postgres' })).toThrow(/same project/);
  });

  // Purpose: with the main project named, set-up stops before any step reaches a project.
  it('runs no step at all on the main project', async () => {
    const { calls, steps } = recorder();
    await expect(run({ argv: ['--packs', fixture], env: { ...testEnv, VITE_SUPABASE_URL: `https://${MAIN}.supabase.co` }, log: () => {}, steps })).rejects.toThrow(BenchStop);
    expect(calls).toEqual([]);
  });

  // Purpose: the account comes from the environment, never the repository; without it nothing runs.
  it('needs the account from the environment', async () => {
    expect(() => readBenchAccount({})).toThrow(/BENCH_EMAIL and BENCH_PASSWORD/);
    const { calls, steps } = recorder();
    await expect(run({ argv: ['--packs', fixture], env: { ...testEnv, BENCH_PASSWORD: '' }, log: () => {}, steps })).rejects.toThrow(/\.env\.bench/);
    expect(calls).toEqual([]);
  });

  // Purpose: the browser the bench drives can reach the test project and the app, and no other Supabase project.
  it('lets the browser reach only the test project', () => {
    const test = testEnv.VITE_SUPABASE_URL;
    expect(allowedRequest('https://inventedtestref.supabase.co/rest/v1/packs', test)).toBe(true);
    expect(allowedRequest('http://localhost:5190/src/main.tsx', test)).toBe(true);
    expect(allowedRequest(`https://${MAIN}.supabase.co/rest/v1/packs`, test)).toBe(false);
    expect(allowedRequest(`wss://${MAIN}.supabase.co/realtime/v1/websocket`, test)).toBe(false);
    expect(allowedRequest('https://someotherref.supabase.in/auth/v1/token', test)).toBe(false);
  });

  // Purpose: the session goes where the app looks for it, under the test project's own key.
  it("names the app's session key for the test project", () => {
    expect(sessionKeyFor(testEnv.VITE_SUPABASE_URL)).toBe('sb-inventedtestref-auth-token');
  });
});

describe('set-up, in order', () => {
  // Purpose: the steps run in this order: the account, signing in, the packs, the campaign, attaching, the characters.
  it('makes the account, then the library, then the campaign and its characters', async () => {
    const { calls, steps } = recorder();
    const lines = [];
    const summary = await run({ argv: ['--packs', fixture], env: testEnv, log: (l) => lines.push(l), steps });
    expect(calls).toEqual([
      'make the account if it is not there',
      'sign in',
      'read the account',
      'import the packs',
      'find or make the campaign',
      'read the account again',
      'attach the packs',
      'make a character per class',
    ]);
    expect(summary.accountMade).toBe(true);
    expect(summary.made.length).toBeGreaterThan(0);
    expect(lines).toContain(`  ${BENCH_CAMPAIGN}: made, with Invented creation sample`);
    // The password is never printed.
    expect(lines.join('\n')).not.toContain(testEnv.BENCH_PASSWORD);
  });

  // Purpose: run again on a standing bench, it reuses the campaign and does not read the account a second time.
  it('keeps the standing campaign on a second run', async () => {
    const { calls, steps } = recorder();
    steps.findOrMakeCampaign = async () => {
      calls.push('find or make the campaign');
      return { id: 'c', made: false };
    };
    const lines = [];
    await run({ argv: ['--packs', fixture], env: testEnv, log: (l) => lines.push(l), steps });
    expect(calls).not.toContain('read the account again');
    expect(lines).toContain(`  ${BENCH_CAMPAIGN}: already there, with Invented creation sample`);
  });

  // Purpose: a dry run prints the plan, one character per class, and needs neither project nor account.
  it('prints the plan on a dry run, with nothing reached', async () => {
    const { calls, steps } = recorder();
    const lines = [];
    const result = await run({ argv: ['--packs', fixture, '--dry-run'], env: {}, log: (l) => lines.push(l), steps });
    expect(result.dryRun).toBe(true);
    expect(calls).toEqual([]);
    expect(lines[0]).toBe(`${BENCH_CAMPAIGN}: Invented creation sample`);
    const classes = new Set(result.bench.characters.map((c) => c.classId));
    expect(classes.size).toBe(result.bench.characters.length);
  });
});

describe('the real steps, on the stand-in database', () => {
  // Purpose: a pack is attached by its own id, whether the bench just imported it (the first run) or updated it (a
  // library that holds an older version, on a campaign made new). An update answers with more than the id.
  // The seed script puts its packs in the library by the same function (putInLibrary).
  it('attaches a pack it updated, as it attaches one it imported', async () => {
    const world = createFakeDb();
    const gm = world.addPerson('bench@lantern.example', 'Pack bench');
    world.signInAs(gm);
    const pack = readPackJson(readFileSync(fixture, 'utf8')).pack;
    const bench = { ...planBench([pack]), chain: [pack], overlays: [] };
    const attachedIn = async (name) => {
      const campaignId = world.addCampaign(name, gm);
      const ctx = { registry: createAppRegistry(), db: world.db, user: { id: gm, roles: { [campaignId]: 'gm' } } };
      const ids = await benchSetupSteps.importPacks(ctx, [pack]);
      return benchSetupSteps.attachPacks(ctx, { id: campaignId, made: false }, bench, ids);
    };
    expect(await attachedIn('The Lantern Road')).toEqual([pack.meta.name]);
    expect(await attachedIn('The Salt Stair')).toEqual([pack.meta.name]);
    expect(world.tables.packs).toHaveLength(1);
    const packId = world.tables.packs[0].id;
    expect(world.tables.campaign_packs.map((link) => link.pack_id)).toEqual([packId, packId]);
  });
});

describe('the script loads as `npm run bench:setup` runs it', () => {
  // Purpose: Node itself, not the test runner, loads the script, so a name it imports that its source no longer exports
  // stops here (the review of #2048: `campaignPresets` moved to another file; seed-test-campaigns.test.mjs has the same).
  it('imports every name it asks for', () => {
    const script = new URL('./bench-setup.mjs', import.meta.url).href;
    const loaded = spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(script)});`], { encoding: 'utf8' });
    expect(loaded.stderr).not.toMatch(/does not provide an export named/);
    expect(loaded.status).toBe(0);
  });
});

describe('what the bench holds', () => {
  // Purpose: the bench holds one setting; packs that make two are refused rather than guessed between.
  it('refuses two settings at once', () => {
    const one = readPackJson(readFileSync(fixture, 'utf8'));
    const text = JSON.parse(readFileSync(fixture, 'utf8'));
    text.meta = { ...text.meta, id: 'invented-second-setting', name: 'Invented second setting' };
    const two = readPackJson(JSON.stringify(text));
    expect(() => planBench([one.pack, two.pack])).toThrow(/2 settings/);
  });

  // Purpose: --packs is needed, and a folder with no pack in it stops with a reason.
  it('needs --packs naming something readable', async () => {
    await expect(run({ argv: [], env: testEnv, log: () => {} })).rejects.toThrow(/--packs/);
    const empty = mkdtempSync(join(tmpdir(), 'bench-'));
    writeFileSync(join(empty, 'notes.txt'), 'not a pack');
    await expect(run({ argv: ['--packs', empty], env: testEnv, log: () => {} })).rejects.toThrow(/No pack could be read/);
  });
});
