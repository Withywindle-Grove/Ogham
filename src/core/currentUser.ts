// Loads the signed-in person, their role in each campaign and which campaigns are retired, for can().
import type { BaseRole, CurrentUser } from './commands.ts';
import type { Db } from './supabase.ts';

/**
 * SB-7 (docs/specs/speed-batch.md): the person comes from the session kept on the device (no request), so the members
 * read starts at once; the server's check of that session runs beside it. The device's word is only where to start:
 * row-level security still decides what the read returns (hard rule 5), and an answer counts only once the server
 * agrees. If the server says the session has ended, the result is null, as before: Supabase removes the session and
 * tells the app it is signed out.
 */
export async function loadCurrentUser(db: Db): Promise<CurrentUser | null> {
  const { data: kept } = await db.auth.getSession();
  const userId = kept.session?.user.id;
  if (!userId) return null;
  const [{ data: auth }, { data, error }] = await Promise.all([
    db.auth.getUser(),
    db.from('members').select('campaign_id, base_role, campaigns(retired_at)').eq('user_id', userId),
  ]);
  if (auth.user?.id !== userId) return null;
  if (error) throw error;
  const roles: Record<string, BaseRole> = {};
  const retired: string[] = [];
  for (const row of data) {
    roles[row.campaign_id] = row.base_role as BaseRole;
    if (row.campaigns?.retired_at) retired.push(row.campaign_id);
  }
  return { id: userId, roles, retired };
}
