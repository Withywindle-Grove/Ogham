// What a reviewer's folder holds beside the kit (spec pack-creator-test-book, TB6; #1940): the right packs, clean or
// with the planted faults, their pictures, ID plans and finished scorecards. Nothing here says which of the two it is:
// each file is made from the packs that go in, in the same way, so no file disagrees with another.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { faultyPacks } from './pack-trial-faults.mjs';
import { KEY_DIR, PICTURES_DIR, UNITS_FILE, skillTool } from './pack-trial-key.mjs';

/** The team's table in the skill (SKILL.md): who owns each kind. Any kind that is not here is Mechanics'. */
const PLACES = ['locations', 'routes', 'npcs', 'adventureHooks'];
const ownerOf = (kind) => (PLACES.includes(kind) ? 'places' : kind === 'images' ? 'images' : 'mechanics');

/** The ID plan, one line an entry, as roles/reader.md asks for it, with the counts at its end. */
function idPlan(pack) {
  const kinds = Object.entries(pack).filter(([, entries]) => Array.isArray(entries));
  const entries = kinds.flatMap(([kind, list]) =>
    list.map(({ id, name, title, key, parentId, source }) => ({
      id,
      kind,
      name: name ?? title,
      key,
      parentId,
      pages: [...String(source ?? '').matchAll(/\d+/g)].map(([page]) => Number(page)),
      owner: ownerOf(kind),
    })),
  );
  return { entries, counts: Object.fromEntries(kinds.map(([kind, list]) => [kind, list.length])) };
}

const packFile = (id) => `${id}-1.0.pack.json`;
/** The packs of a reviewer's folder, by id. */
export const readReviewed = (folder) => Object.fromEntries(['mire-rules', 'sunken-mill'].map((id) => [id, JSON.parse(readFileSync(join(folder, 'packs', packFile(id)), 'utf8'))]));

/** Fills a prepared folder for a review: with the planted faults, or without. */
export function fillReview(folder, faulty) {
  const packs = join(folder, 'packs');
  mkdirSync(packs, { recursive: true });
  const write = (name, value) => writeFileSync(join(packs, name), `${JSON.stringify(value, null, 1)}\n`);
  for (const [id, pack] of Object.entries(faultyPacks(faulty ? undefined : []))) {
    write(packFile(id), pack);
    write(`${id}-id-plan.json`, idPlan(pack));
    const [units, triage, map, scorecard] = ['units.json', 'triage.json', 'map.json', 'scorecard.md'].map((name) => join(packs, `${id}-${name}`));
    copyFileSync(UNITS_FILE, units);
    copyFileSync(join(KEY_DIR, `${id}.triage.json`), triage);
    skillTool('map_units.py', units, join(packs, packFile(id)), '--out', map);
    skillTool('score.py', map, '--triage', triage, '--out', scorecard);
    // The tools write whole paths, and a folder's own name could tell what is in it.
    for (const path of [map, scorecard]) writeFileSync(path, readFileSync(path, 'utf8').replaceAll(JSON.stringify(folder + sep).slice(1, -1), '').replaceAll(folder + sep, ''));
    for (const { file } of pack.images ?? []) {
      mkdirSync(dirname(join(packs, file)), { recursive: true });
      copyFileSync(join(PICTURES_DIR, file), join(packs, file));
    }
  }
}
