// @vitest-environment jsdom
// Lodgings and food, the GM's (#2269; docs/specs/town.md, TWN11; picture M91): on the scenarios' inn, the Heron Rest.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { innScreen } from '../testing/innScreens.tsx';
import { ask, innFor, shareWith, taken, TAVERN } from '../testing/scenarios/inns.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => ({ registry: (await import('./commandRegistry.ts')).createAppRegistry() }));

afterEach(() => {
  cleanup();
  forgetCampaignSetting();
});

const eye = (name: string) => screen.findByRole('switch', { name: `Players see ${name}` });
const row = (name: string) => screen.getByText(name).closest<HTMLElement>('[role="row"]')!;
const names = async (s: Awaited<ReturnType<typeof innScreen>>) => (await innFor(s.ctx, s.m))!.food.map((r) => r.name);

describe("the GM's inn", () => {
  // Purpose: the GM reads each row with its price, and an eye on the special lines alone; nothing here buys or takes.
  it('has the rows, an eye on each special line, and no other button', async () => {
    const s = await innScreen();
    await s.openAsGm();
    await eye('Black pie');
    expect(screen.getAllByRole('switch').map((b) => b.getAttribute('aria-label'))).toEqual(['Players see Eel cellar', 'Players see Bat loft', 'Players see Black pie', 'Players see Grave ale']);
    expect(row('The attic (2 beds)').textContent).toContain('3\u00a0herons');
    expect(row('The loft').textContent).toContain('Ask');
    expect(screen.queryByRole('button', { name: /^(Take|Buy|Pay|Ask|Share)/ })).toBeNull();
    // A line that sells a thing for a pack is a service of the town.
    expect(screen.queryByText('A rope')).toBeNull();
  });

  // Purpose: an opened eye makes the inn's place once, the player then reads the line, and a second tap hides it again.
  it('shows a special line to the players and hides it again', async () => {
    const s = await innScreen();
    await s.openAsGm();
    fireEvent.click(await eye('Black pie'));
    const shows = async () => (await s.ctx.stored('place_row_shows', { campaign_id: s.m.h.campaign.id })).map((show) => show.shown);
    await waitFor(async () => expect(await shows()).toEqual([true]));
    expect((await eye('Black pie')).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(await eye('Black pie'));
    await waitFor(async () => expect(await shows()).toEqual([false]));
    fireEvent.click(await eye('Black pie'));
    await waitFor(async () => expect(await shows()).toContain(true));
    expect((await s.ctx.stored('places', { pack_entry_id: 'heron-rest' })).length).toBe(1);
    expect(await names(s)).toContain('Black pie');
  });

  // Purpose: a refusal puts the eye back and says why.
  it('puts the eye back when it is refused', async () => {
    const s = await innScreen();
    await s.openAsGm({ placeId: 'inn-row' });
    s.answer('show_place_row', () => Promise.resolve({ data: null, error: { message: 'That row isn’t in this place any more.' } }));
    fireEvent.click(await eye('Black pie'));
    expect(await screen.findByText('That row isn’t in this place any more.')).toBeTruthy();
    expect((await eye('Black pie')).getAttribute('aria-checked')).toBe('false');
  });

  // Purpose: a special line that names no item can never be read by players, so its eye says so and asks for nothing.
  it('says why the eye of a line with no item stays shut', async () => {
    const s = await innScreen();
    await s.openAsGm();
    fireEvent.click(await eye('Grave ale'));
    expect(await screen.findByText('Players can’t read this line.')).toBeTruthy();
    expect(s.asked).not.toContain('show_place_row');
  });

  // Purpose: the GM sees who sleeps in which room: the one who took it, then who shares it.
  it('shows who sleeps in each room', async () => {
    const s = await innScreen();
    const room = await taken(s.ctx, 'playerA', await ask(s.ctx, s.m, 'The attic'));
    await shareWith(s.ctx, 'playerA', s.m.h.wren, room, [s.m.h.ash]);
    await s.openAsGm();
    await eye('Black pie');
    expect(within(row('The attic (2 beds)')).getAllByRole('img').map((who) => who.getAttribute('aria-label'))).toEqual(['Wren of the Lantern Wardens', 'Ash of the Reedmouth']);
    expect(within(row('Reed bed (1 bed)')).queryAllByRole('img')).toEqual([]);
  });

  // Purpose: a tavern with food alone has no list of rooms.
  it('has no rooms in a tavern', async () => {
    const s = await innScreen();
    await s.openAsGm({ at: TAVERN });
    expect(await screen.findByRole('table', { name: 'Food and more' })).toBeTruthy();
    expect(screen.queryByRole('table', { name: 'Rooms' })).toBeNull();
  });
});
