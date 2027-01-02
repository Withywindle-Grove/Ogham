// @vitest-environment jsdom
// Asking for a service in a town, and the GM's answer (#2680; docs/specs/town.md, TWN9, L8 and L15; twn-85; picture 3,
// approved 2026-12-30), drawn over the scenarios' own town (src/testing/scenarios/serviceAsks.ts) on the stand-in. Invented
// names only. In plain words:
//   * a line with no one price has Ask, in the list and in its words; one tap asks, and Undo takes it back;
//   * the player writes for another service, and what they asked for stands first: it waits, has its price, or is not available;
//   * the agreed price is paid as the line's own: a service, a thing that lands in the pack, an item that is left there;
//   * another player's page has nothing of it;
//   * the GM reads who asks and where, and the book's words or the player's own; the numbers start at the lower end of a price
//     with two ends, else empty; with none written Offer asks for one, and 0 is free. It asks for no day.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import { buyerOf, coinsOf, packOf, type Buying } from '../testing/scenarios/buying.ts';
import { answer, askLine, askWords, gmAsks, GILD, GLASS, MAP, offered, OATH_WORDS, READING, toAsk } from '../testing/scenarios/serviceAsks.ts';
import { go } from '../testing/scenarios/inTown.ts';
import { leaksIn } from '../testing/scenarios/scenario.ts';
import { QUILL, TELLER } from '../testing/scenarios/services.ts';
import { eye } from '../testing/scenarios/stiltMarket.ts';
import { standInWorld, type StandInWorld } from '../testing/standInWorld.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
import { GmServiceAnswer } from './GmServiceAnswer.tsx';
import { TownServices } from './TownServices.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let s: StandInWorld;
let m: Buying;

beforeEach(async () => {
  forgetCampaignSetting();
  s = standInWorld();
  m = await toAsk(s.ctx);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function asPlayer(who: 'playerA' | 'playerB' = 'playerA', at = QUILL, first = 'Pay A letter written, 2 herons') {
  const { db, user } = await s.signIn(who);
  render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={m.h.campaign.id}>
        <TownServices db={db} user={user} campaignId={m.h.campaign.id} townId={m.market.id} placeKey={at.key} character={buyerOf(who === 'playerA' ? m.h.wren : m.h.ash)} onClose={() => undefined} />
      </CampaignLog>
    </ToastHost>,
  );
  await button(first);
  return userEvent.setup();
}
/** The GM's answer to the one ask that is open. */
async function asGm() {
  const ask = (await gmAsks(s.ctx, m))![0]!;
  const { db, user } = await s.signIn('gm');
  const setting = await loadCampaignSetting(db, user.id, m.h.campaign.id);
  const onClose = vi.fn();
  render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={m.h.campaign.id}>
        <GmServiceAnswer db={db} user={user} campaignId={m.h.campaign.id} ask={ask} who={{ name: 'Wren', portraitAssetId: null }} coins={denominationsOf(setting!.rulesSets)} onClose={onClose} />
      </CampaignLog>
    </ToastHost>,
  );
  return { user: userEvent.setup(), onClose };
}
const button = (name: RegExp | string) => screen.findByRole('button', { name });
const names = () => [...document.querySelectorAll('.counter-table__name')].map((name) => name.textContent);
const row = (name: string) => screen.getByText(name).closest<HTMLElement>('tr')!;
const wrensCoins = () => coinsOf(s.ctx, m.h.wren);
const openAsk = async () => (await gmAsks(s.ctx, m))![0];

describe('a player asks for a service', () => {
  // Purpose: one tap on Ask asks the GM; the line then stands first, waiting, with no second Ask; Undo takes the ask back.
  it('asks for a line with no one price, and Undo takes it back', async () => {
    const user = await asPlayer();
    await user.click(await button('Ask for A map copied'));
    await screen.findByText('Asked for A map copied');
    await waitFor(() => expect(names()[0]).toBe('A map copied'));
    expect(names().filter((name) => name === 'A map copied')).toHaveLength(1);
    expect(row('A map copied').textContent).toContain('Waiting for the GM');
    expect(screen.queryByRole('button', { name: 'Ask for A map copied' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await gmAsks(s.ctx, m)).toEqual([]));
  });

  // Purpose: the words of a line have the same Ask, as their main button; asking there shuts them.
  it('asks from the words of a line', async () => {
    const user = await asPlayer();
    await user.click(screen.getByRole('link', { name: 'A letter read' }));
    const words = await screen.findByRole('dialog', { name: 'A letter read' });
    await user.click(within(words).getByRole('button', { name: 'Ask for A letter read' }));
    await screen.findByText('Asked for A letter read');
    expect(screen.queryByRole('dialog', { name: 'A letter read' })).toBeNull();
    expect((await openAsk())!.at.ref).toBe(READING);
  });

  // Purpose: with nothing written nothing is sent and the reason is said; what is written goes to the GM, and stands first in quotes.
  it('asks for another service in the player’s own words', async () => {
    const user = await asPlayer();
    await user.click(await button('Ask for another service'));
    const writing = await screen.findByRole('dialog', { name: 'Ask for another service' });
    await user.click(within(writing).getByRole('button', { name: 'Ask' }));
    await screen.findByText('Write what you look for first.');
    expect(s.world.tables.requests).toEqual([]);
    // A tap anywhere would only close what the button said.
    await user.keyboard('{Escape}');
    await user.type(within(writing).getByRole('textbox'), 'A letter in the weir keeper’s hand');
    await user.click(within(writing).getByRole('button', { name: 'Ask' }));
    await screen.findByText('Asked for a service');
    await waitFor(() => expect(names()[0]).toBe('“A letter in the weir keeper’s hand”'));
    expect((await openAsk())!.words).toBe('A letter in the weir keeper’s hand');
  });

  // Purpose: an ask that waits opens from its name, with its state, and is taken back there; its line can be asked for again.
  it('takes back an ask that waits', async () => {
    await askLine(s.ctx, m, MAP);
    const user = await asPlayer();
    await user.click(screen.getByRole('link', { name: 'A map copied' }));
    const opened = await screen.findByRole('dialog', { name: 'A map copied' });
    expect(opened.textContent).toContain('Waiting for the GM');
    await user.click(within(opened).getByRole('button', { name: 'Take back' }));
    await screen.findByText('Took back the ask');
    await button('Ask for A map copied');
    expect(await openAsk()).toBeUndefined();
  });

  // Purpose: after the offer the button has the agreed price; one tap pays it, the ask goes, and Undo gives the coins and the offer back.
  it('pays the agreed price, and Undo brings the offer back', async () => {
    await offered(s.ctx, m, MAP, { heron: 4 });
    const before = await wrensCoins();
    const user = await asPlayer();
    expect(names()[0]).toBe('A map copied');
    await user.click(await button('Pay A map copied, 4 herons'));
    await screen.findByText('Paid for A map copied');
    await button('Ask for A map copied');
    expect(await wrensCoins()).not.toEqual(before);
    await s.signIn('playerA');
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await wrensCoins()).toEqual(before));
    expect((await openAsk())!.state).toBe('offer');
  });

  // Purpose: an offer in the player's own words opens with those words, the price and Leave it.
  it('opens an offer in the player’s own words', async () => {
    const id = await askWords(s.ctx, m, 'A letter in the weir keeper’s hand');
    await answer(s.ctx, m, id, { heron: 0 });
    const user = await asPlayer();
    await button('Pay “A letter in the weir keeper’s hand”, Free');
    await user.click(screen.getByRole('link', { name: '“A letter in the weir keeper’s hand”' }));
    const opened = await screen.findByRole('dialog', { name: 'Ask for another service' });
    expect(opened.textContent).toContain('“A letter in the weir keeper’s hand”');
    expect(within(opened).getByRole('button', { name: /^Pay .*, Free$/ })).toBeTruthy();
    await user.click(within(opened).getByRole('button', { name: 'Leave it' }));
    await waitFor(() => expect(names()).not.toContain('“A letter in the weir keeper’s hand”'));
    expect(await openAsk()).toBeUndefined();
  });

  // Purpose (L2): an offer from a place that the GM shut since stands in another list of the town, does not name that place, and is paid there.
  it('pays an offer whose place is shut since, from another list', async () => {
    await offered(s.ctx, m, MAP, { heron: 4 });
    // Whoever stands in a place reads its name, so Wren leaves it first.
    await go(s.ctx, 'playerA', m, [m.h.wren], null);
    await eye(s.ctx, m, QUILL, false);
    const before = await wrensCoins();
    const user = await asPlayer('playerA', TELLER, 'Pay A map copied, 4 herons');
    expect(names()[0]).toBe('A map copied');
    expect(document.body.textContent).not.toContain(QUILL.name);
    await user.click(await button('Pay A map copied, 4 herons'));
    await screen.findByText('Paid for A map copied');
    await waitFor(() => expect(names()).not.toContain('A map copied'));
    expect(await wrensCoins()).not.toEqual(before);
    expect(await openAsk()).toBeUndefined();
  });

  // Purpose: Not available says so, has no price, and Leave it takes it off the list.
  it('leaves an answer that is Not available', async () => {
    await answer(s.ctx, m, await askLine(s.ctx, m, MAP), null);
    const user = await asPlayer();
    expect(row('A map copied').textContent).toContain('Not available');
    expect(screen.queryByRole('button', { name: /^Pay A map copied/ })).toBeNull();
    await user.click(await button('Leave A map copied'));
    await button('Ask for A map copied');
  });

  // Purpose: an offer for a line that sells a thing puts the thing in the pack.
  it('buys the thing of an offer', async () => {
    await offered(s.ctx, m, GLASS, { heron: 3 });
    const user = await asPlayer();
    const before = await packOf(s.ctx, m.h.wren);
    await s.signIn('playerA');
    await user.click(await button('Buy An old glass, 3 herons'));
    await screen.findByText('Bought An old glass');
    expect((await packOf(s.ctx, m.h.wren)).length).toBe(before.length + 1);
  });

  // Purpose (#2265): an offer for a service on an item asks which one, at the agreed price, and the item is left there.
  it('leaves an item for an offer that works on one', async () => {
    await offered(s.ctx, m, GILD, { heron: 1 });
    const item = await s.ctx.build.item(m.h.wren, { name: 'Torn page', qty: 1, stack: 5 });
    const user = await asPlayer();
    await user.click(await button('Pay A page gilded, 1 herons'));
    const which = await screen.findByRole('dialog', { name: 'A page gilded' });
    await user.click(await within(which).findByRole('radio', { name: /Torn page/ }));
    await user.click(within(which).getByRole('button', { name: 'Pay A page gilded, 1 herons' }));
    await screen.findByText('Left Torn page here');
    expect(s.world.tables.inventory_lines.some((line) => line.id === item.id && Number(line.qty) > 0 && line.actor_id === m.h.wren.id)).toBe(false);
    expect(names()).toContain('Torn page');
    expect(await openAsk()).toBeUndefined();
  });

  // Purpose: with too little coin the button stays, says what is missing, and takes nothing.
  it('says how much coin is missing for an offer', async () => {
    await offered(s.ctx, m, MAP, { heron: 4 });
    s.world.tables.purses.find((p) => p.actor_id === m.h.wren.id)!.coins = { heron: 1 };
    const user = await asPlayer();
    await user.click(await button('Pay A map copied, 4 herons'));
    await screen.findByText('You need 3 herons more.');
    expect(await wrensCoins()).toEqual({ heron: 1 });
    expect((await openAsk())!.state).toBe('offer');
  });

  // Purpose: an offer that the GM changed since the page was read takes nothing, says so, and the button has the new price.
  it('draws the new price of an offer after a refusal', async () => {
    const id = await offered(s.ctx, m, MAP, { heron: 4 });
    const user = await asPlayer();
    const old = await button('Pay A map copied, 4 herons');
    // In the table alone: an answer by the command would be read at once, before the tap.
    const row = s.world.tables.requests.find((r) => r.id === id)!;
    row.answer = { ...(row.answer as object), price: { heron: 5 } };
    await user.click(old);
    await screen.findByText(/The price is different now/);
    await button('Pay A map copied, 5 herons');
    expect(s.world.tables.events.some((e) => e.type === 'service.pay')).toBe(false);
  });

  // Purpose: offline a tap on Ask sends nothing and says so in the words of an ask.
  it('asks nothing offline', async () => {
    const user = await asPlayer();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await user.click(await button('Ask for A map copied'));
    await screen.findByText('You’re offline. Try again when you’re back.');
    expect(s.world.tables.requests).toEqual([]);
  });

  // Purpose (L8, L15): another player at the table reads the same page, mark for mark, before an ask, while it waits and after the offer.
  it('draws the same page for another player, whatever was asked', async () => {
    await go(s.ctx, 'playerB', m, [m.h.ash], QUILL);
    const page = () => document.body.innerHTML.replace(/_r_[0-9a-z]+_/g, '_r_');
    const draw = async () => {
      await asPlayer('playerB');
      const drawn = page();
      cleanup();
      return drawn;
    };
    const before = await draw();
    const id = await askWords(s.ctx, m, 'A letter in the weir keeper’s hand');
    await askLine(s.ctx, m, MAP);
    expect(await draw()).toBe(before);
    await answer(s.ctx, m, id, { heron: 3 });
    expect(await draw()).toBe(before);
    expect(leaksIn(before, OATH_WORDS)).toEqual([]);
  });
});

describe('the GM answers an ask for a service', () => {
  const number = () => screen.getByRole<HTMLInputElement>('textbox', { name: /heron/i });

  // Purpose (twn-85, #571): the title is the service; who asks and where, the book's price by the coins' names, the numbers at its lower end, and no day.
  it('starts at the lower end of a price with two ends, and offers it', async () => {
    await askLine(s.ctx, m, MAP);
    const { user, onClose } = await asGm();
    const card = screen.getByRole('dialog', { name: 'A map copied' });
    expect(card.textContent).toContain('Wren asks at The Quill House.');
    expect(card.textContent).toMatch(/The book’s price: 2.herons to 9.herons/);
    expect(card.textContent).not.toMatch(/Ready|day/i);
    expect(number().value).toBe('2');
    await user.click(await button('Offer'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    await screen.findByText('Offered A map copied');
    expect(await openAsk()).toMatchObject({ state: 'offer', price: { heron: 2 } });
  });

  // Purpose (std-38): a lower end of four digits opens as a plain box with no − and +, keeps them away when it gets shorter, and is offered as typed.
  it('gives a long number a plain box', async () => {
    const line = s.world.tables.library_entries.find((e) => e.kind === 'shop' && e.pack_entry_id === 'scribe')!.data as { services: { id: string; price: unknown }[] };
    line.services.find((l) => l.id === 'map-copy')!.price = { from: { heron: 1000 }, to: { heron: 4000 } };
    await askLine(s.ctx, m, MAP);
    const { user } = await asGm();
    expect(number().value).toBe('1000');
    expect(screen.queryByRole('button', { name: /^Raise heron/ })).toBeNull();
    await user.clear(number());
    await user.type(number(), '900');
    expect(screen.queryByRole('button', { name: /^Raise heron/ })).toBeNull();
    await user.click(await button('Offer'));
    await screen.findByText('Offered A map copied');
    expect((await openAsk())!.price).toMatchObject({ heron: 900 });
  });

  // Purpose: a price in words starts empty; Offer with no number asks for one and sends nothing; a written 0 is free.
  it('asks for a number first, and takes 0 as free', async () => {
    await askLine(s.ctx, m, READING);
    const { user } = await asGm();
    expect(screen.getByRole('dialog').textContent).toContain('The book’s price: Ask the scribe');
    expect(number().value).toBe('');
    await user.click(await button('Offer'));
    await screen.findByText('Write a number first.');
    expect((await openAsk())!.state).toBe('waiting');
    await s.signIn('gm');
    await user.keyboard('{Escape}');
    await user.type(number(), '0');
    await user.click(await button('Offer'));
    await screen.findByText('Offered A letter read');
    expect((await openAsk())!.state).toBe('offer');
    cleanup();
    await asPlayer();
    await button('Pay A letter read, Free');
  });

  // Purpose: the player's own words have no title and no book's price; they stand in quotes under who asks.
  it('shows the player’s own words, and says Not available', async () => {
    await askWords(s.ctx, m, 'A letter in the weir keeper’s hand');
    const { user } = await asGm();
    const card = screen.getByRole('dialog', { name: 'Wren asks at The Quill House.' });
    expect(within(card).queryByRole('heading')).toBeNull();
    expect(card.textContent).toContain('“A letter in the weir keeper’s hand”');
    expect(card.textContent).not.toContain('The book’s price');
    await user.click(await button('Not available'));
    await waitFor(async () => expect((await openAsk())!.state).toBe('notAvailable'));
  });
});
