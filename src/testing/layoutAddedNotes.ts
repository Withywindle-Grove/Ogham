// What a player added, for the GM's note on the layout page (PLT10; #1843; page 99, 99-G3 and 99-H1), on Wren, Sam's, with
// `&coin=1` or `&coin=messy` for the setting's coins:
//   &added=1       30 herons and a rope (the frame's);
//   &added=spent   the same, and Wren has spent 10 herons and all she had before;
//   &added=points  two skill points moved;
//   &added=long    999 of a coin and three things with long names, and a second player's note, from a very long name;
//   &added=many    twenty quick adds of one thing, and seven other things.
// Sent through the app's own commands, as the player. `__gmTakesBack` is the GM's Undo from another device.
import type { Command } from '../core/commands.ts';
import type { FakeWorld } from './fakeDb.ts';

const LONG = 'Fenna of the Long Causeway below the Old Lantern';
const THINGS: Record<string, readonly string[]> = {
  '1': ['Rope'],
  spent: ['Rope'],
  points: [],
  long: ['Barge-plank tower shield with the drowned wardens’ seal', 'Oath of the Seven Sluices, in three volumes', 'Eelskin bag for a ferryman’s lamp and all its wicks'],
  many: [...Array.from({ length: 20 }, () => 'Reed arrow'), 'Horn lantern', 'Net', 'Iron spikes', 'Eel hook', 'Bell', 'Pole', 'Damp map'],
};

export async function addAddedNotes(world: FakeWorld, { campaign, gm, sam, wren, flag }: { campaign: string; gm: string; sam: string; wren: string; flag: string }): Promise<void> {
  const things = THINGS[flag];
  if (!things) return;
  const [{ runCommand }, { createAppRegistry }, { addItem }, { addCoin, spendCoin }, { loadAddedNotes, takeBackAdded }] = await Promise.all([
    import('../core/commands.ts'),
    import('../app/commandRegistry.ts'),
    import('../modules/inventory/inventory.ts'),
    import('../modules/inventory/purse.ts'),
    import('../modules/inventory/addedNotes.ts'),
  ]);
  const registry = createAppRegistry();
  const send = async <I, T, R>(who: string, role: 'gm' | 'player', command: Command<I, T, R>, input: I) => {
    world.signInAs(who);
    const sent = await runCommand(registry, world.db, { id: who, roles: { [campaign]: role } }, command, input);
    if (!sent.ok) throw new Error(`The layout page's add was not sent: ${sent.message}`);
  };
  const add = (owner: string, actorId: string, name: string) =>
    send(owner, 'player', addItem, {
      carrier: { campaignId: campaign, actorId, locationId: null, ownerUserId: owner, archived: false },
      item: { libraryEntryId: null, name, category: 'gear', weightCoin: 5, slots: null, stack: name === 'Reed arrow' ? 20 : 1 },
      qty: 1,
      howGot: 'found',
      containerLineId: null,
    });
  const purse = { campaignId: campaign, actorId: wren, locationId: null, ownerUserId: sam, archived: false, approval: 'approved' };

  const before = world.tables.purses.find((p) => p.actor_id === wren)?.coins as Record<string, number> | undefined;
  const had = before?.heron ?? 0;
  if (flag !== 'points') await send(sam, 'player', addCoin, { to: purse, coins: { heron: flag === 'long' ? 999 : 30 } });
  for (const name of things) await add(sam, wren, name);
  if (flag === 'spent') await send(sam, 'player', spendCoin, { from: purse, coins: { heron: had + 10 } });
  if (flag === 'long') {
    const player = world.addPerson('adds-long@lantern.example', LONG);
    const id = world.addCharacter(campaign, LONG, { ownerId: player, approval: 'approved' });
    world.addMember(campaign, player, 'player', id);
    await add(player, id, 'Rope');
  }
  if (flag === 'points') {
    // The class's skills as the setting names them, and the line that the player's move writes.
    Object.assign(world.tables.actors.find((a) => a.id === wren)!, { classes: [{ classRef: 'lantern-warden', level: 3, xp: 0 }], expertise: { WL: 1 } });
    for (const klass of world.tables.library_entries.filter((e) => e.kind === 'class' && e.pack_entry_id === 'lantern-warden')) Object.assign(klass.data as object, { skills: { names: { SB: 'Soft boots', WL: 'Wick lore' }, die: 'd6' } });
    const seq = Math.max(0, ...world.tables.events.map((e) => Number(e.seq))) + 1;
    world.tables.events.push({
      ...{ id: 'layout-points', seq, campaign_id: campaign, type: 'character.movePoints', level: 'simple', actor_user_id: sam, target_table: 'actors', target_id: wren, before: { expertise: { SB: 1 } }, after: { expertise: { WL: 1 } } },
      ...{ fiat: false, reason: null, reverts_event_id: null, audience: 'all', owner_user_id: null, reveal_at: 'now', request_id: 'layout-points', created_at: new Date().toISOString() },
    });
  }

  (window as unknown as { __gmTakesBack: () => Promise<void> }).__gmTakesBack = async () => {
    world.signInAs(gm);
    const note = (await loadAddedNotes(world.db, campaign))!.find((n) => n.playerUserId === sam)!;
    await send(gm, 'gm', takeBackAdded, { campaignId: campaign, playerUserId: sam, through: note.through });
    world.signInAs(sam);
  };
}
