// perf-feel: what a player feels, timed (the timing kit; ticket #879, SB-1 of docs/specs/speed-batch.md; first written
// for the speed pass of 9 Dec 2026). It runs on Francis's PC (Home One), never in CI: it needs the real network.
//
//   npm run perf:feel -- [--browser webkit|chromium] [--pack] [--out <folder>] [--label <text>]   (the TEST project, from .env.test)
//   npm run perf:feel -- --local [...]                                                             (a local Supabase)
//
// It never runs against the main project (checkPerfProject refuses it). It reuses scripts/perf-run.mjs's invented
// campaign (a GM and six players, hard rule 2), its production build and its seven browsers (WebKit by default), then
// times each of eleven steps a person feels, from the tap to the result on screen ("shown"), and to the device's last
// request answered ("settled"). For each step it also counts the device's requests and their chain depth
// (scripts/perf-count.mjs: round trips in a row, which a slower network multiplies). Reported, never gated: the
// counter's counts and depths are the gate (npm run perf:count). Each speed batch row gives its step's before and
// after in its pr-text.md.
// --pack adds an invented setting pack (the m5b fixture plus 2,000 generated items) and 24 more lines on the Pack player, so
// the setting rules weigh what a real campaign's do. It removes the campaign, its people and the pack at the end.
// One device's requests in one step, as a timeline: node scripts/perf-timeline.mjs <records.json> <mark> <device>.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { chainDepth } from './perf-count.mjs';
import { CAMPAIGN, checkPerfProject, envFromStatus, GIVEN_ITEM, perfRunSteps, PLACE, PerfStop } from './perf-run.mjs';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const browserKind = value('--browser', 'webkit');
const label = value('--label', '');
const withPack = flag('--pack');

let env = { ...process.env };
if (flag('--local')) {
  const { execFileSync } = await import('node:child_process');
  env = { ...env, ...envFromStatus(execFileSync('npx', ['supabase', 'status', '-o', 'env'], { encoding: 'utf8', shell: process.platform === 'win32' })) };
} else if (!env.VITE_SUPABASE_URL) {
  process.loadEnvFile('.env.test');
  env = { ...process.env };
}
const project = checkPerfProject(env);
const out = resolve(value('--out', `test-results/perf-feel/${new Date().toISOString().replace(/[:.]/g, '-')}`));
mkdirSync(out, { recursive: true });

/** The ≡ that opens the drawer; on a tablet the tabs are the drawer's Sections rows (mpd-1, mpd-2; #1167). */
const menu = (page) => page.getByRole('button', { name: 'Menu' }).first();
/** Opens the drawer and taps the Sections row whose words start with name (a row may add what waits, "Pack, 2 new"). */
const goTo = async (page, name) => {
  await menu(page).click();
  await page.getByRole('region', { name: 'Sections' }).getByRole('button', { name: new RegExp(`^${name}`) }).click();
};

/** An invented setting pack: the committed invented fixture, plus generated items (hard rule 2: no game content). */
function inventedPack() {
  const fixture = JSON.parse(readFileSync('scripts/fixtures/m5b-creation.fixture.json', 'utf8'));
  const words = ['Reed', 'Lantern', 'Heron', 'Sluice', 'Bog', 'Fen', 'Moss', 'Willow', 'Ferry', 'Eel'];
  const things = ['hook', 'net', 'charm', 'spade', 'pot', 'rope', 'lamp', 'satchel', 'pole', 'flute'];
  const extra = [];
  for (let i = 0; i < 2000; i += 1) {
    const name = `${words[i % 10]} ${things[Math.floor(i / 10) % 10]} ${Math.floor(i / 100) + 1}`;
    extra.push({ id: `gen-item-${i}`, name, category: 'goods', value: { sp: (i % 9) + 1 }, weightCoin: (i % 5) * 10 + 10, slots: 1, blurb: `An invented ${name.toLowerCase()} for the speed test, with a line of text about it so the entry weighs what a real one does.`, source: 'p. 1' });
  }
  fixture.items = [...(fixture.items ?? []), ...extra];
  fixture.meta = { ...(fixture.meta ?? {}), name: 'Speed test setting', kind: 'setting' };
  return fixture;
}

async function addPack(world) {
  const { readPackJson } = await import('../src/modules/library/packFile.ts');
  const read = readPackJson(JSON.stringify(inventedPack()));
  if (!read.ok) throw new PerfStop(`The invented pack did not read: ${read.message}`);
  const gm = createClient(project.url, project.key, { auth: { persistSession: false, autoRefreshToken: false } });
  await gm.auth.setSession(world.people[0].session);
  const meta = read.pack.meta;
  const made = await gm.rpc('import_pack', {
    meta: { name: meta.name, version: meta.version ?? '1', kind: meta.kind ?? 'setting', format_version: meta.formatVersion ?? 2, source: meta.source ?? '', notes: meta.notes ?? '', extra: meta.extra ?? {} },
    entries: read.pack.entries.map((e) => ({ kind: e.kind, pack_entry_id: e.packEntryId, name: e.name, data: e.data })),
    replace_pack_id: null,
  });
  if (made.error) throw new PerfStop(`import_pack: ${made.error.message}`);
  const link = await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: made.data, option_choices: {}, priority: 1 });
  if (link.error) throw new PerfStop(`campaign_packs: ${link.error.message}`);
  const packer = await world.admin.from('actors').select('id').eq('campaign_id', world.campaignId).eq('owner_user_id', world.people[6].id).single();
  const lines = Array.from({ length: 24 }, (_, i) => ({ campaign_id: world.campaignId, actor_id: packer.data.id, how_got: 'found', name: `Pack line ${String(i + 1).padStart(2, '0')}`, qty: (i % 3) + 1 }));
  const added = await world.admin.from('inventory_lines').insert(lines);
  if (added.error) throw new PerfStop(`inventory_lines: ${added.error.message}`);
  return { packId: made.data, entries: read.pack.entries.length, gm };
}

const steps = [];
function stepOf(records, name, device, at, shownMs, until) {
  const rs = records.filter((r) => r.device === device && r.start >= at && r.start < until && !/^wss?:/.test(r.url));
  const api = rs.filter((r) => /\/rest\/v1\//.test(r.url));
  const settled = rs.length ? Math.max(...rs.map((r) => r.end)) - at : 0;
  const row = { step: name, device, shownMs, settledMs: settled, requests: rs.length, apiRequests: api.length, chain: chainDepth(rs), apiChain: chainDepth(api), kB: Math.round(rs.reduce((s, r) => s + (r.bytes ?? 0), 0) / 1024) };
  steps.push(row);
  return row;
}

async function timeShown(locatorFn, page, at = Date.now(), timeout = 30_000) {
  try {
    await locatorFn(page).waitFor({ state: 'visible', timeout });
    return Date.now() - at;
  } catch {
    return null;
  }
}

const world = await perfRunSteps.buildWorld(project);
let pack = null;
try {
  if (withPack) pack = await addPack(world);
  const app = await perfRunSteps.startApp(project);
  try {
    const b = await perfRunSteps.openDevices(browserKind, project, world);
    const { devices, records, quiet } = b;
    const page = (id) => devices.find((d) => d.id === id).page;
    const gm = page('gm');
    const packer = page('pack-1');
    const marks = [];
    const mark = (name) => {
      const at = Date.now();
      marks.push({ name, at });
      return at;
    };
    try {
      // 1. Cold start, seven devices at once: the address typed to "Your campaigns".
      const coldAt = mark('cold');
      const cold = await Promise.all(devices.map(async ({ id, page: p }) => {
        await p.goto(app.url);
        return [id, await timeShown((x) => x.getByRole('button', { name: CAMPAIGN }).first(), p, coldAt)];
      }));
      await quiet('cold start');
      const coldEnd = Date.now();
      for (const [id, ms] of cold) stepOf(records, '1 cold start to Your campaigns', id, coldAt, ms, coldEnd);

      // 2. Open the campaign, seven at once: a player lands on the Player tab; the GM on the Scene.
      const openAt = mark('open');
      const opened = await Promise.all(devices.map(async ({ id, page: p }) => {
        await p.getByRole('button', { name: CAMPAIGN }).first().click();
        if (id === 'gm') {
          await p.getByRole('button', { name: 'Start session' }).waitFor({ timeout: 30_000 }).catch(() => undefined);
        } else {
          await menu(p).waitFor({ timeout: 30_000 }).catch(() => undefined);
          await p.waitForFunction(() => !document.body.innerText.includes('Opening…'), null, { timeout: 30_000 }).catch(() => undefined);
        }
        return [id, Date.now() - openAt];
      }));
      await quiet('the first open');
      const openEnd = Date.now();
      for (const [id, ms] of opened) stepOf(records, '2 open the campaign', id, openAt, ms, openEnd);

      // 3-6. The Pack player's tabs: Pack, Scene, Player, Pack again (second visit).
      const tab = async (name, tabName, shown) => {
        const at = mark(name);
        await goTo(packer, tabName);
        const ms = await timeShown(shown, packer, at);
        await quiet(name, 'pack-1');
        stepOf(records, name, 'pack-1', at, ms, Date.now());
      };
      const itemShown = (p) => p.getByRole('button', { name: new RegExp(`^${GIVEN_ITEM}`) }).first();
      const noOpening = (p) => p.locator('body:not(:has-text("Opening…"))');
      await tab('3 Pack tab, first visit', 'Pack', itemShown);
      await tab('4 Scene tab, first visit', 'Scene', noOpening);
      await tab('5 Player tab, back', 'Player', noOpening);
      await tab('6 Pack tab, second visit', 'Pack', itemShown);

      // Not timed: the GM starts a session and an expedition (as perf-run does).
      await gm.getByRole('button', { name: 'Start session' }).click();
      await gm.getByRole('button', { name: 'Depart' }).click();
      const sheet = gm.getByRole('dialog', { name: /Depart$/ });
      const unpicked = sheet.getByRole('button', { name: 'Where?: Pick a Location' });
      if ((await unpicked.count()) > 0) {
        await unpicked.click();
        await gm.getByRole('button', { name: /^Other: / }).click();
        await gm.getByRole('textbox', { name: "A place that isn't listed" }).fill(PLACE);
        await gm.getByRole('button', { name: 'Set place' }).click();
      }
      await sheet.getByRole('button', { name: 'Start' }).click();
      await gm.getByRole('button', { name: /^Next (turn|day)$/ }).waitFor({ timeout: 30_000 });
      await quiet('the expedition starting');

      // 7. Next turn: the GM's own result, and each other device catching up (shown: "turn 2" on a players' Scene).
      const turnAt = mark('turn');
      await gm.getByRole('button', { name: /^Next (turn|day)$/ }).click();
      const turnShown = await Promise.all(devices.map(async ({ id, screen, page: p }) => {
        if (id === 'gm') return [id, await timeShown((x) => x.getByRole('heading', { name: new RegExp(`^${PLACE}, (turn|day) 2$`) }), p, turnAt)];
        if (screen === 'players-scene') {
          const ok = await p.getByText(/(turn|day) 2/).first().waitFor({ timeout: 15_000 }).then(() => true, () => false);
          return [id, ok ? Date.now() - turnAt : null];
        }
        return [id, null];
      }));
      await quiet('Next turn');
      const turnEnd = Date.now();
      for (const [id, ms] of turnShown) stepOf(records, '7 Next turn (GM taps; others follow)', id, turnAt, ms, turnEnd);

      // 8. The Pack player gives an item (a tap shown at once, pa-4): shown = the line gone from the list.
      await goTo(packer, 'Pack');
      await quiet('back to Pack', 'pack-1');
      await packer.getByRole('button', { name: new RegExp(`^${GIVEN_ITEM}`) }).first().click();
      // The item's sheet says "Give to" since LR-7 (#1028); the At hand pop-up keeps "Give to…".
      await packer.getByRole('button', { name: /^Give to…?$/ }).click();
      const dialog = packer.getByRole('dialog', { name: `Give ${GIVEN_ITEM}` });
      const target = dialog.getByRole('button', { name: /^Give to / }).first();
      await target.waitFor();
      const giveAt = mark('give');
      await target.click();
      const goneMs = await packer.getByRole('button', { name: new RegExp(`^${GIVEN_ITEM}`) }).first().waitFor({ state: 'detached', timeout: 30_000 }).then(() => Date.now() - giveAt, () => null);
      const toastMs = await packer.getByText(new RegExp(`^Gave ${GIVEN_ITEM}`)).waitFor({ timeout: 30_000 }).then(() => Date.now() - giveAt, () => null);
      await quiet('the give');
      const giveEnd = Date.now();
      const gave = stepOf(records, '8 give an item (the giver)', 'pack-1', giveAt, goneMs, giveEnd);
      gave.toastMs = toastMs;
      const write = records.filter((r) => r.device === 'pack-1' && r.start >= giveAt && r.method !== 'GET' && /\/rest\/v1\//.test(r.url)).sort((a, c) => a.start - c.start)[0];
      gave.writeMs = write ? write.end - giveAt : null;
      for (const { id } of devices) if (id !== 'pack-1') stepOf(records, '8 give an item (others follow)', id, giveAt, null, giveEnd);

      // 9. A warm start: the Pack player reloads (browser cache, signed in), to Your campaigns, then into the campaign.
      const warmAt = mark('warm');
      await packer.reload();
      const warmMs = await timeShown((x) => x.getByRole('button', { name: CAMPAIGN }).first(), packer, warmAt);
      await quiet('warm start', 'pack-1');
      stepOf(records, '9 warm start to Your campaigns', 'pack-1', warmAt, warmMs, Date.now());
      const reopenAt = mark('reopen');
      await packer.getByRole('button', { name: CAMPAIGN }).first().click();
      await menu(packer).waitFor({ timeout: 30_000 });
      await packer.waitForFunction(() => !document.body.innerText.includes('Opening…'), null, { timeout: 30_000 }).catch(() => undefined);
      const reopenMs = Date.now() - reopenAt;
      await quiet('reopen', 'pack-1');
      stepOf(records, '10 open the campaign again (warm)', 'pack-1', reopenAt, reopenMs, Date.now());

      // 11. Open from the device copy (DC2, #886; dc-1, page 80-A1; target under 0.3 s): a reload empties the store in
      // memory, so the campaign opens on what this device saw last time. Timed from the tap on the campaign to the
      // Player tab's content (its Vitals), with nothing from the network on the way.
      await packer.reload();
      await packer.getByRole('button', { name: CAMPAIGN }).first().waitFor({ timeout: 30_000 });
      await quiet('reload before the copy', 'pack-1');
      const copyAt = mark('copy');
      await packer.getByRole('button', { name: CAMPAIGN }).first().click();
      const copyMs = await timeShown((x) => x.getByRole('region', { name: 'Vitals' }), packer, copyAt);
      await quiet('open from the copy', 'pack-1');
      stepOf(records, '11 open from the device copy (Player tab content)', 'pack-1', copyAt, copyMs, Date.now());
    } catch (error) {
      const lines = await b.snapshot(join(out, 'stopped')).catch(() => []);
      console.log(`Stopped: ${error?.message ?? error}\n${lines.join('\n')}`);
    } finally {
      writeFileSync(join(out, 'records.json'), JSON.stringify({ marks, records }, null, 1));
      await b.close();
    }
  } finally {
    await app.stop();
  }
} finally {
  if (pack) await world.admin.from('campaign_packs').delete().eq('pack_id', pack.packId);
  await perfRunSteps.tearDown(world);
  if (pack) await world.admin.from('packs').delete().eq('id', pack.packId);
}

const where = project.local ? 'local Supabase' : 'TEST project (real network)';
const head = `perf-feel ${label} — ${where}, ${browserKind}${pack ? `, invented pack of ${pack.entries} entries + 24 lines` : ''}, ${new Date().toISOString()}`;
const table = ['| step | device | shown ms | settled ms | requests (api) | chain (api) | kB |', '|---|---|---|---|---|---|---|'];
for (const s of steps) table.push(`| ${s.step} | ${s.device} | ${s.shownMs ?? '–'}${s.toastMs ? ` (toast ${s.toastMs}, write ${s.writeMs})` : ''} | ${s.settledMs} | ${s.requests} (${s.apiRequests}) | ${s.chain} (${s.apiChain}) | ${s.kB} |`);
const report = `${head}\n\n${table.join('\n')}\n`;
writeFileSync(join(out, 'report.md'), report);
writeFileSync(join(out, 'steps.json'), JSON.stringify(steps, null, 1));
console.log(report);
console.log(`Written to ${out}`);
