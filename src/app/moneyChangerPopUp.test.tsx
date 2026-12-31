// @vitest-environment jsdom
// The money changer's pop-ups for changing coins (#2266; docs/specs/town.md, TWN10; M79, M141), on the stand-in database,
// in the invented town of scenarios/changing.ts: a crown is 10 herons, a heron 10 bits. In plain words:
//   * a player reads what goes, the fee and what comes before the tap; what does not divide comes in smaller coins;
//   * the tap changes the coins once, the toast has Undo, and Undo puts them back;
//   * no fee: no line for it; another fee by the time of the tap: nothing moves, and the lines show the new one;
//   * a tap that can't be done says why and sends nothing: no number, more than the purse has, less than one coin, offline;
//   * where coins can't be changed there is nothing to tap; a read that failed says so, with Try again;
//   * the GM's fee: a whole percentage from 0; − stops at 0 and says why; the pack's own fee has no − and +.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { changing, fee, SCALES, VAULT, type Changing, type Setting } from '../testing/scenarios/changing.ts';
import { buyerOf } from '../testing/scenarios/buying.ts';
import { standInScenario } from '../testing/standInScenario.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { GmMoneyChangerPopUp } from './GmMoneyChangerPopUp.tsx';
import { MoneyChangerPopUp } from './MoneyChangerPopUp.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

type Side = ReturnType<typeof standInScenario>;
type At = { s: Side; m: Changing };
const onClose = vi.fn();

async function town(setting?: Setting): Promise<At> {
  const s = standInScenario();
  return { s, m: await changing(s.ctx, setting) };
}
const opened = () => screen.findByRole('dialog', { name: 'The Heron Scales' });
async function openPlayer({ s, m }: At) {
  const { db, user } = await s.deviceOf('playerA');
  render(
    <ToastHost>
      <MoneyChangerPopUp db={db} user={user} who={buyerOf(m.h.wren)} changerKey={m.scales.shop} name="The Heron Scales" onClose={onClose} />
    </ToastHost>,
  );
  return opened();
}
async function openGm({ s, m }: At) {
  const { db, user } = await s.deviceOf('gm');
  render(
    <ToastHost>
      <GmMoneyChangerPopUp db={db} user={user} at={m.scales} name="The Heron Scales" onClose={onClose} />
    </ToastHost>,
  );
  return opened();
}
const rows = (dialog: HTMLElement) => [...dialog.querySelectorAll('.money-changer__row')].map((row) => [...row.children].map((part) => part.textContent).join(': '));
const reads = (dialog: HTMLElement, words: string) => waitFor(() => expect(dialog.textContent).toContain(words));
const purse = async ({ s, m }: At) => (await s.ctx.stored('purses', { actor_id: m.h.wren.id }))[0]!.coins;
const howMany = () => screen.findByRole<HTMLInputElement>('textbox', { name: 'Change: how many' });
const feeField = () => screen.findByRole<HTMLInputElement>('textbox', { name: 'Fee to change coins, in percent' });
async function type(field: HTMLInputElement, words: string) {
  await userEvent.clear(field);
  if (words) await userEvent.type(field, words);
}
const tap = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }));
const CHANGE = /^Change coins/;
const online = (is: boolean) => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(is);
  act(() => void window.dispatchEvent(new Event(is ? 'online' : 'offline')));
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  onClose.mockReset();
  forgetCampaignSetting();
});

describe('a player changes coins', () => {
  // Purpose: the fee and the rest in smaller coins are read before the tap; one tap changes them, and Undo puts them back.
  it('shows the sum, changes the coins, and Undo puts them back', async () => {
    const at = await town();
    await fee(at.s.ctx, at.m, 3);
    const dialog = await openPlayer(at);
    await type(await howMany(), '1,000');
    await userEvent.click(within(screen.getByRole('group', { name: 'Into which coin' })).getByRole('button', { name: 'crowns' }));
    expect(rows(dialog)).toEqual(['You give: 1,000 bits', 'The fee, 3%: 3 herons', 'You get: 9 crowns, 7 herons']);
    await reads(dialog, 'Purse: 5 herons, 1,234 bits');
    await tap(CHANGE);
    await reads(dialog, 'Purse: 9 crowns, 12 herons, 234 bits');
    expect((await howMany()).value).toBe('0');
    await tap(/Undo/);
    await reads(dialog, 'Purse: 5 herons, 1,234 bits');
    expect(await purse(at)).toMatchObject({ bit: 1234, heron: 5 });
  });

  // Purpose: two quick taps are one change.
  it('changes once for a double tap', async () => {
    const at = await town();
    const dialog = await openPlayer(at);
    await type(await howMany(), '100');
    const button = screen.getByRole('button', { name: CHANGE });
    act(() => {
      button.click();
      button.click();
    });
    await reads(dialog, '1,134 bits');
    expect(await purse(at)).toMatchObject({ bit: 1134, heron: 15 });
  });

  // Purpose: with no fee there is no line for one, and the first coin is the least that the purse holds.
  it('has no line for a fee of 0', async () => {
    const dialog = await openPlayer(await town());
    await howMany();
    expect(rows(dialog)).toEqual(['You give: 0 bits', 'You get: 0 herons']);
  });

  // Purpose: the GM sets another fee while the pop-up is open: no coin moves, and the lines show the new sum.
  it('shows the new sum when the fee changed', async () => {
    const at = await town();
    const dialog = await openPlayer(at);
    await type(await howMany(), '100');
    await fee(at.s.ctx, at.m, 10);
    await at.s.deviceOf('playerA');
    await tap(CHANGE);
    await waitFor(() => expect(rows(dialog)).toEqual(['You give: 100 bits', 'The fee, 10%: 1 herons', 'You get: 9 herons']));
    expect(within(dialog).getByRole('alert').textContent).toBe('The fee is different now. No coins were changed.');
    expect(await purse(at)).toMatchObject({ bit: 1234, heron: 5 });
  });

  // Purpose: a tap that can't be done is never a dead button: it says why, and no coin moves.
  it.each([
    ['', 'Say how many: a whole number, 1 or more.'],
    ['2.5', 'Say how many: a whole number, 1 or more.'],
    ['1235', 'You have 1,234 bits.'],
    ['9', 'That is less than 1 herons.'],
  ])('says why “%s” can’t be changed', async (typed, why) => {
    const at = await town();
    await openPlayer(at);
    await type(await howMany(), typed);
    await tap(CHANGE);
    await screen.findByText(why);
    expect(await purse(at)).toMatchObject({ bit: 1234, heron: 5 });
  });

  // Purpose: − at 0 and + at all there is say why they stop.
  it('says why − and + stop', async () => {
    await openPlayer(await town());
    await tap('Lower Change: how many');
    await screen.findByText('0 at least.');
    await type(await howMany(), '1234');
    await tap('Raise Change: how many');
    await screen.findByText('You have 1,234 bits.');
  });

  // Purpose: without a connection the tap says so and changes nothing.
  it('needs a connection', async () => {
    const at = await town();
    await openPlayer(at);
    await type(await howMany(), '100');
    online(false);
    await tap(CHANGE);
    await screen.findByText('You’re offline. Try again when you’re back.');
    expect(await purse(at)).toMatchObject({ bit: 1234 });
    online(true);
  });

  // Purpose: where the setting has only a place to store coins, nothing here changes coins.
  it('has nothing to tap where coins are not changed', async () => {
    const dialog = await openPlayer(await town({ storedPlaces: [VAULT] }));
    await waitFor(() => expect(dialog.querySelector('.skeleton')).toBeNull());
    expect(screen.queryByRole('button', { name: CHANGE })).toBeNull();
  });

  // Purpose: a read that fails says so, and Try again reads it.
  it('says that it couldn’t be read, with Try again', async () => {
    const at = await town();
    const answers = at.s.noAnswer('money_changer_for_players');
    await openPlayer(at);
    expect((await screen.findByRole('alert')).textContent).toContain('Couldn’t read the money changer.');
    answers();
    await tap('Try again');
    expect((await howMany()).value).toBe('0');
  });
});

describe('the GM’s fee', () => {
  // Purpose (M141): it starts at 0; − there says why it stops; Save keeps the fee, and Undo takes it back.
  it('is typed, saved and undone', async () => {
    const at = await town();
    await openGm(at);
    expect((await feeField()).value).toBe('0');
    await tap('Lower Fee to change coins, in percent');
    await screen.findByText('0 at least: then nothing is taken.');
    await type(await feeField(), '3');
    await tap('Save');
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const marks = () => at.s.ctx.stored('town_shop_marks', { what: 'fee', undone: false });
    expect((await marks()).map((mark) => mark.value)).toEqual([3]);
    await tap(/Undo/);
    await waitFor(async () => expect(await marks()).toEqual([]));
  });

  // Purpose: more than 100, or no whole number, is not sent.
  it('refuses more than 100', async () => {
    const at = await town();
    await openGm(at);
    await type(await feeField(), '101');
    await tap('Save');
    await screen.findByText('A whole number from 0 to 100.');
    expect(await at.s.ctx.stored('town_shop_marks', { what: 'fee' })).toEqual([]);
  });

  // Purpose (twn-50): the pack's own fee stands: it is read, and there is nothing to change.
  it('has no − and + where the pack gives the fee', async () => {
    const dialog = await openGm(await town({ coinChanging: true, service: { ...SCALES, fee: { share: 5, unit: 'percent' } } }));
    await waitFor(() => expect(rows(dialog)).toEqual(['Fee to change coins: 5%']));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });
});
