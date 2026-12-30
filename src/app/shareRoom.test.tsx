// @vitest-environment jsdom
// Share a room at an inn (#2270; docs/specs/town.md, TWN11, L9 and L10; pictures M92 and M93): on the scenarios' inn, the
// Heron Rest, with a long room of three beds, a pair of two and a nook of two. Invented names only.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { restHere } from '../modules/requests/townRest.ts';
import { innScreen, type InnScreen } from '../testing/innScreens.tsx';
import { buyerOf } from '../testing/scenarios/buying.ts';
import { ask, innFor, leaveIt, REST, shareWith, taken } from '../testing/scenarios/inns.ts';
import { go } from '../testing/scenarios/inTown.ts';
import type { CharacterHandle } from '../testing/scenarios/sceneBuilder.ts';
import type { Who } from '../testing/scenarios/scenario.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => ({ registry: (await import('./commandRegistry.ts')).createAppRegistry() }));

afterEach(() => {
  cleanup();
  forgetCampaignSetting();
  vi.restoreAllMocks();
});

const room = (id: string, name: string, sleeps: number) => ({ id, name, price: { heron: 1 }, innList: 'lodging', sleeps });
const ROOMS = [room('long', 'The long room', 3), room('pair', 'The pair', 2), room('nook', 'The nook', 2)];

interface Party extends InnScreen {
  cy: CharacterHandle;
  moss: CharacterHandle;
}
/** Wren and Moss are Player A's, Ash and Cy Player B's; all four stand in the inn. */
async function party(): Promise<Party> {
  const s = await innScreen({ rooms: ROOMS });
  const cy = await s.ctx.build.character(s.m.h.campaign, { owner: 'playerB', name: 'Cy' });
  const moss = await s.ctx.build.character(s.m.h.campaign, { owner: 'playerA', name: 'Moss' });
  await go(s.ctx, 'playerA', s.m, [moss], REST);
  await go(s.ctx, 'playerB', s.m, [s.m.h.ash, cy], REST);
  return { ...s, cy, moss };
}
const roomFor = async (s: Party, who: Who, character: CharacterHandle, name: string) => taken(s.ctx, who, { ...(await ask(s.ctx, s.m, name)), buyer: buyerOf(character) });
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const tap = async (name: string | RegExp) => fireEvent.click(await button(name));
const inn = () => screen.getByRole('dialog', { name: 'Lodgings and food' });
const share = () => screen.findByRole('dialog', { name: 'Share the room' });
const circles = (of: HTMLElement) => within(of).queryAllByRole('img').map((one) => one.getAttribute('aria-label'));
const mySharers = async (s: Party) => (await innFor(s.ctx, s.m))!.mine!.sharerIds;
const WREN = 'Wren of the Lantern Wardens';
const ASH = 'Ash of the Reedmouth';

describe('who sleeps in which room (L10)', () => {
  // Purpose: three rooms are taken and two are shared; a player who shares one sees the circles of that one alone, and
  // the page is the same, mark for mark, as when the other two rooms are free.
  it('shows the circles of the one room that the reader shares, and nothing of the others', async () => {
    const pages: string[] = [];
    for (const others of [false, true]) {
      const s = await party();
      const long = await roomFor(s, 'playerA', s.m.h.wren, 'The long room');
      await shareWith(s.ctx, 'playerA', s.m.h.wren, long, [s.m.h.ash]);
      if (others) {
        const rook = await s.ctx.build.character(s.m.h.campaign, { owner: 'gm', name: 'Rook' });
        await go(s.ctx, 'gm', s.m, [rook], REST);
        const pair = await roomFor(s, 'playerA', s.moss, 'The pair');
        await shareWith(s.ctx, 'playerA', s.moss, pair, [rook]);
        await roomFor(s, 'playerB', s.cy, 'The nook');
      }
      await s.openAsPlayer({ who: 'playerB', character: s.m.h.ash, name: 'Ash' });
      await button('Staying in The long room');
      expect(circles(inn())).toEqual([WREN, ASH]);
      expect(inn().textContent).not.toMatch(/Moss|Rook|Cy/);
      pages.push(inn().innerHTML.replace(/#?:?r\w+:?|[0-9a-f]{8}-[0-9a-f-]{27}/g, '#'));
      cleanup();
      forgetCampaignSetting();
    }
    expect(pages[1]).toBe(pages[0]);
  });

  // Purpose (L9): a character who has a room of their own is a circle like any other, and the share says nothing of it.
  it('never tells the one who pays that a character has a room of their own', async () => {
    const said: string[] = [];
    for (const own of [false, true]) {
      const s = await party();
      if (own) await roomFor(s, 'playerB', s.m.h.ash, 'The pair');
      await roomFor(s, 'playerA', s.m.h.wren, 'The long room');
      await s.openAsPlayer();
      await tap('Share');
      const open = await share();
      await within(open).findByRole('button', { name: ASH });
      const before = open.textContent;
      await tap(ASH);
      fireEvent.click(within(open).getByRole('button', { name: 'Share' }));
      const toast = await screen.findByText(/^Wren shares/);
      said.push(`${before}|${toast.textContent}`);
      expect(await mySharers(s)).toEqual([s.m.h.ash.id]);
      cleanup();
      forgetCampaignSetting();
    }
    expect(said[1]).toBe(said[0]);
  });
});

describe('sharing', () => {
  // Purpose (M93): the pop-up shows the others in this town, sends all who are picked at once, and Undo takes them out.
  it('shares the room with everyone who is picked, and undoes it', async () => {
    const s = await party();
    await roomFor(s, 'playerA', s.m.h.wren, 'The long room');
    await s.openAsPlayer();
    await tap('Share');
    const open = await share();
    expect((await within(open).findAllByRole('button', { pressed: false })).map((one) => one.getAttribute('aria-label'))).toEqual([ASH, 'Cy', 'Moss']);
    expect(within(open).getByText('3 beds')).toBeTruthy();
    await tap(ASH);
    await tap('Moss');
    fireEvent.click(within(open).getByRole('button', { name: 'Share' }));
    expect(await screen.findByText(`Wren shares The long room with ${ASH} and Moss.`)).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Share the room' })).toBeNull();
    await waitFor(() => expect(circles(inn())).toEqual([WREN, ASH, 'Moss']));
    await tap('Undo');
    await waitFor(() => expect(circles(inn())).toEqual([]));
    expect(await mySharers(s)).toEqual([]);
  });

  // Purpose: who shares now is picked already; a tap on a circle takes that one out, and the rest stay.
  it('opens on those who share now, and takes one out', async () => {
    const s = await party();
    const long = await roomFor(s, 'playerA', s.m.h.wren, 'The long room');
    await shareWith(s.ctx, 'playerA', s.m.h.wren, long, [s.m.h.ash, s.moss]);
    await s.openAsPlayer();
    await tap('Share');
    const open = await share();
    expect((await within(open).findAllByRole('button', { pressed: true })).map((one) => one.getAttribute('aria-label'))).toEqual([ASH, 'Moss']);
    await tap(ASH);
    fireEvent.click(within(open).getByRole('button', { name: 'Share' }));
    expect(await screen.findByText('Wren shares The long room with Moss.')).toBeTruthy();
    expect(await mySharers(s)).toEqual([s.moss.id]);
  });

  // Purpose: with nobody left the room is the character's alone, in words that name nobody.
  it('says so when the last one is taken out', async () => {
    const s = await party();
    const long = await roomFor(s, 'playerA', s.m.h.wren, 'The long room');
    await shareWith(s.ctx, 'playerA', s.m.h.wren, long, [s.moss]);
    await s.openAsPlayer();
    await tap('Share');
    const open = await share();
    await within(open).findByRole('button', { name: 'Moss', pressed: true });
    await tap('Moss');
    fireEvent.click(within(open).getByRole('button', { name: 'Share' }));
    expect(await screen.findByText('Wren has The long room alone.')).toBeTruthy();
    expect(await mySharers(s)).toEqual([]);
  });

  // Purpose: with too few beds the database refuses in its own words, nothing changes, and what was picked stands.
  it('says as it stands that there are not enough beds', async () => {
    const s = await party();
    await roomFor(s, 'playerA', s.m.h.wren, 'The pair');
    await s.openAsPlayer();
    await tap('Share');
    const open = await share();
    await within(open).findByRole('button', { name: ASH });
    await tap(ASH);
    await tap('Cy');
    fireEvent.click(within(open).getByRole('button', { name: 'Share' }));
    expect(await screen.findByText("There aren't enough beds in that room: it has 2.")).toBeTruthy();
    expect(within(open).getAllByRole('button', { pressed: true })).toHaveLength(2);
    expect(await mySharers(s)).toEqual([]);
  });

  // Purpose: nobody picked and nobody to take out sends nothing and says what to do.
  it('asks for a pick first', async () => {
    const s = await party();
    await roomFor(s, 'playerA', s.m.h.wren, 'The pair');
    await s.openAsPlayer();
    await tap('Share');
    const open = await share();
    await within(open).findByRole('button', { name: ASH });
    s.asked.length = 0;
    fireEvent.click(within(open).getByRole('button', { name: 'Share' }));
    expect(await screen.findByText('Pick who shares the room first.')).toBeTruthy();
    expect(s.asked).toEqual([]);
  });

  // Purpose: a read with no answer says so and tries again; it never reads as a town with nobody in it.
  it('says that the people could not be read, and tries again', async () => {
    const s = await party();
    await roomFor(s, 'playerA', s.m.h.wren, 'The pair');
    await s.openAsPlayer();
    s.answer('town_whereabouts', () => Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }));
    await tap('Share');
    expect(await screen.findByText('Couldn’t read who is in this town. Check your connection and try again.')).toBeTruthy();
    s.answer('town_whereabouts', null);
    await tap('Try again');
    expect(await button(ASH)).toBeTruthy();
  });
});

describe('a rest from the inn (#2273)', () => {
  // Purpose (M92, M124): one who has a room here, or shares one, has Rest here under the rooms; without a room there is none.
  it('opens Rest here for one who has a room here or shares one', async () => {
    const s = await party();
    await s.openAsPlayer();
    await button('Take The attic');
    expect(screen.queryByRole('button', { name: 'Rest here' })).toBeNull();
    cleanup();
    const pair = await roomFor(s, 'playerA', s.m.h.wren, 'The pair');
    await shareWith(s.ctx, 'playerA', s.m.h.wren, pair, [s.m.h.ash]);
    for (const over of [{}, { who: 'playerB', character: s.m.h.ash, name: 'Ash' }] as const) {
      await s.openAsPlayer(over);
      await tap('Rest here');
      expect(await screen.findByRole('dialog', { name: 'Rest here' })).toBeTruthy();
      expect(await screen.findByRole('radio', { name: /^Sleep/ })).toBeTruthy();
      cleanup();
    }
  });

  // Purpose (M129): the GM reads who rests between the rooms and the food, and nothing of it while nobody rests.
  it('shows the GM who rests, between the rooms and the food', async () => {
    const s = await party();
    await roomFor(s, 'playerA', s.m.h.wren, 'The pair');
    await s.openAsGm();
    await screen.findByRole('table', { name: 'Food and more' });
    await waitFor(() => expect(s.asked).toContain('town_rests_for_gm'));
    expect(screen.queryByRole('heading', { name: 'Resting' })).toBeNull();
    cleanup();
    await s.ctx.as('playerA', restHere, { guest: buyerOf(s.m.h.wren), kind: 'sleep' });
    await s.openAsGm();
    const heading = await screen.findByRole('heading', { name: 'Resting' });
    const after = (one: Element, other: Element) => Boolean(one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(after(screen.getByRole('table', { name: 'Rooms' }), heading)).toBe(true);
    expect(after(heading, screen.getByRole('table', { name: 'Food and more' }))).toBe(true);
    expect(await button(`End the rest of ${WREN}`)).toBeTruthy();
  });
});

describe('when there is no Share', () => {
  // Purpose: a room with one bed, a room that names no beds, no room, and a room that another pays for have no Share.
  it('has no Share without a second bed, or in a room of another', async () => {
    const s = await party();
    await s.openAsPlayer();
    await button('Take The attic');
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
    cleanup();
    await roomFor(s, 'playerA', s.m.h.wren, 'Reed bed');
    await s.openAsPlayer();
    await button('Taken: Reed bed');
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
    cleanup();
    const pair = await roomFor(s, 'playerA', s.moss, 'The pair');
    await shareWith(s.ctx, 'playerA', s.moss, pair, [s.m.h.ash]);
    await s.openAsPlayer({ who: 'playerB', character: s.m.h.ash, name: 'Ash' });
    await button('Leave the room');
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
  });

  // Purpose (L9): one who left is a circle gone, and nothing tells the one who pays why.
  it('shows a circle gone, with no word, when a sharer leaves', async () => {
    const s = await party();
    const long = await roomFor(s, 'playerA', s.m.h.wren, 'The long room');
    await shareWith(s.ctx, 'playerA', s.m.h.wren, long, [s.m.h.ash, s.moss]);
    await leaveIt(s.ctx, 'playerB', s.m.h.ash, long);
    await s.openAsPlayer();
    await button('Taken: The long room');
    expect(circles(inn())).toEqual([WREN, 'Moss']);
    expect(inn().textContent).not.toContain('Ash');
  });
});
