// The Pack bench's steps in the browser (ticket #321; docs/testing.md, The Pack bench): import a pack file or a bundle
// through the app's own Rules library, as a GM does, then open each named screen and save a picture of it. Used by
// `npm run bench:run` against the app on the TEST project, and by tests/layout/bench.spec.ts against the layout page.
// Every step finds things by the words a person sees, so a reworded button fails here as it would for a person. A GM's
// section opens through openTab, the same steps the layout tests take (#1244).

import { openTab } from '../tests/layout/playerTabs.ts';

/**
 * The screens the bench knows how to open, in the order it opens them. `preview`, `library` and `browse` come from
 * the import itself; the others start again from the app's first screen.
 */
export const SCREENS = [
  { name: 'preview', what: 'the import (or update) preview, before saving' },
  { name: 'library', what: 'the Rules library once it is saved, with its message' },
  { name: 'browse', what: "the pack's entries in the Rules library" },
  { name: 'campaign', what: 'the bench campaign, as its GM opens it' },
  { name: 'rules', what: "the campaign's Rules" },
  { name: 'players', what: "the campaign's Players, a character per class" },
];

/** The screens named with --screens (all when none is named), in the bench's order. An unknown name is refused. */
export function pickScreens(named) {
  const all = SCREENS.map((s) => s.name);
  if (!named || named.length === 0) return all;
  const unknown = named.filter((n) => !all.includes(n));
  if (unknown.length > 0) throw new Error(`Unknown screen${unknown.length > 1 ? 's' : ''}: ${unknown.join(', ')}. The bench knows ${all.join(', ')}.`);
  return all.filter((n) => named.includes(n));
}

/** How long an import may take, its pictures included. */
const IMPORT_OVER_MS = 5 * 60_000;

const IMPORT = /^Import (a file|files)$/;

/** What a brand-new bench account is called on the app's first-run screen "What should we call you?" (#549). */
export const BENCH_NAME = 'Pack bench';

const campaignsHeading = (page) => page.getByRole('heading', { name: 'Your campaigns' });
const nameHeading = (page) => page.getByRole('heading', { name: 'What should we call you?' });

/**
 * Waits for whichever first screen the app shows once signed in: Your campaigns, or, for an account that has never
 * chosen a name, "What should we call you?". On the second it types BENCH_NAME, taps Continue and
 * waits for Your campaigns; an account that has its name goes straight on. The name screen can come up later than a
 * quick look at the page would see it, so this waits for either heading rather than looking once.
 */
async function passFirstScreen(page, ctx) {
  const campaigns = campaignsHeading(page);
  const asking = nameHeading(page);
  await campaigns.or(asking).first().waitFor();
  if (!(await asking.isVisible())) return;
  // Exact: the name's ⓘ, "About Your name" (#1133 R4-59), has the words too.
  await page.getByLabel('Your name', { exact: true }).fill(BENCH_NAME);
  await page.getByRole('button', { name: 'Continue' }).click();
  try {
    await campaigns.waitFor({ timeout: 30_000 });
  } catch (error) {
    if (error?.name !== 'TimeoutError') throw error;
    await shoot(page, ctx, 'name-not-saved');
    throw new Error(`The app didn't take the name ${BENCH_NAME} on its first-run screen: ${await saying(page)}`);
  }
  ctx.namedAs = BENCH_NAME;
}

/** A picture of the page as it is, named for its screen. */
async function shoot(page, ctx, name) {
  const path = `${ctx.out}/${name}.png`;
  await page.screenshot({ path, fullPage: true });
  ctx.saved.push(path);
}

async function openLibrary(page, ctx) {
  // From Your campaigns: the app's first screen, opened afresh unless the page is on it (or on the name screen) already.
  if (!(await campaignsHeading(page).or(nameHeading(page)).first().isVisible())) await page.goto(ctx.home);
  await passFirstScreen(page, ctx);
  await page.getByRole('button', { name: 'Account and device options' }).click();
  await page.getByRole('button', { name: 'Rules library' }).click();
  await page.getByRole('heading', { name: 'Rules library' }).waitFor();
}

/** What the page says at the moment: its toasts and alerts, for a step that went wrong. */
async function saying(page) {
  const texts = await page.locator('.toast-host, [role="alert"]').allInnerTexts();
  return texts.map((t) => t.trim()).filter(Boolean).join(' / ') || 'nothing on the page says why';
}

/**
 * Waits until the library's list has loaded: its count of packs, or that it has none. The page's heading and its Import
 * button show before that, so a look for the pack's own Update at once finds none and imports a second copy (#2015).
 */
async function libraryLoaded(page, ctx) {
  const listed = page.getByText(/^Your own: \d+ packs?\.$/).or(page.getByText('Nothing in your library yet.', { exact: true }));
  const failed = page.getByText("Couldn't load your library.");
  await listed.or(failed).first().waitFor();
  if ((await failed.count()) === 0) return;
  await shoot(page, ctx, 'library-not-loaded');
  throw new Error("The app couldn't load the library, so the bench can't tell an update from a new pack. Nothing was imported.");
}

/**
 * Picks the file under the pack's own "Update … from a file" when the library has a pack of that name (so the
 * campaigns using it get the new version), else under "Import a file"; then saves the preview.
 */
async function importFile(page, ctx, shots) {
  await openLibrary(page, ctx);
  await libraryLoaded(page, ctx);
  const update = page.getByLabel(`Update ${ctx.packName} from a file`);
  const copies = await update.count();
  const updating = copies > 0;
  if (copies > 1) ctx.notes.push(`the library holds ${copies} packs of this name; the first in the list was updated`);
  await (updating ? update.first() : page.getByLabel(IMPORT)).setInputFiles(ctx.file);
  const preview = page.getByRole('region', { name: 'Preview' });
  try {
    await preview.waitFor({ timeout: 30_000 });
  } catch {
    await shoot(page, ctx, 'not-read');
    throw new Error(`The app didn't read ${ctx.file.name}: ${await saying(page)}`);
  }
  if (shots.includes('preview')) await shoot(page, ctx, 'preview');
  // An Update's button says the campaigns it reaches (frame 56-5, #318): "Update", "Update in 1 campaign", "Update in 3 campaigns".
  await preview.getByRole('button', { name: updating ? /^Update( in \d+ campaigns?)?$/ : 'Save to your library', ...(updating ? {} : { exact: true }) }).click();
  try {
    await preview.waitFor({ state: 'detached', timeout: 60_000 });
  } catch {
    await shoot(page, ctx, 'not-saved');
    throw new Error(`The app didn't save ${ctx.packName}: ${await saying(page)}`);
  }
  // A bundle with a picture missing: the app names it in a Side sheet ("Imported" or "Updated" over the pack's name).
  const missing = page.getByRole('dialog', { name: new RegExp(`^(Imported|Updated): `) });
  // The import's card once the import is over (FX2-15): its heading is the app's word on it.
  const over = page.locator('.import-card[data-state="done"], .import-card[data-state="failed"]');
  // A bundle's pictures go one after another, so a slow line takes minutes; leaving the page would stop those not sent.
  await over
    .or(missing)
    .first()
    .waitFor({ timeout: IMPORT_OVER_MS })
    .catch(() => ctx.notes.push(`the import was not over after ${IMPORT_OVER_MS / 60_000} minutes; pictures not yet sent are lost`));
  const said = (await over.count()) > 0 ? (await over.getByRole('heading').innerText()).trim() : await saying(page);
  ctx.notes.push((await missing.count()) > 0 ? `a picture is missing from the bundle: ${(await missing.innerText()).replace(/\s+/g, ' ')}` : `the app said: ${said}`);
  ctx.updated = updating;
  if (shots.includes('library')) await shoot(page, ctx, 'library');
  if (shots.includes('browse')) {
    if ((await missing.count()) > 0) await page.keyboard.press('Escape');
    await page.getByRole('button', { name: `Browse ${ctx.packName}`, exact: true }).click();
    await page.getByRole('heading', { level: 1, name: ctx.packName, exact: true }).waitFor();
    await shoot(page, ctx, 'browse');
  }
}

async function openCampaign(page, ctx) {
  await page.goto(ctx.home);
  await passFirstScreen(page, ctx);
  await page.getByRole('button', { name: ctx.campaign }).first().click();
  await page.getByRole('navigation', { name: 'Campaign sections' }).or(page.locator('.top-row--menu-bar')).first().waitFor();
}

const OPEN = {
  async campaign(page, ctx) {
    await openCampaign(page, ctx);
    await shoot(page, ctx, 'campaign');
  },
  async rules(page, ctx) {
    await openCampaign(page, ctx);
    await openTab(page, 'Rules');
    await shoot(page, ctx, 'rules');
  },
  async players(page, ctx) {
    await openCampaign(page, ctx);
    await openTab(page, 'Players');
    await shoot(page, ctx, 'players');
  },
};

/**
 * The bench's steps, in order: the import (with its pictures), then each other named screen. `ctx` holds where the
 * app starts (`home`), the file as Playwright takes it, the pack's name, the campaign's name, the folder for the
 * pictures and the screens. It comes back with the pictures saved, what the app said, and `namedAs`: the name given on that
 * screen, or null when the account already had one.
 */
export async function runBenchSteps(page, input) {
  const ctx = { ...input, saved: [], notes: [], namedAs: null };
  const shots = pickScreens(input.screens);
  await importFile(page, ctx, shots);
  for (const name of shots) if (OPEN[name]) await OPEN[name](page, ctx);
  return { saved: ctx.saved, notes: ctx.notes, updated: ctx.updated, namedAs: ctx.namedAs };
}
