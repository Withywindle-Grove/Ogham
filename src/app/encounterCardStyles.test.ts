// What is left of the encounter card's stylesheet since the encounter panel (#1679), a due check's heading and the fade,
// is brought by the parts that use it (#1068): the gallery draws them without the "Waiting for you" panel.
import { describe, expect, it } from 'vitest';

// Node's file reader is loaded by name so the app's type settings needn't include Node (as in designSystem.test.ts).
const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };
const read = (paths: string[]) => Object.fromEntries(paths.map((p) => [p, fs.readFileSync(`.${p}`, 'utf8')]));
const parts = read(Object.keys(import.meta.glob(['/src/app/*.tsx', '!/src/app/*.test.tsx'])));
const cardCss = fs.readFileSync('./src/app/EncounterCard.css', 'utf8');

/** The `waiting-encounter…` classes EncounterCard.css styles. */
const cardClasses = new Set([...cardCss.matchAll(/\.(waiting-encounter(?:__[a-z-]+)?)\b/g)].map((m) => m[1]!));

describe('the encounter card brings its own styles (#1068)', () => {
  it('every part that names a class EncounterCard.css styles imports EncounterCard.css itself', () => {
    const missing = Object.entries(parts)
      .filter(([, source]) => [...source.matchAll(/\b(waiting-encounter(?:__[a-z-]+)?)\b/g)].some((m) => cardClasses.has(m[1]!)))
      .filter(([, source]) => !source.includes("import './EncounterCard.css';"))
      .map(([path]) => path);
    expect(missing).toEqual([]);
  });

  it('the card rules live in EncounterCard.css only, not in the panel’s stylesheet', () => {
    const panel = fs.readFileSync('./src/app/WaitingForYou.css', 'utf8');
    const strays = [...panel.matchAll(/^\.(waiting-encounter(?:__[a-z-]+)?)\b/gm)].map((m) => m[1]);
    expect(strays).toEqual([]);
  });
});
