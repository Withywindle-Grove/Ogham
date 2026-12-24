// The Scene's suggestions on the layout page (scene-build SB16; #1690; page 97, 97-P15 to 97-P17, 97-G39), on the party
// of `?placePage=spot&ways=…&session=running`. Briar joins it, another player's character, and suggests something:
//   &suggest=way      "Let’s go to the wreck.", by rowing (needs `ways`);
//   &suggest=wait     "Let’s wait until dusk.";
//   &suggest=rest     "Let’s rest.";
//   &suggest=long     the rest, from a very long name;
//   &suggest=several  Briar's way, and a wait from Reed.
// It goes to Wren with `&caller=1`, and to the GM with no caller. Sent through the app's own command, as its player.
import type { FakeWorld } from './fakeDb.ts';
import type { Suggested } from '../modules/expedition/sceneSuggestions.ts';

const WAY: Suggested = { kind: 'travel', way: { routeId: 'entry-reed-jetty-wreck', by: 'row' } };
const DUSK: Suggested = { kind: 'wait', wait: 'dusk' };
const REST: Suggested = { kind: 'rest', rest: 'due' };
const LONG = 'Fenna of the Long Causeway below the Old Lantern';

const SAYS: Record<string, readonly (readonly [name: string, what: Suggested])[]> = {
  way: [['Briar', WAY]],
  wait: [['Briar', DUSK]],
  rest: [['Briar', REST]],
  long: [[LONG, REST]],
  several: [
    ['Briar', WAY],
    ['Reed', DUSK],
  ],
};

export async function addPlayersSuggestion(world: FakeWorld, campaign: string, flag: string): Promise<void> {
  const says = SAYS[flag];
  if (!says) return;
  const [{ runCommand }, { createAppRegistry }, { sendSceneSuggestion }] = await Promise.all([
    import('../core/commands.ts'),
    import('../app/commandRegistry.ts'),
    import('../modules/expedition/sceneSuggestions.ts'),
  ]);
  const registry = createAppRegistry();
  for (const [at, [name, what]] of says.entries()) {
    const player = world.addPerson(`suggests-${at}@lantern.example`, name);
    const id = world.addCharacter(campaign, name, { ownerId: player, approval: 'approved' });
    world.addMember(campaign, player, 'player', id);
    world.signInAs(player);
    const character = { id, campaignId: campaign, ownerType: 'user', ownerUserId: player, approval: 'approved', archived: false } as const;
    const sent = await runCommand(registry, world.db, { id: player, roles: { [campaign]: 'player' } }, sendSceneSuggestion, { character, what });
    if (!sent.ok) throw new Error(`The layout page's suggestion was not sent: ${sent.message}`);
  }
}
