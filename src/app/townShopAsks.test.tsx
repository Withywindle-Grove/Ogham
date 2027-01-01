// @vitest-environment jsdom
// Asking at a town's shop, ordering, and the GM's answer (#2261, #2262; docs/specs/town.md, TWN8, L7 and L8; mockups M43, M45,
// M46, M48, M52, M53, M138 and M140), drawn over the scenarios' own town (src/testing/scenarios/orders.ts) on the stand-in.
// Invented names only. In plain words:
//   * L8: another player's page of the same shop, and their notices, are the same, mark for mark, whatever this one asked,
//     was offered or ordered;
//   * L7: a thing that the GM made and that starts unidentified is offered by its look alone;
//   * Ask stands in the row and in the details, asks once for a double tap, and its row then waits at the top; Undo;
//   * an offer has its price and its day, Leave it and Order; an order has its day, then the button that pays; Cancel;
//   * too little coin takes nothing; Not available can be left; an ask in words needs words, and is 500 characters at most;
//   * the GM has a tile and no pop-up by itself; ✕ hides the tile alone; the answer is a price and Now or days, or Not
//     available; a price needs a number; the thing for an ask in words is made in the Pack tab's own form;
//   * the player's Scene has a tile for each answer, which opens it, until the player has answered.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { buyerOf, coinsOf, packOf, STALL, type Buying } from '../testing/scenarios/buying.ts';
import { answer, ask, askWords, atTheForge, buyAsked, drop, FORGE, gmAsks, KNIFE, order, ordered, time } from '../testing/scenarios/orders.ts';
import { go } from '../testing/scenarios/inTown.ts';
import { leaksIn, type Who } from '../testing/scenarios/scenario.ts';
import { SMITHY } from '../testing/scenarios/stiltMarket.ts';
import { standInWorld, type StandInWorld } from '../testing/standInWorld.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { ASK_WORDS } from './askWords.ts';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
import { GmNoticesProvider, GmNoticeTiles } from './gmNotices.tsx';
import { GmShopAskNotices } from './GmShopAskNotices.tsx';
import { PlayersNotices } from './PlayersNotices.tsx';
import { PlayersShopAnswers } from './PlayersShopAnswers.tsx';
import { TownShopPopUp } from './TownShopPopUp.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const WORDS = 'A hook with the ferry’s mark cut into it.';
/** What the GM made for those words: only its look is the player's. */
const MADE = { libraryEntryId: null, name: 'Hook of the drowned ferry', category: 'gear', weightCoin: null, slots: null, stack: 1, details: { startsUnidentified: true, appearsAs: 'Black hook', description: 'It pulls what it touches under.' } };
const MADE_SECRETS = ['drowned ferry', 'pulls what it touches', 'startsUnidentified'];

let s: StandInWorld;
let m: Buying;

beforeEach(async () => {
  forgetCampaignSetting();
  s = standInWorld();
  m = await atTheForge(s.ctx);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The shop as a player opens it; the smith's, unless said otherwise. */
async function openShop(who: Who = 'playerA', character = m.h.wren, key = FORGE) {
  const { db, user } = await s.signIn(who);
  render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={m.h.campaign.id}>
        <TownShopPopUp db={db} user={user} campaignId={m.h.campaign.id} townId={m.market.id} shopKey={key} character={{ ...buyerOf(character), name: character.name }} onClose={() => undefined} />
      </CampaignLog>
    </ToastHost>,
  );
  await screen.findAllByRole('table');
  return { user: userEvent.setup(), db };
}
async function setting(who: Who): Promise<CampaignSetting> {
  const { db, user } = await s.signIn(who);
  return (await loadCampaignSetting(db, user.id, m.h.campaign.id))!;
}
/** A player's Scene, as much of it as draws the notices. */
async function onTheScene(who: Who = 'playerA', character = m.h.wren) {
  const inPlay = await setting(who);
  const { db, user } = await s.signIn(who);
  render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={m.h.campaign.id}>
        <PlayersShopAnswers db={db} user={user} character={buyerOf(character)} setting={inPlay} active>
          <PlayersNotices />
          <p>The Scene</p>
        </PlayersShopAnswers>
      </CampaignLog>
    </ToastHost>,
  );
  await screen.findByText('The Scene');
  return userEvent.setup();
}
async function asGm() {
  const inPlay = await setting('gm');
  const { db, user } = await s.signIn('gm');
  render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={m.h.campaign.id}>
        <GmNoticesProvider>
          <GmNoticeTiles />
          <GmShopAskNotices db={db} user={user} campaign={{ id: m.h.campaign.id, name: 'The Fen' }} active setting={inPlay} />
        </GmNoticesProvider>
      </CampaignLog>
    </ToastHost>,
  );
  return userEvent.setup();
}
const button = (name: string | RegExp) => screen.findByRole('button', { name });
/** The GM's tile of an ask, not its ✕. */
const tileOf = (words: string) => button(new RegExp(`^${m.h.wren.name}.*${words}`));
/** Two taps before the first is answered. */
const twice = (el: HTMLElement) =>
  act(() => {
    el.click();
    el.click();
  });
const table = (name: string) => within(screen.getByRole('table', { name }));
const rowsOf = (name: string) => table(name).getAllByRole('row').slice(1).map((row) => row.textContent);
const theAsk = async () => (await gmAsks(s.ctx, m))![0]!;
const requests = async () => (await gmAsks(s.ctx, m))!.length;

describe('what an ask tells, and whom', () => {
  // Purpose (L8): the other player at the same counter sees the same page and the same notices, before and after.
  it('changes no mark of another player’s shop or Scene', async () => {
    await go(s.ctx, 'playerB', m, [m.h.ash], SMITHY);
    const pageOf = async () => {
      await openShop('playerB', m.h.ash);
      await screen.findByText(/^Purse/);
      const shop = document.body.innerHTML;
      cleanup();
      await onTheScene('playerB', m.h.ash);
      const scene = document.body.innerHTML;
      cleanup();
      return [shop, scene].map((html) => html.replace(/_r_\w+_|«\w+»|:r\w+:/g, 'id'));
    };
    const before = await pageOf();
    const asked = await ask(s.ctx, m);
    expect(await pageOf()).toEqual(before);
    await answer(s.ctx, m, asked, { price: { heron: 1 }, days: 2 });
    expect(await pageOf()).toEqual(before);
    await order(s.ctx, 'playerA', m, asked);
    await askWords(s.ctx, m, WORDS);
    expect(await pageOf()).toEqual(before);
  });

  // Purpose (L7): the made thing's name, words and marks for the GM are nowhere on its player's pages.
  it('offers a made thing by its look alone', async () => {
    await answer(s.ctx, m, await askWords(s.ctx, m, WORDS), { price: { heron: 3 }, days: 0, made: MADE });
    const user = await onTheScene();
    await user.click(await button(ASK_WORDS.answers(SMITHY.name, 'Black hook')));
    const dialog = await screen.findByRole('dialog', { name: 'Black hook' });
    expect(within(dialog).getByText(new RegExp(WORDS.slice(0, 20)))).toBeTruthy();
    expect(leaksIn(document.body.innerHTML, MADE_SECRETS)).toEqual([]);
    cleanup();
    await openShop();
    await userEvent.click(await screen.findByRole('link', { name: 'Black hook' }));
    await screen.findByRole('dialog', { name: 'Black hook' });
    expect(leaksIn(document.body.innerHTML, MADE_SECRETS)).toEqual([]);
  });
});

describe('a player asks for a thing of the shop', () => {
  // Purpose (M138): one ask for a double tap; its row then waits at the top of its table, in the row's place; Undo takes it back.
  it('asks once, and the row waits first in its table', async () => {
    const { user } = await openShop();
    twice(await button(`Ask for ${KNIFE}`));
    expect(await table('Finds').findByText(ASK_WORDS.waiting)).toBeTruthy();
    expect(await screen.findByText(`Asked for ${KNIFE}`)).toBeTruthy();
    await waitFor(() => expect(rowsOf('Finds')[0]).toMatch(new RegExp(`^${KNIFE}.*Waiting`)));
    expect(rowsOf('Finds').filter((row) => row!.startsWith(KNIFE))).toHaveLength(1);
    expect(await requests()).toBe(1);
    await user.click(await button('Undo'));
    expect(await button(`Ask for ${KNIFE}`)).toBeTruthy();
    expect(await requests()).toBe(0);
  });

  // Purpose (M123): Ask stands in the item's details too, as its main button.
  it('asks from the item’s details', async () => {
    const { user } = await openShop();
    await user.click(table('Finds').getByRole('link', { name: KNIFE }));
    await user.click(within(await screen.findByRole('dialog', { name: KNIFE })).getByRole('button', { name: `Ask for ${KNIFE}` }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: KNIFE })).toBeNull());
    expect(await requests()).toBe(1);
  });

  // Purpose: an ask that waits can be taken back from its own pop-up.
  it('takes an ask back', async () => {
    await ask(s.ctx, m);
    const { user } = await openShop();
    await user.click(await table('Finds').findByRole('link', { name: KNIFE }));
    await user.click(await button('Take back'));
    await waitFor(async () => expect(await requests()).toBe(0));
    expect(await button(`Ask for ${KNIFE}`)).toBeTruthy();
  });

  // Purpose (hard rule 10): offline the tap says so and sends nothing.
  it('sends nothing without a connection', async () => {
    const { user } = await openShop();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await user.click(await button(`Ask for ${KNIFE}`));
    expect(await screen.findByText(ASK_WORDS.offline)).toBeTruthy();
    expect(await requests()).toBe(0);
  });

  // Purpose: where the character's asks can't be placed in a table of the shop, they still stand in its first one.
  it('keeps an ask in words in the first table', async () => {
    await askWords(s.ctx, m, WORDS);
    await openShop();
    await waitFor(() => expect(rowsOf('Blades')[0]).toContain('A hook with the ferry’s mark'));
  });
});

describe('an offer and an order', () => {
  // Purpose (M45, M53, M48): the price and the day, Order takes no coin, the order has its day and can be cancelled, and on
  // that day its button pays the agreed price; the Undo of the purchase brings the order back.
  it('is ordered, waits for its day, and is then bought', async () => {
    await answer(s.ctx, m, await ask(s.ctx, m), { price: { heron: 3 }, days: 2 });
    const { user } = await openShop();
    expect(rowsOf('Finds')[0]).toContain('Ready in 2 days');
    await user.click(await button(`Order ${KNIFE}`));
    const offer = within(await screen.findByRole('dialog', { name: KNIFE }));
    for (const words of [ASK_WORDS.canGet(SMITHY.name), '3 herons', ASK_WORDS.payLater, 'Day 5', 'In 2 days', 'Purse: 2 crowns, 5 herons']) expect(await offer.findByText(words)).toBeTruthy();
    await user.click(offer.getByRole('button', { name: 'Order' }));
    await waitFor(() => expect(rowsOf('Finds')[0]).toContain('Ready day 5'));
    expect(await coinsOf(s.ctx, m.h.wren)).toEqual({ crown: 2, heron: 5 });
    await user.click(table('Finds').getByRole('link', { name: KNIFE }));
    expect(await button('Cancel order')).toBeTruthy();
    cleanup();
    await time(s.ctx, m, (await theAsk()).readyAt!);
    const { user: later } = await openShop();
    twice(await button(`Buy ${KNIFE} ×2, 3 herons`));
    await waitFor(async () => expect(await packOf(s.ctx, m.h.wren)).toEqual([`${KNIFE} ×2`]));
    expect(await coinsOf(s.ctx, m.h.wren)).toEqual({ crown: 2, heron: 2 });
    await waitFor(() => expect(screen.queryByRole('button', { name: `Buy ${KNIFE} ×2, 3 herons` })).toBeNull());
    await later.click(await button('Undo'));
    expect(await button(`Buy ${KNIFE} ×2, 3 herons`)).toBeTruthy();
    expect(await packOf(s.ctx, m.h.wren)).toEqual([]);
  });

  // Purpose: the order goes, and Undo puts it back.
  it('cancels an order', async () => {
    await ordered(s.ctx, m, { heron: 3 }, 2);
    const { user } = await openShop();
    await user.click(await table('Finds').findByRole('link', { name: KNIFE }));
    await user.click(await button('Cancel order'));
    expect(await button(`Ask for ${KNIFE}`)).toBeTruthy();
    await user.click(await button('Undo'));
    await waitFor(() => expect(rowsOf('Finds')[0]).toContain('Ready day 5'));
  });

  // Purpose: too little coin says what is missing, and takes nothing.
  it('says what coin is missing for an offer that is ready now', async () => {
    await answer(s.ctx, m, await ask(s.ctx, m), { price: { crown: 3 }, days: 0 });
    const { user } = await openShop();
    await user.click(await button(`Buy ${KNIFE} ×2, 3 crowns`));
    expect(await screen.findByText(/^You need .* more\.$/)).toBeTruthy();
    expect(await packOf(s.ctx, m.h.wren)).toEqual([]);
    expect(await button(`Buy ${KNIFE} ×2, 3 crowns`)).toBeTruthy();
  });

  // Purpose: "Not available" is one tap to put away.
  it('leaves an answer that the shop has none', async () => {
    await answer(s.ctx, m, await ask(s.ctx, m), null);
    const { user } = await openShop();
    expect(rowsOf('Finds')[0]).toContain(ASK_WORDS.notAvailable);
    await user.click(await button(`Leave ${KNIFE}`));
    expect(await button(`Ask for ${KNIFE}`)).toBeTruthy();
  });

  // Purpose: an answer that changed under an open offer is not ordered; the pop-up says so and shows the new one.
  it('does not order what was not read', async () => {
    const id = await ask(s.ctx, m);
    await answer(s.ctx, m, id, { price: { heron: 3 }, days: 2 });
    const { user } = await openShop();
    await user.click(await button(`Order ${KNIFE}`));
    // Each act of the scenario signs its own person in, on the one stand-in: the player is signed in again after it.
    await answer(s.ctx, m, id, { price: { heron: 9 }, days: 2 });
    await s.signIn('playerA');
    const orderButton = within(await screen.findByRole('dialog', { name: KNIFE })).getByRole('button', { name: 'Order' });
    act(() => orderButton.click());
    await waitFor(() => expect(screen.getByRole('dialog', { name: KNIFE }).textContent).toContain('9 herons'));
    expect((await theAsk()).state).toBe('offer');
  });
});

describe('a player asks for another item, in words', () => {
  // Purpose (M46): with nothing written it says so; what was written goes to the GM, whole, once.
  it('asks the GM in the player’s own words', async () => {
    const { user } = await openShop('playerA', m.h.wren, STALL.key);
    await user.click(await button(ASK_WORDS.another));
    const dialog = within(await screen.findByRole('dialog', { name: ASK_WORDS.another }));
    await user.click(dialog.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText(ASK_WORDS.writeFirst)).toBeTruthy();
    const box = dialog.getByRole<HTMLTextAreaElement>('textbox');
    expect(box.maxLength).toBe(500);
    // A tap anywhere would only close what the button said.
    await user.keyboard('{Escape}');
    fireEvent.change(box, { target: { value: ` ${WORDS} ` } });
    twice(dialog.getByRole('button', { name: 'Ask' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: ASK_WORDS.another })).toBeNull());
    expect((await gmAsks(s.ctx, m))!.map((a) => a.words)).toEqual([WORDS]);
  });
});

describe('the GM answers', () => {
  // Purpose (M43): a tile and no pop-up by itself; ✕ hides the tile and leaves the ask; the offer is the price and the days.
  it('offers a price and a day from the notice', async () => {
    await ask(s.ctx, m);
    const user = await asGm();
    const words = `asks at ${SMITHY.name} for ${KNIFE} ×2`;
    const tile = await tileOf(words);
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(tile);
    const dialog = within(await screen.findByRole('dialog', { name: `${KNIFE} ×2` }));
    // It starts at the shop's own price for both.
    expect(dialog.getByRole<HTMLInputElement>('textbox', { name: 'herons' }).value).toBe('8');
    fireEvent.change(dialog.getByRole('textbox', { name: 'herons' }), { target: { value: '6' } });
    await user.click(dialog.getByRole('button', { name: 'Later' }));
    await user.click(dialog.getByRole('button', { name: /^Fewer|^Less/ }));
    await user.click(dialog.getByRole('button', { name: 'Offer' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await theAsk()).toMatchObject({ state: 'offer', price: { heron: 6 }, days: 6 });
    await waitFor(() => expect(screen.queryByRole('button', { name: new RegExp(words) })).toBeNull());
    await user.click(await button('Undo'));
    expect(await tileOf(words)).toBeTruthy();
  });

  // Purpose: ✕ hides the tile on this device; the ask stays open.
  it('puts a tile away without an answer', async () => {
    await ask(s.ctx, m);
    const user = await asGm();
    await tileOf(KNIFE);
    await user.click(await button(/^Close: /));
    await waitFor(() => expect(screen.queryByRole('button', { name: new RegExp(KNIFE) })).toBeNull());
    expect((await theAsk()).state).toBe('waiting');
  });

  // Purpose: with every number cleared nothing is sent; a typed 0 is free.
  it('needs a number', async () => {
    await ask(s.ctx, m);
    const user = await asGm();
    await user.click(await tileOf(KNIFE));
    const boxes = await screen.findAllByRole<HTMLInputElement>('textbox');
    for (const box of boxes) fireEvent.change(box, { target: { value: '' } });
    await user.click(await button('Offer'));
    expect(await screen.findByText('Write a number first.')).toBeTruthy();
    expect((await theAsk()).state).toBe('waiting');
    // A tap anywhere would only close what the button said.
    await user.keyboard('{Escape}');
    fireEvent.change(boxes[0]!, { target: { value: '0' } });
    await user.click(await button('Offer'));
    await waitFor(async () => expect((await theAsk()).state).toBe('offer'));
  });

  // Purpose: "Not available" is one tap, with Undo.
  it('says that it is not available', async () => {
    await ask(s.ctx, m);
    const user = await asGm();
    await user.click(await tileOf(KNIFE));
    await user.click(await button('Not available'));
    await waitFor(async () => expect((await theAsk()).state).toBe('notAvailable'));
  });

  // Purpose (M52): the player's words, the Pack tab's own form, the price and the day; the thing goes with the offer and to
  // nobody's pack, and a form with no name sends nothing.
  it('makes what was asked for in words', async () => {
    await askWords(s.ctx, m, WORDS);
    const user = await asGm();
    await user.click(await tileOf('A hook with the ferry'));
    const form = within(await screen.findByRole('dialog', { name: 'Custom item' }));
    expect(form.getByText(`“${WORDS}”`)).toBeTruthy();
    await user.click(form.getByRole('button', { name: 'Offer' }));
    expect((await theAsk()).state).toBe('waiting');
    await user.type(form.getByRole('textbox', { name: 'Name' }), 'Marked hook');
    await user.click(form.getByRole('button', { name: 'Offer' }));
    expect(await screen.findByText('Write a number first.')).toBeTruthy();
    fireEvent.change(form.getByRole('textbox', { name: 'herons' }), { target: { value: '4' } });
    await user.click(form.getByRole('button', { name: 'Offer' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Custom item' })).toBeNull());
    expect(await theAsk()).toMatchObject({ state: 'offer', name: 'Marked hook', price: { heron: 4 }, days: 0 });
    expect(await packOf(s.ctx, m.h.wren)).toEqual([]);
  });

  // Purpose: an ask in words can be refused with nothing made.
  it('refuses an ask in words', async () => {
    await askWords(s.ctx, m, WORDS);
    const user = await asGm();
    await user.click(await tileOf('A hook with the ferry'));
    await user.click(await button('Not available'));
    await waitFor(async () => expect((await theAsk()).state).toBe('notAvailable'));
  });
});

describe('the answer on the player’s Scene', () => {
  // Purpose (M45): an ask that waits has no tile; the answer has one, which opens it; once ordered, the tile goes.
  it('has a tile until the player answers', async () => {
    const id = await ask(s.ctx, m);
    const user = await onTheScene();
    expect(screen.queryByRole('group')).toBeNull();
    cleanup();
    await answer(s.ctx, m, id, { price: { heron: 3 }, days: 2 });
    await onTheScene();
    const words = ASK_WORDS.answers(SMITHY.name, KNIFE);
    await user.click(await button(words));
    await user.click(within(await screen.findByRole('dialog', { name: KNIFE })).getByRole('button', { name: 'Order' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: words })).toBeNull());
    expect((await theAsk()).state).toBe('order');
  });

  // Purpose: ✕ hides the tile alone; the offer stays in the shop.
  it('is put away without an answer', async () => {
    await answer(s.ctx, m, await ask(s.ctx, m), { price: { heron: 3 }, days: 2 });
    const user = await onTheScene();
    const words = ASK_WORDS.answers(SMITHY.name, KNIFE);
    await user.click(await button(`Put away: ${words}`));
    expect(screen.queryByRole('button', { name: words })).toBeNull();
    expect((await theAsk()).state).toBe('offer');
  });

  // Purpose: what the shop sold in the meantime is gone from the notices: the tile never outlives its ask.
  it('goes when the offer is bought or left in the shop', async () => {
    const id = await ask(s.ctx, m);
    await answer(s.ctx, m, id, { price: { heron: 3 }, days: 0 });
    await buyAsked(s.ctx, 'playerA', m, id, { heron: 3 });
    const other = await ask(s.ctx, m);
    await answer(s.ctx, m, other, null);
    await drop(s.ctx, 'playerA', m, other);
    await onTheScene();
    expect(screen.queryByRole('group')).toBeNull();
  });
});
