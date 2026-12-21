// The log's record (spec log-words-trial, LW1, Seam A; arch1-7): every row of every record table (logRecordTable*.ts)
// is read through describeEntry with the app's registry, and must read its sentence word for word. Later tickets that
// move a sentence out of describeEntry leave the tables unchanged, so a word that moved and changed fails here.
import { describe, expect, it, vi } from 'vitest';
import { describeEntry, groupEntries } from '../core/events.ts';
import { createAppRegistry } from '../app/commandRegistry.ts';
import { playerReads, type LogRecordRow } from './logRecordParts.ts';
import { XP_GIVE_INTO_PARTY } from './logRecordTableLevelUp.ts';
import eventsSource from '../core/events.ts?raw';

// The kinds named by registerKind as the app's registry is built (LW4): the registry lists its commands, not those, so
// the record's label check hears each registerKind call here, and every kind with a sentence must have its row.
const namedKinds = vi.hoisted(() => [] as string[]);
vi.mock('../core/commands.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../core/commands.ts')>();
  return {
    ...real,
    createRegistry: () => {
      const registry = real.createRegistry();
      const registerKind = registry.registerKind.bind(registry);
      registry.registerKind = (kind, parts) => {
        namedKinds.push(kind);
        registerKind(kind, parts);
      };
      return registry;
    },
  };
});

/**
 * The case labels of describeEntry's main switch, read from its source: the `case` lines at the switch's own depth,
 * from `switch (main.type) {` to the switch's closing brace (a switch nested in a case is deeper, and not read).
 */
function switchLabels(rawSource: string): string[] {
  // A Windows checkout has \r\n line ends; the markers below use \n.
  const source = rawSource.replace(/\r\n/g, '\n');
  const start = source.indexOf('export function describeEntry(');
  const open = start < 0 ? -1 : source.indexOf('\n  switch (main.type) {\n', start);
  const close = open < 0 ? -1 : source.indexOf('\n  }\n', open);
  if (close < 0) return [];
  return [...source.slice(open, close).matchAll(/^ {4}case '([^']+)':/gm)].map((match) => match[1]!);
}

/**
 * The switch's labels with no row; the rows whose label is neither in the switch nor given by a module (the fallback
 * row aside); the rows given by a module (LW3); the labels both in the switch and given by a module (a case never
 * reached); and the fallback rows. `byModule` says whether a module gives a kind's sentence (the registry).
 */
function labelGaps(labels: string[], rows: LogRecordRow[], byModule: (label: string) => boolean = () => false) {
  const rowLabels = new Set(rows.map((row) => row.label));
  const known = new Set(labels);
  return {
    missing: labels.filter((label) => !rowLabels.has(label)),
    unknown: rows.filter((row) => !row.fallback && !known.has(row.label) && !byModule(row.label)).map((row) => row.label),
    givenByModule: rows.filter((row) => !known.has(row.label) && byModule(row.label)).map((row) => row.label),
    inBoth: labels.filter(byModule),
    fallbacks: rows.filter((row) => row.fallback && !known.has(row.label)).length,
  };
}

// Every table beside this file: LW1a's first half, and the second half LW1b adds as its own file.
const tables = Object.entries(import.meta.glob<LogRecordRow[]>('./logRecordTable*.ts', { import: 'LOG_RECORD', eager: true }));
const rows = tables.flatMap(([, table]) => table);

const registry = createAppRegistry();

/**
 * The kinds whose sentence was written in their module from the start (never a case of describeEntry), and that have
 * no row in the record, at LW4's base (ed40277b). The record tables do not change in this spec, so they keep no row;
 * every other kind a module gives must have one. The list only shrinks, as rows are added.
 */
const BORN_IN_A_MODULE: ReadonlySet<string> = new Set(['character.setPatronStanding', 'inventory.untell', 'level.confirm', 'mentor.hide', 'mentor.mark', 'mentor.show', 'mentor.unmark', 'stash.divide', 'training.allow', 'training.ask', 'training.notYet']);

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

  it('has a row for every case label of the switch, and no row for a label that is not there', () => {
    // A case added without a row, or a row left behind by a case taken out, would leave a sentence unproved (LW1b).
    // A label a module gives (LW3) is known too, and must have left the switch. The kinds a module gives are read from
    // the registry, not listed here (LW4), so a ticket that moves a case does not edit this test.
    const labels = switchLabels(eventsSource);
    expect(labels.length, 'the switch was found in src/core/events.ts').toBeGreaterThan(0);
    const byModule = (label: string) => registry.sentenceOf(label) !== undefined;
    const { givenByModule, ...gaps } = labelGaps(labels, rows, byModule);
    // A case and its row taken out together, or a reader that stops early, would still match: the record keeps its size.
    expect(labels.length + givenByModule.length).toBeGreaterThanOrEqual(215);
    expect(gaps).toEqual({ missing: [], unknown: [], inBoth: [], fallbacks: 1 });
  });

  it('has a row for every kind a module gives a sentence', () => {
    // A case moved to its module (LW6 to LW11) keeps its row: a row taken out with the move would leave the moved
    // sentence unproved, and the switch's labels no longer see the kind. A new command's sentence gets its row too.
    const given = [...registry.names(), ...namedKinds].filter((kind) => registry.sentenceOf(kind) !== undefined);
    expect(namedKinds.length, 'the registry was built with its registerKind calls heard').toBeGreaterThan(0);
    const rowLabels = new Set(rows.map((row) => row.label));
    expect(given.length).toBeGreaterThan(0);
    expect(given.filter((kind) => !rowLabels.has(kind) && !BORN_IN_A_MODULE.has(kind)), 'a kind with a sentence and no row in logRecordTable*.ts').toEqual([]);
  });

  it.each(rows.map((row) => [row.label, row] as const))('%s reads as it does today', (label, row) => {
    // Each row is one log entry, led by an event of its label's kind, so the row reads through that label's case.
    const entries = groupEntries(row.events);
    expect(entries).toHaveLength(1);
    const [entry] = entries;
    expect(entry!.main.type).toBe(label);
    expect(describeEntry(entry!, row.names, registry)).toBe(row.sentence);
  });

  // Purpose (LU6, lu-29; review of PR 1049, nit 7): xp.give's branch into party XP reads its own sentence, which the
  // one row a label of the table above cannot hold.
  it('reads xp.give into party XP', () => {
    const [entry] = groupEntries(XP_GIVE_INTO_PARTY.events);
    expect(describeEntry(entry!, XP_GIVE_INTO_PARTY.names, registry)).toBe(XP_GIVE_INTO_PARTY.sentence);
  });
});

describe('the record’s label check', () => {
  // A made-up describeEntry: two cases in its main switch, one in a switch nested inside a case.
  const source = [
    'export function describeEntry(entry: LogEntry, names: LogNames): string {',
    '  switch (main.type) {',
    "    case 'lamp.light':",
    "    case 'lamp.douse': {",
    '      switch (after.kind) {',
    "        case 'inner.kind':",
    "          return 'x';",
    '      }',
    "      return 'y';",
    '    }',
    '  }',
    "  return 'Someone changed something.';",
    '}',
    '',
  ].join('\n');
  const rowFor = (label: string, fallback?: true) => ({ label, events: [], names: playerReads, sentence: '', ...(fallback ? { fallback } : {}) });

  it('reads the main switch’s labels and none of a nested switch', () => {
    // The check must see every case, falling through or not, and never mistake an inner case for one.
    expect(switchLabels(source)).toEqual(['lamp.light', 'lamp.douse']);
  });

  it('reads the same labels from a source with Windows line ends', () => {
    // A checkout on Windows has \r\n; the reader must not lose the switch there.
    expect(switchLabels(source.replace(/\n/g, '\r\n'))).toEqual(['lamp.light', 'lamp.douse']);
  });

  it('finds a label with no row', () => {
    // A new case written without its row fails the record.
    expect(labelGaps(switchLabels(source), [rowFor('lamp.light'), rowFor('lamp.fallback', true)])).toEqual({ missing: ['lamp.douse'], unknown: [], givenByModule: [], inBoth: [], fallbacks: 1 });
  });

  it('finds a row whose label is not in the switch', () => {
    // A row left behind (or misspelt) fails the record, unless it is the one fallback row.
    const gaps = labelGaps(switchLabels(source), [rowFor('lamp.light'), rowFor('lamp.douse'), rowFor('lamp.relight'), rowFor('lamp.fallback', true)]);
    expect(gaps).toEqual({ missing: [], unknown: ['lamp.relight'], givenByModule: [], inBoth: [], fallbacks: 1 });
  });

  it('counts a row a module gives as given, not unknown, and finds a label still in the switch too', () => {
    // A sentence moved to a module (LW3) keeps its row; a case left behind in the switch as well would never be read.
    const byModule = (label: string) => label === 'lamp.relight' || label === 'lamp.douse';
    const gaps = labelGaps(switchLabels(source), [rowFor('lamp.light'), rowFor('lamp.douse'), rowFor('lamp.relight'), rowFor('lamp.fallback', true)], byModule);
    expect(gaps).toEqual({ missing: [], unknown: [], givenByModule: ['lamp.relight'], inBoth: ['lamp.douse'], fallbacks: 1 });
  });

  it('counts the fallback rows', () => {
    // The fallback is one row: none, or a second, fails the record.
    expect(labelGaps(switchLabels(source), [rowFor('lamp.light'), rowFor('lamp.douse')]).fallbacks).toBe(0);
  });
});
