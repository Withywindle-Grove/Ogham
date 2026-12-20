// The layout checks that pass on nothing (menu put-away retro, change 8, #1245): `toBeHidden()` and `toHaveCount(0)`
// on a class or test id pass on any page once no file under src/ holds that name (playerAuditRail.spec.ts asserted
// `.divider-handle` hidden after the class left src/). This lists each such name with its spec line. It is the
// "no file under src/ still holds" step of scripts/layout-affected.mjs run over every spec, not over a diff.
//
// Usage: node scripts/layout-hidden-names.mjs   (also run by `npm test`, scripts/layout-hidden-names.test.mjs)
// Only a literal name is read: a locator in a `const` of the same file is followed once; a name built from a
// variable, or a locator from a helper function, is not read.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The index of the parenthesis that closes the one at `open`, skipping quoted text; -1 if none. */
function closing(text, open) {
  let depth = 0;
  let quote = null;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return i;
  }
  return -1;
}

/** The classes and test ids in a locator's text: in its quoted parts, a part built from `${…}` left out. */
function namesIn(locator) {
  const names = [];
  for (const q of locator.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/gs)) {
    const words = q[2].replace(/\$\{[^}]*\}/g, '\u0000');
    for (const m of words.matchAll(/(?<![\w-])\.([a-zA-Z_][\w-]*)(?![\w\u0000-])/g)) names.push(m[1]);
    for (const m of words.matchAll(/data-testid=["']?([\w-]+)(?![\w\u0000-])/g)) names.push(m[1]);
  }
  for (const m of locator.matchAll(/getByTestId\(\s*(["'`])([\w-]+)\1/g)) names.push(m[2]);
  return [...new Set(names)];
}

/**
 * The names a spec's text says are hidden or found zero times: `expect(<locator>).toBeHidden()` or
 * `.toHaveCount(0)`. A bare name inside `expect(…)` is followed to its `const`/`let` in the same text.
 * @returns {{line: number, name: string}[]}
 */
export function hiddenNames(text) {
  const found = [];
  for (const m of text.matchAll(/\bexpect(?:\.soft)?\(/g)) {
    const open = m.index + m[0].length - 1;
    const close = closing(text, open);
    if (close < 0) continue;
    if (!/^\s*\.(?:toBeHidden\(|toHaveCount\(\s*0\s*[,)])/.test(text.slice(close + 1, close + 60))) continue;
    let locator = text.slice(open + 1, close);
    const bare = locator.trim().match(/^[A-Za-z_$][\w$]*$/);
    if (bare) locator = text.match(new RegExp(`\\b(?:const|let)\\s+${bare[0]}\\s*=\\s*([^;]*);`))?.[1] ?? '';
    const line = text.slice(0, m.index).split('\n').length;
    for (const name of namesIn(locator)) found.push({ line, name });
  }
  return found;
}

/** Each "<spec>:<line>  <name>" whose name the source text does not hold. */
export function missingHiddenNames(specs, sourceText) {
  const missing = [];
  for (const spec of Object.keys(specs).sort()) {
    for (const { line, name } of hiddenNames(specs[spec])) if (!sourceText.includes(name)) missing.push(`${spec}:${line}  ${name}`);
  }
  return missing;
}

function filesUnder(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? filesUnder(full) : [full];
  });
}

/** Runs the check on the repository; returns the exit code (1 when a name is missing). */
export function run({ cwd = fileURLToPath(new URL('..', import.meta.url)), log = console.log } = {}) {
  const specs = {};
  for (const file of filesUnder(path.join(cwd, 'tests/layout'))) {
    if (/\.(ts|tsx)$/.test(file)) specs[path.relative(cwd, file).split(path.sep).join('/')] = readFileSync(file, 'utf8');
  }
  const sourceText = filesUnder(path.join(cwd, 'src')).map((file) => readFileSync(file, 'utf8')).join('\n');
  const missing = missingHiddenNames(specs, sourceText);
  if (missing.length === 0) return 0;
  log('These layout checks say a class or test id is hidden or absent, and no file under src/ holds it, so they pass on any page. Check what the screen shows now instead, or remove the check:');
  for (const line of missing) log(line);
  return 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run();
}
