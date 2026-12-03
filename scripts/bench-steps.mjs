// The Pack bench's steps in the browser (ticket #321; docs/testing.md, The Pack bench): import a pack file or a bundle
// through the app's own Rules library, as a GM does, then open each named screen and save a picture of it. Used by
// `npm run bench:run` against the app on the TEST project, and by tests/layout/bench.spec.ts against the layout page.
// Every step finds things by the words a person sees, so a reworded button fails here as it would for a person.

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

const IMPORT = /^Import (a file|files)$/;

/** A picture of the page as it is, named for its screen. */
async function shoot(page, ctx, name) {
  const path = `${ctx.out}/${name}.png`;
  await page.screenshot({ path, fullPage: true });
  ctx.saved.push(path);
}

async function openLibrary(page, ctx) {
  // From Your campaigns: the app's first screen, opened afresh unless the page is on it already.
  const campaigns = page.getByRole('heading', { name: 'Your campaigns' });
  if (!(await campaigns.isVisible())) await page.goto(ctx.home);
  await campaigns.waitFor();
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
 * Picks the file under the pack's own "Update … from a file" when the library has a pack of that name (so the
 * campaigns using it get the new version), else under "Import a file"; then saves the preview.
 */
async function importFile(page, ctx, shots) {
  await openLibrary(page, ctx);
  const update = page.getByLabel(`Update ${ctx.packName} from a file`);
  const updating = (await update.count()) > 0;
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
  // The app's word on it (its toast, or that sheet), noted as it is.
  await page.locator('.toast-host').or(missing).first().waitFor({ timeout: 10_000 }).catch(() => {});
  ctx.notes.push((await missing.count()) > 0 ? `a picture is missing from the bundle: ${(await missing.innerText()).replace(/\s+/g, ' ')}` : `the app said: ${await saying(page)}`);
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
  await page.getByRole('heading', { name: 'Your campaigns' }).waitFor();
  await page.getByRole('button', { name: ctx.campaign }).first().click();
  await page.getByRole('navigation', { name: 'Campaign sections' }).waitFor();
}

const section = (page, name) => page.getByRole('navigation', { name: 'Campaign sections' }).getByRole('button', { name });

const OPEN = {
  async campaign(page, ctx) {
    await openCampaign(page, ctx);
    await shoot(page, ctx, 'campaign');
  },
  async rules(page, ctx) {
    await openCampaign(page, ctx);
    await section(page, 'Rules').click();
    await shoot(page, ctx, 'rules');
  },
  async players(page, ctx) {
    await openCampaign(page, ctx);
    await section(page, /^Players/).click();
    await shoot(page, ctx, 'players');
  },
};

/**
 * The bench's steps, in order: the import (with its pictures), then each other named screen. `ctx` holds where the
 * app starts (`home`), the file as Playwright takes it, the pack's name, the campaign's name, the folder for the
 * pictures and the screens; it comes back with the pictures saved and what the app said.
 */
export async function runBenchSteps(page, input) {
  const ctx = { ...input, saved: [], notes: [] };
  const shots = pickScreens(input.screens);
  await importFile(page, ctx, shots);
  for (const name of shots) if (OPEN[name]) await OPEN[name](page, ctx);
  return { saved: ctx.saved, notes: ctx.notes, updated: ctx.updated };
}
