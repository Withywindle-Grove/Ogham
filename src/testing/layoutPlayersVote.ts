// The Scene's vote on the layout page (scene-build SB15; #1686; page 97, 97-P8, 97-P24, 97-P28, 97-P29, 97-Q11), on the
// party of `?placePage=…&session=running`. Briar joins it, another player's character, and is the caller; but for `mine` and `ready`:
//   &vote=open     Briar's player called one: "Briar calls for a decision!", 2:41 left;
//   &vote=long     the same, with a very long name;
//   &vote=mine     Sam called it, Wren the caller: the caller's own tile;
//   &vote=last     the same, 19 seconds left (97-P25);
//   &vote=ready    Wren the caller, and none called yet;
//   &vote=over     its time is over and the database has not answered yet: 0:00, every rune dark;
//   &vote=paused   the GM holds it (#1666's answer, which the stand-in has no part for yet);
//   &vote=result   it has ended: the Yays have it.
// Made through the app's own commands, as the caller's player.
import type { FakeWorld } from './fakeDb.ts';

const FLAGS = ['open', 'long', 'last', 'mine', 'ready', 'over', 'paused', 'result'] as const;

export async function addPlayersVote(world: FakeWorld, { campaign, sams, flag }: { campaign: string; sams: string; flag: string }): Promise<void> {
  if (!FLAGS.some((f) => f === flag)) return;
  const [{ runCommand }, { createAppRegistry }, { callSceneVote }] = await Promise.all([import('../core/commands.ts'), import('../app/commandRegistry.ts'), import('../modules/expedition/sceneVotes.ts')]);
  // One more who has not voted, so that Sam's own ballot does not end it.
  const ivy = world.addPerson('ivy@lantern.example', 'Ivy');
  world.addMember(campaign, ivy, 'player', world.addCharacter(campaign, 'Reed', { ownerId: ivy, approval: 'approved' }));
  let caller = sams;
  let player = String(world.tables.actors.find((a) => a.id === sams)!.owner_user_id);
  if (flag !== 'mine' && flag !== 'ready') {
    player = world.addPerson('pip@lantern.example', 'Pip');
    caller = world.addCharacter(campaign, flag === 'long' ? 'Fenna of the Long Causeway below the Old Lantern' : 'Briar', { ownerId: player, approval: 'approved' });
    world.addMember(campaign, player, 'player', caller);
  }
  const row = world.tables.campaigns.find((c) => c.id === campaign)!;
  row.settings = { ...(row.settings as object | null), caller };
  if (flag === 'ready') return;
  world.signInAs(player);
  await runCommand(createAppRegistry(), world.db, { id: player, roles: { [campaign]: 'player' } }, callSceneVote, { campaignId: campaign, caller: { id: caller, campaignId: campaign, ownerType: 'user', ownerUserId: player, approval: 'approved', archived: false } });
  const vote = world.tables.scene_votes.at(-1)!;
  const secondsLeft = flag === 'over' ? 0 : flag === 'last' ? 19 : 161;
  vote.ends_at = new Date(Date.now() + secondsLeft * 1000).toISOString();
  if (flag === 'result') Object.assign(vote, { state: 'ended', result: 'yays' });
  if (flag !== 'over' && flag !== 'paused') return;
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<{ data: Record<string, unknown>[] }>;
  (world.db as unknown as { rpc: unknown }).rpc = (name: string, args: unknown) => {
    if (name === 'end_scene_vote') return new Promise(() => undefined);
    const answer = rpc(name, args);
    return flag === 'paused' && name === 'scene_votes_now' ? answer.then(({ data }) => ({ data: data.map((row) => ({ ...row, ends_at: null, seconds_left: 100 })), error: null })) : answer;
  };
}
