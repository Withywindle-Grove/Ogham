// @vitest-environment jsdom
// Selling at a town's shop, and the GM's answer to an ask to sell (#2263; docs/specs/town.md, TWN8, L6 to L8; mockups M49 and
// M114), drawn over the scenarios' own town (src/testing/scenarios/selling.ts) on the stand-in. Invented names only. In
// plain words:
//   * L7: a thing with hidden facts and one with none have the same row, mark for mark, and no page says why it is an Ask;
//   * L6: the shop's share is nowhere on the page;
//   * L8: another player's Sell and notices are the same whatever this one asked or was offered;
//   * the sum is that of the count; a double tap sells once; Undo gives the thing back; what the shop refuses changes nothing;
//   * an ask waits, can be taken back, and has the GM's sum, which is taken or not, in the list and from the Scene's tile;
//   * the GM names a price from a tile, with no day; nothing to sell, offline and a failed read say so.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CharacterHandle } from '../testing/scenarios/sceneBuilder.ts';
import { buyerOf, coinsOf, LENS_WORDS, packOf, STALL, type Buying } from '../testing/scenarios/buying.ts';
import { go } from '../testing/scenarios/inTown.ts';
import { FORGE } from '../testing/scenarios/orders.ts';
import { leaksIn, type Who } from '../testing/scenarios/scenario.ts';
import { askToSell, carries, gmSaleAsks, name as namePrice, offered, toSell } from '../testing/scenarios/selling.ts';
import { SMITHY } from '../testing/scenarios/stiltMarket.ts';
import { standInWorld, type StandInWorld } from '../testing/standInWorld.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { ASK_WORDS, SELL_WORDS } from './askWords.ts';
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

const TWINE = 'Tarred twine';
const LENS = 'Cloudy lens';

let s: StandInWorld;
let m: Buying;

beforeEach(async () => {
  forgetCampaignSetting();
  s = standInWorld();
  m = await toSell(s.ctx);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Sell, as a player opens it from the shop. */
async function openSell(who: Who = 'playerA', character: CharacterHandle = m.h.wren, key = STALL.key) {
  const { db, user } = await s.signIn(who);
  render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={m.h.campaign.id}>
        <TownShopPopUp db={db} user={user} campaignId={m.h.campaign.id} townId={m.market.id} shopKey={key} character={{ ...buyerOf(character), name: character.name }} onClose={() => undefined} />
      </CampaignLog>
    </ToastHost>,
  );
  const tapping = userEvent.setup();
  await tapping.click(await screen.findByRole('button', { name: SELL_WORDS.sell }));
  await screen.findByRole('dialog', { name: SELL_WORDS.sell });
  await waitFor(() => expect(screen.queryByRole('status', { name: SELL_WORDS.reading })).toBeNull());
  return { user: tapping, db };
}
async function onTheScene(who: Who = 'playerA', character: CharacterHandle = m.h.wren) {
  const { db, user } = await s.signIn(who);
  const setting = await loadCampaignSetting(db, user.id, m.h.campaign.id);
  render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={m.h.campaign.id}>
        <PlayersShopAnswers db={db} user={user} character={buyerOf(character)} setting={setting} active>
          <PlayersNotices />
          <p>The Scene</p>
        </PlayersShopAnswers>
      </CampaignLog>
    </ToastHost>,
  );
  await screen.findByText('The Scene');
  return userEvent.setup();
}
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const sellTable = async () => within(await screen.findByRole('table', { name: SELL_WORDS.sell }));
const rowOf = async (name: string) => (await (await sellTable()).findByText(name)).closest('tr')!;
/** Two taps before the first is answered. */
const twice = (el: HTMLElement) =>
  act(() => {
    el.click();
    el.click();
  });
const plain = (html: string) => html.replace(/_r_\w+_|«\w+»|:r\w+:/g, 'id');

describe('what Sell tells, and whom', () => {
  // Purpose (L7): the two rows are the same mark for mark, and the page has no word of what the thing is or why it is an Ask.
  it('draws a thing with hidden facts as any other Ask', async () => {
    await carries(s.ctx, m, 'far-lens');
    await s.ctx.build.item(m.h.wren, { name: 'Plain pebble', qty: 1 });
    const { user } = await openSell();
    const [secret, bare] = [await rowOf(LENS), await rowOf('Plain pebble')];
    expect(plain(secret.innerHTML).replaceAll(LENS, 'it')).toBe(plain(bare.innerHTML).replaceAll('Plain pebble', 'it'));
    expect(within(secret).getByRole('button', { name: `Ask about ${LENS}` })).toBeTruthy();
    await user.click(within(secret).getByRole('link', { name: LENS }));
    await screen.findByRole('dialog', { name: LENS });
    expect(leaksIn(document.body.innerHTML, LENS_WORDS)).toEqual([]);
    expect(document.body.textContent).not.toMatch(/hidden|unidentified|because|50 ?%|share/i);
  });

  // Purpose (L8): the other player's Sell at the same shop, and their Scene, do not change.
  it('changes no mark of another player’s page', async () => {
    await go(s.ctx, 'playerB', m, [m.h.ash], SMITHY);
    const lens = await carries(s.ctx, m, 'far-lens');
    await carries(s.ctx, m, 'twine', 2, m.h.ash);
    const pageOf = async () => {
      await openSell('playerB', m.h.ash, FORGE);
      await rowOf(TWINE);
      const shop = plain(document.body.innerHTML);
      cleanup();
      await onTheScene('playerB', m.h.ash);
      const scene = plain(document.body.innerHTML);
      cleanup();
      return [shop, scene];
    };
    const before = await pageOf();
    const id = await askToSell(s.ctx, m, lens);
    expect(await pageOf()).toEqual(before);
    await namePrice(s.ctx, m, id, { heron: 7 });
    expect(await pageOf()).toEqual(before);
  });
});

describe('a player sells', () => {
  // Purpose (M49): the sum is that of the count, one sale for a double tap, the coins and the pack move, and Undo brings both back.
  it('sells the count for its sum, once, with Undo', async () => {
    await carries(s.ctx, m, 'twine', 3);
    const { user } = await openSell();
    expect(await button(`Sell ${TWINE} ×1, 1 herons`)).toBeTruthy();
    await user.click(await (await sellTable()).findByRole('button', { name: `More ${TWINE}` }));
    twice(await button(`Sell ${TWINE} ×2, 2 herons`));
    expect(await screen.findByText(`Sold ${TWINE} ×2`)).toBeTruthy();
    await user.click(await button('Undo'));
    await waitFor(async () => expect((await rowOf(TWINE)).textContent).toContain(TWINE));
    await waitFor(async () => expect(await packOf(s.ctx, m.h.wren)).toEqual([`${TWINE} ×3`]));
    expect(await coinsOf(s.ctx, m.h.wren)).toEqual({ crown: 2, heron: 5 });
  });
  it('takes the thing and gives the coins', async () => {
    await carries(s.ctx, m, 'twine', 3);
    await openSell();
    twice(await button(`Sell ${TWINE} ×1, 1 herons`));
    expect(await screen.findByText(`Sold ${TWINE}`)).toBeTruthy();
    expect(await packOf(s.ctx, m.h.wren)).toEqual([`${TWINE} ×2`]);
    expect(await coinsOf(s.ctx, m.h.wren)).toEqual({ crown: 2, heron: 6 });
  });

  // Purpose (hard rule 10): the count stops at what they have, and says so.
  it('stops at what they carry', async () => {
    await carries(s.ctx, m, 'twine', 2);
    const { user } = await openSell();
    await user.click(await (await sellTable()).findByRole('button', { name: `More ${TWINE}` }));
    await user.click(await (await sellTable()).findByRole('button', { name: `More ${TWINE}` }));
    expect(await screen.findByText('2 at most.')).toBeTruthy();
  });

  // Purpose: so few that they come to less than the least coin are neither an Ask nor a sale: the row says Nothing, a tap
  // says why and sends nothing, and more of them sell.
  it('says that so few bring nothing, and sells more of them', async () => {
    await carries(s.ctx, m, 'twine', 3);
    const { db: standIn } = await s.signIn('playerA');
    const rpc = standIn.rpc.bind(standIn) as unknown as (name: string, args?: unknown) => Promise<{ data: unknown; error: unknown }>;
    const sent: string[] = [];
    const lessForOne = async (args: unknown) => {
      const answer = await rpc('shop_sale_for_players', args);
      const sale = structuredClone(answer.data) as { rows: { prices: unknown[] }[] };
      sale.rows[0]!.prices[0] = null;
      return { ...answer, data: sale };
    };
    Object.assign(standIn, {
      rpc: (called: string, args?: unknown) => {
        sent.push(called);
        return called === 'shop_sale_for_players' ? lessForOne(args) : rpc(called, args);
      },
    });
    const { user } = await openSell();
    const row = await rowOf(TWINE);
    expect(within(row).getByText('Nothing')).toBeTruthy();
    expect(within(row).queryByRole('button', { name: /^Ask/ })).toBeNull();
    await user.click(await button(`Sell ${TWINE} ×1, Nothing`));
    expect(await screen.findByText('So few bring nothing.')).toBeTruthy();
    expect(sent).not.toContain('sell_in_town_shop');
    expect(sent).not.toContain('ask_town_shop_to_buy');
    // The next tap closes the words.
    await user.click(screen.getByRole('heading', { name: SELL_WORDS.sell }));
    await waitFor(() => expect(screen.queryByText('So few bring nothing.')).toBeNull());
    await user.click(await (await sellTable()).findByRole('button', { name: `More ${TWINE}` }));
    expect(await button(`Sell ${TWINE} ×2, 2 herons`)).toBeTruthy();
  });

  // Purpose: a thing that went from the pack, or that has another price now, is not sold; the database's own words say so
  // with no reason of a price (L7), and the list is read again.
  it.each([
    ['is gone', { code: 'GR427', message: "That isn't there any more. You sold nothing." }],
    ['has another price', { code: 'GR426', message: 'The price is different now. You sold nothing.', details: '{"price": {"bit": 5}}' }],
    ['is an Ask now', { code: 'GR426', message: 'Your GM names the price of this. You sold nothing.', details: '{"price": null}' }],
  ])('sells nothing when the thing %s', async (_when, error) => {
    await carries(s.ctx, m, 'twine', 3);
    const { user, db: standIn } = await openSell();
    const sellIt = await button(`Sell ${TWINE} ×1, 1 herons`);
    const rpc = standIn.rpc.bind(standIn) as (name: string, args?: unknown) => unknown;
    const reads: string[] = [];
    Object.assign(standIn, {
      rpc: (called: string, args?: unknown) => {
        reads.push(called);
        return called === 'sell_in_town_shop' ? Promise.resolve({ data: null, error }) : rpc(called, args);
      },
    });
    await user.click(sellIt);
    expect(await screen.findByText(error.message)).toBeTruthy();
    await waitFor(() => expect(reads).toContain('shop_sale_for_players'));
    expect(await packOf(s.ctx, m.h.wren)).toEqual([`${TWINE} ×3`]);
  });

  // Purpose (M114): with nothing in the pack the pop-up says so and has no table.
  it('says that they carry nothing', async () => {
    await openSell();
    expect(await screen.findByText(SELL_WORDS.nothing)).toBeTruthy();
    expect(screen.queryByRole('table', { name: SELL_WORDS.sell })).toBeNull();
  });

  // Purpose: offline a tap says so and sells nothing.
  it('sells nothing without a connection', async () => {
    await carries(s.ctx, m, 'twine', 1);
    const { user } = await openSell();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await user.click(await button(`Sell ${TWINE} ×1, 1 herons`));
    expect(await screen.findByText(SELL_WORDS.offline)).toBeTruthy();
    expect(await packOf(s.ctx, m.h.wren)).toEqual([`${TWINE} ×1`]);
  });
});

describe('an ask to sell', () => {
  // Purpose: one ask for a double tap; the row then waits, and Take back lets it go.
  it('waits, and can be taken back', async () => {
    await carries(s.ctx, m, 'far-lens');
    const { user } = await openSell('playerA', m.h.wren, FORGE);
    twice(await button(`Ask about ${LENS}`));
    expect(await within(await rowOf(LENS)).findByText(ASK_WORDS.waiting)).toBeTruthy();
    await user.click(await button(`Take back: ${LENS}`));
    expect(await button(`Ask about ${LENS}`)).toBeTruthy();
    expect(await gmSaleAsks(s.ctx, m)).toEqual([]);
  });

  // Purpose: the GM's sum is taken in one tap, and Keep keeps the thing.
  it('is sold for the GM’s sum, or kept', async () => {
    const lens = await carries(s.ctx, m, 'far-lens');
    await offered(s.ctx, m, lens, { heron: 7 });
    const { user } = await openSell('playerA', m.h.wren, FORGE);
    await user.click(await button(`Keep: ${LENS}`));
    expect(await button(`Ask about ${LENS}`)).toBeTruthy();
    await user.click(await button('Undo'));
    twice(await button(`Sell ${LENS} ×1, 7 herons`));
    expect(await screen.findByText(`Sold ${LENS}`)).toBeTruthy();
    expect(await coinsOf(s.ctx, m.h.wren)).toEqual({ crown: 2, heron: 12 });
    expect(await packOf(s.ctx, m.h.wren)).toEqual([]);
  });

  // Purpose: the answer has a tile on the player's Scene, which opens the sum, Keep and Sell.
  it('is answered on the player’s Scene', async () => {
    const lens = await carries(s.ctx, m, 'far-lens');
    await offered(s.ctx, m, lens, { heron: 7 });
    const user = await onTheScene();
    await user.click(await button(ASK_WORDS.answers(SMITHY.name, LENS)));
    const dialog = within(await screen.findByRole('dialog', { name: LENS }));
    expect(dialog.getByText('7 herons')).toBeTruthy();
    await user.click(dialog.getByRole('button', { name: SELL_WORDS.sell }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: LENS })).toBeNull());
    expect(await coinsOf(s.ctx, m.h.wren)).toEqual({ crown: 2, heron: 12 });
  });

  // Purpose: the GM's tile opens the price alone (a sale has no day), says what the thing is, and Offer sends it.
  it('is answered by the GM with a price', async () => {
    const lens = await carries(s.ctx, m, 'far-lens');
    await askToSell(s.ctx, m, lens);
    const { db, user: gm } = await s.signIn('gm');
    const setting = await loadCampaignSetting(db, gm.id, m.h.campaign.id);
    render(
      <ToastHost>
        <CampaignLog db={db} user={gm} campaignId={m.h.campaign.id}>
          <GmNoticesProvider>
            <GmNoticeTiles />
            <GmShopAskNotices db={db} user={gm} campaign={{ id: m.h.campaign.id, name: 'The Fen' }} active setting={setting} />
          </GmNoticesProvider>
        </CampaignLog>
      </ToastHost>,
    );
    const user = userEvent.setup();
    await user.click(await button(new RegExp(`^${m.h.wren.name}.* sells ${LENS} at ${SMITHY.name}`)));
    const dialog = within(await screen.findByRole('dialog', { name: LENS }));
    expect(dialog.getByText('Lens of far fens')).toBeTruthy();
    expect(dialog.queryByRole('button', { name: 'Later' })).toBeNull();
    expect(dialog.getByRole<HTMLInputElement>('textbox', { name: 'herons' }).value).toBe('45');
    fireEvent.change(dialog.getByRole('textbox', { name: 'herons' }), { target: { value: '7' } });
    await user.click(dialog.getByRole('button', { name: 'Offer' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: LENS })).toBeNull());
    expect((await gmSaleAsks(s.ctx, m))![0]).toMatchObject({ state: 'offer', price: { heron: 7 } });
  });
});
