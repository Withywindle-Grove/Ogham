// The players' notices on the layout page (scene-build SB14; #1689; page 97, 97-P1, 97-P23, 97-Q4), on the P1-like
// character's own campaign (`?p1=…`; layoutHarness.tsx reads the flags, src/testing/layoutP1Character.ts makes him):
//   &notices=1     an expedition at a place its group was shown, and a call to adventure sent there to the party: with
//                  &levelUp=ready, the two tiles of 97-P1, the call with who gave it (#1906);
//   &notices=many  the same, and two rumours, one with a very long text, at a place with a very long name, the call from
//                  a giver with a very long name and role.
// Made through the app's own commands, as the GM. Every name and word is invented (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';

const HOOK = 'The harbour office of Saltwick wants the manifest of the cog stranded on the bar, and word of what became of its crew.';
const PAYS = '5 crowns for each sailor brought home, 50 for the manifest';
const GIVER = { name: 'Mother Tallow', role: 'harbour clerk', place: '2 The harbour office' };
const LONG_GIVER = { ...GIVER, name: 'Brannoch Underhill-Vane of the Lantern Wardens', role: 'reeve of the long quay and keeper of the drowned ledger' };
const LONG_RUMOUR = 'Someone’s cousin swears to it: the bell under the water rings on the night a ferryman drowns, and it has rung every such night since the long storm, whatever the priest of the Seventh Sluice says about it.';

export async function addPlayersNotices(world: FakeWorld, { gm, campaign, flag }: { gm: string; campaign: string; flag: '1' | 'many' }): Promise<void> {
  const [{ runCommand }, { createAppRegistry }, { addPiece, loadGroupPlaces, setPlace, showPiece }, { sendHook }, { giveRumour }] = await Promise.all([
    import('../core/commands.ts'),
    import('../app/commandRegistry.ts'),
    import('../modules/expedition/placePlay.ts'),
    import('../modules/library/callsToAdventure.ts'),
    import('../modules/library/rumours.ts'),
  ]);
  world.tables.packs.push({ id: 'pack-saltwick', owner_user_id: gm, campaign_id: null, name: 'The Saltwick Bar', version: '0.1', kind: 'adventure', format_version: 2, source: 'Invented for layout checks', notes: '', updated_at: '2026-12-22T12:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'campaign-pack-saltwick', campaign_id: campaign, pack_id: 'pack-saltwick', option_choices: {}, overrides: {}, priority: 20 });
  world.tables.library_entries.push(
    { id: 'entry-saltwick-manifest', pack_id: 'pack-saltwick', kind: 'adventureHook', pack_entry_id: 'manifest', name: 'The stranded cog', data: { text: HOOK, pays: PAYS, giver: flag === 'many' ? LONG_GIVER : GIVER, order: 0 } },
    {
      id: 'entry-saltwick-rumours', pack_id: 'pack-saltwick', kind: 'table', pack_entry_id: 'quay-talk', name: 'What they say on the quay',
      data: { uses: ['world.rumours'], die: 'd2', rows: [{ min: 1, max: 1, result: LONG_RUMOUR, truth: 'partial' }, { min: 2, max: 2, result: 'Eels in the well.', truth: 'false' }] },
    },
  );
  const registry = createAppRegistry();
  const asGm = { id: gm, roles: { [campaign]: 'gm' as const } };
  world.signInAs(gm);
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  const expedition = world.tables.expeditions.find((e) => e.campaign_id === campaign && !e.ended_at)!;
  const placeNow = async () => (await loadGroupPlaces(world.db, campaign, String(expedition.id)))!.get(1)!;
  const name = flag === 'many' ? 'The harbour office of the Seventh Sluice at Saltwick Stair' : 'The harbour office';
  await runCommand(registry, world.db, asGm, setPlace, { campaignId: campaign, group: 1, name, placeId: null, packEntry: null });
  await runCommand(registry, world.db, asGm, addPiece, { campaignId: campaign, placeId: (await placeNow()).place!.id, kind: 'description', text: 'Ledgers to the rafters, and a stove that never quite goes out.' });
  const row = await placeNow();
  await runCommand(registry, world.db, asGm, showPiece, { campaignId: campaign, row, piece: row.pieces[0]! });
  await runCommand(registry, world.db, asGm, sendHook, { campaignId: campaign, packId: 'pack-saltwick', hookId: 'manifest', actorId: null, body: HOOK, pays: PAYS });
  if (flag === 'many') {
    for (const min of [1, 2]) await runCommand(registry, world.db, asGm, giveRumour, { campaignId: campaign, packId: 'pack-saltwick', tableId: 'quay-talk', min, max: min, actorId: null });
  }
}

/** Tess's character in the same party, with the Mire-sleep of `?p1=timed` on them too (status-p1-mire's own figures). */
export function addTimedFriend(world: FakeWorld, campaign: string): void {
  const tess = world.addPerson('tess@example.com', 'Tess');
  const friend = world.addCharacter(campaign, 'Moss Underweir', { ownerId: tess, approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === friend)!, { hp_current: 9, hp_max: 14 });
  world.addMember(campaign, tess, 'player', friend);
  const mire = world.tables.character_statuses.find((s) => s.id === 'status-p1-mire')!;
  world.tables.character_statuses.push({ ...mire, id: 'status-friend-mire', actor_id: friend });
}
