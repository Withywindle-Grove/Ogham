// Places of a town shown to players in a test, by the GM's own command (town.showPlace): the GM's page of a town has no
// list of them until #2256 builds its Shops and Services lists (#2246). The first one shows the town too.
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { createAppRegistry } from '../app/commandRegistry.ts';
import type { TownPlaceRef } from '../modules/expedition/town.ts';
import { loadLastPlaces, showTownPlace } from '../modules/expedition/townPlaces.ts';
import type { FakeWorld } from './fakeDb.ts';

/** Shows each of these places of the town where group 1 stands. */
export async function showInTown(world: FakeWorld, gmId: string, campaignId: string, entries: readonly TownPlaceRef[]): Promise<void> {
  world.signInAs(gmId);
  const user = { id: gmId, roles: { [campaignId]: 'gm' } } as CurrentUser;
  const registry = createAppRegistry();
  for (const entry of entries) {
    // Read again each time: a write moves the town's version on.
    const visit = (await loadLastPlaces(world.db, campaignId))?.get(1);
    if (!visit?.place) throw new Error('Group 1 is at no place');
    const shown = await runCommand(registry, world.db, user, showTownPlace, { campaignId, place: visit.place, entry, shown: true, visitId: visit.id });
    if (!shown.ok) throw new Error(shown.message);
  }
}
