// What the trial's score reads from disk (spec pack-creator-test-book, TB4; #1935): the right packs with their answer
// sheet, from the key's folder, and the packs that a run built. A pack that is not there or cannot be read is an error
// in plain words, never an empty pack: a run with no pack has no score, not 0%.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { readPackFile } from '../src/modules/library/packMarkdown.ts';
import { readSheet } from './pack-trial-score-sheet.mjs';
import { packOf } from './pack-trial-score-entries.mjs';
import { isObject } from './pack-trial-score-shapes.mjs';

export const ANSWER_SHEET = 'answer-sheet.json';

/** Why a run has no score. */
export class NoScore extends Error {}

function readJson(path) {
  if (!existsSync(path)) throw new NoScore(`There is no file at ${path}.`);
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new NoScore(`${path} can't be read: ${error.message}`);
  }
}

/** One pack file, checked with the app's own reader. */
function readPack(path, file = readJson(path)) {
  const read = readPackFile(path, JSON.stringify(file));
  if (!read.ok) throw new NoScore(`${path} can't be read as a pack: ${read.message}`);
  if (typeof file.meta?.id !== 'string') throw new NoScore(`${path} has no meta.id, so the score can't tell which pack it is.`);
  return packOf(file, path);
}

/** The key: every JSON file of its folder that is a pack, in name order, and the answer sheet. */
export function readKey(folder) {
  if (!existsSync(folder)) throw new NoScore(`There is no folder with the right packs at ${folder}.`);
  const packs = readdirSync(folder)
    .filter((name) => name.endsWith('.json') && name !== ANSWER_SHEET)
    .sort()
    .map((name) => ({ path: join(folder, name), file: readJson(join(folder, name)) }))
    .filter(({ file }) => file?.format === 'tabletop-pack')
    .map(({ path, file }) => readPack(path, file));
  if (packs.length === 0) throw new NoScore(`The folder ${folder} holds no right pack.`);
  const file = readJson(join(folder, ANSWER_SHEET));
  const read = readSheet(isObject(file) ? file : {}, packs);
  if (!read.ok) throw new NoScore(`The answer sheet has faults:\n${read.faults.map((fault) => `- ${fault}`).join('\n')}`);
  return { packs, sheet: read.sheet };
}

/** The facts of a run (`run.json`, written by the `prepare` step and the run), or null for a folder without one. */
export function readRun(folder) {
  const run = join(folder, 'run.json');
  return existsSync(run) ? readJson(run) : null;
}

/**
 * The finished pack files of a run: those that its run.json names under "packs" (null until the run fills it). A folder
 * with no run.json, made by hand, is read by the pack files in its `packs` folder.
 */
function builtFiles(folder) {
  if (existsSync(join(folder, 'run.json'))) {
    const named = readRun(folder)?.packs;
    if (!Array.isArray(named) || named.length === 0) throw new NoScore(`${join(folder, 'run.json')} names no finished pack under "packs", so there is nothing to score.`);
    return named.map((name) => join(folder, String(name)));
  }
  const packs = join(folder, 'packs');
  const inside = existsSync(packs) ? readdirSync(packs).filter((name) => name.endsWith('.pack.json')).sort() : [];
  if (inside.length === 0) throw new NoScore(`The run in ${folder} has no pack: there is no run.json, and ${packs} holds no <name>.pack.json.`);
  return inside.map((name) => join(packs, name));
}

/** The built pack for each right pack, in the key's order, and a note on each other pack that the run made. */
export function readBuilt(folder, keyPacks) {
  if (!existsSync(folder)) throw new NoScore(`There is no folder at ${folder}.`);
  const built = builtFiles(folder).map((path) => readPack(path));
  const packs = keyPacks.map(({ id }) => {
    const found = built.filter((pack) => pack.id === id);
    if (found.length === 0) throw new NoScore(`The run built no pack with the id "${id}". It built: ${built.map((pack) => `"${pack.id}"`).join(', ') || 'none'}.`);
    if (found.length > 1) throw new NoScore(`Two packs of the run have the id "${id}": ${found.map((pack) => pack.path).join(' and ')}. Name the finished one in run.json, under "packs".`);
    return found[0];
  });
  const notes = built.filter((pack) => !packs.includes(pack)).map((pack) => `Not scored: ${relative(folder, pack.path)}. The key has no pack with its id, "${pack.id}".`);
  return { packs, notes };
}
