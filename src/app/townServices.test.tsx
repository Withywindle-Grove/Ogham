// @vitest-environment jsdom
// The services' pop-ups (#2264; docs/specs/town.md, TWN9, L8 and L15; mockup M77), drawn over the scenarios' own town
// (src/testing/scenarios/services.ts) on the stand-in. Invented names only. In plain words:
//   * a player reads the lines with a price button, the unit under the name, and the book's words where there is no price;
//   * a hidden line is nowhere: the page is the same, mark for mark, with hidden lines in the pack and without them;
//   * a tap pays once, says so with Undo, and Undo gives the coins back; a line that sells a thing puts it in the pack;
//   * too little coin, another price, a line that is gone and no connection each say why, and take nothing;
//   * a read that fails says so and tries again; it never reads as a place with nothing;
//   * the GM reads every line, with an eye where a hidden line names an item, and none where it has no item.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import { serviceRowId } from '../modules/expedition/bookRowShows.ts';
import { placeFromPack } from '../modules/expedition/placeFromPack.ts';
import { readableEntryAtHand } from '../modules/expedition/placePlay.ts';
import { buyerOf, coinsOf, packOf, type Buying } from '../testing/scenarios/buying.ts';
import { atTheScribe, HALL, HIDDEN_LINES, NETS, openLine, QUILL, TELLER, TRUE_NAME, update, WHISPER } from '../testing/scenarios/services.ts';
import { leaksIn } from '../testing/scenarios/scenario.ts';
import { standInWorld, type StandInWorld } from '../testing/standInWorld.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { GmTownServices } from './GmTownServices.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { SERVICE_WORDS } from './serviceWords.ts';
import { SHOP_WORDS } from './shopRows.ts';
import type { GmsCounterAt } from './townCounters.tsx';
import { TownServices } from './TownServices.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let s: StandInWorld;
let m: Buying;
let makePlace: GmsCounterAt['makePlace'];

beforeEach(async () => {
  forgetCampaignSetting();
  s = standInWorld();
  m = await atTheScribe(s.ctx);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type At = typeof QUILL;
async function asPlayer(at: At = QUILL) {
  const { db, user } = await s.signIn('playerA');
  const onClose = vi.fn();
  render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={m.h.campaign.id}>
        <TownServices db={db} user={user} campaignId={m.h.campaign.id} townId={m.market.id} placeKey={at.key} character={buyerOf(m.h.wren)} onClose={onClose} />
      </CampaignLog>
    </ToastHost>,
  );
  return { user: userEvent.setup(), onClose };
}
async function asGm(at: At = QUILL) {
  const { db, user } = await s.signIn('gm');
  const place = at.key.startsWith('place:') ? { id: null, packId: m.h.packId, entryId: at.key.slice('place:'.length) } : null;
  // The page's own way to make its place, which knows the campaign's regional tables.
  makePlace = vi.fn(async () => {
    const entry = await readableEntryAtHand(db, { userId: user.id, campaignId: m.h.campaign.id }, m.h.packId, place!.entryId);
    return runCommand(createAppRegistry(), db, user, placeFromPack, { campaignId: m.h.campaign.id, entry: entry!, regionalTables: {} });
  });
  render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={m.h.campaign.id}>
        <GmTownServices db={db} user={user} campaignId={m.h.campaign.id} townId={m.market.id} at={{ key: at.key, name: at.name, place }} makePlace={makePlace} onClose={() => undefined} />
      </CampaignLog>
    </ToastHost>,
  );
  return userEvent.setup();
}
const rowOf = async (name: string) => (await screen.findByText(name)).closest<HTMLElement>('tr, [role="row"], li')!;
const button = (name: RegExp | string) => screen.findByRole('button', { name });
/** The page as it is drawn, less the ids that React numbers. */
const page = () => document.body.innerHTML.replace(/_r_[0-9a-z]+_/g, '_r_');
const wrensCoins = () => coinsOf(s.ctx, m.h.wren);

describe('the services, as a player reads them', () => {
  // Purpose: each line has one button with its price, the unit stands with the name, and a price with two ends or in words is the book's words with Ask in the button's place (#2680).
  it('shows the price in the button, the unit, and the words of a price that is an Ask', async () => {
    await asPlayer();
    await button('Pay A letter written, 2 herons');
    expect((await rowOf('A letter written')).textContent).toContain('page');
    const asked = await rowOf('A letter read');
    expect(asked.textContent).toContain('Ask the scribe');
    expect(within(asked).getByRole('button').getAttribute('aria-label')).toBe('Ask for A letter read');
    expect(await button('Buy A pot of ink, 1 herons')).toBeTruthy();
  });

  // Purpose (L8, L15): with hidden lines in the pack the player's page is the same, mark for mark, as with none of them there.
  it('draws the same page with hidden lines and without', async () => {
    const gone = ['Forged seal', 'Whispered name', 'Moot oath'];
    const pages: string[] = [];
    for (const at of [QUILL, HALL]) {
      await asPlayer(at);
      await (at === QUILL ? button(/^Pay A letter written/) : screen.findByText(SERVICE_WORDS.none));
      await screen.findByRole('dialog', { name: at.name });
      pages.push(page());
      cleanup();
    }
    for (const shown of pages) expect(leaksIn(shown, [...HIDDEN_LINES, ...TRUE_NAME])).toEqual([]);
    // The second world never had the hidden lines.
    forgetCampaignSetting();
    s = standInWorld();
    m = await atTheScribe(s.ctx);
    await update(s.ctx, m, { gone });
    await asPlayer(QUILL);
    await button(/^Pay A letter written/);
    await screen.findByRole('dialog', { name: QUILL.name });
    expect(page()).toBe(pages[0]);
  });

  // Purpose (L15): a place that is a shop alone, whose service lines are all hidden, reads as a place with none.
  it('says the same words for a shop with hidden lines as for a place with none', async () => {
    await asPlayer(NETS);
    await screen.findByText(SERVICE_WORDS.none);
    expect(leaksIn(page(), HIDDEN_LINES)).toEqual([]);
  });

  // Purpose: a tap on a name opens the book's words on the line, with the button that pays; a payment there shuts it.
  it('opens the words of a line, and pays there', async () => {
    const { user } = await asPlayer();
    await user.click(await screen.findByRole('link', { name: 'A letter written' }));
    const details = await screen.findByRole('dialog', { name: 'A letter written' });
    expect(details.textContent).toContain('In a fair hand.');
    await user.click(within(details).getByRole('button', { name: 'Pay A letter written, 2 herons' }));
    await screen.findByText('Paid for A letter written');
    expect(screen.queryByRole('dialog', { name: 'A letter written' })).toBeNull();
  });

  // Purpose: two quick taps pay once, also when the first is answered before the second.
  it('pays once for a double tap', async () => {
    const { user } = await asPlayer();
    await user.dblClick(await button('Pay A letter written, 2 herons'));
    await waitFor(() => expect(s.world.tables.events.some((e) => e.type === 'service.pay')).toBe(true));
    expect(new Set(s.world.tables.events.filter((e) => e.type === 'service.pay').map((e) => e.request_id)).size).toBe(1);
  });

  // Purpose: the coins go with the tap, and the toast's Undo gives them back.
  it('takes the coins, and Undo gives them back', async () => {
    const { user } = await asPlayer();
    const before = await wrensCoins();
    await user.click(await button('Pay A letter written, 2 herons'));
    await screen.findByText('Paid for A letter written');
    expect(await wrensCoins()).not.toEqual(before);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await wrensCoins()).toEqual(before));
  });

  // Purpose: a line that sells a thing puts it in the pack.
  it('buys the thing of a line that sells one', async () => {
    const { user } = await asPlayer();
    await user.click(await button('Buy A pot of ink, 1 herons'));
    await screen.findByText('Bought A pot of ink');
    expect((await packOf(s.ctx, m.h.wren)).join()).toContain('Oak ink');
  });

  // Purpose: with too little coin the button stays, says what is missing, and takes nothing.
  it('says how much coin is missing', async () => {
    const purse = s.world.tables.purses.find((p) => p.actor_id === m.h.wren.id)!;
    purse.coins = { heron: 1 };
    const { user } = await asPlayer();
    await user.click(await button('Pay A letter written, 2 herons'));
    await screen.findByText('You need 1 herons more.');
    expect(await button('Pay A letter written, 2 herons')).toBeTruthy();
    expect(await wrensCoins()).toEqual({ heron: 1 });
  });

  // Purpose: a price that moved since the page was read takes nothing, says so, and the button has the new price.
  it('draws the new price after a refusal', async () => {
    const { user } = await asPlayer();
    const old = await button('Pay A letter written, 2 herons');
    const line = s.world.tables.library_entries.find((e) => e.kind === 'shop' && e.pack_entry_id === 'scribe')!.data as { services: { id: string; price: unknown }[] };
    line.services.find((l) => l.id === 'letter')!.price = { heron: 4 };
    await user.click(old);
    await screen.findByText(/The price is different now/);
    expect(await button('Pay A letter written, 4 herons')).toBeTruthy();
    expect(s.world.tables.events.some((e) => e.type === 'service.pay')).toBe(false);
  });

  // Purpose: a line that is gone since the page was read takes nothing and leaves the list.
  it('takes a line that is gone off the list', async () => {
    const { user } = await asPlayer();
    const old = await button('Pay A letter written, 2 herons');
    const line = s.world.tables.library_entries.find((e) => e.kind === 'shop' && e.pack_entry_id === 'scribe')!.data as { services: { id: string }[] };
    line.services = line.services.filter((l) => l.id !== 'letter');
    await user.click(old);
    await screen.findByText(/here now. You paid nothing/);
    await waitFor(() => expect(screen.queryByText('A letter written')).toBeNull());
  });

  // Purpose: offline a tap sends nothing and says when to pay.
  it('pays nothing offline', async () => {
    const { user } = await asPlayer();
    const pay = await button('Pay A letter written, 2 herons');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const sent = vi.spyOn(s.world.db, 'rpc');
    await user.click(pay);
    await screen.findByText(SHOP_WORDS.offline);
    expect(sent.mock.calls.filter(([name]) => String(name) === 'pay_town_service')).toEqual([]);
  });

  // Purpose (cs-55): a read with no answer says so and tries again; it never says that there is nothing.
  it('says that it couldn’t read, and tries again', async () => {
    const rpc = s.world.db.rpc.bind(s.world.db);
    let down = true;
    vi.spyOn(s.world.db, 'rpc').mockImplementation(((name: string, args: unknown) => (down && name === 'town_services_for_players' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : rpc(name as never, args as never))) as never);
    const { user } = await asPlayer();
    expect((await screen.findByRole('alert')).textContent).toMatch(/Couldn’t read the services/);
    expect(screen.queryByText(SERVICE_WORDS.none)).toBeNull();
    down = false;
    await user.click(await button('Try again'));
    await button('Pay A letter written, 2 herons');
  });

  // Purpose: a common service of the setting, which has no place, is read and paid from any page of the town.
  it('pays for a service of the setting', async () => {
    const { user } = await asPlayer(TELLER);
    await user.click(await button(/^Pay Bone teller/));
    await screen.findByText('Paid for Bone teller');
  });
});

describe('the services, as the GM reads them', () => {
  // Purpose: every line is there with no button that pays; the hidden line that names an item has an eye, the one with none has not.
  it('shows each line, and an eye only where a hidden line names an item', async () => {
    await asGm();
    await rowOf('A letter written');
    expect(screen.queryByRole('button', { name: /^(Pay|Buy)/ })).toBeNull();
    expect(screen.getAllByRole('switch').map((eye) => eye.getAttribute('aria-label'))).toEqual(['Show players: Forged seal']);
    expect((await rowOf('Whispered name')).querySelector('[role="switch"]')).toBeNull();
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false');
    expect(WHISPER).toBe(serviceRowId('scribe', 'whisper'));
  });

  // Purpose: the eye opens the line to players, on a place with no row in the campaign too, and a second tap shuts it.
  it('opens a line to players and shuts it again', async () => {
    const user = await asGm(HALL);
    await rowOf('Moot oath');
    cleanup();
    const quill = await asGm(QUILL);
    void user;
    await quill.click(await screen.findByRole('switch'));
    await waitFor(() => expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true'));
    // The place is made as the town's page makes it, with the campaign's regional tables (the last review, 19).
    expect(makePlace).toHaveBeenCalledTimes(1);
    await act(async () => {
      await s.signIn('playerA');
    });
    cleanup();
    await asPlayer();
    await button(/^(Pay|Buy) Forged seal/);
    cleanup();
    const again = await asGm();
    await waitFor(() => expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true'));
    await again.click(screen.getByRole('switch'));
    await waitFor(() => expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false'));
  });

  // Purpose (the last review, 19): the campaign's settings hold its units of time. With no answer for them nothing is taken
  // as read: the pop-up says so, and Try again brings the lines.
  it('says that it could not be read when the settings get no answer', async () => {
    const { db: standIn } = await s.signIn('gm');
    const from = standIn.from.bind(standIn) as (table: string) => { select: (columns: string) => unknown };
    let fails = true;
    const answer = Promise.resolve({ data: null, error: { message: 'no answer' } });
    const none: Record<string, unknown> = { then: answer.then.bind(answer) };
    for (const step of ['eq', 'maybeSingle', 'single']) none[step] = () => none;
    const stub = vi.spyOn(standIn, 'from').mockImplementation(((table: string) => {
      const rows = from(table);
      return fails && table === 'campaigns' ? { ...rows, select: (columns: string) => (columns === 'settings' ? none : rows.select(columns)) } : rows;
    }) as never);
    const user = await asGm();
    expect(await screen.findByText('Couldn’t read the services. Check your connection and try again.')).toBeTruthy();
    fails = false;
    await user.click(await button('Try again'));
    await rowOf('A letter written');
    stub.mockRestore();
  });

  // Purpose: the hidden lines of a place that is a shop alone stand in the shop's pop-up, so none is drawn here.
  it('draws no line of a place that is a shop alone', async () => {
    await openLine(s.ctx, m, NETS, serviceRowId('nets', 'tarred-map'));
    await asGm(NETS);
    await screen.findByText(SERVICE_WORDS.none);
    expect(leaksIn(page(), ['Tarred map', 'Back room'])).toEqual([]);
  });
});
