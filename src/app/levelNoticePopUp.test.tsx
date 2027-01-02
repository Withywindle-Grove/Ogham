// @vitest-environment jsdom
// The level notice on the Player tab, its screen half (the level-up loop, LU9, #831; Seam 3; page 75, frames 75-C1,
// C2, C3 and G4). Invented names and packs only (hard rule 2). In plain words:
//   1. A character short of the next level's XP has no notice, and nothing is read for it.
//   2. With the XP and no gate: "Ready for level 4", its pop-up one line and Level up, which opens the preview (LU11).
//   3. Held by downtime and training: "Level 4 waits", the needs ticked or not, an open book opening the rule's words
//      over the pop-up, the training rule's words and page, and no button at its foot; in downtime, Plan training, which
//      opens the training sheet for the character's own player (LU10) and says why it can't for anyone else.
//   4. A level the GM gave: "Level 4", the GM's reason, and Level up.
//   5. Two levels waiting, the second behind training: Confirm takes the first and closes back to the notice, which
//      holds the second at its gate (review of #1049, Important 1).
//   6. Between Confirm and the character's reload the notice holds back the level just taken; Undo brings it back.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { useLevelNotice } from './LevelNotice.tsx';

afterEach(cleanup);

const TABLE = { levels: [{ level: 1, xp: 0 }, { level: 2, xp: 2000 }, { level: 3, xp: 4000 }, { level: 4, xp: 6400 }] };
const GATES = [
  { kind: 'time', note: 'Wardens rise only between journeys.', source: 'p. 40' },
  { kind: 'requirement', id: 'training', name: 'Training', note: 'No warden rises a level untrained.', source: 'p. 44', weeks: { set: 3 }, alone: { weeksTimes: 2, costTimes: 1 } },
];
const settingWith = (gates: unknown[]) =>
  ({
    rulesSets: [{ levelUp: { gates } }],
    rulesSetsByPack: [{ packId: 'p', rules: { levelUp: { gates } } }],
    packs: [{ packId: 'p', shortName: 'Fen Almanac' }],
    choices: {},
    // The class the level-up preview reads (LU11): a die, and nothing else to choose.
    all: [{ kind: 'class', packId: 'p', packEntryId: 'lantern-warden', name: 'Lantern Warden', data: { id: 'lantern-warden', name: 'Lantern Warden', hitDie: 'd6' } }],
    items: [],
    ruleGroups: [],
    patches: [],
  }) as unknown as CampaignSetting;

function world({ xp, mode = 'adventure', given }: { xp: number; mode?: 'adventure' | 'downtime'; given?: string }) {
  const fake = createFakeDb();
  const gmId = fake.addPerson('gm@example.test');
  const playerId = fake.addPerson('player@example.test');
  const camp = fake.addCampaign('The Reed Marches', gmId);
  const wren = fake.addCharacter(camp, 'Wren', { ownerId: playerId });
  fake.addMember(camp, playerId, 'player', wren);
  Object.assign(fake.tables.campaigns.find((c) => c.id === camp)!, { mode });
  // An adventure is an expedition open (#1462): the gate does not read the stored mode.
  if (mode === 'adventure') fake.tables.expeditions.push({ id: 'trip', campaign_id: camp, session_id: null, mode: 'dungeon', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gmId, undone: false, version: 1 });
  if (given) fake.tables.given_levels.push({ id: 'g1', campaign_id: camp, actor_id: wren, class_index: 0, level: 4, reason: given, undone: false, version: 1 });
  fake.signInAs(playerId);
  const from = vi.spyOn(fake.db as unknown as { from: (t: string) => unknown }, 'from');
  return { db: fake.db as unknown as Db, tables: fake.tables, camp, wren, from, playerId, character: { id: wren, campaignId: camp, name: 'Wren', level: 3, xp, classRef: 'lantern-warden', hpMax: 22 } };
}

function Harness({
  db,
  character,
  setting,
  user,
  highest = null,
}: {
  highest?: number | null;
  db: Db;
  character: { id: string; campaignId: string; name: string; level: number; xp: number; ownerUserId?: string | null };
  setting: CampaignSetting;
  user?: CurrentUser;
}) {
  const { notice, popUp } = useLevelNotice({ db, user, character, setting, xpTable: TABLE, highest, weekSeconds: 7, active: true, readKey: 0 });
  return (
    <>
      {notice?.quick && (
        <button type="button" onClick={notice.quick.run}>
          {`${String(notice.title)}, ${notice.quick.words}`}
        </button>
      )}
      {popUp}
    </>
  );
}

describe('the level notice (75-C1 to C3, G4)', () => {
  // Purpose (story 34): no notice before the XP is there, and no read for it (the Player tab's read target).
  it('has no notice, and reads nothing for it, while the XP is short', async () => {
    const w = world({ xp: 6399 });
    render(<Harness db={w.db} character={w.character} setting={settingWith(GATES)} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('button')).toBeNull();
    expect(w.from.mock.calls.map((c) => c[0])).not.toContain('given_levels');
  });

  // Purpose (story 35; 75-C2; LU11): no gate, one tap to the pop-up, and Level up opens the level-up preview; closing
  // it keeps the level waiting (the notice is still there).
  it('says Ready for level 4, and Level up opens the preview', async () => {
    const w = world({ xp: 6457 });
    const user = userEvent.setup();
    render(<Harness db={w.db} character={w.character} setting={settingWith([])} />);
    await user.click(await screen.findByRole('button', { name: 'Ready for level 4, Level up' }));
    const pop = screen.getByRole('dialog', { name: 'Ready for level 4' });
    expect(within(pop).getByText('Wren has the XP for level 4: 6,457 of 6,400. Nothing else is needed in this campaign.')).toBeTruthy();
    await user.click(within(pop).getByRole('button', { name: 'Level up' }));
    const sheet = await screen.findByRole('dialog', { name: 'Wren reaches level 4' });
    expect(screen.queryByRole('dialog', { name: 'Ready for level 4' })).toBeNull();
    await user.click(within(sheet).getByRole('button', { name: /Close/ }));
    expect(screen.queryByRole('dialog', { name: 'Wren reaches level 4' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Ready for level 4, Level up' })).toBeTruthy();
  });

  // Purpose (stories 36, 37; 75-C1): the needs ticked or not, the open book of a row opens its rule (#2514), the
  // training's words, no foot; the source lines behind ⓘ, as its name (page 75's redraw, D6; #1330).
  it('lists what Level 4 waits on, with an open book for the rule, the sources behind ⓘ, and has no Got it in an adventure', async () => {
    const w = world({ xp: 6457 });
    const user = userEvent.setup();
    render(<Harness db={w.db} character={w.character} setting={settingWith(GATES)} />);
    await user.click(await screen.findByRole('button', { name: 'Level 4 waits, Training' }));
    const pop = screen.getByRole('dialog', { name: 'Level 4 waits' });
    const rows = within(pop).getAllByRole('listitem');
    expect(rows.map((r) => [within(r).getByRole('img').getAttribute('aria-label'), r.textContent])).toEqual([
      ['Done', '6,400 XPWren has 6,457'],
      ['Still needed', 'DowntimeNow: an adventure. The GM starts downtime'],
      ['Still needed', 'Training, alone or with a mentor3 weeks'],
    ]);
    expect(within(pop).getByText('No warden rises a level untrained.')).toBeTruthy();
    expect(within(pop).queryByText('From your setting: Fen Almanac, p. 44')).toBeNull();
    expect(within(pop).getByRole('button', { name: 'From your setting: Fen Almanac, p. 44' }).className).toBe('info-button');
    expect(within(pop).queryByRole('button', { name: 'Got it' })).toBeNull();
    expect(pop.querySelectorAll('.button-primary')).toHaveLength(0);
    await user.click(within(pop).getByRole('button', { name: 'Rules for downtime' }));
    const rules = screen.getByRole('dialog', { name: 'Downtime' });
    expect(within(rules).getByText('Wardens rise only between journeys.')).toBeTruthy();
    await user.click(within(rules).getByRole('button', { name: 'From your setting: Fen Almanac, p. 40' }));
    expect(within(screen.getByRole('dialog', { name: 'Where this rule comes from' })).getByText('From your setting: Fen Almanac, p. 40')).toBeTruthy();
  });

  // Purpose (story 38; 75-C3; LU10): in downtime, downtime is ticked and the accent is Plan training, which opens the
  // training sheet for the character's own player, and says why it can't for anyone else.
  it('offers Plan training in downtime, opening the training sheet for the player', async () => {
    const w = world({ xp: 6457, mode: 'downtime' });
    const user = userEvent.setup();
    const asPlayer = { id: w.playerId, roles: { [w.camp]: 'player' as const } };
    render(<Harness db={w.db} character={{ ...w.character, ownerUserId: w.playerId }} setting={settingWith(GATES)} user={asPlayer} />);
    await user.click(await screen.findByRole('button', { name: 'Level 4 waits, Training' }));
    const pop = screen.getByRole('dialog', { name: 'Level 4 waits' });
    expect(within(pop).getAllByRole('listitem')[1]!.querySelector('[aria-label="Done"]')).toBeTruthy();
    await user.click(within(pop).getByRole('button', { name: 'Plan training' }));
    const sheet = await screen.findByRole('dialog', { name: 'Training for level 4' });
    expect(within(sheet).getByRole('group', { name: 'Who trains Wren' })).toBeTruthy();
    // ✕ comes back to the gate's pop-up.
    await user.click(within(sheet).getByRole('button', { name: 'Close' }));
    expect(await screen.findByRole('dialog', { name: 'Level 4 waits' })).toBeTruthy();
  });

  // Purpose (LU10): Plan training on a character the viewer doesn't play stays tappable and says why in a pop-up.
  it('says why Plan training can’t open for someone else', async () => {
    const w = world({ xp: 6457, mode: 'downtime' });
    const user = userEvent.setup();
    render(<Harness db={w.db} character={{ ...w.character, ownerUserId: w.playerId }} setting={settingWith(GATES)} user={{ id: 'someone-else', roles: {} }} />);
    await user.click(await screen.findByRole('button', { name: 'Level 4 waits, Training' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Level 4 waits' })).getByRole('button', { name: 'Plan training' }));
    expect(await screen.findByText('Training can’t be planned here')).toBeTruthy();
  });

  // Purpose (stories 77, 78; 75-G4): a level the GM gave: the reason in its own words, and Level up at once.
  it('says Level 4, from the GM, with the reason', async () => {
    const w = world({ xp: 6400, given: 'At the keep’s door' });
    const user = userEvent.setup();
    render(<Harness db={w.db} character={w.character} setting={settingWith(GATES)} />);
    await user.click(await screen.findByRole('button', { name: 'Level 4, From the GM' }));
    const pop = screen.getByRole('dialog', { name: 'Level 4, from the GM' });
    expect(within(pop).getByText('At the keep’s door.')).toBeTruthy();
    expect(within(pop).getByText('Your XP rises to 6,400, the start of level 4. No training needed for this one.')).toBeTruthy();
    await waitFor(() => expect(within(pop).getByRole('button', { name: 'Level up' }).className).toContain('button-primary'));
  });

  // Purpose (clw-3, clw-5; #2635): at the highest level experience alone opens nothing; a level the GM gave anyway waits.
  it('says nothing at the highest level, unless the GM gave the level', async () => {
    const own = world({ xp: 6400 });
    render(<Harness db={own.db} character={own.character} setting={settingWith([])} highest={3} />);
    await waitFor(() => expect(own.from.mock.calls.map((c) => c[0])).toContain('given_levels'));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('button', { name: /Level 4/ })).toBeNull();
    cleanup();
    const given = world({ xp: 6400, given: 'At the keep’s door' });
    render(<Harness db={given.db} character={given.character} setting={settingWith([])} highest={3} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Level 4/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Level up' }));
    expect(await screen.findByRole('dialog', { name: 'Wren reaches level 4' })).toBeTruthy();
  });

  // Purpose (review of #1049, Important 1; #833, #834): with two levels waiting, Confirm takes the first and closes back
  // to the notice; once the character has reloaded at level 4, level 5 waits on its own training, and no preview opens
  // past its gate.
  it('takes one level, then holds the next at its training gate', async () => {
    const training = [{ kind: 'requirement', id: 'training', name: 'Training', note: 'No warden rises a level untrained.', source: 'p. 44', weeks: { set: 3 }, alone: { weeksTimes: 2, costTimes: 1 } }];
    const w = world({ xp: 9000 });
    const user = userEvent.setup();
    const asPlayer = { id: w.playerId, roles: { [w.camp]: 'player' as const } };
    const table = { levels: [...TABLE.levels, { level: 5, xp: 8800 }] };
    const hero = w.tables.actors.find((a) => a.id === w.wren)!;
    Object.assign(hero, { level: 3, classes: [{ ref: 'lantern-warden', level: 3, xp: 9000 }], hp_max: 22, hp_current: 22 });
    // Level 4's training ran its three weeks; level 5 has none yet.
    w.tables.trainings.push({ id: 'tr-4', campaign_id: w.camp, actor_id: w.wren, level: 4, mentor_id: null, mentor_name: null, weeks: 3, cost: {}, started_clock: 0, state: 'allowed', request_id: null, undone: false, version: 1 });
    const clock = w.tables.campaign_clocks.find((c) => c.campaign_id === w.camp);
    if (clock) clock.seconds = 70;
    else w.tables.campaign_clocks.push({ id: 'clock-1', campaign_id: w.camp, seconds: 70, version: 1 });
    function Two({ level }: { level: number }) {
      const { notice, popUp } = useLevelNotice({ db: w.db, user: asPlayer, character: { ...w.character, level, xp: 9000, ownerUserId: w.playerId }, setting: settingWith(training), xpTable: table, weekSeconds: 7, active: true, readKey: 0 });
      return (
        <ToastHost>
          {notice?.quick && (
            <button type="button" onClick={notice.quick.run}>
              {`${String(notice.title)}, ${notice.quick.words}`}
            </button>
          )}
          {popUp}
        </ToastHost>
      );
    }
    const { rerender } = render(<Two level={3} />);
    await user.click(await screen.findByRole('button', { name: 'Ready for level 4, Level up' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Ready for level 4' })).getByRole('button', { name: 'Level up' }));
    const sheet = await screen.findByRole('dialog', { name: 'Wren reaches level 4' });
    await user.click(within(sheet).getByRole('button', { name: 'Raise Hit points rolled' }));
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Wren reaches level 4' })).toBeNull());
    expect(hero.level).toBe(4);
    expect(w.tables.trainings[0]!.state).toBe('done');
    expect(screen.queryByRole('dialog', { name: /reaches level 5/ })).toBeNull();
    // The character reloads at level 4: the notice reads level 5's gate, held by its training.
    rerender(<Two level={4} />);
    await user.click(await screen.findByRole('button', { name: 'Level 5 waits, Training' }));
    const pop = screen.getByRole('dialog', { name: 'Level 5 waits' });
    expect(within(pop).queryByRole('button', { name: 'Level up' })).toBeNull();
  });

  // Purpose (review of #1049 delta, nit 4): between Confirm and the character's reload the notice does not offer the
  // level just taken; the toast's Undo brings the offer back at once.
  it('does not offer the level just taken while the character reloads', async () => {
    const w = world({ xp: 6457 });
    const user = userEvent.setup();
    const asPlayer = { id: w.playerId, roles: { [w.camp]: 'player' as const } };
    Object.assign(w.tables.actors.find((a) => a.id === w.wren)!, { level: 3, classes: [{ ref: 'lantern-warden', level: 3, xp: 6457 }], hp_max: 22, hp_current: 22 });
    function Notice() {
      // The character as the screen last read it: still level 3 until it reloads.
      const { notice, popUp } = useLevelNotice({ db: w.db, user: asPlayer, character: { ...w.character, ownerUserId: w.playerId }, setting: settingWith([]), xpTable: TABLE, weekSeconds: 7, active: true, readKey: 0 });
      return (
        <ToastHost>
          {notice?.quick && (
            <button type="button" onClick={notice.quick.run}>
              {`${String(notice.title)}, ${notice.quick.words}`}
            </button>
          )}
          {popUp}
        </ToastHost>
      );
    }
    render(<Notice />);
    await user.click(await screen.findByRole('button', { name: 'Ready for level 4, Level up' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Ready for level 4' })).getByRole('button', { name: 'Level up' }));
    const sheet = await screen.findByRole('dialog', { name: 'Wren reaches level 4' });
    await user.click(within(sheet).getByRole('button', { name: 'Raise Hit points rolled' }));
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Wren reaches level 4' })).toBeNull());
    expect(screen.queryByRole('button', { name: 'Ready for level 4, Level up' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByRole('button', { name: 'Ready for level 4, Level up' })).toBeTruthy();
  });
});
