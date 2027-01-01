// @vitest-environment jsdom
// Slept well and Slept badly for one whose sleep needs no roll, on the GM's camp card after an encounter of the night
// check (#2793; csw-1 to csw-5, page 125). The stand-in database holds only the recorded checks; rules and names are
// invented. The whole way from Hit to the buttons is in sceneTime.test.tsx.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { CampEntry } from '../modules/expedition/camp.ts';
import type { CampRow } from '../modules/expedition/campPlay.ts';
import { readExploration } from '../modules/expedition/modes.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampCard } from './CampCard.tsx';
import { campInfo } from './campView.ts';
import { PlayerViewContext } from './playerView.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

// The log's count of lines about checks, set by hand; the whole-app test in sceneTime.test.tsx proves that a Hit raises it.
const log = vi.hoisted(() => ({ checks: 0 }));
vi.mock('./campaignLog.tsx', async (original) => ({ ...(await original<typeof import('./campaignLog.tsx')>()), useVersionOf: (kind: string) => (kind === 'checks' ? log.checks : 0) }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const NOW = 20 * 3600;
const rules = {
  id: 'reed-rules',
  name: 'Reedwalk rules',
  time: { roundSeconds: 6, turnMinutes: 10, dayHours: 24 },
  exploration: {
    modes: [
      {
        id: 'roam',
        name: 'Roaming',
        step: { value: 1, unit: 'day' },
        procedure: [],
        camp: {
          procedure: [
            { id: 'night', name: 'Night prowlers', icon: 'monster', kind: 'check', checkId: 'bog-prowl' },
            { id: 'sleep', name: 'Sleep', icon: 'rest', kind: 'roll', onGoodRest: [{ heal: 1 }], onBadRest: [{ condition: 'weary' }] },
          ],
          sleep: {
            difficulties: [
              { id: 'easy', name: 'Easy', result: 'good' },
              { id: 'hard', name: 'Hard', result: 'check', add: -1 },
              { id: 'awful', name: 'Awful', result: 'bad' },
            ],
            rows: [{ difficulty: 'easy' }],
          },
        },
      },
    ],
  },
};
const exploration = readExploration([rules]);
const setting = settingOfEntries([entryOf('rulesSet', rules), entryOf('condition', { id: 'weary', name: 'Weary' })]);
const camp: CampRow = { id: 'camp-1', campaignId: 'camp', expeditionId: 'exp', group: 2, day: 0, quick: false, fireTypeId: null, fireName: null, fuelItem: null, appliedAt: null, createdBy: 'gm', createdAt: '2027-01-01T19:00:00Z' };
const gmUser: CurrentUser = { id: 'gm', roles: { camp: 'gm' } };
const player: CurrentUser = { id: 'sam', roles: { camp: 'player' } };
const reed = { id: 'reed', name: 'Reed the Ferrywarden', ownerUserId: 'sam', hpCurrent: 3, hpMax: 8 };
const moss = { id: 'moss', name: 'Moss', ownerUserId: 'sam', hpCurrent: 3, hpMax: 8 };

const hit = (more: Record<string, unknown> = {}) => ({ id: 'check-1', campaign_id: 'camp', expedition_id: 'exp', check_key: 'check:mode:bog-prowl', outcome: 'hit', at_seconds: NOW, created_at: '2027-01-01T20:00:00Z', ...more });
const slept = (actorId: string, outcome: 'good' | 'bad' | null, difficulty?: string): CampEntry => ({ id: `sleep-${actorId}`, campId: 'camp-1', kind: 'sleep', actorId, qty: 0, seconds: 0, at: 0, lineId: null, foodName: null, foodKind: null, fromPot: false, outcome, detail: difficulty ? [{ name: '', qty: 0, difficulty }] : [], createdBy: null, createdAt: '' });

type Answer = { data: unknown[] | null; error: { message: string } | null };

const found = (...checks: unknown[]): Answer => ({ data: checks, error: null });
const offline: Answer = { data: null, error: { message: 'offline' } };

/** `answer` is what each read of the checks gets, in order of the reads; `again` is a new log line about a check. */
function show({ checks = [hit()], answer = async () => found(...checks), user = gmUser, viewAs, entries = [], members = [reed], quick = false }: { checks?: unknown[]; answer?: () => Promise<Answer>; user?: CurrentUser; viewAs?: string; entries?: CampEntry[]; members?: (typeof reed)[]; quick?: boolean } = {}) {
  const reads: string[] = [];
  const rpc = vi.fn(async () => ({ data: { id: 'entry-1', camp_id: 'camp-1', kind: 'sleep', actor_id: 'reed' }, error: null }));
  const from = (table: string) => {
    reads.push(table);
    const chain: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order', 'limit', 'in']) chain[m] = () => chain;
    chain.maybeSingle = async () => ({ data: null, error: null });
    chain.then = (resolve: (a: Answer) => void, reject: (e: unknown) => void) => (table === 'check_results' ? answer() : Promise.resolve(found())).then(resolve, reject);
    return chain;
  };
  const db = { rpc, from } as unknown as Db;
  const info = campInfo({ setting, mode: exploration.modes[0]!, modes: exploration.modes, units: campaignUnits(null, [rules]), choices: {}, gm: user === gmUser })!;
  const campaign = { id: 'camp', name: 'The Ash Barrows', role: user === gmUser ? ('gm' as const) : ('player' as const), line: null };
  const card = () => (
    <ToastHost>
      <PlayerViewContext.Provider value={viewAs ? { player: viewAs, character: reed.name } : null}>
      <CampCard db={db} user={user} campaign={campaign} groupLabel={null} info={info} camp={{ ...camp, quick }} entries={entries} members={members} now={NOW} hour={3600} onChanged={() => undefined} {...(viewAs ? { player: viewAs } : {})} />
      </PlayerViewContext.Provider>
    </ToastHost>
  );
  const { rerender } = render(card());
  const again = () => {
    log.checks += 1;
    rerender(card());
  };
  return { rpc, reads, again };
}

const asked = (name: string) => screen.findByRole('group', { name: `How did ${name} sleep?` });
/** Every read has answered and the card has drawn it. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 20));
const noButtons = () => expect(screen.queryByRole('button', { name: /^Slept / })).toBeNull();

describe('the GM after an encounter in the night (#2793)', () => {
  // Purpose (csw-1, csw-3): the GM can mark one whose sleep needs no roll, and the card no longer calls that night a good rest.
  it('Slept well and Slept badly stand in place of "A good rest, no roll", and a tap records the mark', async () => {
    const { rpc } = show();
    const buttons = within(await asked('Reed the Ferrywarden'));
    expect(buttons.getAllByRole('button').map((b) => b.textContent)).toEqual(['Slept well', 'Slept badly']);
    expect(screen.queryByText('A good rest, no roll')).toBeNull();
    await userEvent.click(buttons.getByRole('button', { name: 'Slept well' }));
    expect(rpc).toHaveBeenCalledWith('camp_sleep', { camp: 'camp-1', actor: 'reed', difficulty: undefined, roll: undefined, outcome: 'good' });
  });

  // Purpose: Slept badly records a bad night, not the other button's answer.
  it('Slept badly records a bad night', async () => {
    const { rpc } = show();
    await userEvent.click(within(await asked('Reed the Ferrywarden')).getByRole('button', { name: 'Slept badly' }));
    expect(rpc).toHaveBeenCalledWith('camp_sleep', expect.objectContaining({ actor: 'reed', outcome: 'bad' }));
  });

  // Purpose (csw-4): the heal goes only to one who is marked Slept well; one not marked yet is not in its list.
  it('Heal waits for the mark Slept well', async () => {
    show();
    await asked('Reed the Ferrywarden');
    expect(screen.queryByText(/^A good rest: heal/)).toBeNull();
    cleanup();
    show({ members: [reed, moss], entries: [slept('moss', 'good')] });
    await asked('Reed the Ferrywarden');
    expect(screen.queryByRole('group', { name: 'How did Moss sleep?' })).toBeNull();
    expect(screen.getByText('✓ Slept well')).toBeTruthy();
    const heal = screen.getByText('A good rest: heal 1 HP to:').parentElement!;
    expect(within(heal).getByText(/Moss/)).toBeTruthy();
    expect(within(heal).queryByText(/Reed/)).toBeNull();
  });

  // Purpose (csw-5): a bad rest stays bad after an encounter, so its line stays, above the two buttons, and its condition is
  // offered as on any night.
  it('"A bad rest, no roll" stays above the buttons, with its condition offered', async () => {
    show({ entries: [slept('reed', null, 'awful')] });
    const buttons = await asked('Reed the Ferrywarden');
    expect(screen.getByText('A bad rest, no roll').compareDocumentPosition(buttons) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mark Weary' })).toBeTruthy();
  });

  // Purpose (csw-1): the GM may move the clock for the encounter itself; the night stays broken.
  it('the clock moved after the encounter: the buttons stay', async () => {
    show({ checks: [hit({ at_seconds: NOW - 600 })] });
    await asked('Reed the Ferrywarden');
  });

  // Purpose: in a split party the encounter of this group's own check brings the buttons.
  it('a hit of this camp’s own group counts', async () => {
    show({ checks: [hit({ check_key: 'check:mode:bog-prowl@group2' })] });
    await asked('Reed the Ferrywarden');
  });

  // Purpose: the Hit taken back leaves the card as on a quiet night, with no reload.
  it('Undo of the Hit takes the buttons away', async () => {
    const answers = [found(hit()), found()];
    const { again } = show({ answer: async () => answers.shift()! });
    await asked('Reed the Ferrywarden');
    again();
    expect(await screen.findByText('A good rest, no roll')).toBeTruthy();
    noButtons();
  });

  // Purpose: a later read that fails keeps what the card knew, so the buttons do not go under the GM's finger.
  it('a later read that fails keeps the buttons', async () => {
    const answers = [found(hit()), offline];
    const { again } = show({ answer: async () => answers.shift() ?? offline });
    await asked('Reed the Ferrywarden');
    again();
    await waitFor(() => expect(answers).toHaveLength(0));
    await asked('Reed the Ferrywarden');
    expect(screen.queryByText(/Couldn't read the night's check/)).toBeNull();
  });

  // Purpose: one who must roll keeps one pair of buttons beside the roll's box, never a second pair.
  it('one who rolls keeps one pair, beside the roll', async () => {
    show({ members: [reed, moss], entries: [slept('moss', null, 'hard')] });
    await asked('Reed the Ferrywarden');
    expect(screen.getAllByRole('button', { name: 'Slept well' })).toHaveLength(2);
    expect(screen.getByRole('textbox', { name: 'Moss’ roll' }).parentElement!.contains(await asked('Moss'))).toBe(true);
  });
});

describe('no buttons where no encounter broke the night (#2793)', () => {
  // Purpose (csw-1): only an encounter of this camp's own night brings the buttons; each other check leaves the card as it was, Heal included.
  it.each([
    ['no check yet', []],
    ['a miss', [hit({ outcome: 'miss' })]],
    ['a hit before the camp was made', [hit({ created_at: '2027-01-01T12:00:00Z' })]],
    ['a hit of another expedition', [hit({ expedition_id: 'other' })]],
    ['a hit of another group', [hit({ check_key: 'check:mode:bog-prowl@group1' })]],
    ['a hit of another check', [hit({ check_key: 'check:mode:bog-astray' })]],
  ])('%s', async (_, checks) => {
    show({ checks });
    expect(await screen.findByText('A good rest: heal 1 HP to:')).toBeTruthy();
    expect(screen.getByText('A good rest, no roll')).toBeTruthy();
    noButtons();
  });

  // Purpose: until the checks are read the card does not call the night good or offer a heal it may have to take back; the
  // answer brings the buttons.
  it('while the checks are read, no good rest is said and Heal is not offered', async () => {
    let answer!: (a: Answer) => void;
    show({ answer: () => new Promise((resolve) => (answer = resolve)) });
    await settled();
    expect(screen.queryByText(/^A good rest/)).toBeNull();
    noButtons();
    answer(found(hit()));
    await asked('Reed the Ferrywarden');
  });

  // Purpose (cs-55): a first read that fails, or throws, is said and never drawn as a quiet night; the card reads again by itself.
  it.each([
    ['fails', async () => offline],
    ['throws', () => Promise.reject(new Error('lost'))],
  ])('a first read that %s is said, and read again', async (_, first) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const answers: (() => Promise<Answer>)[] = [first, async () => found(hit())];
    show({ answer: () => answers.shift()!() });
    expect(await screen.findByText("Couldn't read the night's check. Check your connection and try again.")).toBeTruthy();
    expect(screen.queryByText(/^A good rest/)).toBeNull();
    noButtons();
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    await asked('Reed the Ferrywarden');
    expect(screen.queryByText(/Couldn't read the night's check/)).toBeNull();
  });

  // Purpose (csw-2; hard rule 5): the night's check is the GM's secret, so a player's card never asks for it and does not change.
  it.each([
    ['a player’s card', { user: player }],
    ['the GM’s view as the player', { viewAs: 'sam' }],
  ])('%s never reads the checks and does not change', async (_, who) => {
    const { reads } = show(who);
    await settled();
    expect(screen.getByText('A good rest, no roll')).toBeTruthy();
    expect(screen.getByText('A good rest: heal 1 HP to:')).toBeTruthy();
    noButtons();
    expect(reads).not.toContain('check_results');
  });

  // Purpose: a quick camp has no Sleep step, so its card reads no checks.
  it('a quick camp reads no checks', async () => {
    const { reads } = show({ quick: true });
    await waitFor(() => expect(screen.getByText('Quick camp')).toBeTruthy());
    await settled();
    noButtons();
    expect(reads).not.toContain('check_results');
  });
});
