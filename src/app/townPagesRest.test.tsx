// @vitest-environment jsdom
// What the pages of a town open of a rest, and of an ask for a service (#2273, #2274, #2680; docs/specs/town.md, TWN9, TWN11,
// L8, L9; mockups M126, M128 and M146), in the whole app over the scenarios' own towns on the stand-in. Invented names only.
// In plain words:
//   * a player's page says until when their character rests, and after the dawn what the night gave, with Heal; the tile
//     follows a change made elsewhere, and goes when nothing is left;
//   * another player's page has nothing of it; the GM's view as the player shows the same tile;
//   * the GM's page has a notice for each ask for a service that waits; its tap opens the answer, its ✕ puts it away, and an
//     answered ask has none; with the setting unread the tap says so, with Try again.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { barMenu, openTab } from '../testing/playerTabs.ts';
import { clockTo, dawn } from '../testing/scenarios/dawns.ts';
import { atBed, endIt, rests } from '../testing/scenarios/rests.ts';
import type { Who } from '../testing/scenarios/scenario.ts';
import { askLine, askWords, gmAsks, MAP, toAsk } from '../testing/scenarios/serviceAsks.ts';
import { healed, hpOf, hurt, woken } from '../testing/scenarios/wakings.ts';
import { standInWorld, type StandInWorld } from '../testing/standInWorld.ts';
import { Root } from './App.tsx';
import { ANSWER_WORDS } from './askWords.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { GmServiceAskNotices } from './GmServiceAskNotices.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let s: StandInWorld;

beforeEach(() => {
  forgetCampaignSetting();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  s = standInWorld();
  // Everyone has said their name, so the app opens on the campaigns.
  for (const profile of s.world.tables.profiles) Object.assign(profile, { named_at: '2026-01-01T00:00:00Z' });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const page = () => document.querySelector<HTMLElement>('.town-page');
async function open(who: Who) {
  const { db } = await s.signIn(who);
  const user = userEvent.setup();
  render(<Root db={db} />);
  await user.click(await screen.findByRole('button', { name: /The Reedmouth Delve/ }));
  if (who !== 'gm') {
    // The first time, a tap on the character makes it the one they play.
    await waitFor(() => expect(screen.queryByText(/, tap to play$/) ?? barMenu()).toBeTruthy());
    const notYet = screen.queryByText(/, tap to play$/);
    if (notYet) await user.click(notYet);
    await openTab(user, 'Scene');
  }
  await waitFor(() => expect(page()).toBeTruthy());
  await waitFor(() => expect(page()!.querySelector('[data-area="card"]')?.textContent).toBeTruthy());
  return user;
}
const WAKES = 'You wake rested';

describe('a rest on a player’s page of a town', () => {
  // Purpose (M126, TWN11): the page says until when they rest, with nothing to tap; the GM ends it, and the tile goes.
  it('says until when the character rests, and goes when the GM ends it', async () => {
    const m = await atBed(s.ctx);
    const id = await rests(s.ctx, m, 'day');
    await open('playerA');
    const tile = await within(page()!).findByRole('group', { name: 'You rest until dawn, day 5' });
    expect(within(tile).queryByRole('button')).toBeNull();
    await act(async () => void (await endIt(s.ctx, 'gm', m, id)));
    await waitFor(() => expect(screen.queryByText(/You rest until/)).toBeNull());
  });

  // Purpose (L9): the page is open while the GM moves the clock past the dawn. The tile of the rest gives way to what the night gave.
  it('wakes the character on the open page when the dawn comes', async () => {
    const m = await atBed(s.ctx);
    await hurt(s.ctx, m, 2);
    await rests(s.ctx, m, 'sleep');
    await open('playerA');
    await within(page()!).findByRole('group', { name: 'You rest until dawn, day 4' });
    await act(async () => {
      await clockTo(s.ctx, m, dawn(1));
      // The page on this device is the player's again before it reads.
      await s.signIn('playerA');
    });
    await within(page()!).findByRole('region', { name: WAKES });
    expect(screen.queryByText(/You rest until/)).toBeNull();
  });

  // Purpose (M128): after the dawn the page says what the night gave; Heal gives it, the tile goes, and Undo brings it back.
  it('says what the night gave, and heals', async () => {
    const m = await woken(s.ctx, 2);
    const user = await open('playerA');
    const tile = await within(page()!).findByRole('region', { name: WAKES });
    await user.click(within(tile).getByRole('button', { name: 'Heal 1 HP' }));
    await waitFor(async () => expect(await hpOf(s.ctx, m)).toBe(3));
    await waitFor(() => expect(screen.queryByText(WAKES)).toBeNull());
    await s.signIn('playerA');
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await within(page()!).findByRole('region', { name: WAKES });
  });

  // Purpose: hit points changed at the table while the tile stands are the tile's too.
  it('follows the hit points while the character wakes', async () => {
    const m = await woken(s.ctx, 2);
    await open('playerA');
    await within(page()!).findByText('2 of 6 HP');
    await act(async () => void (await hurt(s.ctx, m, 1)));
    await within(page()!).findByText('1 of 6 HP');
  });

  // Purpose (L9): the page of a player beside them is the same, letter for letter, before the rest, during it and after the night.
  it('puts nothing of it on another player’s page', async () => {
    const m = await atBed(s.ctx);
    await hurt(s.ctx, m, 2);
    const words = async () => {
      await open('playerB');
      await act(async () => void (await new Promise((done) => setTimeout(done, 100))));
      const said = page()!.textContent;
      cleanup();
      return said;
    };
    const before = await words();
    await rests(s.ctx, m, 'sleep');
    expect(await words()).toBe(before);
    await clockTo(s.ctx, m, dawn(1));
    expect(await words()).toBe(before);
    await healed(s.ctx, m);
    expect(await words()).toBe(before);
  });

  // Purpose: the GM's view as the player has the tile too.
  it('stands in the GM’s view as the player', async () => {
    const m = await atBed(s.ctx);
    await rests(s.ctx, m, 'sleep');
    const user = await open('gm');
    await openTab(user, 'Players');
    await user.click(await screen.findByRole('button', { name: new RegExp(`^Open ${m.h.wren.name}’s? scene$`) }));
    await screen.findByRole('group', { name: 'You rest until dawn, day 4' });
  });
});

describe('the GM’s notice of an ask for a service', () => {
  // Purpose: the GM's Scene opens with this read in every campaign, so with no ask it is one request, and the party is not read (the request count of `perf:count`).
  it('reads nothing more than the asks while there is none', async () => {
    const { db, user } = await s.signIn('gm');
    const rpc = vi.fn(() => Promise.resolve({ data: [], error: null }));
    const from = vi.spyOn(db, 'from');
    render(<GmServiceAskNotices db={Object.assign(db, { rpc })} user={user} campaignId="any" active setting={null} />);
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    await act(async () => void (await new Promise((done) => setTimeout(done, 50))));
    expect(rpc).toHaveBeenCalledWith('service_asks_for_gm', { campaign: 'any' });
    expect(from).not.toHaveBeenCalled();
  });

  // Purpose (#2680): a name that starts with "A" has no capital letter in the middle of the sentence; another name keeps its own.
  it('writes the name as part of its sentence', () => {
    expect(ANSWER_WORDS.asksFor('Wren', 'The Ink House', 'A map copied', 1)).toBe('Wren asks at The Ink House for a map copied.');
    expect(ANSWER_WORDS.asksFor('Wren', 'The Ink House', 'An eel smoked', 2)).toBe('Wren asks at The Ink House for an eel smoked ×2.');
    for (const name of ['Amber bead', 'Anvil', 'The Tide Book']) expect(ANSWER_WORDS.asksFor('Wren', 'The Ink House', name, 1)).toBe(`Wren asks at The Ink House for ${name}.`);
  });

  // Purpose (TWN9): one tile for each ask that waits; the tap opens the answer, and the answered ask's tile goes.
  it('says who asks, where and for what, and opens the answer', async () => {
    const m = await toAsk(s.ctx);
    await askLine(s.ctx, m, MAP);
    const user = await open('gm');
    const { at, name } = (await gmAsks(s.ctx, m))![0]!;
    await user.click(await within(page()!).findByRole('button', { name: ANSWER_WORDS.asksFor(m.h.wren.name, at.place, name, 1) }));
    const answer = within(await screen.findByRole('dialog', { name }));
    await user.click(answer.getByRole('button', { name: 'Not available' }));
    await waitFor(async () => expect((await gmAsks(s.ctx, m))![0]!.state).toBe('notAvailable'));
    await waitFor(() => expect(within(page()!).queryByText(/ asks at /)).toBeNull());
  });

  // Purpose (the last review, 17): the setting could not be read: the tap says so, and Try again opens the answer.
  it('says that the setting could not be read, and opens the answer after Try again', async () => {
    const m = await toAsk(s.ctx);
    await askLine(s.ctx, m, MAP);
    const { at, name } = (await gmAsks(s.ctx, m))![0]!;
    const { db: standIn } = await s.signIn('gm');
    forgetCampaignSetting();
    let fails = true;
    const rpc = standIn.rpc.bind(standIn) as (name: string, args?: unknown) => unknown;
    const none = Object.assign(Promise.resolve({ data: null, error: { message: 'refused' }, status: 400 }), { abortSignal: () => none });
    Object.assign(standIn, { rpc: (name: string, args?: unknown) => (fails && name === 'campaign_rules' ? none : rpc(name, args)) });
    const user = userEvent.setup();
    render(<Root db={standIn} />);
    await user.click(await screen.findByRole('button', { name: /The Reedmouth Delve/ }));
    await user.click(await screen.findByRole('button', { name: ANSWER_WORDS.asksFor(m.h.wren.name, at.place, name, 1) }));
    const waits = within(await screen.findByRole('dialog', { name }));
    expect(await waits.findByText('Couldn’t read the setting. Check your connection and try again.')).toBeTruthy();
    fails = false;
    await user.click(waits.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Not available' })).toBeTruthy();
  });

  // Purpose: an ask in the player's own words is quoted; ✕ puts the tile away, and the ask stays open.
  it('quotes the player’s own words, and ✕ leaves the ask open', async () => {
    const m = await toAsk(s.ctx);
    await askWords(s.ctx, m, 'A poem for my sister');
    const user = await open('gm');
    const line = await within(page()!).findByRole('button', { name: new RegExp(`^${m.h.wren.name} asks at .*A poem for my sister`) });
    await user.click(within(line.parentElement!).getByRole('button', { name: /^Close: / }));
    await waitFor(() => expect(within(page()!).queryByText(/ asks at /)).toBeNull());
    expect((await gmAsks(s.ctx, m))![0]!.state).toBe('waiting');
  });
});
