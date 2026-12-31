// @vitest-environment jsdom
// Lodgings and food, a player's (#2269; docs/specs/town.md, TWN11, L9 and L10): on the scenarios' inn, the Heron Rest.
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { purseIn } from '../testing/innPurse.ts';
import { innScreen, type InnScreen } from '../testing/innScreens.tsx';
import { ask, innFor, roomsOf, shareWith, SPECIAL_WORDS, taken, TAVERN, TOAD_WORDS } from '../testing/scenarios/inns.ts';
import { go } from '../testing/scenarios/inTown.ts';
import { REST } from '../testing/scenarios/inns.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => ({ registry: (await import('./commandRegistry.ts')).createAppRegistry() }));

afterEach(() => {
  cleanup();
  forgetCampaignSetting();
  vi.restoreAllMocks();
});

const button = (name: string | RegExp) => screen.findByRole('button', { name });
const tap = async (name: string | RegExp) => fireEvent.click(await button(name));
const rows = (list: string) => within(screen.getByRole('table', { name: list })).getAllByRole('row').slice(1).map((row) => row.textContent.replaceAll('\u00a0', ' '));
const says = (words: string | RegExp) => screen.findByText(words);
const wrens = (s: InnScreen) => purseIn(s.ctx, s.m.h.wren);

describe('the rooms', () => {
  // Purpose: the list says each room with its beds and the price of a night, and a room that the GM prices has Ask.
  it('lists each room with the price of a night, and Ask for one with no price', async () => {
    await (await innScreen()).openAsPlayer();
    expect(await screen.findByRole('dialog', { name: 'Lodgings and food' })).toBeTruthy();
    await button('Take The attic');
    expect(rows('Rooms')).toEqual(['The attic (2 beds)3 heronsTake', 'The loftAsk', 'Reed bed (1 bed)1 heronsTake']);
    await tap('Ask about The loft');
    expect(await says('Your GM names the price of The loft.')).toBeTruthy();
  });

  // Purpose: Take asks how to pay; a room by the day takes no coin, so its button has no sum, and Undo gives the room back.
  it('takes a room by the day with no coin, and undoes it', async () => {
    const s = await innScreen();
    const before = await wrens(s);
    await s.openAsPlayer();
    await tap('Take The attic');
    const pay = screen.getByRole('group', { name: 'Take The attic' });
    expect(within(pay).getAllByRole('button').map((b) => b.textContent)).toEqual(['By the day', 'In advance', 'Afterwards', 'Take']);
    fireEvent.click(within(pay).getByRole('button', { name: 'Take' }));
    expect(await button('Taken: The attic')).toBeTruthy();
    expect(screen.getByText('Paid by the day')).toBeTruthy();
    expect(await says('Wren took The attic.')).toBeTruthy();
    expect(await roomsOf(s.ctx, s.m.h.wren)).toEqual([['The attic', 'byDay', 0, null]]);
    expect(await wrens(s)).toEqual(before);
    await tap('Undo');
    expect(await button('Take The attic')).toBeTruthy();
    expect(await roomsOf(s.ctx, s.m.h.wren)).toEqual([]);
  });

  // Purpose: in advance, the button that pays shows the sum of all nights, and that sum goes at the tap.
  it('pays for the nights in advance, with their sum in the button', async () => {
    const s = await innScreen();
    await s.openAsPlayer();
    await tap('Take The attic');
    await tap('In advance');
    expect((await button('Pay 1 night in The attic, 3 herons')).textContent).toMatch(/^3\sherons$/);
    await tap('More nights');
    await tap('More nights');
    await tap('Pay 3 nights in The attic, 9 herons');
    expect(await says('Wren paid 9 herons for 3 nights in The attic.')).toBeTruthy();
    expect(screen.getByText('3 nights in advance')).toBeTruthy();
    expect(await roomsOf(s.ctx, s.m.h.wren)).toEqual([['The attic', 'inAdvance', 3, null]]);
    // Paid ahead, a second tap pays nothing: it says how the room is paid.
    await tap('Taken: The attic');
    expect(await says('Wren has this room.')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Take The attic' })).toBeNull();
  });

  // Purpose: a setting that names no way to pay means by the day (twn-47); with one way there is no choice to make.
  it('takes the room at the first tap where there is one way to pay', async () => {
    const s = await innScreen({ pay: null });
    await s.openAsPlayer();
    await tap('Take The attic');
    expect(await button('Taken: The attic')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'How to pay' })).toBeNull();
    expect(await roomsOf(s.ctx, s.m.h.wren)).toEqual([['The attic', 'byDay', 0, null]]);
  });

  // Purpose: in advance alone still asks for the nights, but offers no other way.
  it('asks only for the nights where rooms are paid in advance alone', async () => {
    await (await innScreen({ pay: ['inAdvance'] })).openAsPlayer();
    await tap('Take The attic');
    expect(await button('Pay 1 night in The attic, 3 herons')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'How to pay' })).toBeNull();
  });

  // Purpose: another room ends the one they have, so it says so first and never happens at one tap.
  it('says what is given up before another room is taken', async () => {
    const s = await innScreen({ pay: ['byDay'], coins: { heron: 9 } });
    await taken(s.ctx, 'playerA', await ask(s.ctx, s.m, 'The attic'));
    await s.openAsPlayer();
    await tap('Take Reed bed');
    expect(await says('Wren gives up The attic.')).toBeTruthy();
    fireEvent.click(within(screen.getByRole('group', { name: 'Take Reed bed' })).getByRole('button', { name: 'Take' }));
    expect(await button('Taken: Reed bed')).toBeTruthy();
    expect(await button('Take The attic')).toBeTruthy();
    expect(await roomsOf(s.ctx, s.m.h.wren)).toEqual([['Reed bed', 'byDay', 0, null], ['The attic', 'byDay', 0, 'another']]);
  });

  // Purpose: nights that are paid ahead and not slept are lost with the room, and the words say how many.
  it('says that paid nights are lost with the room', async () => {
    const s = await innScreen();
    await taken(s.ctx, 'playerA', await ask(s.ctx, s.m, 'The attic'), { pay: 'inAdvance', nights: 2 });
    await s.openAsPlayer();
    await tap('Take Reed bed');
    expect(await says('Wren gives up The attic. The coins for 2 nights not slept there don’t come back.')).toBeTruthy();
  });

  // Purpose: a room by the day can be paid ahead from its own row, and only the other ways are offered.
  it('changes the way a room is paid', async () => {
    const s = await innScreen({ pay: ['byDay', 'inAdvance'] });
    await taken(s.ctx, 'playerA', await ask(s.ctx, s.m, 'The attic'));
    await s.openAsPlayer();
    await tap('Taken: The attic');
    await tap('Pay 1 night in The attic, 3 herons');
    expect(await says('1 night in advance')).toBeTruthy();
  });

  // Purpose: a room in another inn is named, so that a player knows what a new room ends.
  it('names the room that the character has in another inn', async () => {
    const s = await innScreen();
    await taken(s.ctx, 'playerA', await ask(s.ctx, s.m, 'The attic'));
    await go(s.ctx, 'playerA', s.m, [s.m.h.wren], TAVERN);
    await s.openAsPlayer({ at: TAVERN });
    expect(await says('Wren has a room in another inn: The attic.')).toBeTruthy();
  });
});

describe('a room that another pays for', () => {
  const shared = async () => {
    const s = await innScreen();
    const room = await taken(s.ctx, 'playerA', await ask(s.ctx, s.m, 'The attic'), { pay: 'inAdvance', nights: 2 });
    await shareWith(s.ctx, 'playerA', s.m.h.wren, room, [s.m.h.ash]);
    await go(s.ctx, 'playerB', s.m, [s.m.h.ash], REST);
    return s;
  };

  // Purpose (L9, L10): who shares reads who pays, and never how it is paid, the sum or the nights.
  it('says who pays, never how, and lets the character leave', async () => {
    const s = await shared();
    await s.openAsPlayer({ who: 'playerB', character: s.m.h.ash, name: 'Ash' });
    expect(await button('Staying in The attic')).toBeTruthy();
    // W and A: the circles of the two in it (M92).
    expect(rows('Rooms')[0]).toBe('The attic (2 beds)WAPaid by Wren of the Lantern WardensStaying');
    expect(screen.getByRole('dialog').textContent).not.toMatch(/advance|2 nights|6 herons/i);
    await tap('Leave the room');
    expect(await button('Take The attic')).toBeTruthy();
    expect(await says('Ash left The attic.')).toBeTruthy();
    expect((await innFor(s.ctx, s.m, { who: 'playerB', character: s.m.h.ash }))?.shared).toBeNull();
    await tap('Undo');
    expect(await button('Staying in The attic')).toBeTruthy();
  });

  // Purpose (L10): a player with no part in a room reads nothing of who sleeps in it.
  it('tells another player nothing of a room that is taken', async () => {
    const s = await innScreen();
    await taken(s.ctx, 'playerA', await ask(s.ctx, s.m, 'The attic'));
    await go(s.ctx, 'playerB', s.m, [s.m.h.ash], REST);
    await s.openAsPlayer({ who: 'playerB', character: s.m.h.ash, name: 'Ash' });
    await button('Take The attic');
    expect(screen.getByRole('dialog').textContent).not.toContain('Wren');
  });
});

describe('food and more', () => {
  // Purpose: the button shows the price of the whole count and says "Buy"; the coins go, nothing enters the pack, and Undo gives them back.
  it('buys with the price of the whole count in the button', async () => {
    const s = await innScreen();
    const before = await wrens(s);
    await s.openAsPlayer();
    await button('Buy Eel stew ×1, 2 herons');
    await tap('More Eel stew');
    const two = await button('Buy Eel stew ×2, 4 herons');
    expect(two.textContent).toMatch(/^4\sherons$/);
    fireEvent.click(two);
    expect(await says('Wren bought Eel stew ×2 for 4 herons.')).toBeTruthy();
    expect(await wrens(s)).not.toEqual(before);
    expect(await s.ctx.stored('inventory_lines', { actor_id: s.m.h.wren.id })).toEqual([]);
    expect(await button('Buy Eel stew ×1, 2 herons')).toBeTruthy();
    await tap('Undo');
    await waitFor(async () => expect(await wrens(s)).toEqual(before));
  });

  // Purpose (twn-64): a price of 0 is the word "Free" in the button that pays, with its two coins, as in the shop; as no coin
  // moved there is nothing to undo.
  it('gives what is free at the button that pays, with no Undo', async () => {
    await (await innScreen()).openAsPlayer();
    const free = await button('Buy Well water ×1, Free');
    expect(free.textContent).toBe('Free');
    expect(free.className).toBe((await button('Buy Eel stew ×1, 2 herons')).className);
    expect(free.querySelector('svg')).not.toBeNull();
    fireEvent.click(free);
    expect(await says('Wren had Well water.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  // Purpose: two quick taps pay once.
  it('pays once for a double tap', async () => {
    const s = await innScreen();
    await s.openAsPlayer();
    const stew = await button('Buy Eel stew ×1, 2 herons');
    fireEvent.click(stew);
    fireEvent.click(stew);
    await says('Wren bought Eel stew for 2 herons.');
    expect(s.asked.filter((name) => name === 'buy_at_town_inn')).toHaveLength(1);
  });

  // Purpose: with too little coin the button still takes the tap, the coins that are missing are said in the campaign's own words, and nothing moves.
  it('says what is missing with too little coin', async () => {
    const s = await innScreen({ coins: { bit: 1 } });
    const before = await wrens(s);
    await s.openAsPlayer();
    await tap('Buy Eel stew ×1, 2 herons');
    expect(await says(/^You need .+ more\.$/)).toBeTruthy();
    expect(await wrens(s)).toEqual(before);
  });

  // Purpose: when the purse as read holds enough and the database still refuses, no sum is missing: it never says "Free".
  it('says too little coin, with no sum, when the purse as read is enough', async () => {
    const s = await innScreen();
    await s.openAsPlayer();
    await button('Buy Eel stew ×1, 2 herons');
    s.answer('buy_at_town_inn', () => Promise.resolve({ data: null, error: { code: 'GR425', message: 'You have too little coin.', details: '{"missing":{}}' } }));
    await tap('Buy Eel stew ×1, 2 herons');
    expect(await says('You have too little coin.')).toBeTruthy();
    expect(screen.queryByText(/You need/)).toBeNull();
  });

  // Purpose: a price that changed is said, and the row shows the new one without another read.
  it('draws the new price from a refusal', async () => {
    const s = await innScreen();
    await s.openAsPlayer();
    await button('Buy Eel stew ×1, 2 herons');
    s.answer('buy_at_town_inn', () => Promise.resolve({ data: null, error: { code: 'GR426', message: 'The price is different now. You paid nothing.', details: '{"price":{"heron":5}}' } }));
    const reads = s.asked.filter((name) => name === 'town_inn_for_players').length;
    await tap('Buy Eel stew ×1, 2 herons');
    expect(await button('Buy Eel stew ×1, 5 herons')).toBeTruthy();
    expect(await says('The price is different now. You paid nothing.')).toBeTruthy();
    expect(s.asked.filter((name) => name === 'town_inn_for_players')).toHaveLength(reads);
  });

  // Purpose: a row that is gone leaves the list, with no gap in its place.
  it('takes away a row that is no longer there', async () => {
    const s = await innScreen();
    await s.openAsPlayer();
    await button('Buy Eel stew ×1, 2 herons');
    s.answer('buy_at_town_inn', () => Promise.resolve({ data: null, error: { code: 'GR427', message: "That isn't here now. You paid nothing." } }));
    await tap('Buy Eel stew ×1, 2 herons');
    expect(await says("That isn't here now. You paid nothing.")).toBeTruthy();
    expect(screen.queryByText('Eel stew')).toBeNull();
  });
});

describe('what a player is not told', () => {
  // Purpose: neither the pop-up nor what its database answered holds a special line whose eye is shut, or an inn nobody was told of.
  it('shows nothing of a special line or of another inn', async () => {
    await (await innScreen()).openAsPlayer();
    await button('Take The attic');
    const read = document.body.innerHTML;
    for (const secret of [...SPECIAL_WORDS, ...TOAD_WORDS]) expect(read).not.toContain(secret);
  });
});

describe('the other states', () => {
  // Purpose: a tavern with food alone has no list of rooms and no Take.
  it('has no rooms in a tavern', async () => {
    const s = await innScreen();
    await go(s.ctx, 'playerA', s.m, [s.m.h.wren], TAVERN);
    await s.openAsPlayer({ at: TAVERN });
    expect(await screen.findByRole('table', { name: 'Food and more' })).toBeTruthy();
    expect(screen.queryByRole('table', { name: 'Rooms' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Take/ })).toBeNull();
  });

  // Purpose: grey bars stand until the answer; a read that fails says so, and Try again reads again.
  it('waits, says that it could not read, and tries again', async () => {
    const s = await innScreen();
    let fail: (answer: unknown) => void = () => undefined;
    s.answer('town_inn_for_players', () => new Promise((resolve) => (fail = resolve)));
    await s.openAsPlayer();
    expect(screen.getByRole('status', { name: 'Reading the inn' })).toBeTruthy();
    await act(async () => fail({ data: null, error: { message: 'Failed to fetch' } }));
    expect(await says('Couldn’t read what this inn offers.')).toBeTruthy();
    s.answer('town_inn_for_players', null);
    await tap('Try again');
    expect(await button('Take The attic')).toBeTruthy();
  });

  // Purpose: with no connection it says so and asks for nothing; opened before, a tap changes nothing and says why.
  it('needs a connection', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const s = await innScreen();
    await s.openAsPlayer();
    expect(await says('You’re offline. Try again when you’re back.')).toBeTruthy();
    expect(s.asked).not.toContain('town_inn_for_players');
    online.mockReturnValue(true);
    act(() => void window.dispatchEvent(new Event('online')));
    await button('Buy Eel stew ×1, 2 herons');
    online.mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event('offline')));
    await tap('Buy Eel stew ×1, 2 herons');
    expect(await says('You’re offline. Try again when you’re back.')).toBeTruthy();
    expect(s.asked).not.toContain('buy_at_town_inn');
  });

  // Purpose: a character who does not stand in the inn reads nothing of it, and the words do not say why.
  it('offers nothing to a character who is elsewhere', async () => {
    const s = await innScreen();
    await s.openAsPlayer({ who: 'playerB', character: s.m.h.ash, name: 'Ash' });
    expect(await says('Nothing is offered here now.')).toBeTruthy();
  });

  // Purpose: a tap on a name opens its words; a name with no words is not a button.
  it('opens the words of a row that has some', async () => {
    await (await innScreen()).openAsPlayer();
    await tap('The attic (2\u00a0beds)');
    expect(await says('Under the thatch.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Eel stew' })).toBeNull();
  });
});
