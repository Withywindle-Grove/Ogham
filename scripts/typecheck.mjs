// The type check (npm run typecheck; docs/testing.md). TypeScript's own check of every file in tsconfig.json, in groups:
// each group is its own Node process with a 4 GB heap, run one after another, as the lint does (scripts/lint.mjs). One
// `tsc --noEmit` needed more than 4 GB by 1 Jan 2027 and ran out of memory on GitHub.
//
// Every process reads the whole program, since a file's types can come from any other file, but reports only its own
// group's files. TypeScript works out types file by file as it is asked, so a group holds only the types its own files
// need. Each file is in exactly one group, so the groups together report what one `tsc --noEmit` does.
// One known exception: a re-export that goes round in a circle through files of two groups (TS2303) can be reported in
// a file of the other group only, and then no group shows it.
//
// After each group it prints the group's live heap and peak memory, and a warning when the live heap passes WARN_MB,
// so growth shows before a group runs out of memory. Then split that group in TYPE_GROUPS.
//
// Usage (from any folder):
//   node scripts/typecheck.mjs                  every file, group by group
//   node scripts/typecheck.mjs --group=<name>   one group, in this process (what the line above starts for each)
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';
import { groupLine, HEAP_MB, runGroup } from './lint.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TEST = /\.test\.tsx?$/;

/** The groups, in order: a file falls in the first whose `has` takes it. The last takes all the others leave. */
export const TYPE_GROUPS = [
  { name: "src/app's tests", has: (path) => path.startsWith('src/app/') && TEST.test(path) },
  { name: "src/app's code", has: (path) => path.startsWith('src/app/') },
  { name: "src's other tests", has: (path) => path.startsWith('src/') && TEST.test(path) },
  { name: 'the test folders', has: (path) => path.startsWith('tests/') || path.startsWith('supabase/tests/') },
  { name: 'the rest', has: () => true },
];

/** The group a repository path (either slash) falls in. */
export function typeGroupOf(path) {
  const forward = path.replaceAll('\\', '/');
  return TYPE_GROUPS.find((group) => group.has(forward));
}

/** What `tsc --noEmit` reports for the project at `root`, less the faults in files of other groups than `group`. */
export function problemsOf(group, root = ROOT) {
  const configPath = join(root, 'tsconfig.json');
  const read = ts.readConfigFile(configPath, ts.sys.readFile);
  if (read.error) return [read.error];
  const config = ts.parseJsonConfigFileContent(read.config, ts.sys, root, undefined, configPath);
  const program = ts.createProgram({ rootNames: config.fileNames, options: config.options, configFileParsingDiagnostics: config.errors });
  const own = program.getSourceFiles().filter((file) => typeGroupOf(relative(root, file.fileName)) === group);
  // Last the global ones: TypeScript adds to them while it checks the files.
  return ts.sortAndDeduplicateDiagnostics([
    ...program.getConfigFileParsingDiagnostics(),
    ...program.getOptionsDiagnostics(),
    ...own.flatMap((file) => [...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file)]),
    ...program.getGlobalDiagnostics(),
  ]);
}

/** Checks one group in this process; resolves the exit code. */
function checkGroup(name) {
  const group = TYPE_GROUPS.find((one) => one.name === name);
  if (!group) {
    console.error(`types: no group named "${name}" (${TYPE_GROUPS.map((one) => one.name).join(', ')}).`);
    return 1;
  }
  const problems = problemsOf(group);
  const host = { getCurrentDirectory: () => ROOT, getCanonicalFileName: (path) => path, getNewLine: () => '\n' };
  if (problems.length > 0) console.log(ts.formatDiagnostics(problems, host));
  return problems.length > 0 ? 1 : 0;
}

/** The Node arguments that check one group in a process of its own under HEAP_MB, its memory printed at its end. */
export function typeCommand(name) {
  const peak = pathToFileURL(join(ROOT, 'scripts', 'lint-peak.mjs')).href;
  return [`--max-old-space-size=${HEAP_MB}`, '--import', peak, join(ROOT, 'scripts', 'typecheck.mjs'), `--group=${name}`];
}

async function main(args) {
  const one = args[0]?.match(/^--group=(.+)$/)?.[1];
  if (args.length === 1 && one) return checkGroup(one);
  if (args.length > 0) {
    console.error(`types: takes only --group=<name> (${args.join(' ')}).`);
    return 1;
  }
  const failed = [];
  for (const { name } of TYPE_GROUPS) {
    const started = Date.now();
    const { ok, peak } = await runGroup(typeCommand(name));
    console.log(groupLine(name, ok, Math.round((Date.now() - started) / 1000), peak, { tool: 'types', list: 'TYPE_GROUPS (scripts/typecheck.mjs)' }));
    if (!ok) failed.push(name);
  }
  if (failed.length === 0) return 0;
  console.error(`types: FAILED in ${failed.join(', ')}.`);
  return 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = await main(process.argv.slice(2));
