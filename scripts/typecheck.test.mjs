// Tests for the type check in groups (scripts/typecheck.mjs). Invented words only (hard rule 2).
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { afterEach, describe, expect, it } from 'vitest';
import { problemsOf, TYPE_GROUPS, typeCommand, typeGroupOf } from './typecheck.mjs';

const scripts = JSON.parse(readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8')).scripts;

let root;
afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
  root = undefined;
});

/** A throwaway project with these files; each faulty line in them is `const lantern: number = 'dark';`. */
function project(files) {
  root = mkdtempSync(join(tmpdir(), 'types-'));
  const config = { compilerOptions: { strict: true, noEmit: true, skipLibCheck: true, types: [], lib: ['ES2022'], module: 'ESNext', moduleResolution: 'bundler' }, include: ['src', 'tests', 'supabase/tests'] };
  for (const [path, text] of Object.entries({ 'tsconfig.json': JSON.stringify(config), ...files })) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}
const FAULT = "export const lantern: number = 'dark';\n";
const words = (problems) => problems.map((one) => ts.flattenDiagnosticMessageText(one.messageText, ' '));

describe('the type check in groups', () => {
  // Purpose: npm run typecheck and the build use the grouped check, and no group gets a bigger heap than 4 GB.
  it('is what npm run typecheck and the build run, with no bigger heap', () => {
    expect(scripts.typecheck).toBe('node scripts/typecheck.mjs');
    expect(scripts.build).toBe('node scripts/typecheck.mjs && vite build');
    expect(typeCommand('the rest')[0]).toBe('--max-old-space-size=4096');
    expect(typeCommand('the rest').at(-1)).toBe('--group=the rest');
  });

  // Purpose: a test of src/app is in the first group although the next two would take it too; the order decides it. A
  // helper in a test folder is with that folder, and whatever no other group names is in the rest.
  it('puts each path in the first group that has it', () => {
    expect(typeGroupOf('src/app/Lantern.test.tsx').name).toBe("src/app's tests");
    expect(typeGroupOf('src\\app\\Lantern.test.tsx').name).toBe("src/app's tests");
    expect(typeGroupOf('src/app/Lantern.tsx').name).toBe("src/app's code");
    expect(typeGroupOf('src/core/bog.test.ts').name).toBe("src's other tests");
    expect(typeGroupOf('tests/layout/checks.ts').name).toBe('the test folders');
    expect(typeGroupOf('supabase/tests/world.test.ts').name).toBe('the test folders');
    expect(typeGroupOf('src/core/bog.ts').name).toBe('the rest');
    expect(typeGroupOf('vite.config.ts').name).toBe('the rest');
  });

  // Purpose: a wrong type in a file of any group is reported once, by that file's group and by no other, so the groups
  // together miss nothing and a fault in each makes the check fail.
  it("reports a fault in each group's file, once", () => {
    const at = project({ 'src/app/a.test.ts': FAULT, 'src/app/b.ts': FAULT, 'src/core/c.test.ts': FAULT, 'tests/d.ts': FAULT, 'src/core/e.ts': FAULT });
    const files = TYPE_GROUPS.map((group) => problemsOf(group, at).map((one) => one.file.fileName.slice(at.length + 1)));
    expect(files).toEqual([['src/app/a.test.ts'], ['src/app/b.ts'], ['src/core/c.test.ts'], ['tests/d.ts'], ['src/core/e.ts']]);
  });

  // Purpose: a group still sees the types of a file in another group: a test that uses a code file wrongly fails.
  it('checks a test against the code it imports', () => {
    const at = project({ 'src/app/bog.ts': 'export const depth = 3;\n', 'src/app/bog.test.ts': "import { depth } from './bog';\nexport const name: string = depth;\n" });
    expect(words(problemsOf(TYPE_GROUPS[0], at))).toEqual(["Type 'number' is not assignable to type 'string'."]);
    expect(problemsOf(TYPE_GROUPS[1], at)).toEqual([]);
  });

  // Purpose: a broken line (syntax) and a broken project setting fail the check too, as they do with tsc.
  it('reports broken syntax and a broken setting', () => {
    const broken = project({ 'src/app/bog.ts': 'export const = 3;\n' });
    expect(problemsOf(TYPE_GROUPS[1], broken).length).toBeGreaterThan(0);
    writeFileSync(join(broken, 'src/app/bog.ts'), 'export const depth = 3;\n');
    writeFileSync(join(broken, 'tsconfig.json'), JSON.stringify({ compilerOptions: { noEmit: true, types: [], target: 'swamp' }, include: ['src'] }));
    expect(words(problemsOf(TYPE_GROUPS[0], broken)).join(' ')).toContain('--target');
  });
});
