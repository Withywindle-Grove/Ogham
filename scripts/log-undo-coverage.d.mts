// Types for scripts/log-undo-coverage.mjs, so supabase/tests/m3-health.test.ts can use the check under the type check.
export function commandIdentifiers(sources: { text: string }[]): Map<string, Set<string>>;

export function uncoveredCommands(input: {
  names: string[];
  identifiers: Map<string, Set<string>>;
  testFiles: { path: string; text: string }[];
}): string[];

export function waitingListProblems(uncovered: string[], waiting: Record<string, string>): string[];
