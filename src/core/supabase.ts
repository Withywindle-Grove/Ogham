// The app's connection to Supabase. Only commands use it; screens never touch the database directly.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './databaseWithNulls.ts';
import type { AppEnv } from './env.ts';
import { sharedReadFetch } from './readFetch.ts';

export type Db = SupabaseClient<Database>;

export function createDb(env: AppEnv): Db {
  // Equal reads in flight share one request, and a read that fails for the server or the network is tried again
  // (readFetch.ts). The browser's fetch is looked up at each call, as supabase-js does itself.
  const fetch = sharedReadFetch((input, init) => globalThis.fetch(input, init));
  return createClient<Database>(env.supabaseUrl, env.supabasePublishableKey, { global: { fetch } });
}
