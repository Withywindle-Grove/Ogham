// The guard (spec carrier-load, seam 2; ca-5): no screen works out a carrier's load itself. The inventory module is the
// one place that sums a load (`carrierLoad`, C-D1); `carriedLoad` is its inner rule, called only inside the module and
// by the gallery's two specimen pages, which draw fixed loads, not a carrier's (C-D3). Read from the source with the
// TypeScript parser, so a comment can't trip it and a renamed import can't slip past.
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };

const MODULE = '/src/modules/inventory/';
const SPECIMENS = ['/src/gallery/PackLoadSpecimens.tsx', '/src/gallery/PackStandardSpecimens.tsx'];

/** Whether an identifier named `name` appears anywhere under `node` (a property, a variable, a destructured field). */
function mentions(node: ts.Node, name: string): boolean {
  if (ts.isIdentifier(node) && node.text === name) return true;
  return ts.forEachChild(node, (child) => mentions(child, name) || undefined) ?? false;
}

/** Every place in one source file that works out a load outside the module: "<path>:<line> <what>". */
function loadsOutsideTheModule(path: string, text: string): string[] {
  if (path.startsWith(MODULE)) return [];
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const specimen = SPECIMENS.includes(path);
  const found: string[] = [];
  const at = (node: ts.Node) => `${path}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}`;
  const visit = (node: ts.Node) => {
    if (!specimen && ts.isImportSpecifier(node) && (node.propertyName ?? node.name).text === 'carriedLoad') found.push(`${at(node)} imports carriedLoad`);
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : null;
      if (name === 'carriedLoad' && !specimen) found.push(`${at(node)} calls carriedLoad`);
      if (name === 'filter' && node.arguments.some((arg) => mentions(arg, 'approval') && mentions(arg, 'isSeparate'))) found.push(`${at(node)} filters lines by approval and isSeparate`);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

const sources = Object.keys(import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'])).map((path) => [path, fs.readFileSync(`.${path}`, 'utf8')] as const);

describe('one carried load (seam 2, ca-5)', () => {
  // Purpose: every screen asks the inventory module for a carrier's load; none sums one or picks the lines that count.
  it('no file outside the inventory module works out a load, and only the two specimen pages call carriedLoad', () => {
    expect(sources.length).toBeGreaterThan(100);
    expect(sources.flatMap(([path, text]) => loadsOutsideTheModule(path, text))).toEqual([]);
  });

  // Purpose: the guard would catch a screen that sums a load itself, however it names the import.
  it('names a planted call to carriedLoad on a screen, and a renamed import of it', () => {
    const planted = "import { carriedLoad } from '../modules/inventory/encumbrance.ts';\nexport const load = carriedLoad([], rules, 'slot');\n";
    expect(loadsOutsideTheModule('/src/app/Planted.tsx', planted)).toEqual(['/src/app/Planted.tsx:1 imports carriedLoad', '/src/app/Planted.tsx:2 calls carriedLoad']);
    const renamed = "import { carriedLoad as sum } from '../modules/inventory/encumbrance.ts';\nexport const load = sum([], rules, 'slot');\n";
    expect(loadsOutsideTheModule('/src/app/Planted.tsx', renamed)).toEqual(['/src/app/Planted.tsx:1 imports carriedLoad']);
  });

  // Purpose: the guard would catch a screen that picks the lines that count (approved, not kept apart) to make a load.
  it('names a planted filter by approval and isSeparate on a screen', () => {
    const planted = "const counting = lines.filter((l) => l.approval === 'approved' && !isSeparate(l, rules));\n";
    expect(loadsOutsideTheModule('/src/app/Planted.tsx', planted)).toEqual(['/src/app/Planted.tsx:1 filters lines by approval and isSeparate']);
  });

  // Purpose: the module itself, the gallery's specimens, a comment and an unrelated filter stay allowed.
  it('leaves the module, the two specimen pages, comments and other filters alone', () => {
    const call = "import { carriedLoad } from './encumbrance.ts';\nexport const load = carriedLoad([], rules, 'slot');\n";
    expect(loadsOutsideTheModule('/src/modules/inventory/Planted.ts', call)).toEqual([]);
    expect(loadsOutsideTheModule('/src/gallery/PackLoadSpecimens.tsx', call)).toEqual([]);
    expect(loadsOutsideTheModule('/src/app/Planted.tsx', '// carriedLoad(lines) once summed this here.\n')).toEqual([]);
    expect(loadsOutsideTheModule('/src/app/Planted.tsx', 'const pinned = lines.filter((l) => l.pinned && !isSeparate(l, rules));\n')).toEqual([]);
    expect(loadsOutsideTheModule('/src/app/Planted.tsx', "const atHand = lines.filter((l) => l.approval === 'approved');\n")).toEqual([]);
  });
});
