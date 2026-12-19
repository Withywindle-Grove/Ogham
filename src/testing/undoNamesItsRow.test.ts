// FX3 review, nit 14: the generic test (answeredRows.test.ts) checks only the commands that declare the row they wrote
// (`Command.wrote`). A command whose toast's Undo looks on the row it answered, but that declares none, answers no row:
// its Undo says "Nothing to undo" and no test said so. This guard reads the screens' source with the TypeScript parser
// and finds every command they name beside an answered row: in an Undo look-up (`undoLatest`, `findLatestChange`,
// `latestChange`) on a row that is not a bare null, or in any call that also passes `answeredRow(…)` or a result's
// `.target`; the command is named by its name in quotes or as `<command>.name`. Each must declare its row. A command
// passed on in a variable (`type`) is its caller's to name, and is checked where the caller names it beside the row.
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import type { Command } from '../core/commands.ts';

const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };

type AnyCommand = Command<never, unknown, unknown>;
const isCommand = (value: unknown): value is AnyCommand =>
  typeof value === 'object' && value !== null && typeof (value as AnyCommand).name === 'string' && typeof (value as AnyCommand).run === 'function' && typeof (value as AnyCommand).allowed === 'function';

/** Every command the code exports, by its export name and by its own name. */
const modules = import.meta.glob(['/src/modules/**/*.ts', '/src/core/*.ts', '!/src/**/*.test.ts'], { eager: true }) as Record<string, Record<string, unknown>>;
const byExport = new Map<string, AnyCommand[]>();
const byName = new Map<string, AnyCommand[]>();
for (const exports of Object.values(modules))
  for (const [name, value] of Object.entries(exports))
    if (isCommand(value)) {
      byExport.set(name, [...(byExport.get(name) ?? []), value]);
      byName.set(value.name, [...(byName.get(value.name) ?? []), value]);
    }

const LOOKUPS = ['undoLatest', 'findLatestChange', 'latestChange'];
const ROW_AT: Record<string, number> = { undoLatest: 5, findLatestChange: 4, latestChange: 4 };

/** The commands a file names beside an answered row: "<path>:<line> <command name>", from those `commandsOf` finds. */
export function namedBesideRow(path: string, text: string, commandsOf: (node: ts.Expression) => AnyCommand[]): { at: string; command: AnyCommand }[] {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: { at: string; command: AnyCommand }[] = [];
  const isAnswered = (arg: ts.Expression) =>
    (ts.isCallExpression(arg) && ts.isIdentifier(arg.expression) && arg.expression.text === 'answeredRow') || (ts.isPropertyAccessExpression(arg) && arg.name.text === 'target');
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const lookup = ts.isIdentifier(node.expression) && LOOKUPS.includes(node.expression.text);
      // The look-up's row where it takes it (#1064): `undoLatest`'s 6th argument, the others' 5th, not the last one.
      const on = lookup ? node.arguments[ROW_AT[(node.expression as ts.Identifier).text]!] : undefined;
      const besideRow = lookup ? on !== undefined && on.kind !== ts.SyntaxKind.NullKeyword : node.arguments.some(isAnswered);
      if (besideRow)
        for (const arg of node.arguments)
          for (const command of commandsOf(arg)) found.push({ at: `${path}:${file.getLineAndCharacterOfPosition(arg.getStart(file)).line + 1}`, command });
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** The command an argument names: its name in quotes, or `<export>.name`. */
const commandsOf = (arg: ts.Expression): AnyCommand[] => {
  if (ts.isStringLiteral(arg)) return byName.get(arg.text) ?? [];
  if (ts.isPropertyAccessExpression(arg) && arg.name.text === 'name' && ts.isIdentifier(arg.expression)) return byExport.get(arg.expression.text) ?? [];
  return [];
};

const sources = Object.keys(import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}', '!/src/testing/**', '!/src/core/undo.ts'])).map(
  (path) => [path, fs.readFileSync(`.${path}`, 'utf8')] as const,
);

describe('a command undone on its answered row declares that row (FX3 review, nit 14)', () => {
  // Purpose: a toast's Undo that looks on the row its command answered finds the change, because that command does
  // answer a row (and so has a case in the generic test); a command that answers none fails here, not at the table.
  // The scan must still find a good number of such calls (17 or more): page 92 part 2 (#1337) took some toasts' Undo,
  // and with it their look-ups, to the log, so there are fewer than the 20 there were; the floor sits just under what
  // the scan finds, so a broken scan still trips it (review of #1337, nit 1; docs/09-new/nfg-review-fixes-3.md).
  it('every command named beside an answered row declares the row it wrote, and the scan finds 17 or more', () => {
    expect(byName.size).toBeGreaterThan(100);
    const named = sources.flatMap(([path, text]) => namedBesideRow(path, text, commandsOf));
    expect(named.length).toBeGreaterThanOrEqual(17);
    expect(named.filter((n) => !n.command.wrote).map((n) => `${n.at} ${n.command.name}`)).toEqual([]);
  });

  // Purpose: the guard sees a command named in quotes and by `.name`, in a look-up and beside `answeredRow`, and leaves
  // a look-up on any row (null) and a call with no answered row alone.
  it('finds a command named beside an answered row, and only there', () => {
    const marked = { name: 'test.mark', run: async () => ({ ok: true, value: null }), allowed: () => true, target: () => null } as unknown as AnyCommand;
    const of = (arg: ts.Expression) => ((ts.isStringLiteral(arg) && arg.text === 'test.mark') || (ts.isPropertyAccessExpression(arg) && arg.getText() === 'markRope.name') ? [marked] : []);
    const text = [
      "undoLatest(registry, db, user, id, 'test.mark', on);",
      'undoNewest(markRope.name, answeredRow(result));',
      'findLatestChange(db, id, markRope.name, user.id, done.target);',
      "findLatestChange(db, id, 'test.mark', user.id, null);",
      "show({ text: 'test.mark' });",
      "undoNewest('test.other', answeredRow(result));",
    ].join('\n');
    expect(namedBesideRow('/src/app/Example.tsx', text, of).map((n) => n.at)).toEqual(['/src/app/Example.tsx:1', '/src/app/Example.tsx:2', '/src/app/Example.tsx:3']);
  });

  // Purpose (#1064): a look-up's row is read where it takes it, so the Undo shown at once passed after it neither
  // hides an answered row nor makes a look-up on any row (null) count.
  it('reads the row argument of a look-up, not the last one', () => {
    const marked = { name: 'test.mark', run: async () => ({ ok: true, value: null }), allowed: () => true, target: () => null } as unknown as AnyCommand;
    const of = (arg: ts.Expression) => (ts.isStringLiteral(arg) && arg.text === 'test.mark' ? [marked] : []);
    const text = ["undoLatest(registry, db, user, id, 'test.mark', on, undefined, null);", "undoLatest(registry, db, user, id, 'test.mark', null, undefined, shown);"].join('\n');
    expect(namedBesideRow('/src/app/Example.tsx', text, of).map((n) => n.at)).toEqual(['/src/app/Example.tsx:1']);
  });
});
