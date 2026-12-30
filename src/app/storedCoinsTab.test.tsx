// @vitest-environment jsdom
// Stored coins on the screen (#2268; docs/specs/town.md, TWN10, L9; M80, M135, M136, M142), on the stand-in database, in the
// invented town of scenarios/storing.ts: noon of day 3, Wren has 100 herons, and a fee of 10% stands for a month. In plain
// words:
//   * another player's pop-up, log and notices hold nothing of what Wren stores or asks for (L9);
//   * the tabs stand only where coins are both changed and stored;
//   * Deposit and Withdraw change the rows in place, and Back brings them again; more than there is moves nothing;
//   * with no fee due the coins move at the tap, with Undo; with one the GM is asked, and Waiting stands there with Cancel;
//   * the GM's notice opens the pop-up; the fee stops at 0 and at the coins' worth; Confirm moves the coins, with Undo;
//   * a request that ended meanwhile, and a setting that stores no coins now, have one line and move nothing.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadPlayers } from '../core/gmCampaign.ts';
import type { Who } from '../testing/permissionCases.ts';
import { buyerOf } from '../testing/scenarios/buying.ts';
import { changing, VAULT, type Changing } from '../testing/scenarios/changing.ts';
import { ask, cancel, done, give, morning, noon, refTo, store, storing, TENTH, these, time, WREN } from '../testing/scenarios/storing.ts';
import { standInScenario } from '../testing/standInScenario.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog, LogSheet } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { GmNoticesProvider, GmNoticeTiles } from './gmNotices.tsx';
import { GmStoredCoins, GmStoredCoinsPopUp } from './GmStoredCoins.tsx';
import { MoneyChangerPopUp } from './MoneyChangerPopUp.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

type At = { s: ReturnType<typeof standInScenario>; m: Changing };
const onClose = vi.fn();
const RULES = [{ downtime: { storedPlaces: [VAULT] } }];

/** The town of storing.ts, whose setting also changes coins. */
async function both({ ctx }: At['s']): Promise<Changing> {
  const m = await changing(ctx, { coinChanging: true, storedPlaces: [TENTH], coins: { heron: 100 } });
  await time(ctx, m, noon(0));
  return m;
}
async function town(make: (s: At['s']) => Promise<Changing> = both): Promise<At> {
  const s = standInScenario();
  return { s, m: await make(s) };
}
async function openPlayer({ s, m }: At, who: 'playerA' | 'playerB' = 'playerA') {
  const { db, user } = await s.deviceOf(who);
  render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={m.h.campaign.id}>
        <MoneyChangerPopUp db={db} user={user} who={buyerOf(who === 'playerA' ? m.h.wren : m.h.ash)} changerKey={m.scales.shop} name="The Heron Scales" onClose={onClose} />
      </CampaignLog>
    </ToastHost>,
  );
  const dialog = await screen.findByRole('dialog', { name: 'The Heron Scales' });
  await waitFor(() => expect(dialog.querySelector('.skeleton')).toBeNull());
  return dialog;
}
async function openGm({ s, m }: At, who: Who = 'gm', rulesSets: Record<string, unknown>[] = RULES) {
  const players = (await loadPlayers((await s.deviceOf('gm')).db, m.h.campaign.id))!;
  const { db, user } = await s.deviceOf(who);
  return render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={m.h.campaign.id}>
        <GmNoticesProvider>
          <GmStoredCoins db={db} user={user} campaignId={m.h.campaign.id} active players={players} rulesSets={rulesSets} />
          <GmNoticeTiles />
        </GmNoticesProvider>
      </CampaignLog>
    </ToastHost>,
  );
}
/** What someone does on another device, while `back` stays signed in here. */
async function elsewhere({ s }: At, back: Who, what: () => Promise<unknown>) {
  await act(async () => {
    await what();
    await s.deviceOf(back);
  });
}
const rows = (dialog: HTMLElement) => [...dialog.querySelectorAll('.money-changer__row')].map((row) => [...row.children].map((part) => part.textContent).join(': '));
const reads = (dialog: HTMLElement, words: string) => waitFor(() => expect(dialog.textContent).toContain(words));
const tap = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }));
const howMany = (word: string) => screen.findByRole<HTMLInputElement>('textbox', { name: `${word}: how many` });
async function type(field: HTMLInputElement, words: string) {
  await userEvent.clear(field);
  await userEvent.type(field, words);
}
const herons = async ({ s, m }: At) => ((await s.ctx.stored('purses', { actor_id: m.h.wren.id }))[0]!.coins as Record<string, number>).heron ?? 0;
const NOTICE = `${WREN} takes out stored coins.`;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  onClose.mockReset();
  forgetCampaignSetting();
});

describe('what another player learns of it', () => {
  // Purpose (L9): with Wren's coins stored and a request waiting, Player B's pop-up, log and notices hold nothing of it.
  it('is nothing: not the coins, not the request, not a line of the log, not a notice', async () => {
    const at = await town();
    await done(at.s.ctx, store(at.s.ctx, 'playerA', these(at.m, 40)));
    await done(at.s.ctx, ask(at.s.ctx, 'playerA', at.m, these(at.m, 40)));
    const dialog = await openPlayer(at, 'playerB');
    await tap('Stored coins');
    await reads(dialog, 'No coins stored.');
    expect(dialog.textContent).not.toMatch(/40|Wren|Waiting/);
    expect(screen.queryByRole('button', { name: 'Withdraw' })).toBeNull();
    cleanup();

    const { db, user } = await at.s.deviceOf('playerB');
    render(
      <ToastHost>
        <CampaignLog db={db} user={user} campaignId={at.m.h.campaign.id}>
          <LogSheet onClose={onClose} />
        </CampaignLog>
      </ToastHost>,
    );
    const log = await screen.findByRole('dialog');
    await waitFor(() => expect(log.querySelector('.skeleton')).toBeNull());
    expect(log.textContent).not.toMatch(/stored|the store/);
    cleanup();

    await openGm(at, 'playerB');
    await act(async () => void (await new Promise((next) => setTimeout(next, 20))));
    expect(screen.queryByText(NOTICE)).toBeNull();
  });
});

describe('the tabs', () => {
  // Purpose: Change coins and Stored coins stand together only where the setting has both; with one, no tabs.
  it('stand only where coins are changed and stored', async () => {
    await openPlayer(await town());
    expect(within(screen.getByRole('group', { name: 'Money changer' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Change coins', 'Stored coins']);
    cleanup();
    forgetCampaignSetting();
    const stores = await openPlayer(await town((s) => storing(s.ctx)));
    expect(screen.queryByRole('group', { name: 'Money changer' })).toBeNull();
    expect(stores.textContent).toContain('No coins stored.');
    cleanup();
    forgetCampaignSetting();
    await openPlayer(await town((s) => changing(s.ctx)));
    expect(screen.queryByRole('group', { name: 'Money changer' })).toBeNull();
    expect(await howMany('Change')).toBeTruthy();
  });
});

describe('a player’s stored coins', () => {
  // Purpose: a deposit starts at 0 and shows what is stored after; it moves at the tap, and its Undo brings it back.
  it('takes a deposit, and Undo gives it back', async () => {
    const at = await town();
    const dialog = await openPlayer(at);
    await tap('Stored coins');
    await tap('Deposit');
    expect((await howMany('Deposit')).value).toBe('0');
    await type(await howMany('Deposit'), '40');
    expect(rows(dialog)).toEqual(['Stored now: 0 herons', 'Stored after: 40 herons']);
    await tap('Deposit');
    await reads(dialog, 'Purse: 60 herons');
    expect(rows(dialog)).toEqual(['Stored: 40 herons', 'Since: Day 3', 'The fee to take them out now, 10%: 4 herons', 'No fee from: Day 33']);
    await tap(/Undo/);
    await reads(dialog, 'No coins stored.');
    expect(await herons(at)).toBe(100);
  });

  // Purpose: more than the purse, or the store, holds moves nothing, and the button says how much there is; Back brings the rows.
  it('moves nothing for more than there is', async () => {
    const at = await town();
    await done(at.s.ctx, store(at.s.ctx, 'playerA', these(at.m, 40)));
    const dialog = await openPlayer(at);
    await tap('Stored coins');
    await tap('Deposit');
    await type(await howMany('Deposit'), '61');
    await tap('Deposit');
    expect(await screen.findByText('You have 60 herons.')).toBeTruthy();
    await userEvent.keyboard('{Escape}');
    await tap('Back');
    await reads(dialog, 'Since');
    await tap('Withdraw');
    expect((await howMany('Withdraw')).value).toBe('40');
    await type(await howMany('Withdraw'), '41');
    await tap('Withdraw');
    expect(await screen.findByText('You have 40 herons stored.')).toBeTruthy();
    expect(await herons(at)).toBe(60);
  });

  // Purpose (twn-77): past the free day no fee stands anywhere, and the coins move at the tap, with Undo.
  it('come out at the tap when no fee is due', async () => {
    const at = await town();
    await done(at.s.ctx, store(at.s.ctx, 'playerA', these(at.m, 40)));
    await time(at.s.ctx, at.m, morning(30));
    const dialog = await openPlayer(at);
    await tap('Stored coins');
    expect(rows(dialog)).toEqual(['Stored: 40 herons', 'Since: Day 3']);
    await tap('Withdraw');
    expect(rows(dialog)).toEqual(['Stored now: 40 herons', 'You get: 40 herons']);
    await tap('Withdraw');
    await reads(dialog, 'Purse: 100 herons');
    await tap(/Undo/);
    await reads(dialog, 'Purse: 60 herons');
  });

  // Purpose (twn-42): each deposit has its own day, and the fee is on the coins that are not free yet.
  it('show the first day and the last free day of two deposits', async () => {
    const at = await town();
    await done(at.s.ctx, store(at.s.ctx, 'playerA', these(at.m, 40)));
    await time(at.s.ctx, at.m, noon(30));
    await done(at.s.ctx, store(at.s.ctx, 'playerA', these(at.m, 20)));
    const dialog = await openPlayer(at);
    await tap('Stored coins');
    expect(rows(dialog)).toEqual(['Stored: 60 herons', 'Since: Day 3', 'The fee to take them out now, 10%: 2 herons', 'No fee from: Day 63']);
  });

  // Purpose (twn-49, twn-68): with a fee the GM is asked and no coin moves; Waiting stands with Cancel, on opening again too;
  // Cancel brings the rows back, and its Undo the request.
  it('wait for the GM while a fee is due, until Cancel', async () => {
    const at = await town();
    await done(at.s.ctx, store(at.s.ctx, 'playerA', these(at.m, 40)));
    const dialog = await openPlayer(at);
    await tap('Stored coins');
    await tap('Withdraw');
    expect(rows(dialog)).toEqual(['Stored now: 40 herons', 'The fee, 10%: 4 herons', 'You get: 36 herons']);
    await tap('Withdraw');
    await reads(dialog, 'Waiting for the GM');
    expect(rows(dialog)).toEqual(['You take out: 40 herons', 'The fee, 10%: 4 herons', 'You get: 36 herons']);
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(await herons(at)).toBe(60);
    await tap('Cancel');
    await reads(dialog, 'Since');
    await tap(/Undo/);
    await reads(dialog, 'Waiting for the GM');
  });

  // Purpose: the GM's Confirm on another device ends the wait here, with the coins in the purse.
  it('stop waiting when the GM confirms', async () => {
    const at = await town();
    await done(at.s.ctx, store(at.s.ctx, 'playerA', these(at.m, 40)));
    const id = await done(at.s.ctx, ask(at.s.ctx, 'playerA', at.m, these(at.m, 40)));
    const dialog = await openPlayer(at);
    await tap('Stored coins');
    await reads(dialog, 'Waiting for the GM');
    await elsewhere(at, 'playerA', () => done(at.s.ctx, give(at.s.ctx, at.m, id, { heron: 4 })));
    await reads(dialog, 'Purse: 96 herons');
    expect(dialog.textContent).toContain('No coins stored.');
  });
});

describe('the GM’s notice and pop-up', () => {
  const asked = async () => {
    const at = await town();
    await done(at.s.ctx, store(at.s.ctx, 'playerA', these(at.m, 40)));
    return { ...at, id: await done(at.s.ctx, ask(at.s.ctx, 'playerA', at.m, these(at.m, 40))) };
  };
  const opened = async () => {
    await tap(NOTICE);
    const dialog = await screen.findByRole('dialog', { name: 'Stored coins' });
    await reads(dialog, 'gets');
    return dialog;
  };

  // Purpose (M142): the notice opens the coins with the app's fee; Confirm moves them once, the notice goes, and Undo asks again.
  it('confirms the coins with the app’s fee, and Undo brings the request back', async () => {
    const at = await asked();
    await openGm(at);
    const dialog = await opened();
    expect(dialog.textContent).toContain(`${WREN} takes out 40 herons.`);
    expect(dialog.textContent).toContain('The fee, 10%');
    expect(rows(dialog)).toEqual([`${WREN} gets: 36 herons`]);
    await tap('Confirm');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await herons(at)).toBe(96);
    await waitFor(() => expect(screen.queryByRole('button', { name: NOTICE })).toBeNull());
    await tap(/Undo/);
    await screen.findByRole('button', { name: NOTICE });
    expect(await herons(at)).toBe(60);
  });

  // Purpose (twn-68): the GM changes the fee, from 0 to what the coins are worth and no further; each limit says so.
  it('takes the fee that the GM sets, within its limits', async () => {
    const at = await asked();
    await openGm(at);
    const dialog = await opened();
    for (let n = 0; n < 4; n += 1) await tap('Less the fee');
    expect(rows(dialog)).toEqual([`${WREN} gets: 40 herons`]);
    await tap('Less the fee');
    expect(await screen.findByText('0 at least.')).toBeTruthy();
    await userEvent.keyboard('{Escape}');
    for (let n = 0; n < 40; n += 1) await tap('More the fee');
    expect(rows(dialog)).toEqual([`${WREN} gets: 0 herons`]);
    await tap('More the fee');
    expect(await screen.findByText('40 herons at most.')).toBeTruthy();
    await userEvent.keyboard('{Escape}');
    for (let n = 0; n < 38; n += 1) await tap('Less the fee');
    await tap('Confirm');
    await waitFor(async () => expect(await herons(at)).toBe(98));
  });

  // Purpose: the GM's Cancel moves nothing, ends the request and closes the pop-up.
  it('cancels the request', async () => {
    const at = await asked();
    await openGm(at);
    await opened();
    await tap('Cancel');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(screen.queryByRole('button', { name: NOTICE })).toBeNull());
    expect(await herons(at)).toBe(60);
  });

  // Purpose: a request that comes while the page is open brings its notice, and one taken back meanwhile leaves one line.
  it('hears a request come, and one that ends while the pop-up is open', async () => {
    const at = await town();
    await done(at.s.ctx, store(at.s.ctx, 'playerA', these(at.m, 40)));
    await openGm(at);
    let id = '';
    await elsewhere(at, 'gm', async () => (id = await done(at.s.ctx, ask(at.s.ctx, 'playerA', at.m, these(at.m, 40)))));
    const dialog = await opened();
    await elsewhere(at, 'gm', () => cancel(at.s.ctx, 'playerA', at.m, id));
    await reads(dialog, 'This no longer waits for you.');
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
  });

  // Purpose: a setting that stores no coins costs the GM's Scene no read.
  it('reads nothing where the setting stores no coins', async () => {
    const at = await asked();
    await openGm(at, 'gm', [{}]);
    await act(async () => void (await new Promise((next) => setTimeout(next, 20))));
    expect(screen.queryByRole('button', { name: NOTICE })).toBeNull();
  });

  // Purpose (point 6): once the pack dropped its stored place the coins stay, and the pop-up says that nobody can move them.
  it('says that the coins stay when the setting stores no coins any more', async () => {
    const at = await asked();
    await at.s.dropStoredPlaces();
    const { db, user } = await at.s.deviceOf('gm');
    const character = { id: at.m.h.wren.id, campaignId: at.m.h.campaign.id, ownerUserId: at.m.h.wren.ownerId!, name: WREN, portraitAssetId: null };
    render(
      <ToastHost>
        <GmStoredCoinsPopUp db={db} user={user} character={character} requestId={refTo(at.m, at.id).id} onClose={onClose} />
      </ToastHost>,
    );
    const dialog = await screen.findByRole('dialog', { name: 'Stored coins' });
    await reads(dialog, 'They stay where they are, and nobody can move them.');
    expect(within(dialog).queryByRole('button', { name: 'Confirm' })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeTruthy();
  });
});
