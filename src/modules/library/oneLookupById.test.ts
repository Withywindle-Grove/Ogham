// The guard (#905; spec setting-in-play, "Lookup by id finds a renamed entry", arch2-7): a reader that finds an entry
// by its id goes through the lookup (`entryByRef` / `ofKindByRef`, stack.ts), which tries the id and then the ids the
// entry replaced, so a renamed entry is found by its old id. A search of entries by `packEntryId === <id>` (inside a
// `find`, `filter`, `some`, `findIndex`, `findLast` or `every`) misses it. Read from the source with the TypeScript
// parser, so a comment can't trip it. Not a search by id, and left alone: two entries compared with each other
// (`a.packEntryId === b.packEntryId`), and a search of one pack's own copy (the callback also compares `packId`;
// another pack's copy of the same id is another entry). Prior art: the setting-in-play guard (oneSettingInPlay.test.ts).
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };

/** The lookup itself: the one place that matches ids by hand. */
const LOOKUP = ['/src/modules/library/stack.ts'];

/**
 * The searches by id that keep their search (#905 counted 18 files; KG-8, #967, moved those a rename can reach to the
 * lookup), per file, each with why a rename does not reach it. A file may lose one (lower its number here), never gain
 * one: a new search by id goes through the lookup, or comes here with its reason.
 */
const KNOWN: Record<string, { count: number; why: string }> = {
  '/src/app/EntryEditor.tsx': { count: 4, why: 'The pack editor shows and writes one pack as written: its select lists and its typed lists of ids name that pack’s own entries.' },
  '/src/app/GuidedCreation.tsx': { count: 4, why: 'A method’s option is found by the method’s own choice id (not an entry’s id); the open kindred and class are the screen’s own open item, from its own list.' },
  '/src/app/StartingGear.tsx': { count: 1, why: 'The open kit is the screen’s own open item, from its own list.' },
  '/src/app/TownActions.tsx': { count: 1, why: 'The item picked is the screen’s own pick, from its own list.' },
  '/src/app/WeaponSkillsStep.tsx': { count: 1, why: 'The open weapon is the screen’s own open item, from its own list.' },
  '/src/modules/characters/listEntries.ts': { count: 1, why: 'The trait list’s id is the list’s own, read from the same entries a moment before (`traitListsOf`).' },
  '/src/modules/library/editor.ts': { count: 1, why: 'The pack editor turns what the pack maker types into the ids of the pack being edited, as written.' },
  '/src/modules/library/playersEntries.ts': { count: 1, why: 'Whether a player may open a link asks for the id as written, as the database does (`private.links_open_to_players`): a link by an old id is its words.' },
  '/src/modules/library/settingChoices.ts': { count: 1, why: 'Which pack’s copy of an option id comes first, as `withPackChoices` reads it: a question of the id as written, not of a rename.' },
  '/src/modules/library/supplementGroups.ts': { count: 1, why: 'An adventure’s rules are listed by the options’ own ids, read from the same entries (`adventureRules`).' },
  '/src/modules/library/supplementList.ts': { count: 5, why: 'A source’s rules are read from its own options (`readOptions`), so each rule’s id is its own entry’s, in the same entries.' },
};

const SEARCHES = ['find', 'filter', 'some', 'findIndex', 'findLast', 'every'];

const isIdOf = (node: ts.Expression, name: string) => ts.isPropertyAccessExpression(node) && node.name.text === name;

/** The `===` comparisons under a node. */
function comparisons(node: ts.Node): ts.BinaryExpression[] {
  const out: ts.BinaryExpression[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken) out.push(n);
    ts.forEachChild(n, visit);
  };
  visit(node);
  return out;
}

/** Every search of entries by `packEntryId ===` in one source file, outside the lookup: "<path>:<line>". */
export function searchesById(path: string, text: string): string[] {
  if (LOOKUP.includes(path)) return [];
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && SEARCHES.includes(node.expression.name.text)) {
      const callback = node.arguments[0];
      if (callback && (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback))) {
        const compared = comparisons(callback.body);
        const ownCopy = compared.some((c) => isIdOf(c.left, 'packId') || isIdOf(c.right, 'packId'));
        const byId = compared.find((c) => isIdOf(c.left, 'packEntryId') !== isIdOf(c.right, 'packEntryId'));
        if (byId && !ownCopy) found.push(`${path}:${file.getLineAndCharacterOfPosition(byId.getStart(file)).line + 1}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

const sources = Object.keys(import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'])).map((path) => [path, fs.readFileSync(`.${path}`, 'utf8')] as const);

/** How many searches by id each file holds. */
const countsOf = (lines: readonly string[]) => lines.reduce<Record<string, number>>((all, line) => ({ ...all, [line.slice(0, line.lastIndexOf(':'))]: (all[line.slice(0, line.lastIndexOf(':'))] ?? 0) + 1 }), {});

describe('one lookup by id (arch2-7)', () => {
  // Purpose: a renamed entry is found by its old id wherever an entry is looked up by id; no file adds a search of its own.
  it('no file searches entries by packEntryId === beyond those already counted', () => {
    expect(sources.length).toBeGreaterThan(100);
    const counts = countsOf(sources.flatMap(([path, text]) => searchesById(path, text)));
    const over = Object.entries(counts).filter(([path, n]) => n > (KNOWN[path]?.count ?? 0));
    // Each kept search says why a rename does not reach it (KG-8).
    expect(Object.entries(KNOWN).filter(([, kept]) => !kept.why.trim())).toEqual([]);
    expect(over).toEqual([]);
  });

  // Purpose: the counted list only shrinks: a file that moved its searches to the lookup has its number lowered.
  it('counts no search that is gone', () => {
    const counts = countsOf(sources.flatMap(([path, text]) => searchesById(path, text)));
    expect(Object.entries(KNOWN).filter(([path, kept]) => (counts[path] ?? 0) < kept.count)).toEqual([]);
  });

  // Purpose: the guard would catch a reader that finds a table, a spell or a list by its id by hand.
  it('names a planted search by id, in each form', () => {
    expect(searchesById('/src/app/Planted.ts', 'const t = tables.find((t) => t.packEntryId === id);\n')).toEqual(['/src/app/Planted.ts:1']);
    expect(searchesById('/src/app/Planted.ts', 'const t = tables.filter((t) => id === t.packEntryId);\n')).toEqual(['/src/app/Planted.ts:1']);
    expect(searchesById('/src/app/Planted.ts', 'const k = spells.some(function (s) {\n  return s.kind === "spell" && s.packEntryId === id;\n});\n')).toEqual(['/src/app/Planted.ts:2']);
  });

  // Purpose: the lookup itself, two entries compared, one pack's own copy and a comment stay allowed.
  it('leaves the lookup, two entries compared, one pack’s own copy and comments alone', () => {
    expect(searchesById('/src/modules/library/stack.ts', 'const own = entries.find((e) => e.packEntryId === ref);\n')).toEqual([]);
    expect(searchesById('/src/app/Planted.ts', 'const same = picked.some((p) => p.packEntryId === entry.packEntryId);\n')).toEqual([]);
    expect(searchesById('/src/app/Planted.ts', 'const own = all.find((e) => e.packEntryId === id && e.packId === packId);\n')).toEqual([]);
    expect(searchesById('/src/app/Planted.ts', '// tables.find((t) => t.packEntryId === id) once found it here.\nconst t = ofKindByRef(tables, "table", id);\n')).toEqual([]);
  });
});
