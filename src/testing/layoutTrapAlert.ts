// A trap that caught a player's character (scene-build SB24; #1697; page 97, 97-P36, 97-Q17), for the layout page
// (`?p1=…&trapped=1|two|bare`; layoutHarness.tsx) and the notice's test: an expedition at an invented slipway with one
// trap, sprung by the GM through the app's own command. The GM is signed in after it. `1`: 4 damage and On fire for 3 turns; `two`: the player's other
// character too, with the GM's own words; `bare`: nothing but the fall. Invented (hard rule 2).
import type { CaughtPerson } from '../modules/expedition/trapState.ts';
import type { FakeWorld } from './fakeDb.ts';

/** What no player may find: the trap's name, its row and its place. */
export const TRAP_KEPT = ['Greased sill', 'greased-sill', 'The slipway'] as const;

const SLIPWAY = {
  id: 'slipway', name: TRAP_KEPT[2], type: 'location', key: '4',
  hazards: [{ name: TRAP_KEPT[0], row: TRAP_KEPT[1], kind: 'room', chance: { die: 'd6', on: [1, 2] } }],
  gm: { text: { blocks: [{ id: TRAP_KEPT[1], lead: TRAP_KEPT[0], text: 'A lamp waits over it.' }] } },
};

export async function addTrapAlert(world: FakeWorld, { gm, campaign, caught, flag = '1' }: { gm: string; campaign: string; caught: string; flag?: '1' | 'two' | 'bare' }): Promise<void> {
  const [{ runCommand }, { createAppRegistry }, { loadGroupPlaces, setPlace }, { springTrap }] = await Promise.all([
    import('../core/commands.ts'),
    import('../app/commandRegistry.ts'),
    import('../modules/expedition/placePlay.ts'),
    import('../modules/expedition/trapState.ts'),
  ]);
  world.signInAs(gm);
  world.tables.packs.push({ id: 'pack-slip', owner_user_id: gm, campaign_id: null, name: 'The Slipways', version: '0.1', kind: 'adventure', format_version: 2, source: 'Invented for layout checks', notes: '', updated_at: '2026-12-23T12:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'campaign-pack-slip', campaign_id: campaign, pack_id: 'pack-slip', option_choices: {}, overrides: {}, priority: 21 });
  world.tables.library_entries.push(
    { id: 'entry-slip-way', pack_id: 'pack-slip', kind: 'location', pack_entry_id: SLIPWAY.id, name: SLIPWAY.name, data: SLIPWAY },
    { id: 'entry-slip-fire', pack_id: 'pack-slip', kind: 'condition', pack_entry_id: 'slip-fire', name: 'On fire', data: { id: 'slip-fire', name: 'On fire', notes: '1d6 damage each turn.' } },
  );
  const registry = createAppRegistry();
  const asGm = { id: gm, roles: { [campaign]: 'gm' as const } };
  const run = async (done: Promise<{ ok: boolean; message?: string }>) => {
    const result = await done;
    if (!result.ok) throw new Error(result.message);
  };
  const open = () => world.tables.expeditions.find((e) => e.campaign_id === campaign && !e.ended_at);
  if (!open()) await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  await run(runCommand(registry, world.db, asGm, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-slip', packEntryId: SLIPWAY.id, name: SLIPWAY.name, data: SLIPWAY } }));
  const placeId = (await loadGroupPlaces(world.db, campaign, String(open()!.id)))!.get(1)!.place!.id;
  const people: CaughtPerson[] = [
    flag === 'bare' ? { characterId: caught, damage: 0 } : { characterId: caught, damage: 4, conditions: [{ id: 'slip-fire', timer: { seconds: 1800, unit: 'turn' } }] },
  ];
  if (flag === 'two') {
    const owner = String(world.tables.actors.find((a) => a.id === caught)!.owner_user_id);
    const other = world.addCharacter(campaign, 'Wren Saltmarsh-Underhill of the Long Quay', { ownerId: owner, approval: 'approved' }); // words: names
    Object.assign(world.tables.actors.find((a) => a.id === other)!, { hp_current: 9, hp_max: 9 });
    people.push({ characterId: other, damage: 1, words: ['Your lamp is out'] });
  }
  await run(runCommand(registry, world.db, asGm, springTrap, { campaignId: campaign, placeId, rowId: TRAP_KEPT[1], people }));
}
