// The P1 test character's heads that bring their own conditions and statuses (read by src/testing/layoutP1Character.ts):
// `timed` (pp-16; layoutTimedStatuses.ts), `wards` (pp-17's cap; layoutCapWards.ts), `secret` and `secretmessy` (KG-4, a
// status from a secret condition; layoutSecretStatus.ts). Every name is invented (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';
import { addTimedStatuses, TIMED_CONDITIONS } from './layoutTimedStatuses.ts';
import { addWards, WARD_CONDITIONS } from './layoutCapWards.ts';
import { addSecretStatus, secretConditions } from './layoutSecretStatus.ts';

type StatusMaker = (id: string, conditionId: string, name: string, extra: Record<string, unknown>) => unknown;

/** The conditions the head adds to the P1 pack (none for any other head). */
export function headConditions(head: string): Record<string, unknown>[] {
  if (head === 'timed') return TIMED_CONDITIONS;
  if (head === 'wards') return WARD_CONDITIONS;
  if (head === 'secret' || head === 'secretmessy') return secretConditions(head === 'secretmessy');
  return [];
}

/** Puts the head's own statuses on in place of the four usual ones; false for any other head. */
export function addHeadStatuses(head: string, world: FakeWorld, campaign: string, brannoch: string, status: StatusMaker): boolean {
  if (head === 'timed') addTimedStatuses(status);
  else if (head === 'wards') addWards(world, campaign, brannoch, status);
  else if (head === 'secret' || head === 'secretmessy') addSecretStatus(world, campaign, head === 'secretmessy', status);
  else return false;
  return true;
}
