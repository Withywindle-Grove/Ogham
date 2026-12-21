// LW12 (#1527, docs/specs/log-words-rest.md): core words only its own log lines. Two guards read the source with the
// TypeScript parser:
//   * every label of `describeEntry`'s switch (src/core/events.ts) is the kind of a command defined in core (`event.undo`
//     is one); a module's kind goes to its command's `describe`, never back into core's switch;
//   * every app file (not a test) that calls core's `describeEntry` passes the registry, so a module's line reads its
//     own words on every screen. The library module's own `describeEntry` (a pack entry's reader) is another function.
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import type { Command } from './commands.ts';

const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };

type AnyCommand = Command<never, unknown, unknown>;
const isCommand = (value: unknown): value is AnyCommand =>
  typeof value === 'object' && value !== null && typeof (value as AnyCommand).name === 'string' && typeof (value as AnyCommand).run === 'function' && typeof (value as AnyCommand).allowed === 'function';

/** The names of the commands core defines (every command a file directly in src/core exports). */
const coreModules = import.meta.glob(['/src/core/*.ts', '!/src/core/*.test.ts'], { eager: true }) as Record<string, Record<string, unknown>>;
const coreCommands = new Set(Object.values(coreModules).flatMap((exports) => Object.values(exports).filter(isCommand).map((c) => c.name)));

const parse = (path: string, text: string) => ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

/** The labels of the switch on `main.type` in a file's `describeEntry`, in order. */
export function switchLabels(text: string): string[] {
  const file = parse('events.ts', text);
  const labels: string[] = [];
  const visit = (node: ts.Node, inDescribe: boolean) => {
    const here = inDescribe || (ts.isFunctionDeclaration(node) && node.name?.text === 'describeEntry');
    if (here && ts.isSwitchStatement(node) && node.expression.getText(file) === 'main.type')
      for (const clause of node.caseBlock.clauses) if (ts.isCaseClause(clause) && ts.isStringLiteral(clause.expression)) labels.push(clause.expression.text);
    ts.forEachChild(node, (child) => visit(child, here));
  };
  visit(file, false);
  return labels;
}

/** The calls of core's `describeEntry` (imported from core/events.ts, or in that file) with fewer than three parts. */
export function callsWithoutRegistry(path: string, text: string): string[] {
  const file = parse(path, text);
  const fromCore = (spec: ts.Expression) => ts.isStringLiteral(spec) && (spec.text.endsWith('/core/events.ts') || (path.startsWith('/src/core/') && spec.text === './events.ts'));
  const local = new Set<string>();
  for (const statement of file.statements)
    if (ts.isImportDeclaration(statement) && fromCore(statement.moduleSpecifier))
      for (const element of statement.importClause?.namedBindings && ts.isNamedImports(statement.importClause.namedBindings) ? statement.importClause.namedBindings.elements : [])
        if ((element.propertyName ?? element.name).text === 'describeEntry') local.add(element.name.text);
  if (path.endsWith('/core/events.ts')) local.add('describeEntry');
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && local.has(node.expression.text) && node.arguments.length < 3)
      found.push(`${path}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}`);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

describe("core's log switch holds only core's own kinds (LW12)", () => {
  // Purpose: each label of describeEntry's switch is a kind of a command defined in core (campaign, party, invite,
  // member and note commands, and event.undo); a module's kind in core's switch fails here.
  it("names no kind but core's own commands'", () => {
    const labels = switchLabels(fs.readFileSync('./src/core/events.ts', 'utf8'));
    expect(labels).toContain('event.undo');
    expect(labels).toContain('member.setActiveCharacter');
    expect(labels.filter((label) => !coreCommands.has(label))).toEqual([]);
  });

  // Purpose: the guard above finds a module's kind put in the switch, and reads only describeEntry's switch on the
  // entry's kind (another function's switch is not read).
  it("finds a module's kind in the switch, and only in describeEntry's", () => {
    const text = `function other(main) { switch (main.type) { case 'test.elsewhere': return ''; } }
export function describeEntry(entry, names, sentences) { const { main } = entry; switch (main.type) { case 'note.add': return 'a'; case 'test.lightLantern': return 'b'; } }`;
    expect(switchLabels(text)).toEqual(['note.add', 'test.lightLantern']);
    expect(switchLabels(text).filter((label) => !coreCommands.has(label))).toEqual(['test.lightLantern']);
  });
});

describe('every app file passes the registry to describeEntry (LW12)', () => {
  const sources = Object.keys(import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'])).map((path) => [path, fs.readFileSync(`.${path}`, 'utf8')] as const);

  // Purpose: no app file calls core's describeEntry without the registry, so no screen reads a module's line without
  // that module's words. The scan finds the callers there are today (the log, the status pop-up, the stash's words).
  it('finds no call without the registry', () => {
    expect(sources.flatMap(([path, text]) => callsWithoutRegistry(path, text))).toEqual([]);
    const callers = sources.filter(([, text]) => /\bdescribeEntry\(/.test(text) && /core\/events\.ts/.test(text)).map(([path]) => path);
    expect(callers).toEqual(expect.arrayContaining(['/src/app/LogView.tsx', '/src/app/Statuses.tsx', '/src/app/stashWords.ts']));
  });

  // Purpose: the guard finds a call of core's describeEntry with two parts, under its own name or another, and leaves
  // the library module's describeEntry (a pack entry's reader, another function) alone.
  it("finds a two-part call of core's describeEntry, and not the library's", () => {
    const core = `import { describeEntry, describeEntry as say } from '../core/events.ts';\nconst a = describeEntry(entry, names, registry);\nconst b = describeEntry(entry, names);\nconst c = say(entry, names);`;
    expect(callsWithoutRegistry('/src/app/Made.tsx', core)).toEqual(['/src/app/Made.tsx:3', '/src/app/Made.tsx:4']);
    const library = `import { describeEntry } from '../modules/library/describe.ts';\nconst d = describeEntry(entry, nameOf);`;
    expect(callsWithoutRegistry('/src/app/Made.tsx', library)).toEqual([]);
  });
});
