/** Runs one SQL statement through the Supabase CLI without waiting; resolves with what it prints once it ends. */
export function runSqlLater(target: string[], sql: string): Promise<string>;
