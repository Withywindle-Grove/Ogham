// @vitest-environment jsdom
// An item left at a service, on the player's and the GM's pop-ups (#2265; docs/specs/town.md, TWN9, L7 and L8; mockups M78
// and M131 to M134), drawn over the scenarios' own town (src/testing/scenarios/leftItems.ts) on the stand-in. Invented
// names only. In plain words:
//   * a service on an item asks which one, by the names that players read; with none picked it says so and takes nothing;
//   * a double tap leaves one item, and Undo gives the item and the coins back;
//   * the item waits, has its day, is ready, and Collect puts it in the pack with Undo;
//   * before its day the page is the same, mark for mark, whatever the GM wrote (L8); another player's page has no word of it;
//   * the GM reads who left what, sets the days and the answer, also later, or says that it is not available;
//   * the GM's notice stands until the day is set.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import type { CharacterHandle } from '../testing/scenarios/sceneBuilder.ts';
import { buyerOf, coinsOf, packOf, type Buying } from '../testing/scenarios/buying.ts';
import { go } from '../testing/scenarios/inTown.ts';
import { atTheMender, left, MEND_NAME, morning, set, time, WREN } from '../testing/scenarios/leftItems.ts';
import { leaksIn, type Who } from '../testing/scenarios/scenario.ts';
import { boughtThing, askFor, QUILL } from '../testing/scenarios/services.ts';
import { standInWorld, type StandInWorld } from '../testing/standInWorld.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { GmLeftItemNotices } from './GmLeftItemNotices.tsx';
import { GmNoticesProvider, GmNoticeTiles } from './gmNotices.tsx';
import { GmTownServices } from './GmTownServices.tsx';
import { LEFT_WORDS } from './leftItemWords.ts';
import { TownServices } from './TownServices.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const PAY = `Pay ${MEND_NAME}, 1 herons`;
const INK = 'Oak ink';
const ANSWER = 'The third word is a name.';

let s: StandInWorld;
let m: Buying;
/** Wren's pot of ink, bought at the desk. */
let ink: string;

beforeEach(async () => {
  forgetCampaignSetting();
  s = standInWorld();
  m = await atTheMender(s.ctx);
  ink = await boughtThing(s.ctx, 'playerA', await askFor(s.ctx, m, 'A pot of ink'));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function asPlayer(who: Who = 'playerA', character: CharacterHandle = m.h.wren) {
  const { db, user } = await s.signIn(who);
  render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={m.h.campaign.id}>
        <TownServices db={db} user={user} campaignId={m.h.campaign.id} townId={m.market.id} placeKey={QUILL.key} character={buyerOf(character)} onClose={() => undefined} />
      </CampaignLog>
    </ToastHost>,
  );
  await screen.findByRole('dialog', { name: QUILL.name });
  await button('Pay A letter written, 2 herons');
  return userEvent.setup();
}
async function asGm(notices = false) {
  const { db, user } = await s.signIn('gm');
  const place = { id: null, packId: m.h.packId, entryId: QUILL.key.slice('place:'.length) };
  render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={m.h.campaign.id}>
        {notices ? (
          <GmNoticesProvider>
            <GmNoticeTiles />
            <GmLeftItemNotices db={db} user={user} campaignId={m.h.campaign.id} townId={m.market.id} active coins={denominationsOf([])} />
          </GmNoticesProvider>
        ) : (
          <GmTownServices db={db} user={user} campaignId={m.h.campaign.id} townId={m.market.id} at={{ key: QUILL.key, name: QUILL.name, place }} makePlace={() => Promise.reject(new Error('No eye is tapped here'))} onClose={() => undefined} />
        )}
      </CampaignLog>
    </ToastHost>,
  );
  return userEvent.setup();
}
const button = (name: RegExp | string) => screen.findByRole('button', { name });
const page = () => document.body.innerHTML.replace(/_r_[0-9a-z]+_/g, '_r_');
const rowOf = async (name: string) => (await screen.findByText(name)).closest<HTMLElement>('[role="row"]')!;
const pack = async () => (await packOf(s.ctx, m.h.wren)).join();
const coins = () => coinsOf(s.ctx, m.h.wren);

describe('leaving an item', () => {
  // Purpose (M78): the service asks which item; with none picked it says so, and nothing is sent.
  it('asks which item, and says so when none is picked', async () => {
    const user = await asPlayer();
    await user.click(await button(PAY));
    const which = await screen.findByRole('dialog', { name: MEND_NAME });
    await within(which).findByRole('radio', { name: new RegExp(INK) });
    await user.click(within(which).getByRole('button', { name: PAY }));
    await screen.findByText(LEFT_WORDS.pick);
    expect(s.world.tables.town_left_items).toHaveLength(0);
  });

  // Purpose: a double tap leaves one item; it stands first in the list and is out of the pack; Undo gives all back.
  it('leaves one item for a double tap, and Undo gives it back', async () => {
    const before = [await coins(), await pack()];
    const user = await asPlayer();
    await user.click(await button(PAY));
    const which = await screen.findByRole('dialog', { name: MEND_NAME });
    await user.click(await within(which).findByRole('radio', { name: new RegExp(INK) }));
    const pays = within(which).getByRole('button', { name: PAY });
    // Both taps go out before the first is answered.
    pays.click();
    pays.click();
    await screen.findByText(LEFT_WORDS.left(INK));
    expect(s.world.tables.town_left_items).toHaveLength(1);
    const row = await rowOf(INK);
    expect(row.textContent).toContain(MEND_NAME);
    expect(row.textContent).toContain(LEFT_WORDS.waitingForGm);
    expect(row.textContent).toContain('Left here');
    expect(row.parentElement!.firstElementChild).toBe(row);
    expect(await pack()).not.toContain(INK);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect([await coins(), await pack()]).toEqual(before));
  });

  // Purpose (L7): a thing known by its face has its face alone in the list of items: no true name, no mark that more is known.
  it('names a thing by its face alone', async () => {
    await boughtThing(s.ctx, 'playerA', await askFor(s.ctx, m, 'An odd glass'));
    const user = await asPlayer();
    await user.click(await button(PAY));
    const which = await screen.findByRole('dialog', { name: MEND_NAME });
    const glass = await within(which).findByRole('radio', { name: /Cloudy lens/ });
    expect(glass.textContent).toBe('Cloudy lens');
    expect(leaksIn(page(), ['far fens', 'far-lens', 'It sees'])).toEqual([]);
  });

  // Purpose: a character who carries nothing reads so, with no button that pays.
  it('says that there is nothing to leave', async () => {
    s.world.tables.inventory_lines = s.world.tables.inventory_lines.filter((l) => l.actor_id !== m.h.wren.id);
    const user = await asPlayer();
    await user.click(await button(PAY));
    const which = await screen.findByRole('dialog', { name: MEND_NAME });
    await within(which).findByText(LEFT_WORDS.nothing);
    expect(within(which).queryByRole('button', { name: PAY })).toBeNull();
  });
});

describe('an item that waits', () => {
  // Purpose (L8): before its day the page is the same, mark for mark, with an answer written and with none; nothing opens.
  it('draws the same page whether an answer is written or not', async () => {
    const id = await left(s.ctx, 'playerA', m, ink);
    const pages: string[] = [];
    for (const answer of ['', ANSWER]) {
      await set(s.ctx, m, id, 2, answer);
      await asPlayer();
      const row = await rowOf(INK);
      expect(row.textContent).toContain('Ready day 5');
      expect(within(row).queryByRole('link')).toBeNull();
      expect(within(row).queryByRole('button')).toBeNull();
      pages.push(page());
      cleanup();
    }
    expect(pages[1]).toBe(pages[0]);
  });

  // Purpose (M132, M133): on its day it is Ready; its name and Collect open the answer, and Collect puts it in the pack, with Undo.
  it('is collected with its answer on its day', async () => {
    const id = await left(s.ctx, 'playerA', m, ink);
    await set(s.ctx, m, id, 2, ANSWER);
    await time(s.ctx, m, morning(2));
    const user = await asPlayer();
    expect((await rowOf(INK)).textContent).toContain('Ready');
    await user.click(screen.getByRole('link', { name: INK }));
    const opened = await screen.findByRole('dialog', { name: INK });
    expect(opened.textContent).toContain(ANSWER);
    await user.click(within(opened).getByRole('button', { name: 'Collect' }));
    await screen.findByText(LEFT_WORDS.collected(INK));
    await waitFor(() => expect(screen.queryByRole('link', { name: INK })).toBeNull());
    expect(await pack()).toContain(INK);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await button(`Collect ${INK}`);
  });

  // Purpose: ready with no answer, the pop-up has Collect and says nothing of an answer.
  it('says nothing of an answer that was never written', async () => {
    const id = await left(s.ctx, 'playerA', m, ink);
    await set(s.ctx, m, id, 0);
    const user = await asPlayer();
    await user.click(await button(`Collect ${INK}`));
    const opened = await screen.findByRole('dialog', { name: INK });
    expect(within(opened).queryByText(/answer/i)).toBeNull();
    expect(within(opened).getByRole('button', { name: 'Collect' })).toBeTruthy();
  });

  // Purpose (L8): another player in the same place reads the same page, mark for mark, as before anything was left.
  it('tells another player nothing', async () => {
    await go(s.ctx, 'playerB', m, [m.h.ash], QUILL);
    await asPlayer('playerB', m.h.ash);
    const before = page();
    cleanup();
    const id = await left(s.ctx, 'playerA', m, ink);
    await set(s.ctx, m, id, 0, ANSWER);
    await asPlayer('playerB', m.h.ash);
    expect(page()).toBe(before);
    expect(leaksIn(page(), [INK, ANSWER])).toEqual([]);
  });
});

describe('the GM', () => {
  // Purpose (M134): the list has who left what; the days and the answer are saved, and can be changed before it is collected.
  it('sets the days and the answer, and writes it again later', async () => {
    await left(s.ctx, 'playerA', m, ink);
    const user = await asGm();
    const row = await rowOf(INK);
    expect(row.textContent).toContain(WREN);
    expect(row.textContent).toContain(LEFT_WORDS.waitingForYou);
    await user.click(within(row).getByRole('link', { name: INK }));
    const opened = await screen.findByRole('dialog', { name: INK });
    expect(opened.textContent).toContain(`${WREN} leaves it for ${MEND_NAME}.`);
    expect(opened.textContent).toContain('Paid 1 herons');
    await user.click(within(opened).getByRole('button', { name: /^More/ }));
    await user.type(within(opened).getByRole('textbox', { name: 'The answer' }), ANSWER);
    await user.click(within(opened).getByRole('button', { name: 'Save' }));
    await screen.findByText(`${INK} is ready in 2 days`);
    await waitFor(async () => expect((await rowOf(INK)).textContent).toContain('Ready day 5'));
    await user.click(screen.getByRole('link', { name: INK }));
    const again = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'The answer' });
    expect(again.value).toBe(ANSWER);
    expect(within(await screen.findByRole('dialog', { name: INK })).getByText('2 days')).toBeTruthy();
  });

  // Purpose: Not available gives the item and the coins back in one tap, and the row goes.
  it('gives the item and the coins back', async () => {
    const before = [await coins(), await pack()];
    await left(s.ctx, 'playerA', m, ink);
    const user = await asGm();
    await user.click(await screen.findByRole('link', { name: INK }));
    await user.click(await button('Not available'));
    await screen.findByText(`${WREN} has ${INK} and the coins back`);
    await waitFor(() => expect(screen.queryByRole('link', { name: INK })).toBeNull());
    expect([await coins(), await pack()]).toEqual(before);
  });

  // Purpose: the notice names the character, the item and the service, opens the item, and goes when its day is set.
  it('has a notice until the day is set', async () => {
    await left(s.ctx, 'playerA', m, ink);
    const user = await asGm(true);
    await user.click(await button(`${WREN} leaves ${INK} for ${MEND_NAME}.`));
    await screen.findByRole('dialog', { name: INK });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: new RegExp(`leaves ${INK}`) })).toBeNull());
  });
});
