// What the GM does on another device while a page is open (#2453), for the layout checks, with &removes=1, through the
// app's own commands. `window.__gmRemoves(campaign, name)` removes a player: on the GM's own page it makes the
// question's refusal, for that player is out already. `window.__gmGives(campaign, character, name)` gives a character to
// a player (another's name by its start): the Undo of a removal is then refused, or that player has several. Each answers the refusal, or null, and signs the page in as before.
import { createAppRegistry } from '../app/commandRegistry.ts';
import { removePlayer } from '../core/campaignCommands.ts';
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import { reassignCharacter, toCharacterRef } from '../modules/characters/commands.ts';
import type { FakeWorld } from './fakeDb.ts';

export function addRemovals(world: FakeWorld, { gm, people }: { gm: string; people: Record<string, string> }) {
  const registry = createAppRegistry();
  const elsewhere = async (campaignName: string, run: (asGm: CurrentUser, campaignId: string) => Promise<CommandResult<unknown>>) => {
    const campaign = world.tables.campaigns.find((c) => String(c.name).startsWith(campaignName))!.id as string;
    world.signInAs(gm);
    const done = await run({ id: gm, roles: { [campaign]: 'gm' } }, campaign);
    world.signInAs(new URLSearchParams(window.location.search).get('as') === 'gm' ? gm : people.Sam!);
    return done.ok ? null : done.message;
  };
  Object.assign(window, {
    __gmRemoves: (campaignName: string, name: string) =>
      elsewhere(campaignName, (asGm, campaignId) => runCommand(registry, world.db, asGm, removePlayer, { campaignId, userId: people[name]!, closeLinks: false })),
    __gmGives: (campaignName: string, character: string, name: string) =>
      elsewhere(campaignName, (asGm, campaignId) =>
        runCommand(registry, world.db, asGm, reassignCharacter, {
          character: toCharacterRef(world.tables.actors.find((a) => a.campaign_id === campaignId && a.name === character) as never),
          to: { userId: people[name] ?? (world.tables.profiles.find((p) => String(p.display_name).startsWith(name))!.id as string), role: 'player' },
        }),
      ),
  });
}
