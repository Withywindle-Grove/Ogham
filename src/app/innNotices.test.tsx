// @vitest-environment jsdom
// What waits about a room or a day of living in a town (#2271, #2272, #2275; docs/specs/town.md, TWN11, TWN12, L9;
// pictures M94 to M96 and M144), drawn over the scenarios' own town on the stand-in. Invented names only. In plain words:
//   * L9: another player's screen, and the screen of one who shares the room, hold nothing of what is due or asked;
//   * the player and the GM each have a tile, and a tap opens the pop-up; the sum stands in the button alone;
//   * paying, giving up and keeping a room each happen once, say so with Undo, and take the notice away;
//   * the first answer counts: a later one takes nothing and draws what stands now;
//   * too little coin and no connection say so, and take nothing.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addCoin } from '../modules/inventory/purse.ts';
import { carrierOf, coinsOf } from '../testing/scenarios/buying.ts';
import { clockTo, dawn, giveUp, notices, paidDue } from '../testing/scenarios/dawns.ts';
import { go } from '../testing/scenarios/inTown.ts';
import { ask, type Inns, REST, shareWith, taken, type Way } from '../testing/scenarios/inns.ts';
import { allLeave, answered, asked, comeBack } from '../testing/scenarios/leavings.ts';
import { atHome, ATTIC, COMMON, daysDue, lives, SILK } from '../testing/scenarios/living.ts';
import type { Who } from '../testing/scenarios/scenario.ts';
import { standInWorld, type StandInWorld } from '../testing/standInWorld.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { GmNoticesProvider, GmNoticeTiles } from './gmNotices.tsx';
import { GmInnNotices, PlayersInnNotices } from './InnNotices.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let s: StandInWorld;
let m: Inns;

beforeEach(() => {
  forgetCampaignSetting();
  localStorage.clear();
  s = standInWorld();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const WREN = 'Wren of the Lantern Wardens';
/** That person's page, with the notices alone. `asPlayer`: the GM's view as that player. */
async function open(who: Who, asPlayer?: Who) {
  const { db, user } = await s.signIn(who);
  const props = { db, user, campaignId: m.h.campaign.id, active: true };
  const asGm = who === 'gm' && !asPlayer;
  const drawn = render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={m.h.campaign.id}>
        <main>
          {asGm ? (
            <GmNoticesProvider>
              <GmInnNotices {...props} />
              <GmNoticeTiles />
            </GmNoticesProvider>
          ) : (
            <PlayersInnNotices {...props} {...(asPlayer ? { asPlayer: s.ctx.who(asPlayer).userId } : {})} />
          )}
        </main>
      </CampaignLog>
    </ToastHost>,
  );
  const asks = vi.spyOn(db, 'rpc');
  return { user: userEvent.setup({ delay: null }), html: () => drawn.container.innerHTML, asks };
}
const tile = (words: string) => screen.findByRole('button', { name: words });
const popUp = (title: string) => screen.findByRole('dialog', { name: title });
/** Every read is in. */
const settled = () => act(async () => void (await new Promise((done) => setTimeout(done, 30))));

/** The GM gives Wren nine herons, after the dawn that found too little coin. */
const nineMore = () => s.ctx.as('gm', addCoin, { to: carrierOf(m.h.wren), coins: { heron: 9 } });

/** Wren has the attic, 3 herons a night, with this many herons; `share`: Ash shares it. */
async function withRoom(herons: number, { way = { pay: 'byDay' } as Way, share = false, on = false, room = ATTIC } = {}) {
  m = await atHome(s.ctx, { coins: { heron: herons }, on });
  const id = await taken(s.ctx, 'playerA', await ask(s.ctx, m, room), way);
  if (share) {
    await go(s.ctx, 'playerB', m, [m.h.ash], REST);
    await shareWith(s.ctx, 'playerA', m.h.wren, id, [m.h.ash]);
  }
  return id;
}

describe('what another player reads (L9)', () => {
  // Purpose: a night not paid, a day not paid and a room left behind are on no screen of another player, nor of the one
  // who shares the room: their page is the same, mark for mark, as when nothing waits.
  it('shows nothing of what waits for another, also to the one who shares the room', async () => {
    const pages: string[] = [];
    const page = async () => {
      const { html } = await open('playerB');
      await settled();
      expect(screen.queryAllByRole('button')).toEqual([]);
      pages.push(html());
      cleanup();
    };
    await withRoom(100, { share: true });
    await page();
    await withRoom(1, { share: true });
    await clockTo(s.ctx, m, dawn(1));
    await page();
    m = await atHome(s.ctx, { coins: { heron: 1 } });
    await lives(s.ctx, m, COMMON);
    await clockTo(s.ctx, m, dawn(1));
    expect(await daysDue(s.ctx, 'playerA', m)).toHaveLength(1);
    await page();
    await withRoom(100, { share: true });
    await allLeave(s.ctx, m);
    expect(await asked(s.ctx, 'playerA', m)).toHaveLength(1);
    await page();
    expect(new Set(pages).size).toBe(1);
  });

  // Purpose: the GM's view as a player shows that player's notices alone.
  it('shows the GM who looks as another player nothing, and as the player their own', async () => {
    await withRoom(1);
    await clockTo(s.ctx, m, dawn(1));
    await open('gm', 'playerB');
    await settled();
    expect(screen.queryAllByRole('button')).toEqual([]);
    cleanup();
    await open('gm', 'playerA');
    expect(await tile(`${WREN}’ room is not paid.`)).toBeTruthy();
  });
});

describe('a night not paid (M96)', () => {
  const due = async () => {
    const id = await withRoom(1);
    await clockTo(s.ctx, m, dawn(1));
    await nineMore();
    return id;
  };

  // Purpose: the sum stands in the button and nowhere else; a tap pays once, and Undo brings the notice back.
  it('is paid by the player at one tap, and undone', async () => {
    await due();
    const { user, asks } = await open('playerA');
    await user.click(await tile(`${WREN}’ room is not paid.`));
    const dialog = await popUp(`${WREN}’ room`);
    expect(within(dialog).getByText('Not paid')).toBeTruthy();
    expect(within(dialog).getByText('Pay by nightfall, or find another place to sleep.')).toBeTruthy();
    expect(dialog.textContent.match(/herons/g)).toHaveLength(1);
    await user.dblClick(within(dialog).getByRole('button', { name: 'Pay a night in The attic, 3 herons' }));
    expect(await screen.findByText(`${WREN} paid 3 herons for a night in The attic.`)).toBeTruthy();
    expect(asks.mock.calls.filter(([name]) => (name as string) === 'pay_town_night')).toHaveLength(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(screen.queryByRole('button', { name: /is not paid/ })).toBeNull());
    expect(await coinsOf(s.ctx, m.h.wren)).toEqual({ heron: 7 });
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await tile(`${WREN}’ room is not paid.`)).toBeTruthy();
  });

  // Purpose: the GM's notice opens the same pop-up, says whose it is, and gives the room up with no coin.
  it('is given up by the GM, with no coin', async () => {
    const id = await due();
    const { user } = await open('gm');
    await user.click(await tile(`${WREN}’ room is not paid.`));
    const dialog = await popUp(`${WREN}’ room`);
    expect(within(dialog).getByText(`${WREN} has not paid.`)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Give up the room' }));
    expect(await screen.findByText(`${WREN} gave up The attic.`)).toBeTruthy();
    expect((await s.ctx.stored('town_rooms', { id }))[0]!.ended_by).toBe('unpaid');
    expect(await coinsOf(s.ctx, m.h.wren)).toEqual({ heron: 10 });
  });

  // Purpose (twn-76): two answers at one time: the second takes nothing, says so, and offers nothing more.
  it('takes nothing when the other answered first', async () => {
    const id = await due();
    const { user } = await open('playerA');
    await user.click(await tile(`${WREN}’ room is not paid.`));
    const dialog = await popUp(`${WREN}’ room`);
    const { user: me } = await s.signIn('gm');
    expect(me).toBeTruthy();
    expect(await giveUp(s.ctx, 'gm', id, m.h.wren)).toBeNull();
    await s.signIn('playerA');
    await user.click(within(dialog).getByRole('button', { name: /^Pay a night/ }));
    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    await waitFor(() => expect(within(dialog).queryByRole('button', { name: /^Pay|^Give/ })).toBeNull());
    expect(await coinsOf(s.ctx, m.h.wren)).toEqual({ heron: 10 });
  });

  // Purpose: too little coin: the button is no dead one, the reason stands over it, and the notice stays.
  it('says what is missing with too little coin', async () => {
    await withRoom(1);
    await clockTo(s.ctx, m, dawn(1));
    const { user } = await open('playerA');
    await user.click(await tile(`${WREN}’ room is not paid.`));
    const dialog = await popUp(`${WREN}’ room`);
    await user.click(within(dialog).getByRole('button', { name: /^Pay a night/ }));
    expect((await within(dialog).findByRole('alert')).textContent).toMatch(/2 herons/);
    expect(within(dialog).getByRole('button', { name: /^Pay a night/ })).toBeTruthy();
    expect(await coinsOf(s.ctx, m.h.wren)).toEqual({ heron: 1 });
  });

  // Purpose: with no connection nothing is sent, and the button says why.
  it('sends nothing offline', async () => {
    await due();
    const { user, asks } = await open('playerA');
    await user.click(await tile(`${WREN}’ room is not paid.`));
    asks.mockClear();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await user.click(await screen.findByRole('button', { name: 'Give up the room' }));
    expect(await screen.findByText('You’re offline. Answer when you’re back.')).toBeTruthy();
    expect(asks.mock.calls).toEqual([]);
  });
});

describe('a day of living not paid', () => {
  // Purpose (twn-64): the day has its own words and its sum in the button; only a room that goes with it is spoken of.
  it.each([
    [false, 'Pay by nightfall.'],
    [true, 'Pay by nightfall, or find another place to sleep.'],
  ])('is paid by its player (a free room with it: %s)', async (room, says) => {
    m = await atHome(s.ctx, { coins: { heron: 1 } });
    await lives(s.ctx, m, COMMON);
    if (room) await taken(s.ctx, 'playerA', await ask(s.ctx, m, ATTIC));
    await clockTo(s.ctx, m, dawn(1));
    await nineMore();
    const { user } = await open('playerA');
    await user.click(await tile(`${WREN}’ lifestyle is not paid.`));
    const dialog = await popUp(`${WREN}’ lifestyle`);
    expect(within(dialog).getByText(says)).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Give up the room' })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Pay a day of living, Common, 2 herons' }));
    expect(await screen.findByText(`${WREN} paid 2 herons for a day: Common.`)).toBeTruthy();
    expect(await daysDue(s.ctx, 'playerA', m)).toEqual([]);
  });
});

describe('a room left behind (M94, M95, M144)', () => {
  // Purpose: the nights with − and +, the sum of them in the button; the answer pays at once, and Undo asks again.
  it('is kept for some nights by its player, and undone', async () => {
    await withRoom(100);
    await allLeave(s.ctx, m);
    const { user } = await open('playerA');
    await user.click(await tile(`Does ${WREN} keep the room?`));
    const dialog = await popUp(`${WREN}’ room`);
    expect(within(dialog).queryByText(/has not answered/)).toBeNull();
    for (let n = 1; n < 6; n++) await user.click(within(dialog).getByRole('button', { name: /^More/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Keep the room for 6 nights, 18 herons' }));
    expect(await screen.findByText(`${WREN} paid 18 herons and keeps The attic for 6 nights.`)).toBeTruthy();
    expect(await coinsOf(s.ctx, m.h.wren)).toEqual({ heron: 82 });
    await waitFor(() => expect(screen.queryByRole('button', { name: /keep the room/ })).toBeNull());
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await tile(`Does ${WREN} keep the room?`)).toBeTruthy();
    expect(await coinsOf(s.ctx, m.h.wren)).toEqual({ heron: 100 });
  });

  // Purpose (twn-70): the GM reads the player's own pop-up with who has not answered, and may answer for them.
  it('is given up by the GM, who reads who has not answered', async () => {
    await withRoom(100);
    await allLeave(s.ctx, m);
    const { user } = await open('gm');
    await user.click(await tile(`Does ${WREN} keep the room?`));
    const dialog = await popUp(`${WREN}’ room`);
    expect(within(dialog).getByText(`${WREN} has not answered.`)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Give up the room' }));
    expect(await screen.findByText(`${WREN} gave up The attic.`)).toBeTruthy();
    expect(await asked(s.ctx, 'gm', m)).toEqual([]);
    expect(await coinsOf(s.ctx, m.h.wren)).toEqual({ heron: 100 });
  });

  // Purpose: nights that are over since the start are the least to pay for, and − at that limit says why.
  it('never offers fewer nights than are over', async () => {
    await withRoom(100);
    await allLeave(s.ctx, m);
    await clockTo(s.ctx, m, dawn(3));
    const [question] = await asked(s.ctx, 'playerA', m);
    expect(question).toEqual(['The attic', 'byDay', { heron: 3 }, 3]);
    const { user } = await open('playerA');
    await user.click(await tile(`Does ${WREN} keep the room?`));
    expect(await screen.findByRole('button', { name: 'Keep the room for 4 nights, 12 herons' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^Less/ }));
    expect(await screen.findByText('3 nights are over since the start.')).toBeTruthy();
  });

  // Purpose: back in the town with a night due and the question still open, the room has one notice, the question: until it
  // is answered no dusk ends the room, so "Pay by nightfall" would be false. Answered, the night asks.
  it('asks about one room once, the question first', async () => {
    await withRoom(2);
    await clockTo(s.ctx, m, dawn(1));
    await allLeave(s.ctx, m);
    await comeBack(s.ctx, m);
    expect([(await notices(s.ctx, 'playerA', m)).length, (await asked(s.ctx, 'playerA', m)).length]).toEqual([1, 1]);
    await open('playerA');
    await tile(`Does ${WREN} keep the room?`);
    expect(screen.queryByRole('button', { name: `${WREN}’ room is not paid.` })).toBeNull();
  });

  // Purpose: the GM who pays for a character with too little coin reads who needs more, not "You".
  it('tells the GM who needs more coins', async () => {
    await withRoom(3);
    await allLeave(s.ctx, m);
    const { user } = await open('gm');
    await user.click(await tile(`Does ${WREN} keep the room?`));
    await user.click(await screen.findByRole('button', { name: /^More/ }));
    await user.click(await screen.findByRole('button', { name: /^Keep the room for/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(new RegExp(`^${WREN} needs \\d+ herons? more\\.$`));
  });

  // Purpose (M95): a room paid afterwards has one button, the sum of the nights slept; it can't be kept or given up.
  it('is paid when it is paid afterwards', async () => {
    await withRoom(100, { way: { pay: 'afterwards' } });
    await clockTo(s.ctx, m, dawn(2));
    await allLeave(s.ctx, m);
    const { user } = await open('playerA');
    await user.click(await tile(`${WREN}’ room is not paid.`));
    const dialog = await popUp(`${WREN}’ room`);
    expect(within(dialog).getByText('2 nights')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: /Give up|More/ })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Pay 2 nights in The attic, 6 herons' }));
    expect(await screen.findByText(`${WREN} paid 6 herons for 2 nights in The attic.`)).toBeTruthy();
  });

  // Purpose (twn-48): the player's answer after the GM's changes nothing and says that it was settled.
  it('changes nothing after the first answer', async () => {
    await withRoom(100);
    await allLeave(s.ctx, m);
    const { user } = await open('playerA');
    await user.click(await tile(`Does ${WREN} keep the room?`));
    const dialog = await popUp(`${WREN}’ room`);
    await answered(s.ctx, 'gm', m, 2);
    await s.signIn('playerA');
    await user.click(within(dialog).getByRole('button', { name: 'Give up the room' }));
    expect((await within(dialog).findByRole('alert')).textContent).toMatch(/settled already/);
    await waitFor(() => expect(within(dialog).queryByRole('button', { name: 'Give up the room' })).toBeNull());
    expect(await coinsOf(s.ctx, m.h.wren)).toEqual({ heron: 94 });
  });
});

// The helpers' own worlds stay honest: a payment through the command takes the notice away as the button does.
it('has no notice once the night is paid elsewhere', async () => {
  await withRoom(4, { room: SILK });
  await clockTo(s.ctx, m, dawn(1));
  await nineMore();
  await paidDue(s.ctx, 'playerA', m, { heron: 5 });
  await open('playerA');
  await settled();
  expect(screen.queryAllByRole('button')).toEqual([]);
});
