// The pack checker's paths (T2, ticket #302): which checkout runs it, and each path given read from the folder the
// command was typed in, a folder giving its pack files in name order. Moved out of scripts/check-pack.mjs whole when
// spec zine-rebuild's checks took it to the 400-line limit (cs-10); the behaviour is as before.
//
// Used by scripts/check-pack.mjs; tested through it in scripts/pack-built-shapes.test.mjs (a folder, a path from INIT_CWD).
import { readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CHECKOUT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// npm runs a script in the checkout; INIT_CWD is where the command was typed, so a path is read from there (T2).
const typedIn = process.env.npm_lifecycle_event === 'pack:check' && process.env.INIT_CWD ? process.env.INIT_CWD : process.cwd();
/** A pack file in a folder: "<name>.pack.json", "<name>.pack.md" or a bundle ".zip"; notes and other files are passed over. */
const PACK_FILE = /(\.pack\.(json|md|markdown)|\.zip)$/i;
/** Each path given (`path` to read, `shown` as typed), a folder giving its pack files in name order. */
export function packPaths(given) {
  return given.flatMap((arg) => {
    const path = resolve(typedIn, arg);
    let stat = null;
    try {
      stat = statSync(path);
    } catch {
      return [{ path, shown: arg, missing: true }];
    }
    if (!stat.isDirectory()) return [{ path, shown: arg }];
    const inside = readdirSync(path).filter((name) => PACK_FILE.test(name)).sort();
    return inside.length > 0 ? inside.map((name) => ({ path: join(path, name), shown: join(arg, name) })) : [{ path, shown: arg, empty: true }];
  });
}
