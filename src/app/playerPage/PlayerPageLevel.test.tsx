// @vitest-environment jsdom
// The new Player tab's level tile and its Experience pop-up (#1842; docs/specs/player-tab.md, PLT9; page 99, 99-P1, P25,
// P26, P34), with the level notice's own state behind them (`useLevelNotice`). Its layout at each width is
// tests/layout/playerLevelTile.spec.ts's. Invented names only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import type { PartyXpLine } from '../../modules/characters/partyXp.ts';
import { partyXpOf, type PartyXpPart } from '../../modules/characters/partyXpRead.ts';
import { levelExperience, nextLevelXp } from '../../modules/characters/sheetCombat.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { xpSourcesOf } from '../../modules/library/levelUpRules.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { useLevelNotice } from '../LevelNotice.tsx';
import { lastShareOf, type LastShare } from '../useLastShare.ts';
import { ExperienceSheet } from './ExperienceSheet.tsx';
import { LevelTile } from './PlayerPageLevel.tsx';

afterEach(cleanup);

const TABLE = { levels: [{ level: 1, xp: 0 }, { level: 2, xp: 2000 }, { level: 3, xp: 4000 }, { level: 4, xp: 6400 }] };
const TIME = { kind: 'time', note: 'Wardens rise only between journeys.', source: 'p. 40' };
const TRAINING = { kind: 'requirement', id: 'training', name: 'Training', note: 'No warden rises a level untrained.', source: 'p. 44', weeks: { set: 3 }, alone: { weeksTimes: 2, costTimes: 1 } };
const settingWith = (gates: unknown[]) =>
  ({
    rulesSets: [{ levelUp: { gates } }],
    rulesSetsByPack: [{ packId: 'p', rules: { levelUp: { gates } } }],
    packs: [{ packId: 'p', shortName: 'Fen Almanac' }],
    choices: {},
    all: [{ kind: 'class', packId: 'p', packEntryId: 'lantern-warden', name: 'Lantern Warden', data: { id: 'lantern-warden', name: 'Lantern Warden', hitDie: 'd6' } }],
    items: [],
    ruleGroups: [],
    patches: [],
  }) as unknown as CampaignSetting;

const foes = (amount: number): PartyXpLine => ({ id: `line-${amount}`, campaignId: 'camp', source: 'foes', amount, what: 'Bog lurker', fromKind: null, fromRef: null, sharedIn: null, removed: false, undone: false, version: 1, createdBy: 'gm', createdAt: '' }) as unknown as PartyXpLine;
const party = (...amounts: number[]): PartyXpPart => ({ view: partyXpOf(amounts.map(foes), xpSourcesOf([]), []), rule: ['Experience is won by those who come home alive.'], source: 'Fen Almanac, p. 31' });
const share = (when: string | undefined = 'Day 14, in Brindle'): LastShare =>
  lastShareOf({ given: 77, parts: { sources: [{ source: 'foes', amount: 70 }], bonuses: [{ name: 'Prime requisite', amount: 7 }], capLost: 0, trainingLost: 0, ...(when ? { when } : {}) } } as unknown as Parameters<typeof lastShareOf>[0], 'Wren', null);

/** The tile as the Player tab draws it: the level notice's state, and the Experience pop-up where there is anything to show. */
function Tile({ db, camp, wren, level, xp, gates, partyXp = null, lastShare = null }: { db: Db; camp: string; wren: string; level: number; xp: number | null; gates: unknown[]; partyXp?: PartyXpPart | null; lastShare?: LastShare | null }) {
  const nextXp = nextLevelXp(level, xp === null ? null : TABLE);
  const experience = xp !== null || partyXp || lastShare ? (onClose: () => void) => <ExperienceSheet xp={xp} nextXp={nextXp} partyXp={partyXp} lastShare={lastShare} onClose={onClose} /> : undefined;
  const { notice, waiting, popUp } = useLevelNotice({ db, character: { id: wren, campaignId: camp, name: 'Wren', level, xp: xp ?? 0, classRef: 'lantern-warden', hpMax: 22 }, setting: settingWith(gates), xpTable: xp === null ? null : TABLE, weekSeconds: 7, active: true, readKey: 0, experience });
  const part = { className: 'Lantern Warden', level, experience: levelExperience(xp, level, TABLE), fraction: xp === null ? null : nextXp === null ? 1 : Math.min(1, xp / nextXp), company: 'The Lantern Company', formSwitch: null } as unknown as Parameters<typeof LevelTile>[0]['part'];
  return (
    <>
      <p>{notice ? `Behind the banner: ${String(notice.title)}` : 'Nothing behind the banner'}</p>
      <LevelTile part={part} data={{ name: 'Wren', xp, nextXp, waiting, experience }} />
      {popUp}
    </>
  );
}

function show(over: Partial<Parameters<typeof Tile>[0]> & { week?: number } = {}) {
  const { week, ...props } = over;
  const fake = createFakeDb();
  const gm = fake.addPerson('gm@example.test');
  const player = fake.addPerson('player@example.test');
  const camp = fake.addCampaign('The Reed Marches', gm);
  const wren = fake.addCharacter(camp, 'Wren', { ownerId: player });
  fake.addMember(camp, player, 'player', wren);
  Object.assign(fake.tables.campaigns.find((c) => c.id === camp)!, { mode: week ? 'downtime' : 'adventure' });
  // An adventure is an expedition open (#1462, #2251): the gate does not read the stored mode.
  if (!week) fake.tables.expeditions.push({ id: 'trip', campaign_id: camp, session_id: null, mode: 'dungeon', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gm, undone: false, version: 1 });
  if (week) {
    fake.tables.trainings.push({ id: 'tr-4', campaign_id: camp, actor_id: wren, level: 4, mentor_id: null, mentor_name: null, weeks: 3, cost: {}, started_clock: 0, state: 'allowed', request_id: null, undone: false, version: 1 });
    const seconds = (week - 1) * 7;
    const clock = fake.tables.campaign_clocks.find((c) => c.campaign_id === camp);
    if (clock) clock.seconds = seconds;
    else fake.tables.campaign_clocks.push({ id: 'clock-1', campaign_id: camp, seconds, version: 1 });
  }
  fake.signInAs(player);
  render(<Tile db={fake.db as unknown as Db} camp={camp} wren={wren} level={3} xp={6399} gates={[]} {...props} />);
  return userEvent.setup();
}

const tile = () => screen.getByRole('region', { name: 'Level' });
const button = () => within(tile()).getByRole('button');
const rows = (pop: HTMLElement) => [...pop.querySelectorAll('.list-row')].map((r) => r.textContent);
const settled =(figure: string) => waitFor(() => expect(tile().textContent).toContain(figure));

describe('the level tile’s four states (#1842)', () => {
  // Purpose: one point under the next level the tile is quiet: name, class and level, the figures and the bar; its tap
  // is Experience, and nothing waits behind the banner.
  it('is quiet one point under, and opens Experience', async () => {
    const user = show({ xp: 6399 });
    expect(button().getAttribute('aria-label')).toBe('Wren, Lantern Warden, level 3, 6,399 of 6,400 experience: open Experience');
    expect(button().className).toBe('tile-surface level-tile level-tile--quiet');
    expect(tile().querySelector('.level-tile__bar')).not.toBeNull();
    expect(screen.getByText('Nothing behind the banner')).toBeTruthy();
    await user.click(button());
    expect(screen.getByRole('dialog', { name: 'Experience' }).textContent).toContain('6,399 of 6,400');
  });

  // Purpose: blue at exactly enough while something is needed; the tile and the banner's notice both stand, and the tap
  // is the list of needs.
  it('is blue at exactly enough with needs unmet, and opens the needs', async () => {
    const user = show({ xp: 6400, gates: [TIME, TRAINING] });
    await settled('Level 4 waits');
    expect(button().className).toContain('level-tile--waits');
    expect(tile().textContent).toContain('Still needed: downtime and training');
    expect(screen.getByText('Behind the banner: Level 4 waits')).toBeTruthy();
    await user.click(button());
    expect(within(screen.getByRole('dialog', { name: 'Level 4 waits' })).getAllByRole('listitem')).toHaveLength(3);
  });

  // Purpose: gold once the level can be taken; the tap is the level-up preview at once, and the party's experience is
  // nowhere on the way.
  it('is gold with no needs, opens the preview, and shows no party experience', async () => {
    const user = show({ xp: 6457, partyXp: party(35), lastShare: share() });
    await settled('Level up');
    expect(button().className).toContain('level-tile--ready');
    expect(button().getAttribute('aria-label')).toBe('Wren, Lantern Warden, level 3, Level up, 6,457 of 6,400 experience: open the level up');
    await user.click(button());
    expect(await screen.findByRole('dialog', { name: 'Wren reaches level 4' })).toBeTruthy();
    expect(screen.queryByText('Not shared out yet')).toBeNull();
    expect(screen.queryByText('The party')).toBeNull();
  });

  // Purpose: at the highest level the experience shows alone and the tap is still Experience.
  it('says no next level at the highest one', async () => {
    const user = show({ level: 4, xp: 999999 });
    expect(button().getAttribute('aria-label')).toBe('Wren, Lantern Warden, level 4, 999,999 experience: open Experience');
    await user.click(button());
    expect(screen.getByRole('dialog', { name: 'Experience' }).textContent).not.toContain(' of ');
  });

  // Purpose: where no experience is kept the tile is the name, the class and the level: no bar, no figure, nothing to tap.
  it('has no bar and opens nothing where no experience is kept', () => {
    show({ xp: null });
    expect(tile().textContent).toBe('WrenLantern Warden, level 3');
    expect(within(tile()).queryByRole('button')).toBeNull();
    expect(tile().querySelector('.level-tile__bar')).toBeNull();
  });

  // Purpose: a training under way is blue and its second line is its week.
  it('says the week of a training under way', async () => {
    show({ xp: 6457, gates: [TRAINING], week: 2 });
    await settled('Training, week 2 of 3');
    expect(button().className).toContain('level-tile--waits');
  });
});

describe('the Experience pop-up (99-P34)', () => {
  // Purpose: where the character's experience came from, then the party's; each row that has more behind it opens it.
  it('shows the last share, what is not shared out yet and the last share-out', async () => {
    const user = show({ xp: 3400, partyXp: party(35, 20), lastShare: share() });
    await user.click(button());
    const pop = screen.getByRole('dialog', { name: 'Experience' });
    expect(pop.textContent).toContain('3,400 of 6,400');
    expect(within(pop).getByRole('heading', { name: 'The party' })).toBeTruthy();
    expect(rows(pop)).toEqual(['Your share, day 14, in Brindle+77', 'Not shared out yet55', 'Last share-outDay 14, in Brindle']);
    await user.click(within(pop).getByRole('button', { name: /^Your share/ }));
    expect(within(screen.getByRole('dialog', { name: 'Wren’s 77 XP' })).getByText('Wren gets')).toBeTruthy();
  });

  // Purpose: with nothing waiting the party's figure is 0 and opens nothing; before the first share-out no row stands for one.
  it('says 0 with nothing waiting, and no share before the first', async () => {
    const user = show({ xp: 0, partyXp: party() });
    await user.click(button());
    const pop = screen.getByRole('dialog', { name: 'Experience' });
    expect(rows(pop)).toEqual(['Not shared out yet0']);
    expect(within(pop).queryByRole('button', { name: /Not shared out/ })).toBeNull();
  });

  // Purpose: a share whose record kept no day still shows, with no day made up.
  it('shows a share with no day', async () => {
    const user = show({ xp: 77, lastShare: share('') });
    await user.click(button());
    expect(rows(screen.getByRole('dialog', { name: 'Experience' }))).toEqual(['Your last share+77']);
  });
});

describe('Experience from the needs of a level that waits', () => {
  // Purpose: while blue, the experience's own need is the way to Experience, over the needs, which stay underneath.
  it('opens from the experience row', async () => {
    const user = show({ xp: 6457, gates: [TRAINING], partyXp: party(35) });
    await settled('Level 4 waits');
    await user.click(button());
    await user.click(within(screen.getByRole('dialog', { name: 'Level 4 waits' })).getByRole('button', { name: '6,400 XP, done, Wren has 6,457: open Experience' }));
    const pop = screen.getByRole('dialog', { name: 'Experience' });
    expect(pop.textContent).toContain('Not shared out yet');
    await user.click(within(pop).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Experience' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Level 4 waits' })).toBeTruthy();
  });

  // Purpose: the training's own pop-up lists no needs, so the experience row stands there alone.
  it('opens from the training pop-up too', async () => {
    const user = show({ xp: 6457, gates: [TRAINING], week: 1 });
    await settled('Training, week 1 of 3');
    await user.click(button());
    const pop = screen.getByRole('dialog', { name: 'Training for level 4' });
    expect(within(pop).getAllByRole('listitem')).toHaveLength(1);
    await user.click(within(pop).getByRole('button', { name: /: open Experience$/ }));
    expect(screen.getByRole('dialog', { name: 'Experience' })).toBeTruthy();
  });
});
