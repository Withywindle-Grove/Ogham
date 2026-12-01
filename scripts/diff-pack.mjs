// What changed between two builds (T3, ticket #307), read with the app's own reader, as pack:check reads them:
//   npm run pack:diff -- old/zine.pack.json new/zine.pack.json      (two builds of one pack)
//   npm run pack:diff -- --stack old-build new-build                  (two folders, each a stack's pack files; per pack)
// A path is read from the folder the command was typed in (as pack:check, T2). Prints the entries added, removed,
// renamed (through `replaces`) and changed, by kind and name (scripts/pack-diff.mjs). Never sends a file anywhere.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPackFile } from '../src/modules/library/packMarkdown.ts';
import { readPackOrBundle } from './pack-bundle.mjs';
import { diffLines, entryDiff, stackDiff } from './pack-diff.mjs';

const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const typedIn = process.env.npm_lifecycle_event === 'pack:diff' && process.env.INIT_CWD ? process.env.INIT_CWD : process.cwd();
/** A pack file in a folder, as pack:check takes them: "<name>.pack.json", "<name>.pack.md" or a bundle ".zip". */
const PACK_FILE = /(\.pack\.(json|md|markdown)|\.zip)$/i;
const stop = (message) => {
  console.error(message);
  process.exit(2);
};

/** A build's pack files: a file, or a folder's pack files in name order. */
function filesOf(arg) {
  const path = resolve(typedIn, arg);
  let stat;
  try {
    stat = statSync(path);
  } catch {
    return stop(`There's no file or folder at ${path}.`);
  }
  if (!stat.isDirectory()) return [path];
  const inside = readdirSync(path).filter((name) => PACK_FILE.test(name)).sort();
  if (inside.length === 0) stop(`The folder ${path} holds no pack file (<name>.pack.json, <name>.pack.md or a .zip bundle).`);
  return inside.map((name) => join(path, name));
}

/** One pack as the diff takes it, or the reason it can't be read (exit 1). */
async function packAt(path) {
  const picked = await readPackOrBundle(basename(path), readFileSync(path));
  const read = picked.ok ? readPackFile(picked.name, picked.text) : picked;
  if (!read.ok) {
    console.error(`${path} can't be read: ${read.message}`);
    process.exit(1);
  }
  let file = null;
  try {
    file = JSON.parse(picked.text);
  } catch {
    // A Markdown pack: matched in a stack by its name.
  }
  return { name: read.pack.meta.name, file, entries: read.pack.entries };
}

const stacked = process.argv.includes('--stack');
const given = process.argv.slice(2).filter((arg) => arg !== '--stack');
if (given.length !== 2) stop('Which two builds? npm run pack:diff -- <old> <new> (two pack files), or npm run pack:diff -- --stack <old folder> <new folder>.');
const [oldFiles, newFiles] = given.map(filesOf);
if (!stacked && (oldFiles.length > 1 || newFiles.length > 1)) stop('A folder of several pack files is a stack: add --stack, and the diff is given per pack.');

console.log(`Comparing with the checkout at ${CHECKOUT}`);
const oldPacks = await Promise.all(oldFiles.map(packAt));
const newPacks = await Promise.all(newFiles.map(packAt));
if (stacked) {
  for (const { title, ...diff } of stackDiff(oldPacks, newPacks)) console.log(`\n=== ${title}\n${diffLines(diff).join('\n')}`);
} else {
  console.log(`${oldPacks[0].name} → ${newPacks[0].name}\n${diffLines(entryDiff(oldPacks[0].entries, newPacks[0].entries)).join('\n')}`);
}
