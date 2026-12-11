// The log's record (spec log-words-trial, LW1, Seam A; arch1-7): every row of every record table (logRecordTable*.ts)
// is read through describeEntry with the app's registry, and must read its sentence word for word. Later tickets that
// move a sentence out of describeEntry leave the tables unchanged, so a word that moved and changed fails here.
import { describe, expect, it } from 'vitest';
import { describeEntry, groupEntries, type LogEntry, type LogNames } from '../core/events.ts';
import { createAppRegistry } from '../app/commandRegistry.ts';
import type { LogRecordRow } from './logRecordParts.ts';

// Every table beside this file: LW1a's first half, and the second half LW1b adds as its own file.
const tables = Object.entries(import.meta.glob<LogRecordRow[]>('./logRecordTable*.ts', { import: 'LOG_RECORD', eager: true }));
const rows = tables.flatMap(([, table]) => table);

const registry = createAppRegistry();
// describeEntry takes the registry's sentences as its third part from LW2 (#1087); until then it reads two parts and
// the third is not used.
const read = describeEntry as (entry: LogEntry, names: LogNames, sentences: typeof registry) => string;

describe('the log’s record', () => {
  it('finds the record tables, each with rows', () => {
    // A table file that lost its export, or a glob that matched nothing, would leave the record silently empty.
    expect(tables.length).toBeGreaterThan(0);
    for (const [file, table] of tables) expect(table.length, file).toBeGreaterThan(0);
  });

  it('has one row per case label', () => {
    // Two rows for one label would leave one of them unread by the label test (LW1b); one per label, as arch1-7 asks.
    const labels = rows.map((row) => row.label);
    expect(labels.filter((label, i) => labels.indexOf(label) !== i)).toEqual([]);
  });

  it.each(rows.map((row) => [row.label, row] as const))('%s reads as it does today', (label, row) => {
    // Each row is one log entry, led by an event of its label's kind, so the row reads through that label's case.
    const entries = groupEntries(row.events);
    expect(entries).toHaveLength(1);
    const [entry] = entries;
    expect(entry!.main.type).toBe(label);
    expect(read(entry!, row.names, registry)).toBe(row.sentence);
  });
});
