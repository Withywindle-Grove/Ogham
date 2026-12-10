// The guard (retro of setting in play, finding 1b): every read of library entries goes through the one shared read
// (src/modules/library/entryRead.ts, arch2-8). It is the one place that pages a long read, answers a failed one the
// same way everywhere, and lays the GM's hidden part (`library_entry_secrets`) over only where the database lets it. A
// raw read elsewhere skips all three: encounter loop B added one (`wayStates.ts`) that only a hand search found at the
// merge. So no file but `entryRead.ts` starts a read of `library_entries` or `library_entry_secrets`: a `.from(…)` of
// either table followed straight by `.select(…)`. Writes (`.insert`, `.update`, `.delete`, then a `.select('id')` of
// what was written: homebrew.ts) stay allowed. Read from the source with the TypeScript parser, so a comment can't trip
// it. Test files are left out: their fakes build the tables. Prior art: src/modules/library/oneSettingInPlay.test.ts.
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };

/** The one file allowed to read the two tables. */
const SHARED_READ = '/src/modules/library/entryRead.ts';
/** The tables only the shared read reads. */
const TABLES = ['library_entries', 'library_entry_secrets'];

/** Every raw read of the two tables in one source file outside the shared read: "<path>:<line> reads <table>" (the line where its chain starts). */
function rawEntryReads(path: string, text: string): string[] {
  if (path === SHARED_READ) return [];
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    // `db.from('library_entries')` whose very next call is `.select(…)`: a read, not a write.
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'from') {
      const [table] = node.arguments;
      const parent = node.parent;
      if (table && ts.isStringLiteralLike(table) && TABLES.includes(table.text) && ts.isPropertyAccessExpression(parent) && parent.name.text === 'select') {
        found.push(`${path}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1} reads ${table.text}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

const sources = Object.keys(import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'])).map((path) => [path, fs.readFileSync(`.${path}`, 'utf8')] as const);

describe('one read of library entries', () => {
  // Purpose: every read of library entries and their hidden parts goes through the shared read, so none skips its paging, its failed answer or its hidden-part rule.
  it('no file but the shared read reads library_entries or library_entry_secrets', () => {
    expect(sources.length).toBeGreaterThan(100);
    expect(sources.flatMap(([path, text]) => rawEntryReads(path, text))).toEqual([]);
  });

  // Purpose: the guard would catch a new raw read of either table, on any line of a chain.
  it('names a planted raw read of each table', () => {
    const planted = "const names = await db.from('library_entries').select('pack_entry_id, name').in('pack_id', ids);\nconst hidden = await db\n  .from(\"library_entry_secrets\")\n  .select('data');\n";
    expect(rawEntryReads('/src/modules/expedition/Planted.ts', planted)).toEqual(['/src/modules/expedition/Planted.ts:1 reads library_entries', '/src/modules/expedition/Planted.ts:2 reads library_entry_secrets']);
  });

  // Purpose: the shared read itself, writes that select what they wrote, other tables and comments stay allowed.
  it('leaves the shared read, writes, other tables and comments alone', () => {
    expect(rawEntryReads(SHARED_READ, "db.from('library_entries').select('id');\n")).toEqual([]);
    const writes = "await db.from('library_entries').update({ name }).eq('id', id).select('id');\nawait db.from('library_entries').insert(row).select('id');\nawait db.from('library_entries').delete().eq('id', id).select('id');\n";
    expect(rawEntryReads('/src/modules/library/homebrew.ts', writes)).toEqual([]);
    expect(rawEntryReads('/src/app/Planted.tsx', "await db.from('library_packs').select('id');\n")).toEqual([]);
    expect(rawEntryReads('/src/app/Planted.tsx', "// db.from('library_entries').select('id') was read here once.\n")).toEqual([]);
  });
});
