// Playwright: layout checks in a real browser (WebKit, Safari's engine) at phone and tablet widths.
// Run with `npm run test:layout`. Uses layout.html, which loads the real screens against the stand-in
// database, so it never touches Supabase. See docs/testing.md.
import { defineConfig, devices } from '@playwright/test';
import { layoutBuilt, layoutPort, sourcePort } from './src/testing/layoutPort.ts';

// Set by GitHub Actions. (Declared here so the project needn't add Node's type definitions.)
declare const process: { env: Record<string, string | undefined>; cwd(): string };
const CI = !!process.env.CI;
// Locally each worktree gets its own port from its folder's path, so a run never reuses another folder's server;
// LAYOUT_PORT overrides, and CI keeps 5180 (src/testing/layoutPort.ts).
const PORT = layoutPort(process.env, process.cwd());
// In CI the pages are built once, in a few seconds, and served as a few files. The dev server gives each source file on
// its own, and each test opens the page afresh: 575 requests a page on 2 Jan 2027, 312 on 23 Dec, and growing with the
// app (#2866). Mode and NODE_ENV stay "development", so React is the one the dev server gives. The dev server runs
// beside them for the few specs that need a source file by its address (tests/layout/sourcePages.ts). On a computer it
// serves every spec, so a run never tests an older build; LAYOUT_BUILT=1 asks for the built pages there.
const BUILT = layoutBuilt(process.env);
const PAGES = 'dev-dist/layout'; // never in dist/, which a deploy packs whole; git and lint leave dev-dist/ out
const devServer = (port: number) => ({
  command: `npx vite --port ${port} --strictPort`,
  url: `http://localhost:${port}/layout.html`,
  reuseExistingServer: !CI,
  timeout: 60_000,
});
const builtServer = {
  command: `npx vite build --mode development --minify false --outDir ${PAGES} && npx vite preview --outDir ${PAGES} --port ${PORT} --strictPort`,
  env: { NODE_ENV: 'development', BUILD_GALLERY: '1', BUILD_LAYOUT: '1' },
  url: `http://localhost:${PORT}/layout.html`,
  reuseExistingServer: false,
  timeout: 120_000,
};

export default defineConfig({
  testDir: 'tests/layout',
  outputDir: 'test-results/layout',
  // Approved gallery pictures (tests/layout/gallery.spec.ts), made on Linux by the layout check when missing, so one
  // set serves CI; they're compared in CI only (other systems draw text a little differently).
  snapshotPathTemplate: '{testDir}/gallery-baselines/{arg}{ext}',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  // In CI a JSON report too, kept with the screenshots (layout-screens-N): check.yml's redraw job reads it to tell
  // announced gallery redraws from any other failure (scripts/ci-redraws.mjs, ci-announced-redraws).
  reporter: CI ? [['github'], ['json', { outputFile: 'test-results/layout-report.json' }]] : 'list',
  // Which run attempt and commit drew the report (it lands in its config.metadata): the redraw job refuses a report
  // from an earlier attempt of the run or from other code, so a re-run never judges older pictures (#1082 review).
  metadata: CI ? { runAttempt: process.env.GITHUB_RUN_ATTEMPT ?? '', sha: process.env.GITHUB_SHA ?? '' } : {},
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Motion off by default, so a check never races an animation; the gallery spec turns it back on (retro, finding 4a).
    // So every other spec's pictures, the layout-screens ones shown at sitting C included, show the still look (the lit
    // tab's still glow, not the moving one): a picture of an animation is judged from the gallery (review of #710, 6).
    reducedMotion: 'reduce',
    ...devices['Desktop Safari'],
  },
  // Chromium runs two spec files only: the Save tiles and the at-times line's size (pp-24; #2568); and the packaged
  // app under its security policy (#1597), since players use both engines. CI's Playwright image carries Chromium; on
  // a PC it is a one-time download, `npx playwright install chromium` (docs/testing.md), no new package.
  projects: [
    { name: 'webkit', use: { browserName: 'webkit' } },
    { name: 'chromium', testMatch: /(saveBonusTile|securityPolicy)\.spec\.ts$/, use: { ...devices['Desktop Chrome'], browserName: 'chromium' } },
  ],
  webServer: BUILT ? [builtServer, devServer(sourcePort(process.env, process.cwd()))] : devServer(PORT),
});
