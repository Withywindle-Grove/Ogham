// Every search field puts its keyboard away on Enter (#1506, game feedback 20 Dec 2026): a read of every screen's
// source, so a new search field without `searchDone` is caught the day it's added. The behaviour: searchDone.test.tsx.
import { describe, expect, it } from 'vitest';

// Node's file reader, loaded by name so the app's type settings needn't include Node (as noAutoFocus.test.ts does).
const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };
const sources = Object.fromEntries(
  Object.keys(import.meta.glob(['/src/**/*.tsx', '!/src/**/*.test.tsx', '!/src/testing/**'])).map((p) => [p, fs.readFileSync(`.${p}`, 'utf8')]),
);

/** Each `<input … />` tag in a source, with the 200 characters before it (where its label is). */
function inputs(source: string): { tag: string; before: string }[] {
  return [...source.matchAll(/<input\b[\s\S]*?\/>/g)].map((m) => ({ tag: m[0], before: source.slice(Math.max(0, m.index - 200), m.index) }));
}

/** A search field: `type="search"`, or a text field labelled "Find …" or "Search …" (the place picker's, Town's Ask for). */
function isSearch({ tag, before }: { tag: string; before: string }): boolean {
  if (tag.includes('type="search"')) return true;
  if (/type="(?!text")/.test(tag)) return false;
  return /(aria-label="|placeholder="|>\s*)(Find|Search)\b/.test(`${before.slice(-120)}${tag}`);
}

describe('every search field', () => {
  it('Purpose: has searchDone and no Enter handling of its own, so no search field can trap the keyboard again', () => {
    const wrong = Object.entries(sources).flatMap(([path, source]) =>
      inputs(source)
        .filter(isSearch)
        .filter(({ tag }) => !tag.includes('{...searchDone}') || /onKeyDown=|enterKeyHint=/.test(tag))
        .map(({ tag }) => `${path}: ${tag.slice(0, 80)}`),
    );
    expect(wrong).toEqual([]);
  });

  it('Purpose: finds the search fields by their label as well as by type="search" (the three the first sweep missed)', () => {
    const found = (path: string) => inputs(sources[path] ?? '').filter(isSearch).length;
    expect(found('/src/app/PlacePicker.tsx')).toBe(2);
    expect(found('/src/app/TownActions.tsx')).toBe(1);
  });
});
