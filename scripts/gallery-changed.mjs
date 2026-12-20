// The gallery line, drawn instead of guessed (retro of the creation entry format loop, finding 4: two workers each
// drew the gallery by hand on main and on the tip and compared it; the line still named 8 pictures nothing changed).
//
// Usage, in a cloud container only (it uses the container's Chromium; on Windows the npx call and the folder link
// need changes it does not have; PW_CHROMIUM names another Chromium):
//   scripts/check-slot.sh npm run gallery:changed [-- <base>]   (base: default the merge base with the remote branch
//   HEAD was cut from, else origin/main: scripts/diff-base.mjs, menu put-away retro, change 9)
// It checks the base out in a throwaway worktree, draws every gallery section there and here in Chromium (the
// gallery's "fits" test saves one picture per section into test-results/gallery/), compares each pair, and prints the
// one line for the pull request's text: "Gallery pictures expected to change: <file>, …" or "… none".
// A filter, not the final word: CI compares in WebKit, and its redraw judge decides (docs/testing.md, Announced
// redraws). A picture counts as changed when its size differs, or when more than CHANGED_RATIO of its pixels differ
// by more than LEVELS in a colour channel (the anti-aliasing and a skeleton's shimmer stay under that).
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { diffBase } from './diff-base.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

export const LEVELS = 8;
export const CHANGED_RATIO = 0.002; // the CI comparison's maxDiffPixelRatio (tests/layout/gallery.spec.ts)
const PICTURES = 'test-results/gallery';
const GALLERY_SPEC = 'tests/layout/gallery.spec.ts';

/** Whether one compared pair counts as changed. */
export function isChanged({ sameSize, differing, total }) {
  if (!sameSize) return true;
  return total > 0 && differing / total > CHANGED_RATIO;
}

/** The section pictures (size-theme-id.png), not the whole-page ones. */
export function sectionPictures(names) {
  return names.filter((n) => n.endsWith('.png') && !n.startsWith('gallery-')).sort();
}

/**
 * The changed pictures: drawn on one side only, or changed by isChanged.
 * @param {string[]} before  section pictures at the base
 * @param {string[]} after   section pictures at the tip
 * @param {(name: string) => {sameSize: boolean, differing: number, total: number}} compare  for names on both sides
 */
export function changedPictures(before, after, compare) {
  const was = new Set(before);
  const now = new Set(after);
  const names = [...new Set([...before, ...after])].sort();
  return names.filter((name) => !was.has(name) || !now.has(name) || isChanged(compare(name)));
}

/** The one line for the pull request's text. */
export function galleryLine(names) {
  return `Gallery pictures expected to change: ${names.length === 0 ? 'none' : names.join(', ')}`;
}

function git(args, cwd) {
  return execFileSync('git', args, { cwd, env: withoutGitVariables(process.env), encoding: 'utf8' });
}

/** Draws the gallery's section pictures in a folder (the gallery's "fits" test, Chromium). */
function draw(cwd) {
  rmSync(path.join(cwd, PICTURES), { recursive: true, force: true });
  const env = { ...withoutGitVariables(process.env) };
  delete env.CI;
  execFileSync(
    'npx',
    ['playwright', 'test', '-c', 'playwright.chromium.config.ts', GALLERY_SPEC, '-g', 'fits, 44px', '--workers=2', '--reporter=line'],
    { cwd, env, stdio: ['ignore', 'inherit', 'inherit'] },
  );
  return sectionPictures(readdirSync(path.join(cwd, PICTURES)));
}

/** Compares pictures pixel by pixel in Chromium's canvas (Playwright's own browser: no new package). */
async function comparer(baseDir, tipDir) {
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM ?? '/opt/pw-browsers/chromium_headless_shell' });
  const page = await browser.newPage();
  const compare = async (name) => {
    const a = readFileSync(path.join(baseDir, name)).toString('base64');
    const b = readFileSync(path.join(tipDir, name)).toString('base64');
    return page.evaluate(
      async ({ a, b, levels }) => {
        const load = async (data) => {
          const img = new Image();
          img.src = `data:image/png;base64,${data}`;
          await img.decode();
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          return ctx.getImageData(0, 0, img.width, img.height);
        };
        const [x, y] = [await load(a), await load(b)];
        if (x.width !== y.width || x.height !== y.height) return { sameSize: false, differing: 0, total: 0 };
        let differing = 0;
        for (let i = 0; i < x.data.length; i += 4) {
          for (let c = 0; c < 4; c += 1) {
            if (Math.abs(x.data[i + c] - y.data[i + c]) > levels) {
              differing += 1;
              break;
            }
          }
        }
        return { sameSize: true, differing, total: x.width * x.height };
      },
      { a, b, levels: LEVELS },
    );
  };
  return { compare, close: () => browser.close() };
}

/** Runs the command; returns the exit code. */
export async function run(argv, { cwd = process.cwd(), log = console.log, error = console.error } = {}) {
  let base = argv[0];
  let from = 'origin/main';
  if (!base) {
    try {
      from = diffBase({ cwd });
      base = git(['merge-base', 'HEAD', from], cwd).trim();
    } catch {
      error(`gallery:changed: no merge base with ${from}. Run \`git fetch origin\`, or name a base: npm run gallery:changed -- <commit>.`);
      return 2;
    }
  }
  const worktree = mkdtempSync(path.join(tmpdir(), 'gallery-base-'));
  // Ctrl-C: remove the throwaway worktree before leaving, so git does not keep it registered.
  const interrupted = () => {
    try {
      git(['worktree', 'remove', '--force', worktree], cwd);
    } catch {
      /* gone already */
    }
    process.exit(130);
  };
  process.once('SIGINT', interrupted);
  try {
    git(['worktree', 'add', '--detach', '-f', worktree, base], cwd);
    if (!existsSync(path.join(worktree, 'node_modules'))) symlinkSync(path.join(cwd, 'node_modules'), path.join(worktree, 'node_modules'));
    // The same drawing test on both sides: the base's copy may predate a change to how it draws (animations stopped).
    copyFileSync(path.join(cwd, GALLERY_SPEC), path.join(worktree, GALLERY_SPEC));
    const side = (name, dir) => {
      try {
        return draw(dir);
      } catch {
        throw new Error(`gallery:changed: the gallery's drawing test failed ${name} (output above), so no line was drawn.`);
      }
    };
    log(`Drawing the gallery at ${base.slice(0, 8)}${argv[0] ? '' : ` (where HEAD left ${from})`} …`);
    const before = side(`at the base ${base.slice(0, 8)}`, worktree);
    log('Drawing the gallery here …');
    const after = side('on this branch', cwd);
    const { compare, close } = await comparer(path.join(worktree, PICTURES), path.join(cwd, PICTURES));
    const results = new Map();
    for (const name of before.filter((n) => after.includes(n))) results.set(name, await compare(name));
    await close();
    if (process.env.GALLERY_CHANGED_DEBUG) {
      for (const [name, r] of results) if (isChanged(r)) log(`  ${name}: ${r.sameSize ? `${r.differing} of ${r.total} pixels` : 'size differs'}`);
    }
    log(galleryLine(changedPictures(before, after, (name) => results.get(name))));
    return 0;
  } catch (e) {
    error(e.message);
    return 1;
  } finally {
    process.off('SIGINT', interrupted);
    try {
      git(['worktree', 'remove', '--force', worktree], cwd);
    } catch {
      rmSync(worktree, { recursive: true, force: true });
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await run(process.argv.slice(2));
}
