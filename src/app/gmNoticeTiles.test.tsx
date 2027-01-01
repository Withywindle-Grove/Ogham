// @vitest-environment jsdom
// The GM's notices on the Scene (scene-build SB2, "GM notices"; #1670; 97-G39, approved 2026-12-21): the place on the
// page, with sources put by the test. Invented words. In plain words:
//   * a notice shows as one tile with its line; ✕ and a tap on the line each close it, with what the last words say;
//   * the notices stand above the place's card, and on a phone before the tiles;
//   * while one shows, neither the Encounter tile nor the weather's glows (one glow at a time);
//   * a source that goes takes its notices with it; closing one moves the focus to the next one's ✕, else to a tile; a
//     close that is refused moves nothing;
//   * a line can have a tap of its own or none, a tile no ✕, and a source's own parts in it, which change with the source;
//   * the tiles stand in the spec's order, whichever came first;
//   * the ⋯ menu's list draws its rows in order, leaves out one that does not work now, and taps the row's own act.
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Fact } from '../modules/expedition/sceneTop.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { GmNoticesProvider, GmNoticeSource, type GmNotice } from './gmNotices.tsx';
import { GmSceneMenu } from './GmSceneMenu.tsx';
import { GmScenePage, GmTopTiles } from './GmScenePage.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const REST: Omit<GmNotice, 'onClose'> = { id: 'rest', icon: 'night-sleep', words: 'Party rests.' };
const TRAVEL: Omit<GmNotice, 'onClose'> = { id: 'travel', icon: 'leather-boot', words: 'Party will travel to the fish market.' };
const tiles = () => screen.queryAllByRole('group').map((g) => g.getAttribute('aria-label')).filter((n) => n?.startsWith('Party '));
const glowing = () => [...document.querySelectorAll('button.raised-tile--glowing')].map((b) => b.textContent);

function Top() {
  return (
    <GmTopTiles
      db={createFakeDb().db}
      user={{ id: 'gm', roles: {} } as CurrentUser}
      campaignId="camp"
      callerNow={noCaller}
      notesOn={null}
      onNoNotes={vi.fn()}
      dungeon={false}
      weather={{ id: 'weather', label: 'Weather', value: 'To roll', state: 'due' } as Fact}
      onWeather={vi.fn()}
      checkDue
      onEncounter={vi.fn()}
    />
  );
}

/** The page with two sources, as two tickets put them; each close takes its own notice off. */
function Page({ closed }: { closed?: (id: string) => void }) {
  const [on, setOn] = useState([REST, TRAVEL]);
  const given = (n: Omit<GmNotice, 'onClose'>): GmNotice => ({
    ...n,
    onClose: () => {
      closed?.(n.id);
      setOn((was) => was.filter((x) => x.id !== n.id));
    },
  });
  return (
    <GmNoticesProvider>
      {on.map((n) => (
        <GmNoticeSource key={n.id} source={n.id} notices={[given(n)]} />
      ))}
      <GmScenePage top={<Top />} marching={<p>The order</p>} card={<p>The jetty</p>} />
    </GmNoticesProvider>
  );
}

describe("the GM's notices (#1670)", () => {
  // Purpose (SB2, "closed by its ✕ or a tap"; "One glow at a time"): each way closes its own tile and no other, and the two tiles
  // that ask for a tap glow again only when the last notice is gone.
  it('close by the ✕ or by a tap on the line, and hold the page’s one glow while they show', async () => {
    const closed = vi.fn();
    render(<Page closed={closed} />);
    const user = userEvent.setup();
    expect(tiles()).toEqual(['Party rests.', 'Party will travel to the fish market.']);
    expect(glowing()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Close: Party rests.' }));
    expect(tiles()).toEqual(['Party will travel to the fish market.']);
    expect(glowing()).toEqual([]);
    await user.click(screen.getByText('Party will travel to the fish market.'));
    expect(closed.mock.calls).toEqual([['rest'], ['travel']]);
    expect(tiles()).toEqual([]);
    expect(glowing()).toEqual(['Roll for weather', 'Encounter']);
  });

  // Purpose (06, focus): the tile that held the focus is gone, so a keyboard goes on at the next notice, then at the page's first tile.
  it('hand the focus to the next notice, then to the first tile', async () => {
    render(<Page />);
    const user = userEvent.setup();
    screen.getByRole('button', { name: 'Close: Party rests.' }).focus();
    await user.keyboard('{Enter}');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close: Party will travel to the fish market.');
    await user.keyboard('{Enter}');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Caller: No caller');
  });

  // Purpose (SB2, "above the place card at the left"; 97-H1): in the card's own area on a tablet, first on the page on a phone.
  it('stand above the card, and first of all on a phone', () => {
    render(<Page />);
    const area = () => screen.getByRole('group', { name: 'Party rests.' }).closest('.scene-page__area');
    expect(area()?.getAttribute('data-area')).toBe('card');
    expect(area()?.lastElementChild?.textContent).toBe('The jetty');
    cleanup();
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), media: query, addEventListener: () => {}, removeEventListener: () => {} }));
    render(<Page />);
    expect(area()?.getAttribute('data-area')).toBe('notices');
    expect(document.querySelector('.scene-page')?.firstElementChild).toBe(area());
  });

  // Purpose: a source drawn again closes with its newest act though its words are the same, and a source that goes leaves no tile.
  it('close with the newest act, and go with their source', async () => {
    const [first, second] = [vi.fn(), vi.fn()];
    const page = (onClose: (() => void) | null) => (
      <GmNoticesProvider>
        {onClose && <GmNoticeSource source="rest" notices={[{ ...REST, onClose }]} />}
        <GmScenePage top={null} marching={null} />
      </GmNoticesProvider>
    );
    const { rerender } = render(page(first));
    rerender(page(second));
    await userEvent.setup().click(screen.getByRole('button', { name: 'Close: Party rests.' }));
    expect([first.mock.calls.length, second.mock.calls.length]).toEqual([0, 1]);
    act(() => rerender(page(null)));
    expect(tiles()).toEqual([]);
  });

  // Purpose (SB19, 97-G50, 97-G52; SB26, 97-G95): a running timer's line is no tap, so a stray thumb never stops it; a vote
  // has no ✕; a suggestion's tap and its ✕ do two things, and the tap is a button a keyboard reaches.
  it('a line with its own tap, with none, and a tile with no ✕', async () => {
    const [stop, start, away] = [vi.fn(), vi.fn(), vi.fn()];
    render(
      <GmNoticesProvider>
        <GmNoticeSource source="timer" notices={[{ id: 't', icon: 'hourglass', words: 'Timer', onClose: stop, onTap: null }]} />
        <GmNoticeSource source="vote" notices={[{ id: 'v', icon: 'hourglass', words: 'Vote' }]} />
        <GmNoticeSource source="suggestion" notices={[{ ...REST, onClose: away, onTap: start }]} />
        <GmScenePage top={null} marching={null} />
      </GmNoticesProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByText('Timer'));
    await user.click(screen.getByText('Vote'));
    expect(stop).not.toHaveBeenCalled();
    expect(within(screen.getByRole('group', { name: 'Vote' })).queryByRole('button')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Close: Timer' }));
    await user.click(screen.getByRole('button', { name: 'Party rests.' }));
    expect([stop, start, away].map((act) => act.mock.calls.length)).toEqual([1, 1, 0]);
    await user.click(screen.getByRole('button', { name: 'Close: Party rests.' }));
    expect([stop, start, away].map((act) => act.mock.calls.length)).toEqual([1, 1, 1]);
  });

  // Purpose (97-G50, 97-G95): what a source draws in its tile is the source's own, so a clock that ticks and a button's newest
  // act show with no new notice; the parts stand in their own tile.
  it('a source’s own parts, live in its tile', async () => {
    const pause = vi.fn();
    function Timer() {
      const [left, setLeft] = useState(5);
      const side = (
        <button type="button" onClick={() => (pause(left), setLeft(left - 1))}>
          {`0:0${left}`}
        </button>
      );
      return <GmNoticeSource source="timer" notices={[{ id: 't', icon: 'hourglass', words: 'Timer', onTap: null, side, below: <p>{`Under ${left}`}</p> }]} />;
    }
    render(
      <GmNoticesProvider>
        <GmNoticeSource source="rest" notices={[{ ...REST, onClose: vi.fn() }]} />
        <Timer />
        <GmScenePage top={null} marching={null} />
      </GmNoticesProvider>,
    );
    const timer = within(screen.getByRole('group', { name: 'Timer' }));
    const user = userEvent.setup();
    await user.click(timer.getByRole('button', { name: '0:05' }));
    await user.click(timer.getByRole('button', { name: '0:04' }));
    expect(timer.getByRole('button', { name: '0:03' })).toBeTruthy();
    expect(timer.getByText('Under 3')).toBeTruthy();
    expect(pause.mock.calls).toEqual([[5], [4]]);
  });

  // Purpose (SB2's list): the tiles stand in one order, whichever source came first, also where two sources use one id.
  it('stand in the spec’s order', () => {
    render(
      <GmNoticesProvider>
        {['night', 'another', 'timer', 'rest'].map((source) => (
          <GmNoticeSource key={source} source={source} notices={[{ id: 'one', icon: 'hourglass', words: `Party ${source}`, onClose: vi.fn() }]} />
        ))}
        <GmScenePage top={null} marching={null} />
      </GmNoticesProvider>,
    );
    expect(tiles()).toEqual(['Party rest', 'Party timer', 'Party night', 'Party another']);
  });

  // Purpose (06, focus): a close the source refuses leaves its tile; a notice that comes later must not take the focus.
  it('a refused close moves no focus when another arrives', async () => {
    const page = (more: boolean) => (
      <GmNoticesProvider>
        <GmNoticeSource source="rest" notices={[{ ...REST, onClose: vi.fn() }]} />
        {more && <GmNoticeSource source="timer" notices={[{ ...TRAVEL, onClose: vi.fn() }]} />}
        <GmScenePage top={null} marching={null} />
      </GmNoticesProvider>
    );
    const { rerender } = render(page(false));
    await userEvent.setup().click(screen.getByText('Party rests.'));
    (document.activeElement as HTMLElement | null)?.blur();
    rerender(page(true));
    expect(tiles()).toHaveLength(2);
    expect(document.activeElement).toBe(document.body);
  });
});

describe("the GM's ⋯ on the Scene, as one list (#1670)", () => {
  // Purpose (SB2, the ⋯ menu's order; 97-G46): the rows stand as listed, one that does not work now is left out, a row's `now`
  // is read with its words, and a tap is the row's own.
  it('draws the rows that work, in the list’s order', async () => {
    const [xp, timers] = [vi.fn(), vi.fn()];
    render(
      <div data-testid="menu">
        <GmSceneMenu
          rows={[
            { id: 'xp', icon: 'crown', tone: 'people', words: 'Grant XP', onTap: xp },
            false,
            { id: 'timers', icon: 'hourglass', tone: 'time', words: 'Timers', onTap: timers },
            { id: 'way', icon: 'journey', tone: 'land', words: 'Exploration', now: 'Wilderness', onTap: xp },
          ]}
        />
      </div>,
    );
    expect(within(screen.getByTestId('menu')).getAllByRole('button').map((b) => b.textContent)).toEqual(['Grant XP', 'Timers', 'Exploration Wilderness']);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Timers' }));
    expect([xp.mock.calls.length, timers.mock.calls.length]).toEqual([0, 1]);
  });
});
