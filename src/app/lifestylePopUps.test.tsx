// @vitest-environment jsdom
// The ways of living in a town, the player's and the GM's pop-up (#2275; docs/specs/town.md, TWN12; L9; pictures M99 to
// M101), drawn over the scenarios' own town on the stand-in. Invented names only. In plain words:
//   * L9: another player's pop-up holds nothing of how a character lives, or that somebody picked a way;
//   * a player picks one way; no coin moves at the tap; the pick stands, and Undo takes it back;
//   * the GM's switch and the option of the setting rules are one setting; it starts off;
//   * the GM sees who lives how; switched off, no circle stands, and the picks are kept.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buyerOf } from '../testing/scenarios/buying.ts';
import type { Inns } from '../testing/scenarios/inns.ts';
import { atHome, COMMON, FANCY, heronsOf, lives, switched, waysFor } from '../testing/scenarios/living.ts';
import type { CharacterHandle } from '../testing/scenarios/sceneBuilder.ts';
import type { Who } from '../testing/scenarios/scenario.ts';
import { standInWorld, type StandInWorld } from '../testing/standInWorld.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { GmLifestylePopUp } from './GmLifestylePopUp.tsx';
import { LifestylePopUp } from './LifestylePopUp.tsx';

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
const sheet = () => screen.findByRole('dialog', { name: 'Lifestyle' });
const settled = () => act(async () => void (await new Promise((done) => setTimeout(done, 30))));

/** That person's pop-up. `character`: a player's. */
async function open(who: Who, character?: CharacterHandle, asPlayer?: Who) {
  const { db, user } = await s.signIn(who);
  forgetCampaignSetting();
  const campaignId = m.h.campaign.id;
  const onClose = vi.fn();
  render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={campaignId}>
        {character ? (
          <LifestylePopUp db={db} user={user} campaignId={campaignId} character={{ ...buyerOf(character), name: 'Wren' }} onClose={onClose} {...(asPlayer ? { player: s.ctx.who(asPlayer).userId } : {})} />
        ) : (
          <GmLifestylePopUp db={db} user={user} campaignId={campaignId} onClose={onClose} />
        )}
      </CampaignLog>
    </ToastHost>,
  );
  return { user: userEvent.setup({ delay: null }), onClose, asks: vi.spyOn(db, 'rpc') };
}
const way = (name: string) => screen.findByRole('radio', { name: new RegExp(`^${name}`) });
const choose = () => screen.getByRole('button', { name: 'Choose' });

describe('what another player reads (L9)', () => {
  // Purpose: the pop-up of another player is the same, mark for mark, before and after Wren picked a way.
  it('says nothing of how another character lives', async () => {
    m = await atHome(s.ctx);
    const pages: string[] = [];
    for (const picked of [false, true]) {
      if (picked) await lives(s.ctx, m, FANCY);
      await open('playerB', m.h.ash);
      await way('Common');
      await settled();
      pages.push((await sheet()).innerHTML.replace(/#?:?_?r_?\w+:?/g, '#'));
      cleanup();
    }
    expect(pages[1]).toBe(pages[0]);
    expect(pages[1]).not.toMatch(/Wren of/);
  });
});

describe('the player’s pop-up', () => {
  // Purpose (M99): every way with its price of a day, a dash for none; nothing is picked at the start, and Choose says so.
  it('lists the ways, and asks for a pick first', async () => {
    m = await atHome(s.ctx);
    const { user, onClose } = await open('playerA', m.h.wren);
    expect((await way('Poor')).closest('label')!.textContent).toMatch(/Poor–Straw and thin soup\./);
    expect((await way('Common')).closest('label')!.textContent).toMatch(/2\sheron/);
    expect(screen.getAllByRole('radio').filter((one) => (one as HTMLInputElement).checked)).toEqual([]);
    await user.click(choose());
    expect(await screen.findByText('Pick a way to live first.')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    expect((await waysFor(s.ctx, 'playerA', m))!.mine).toBeNull();
  });

  // Purpose: one tap on a way and one on Choose: the pick is kept and no coin moves; Undo takes the pick back.
  it('picks a way, takes no coin, and undoes it', async () => {
    m = await atHome(s.ctx);
    const before = await heronsOf(s.ctx, m);
    const { user, onClose, asks } = await open('playerA', m.h.wren);
    await user.click(await way('Fancy'));
    await user.dblClick(choose());
    expect(await screen.findByText('Wren lives this way now: Fancy.')).toBeTruthy();
    expect(onClose).toHaveBeenCalled();
    expect(asks.mock.calls.filter(([name]) => name === 'pick_lifestyle')).toHaveLength(1);
    expect((await waysFor(s.ctx, 'playerA', m))!.mine).toBe(FANCY);
    expect(await heronsOf(s.ctx, m)).toBe(before);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect((await waysFor(s.ctx, 'playerA', m))!.mine).toBeNull());
  });

  // Purpose: the way that was picked before stands picked; Choose on it closes and writes nothing.
  it('opens on the pick, and sends nothing for the same one', async () => {
    m = await atHome(s.ctx);
    await lives(s.ctx, m, COMMON);
    const { user, onClose, asks } = await open('playerA', m.h.wren);
    await waitFor(async () => expect(((await way('Common')) as HTMLInputElement).checked).toBe(true));
    await user.click(choose());
    expect(onClose).toHaveBeenCalled();
    expect(asks.mock.calls.filter(([name]) => name === 'pick_lifestyle')).toEqual([]);
  });

  // Purpose: the GM's view as a player shows that player's own pick.
  it('is the same in the GM’s view as the player', async () => {
    m = await atHome(s.ctx);
    await lives(s.ctx, m, COMMON);
    await open('gm', m.h.wren, 'playerA');
    await waitFor(async () => expect(((await way('Common')) as HTMLInputElement).checked).toBe(true));
  });

  // Purpose: a rule that was switched off while the pop-up is open refuses the pick with words, and nothing is kept.
  it('says that the rule is off, and keeps nothing', async () => {
    m = await atHome(s.ctx);
    const { user, onClose } = await open('playerA', m.h.wren);
    await user.click(await way('Fancy'));
    await switched(s.ctx, m, false);
    await s.signIn('playerA');
    await user.click(choose());
    expect(await screen.findByText('There is nothing to choose here now.')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  // Purpose: with no connection the tap says so, and sends nothing.
  it('needs a connection', async () => {
    m = await atHome(s.ctx);
    const { user, asks } = await open('playerA', m.h.wren);
    await user.click(await way('Fancy'));
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await user.click(choose());
    expect(await screen.findByText('You’re offline. Choose when you’re back.')).toBeTruthy();
    expect(asks.mock.calls.filter(([name]) => name === 'pick_lifestyle')).toEqual([]);
  });
});

describe('the GM’s pop-up', () => {
  const toggle = () => screen.findByRole('switch', { name: 'Players pay by lifestyle' });
  const rowOf = async (name: string) => within(await sheet()).getByText(name, { exact: true }).closest('li')!;
  const link = async () => (await s.ctx.stored('campaign_packs', { campaign_id: m.h.campaign.id, pack_id: m.h.packId }))[0]!.option_choices;

  // Purpose (M101, M100): it starts off, with every way in the list; a tap moves the option of the setting rules, and a second tap puts it back.
  it('switches the option of the setting rules, and starts off', async () => {
    m = await atHome(s.ctx, { on: false });
    const { user } = await open('gm');
    expect((await toggle()).getAttribute('aria-checked')).toBe('false');
    expect((await sheet()).querySelectorAll('li')).toHaveLength(4);
    await user.click(await toggle());
    await waitFor(async () => expect((await toggle()).getAttribute('aria-checked')).toBe('true'));
    expect(await link()).toMatchObject({ 'fen-living': 'on' });
    await new Promise((done) => setTimeout(done, 450));
    await user.click(await toggle());
    await waitFor(async () => expect((await toggle()).getAttribute('aria-checked')).toBe('false'));
    expect(await link()).toMatchObject({ 'fen-living': 'off' });
  });

  // Purpose: who lives how stands under the way; switched off, no circle stands, and the pick is there again after.
  it('shows who lives how, and keeps the picks while it is off', async () => {
    m = await atHome(s.ctx);
    await lives(s.ctx, m, FANCY);
    const { user } = await open('gm');
    await waitFor(async () => expect(within(await rowOf('Fancy')).getByRole('img', { name: WREN })).toBeTruthy());
    expect(screen.getAllByRole('img', { name: WREN })).toHaveLength(1);
    await user.click(await toggle());
    await waitFor(() => expect(screen.queryByRole('img', { name: WREN })).toBeNull());
    await new Promise((done) => setTimeout(done, 450));
    await user.click(await toggle());
    await waitFor(async () => expect(within(await rowOf('Fancy')).getByRole('img', { name: WREN })).toBeTruthy());
  });
});
