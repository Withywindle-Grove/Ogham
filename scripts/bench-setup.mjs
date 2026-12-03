// Sets up the Pack bench on the TEST project (spec supplement-import, sp-18, I1; ticket #321; docs/testing.md, The
// Pack bench). Run with `npm run bench:setup -- --packs <folder or .pack.json>`; `-- --dry-run` only prints the plan
// and needs no account. In the manner of the seed script (scripts/seed-test-campaigns.mjs), through the app's own
// commands: it makes the bench account if it is not there yet, imports (or updates) the given packs into its library,
// finds or makes its one "Pack bench" campaign with those packs attached, and makes one character per class the
// campaign does not have yet. It never removes anything, so it can be run again after each ship: a new class gets its
// character, and what the Pack Creator changed by hand stays. The account comes from `.env.bench`, the project from
// `.env.test`; it refuses any project but the test one. No pack content lives here: packs are read when it runs.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { createAppRegistry } from '../src/app/commandRegistry.ts';
import { loadMethodOf } from '../src/app/loadMethod.ts';
import { createCampaign, updateCampaign } from '../src/core/campaignCommands.ts';
import { DEFAULT_TIME, startingSettings } from '../src/core/campaignSettings.ts';
import { runCommand } from '../src/core/commands.ts';
import { loadCurrentUser } from '../src/core/currentUser.ts';
import { applySheetLayout } from '../src/modules/characters/fields.ts';
import { createCharacter } from '../src/modules/characters/commands.ts';
import { attachPack, loadCampaignPacks } from '../src/modules/library/campaignPacks.ts';
import { importPack, loadLibrary, updatePack } from '../src/modules/library/library.ts';
import { campaignPresets } from '../src/modules/library/options.ts';
import { layoutFields } from '../src/modules/library/sheetLayout.ts';
import { BENCH_CAMPAIGN, BenchStop, checkBenchProject, loadBenchEnv, readBenchAccount, signInBench } from './bench.mjs';
import { fieldValuesFor, planFolder } from './seed-plan.mjs';
import { readPacks, SeedStop } from './seed-test-campaigns.mjs';

const stop = (message) => {
  throw new BenchStop(message);
};

/** The packs named with --packs (each a folder of .pack.json files or one file), read as the app reads them. */
export function readBenchPacks(argv) {
  const named = argv.flatMap((a, i) => (a === '--packs' ? [argv[i + 1] ?? ''] : []));
  if (named.length === 0) stop('Name the setting to put on the bench: --packs <folder or .pack.json> (one setting and the packs it needs).');
  const packs = [];
  const unreadable = [];
  for (const folder of named) {
    try {
      const read = readPacks(resolve(folder));
      packs.push(...read.packs);
      unreadable.push(...read.unreadable);
    } catch (error) {
      if (error instanceof SeedStop) stop(error.message);
      throw error;
    }
  }
  return { packs, unreadable };
}

/**
 * What the bench holds: one setting (the packs given, the base first) and a character per class, as the seed
 * script's "defaults" campaign plans them. More than one setting is refused rather than guessed between.
 */
export function planBench(packs) {
  const settings = planFolder(packs).filter((plan) => plan.campaigns.length > 0);
  if (settings.length === 0) stop('None of these packs has classes and ability scores of its own, so there is no setting to put on the bench.');
  // A setting another planned setting sits on (a base under its overlay) is part of that one, not a second setting.
  const tops = settings.filter((plan) => !settings.some((other) => other !== plan && other.chain.includes(plan.chain[plan.chain.length - 1])));
  if (tops.length > 1) stop(`These packs make ${tops.length} settings (${tops.map((p) => p.packName).join('; ')}). The bench holds one: name one setting and the packs it needs.`);
  const plan = tops[0];
  const defaults = plan.campaigns[0];
  return { packName: plan.packName, chain: plan.chain, overlays: plan.overlays ?? [], entries: plan.entries, choices: defaults.choices, characters: defaults.characters, skipped: defaults.skipped, note: plan.note };
}

export function describeBench(bench) {
  const lines = [`${BENCH_CAMPAIGN}: ${bench.packName}`];
  if (bench.note) lines.push(`  ${bench.note}`);
  if (bench.overlays.length > 0) lines.push(`  with ${bench.overlays.map((p) => p.meta.name).join(', ')} attached on top`);
  lines.push(`  ${bench.characters.length} characters, one per class:`);
  for (const c of bench.characters) lines.push(`    ${c.name}`);
  for (const s of bench.skipped) lines.push(`  no character for ${s.className}: ${s.reason}`);
  return lines;
}

/** The bench account: signed in if it is there, made first (confirmed, with the password from .env.bench) if not. */
async function ensureAccount(project, account) {
  const probe = createClient(project.url, project.key, { auth: { persistSession: false, autoRefreshToken: false } });
  const tried = await probe.auth.signInWithPassword(account);
  if (!tried.error) return { made: false };
  if (!/invalid login credentials/i.test(tried.error.message)) stop(`Couldn't check the bench account: ${tried.error.message}`);
  const admin = createClient(project.url, project.secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const made = await admin.auth.admin.createUser({ email: account.email, password: account.password, email_confirm: true });
  if (made.error) {
    stop(`Couldn't make the bench account: ${made.error.message}. If it is already there with another password, set the password from .env.bench on the test project's dashboard (Authentication → Users).`);
  }
  return { made: true };
}

/** Each pack of the setting in the bench's library: updated where a pack of that name and kind is there, else imported. */
async function importPacks({ registry, db, user }, packs) {
  const library = (await loadLibrary(db, user.id)) ?? stop("Couldn't read the bench's library.");
  const ids = new Map();
  for (const pack of packs) {
    const existing = library.find((p) => p.name === pack.meta.name && p.kind === pack.meta.kind);
    const done = existing
      ? await runCommand(registry, db, user, updatePack, { packId: existing.id, ownerUserId: user.id, pack })
      : await runCommand(registry, db, user, importPack, { pack });
    if (!done.ok) stop(`${pack.meta.name}: ${done.message}`);
    ids.set(pack, done.value);
  }
  return ids;
}

/** The one "Pack bench" campaign the bench account runs, made when there is none. */
async function findOrMakeCampaign({ registry, db, user }) {
  const gmOf = Object.entries(user.roles).flatMap(([id, role]) => (role === 'gm' ? [id] : []));
  if (gmOf.length > 0) {
    const found = await db.from('campaigns').select('id, name').in('id', gmOf).eq('name', BENCH_CAMPAIGN);
    if (found.error) stop(`Couldn't read the bench's campaigns: ${found.error.message}`);
    if (found.data.length > 0) return { id: found.data[0].id, made: false };
  }
  const made = await runCommand(registry, db, user, createCampaign, { name: BENCH_CAMPAIGN });
  if (!made.ok) stop(`Couldn't make the ${BENCH_CAMPAIGN} campaign: ${made.message}`);
  return { id: made.value, made: true };
}

/**
 * The setting's packs on the campaign, the base first, each with its own default choices; a pack already attached (by
 * name and kind) is left as it is. A campaign just made gets the starting settings and sheet layout, as New campaign does.
 */
async function attachPacks({ registry, db, user }, campaign, bench, packIds) {
  const attached = (await loadCampaignPacks(db, campaign.id)) ?? stop(`Couldn't read the packs on ${BENCH_CAMPAIGN}.`);
  const has = (pack) => attached.some((p) => p.name === pack.meta.name && p.kind === pack.meta.kind);
  const ownChoices = (pack) => {
    const own = new Set(pack.entries.filter((e) => e.kind === 'option').map((e) => e.packEntryId));
    return Object.fromEntries(Object.entries(bench.choices).filter(([id]) => own.has(id)));
  };
  const added = [];
  for (const pack of bench.chain) {
    if (has(pack)) continue;
    const done = await runCommand(registry, db, user, attachPack, { campaignId: campaign.id, packId: packIds.get(pack), optionChoices: ownChoices(pack) });
    if (!done.ok) stop(`Couldn't attach ${pack.meta.name}: ${done.message}`);
    added.push(pack.meta.name);
  }
  for (const pack of bench.overlays) {
    if (has(pack)) continue;
    const done = await runCommand(registry, db, user, attachPack, { campaignId: campaign.id, packId: packIds.get(pack) });
    if (!done.ok) stop(`Couldn't attach ${pack.meta.name}: ${done.message}`);
    added.push(pack.meta.name);
  }
  if (campaign.made) {
    const packChoices = bench.chain.map((pack) => ({ entries: pack.entries, choices: ownChoices(pack) }));
    const presets = campaignPresets(packChoices);
    const settings = startingSettings({ encumbranceMode: loadMethodOf(packChoices), time: { ...DEFAULT_TIME, ...presets.time } });
    const set = await runCommand(registry, db, user, updateCampaign, { campaignId: campaign.id, settings });
    if (!set.ok) stop(`Couldn't set up ${BENCH_CAMPAIGN}: ${set.message}`);
    const layout = layoutFields(bench.entries);
    if (layout.length > 0) {
      const laid = await runCommand(registry, db, user, applySheetLayout, { campaignId: campaign.id, fields: layout });
      if (!laid.ok) stop(`Couldn't lay out ${BENCH_CAMPAIGN}'s sheet: ${laid.message}`);
    }
  }
  return added;
}

/** One character per class the campaign has none of yet, made by the bench account as its GM (approved at once). */
async function makeCharacters({ registry, db, user }, campaign, bench) {
  const there = await db.from('actors').select('classes').eq('campaign_id', campaign.id).eq('kind', 'pc');
  if (there.error) stop(`Couldn't read ${BENCH_CAMPAIGN}'s characters: ${there.error.message}`);
  const classes = new Set(there.data.flatMap((row) => (Array.isArray(row.classes) ? row.classes.map((c) => c?.classRef) : [])));
  const made = [];
  const problems = [];
  for (const c of bench.characters) {
    if (classes.has(c.classId)) continue;
    const { values } = fieldValuesFor(bench.entries, c);
    const done = await runCommand(registry, db, user, createCharacter, {
      campaignId: campaign.id,
      kind: 'pc',
      name: c.name,
      level: c.level ?? 1,
      ...(c.hpMax ? { hpMax: c.hpMax } : {}),
      fields: values,
      classRef: c.classId,
      raceRef: c.raceId,
      creation: { method: c.method, rolled: c.rolled, scores: c.scores },
      editedFields: [],
    });
    if (done.ok) made.push(c.name);
    else problems.push(`${c.name}: ${done.message}`);
  }
  return { made, problems };
}

/** The real steps; the tests give their own to check the order and that nothing runs before the project is checked. */
export const benchSetupSteps = {
  ensureAccount,
  signIn: signInBench,
  async session(db) {
    return { registry: createAppRegistry(), db, user: (await loadCurrentUser(db)) ?? stop("Couldn't read the bench account.") };
  },
  importPacks,
  findOrMakeCampaign,
  // Making the campaign changes the account's roles, which the next commands check: read them again.
  async refresh(ctx) {
    return { ...ctx, user: (await loadCurrentUser(ctx.db)) ?? stop("Couldn't read the bench account.") };
  },
  attachPacks,
  makeCharacters,
};

export async function run({ argv, env, log = console.log, steps = benchSetupSteps }) {
  const { packs, unreadable } = readBenchPacks(argv);
  if (packs.length === 0) stop('No pack could be read from --packs.');
  const bench = planBench(packs);
  if (argv.includes('--dry-run')) {
    for (const line of [...describeBench(bench), ...unreadable.map((u) => `unreadable ${u}`)]) log(line);
    return { dryRun: true, bench };
  }
  // The project and the account are checked before anything goes out.
  const project = checkBenchProject(env);
  const account = readBenchAccount(env);
  const { made: accountMade } = await steps.ensureAccount(project, account);
  const { db } = await steps.signIn(project, account);
  let ctx = await steps.session(db);
  const packIds = await steps.importPacks(ctx, [...bench.chain, ...bench.overlays]);
  const campaign = await steps.findOrMakeCampaign(ctx);
  if (campaign.made) ctx = await steps.refresh(ctx);
  const attached = await steps.attachPacks(ctx, campaign, bench, packIds);
  const characters = await steps.makeCharacters(ctx, campaign, bench);
  const summary = { accountMade, campaignMade: campaign.made, attached, made: characters.made, problems: [...unreadable.map((u) => `unreadable ${u}`), ...bench.skipped.map((s) => `no character for ${s.className}: ${s.reason}`), ...characters.problems] };
  log('');
  log('Pack bench');
  log(`  account: ${accountMade ? 'made' : 'already there'}`);
  log(`  ${BENCH_CAMPAIGN}: ${campaign.made ? 'made' : 'already there'}, with ${bench.packName}`);
  if (attached.length > 0) log(`  attached: ${attached.join(', ')}`);
  log(`  characters made: ${characters.made.length > 0 ? characters.made.join(', ') : 'none (every class has one)'}`);
  for (const p of summary.problems) log(`  note: ${p}`);
  return summary;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  const env = argv.includes('--dry-run') ? { ...process.env } : loadBenchEnv('bench:setup');
  run({ argv, env }).catch((error) => {
    console.error(`bench:setup stopped: ${error instanceof BenchStop ? error.message : (error.stack ?? error)}`);
    process.exit(1);
  });
}
