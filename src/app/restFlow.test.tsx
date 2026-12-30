// @vitest-environment jsdom
// One rest in the Scene (scene-build SB11, #1684; page 97, 97-P19, 97-P20, 97-G39; before it M5b step g6), clicked
// through against the stand-in database. Invented characters, mode and condition. The tests, purpose first:
//   - The caller's player answers for everyone in one tap, and the GM reads whose answer it is and a notice of it.
//   - The other players are asked nothing; with no caller they are told to elect one, and a caller named then is asked.
//   - The GM's answer, given beside the caller's, and its Undo.
//   - ⋯ Rest, "One turn" in its sheet, opens a rest for every group with the clock still and nobody's answer given; its
//     Undo takes it back whole.
//   - A split party: each group's answer is its own.
//   - Resting switched off where the party is: nothing falls due, and ⋯ Rest still works.
//   - Next turn applies the answer, or Push on where there is none, and the Log's Undo reverses it.
//   - Who pushed on is kept until a later rest applies to them; the players' Scene has no Rest line (#2178).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { GmNoticesProvider, GmNoticeTiles } from './gmNotices.tsx';
import { GmScenePageProvider, useGmScenePageGroup } from './gmScenePageNow.tsx';
import { PlayersRestTile } from './PlayersRestTile.tsx';
import { SceneTime } from './SceneTime.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
});
afterEach(() => cleanup());

const TURN = 600;

/** Sam's Wren (the caller, unless `caller` is false) and Reed, Jo's Ash and Moss, on an expedition. */
async function table({ caller = true } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const jo = world.addPerson('jo@lantern.example', 'Jo');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  const reed = world.addCharacter(campaign, 'Reed', { ownerId: sam });
  const ash = world.addCharacter(campaign, 'Ash', { ownerId: jo });
  const moss = world.addCharacter(campaign, 'Moss', { ownerId: jo });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, jo, 'player', ash);
  if (caller) world.tables.campaigns.find((c) => c.id === campaign)!.settings = { caller: wren };
  // Invented setting rules: a creeping mode that wants a turn of rest in every three, or Weary (it stacks).
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    exploration: {
      modes: [
        {
          id: 'creep',
          name: 'Creeping',
          step: { value: 1, unit: 'turn' },
          procedure: [],
          checks: [],
          movement: {},
          rest: { every: { value: 3, unit: 'turn' }, length: { value: 1, unit: 'turn' }, condition: 'weary', note: 'Sit a turn in every three, or grow weary.', source: 'Fen Rules, page 9' },
        },
      ],
    },
  });
  entry('condition', 'weary', 'Weary', { stacks: true, notes: 'Slow and sore.' });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const users = {
    gm: { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser,
    sam: { id: sam, roles: { [campaign]: 'player' } } as CurrentUser,
    jo: { id: jo, roles: { [campaign]: 'player' } } as CurrentUser,
  };
  world.signInAs(gm);
  // The GM's Next turn shows only while a session runs (st-1, st-2).
  const session = await world.db.rpc('start_session', { campaign });
  if (session.error) throw new Error(session.error.message);
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
  if (started.error) throw new Error(started.error.message);
  return { gm, sam, jo, campaign, wren, reed, ash, moss, users };
}
type Table = Awaited<ReturnType<typeof table>>;
type Seat = 'gm' | 'sam' | 'jo';

const open = (t: Table, who: Seat) => ({ id: t.campaign, name: 'The Ash Barrows', role: who === 'gm' ? ('gm' as const) : ('player' as const), line: null });

/** The Scene as each person sees it: the GM's strip and notices, or a player's table view with the rest's tiles. */
function scene(t: Table, who: Seat) {
  cleanup();
  world.signInAs(t[who]);
  forgetCampaignSetting();
  return render(
    <ToastHost>
      <CampaignLog db={world.db} user={t.users[who]} campaignId={t.campaign}>
        <GmNoticesProvider>
          <SceneTime db={world.db} user={t.users[who]} campaign={open(t, who)} tableView={who === 'gm' ? undefined : { prompts: null, body: () => <PlayersRestTile onGone={() => undefined} /> }} />
          {who === 'gm' && <GmNoticeTiles />}
        </GmNoticesProvider>
      </CampaignLog>
    </ToastHost>,
  );
}

/** Moves the clock on by whole turns as the GM, outside the screen (no rest applied). */
async function turns(t: Table, n: number) {
  world.signInAs(t.gm);
  await world.db.rpc('advance_clock', { campaign: t.campaign, by_seconds: n * TURN, seen_version: clockOf(t).version as number });
}
const clockOf = (t: Table) => world.tables.campaign_clocks.find((c) => c.campaign_id === t.campaign)!;
const restOf = (id: string) => world.tables.character_rests.find((r) => r.actor_id === id)!;
/** What stands on each character's rest: 'rest', 'push' or null. */
const answers = (t: Table) => [t.wren, t.reed, t.ash, t.moss].map((id) => (restOf(id)?.chosen_at != null ? 'rest' : restOf(id)?.pushing_at != null ? 'push' : null));
const called = (t: Table) => [t.wren, t.reed, t.ash, t.moss].map((id) => restOf(id)?.called_at ?? null);
const weary = (id: string) => world.tables.character_statuses.filter((s) => s.actor_id === id && s.condition_id === 'weary' && s.ended_at === null && !s.undone);
const all = <T,>(value: T): T[] => [value, value, value, value];
const answerAs = async (t: Table, who: Seat, answer: 'rest' | 'push', group = 1) => {
  world.signInAs(t[who]);
  const { error } = await world.db.rpc('answer_group_rest', { campaign: t.campaign, group_no: group, answer });
  if (error) throw new Error(error.message);
};

const due = async () => within(await screen.findByRole('region', { name: 'Rest due' }));
const tapRest = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: 'Time options' }));
  await user.click(within(document.querySelector<HTMLElement>('.more-menu__panel')!).getByRole('button', { name: 'Rest' }));
  // The Rest sheet opens on the shorter rest (SB26, #1805); the night is gmNight.test.tsx's.
  const sheet = within(await screen.findByRole('dialog', { name: 'Rest' }));
  expect(sheet.getByRole<HTMLInputElement>('radio', { name: /^One turn/ }).checked).toBe(true);
  await user.click(sheet.getByRole('button', { name: 'Rest' }));
};

describe("the players' side (97-P19, 97-P20)", () => {
  // Purpose (SB11): one tap by the caller's player answers for the whole party; the rule stands under the answers in the
  // book's words with its page; once answered the tile is gone and the toast's Undo takes the answer back whole.
  it("the caller's player answers for everyone, and Undo asks again", async () => {
    const t = await table();
    await turns(t, 3);
    scene(t, 'sam');
    const user = userEvent.setup();
    const tile = await due();
    expect(tile.getByText('Sit a turn in every three, or grow weary.')).toBeTruthy();
    expect(tile.getByText('Fen Rules, page 9')).toBeTruthy();
    expect(tile.queryByRole('button', { name: /close|put away/i })).toBeNull();
    await user.click(tile.getByRole('button', { name: 'Rest' }));
    expect(await screen.findByText('The party rests')).toBeTruthy();
    await waitFor(() => expect(answers(t)).toEqual(all('rest')));
    expect(screen.queryByRole('region', { name: 'Rest due' })).toBeNull();
    expect(clockOf(t).seconds).toBe(3 * TURN);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(answers(t)).toEqual(all(null)));
    expect(await due()).toBeTruthy();
  });

  // Purpose (SB11: "The other players see nothing"): a player who does not play the caller is asked nothing.
  it('asks the other players nothing', async () => {
    const t = await table();
    await turns(t, 3);
    scene(t, 'jo');
    // Nothing on their screen says that its reads are in, so this waits the whole second in which a tile would come.
    await expect(screen.findByRole('region', { name: /Rest due|Elect a caller/ })).rejects.toThrow();
    // The same screen does ask once its player plays the caller.
    world.signInAs(t.gm);
    await world.db.from('campaigns').update({ settings: { caller: t.ash } }).eq('id', t.campaign);
    world.signInAs(t.jo);
    expect(await due()).toBeTruthy();
  });

  // Purpose (SB11, 97-P20): with no caller every player is told to elect one, with nothing to tap; once the GM names
  // one, that player's screen asks for the answer with no reload.
  it('tells everyone to elect a caller, and asks the new one once the GM names them', async () => {
    const t = await table({ caller: false });
    await turns(t, 3);
    scene(t, 'jo');
    const elect = within(await screen.findByRole('region', { name: 'Elect a caller' }));
    expect(elect.getByText('Select a player to provide final answers for the party. Tell the GM your decision.')).toBeTruthy();
    expect(elect.queryByRole('button')).toBeNull();
    scene(t, 'sam');
    await screen.findByRole('region', { name: 'Elect a caller' });
    world.signInAs(t.gm);
    await world.db.from('campaigns').update({ settings: { caller: t.wren } }).eq('id', t.campaign);
    world.signInAs(t.sam);
    expect(await due()).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Elect a caller' })).toBeNull();
  });
});

describe('a caller nobody plays', () => {
  // Purpose: the database lets no player answer for a character with no player, so that caller counts as none: every
  // player is told to elect one, and nobody waits for an answer that can't come.
  it('counts as no caller', async () => {
    const t = await table();
    world.tables.actors.find((a) => a.id === t.wren)!.owner_user_id = null;
    await turns(t, 3);
    scene(t, 'jo');
    expect(await screen.findByRole('region', { name: 'Elect a caller' })).toBeTruthy();
    scene(t, 'gm');
    expect(await (await due()).findByText(/^No caller to answer\./)).toBeTruthy();
  });
});

describe("the GM's side", () => {
  // Purpose (SB11, 97-G39): the GM reads whose answer the rest waits for, and gets one notice once it is given, by a
  // player's tap on another device; closed, it stays closed.
  it("says who answers, and shows the caller's answer as a notice live", async () => {
    const t = await table();
    await turns(t, 3);
    scene(t, 'gm');
    expect(await (await due()).findByText('Wren answers for the party. You can answer too.')).toBeTruthy();
    await answerAs(t, 'sam', 'push');
    world.signInAs(t.gm);
    const notice = await screen.findByRole('group', { name: 'Party pushes on.' });
    // Answered: nothing waits in the page.
    expect(screen.queryByRole('region', { name: 'Rest due' })).toBeNull();
    await userEvent.setup().click(within(notice).getByRole('button', { name: 'Close: Party pushes on.' }));
    expect(screen.queryByRole('group', { name: 'Party pushes on.' })).toBeNull();
    // Another answer is news again.
    await answerAs(t, 'sam', 'rest');
    world.signInAs(t.gm);
    expect(await screen.findByRole('group', { name: 'Party rests.' })).toBeTruthy();
  });

  // Purpose (SB11: "The GM can answer too"): with no caller the GM answers for everyone, and the Undo takes it back.
  it("the GM answers for the party, and Undo takes the answer back", async () => {
    const t = await table({ caller: false });
    await turns(t, 3);
    scene(t, 'gm');
    const user = userEvent.setup();
    const card = await due();
    expect(card.getByText(/^No caller to answer\./)).toBeTruthy();
    await user.click(card.getByRole('button', { name: 'Push on' }));
    await waitFor(() => expect(answers(t)).toEqual(all('push')));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(answers(t)).toEqual(all(null)));
  });

  // Purpose (SB11, SB26): ⋯ Rest, One turn, opens a rest for everyone before it is due. The clock stays, nobody's answer is given
  // (the database answers for the one it is called on), a second tap opens the answer, not a second rest, and one Undo
  // takes the call back whole.
  it('⋯ Rest opens the rest with the clock still and no answer given; Undo takes it back', async () => {
    const t = await table();
    scene(t, 'gm');
    const user = userEvent.setup();
    await tapRest(user);
    const toast = (await screen.findByText('You called a rest')).closest<HTMLElement>('.toast')!;
    expect(called(t)).toEqual(all(0));
    expect(answers(t)).toEqual(all(null));
    expect(clockOf(t).seconds).toBe(0);
    await due();
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(called(t)).toEqual(all(null)));
    expect(answers(t)).toEqual(all(null));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Rest due' })).toBeNull());

    await tapRest(user);
    await due();
    const calls = () => world.tables.events.filter((e) => e.type === 'rest.call').length;
    const before = calls();
    await tapRest(user);
    expect(await screen.findByRole('dialog', { name: 'Rest is due' })).toBeTruthy();
    expect(calls()).toBe(before);
  });

  // Purpose (SB11): in a split party the caller answers for their own group; the GM's sheet has one answer for each
  // group, and the other group waits still.
  it("a split party: each group's answer is its own", async () => {
    const t = await table();
    world.signInAs(t.gm);
    const split = await world.db.rpc('choose_party_group', { actor: t.ash });
    if (split.error) throw new Error(split.error.message);
    scene(t, 'gm');
    const user = userEvent.setup();
    await tapRest(user);
    await answerAs(t, 'sam', 'rest');
    world.signInAs(t.gm);
    expect(await screen.findByRole('group', { name: 'Group 1 rests.' })).toBeTruthy();
    expect(answers(t)).toEqual(['rest', 'rest', null, 'rest']);
    await tapRest(user);
    const sheet = within(await screen.findByRole('dialog', { name: 'Rest is due' }));
    const second = within(sheet.getByRole('region', { name: 'Group 2: Rest due' }));
    expect(second.getByText(/^No caller to answer\./)).toBeTruthy();
    await user.click(second.getByRole('button', { name: 'Push on' }));
    await waitFor(() => expect(answers(t)).toEqual(['rest', 'rest', 'push', 'rest']));
    // The sheet stays, so the GM can still change it.
    expect(second.getByRole('button', { name: 'Push on', pressed: true })).toBeTruthy();
  });

  // Purpose (SB2: a split party's notices are those of the group on the page): with Group 2's page up, Group 1's answer
  // shows no notice, and Group 2's does.
  it("shows a split party's notice on that group's page alone", async () => {
    const t = await table();
    await turns(t, 3);
    const split = await world.db.rpc('choose_party_group', { actor: t.ash });
    if (split.error) throw new Error(split.error.message);
    await answerAs(t, 'gm', 'rest', 1);
    await answerAs(t, 'gm', 'push', 2);
    const PageOf = ({ group }: { group: number }) => {
      useGmScenePageGroup(group);
      return <GmNoticeTiles />;
    };
    cleanup();
    render(
      <ToastHost>
        <GmNoticesProvider>
          <GmScenePageProvider>
            <SceneTime db={world.db} user={t.users.gm} campaign={open(t, 'gm')} />
            <PageOf group={2} />
          </GmScenePageProvider>
        </GmNoticesProvider>
      </ToastHost>,
    );
    expect(await screen.findByRole('group', { name: 'Group 2 pushes on.' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Group 1 rests.' })).toBeNull();
  });

  // Purpose (#1663, #1684; SB8): with the region's Resting switch off, no rest falls due on the GM's Scene and Next turn
  // puts Weary on nobody; ⋯ Rest still opens a rest for the party.
  it('with resting off nothing falls due, and ⋯ Rest still opens a rest', async () => {
    const t = await table();
    const place = { id: 'fen-landing', name: 'The Fen Landing', type: 'area' };
    world.tables.packs.push({ id: 'pack-landing', owner_user_id: t.gm, campaign_id: null, name: 'The Fen Marches', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '', extra_meta: {} });
    world.tables.campaign_packs.push({ id: 'link-landing', campaign_id: t.campaign, pack_id: 'pack-landing', pack_name: 'The Fen Marches', option_choices: {}, overrides: {}, priority: 2 });
    world.tables.library_entries.push({ id: 'entry-landing', pack_id: 'pack-landing', kind: 'location', pack_entry_id: place.id, name: place.name, data: place });
    const { registry } = await import('./services.ts');
    const moved = await runCommand(registry, world.db, t.users.gm, setPlace, { campaignId: t.campaign, group: 1, name: '', packEntry: { packId: 'pack-landing', packEntryId: place.id, name: place.name, data: place } });
    if (!moved.ok) throw new Error(moved.message);
    const off = await world.db.rpc('set_place_rule_switch', { campaign: t.campaign, pack: 'pack-landing', entry_id: place.id, rule_id: 'resting', which: 'resting', value: false });
    if (off.error) throw new Error(off.error.message);
    await turns(t, 3);
    scene(t, 'gm');
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: /turn 4/ });
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Rest due' })).toBeNull());
    await user.click(screen.getByRole('button', { name: 'Next turn' }));
    await screen.findByRole('heading', { name: /turn 5/ });
    expect(world.tables.events.filter((e) => e.type === 'rest.applied')).toEqual([]);
    expect([t.wren, t.reed, t.ash, t.moss].flatMap(weary)).toEqual([]);

    await tapRest(user);
    expect(await screen.findByText('You called a rest')).toBeTruthy();
    expect(await due()).toBeTruthy();
    expect(called(t)).toEqual(all(4 * TURN));
  });

  // Purpose (#1684's Watch list): Rest is in the ⋯ on an expedition only; between expeditions the ⋯ has no such row.
  it('⋯ has no Rest between expeditions', async () => {
    const t = await table();
    scene(t, 'gm');
    const user = userEvent.setup();
    const rows = async () => {
      await user.click(await screen.findByRole('button', { name: 'Time options' }));
      return within(document.querySelector<HTMLElement>('.more-menu__panel')!).getAllByRole('button').map((b) => b.textContent);
    };
    expect(await rows()).toContain('Rest');
    const ended = await world.db.rpc('end_expedition', { expedition: String(world.tables.expeditions[0]!.id) });
    if (ended.error) throw new Error(ended.error.message);
    scene(t, 'gm');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Next turn' })).toBeNull());
    const between = screen.queryByRole('button', { name: 'Time options' }) ? await rows() : [];
    expect(between).not.toContain('Rest');
  });

  // Purpose (SB2): a notice the GM closed on one group's page stays closed after a look at the other group's.
  it("a notice closed on one group's page stays closed after the other's is closed", async () => {
    const t = await table();
    await turns(t, 3);
    const split = await world.db.rpc('choose_party_group', { actor: t.ash });
    if (split.error) throw new Error(split.error.message);
    await answerAs(t, 'gm', 'rest', 1);
    await answerAs(t, 'gm', 'push', 2);
    const user = userEvent.setup();
    const PageOf = () => {
      const [group, setGroup] = useState(1);
      useGmScenePageGroup(group);
      return (
        <>
          <GmNoticeTiles />
          <button type="button" onClick={() => setGroup(group === 1 ? 2 : 1)}>
            Other group
          </button>
        </>
      );
    };
    cleanup();
    render(
      <ToastHost>
        <GmNoticesProvider>
          <GmScenePageProvider>
            <SceneTime db={world.db} user={t.users.gm} campaign={open(t, 'gm')} />
            <PageOf />
          </GmScenePageProvider>
        </GmNoticesProvider>
      </ToastHost>,
    );
    await user.click(await screen.findByRole('button', { name: 'Close: Group 1 rests.' }));
    await user.click(screen.getByRole('button', { name: 'Other group' }));
    await user.click(await screen.findByRole('button', { name: 'Close: Group 2 pushes on.' }));
    await user.click(screen.getByRole('button', { name: 'Other group' }));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Group 2 pushes on.' })).toBeNull());
    expect(screen.queryByRole('group', { name: 'Group 1 rests.' })).toBeNull();
  });

  // Purpose (SB11; #1505): Next turn applies the answer: with Rest nobody grows weary and the countdown restarts; the
  // notice leaves with it, and the Log's Undo reverses the whole application.
  it("Next turn applies the party's Rest; the Log's Undo reverses it", async () => {
    const t = await table();
    await turns(t, 3);
    await answerAs(t, 'sam', 'rest');
    scene(t, 'gm');
    const user = userEvent.setup();
    expect(await screen.findByRole('group', { name: 'Party rests.' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Next turn' }));
    await waitFor(() => expect(restOf(t.wren).rested_at).toBe(3 * TURN));
    expect([t.wren, t.reed, t.ash, t.moss].map((id) => [restOf(id).period_from, weary(id).length])).toEqual(all([3 * TURN, 0]));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Party rests.' })).toBeNull());
    // Next turn has no toast (pts-14): its Undo is the Log's.
    expect((await undoNewestFromLog(world, t.users.gm, t.campaign, 'time.advance')).ok).toBe(true);
    await waitFor(() => expect(restOf(t.wren).rested_at).toBeNull());
    expect(restOf(t.wren).chosen_at).toBe(3 * TURN);
  });

  // Purpose (SB11: unanswered counts as Push on; SC-g6-3, ruled B, 2026-11-03): Next turn with no answer puts Weary on
  // everyone, stacked on who has it, and keeps when the next rest falls due for the log line ("next rest due turn 7").
  it('Next turn with no answer pushes everyone on, and keeps the next rest due', async () => {
    const t = await table();
    await turns(t, 3);
    world.signInAs(t.gm);
    await world.db.rpc('add_status', { campaign: t.campaign, actors: [t.moss], status_name: 'Weary', condition_id: 'weary', stacking: true, source: 'rest' });
    scene(t, 'gm');
    const user = userEvent.setup();
    expect((await due()).getByText('With no answer, the party pushes on when you tap Next turn.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Next turn' }));
    await waitFor(() => expect(restOf(t.wren).pushed_on_at).toBe(3 * TURN));
    expect([t.wren, t.reed, t.ash, t.moss].map((id) => weary(id).map((s) => s.stacks))).toEqual([[1], [1], [1], [2]]);
    const applied = world.tables.events.filter((e) => e.type === 'rest.applied' && e.target_table === 'character_rests');
    expect(applied.map((e) => (e.after as Record<string, unknown>).next_due)).toEqual(all({ at: 6 * TURN, unit: 'turn', number: 7 }));
    // Three more turns: the strip reads turn 7 and the rest is due, as the line said.
    await turns(t, 2);
    scene(t, 'gm');
    expect(await screen.findByRole('heading', { name: /turn 7/ })).toBeTruthy();
    expect(await due()).toBeTruthy();
  });
});

describe('who pushed on (S15)', () => {
  // Purpose: that a character pushed on is kept until a later rest applies to them; their player's Scene has no Rest line
  // for it (#2178; SB14, reading 9).
  it('is kept until the next rest, with no Rest line for the player', async () => {
    const t = await table();
    await turns(t, 3);
    await answerAs(t, 'sam', 'push');
    scene(t, 'gm');
    const user = userEvent.setup();
    await screen.findByRole('group', { name: 'Party pushes on.' });
    await user.click(screen.getByRole('button', { name: 'Next turn' }));
    await waitFor(() => expect(restOf(t.ash).pushed_on_at).toBe(3 * TURN));
    scene(t, 'jo');
    await expect(screen.findByRole('button', { name: /^Rest:/ })).rejects.toThrow();

    await turns(t, 2);
    await answerAs(t, 'sam', 'rest');
    scene(t, 'gm');
    await screen.findByRole('group', { name: 'Party rests.' });
    await user.click(screen.getByRole('button', { name: 'Next turn' }));
    await waitFor(() => expect(restOf(t.ash).pushed_on_at).toBeNull());
  });
});
