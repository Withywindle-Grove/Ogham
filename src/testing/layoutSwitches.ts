// A player with more than one character, and the request to switch on an expedition, on the layout page (PLT12; #1847;
// page 99, 99-P30, P31, Q18, G4, H2). With `?new=player&p1=1` (`&away=1`: an expedition under way), on Brannoch's player:
//   &switch=1        Wren and Old Hesper too, approved, each with a class;
//   &switch=waiting  the same, and Wren asked for;
//   &switch=dead     as 1, and Old Hesper is dead, so Play is refused;
//   &switch=messy    a very long name at level 999 asked for, one at level 0 with no class, and six more.
// On the GM's Scene (`?as=gm&placePage=spot&session=running`):
//   &asks=1     Wren's player asks to play Moss;
//   &asks=long  the same with a very long name, and a second player's, who plays none.
// Asked through the app's own command, as the player. `__gmAnswers` is the GM's Yes or No from another device;
// `__gmArchivesAsked` archives the character asked for.
import { setActiveCharacter } from '../core/campaignCommands.ts';
import { runCommand, type Command } from '../core/commands.ts';
import { createAppRegistry } from '../app/commandRegistry.ts';
import { archiveCharacter } from '../modules/characters/commands.ts';
import { approveCharacterSwitch, loadCharacterSwitches, refuseCharacterSwitch } from '../modules/characters/characterSwitch.ts';
import type { FakeWorld } from './fakeDb.ts';

const OWN_FLAGS = ['1', 'waiting', 'dead', 'messy'] as const;
export type OwnFlag = (typeof OWN_FLAGS)[number];
export const isOwnFlag = (flag: string | null): flag is OwnFlag => OWN_FLAGS.some((f) => f === flag);

export const LONG_NAME = 'Fenna of the Long Causeway below the Old Lantern';

const registry = createAppRegistry();

async function send<I, T, R>(world: FakeWorld, who: string, role: 'gm' | 'player', campaign: string, command: Command<I, T, R>, input: I): Promise<R> {
  world.signInAs(who);
  const sent = await runCommand(registry, world.db, { id: who, roles: { [campaign]: role } }, command, input);
  if (!sent.ok) throw new Error(`The layout page's switch was not sent: ${sent.message}`);
  return sent.value;
}
const ask = (world: FakeWorld, campaign: string, player: string, character: string) =>
  send(world, player, 'player', campaign, setActiveCharacter, { campaignId: campaign, character: { id: character, ownerUserId: player, approval: 'approved', archived: false } });

function add(world: FakeWorld, campaign: string, player: string, name: string, level: number, classRef: string | null): string {
  const id = world.addCharacter(campaign, name, { ownerId: player, approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === id)!, { level, classes: classRef ? [{ classRef, level, xp: 0 }] : [] });
  return id;
}

export async function addOwnCharacters(world: FakeWorld, { gm, player, character, flag }: { gm: string; player: string; character: string; flag: OwnFlag }): Promise<void> {
  const mine = world.tables.actors.find((a) => a.id === character)!;
  const campaign = String(mine.campaign_id);
  const classRef = String((mine.classes as { classRef?: unknown }[])[0]?.classRef);
  const messy = flag === 'messy';
  const first = add(world, campaign, player, messy ? LONG_NAME : 'Wren', messy ? 999 : 2, classRef);
  const hesper = add(world, campaign, player, 'Old Hesper', messy ? 0 : 4, messy ? null : classRef);
  if (flag === 'dead') world.tables.actors.find((a) => a.id === hesper)!.status = 'dead';
  if (messy) for (const name of ['Watercraftmanshipreadingwarden', 'Moss', 'Fern', 'Ash', 'Reed', 'Tamsin']) add(world, campaign, player, name, 1, classRef);
  if (flag === 'waiting' || messy) await ask(world, campaign, player, first);
  const asGm = async (act: () => Promise<unknown>) => {
    await act();
    world.signInAs(player);
  };
  Object.assign(window, {
    __gmAnswers: (yes: boolean) =>
      asGm(async () => {
        world.signInAs(gm);
        const request = (await loadCharacterSwitches(world.db, campaign, { waiting: true }))![0]!;
        await send(world, gm, 'gm', campaign, yes ? approveCharacterSwitch : refuseCharacterSwitch, { request });
      }),
    __gmArchivesAsked: () =>
      asGm(() => send(world, gm, 'gm', campaign, archiveCharacter, { character: { id: first, campaignId: campaign, ownerType: 'user', ownerUserId: player, approval: 'approved', archived: false } })),
  });
}

export async function addAsks(world: FakeWorld, { campaign, player, flag }: { campaign: string; player: string; flag: string }): Promise<void> {
  const long = flag === 'long';
  await ask(world, campaign, player, add(world, campaign, player, long ? LONG_NAME : 'Moss', 2, null));
  if (!long) return;
  const other = world.addPerson('asks-long@lantern.example', 'Ottoline Featherstonehaugh-Marsh');
  world.addMember(campaign, other, 'player');
  await ask(world, campaign, other, add(world, campaign, other, 'Watercraftmanshipreadingwarden of the Reedmouth', 1, null));
}
