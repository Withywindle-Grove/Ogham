// Each signed-in person's role in each campaign, as the sign-in last loaded it (#969, #905's left-over lines): the
// download of a campaign's setting rules (campaignSetting.ts) skips asking for the entries' hidden parts on a player's
// device, which a player never holds (row-level security sends them none). A campaign not known here is read as before,
// asking. Its own small file, so the sign-in keeps the roles without loading the setting rules' code.
import type { BaseRole, CurrentUser } from '../core/commands.ts';

const rolesOf = new Map<string, Readonly<Record<string, BaseRole>>>();

/** Keeps the person's roles by campaign (the sign-in calls it each time it loads them). */
export function rememberRoles(user: Pick<CurrentUser, 'id' | 'roles'>): void {
  rolesOf.set(user.id, user.roles);
}

/** Whether this person plays in this campaign, as their roles were last loaded; false when not known. */
export const playsIn = (userId: string, campaignId: string): boolean => rolesOf.get(userId)?.[campaignId] === 'player';

/** Forgets every person's roles (the tests start each from none). */
export function forgetRoles(): void {
  rolesOf.clear();
}
