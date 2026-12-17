// Types for sandbox-copy-lib.mjs, for the database test (supabase/tests/sandbox-copy-771.test.ts), whose TypeScript
// has no Node types.
interface StorageLike {
  from(bucket: string): {
    copy(from: string, to: string): Promise<{ error: { message?: string } | null }>;
    list(folder: string, options?: { limit?: number; offset?: number }): Promise<{ data: { id: string | null; name: string }[] | null; error: { message?: string } | null }>;
    remove(paths: string[]): Promise<unknown>;
  };
}

export const MAIN_PROJECT_REF: string;
export const FILES_BUCKET: string;
export const PACK_FILES_BUCKET: string;
export const COPY_TABLES: string[];
export const HAND_TABLES: string[];
export const SKIP_TABLES: string[];
export const APP_TABLES: string[];
export function unlistedTables(files: { name: string; text: string }[]): string[];
export const SCOPES: Record<string, string>;
export const OVERRIDES: Record<string, string>;
export const DRY_RUN_MARK: string;
export function isUuid(value: unknown): boolean;
export function parseArgs(argv: string[]): { source: string; player: string; main: boolean; dryRun: boolean };
export function targetProblem(env: Record<string, string | undefined>, main: boolean): string | null;
export function lookSql(source: string, player: string): string;
export function lookProblem(look: unknown): string | null;
export function presetIds(source: string, look: { assets: { id: string }[]; homebrew: string | null }, newId?: () => string): Record<string, string>;
export function newPath(path: string, preset: Record<string, string>): string;
export function copySql(input: { source: string; player: string; preset: Record<string, string>; dryRun?: boolean }): string;
export function dryRunCounts(text: string): Record<string, number> | null;
export function runSqlFile(target: string[], sql: string): string;
export function rowsOf(printed: string): Record<string, unknown>[];
export function copyCampaign(input: {
  target: string[];
  storage: StorageLike;
  source: string;
  player: string;
  dryRun?: boolean;
  run?: (target: string[], sql: string) => string;
}): Promise<{ campaignId: string | null; name: string; counts: Record<string, number> | null; missing: string[] }>;
