// @vitest-environment jsdom
// What a thing left at a service really is, and what the service answered (#2682; docs/specs/town.md, TWN9, L7 and L8;
// twn-81 and twn-82, approved 2026-12-30), drawn over the scenarios' own town (src/testing/scenarios/leftItems.ts) on the
// stand-in: the GM's pop-up of the thing, the player's list, and the app's own Pack tab. Invented names only. In plain words:
//   * the GM reads what an unidentified thing really is; a thing that players know has no such line;
//   * no page of a player holds the true name: not while the thing waits, not when it is ready, not back in the pack;
//   * the answer is on the Pack tab after Collect, never before, and goes again when the clock is back before the day;
//   * the GM's view as a player shows what that player reads, and no more.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GM_ONLY_LABEL } from '../modules/expedition/personHolds.ts';
import { moveItem } from '../modules/inventory/inventory.ts';
import { buyerOf, carrierOf, type Buying } from '../testing/scenarios/buying.ts';
import { atTheMender, collect, left, MEND_NAME, morning, set, time } from '../testing/scenarios/leftItems.ts';
import { leaksIn, type Who } from '../testing/scenarios/scenario.ts';
import { askFor, boughtThing, QUILL, TRUE_NAME } from '../testing/scenarios/services.ts';
import { standInWorld, type StandInWorld } from '../testing/standInWorld.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { GmTownServices } from './GmTownServices.tsx';
import { KeptAnswers } from './KeptAnswers.tsx';
import { PackPage } from './packPage/PackPage.tsx';
import { PlayerViewContext } from './playerView.ts';
import { TownServices } from './TownServices.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const FACE = 'Cloudy lens';
const TRUTH = 'Lens of far fens';
const SECRET = [...TRUE_NAME, 'Lens of', 'far-lens'];
const ANSWER = 'It names a well.\nThe well is dry.';

let s: StandInWorld;
let m: Buying;

beforeEach(async () => {
  forgetCampaignSetting();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  s = standInWorld();
  m = await atTheMender(s.ctx, { crown: 3, heron: 5 });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const page = () => document.body.innerHTML.replace(/_r_[0-9a-z]+_/g, '_r_');
const glass = async () => boughtThing(s.ctx, 'playerA', await askFor(s.ctx, m, 'An odd glass'));

async function gmOpens(name: string) {
  const { db, user } = await s.signIn('gm');
  const place = { id: null, packId: m.h.packId, entryId: QUILL.key.slice('place:'.length) };
  render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={m.h.campaign.id}>
        <GmTownServices db={db} user={user} campaignId={m.h.campaign.id} townId={m.market.id} at={{ key: QUILL.key, name: QUILL.name, place }} makePlace={() => Promise.reject(new Error('No eye is tapped here'))} onClose={() => undefined} />
      </CampaignLog>
    </ToastHost>,
  );
  await userEvent.setup().click(await screen.findByRole('link', { name }));
  return screen.findByRole('dialog', { name });
}
async function servicesOf() {
  const { db, user } = await s.signIn('playerA');
  render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={m.h.campaign.id}>
        <TownServices db={db} user={user} campaignId={m.h.campaign.id} townId={m.market.id} placeKey={QUILL.key} character={buyerOf(m.h.wren)} onClose={() => undefined} />
      </CampaignLog>
    </ToastHost>,
  );
  await screen.findByText(FACE);
}
/** Wren's Pack tab, or the Party Stash over it, with the pop-up of the thing of that name open: as its player, in the GM's view as its player, or as the GM. */
async function packOpens(name: string, as: 'player' | 'view' | 'gm' = 'player', inStash = false) {
  const { db, user } = await s.signIn(as === 'player' ? 'playerA' : 'gm');
  const nothing = () => undefined;
  render(
    <ToastHost>
      <CampaignLog db={db} user={user} campaignId={m.h.campaign.id}>
        <PlayerViewContext.Provider value={as === 'view' ? { player: 'Sam', character: 'Wren' } : null}>
          <PackPage db={db} user={user} campaign={{ id: m.h.campaign.id, name: 'The Reedmouth Delve' } as OpenCampaign} carrierId={m.h.wren.id} stored={undefined} light={null} onPlayer={nothing} stashOpen={inStash} onStash={nothing} finds={[]} toNew={false} onToNew={nothing} />
        </PlayerViewContext.Provider>
      </CampaignLog>
    </ToastHost>,
  );
  const row = await waitFor(() => {
    const [found] = [...document.querySelectorAll<HTMLElement>('.thing-row__open')].filter((r) => r.textContent.includes(name));
    expect(found).toBeTruthy();
    return found!;
  });
  await userEvent.setup().click(row);
  return screen.findByRole('dialog', { name });
}
/** The pop-up once its own read is answered. */
async function settled(read: ReturnType<typeof vi.spyOn>) {
  await waitFor(() => expect(asked(read).length).toBeGreaterThan(0));
  await act(async () => {
    await Promise.all(asked(read));
  });
}
/** The answers to each ask for what services answered. */
const asked = (read: ReturnType<typeof vi.spyOn>): unknown[] => read.mock.calls.flatMap(([name]: unknown[], n: number) => (name === 'left_item_answers' ? [read.mock.results[n]!.value] : []));
const readsOf = () => vi.spyOn(s.world.db, 'rpc');

describe('what a thing really is', () => {
  // Purpose (twn-81): the GM's pop-up of a thing known by its face says first what it is, spoken as the GM's alone.
  it('is one line in the GM’s pop-up', async () => {
    await left(s.ctx, 'playerA', m, await glass());
    const opened = await gmOpens(FACE);
    const line = within(opened).getByText(`${TRUTH}.`).closest('.gm-line')!;
    expect(within(line as HTMLElement).getByRole('img', { name: GM_ONLY_LABEL })).toBeTruthy();
    expect(line.parentElement!.firstElementChild).toBe(line);
    expect(opened.querySelectorAll('.gm-line')).toHaveLength(1);
  });

  // Purpose: a thing that players know by its name has no such line, and no empty one.
  it('has no line for a thing that players know', async () => {
    await left(s.ctx, 'playerA', m, await boughtThing(s.ctx, 'playerA', await askFor(s.ctx, m, 'A pot of ink')));
    expect((await gmOpens('Oak ink')).querySelector('.gm-line')).toBeNull();
  });

  // Purpose (L7): no page of its player holds the true name, while it waits, on its day with the answer open, and in the pack.
  it('is on no page of a player', async () => {
    const id = await left(s.ctx, 'playerA', m, await glass());
    const clean = (when: string) => {
      expect(page(), when).toContain(FACE);
      expect(leaksIn(page(), SECRET), when).toEqual([]);
      cleanup();
    };
    await servicesOf();
    clean('it waits');
    await set(s.ctx, m, id, 0, ANSWER);
    await servicesOf();
    await userEvent.setup().click(await screen.findByRole('link', { name: FACE }));
    await screen.findByText(/It names a well/);
    clean('it is ready');
    await collect(s.ctx, 'playerA', m, id);
    await within(await packOpens(FACE)).findByText(/It names a well/);
    clean('it is in the pack');
  });
});

describe('the answer on the Pack tab', () => {
  // Purpose (twn-82): after Collect the service's name and the answer stand over the thing's places, line breaks kept.
  it('stands in the thing’s pop-up after Collect', async () => {
    const map = await s.ctx.build.item(m.h.wren, { name: 'Torn map' });
    const id = await left(s.ctx, 'playerA', m, map.id);
    await set(s.ctx, m, id, 0, ANSWER);
    await collect(s.ctx, 'playerA', m, id);
    const opened = await packOpens('Torn map');
    const answer = (await within(opened).findByText(MEND_NAME)).closest('.kept-answer')!;
    expect(answer.textContent).toBe(`${MEND_NAME} ${ANSWER}`);
    expect(answer.compareDocumentPosition(opened.querySelector('.place-tiles')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Purpose (L8): one page of a stack is at the service. The pop-up of the rest is the same, mark for mark, with an answer
  // written and with none, before the day and on it: nothing is there before Collect.
  it('is nowhere on the rest of its stack before Collect', async () => {
    const pages = await s.ctx.build.item(m.h.wren, { name: 'Loose page', qty: 3, stack: 10 });
    const id = await left(s.ctx, 'playerA', m, pages.id);
    const drawn: string[] = [];
    for (const [days, answer] of [[2, ''], [2, ANSWER], [0, ANSWER]] as const) {
      await set(s.ctx, m, id, days, answer);
      const read = readsOf();
      const opened = await packOpens('Loose page');
      await settled(read);
      drawn.push(opened.innerHTML.replace(/_r_[0-9a-z]+_/g, '_r_'));
      expect(leaksIn(page(), ['It names a well', MEND_NAME]), `${days} days, ${answer}`).toEqual([]);
      cleanup();
      read.mockRestore();
    }
    expect(new Set(drawn).size).toBe(1);
  });

  // Purpose (L8): the GM collects the thing for its player before its day. Its pop-up has no answer until that day, then has it.
  it('waits for its day when the GM collected the thing early', async () => {
    const map = await s.ctx.build.item(m.h.wren, { name: 'Torn map' });
    const id = await left(s.ctx, 'playerA', m, map.id);
    await set(s.ctx, m, id, 2, ANSWER);
    await collect(s.ctx, 'gm', m, id);
    const read = readsOf();
    await packOpens('Torn map');
    await settled(read);
    expect(leaksIn(page(), ['It names a well', MEND_NAME])).toEqual([]);
    cleanup();
    read.mockRestore();
    await time(s.ctx, m, morning(2));
    await within(await packOpens('Torn map')).findByText(/It names a well/);
  });

  // Purpose (twn-40): the clock goes back before the ready day, and the answer is hidden again though the thing is collected.
  it('is hidden again when the clock is back before its day', async () => {
    const map = await s.ctx.build.item(m.h.wren, { name: 'Torn map' });
    const id = await left(s.ctx, 'playerA', m, map.id);
    await set(s.ctx, m, id, 1, ANSWER);
    await time(s.ctx, m, morning(1));
    await collect(s.ctx, 'playerA', m, id);
    await time(s.ctx, m, morning(1) - 1);
    const read = readsOf();
    await packOpens('Torn map');
    await settled(read);
    expect(leaksIn(page(), ['It names a well', MEND_NAME])).toEqual([]);
  });

  // Purpose: a thing collected with no answer has no part for one.
  it('leaves nothing for a thing with no answer', async () => {
    const map = await s.ctx.build.item(m.h.wren, { name: 'Torn map' });
    const id = await left(s.ctx, 'playerA', m, map.id);
    await set(s.ctx, m, id, 0, '');
    await collect(s.ctx, 'playerA', m, id);
    const read = readsOf();
    const opened = await packOpens('Torn map');
    await settled(read);
    expect(opened.querySelector('.kept-answer')).toBeNull();
  });
});

describe('when the answers are asked for', () => {
  const FAILED = 'Couldn’t read the answers from services. Check your connection and try again.';

  // Purpose (the last review, 25): a failed read says so with Try again. It says so on every thing alike, also on one with no
  // answer, so it tells nobody that a service answered.
  it('says that they could not be read, and reads them again', async () => {
    const map = await s.ctx.build.item(m.h.wren, { name: 'Torn map' });
    await s.ctx.build.item(m.h.wren, { name: 'Plain pebble' });
    const id = await left(s.ctx, 'playerA', m, map.id);
    await set(s.ctx, m, id, 0, ANSWER);
    await collect(s.ctx, 'playerA', m, id);
    const rpc = s.world.db.rpc.bind(s.world.db) as (name: string, args?: unknown) => unknown;
    let fails = true;
    Object.assign(s.world.db, { rpc: (name: string, args?: unknown) => (fails && name === 'left_item_answers' ? Promise.resolve({ data: null, error: { message: 'no answer' } }) : rpc(name, args)) });
    await within(await packOpens('Plain pebble')).findByText(FAILED);
    cleanup();
    const opened = within(await packOpens('Torn map'));
    await opened.findByText(FAILED);
    fails = false;
    await userEvent.setup().click(opened.getByRole('button', { name: 'Try again' }));
    await opened.findByText(/It names a well/);
    expect(opened.queryByText(FAILED)).toBeNull();
  });

  // Purpose (the last review, 25): a campaign whose setting says nothing of towns makes no such request; with an adventure
  // attached it does, for the adventure's own town can have services.
  it.each([
    ['none in a campaign with no towns', 'setting', 0],
    ['them where an adventure is attached', 'adventure', 1],
  ])('asks for %s', async (_what, kind, times) => {
    await s.ctx.build.item(m.h.wren, { name: 'Torn map' });
    for (const pack of s.world.tables.packs) pack.kind = kind;
    for (const entry of s.world.tables.library_entries.filter((e) => e.kind === 'rulesSet')) {
      entry.data = Object.fromEntries(Object.entries(entry.data as object).filter(([key]) => !['settlement', 'downtime', 'betweenAdventures'].includes(key)));
    }
    forgetCampaignSetting();
    const read = readsOf();
    await packOpens('Torn map');
    await act(async () => {
      await new Promise((done) => setTimeout(done, 20));
    });
    expect(asked(read)).toHaveLength(times);
  });
});

describe('who reads the answer', () => {
  // Purpose: the GM's view as a player asks for that player's answers, so a clock back before the day hides it there too.
  it('is what the player reads in the GM’s view as that player', async () => {
    const map = await s.ctx.build.item(m.h.wren, { name: 'Torn map' });
    const id = await left(s.ctx, 'playerA', m, map.id);
    await set(s.ctx, m, id, 1, ANSWER);
    await time(s.ctx, m, morning(1));
    await collect(s.ctx, 'playerA', m, id);
    await within(await packOpens('Torn map', 'view')).findByText(/It names a well/);
    cleanup();
    await time(s.ctx, m, morning(1) - 1);
    const read = readsOf();
    await packOpens('Torn map', 'view');
    await settled(read);
    expect(leaksIn(page(), ['It names a well', MEND_NAME])).toEqual([]);
    cleanup();
    // On the GM's own page of that pack the GM reads it, as every answer.
    await within(await packOpens('Torn map', 'gm')).findByText(/It names a well/);
  });

  // Purpose: what lies in the Party Stash is nobody's, so in the GM's view as a player its answer is not even asked for.
  it('is not asked for in the stash in the GM’s view as a player', async () => {
    const map = await s.ctx.build.item(m.h.wren, { name: 'Torn map' });
    const id = await left(s.ctx, 'playerA', m, map.id);
    await set(s.ctx, m, id, 0, ANSWER);
    const lineId = await collect(s.ctx, 'playerA', m, id);
    const stash = s.world.tables.locations.find((l) => l.campaign_id === m.h.campaign.id)!;
    await s.ctx.as('playerA', moveItem, { line: { id: lineId, carrier: carrierOf(m.h.wren) }, to: { campaignId: m.h.campaign.id, actorId: null, locationId: String(stash.id), ownerUserId: null, archived: false }, qty: 1, of: 1 });
    const read = readsOf();
    await packOpens('Torn map', 'view', true);
    await act(async () => {
      await new Promise((done) => setTimeout(done, 20));
    });
    expect(asked(read)).toEqual([]);
    expect(leaksIn(page(), ['It names a well', MEND_NAME])).toEqual([]);
  });

  // Purpose: the GM reads every answer; the GM's view as a player reads that player's alone; an answer goes with its thing.
  it('is read by who carries the thing, and by the GM', async () => {
    const map = await s.ctx.build.item(m.h.wren, { name: 'Torn map' });
    const id = await left(s.ctx, 'playerA', m, map.id);
    await set(s.ctx, m, id, 0, ANSWER);
    const lineId = await collect(s.ctx, 'playerA', m, id);
    const reads = async (who: Who, asPlayer?: Who) => {
      const { db } = await s.signIn(who);
      const read = readsOf();
      render(<KeptAnswers on db={db} campaignId={m.h.campaign.id} lineId={lineId} asPlayer={asPlayer && s.ctx.who(asPlayer).userId} />);
      await settled(read);
      const words = document.body.textContent;
      cleanup();
      read.mockRestore();
      return words.includes('It names a well');
    };
    const all = async () => [await reads('playerA'), await reads('playerB'), await reads('gm'), await reads('gm', 'playerA'), await reads('gm', 'playerB')];
    expect(await all()).toEqual([true, false, true, true, false]);
    await s.ctx.as('playerA', moveItem, { line: { id: lineId, carrier: carrierOf(m.h.wren) }, to: carrierOf(m.h.ash), qty: 1, of: 1 });
    expect(await all()).toEqual([false, true, true, false, true]);
  });
});
