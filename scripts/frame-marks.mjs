// Frame marks on mockup pages (retro of the look of the app loop, finding 2). Page 79 was approved with no
// `data-frame` mark, so `npm run frames` saved nothing: the builders and the reviewer had no frame pictures, and five
// departures from its frames reached the review. A mockup page that a change adds or changes must mark at least one
// frame: an element with a `data-frame="<id>"` attribute (an id that is not empty), in its HTML or in the script that
// draws it (`data-frame="${id}"`, `setAttribute('data-frame', id)` or `dataset.frame = id`).
//
// Usage: node scripts/frame-marks.mjs <base> [<head>]
// Lists the HTML pages under docs/design/mockups/ that differ between <base> and <head> (default: the working tree),
// deletions left out, and reads each from the working tree. A new page git does not track yet is not listed here
// (`git add` it first); `npm run check:quick` lists those too. On GitHub each failure is also an error annotation. Exit 0: every such page marks a frame (or none changed).
// Exit 1: a page marks none; it is named. Exit 3: bad arguments or git failed.
// Part of `npm run check:quick` (with its own list of changed files) and of CI's changes job on a pull request.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const MOCKUP_PAGE = /^docs\/design\/mockups\/.+\.html?$/;
const FRAME_MARK = [/data-frame\s*=\s*(["'`])(?!\1)/, /setAttribute\(\s*['"`]data-frame['"`]\s*,/, /\.dataset\.frame\s*=/];

/** The paths that are mockup pages, in order. */
export const mockupPages = (paths) => paths.filter((path) => MOCKUP_PAGE.test(path.replace(/\\/g, '/')));

/** The pages ({ path, text }) that mark no frame, by path. */
export const unmarkedPages = (pages) => pages.filter(({ text }) => !FRAME_MARK.some((mark) => mark.test(text))).map(({ path }) => path);

/**
 * Checks the mockup pages among `paths` (repo-relative), read with `read` (a page that no longer exists is skipped).
 * Returns the exit code.
 */
export function run(
  paths,
  { read = (p) => readFileSync(p, 'utf8'), exists = existsSync, log = console.log, error = console.error, github = process.env.GITHUB_ACTIONS === 'true' } = {},
) {
  const pages = mockupPages(paths).filter((path) => exists(path));
  if (pages.length === 0) {
    log('Frame marks: no mockup page changed.');
    return 0;
  }
  const bad = unmarkedPages(pages.map((path) => ({ path, text: read(path) })));
  if (bad.length === 0) {
    log(`Frame marks: ${pages.length} changed mockup page(s), each marks a frame.`);
    return 0;
  }
  for (const path of bad) {
    error(
      `${github ? `::error file=${path}::` : ''}${path}: this mockup page marks no frame. Give each frame's outer element a data-frame="<id>" attribute ` +
        '(the frame id, such as 79-9-B), so `npm run frames` can save it for the builders and the reviewer.',
    );
  }
  return 1;
}

function main(args) {
  if (args.length < 1 || args.length > 2 || args.some((a) => a.startsWith('-'))) {
    console.error('Usage: node scripts/frame-marks.mjs <base> [<head>]');
    return 3;
  }
  let names;
  try {
    names = execFileSync('git', ['diff', '--name-only', '-z', '--no-renames', '--diff-filter=d', ...args], { encoding: 'utf8' });
  } catch (e) {
    console.error(`Frame marks: git diff failed: ${e.message}`);
    return 3;
  }
  return run(names.split('\0').filter(Boolean));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(main(process.argv.slice(2)));
