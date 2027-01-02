// Tests for the full check's runner (scripts/check.mjs).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { runTogether, STATIC_PARTS } from './check.mjs';

const scripts = JSON.parse(readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8')).scripts;
const node = (code) => `node -e "${code}"`;

describe('the full check', () => {
  // Purpose: one failing part makes the check fail, is named, and stops no other part from finishing.
  it('names every part that failed and lets the others finish', async () => {
    const printed = [];
    const failed = await runTogether(
      [
        { name: 'red', command: node('console.log(1234); process.exit(3)') },
        { name: 'green', command: node('setTimeout(() => console.log(5678), 200)') },
        { name: 'missing', command: 'no-such-command-lantern' },
      ],
      (text) => printed.push(text),
    );
    expect(failed).toEqual(['red', 'missing']);
    expect(printed.find((text) => text.includes('== red: FAILED (exit code 3)'))).toContain('1234');
    expect(printed.find((text) => text.includes('== green: passed'))).toContain('5678');
  });

  // Purpose: the heap warning of a lint group or a type check group is handed back from a passing part, once per line, so
  // the check can repeat it by its last line.
  it('hands back the heap warnings of a passing part', async () => {
    for (const tool of ['lint', 'types']) {
      const warnings = [];
      const failed = await runTogether(
        [{ name: tool, command: node(`console.log('${tool}: the rest: passed'); console.log('${tool}: WARNING: the rest near the cap')`) }],
        () => {},
        warnings,
      );
      expect(failed).toEqual([]);
      expect(warnings).toEqual([`${tool}: WARNING: the rest near the cap`]);
    }
  });

  // Purpose: nothing the check covered before it ran side by side is dropped. The build part leaves out only the type
  // check, so a new step in `npm run build` has to be added to the check too.
  it('still covers every part', () => {
    expect(scripts.check).toBe('node scripts/check.mjs');
    expect(STATIC_PARTS.map((part) => part.command)).toEqual([
      'npm run typecheck',
      'npm run lint',
      'npx vite build',
      'npm run test:python',
      'npm run docs:check',
      'node scripts/check-function-lineage.mjs',
      'node scripts/migration-stamp-order.mjs',
      'node scripts/migration-realtime-writes.mjs',
      'node scripts/migration-btrim.mjs',
      'node scripts/migration-place-chain.mjs',
      'node scripts/migration-list-order.mjs',
    ]);
    // The second step: the unit tests.
    const runner = readFileSync(fileURLToPath(new URL('./check.mjs', import.meta.url)), 'utf8');
    expect(runner).toContain("if (!(await runAlone('npm test'))) return fail('unit tests');");
    expect(scripts.build).toBe(`${scripts.typecheck} && vite build`);
  });
});
