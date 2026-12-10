// The guard (retro of setting in play, finding 1b): every read of library entries goes through the one shared read
// (src/modules/library/entryRead.ts, arch2-8). It is the one place that pages a long read, answers a failed one the
// same way everywhere, and lays the GM's hidden part (`library_entry_secrets`) over only where the database lets it. A
// raw read elsewhere skips all three: encounter loop B added one (`wayStates.ts`) that only a hand search found at the
// merge. So, outside `entryRead.ts`:
// - a `.from(…)` of either table is a write: its next call is `.insert`, `.update`, `.upsert` or `.delete` (homebrew.ts
//   writes, then selects the id it wrote). Any other next call, or none (the builder kept in a variable), is a read;
// - no `.select(…)` of another table embeds either table (`'id, library_entries(name)'`);
// - the database function that returns entries, `campaign_library`, is called only from `campaignPacks.ts`, which lays
//   its own hidden part over (entryRead.ts, its header).
// Not caught: a table name held in a variable or a constant. Read from the source with the TypeScript parser, so a
// comment can't trip it. Test files are left out: their fakes build the tables. Prior art: oneSettingInPlay.test.ts.
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };

/** The one file allowed to read the two tables. */
const SHARED_READ = '/src/modules/library/entryRead.ts';
/** The tables only the shared read reads. */
const TABLES = ['library_entries', 'library_entry_secrets'];
/** The calls that make a `.from(…)` a write. */
const WRITES = ['insert', 'update', 'upsert', 'delete'];
/** The database function that returns entries, and the one file allowed to call it. */
const LIBRARY_RPC = 'campaign_library';
const LIBRARY_RPC_CALLER = '/src/modules/library/campaignPacks.ts';
/** A select string that embeds either table: its name followed by `(` or `!` (a named join). */
const EMBEDDED = new RegExp(`\\b(${TABLES.join('|')})\\s*[(!]`);

/** The name of the method a call calls (`db.from(…)` → `from`), or null. */
function methodOf(node: ts.CallExpression): string | null {
  return ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text : null;
}

/** Every raw read of the two tables in one source file outside the shared read: "<path>:<line> <what>" (the line where its chain starts). */
function rawEntryReads(path: string, text: string): string[] {
  if (path === SHARED_READ) return [];
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: string[] = [];
  const at = (node: ts.Node) => `${path}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}`;
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const method = methodOf(node);
      const [first] = node.arguments;
      const literal = first && ts.isStringLiteralLike(first) ? first.text : null;
      if (method === 'from' && literal && TABLES.includes(literal)) {
        const parent = node.parent;
        const next = ts.isPropertyAccessExpression(parent) && parent.expression === node ? parent.name.text : null;
        if (!next || !WRITES.includes(next)) found.push(`${at(node)} reads ${literal}`);
      }
      if (method === 'select' && literal && EMBEDDED.test(literal)) found.push(`${at(node)} embeds ${EMBEDDED.exec(literal)![1]}`);
      if (method === 'rpc' && literal === LIBRARY_RPC && path !== LIBRARY_RPC_CALLER) found.push(`${at(node)} calls ${LIBRARY_RPC}`);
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

  // Purpose (review of #930): the guard would catch the builder kept in a variable, a read embedded in another table's select, and the library function called from elsewhere.
  it('names a kept builder, an embedded read and the library function called from another file', () => {
    const kept = "const q = db.from('library_entries');\nconst rows = await q.select('name');\n";
    expect(rawEntryReads('/src/app/Planted.tsx', kept)).toEqual(['/src/app/Planted.tsx:1 reads library_entries']);
    const embedded = "await db.from('library_packs').select('id, library_entries(name, data)');\nawait db.from('library_packs').select('id, entries:library_entry_secrets!inner(data)');\n";
    expect(rawEntryReads('/src/app/Planted.tsx', embedded)).toEqual(['/src/app/Planted.tsx:1 embeds library_entries', '/src/app/Planted.tsx:2 embeds library_entry_secrets']);
    expect(rawEntryReads('/src/app/Planted.tsx', "await db.rpc('campaign_library', args);\n")).toEqual(['/src/app/Planted.tsx:1 calls campaign_library']);
  });

  // Purpose: the shared read itself, writes that select what they wrote, the library function's own caller, other tables and comments stay allowed.
  it('leaves the shared read, writes, the library function’s caller, other tables and comments alone', () => {
    expect(rawEntryReads(SHARED_READ, "db.from('library_entries').select('id');\n")).toEqual([]);
    const writes =
      "await db.from('library_entries').update({ name }).eq('id', id).select('id');\nawait db.from('library_entries').insert(row).select('id');\nawait db.from('library_entries').upsert(row);\nawait db.from('library_entries').delete().eq('id', id).select('id');\n";
    expect(rawEntryReads('/src/modules/library/homebrew.ts', writes)).toEqual([]);
    expect(rawEntryReads(LIBRARY_RPC_CALLER, "await db.rpc('campaign_library', args);\n")).toEqual([]);
    expect(rawEntryReads('/src/app/Planted.tsx', "await db.from('library_packs').select('id, library_entries_count');\n")).toEqual([]);
    expect(rawEntryReads('/src/app/Planted.tsx', "// db.from('library_entries').select('id') was read here once.\n")).toEqual([]);
  });
});
