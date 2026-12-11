// The guard of FX3-15's contract (#849): a toast's Undo looks on the row its command answered (`result.target`,
// `answeredRow`), never on a row the screen picks by hand. So no call of the Undo look-ups (`undoLatest`,
// `findLatestChange`, `latestChange`) outside the Undo module names its row as a written-out `{ table, id }`, or as a
// bare `null` (any row), beyond the few counted below. Read from the source with the TypeScript parser, so a comment
// can't trip it. Prior art: the lookup-by-id guard (src/modules/library/oneLookupById.test.ts).
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };

const LOOKUPS = ['undoLatest', 'findLatestChange', 'latestChange'];

/** Where each look-up takes its row (`on`): `undoLatest`'s 6th argument, the others' 5th (#1064: not the last one). */
const ROW_AT: Record<string, number> = { undoLatest: 5, findLatestChange: 4, latestChange: 4 };

/** The Undo module itself, which defines the look-ups. */
const MODULE = ['/src/core/undo.ts'];

/**
 * The look-ups on any row left on purpose, per file. RequestCard's buy answer tells whether its stock flip wrote a line
 * at all by the newest stock line before and after the flip (#940); that is not an Undo row, and the flip's own Undo is
 * by those event ids. A file may lose one, never gain one.
 */
const KNOWN: Record<string, number> = {
  '/src/app/RequestCard.tsx': 2,
};

/** Every look-up in one file whose row is written out by hand or is a bare null: "<path>:<line>". */
export function handPicked(path: string, text: string): string[] {
  if (MODULE.includes(path)) return [];
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && LOOKUPS.includes(node.expression.text)) {
      const on = node.arguments[ROW_AT[node.expression.text]!];
      if (on && (ts.isObjectLiteralExpression(on) || on.kind === ts.SyntaxKind.NullKeyword)) found.push(`${path}:${file.getLineAndCharacterOfPosition(on.getStart(file)).line + 1}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

const sources = Object.keys(import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}', '!/src/testing/**'])).map((path) => [path, fs.readFileSync(`.${path}`, 'utf8')] as const);

const countsOf = (lines: readonly string[]) => lines.reduce<Record<string, number>>((all, line) => ({ ...all, [line.slice(0, line.lastIndexOf(':'))]: (all[line.slice(0, line.lastIndexOf(':'))] ?? 0) + 1 }), {});

describe('no screen picks its Undo row by hand (FX3-15, #849)', () => {
  // Purpose: every Undo takes back the change its toast names, because the row it looks on is the one the command said
  // it wrote; a new screen that writes out a row, or looks on any row, fails here.
  it('no look-up names a written-out row or any row, beyond those counted', () => {
    expect(sources.length).toBeGreaterThan(100);
    const counts = countsOf(sources.flatMap(([path, text]) => handPicked(path, text)));
    const over = Object.entries(counts).filter(([path, n]) => n > (KNOWN[path] ?? 0));
    expect(over).toEqual([]);
  });

  // Purpose: the guard sees both ways of picking a row by hand, and leaves a row passed on from the command alone.
  it('finds a written-out row and a bare null, not an answered one', () => {
    const text = [
      "undoLatest(registry, db, user, id, 'inventory.tell', { table: 'inventory_lines', id: line.id });",
      "findLatestChange(db, id, 'weather.enter', user.id, null);",
      "undoLatest(registry, db, user, id, 'inventory.tell', answeredRow(result));",
      "undoLatest(registry, db, user, id, 'inventory.tell', on);",
    ].join('\n');
    expect(handPicked('/src/app/Example.tsx', text)).toEqual(['/src/app/Example.tsx:1', '/src/app/Example.tsx:2']);
  });

  // Purpose (#1064): the row is read where the look-up takes it, so arguments after it (`which`, the Undo shown at once)
  // never hide a row picked by hand, nor make an answered row look picked.
  it('reads the row argument, not the last one', () => {
    const text = [
      "undoLatest(registry, db, user, id, 'camp.add', { table: 'camp_entries', id: entry.id }, undefined, shown);",
      "undoLatest(registry, db, user, id, 'camp.add', on, undefined, null);",
      "findLatestChange(db, id, 'weather.enter', user.id, null, which);",
    ].join('\n');
    expect(handPicked('/src/app/Example.tsx', text)).toEqual(['/src/app/Example.tsx:1', '/src/app/Example.tsx:3']);
  });
});
