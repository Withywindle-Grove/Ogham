// The GM removing a player from another device, while a page is open (#2453), for the layout checks, with &removes=1:
// `window.__gmRemoves(name)` runs the app's own command as the GM, then the page is signed in as before. It answers the
// refusal, or null. On the GM's own page it makes the question's refusal: that player is out already.
import { createAppRegistry } from '../app/commandRegistry.ts';
import { removePlayer } from '../core/campaignCommands.ts';
import { runCommand } from '../core/commands.ts';
import type { FakeWorld } from './fakeDb.ts';

export function addRemovals(world: FakeWorld, { gm, people }: { gm: string; people: Record<string, string> }) {
  const registry = createAppRegistry();
  (window as unknown as { __gmRemoves: (campaignName: string, name: string) => Promise<string | null> }).__gmRemoves = async (campaignName, name) => {
    const campaign = world.tables.campaigns.find((c) => String(c.name).startsWith(campaignName))!.id as string;
    world.signInAs(gm);
    const done = await runCommand(registry, world.db, { id: gm, roles: { [campaign]: 'gm' } }, removePlayer, { campaignId: campaign, userId: people[name]!, closeLinks: false });
    world.signInAs(new URLSearchParams(window.location.search).get('as') === 'gm' ? gm : people.Sam!);
    return done.ok ? null : done.message;
  };
}
