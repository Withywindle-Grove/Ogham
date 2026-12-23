// @vitest-environment jsdom
// The GM's notices on the Scene (scene-build SB2, "GM notices"; #1670; 97-G39, approved 2026-12-21): the place on the
// page, with sources put by the test. Invented words. In plain words:
//   * a notice shows as one tile with its line; ✕ and a tap on the line each close it, with what the last words say;
//   * the notices stand above the place's card, and on a phone before the tiles;
//   * while one shows, neither the Encounter tile nor the weather's glows (one glow at a time);
//   * a source that goes takes its notices with it; closing one moves the focus to the next one's ✕, else to a tile;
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
      group={1}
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
});

describe("the GM's ⋯ on the Scene, as one list (#1670)", () => {
  // Purpose (SB2, the ⋯ menu's order): the rows stand as listed, one that does not work now is left out, and a tap is the row's own.
  it('draws the rows that work, in the list’s order', async () => {
    const [xp, timers] = [vi.fn(), vi.fn()];
    render(
      <div data-testid="menu">
        <GmSceneMenu
          rows={[
            { id: 'xp', icon: 'crown', words: 'Grant XP', onTap: xp },
            false,
            { id: 'timers', icon: 'hourglass', words: 'Timers', onTap: timers },
          ]}
        />
      </div>,
    );
    expect(within(screen.getByTestId('menu')).getAllByRole('button').map((b) => b.textContent)).toEqual(['Grant XP', 'Timers']);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Timers' }));
    expect([xp.mock.calls.length, timers.mock.calls.length]).toEqual([0, 1]);
  });
});
