// The Scene's vote on the layout page (scene-build SB15; #1686; page 97, 97-P8, 97-P24, 97-P28, 97-P29, 97-Q11), on the
// party of `?placePage=…&session=running`. Briar joins it, another player's character, and is the caller; but for `mine`, `ready`, `other`, `nobody` and `waiting`:
//   &vote=open     Briar's player called one: "Briar calls for a decision!", 2:41 left;
//   &vote=long     the same, with a very long name;
//   &vote=mine     Sam called it, Wren the caller: the tile of the one who called;
//   &vote=last     the same, 19 seconds left (97-P25);
//   &vote=ready    Wren the caller, and none called yet;
//   &vote=other    Reed, Ivy's, the caller, and none called yet (#2495);
//   &vote=nobody   no caller, and none called yet;
//   &vote=waiting  the same, and Sam's character waits for approval;
//   &vote=over     its time is over and the database has not answered yet: 0:00, every rune dark;
//   &vote=paused   the GM holds it (#1666);
//   &vote=watch    the same as open, and Sam's only character has died, so Sam watches (#2685; 108-1); Reed's light is lit;
//   &vote=result   it has ended: the Yays have it.
//   &vote=camp     no vote: in The Reed Camp, Sam's only character has died, so Sam watches the camp and the day's travel
//                  (#2685); Reed is Ivy's.
// Made through the app's own commands, as the caller's player.
import type { FakeWorld } from './fakeDb.ts';

const FLAGS = ['open', 'long', 'last', 'mine', 'ready', 'other', 'nobody', 'waiting', 'over', 'paused', 'watch', 'result'] as const;

/** The GM marks this character as Dies. */
async function dies(world: FakeWorld, campaign: string, id: string): Promise<void> {
  const [{ runCommand }, { createAppRegistry }, { characterDies }] = await Promise.all([import('../core/commands.ts'), import('../app/commandRegistry.ts'), import('../modules/characters/dies.ts')]);
  const gm = String(world.tables.members.find((m) => m.campaign_id === campaign && m.base_role === 'gm')!.user_id);
  const ownerUserId = String(world.tables.actors.find((a) => a.id === id)!.owner_user_id);
  world.signInAs(gm);
  await runCommand(createAppRegistry(), world.db, { id: gm, roles: { [campaign]: 'gm' } }, characterDies, { character: { id, campaignId: campaign, ownerType: 'user', ownerUserId, approval: 'approved', archived: false } });
}

/** `&vote=camp`: Reed of The Reed Camp goes to Ivy, and Sam's only character there has died. */
export async function addCampWatcher(world: FakeWorld, { campaign, sam, reed }: { campaign: string; sam: string; reed: string }): Promise<void> {
  const ivy = world.addPerson('ivy@lantern.example', 'Ivy');
  world.addMember(campaign, ivy, 'player', reed);
  world.tables.actors.find((a) => a.id === reed)!.owner_user_id = ivy;
  const briar = world.addCharacter(campaign, 'Briar', { ownerId: sam, approval: 'approved' });
  Object.assign(world.tables.members.find((m) => m.campaign_id === campaign && m.user_id === sam)!, { active_actor_id: briar });
  await dies(world, campaign, briar);
}

export async function addPlayersVote(world: FakeWorld, { campaign, sams, flag }: { campaign: string; sams: string; flag: string }): Promise<void> {
  if (!FLAGS.some((f) => f === flag)) return;
  const [{ runCommand }, { createAppRegistry }, { callSceneVote }] = await Promise.all([import('../core/commands.ts'), import('../app/commandRegistry.ts'), import('../modules/expedition/sceneVotes.ts')]);
  // One more who has not voted, so that Sam's own ballot does not end it.
  const ivy = world.addPerson('ivy@lantern.example', 'Ivy');
  const reed = world.addCharacter(campaign, 'Reed', { ownerId: ivy, approval: 'approved' });
  world.addMember(campaign, ivy, 'player', reed);
  let caller: string | null = sams;
  let player = String(world.tables.actors.find((a) => a.id === sams)!.owner_user_id);
  const uncalled = ['ready', 'other', 'nobody', 'waiting'].includes(flag);
  if (uncalled && flag !== 'ready') caller = flag === 'other' ? reed : null;
  if (flag === 'waiting') world.tables.actors.find((a) => a.id === sams)!.approval = 'pending';
  if (flag !== 'mine' && !uncalled) {
    player = world.addPerson('pip@lantern.example', 'Pip');
    caller = world.addCharacter(campaign, flag === 'long' ? 'Fenna of the Long Causeway below the Old Lantern' : 'Briar', { ownerId: player, approval: 'approved' });
    world.addMember(campaign, player, 'player', caller);
  }
  const row = world.tables.campaigns.find((c) => c.id === campaign)!;
  row.settings = { ...(row.settings as object | null), caller };
  if (uncalled || caller === null) return;
  world.signInAs(player);
  await runCommand(createAppRegistry(), world.db, { id: player, roles: { [campaign]: 'player' } }, callSceneVote, { campaignId: campaign, caller: { id: caller, campaignId: campaign, ownerType: 'user', ownerUserId: player, approval: 'approved', archived: false } });
  const vote = world.tables.scene_votes.at(-1)!;
  const secondsLeft = flag === 'over' ? 0 : flag === 'last' ? 19 : 161;
  vote.ends_at = new Date(Date.now() + secondsLeft * 1000).toISOString();
  if (flag === 'result') Object.assign(vote, { state: 'ended', result: 'yays' });
  if (flag === 'paused') Object.assign(vote, { ends_at: null, paused_seconds: 100 });
  if (flag === 'watch') {
    await dies(world, campaign, sams);
    const lit = Number(world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)?.seconds ?? 0);
    world.tables.character_lights.push({ id: 'light-reed', actor_id: reed, campaign_id: campaign, line_id: null, type_id: 'rushlight', name: 'Rushlight', lit_at: lit, burn_seconds: 3600, full_seconds: 3600, warn_seconds: 600, left_seconds: null, consumed: true, fuel_item: null, keep_lit: false, out_at: null, spell_id: null, before_cast: null, version: 1 });
  }
  if (flag !== 'over') return;
  // The database's answer to the ask for the end never comes.
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  (world.db as unknown as { rpc: unknown }).rpc = (name: string, args: unknown) => (name === 'end_scene_vote' ? new Promise(() => undefined) : rpc(name, args));
}
