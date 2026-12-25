// @vitest-environment jsdom
// The player's "!" (notices-for-the-gm, "The player's \"!\"", part 2; page 92, frames 92-11 and 92-P4). In plain words:
//   1. A lit light goes out "this turn" when its time left is within one step, "next turn" within two, and is not
//      urgent beyond that, when not lit, when it never runs out, or with no expedition step known.
//   2. Light another on a light still lit: another line of the same kind first, else any other line; only more of the
//      same stack is "same" (the database refuses it while one burns); nothing else, "none".
//   3. The line under the words: the spare lights of its kind ("Rushlights left: 2"), a holder's refills, none for a spell.
//   4. The items in order: the light going out, No light, the roll the GM asks for; each with its source line.
//   5. Quiet, the "!" is named "Urgent, nothing waiting" and a tap says "Nothing urgent."; on, it is named "Urgent, N
//      waiting" and a tap opens the Urgent pop-up ("Urgent", "N waiting", each item's source line, words and action).
//   6. The pop-up closes by itself once nothing urgent is left; it never opens by itself.
//   7. Light another lights the other line at once; with only the same stack it stays tappable and says why beside it.
//   8. A light that burnt out (no toast since sitting C, 19 Dec: 92-T) is "Your rushlight burnt out" (a spell's light,
//      "ended"), while something can light it again; its Light another shuts the pop-up and opens the light ring's.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CharacterLight, LightOption } from '../../modules/expedition/lightPlay.ts';
import type { CharacterLightView } from '../LightSection.tsx';
import { anotherWhileLit, burntOut, burntOutWords, goingOut, goingOutWords, PlayerUrgentDoor, playerUrgentItems, spareWords, type PlayerUrgentItem } from './PlayerUrgent.tsx';

afterEach(cleanup);

const TURN = 600;

/** An invented rushlight, lit at 0 for 6 turns, from the line `line-rush`. */
function rushlight(extra: Partial<CharacterLight> = {}): CharacterLight {
  return {
    id: 'light-1', actorId: 'wren', campaignId: 'c', lineId: 'line-rush', typeId: 'rushlight', name: 'Rushlight',
    litAt: 0, burnSeconds: 6 * TURN, fullSeconds: 6 * TURN, warnSeconds: TURN, leftSeconds: null, consumed: true,
    fuelItem: null, keepLit: false, outAt: null, version: 1, ...extra,
  };
}

function option(lineId: string, typeId: string, qty: number, needsFuel = false): LightOption {
  return {
    line: { id: lineId, name: typeId, qty, version: 1, needsFuel, fuelLeftSeconds: null },
    type: { id: typeId, name: typeId === 'rushlight' ? 'Rushlight' : 'Reed lamp', seconds: 6 * TURN, warnSeconds: TURN, consumed: typeId === 'rushlight', fuel: null } as LightOption['type'],
    unit: { name: 'turn', seconds: TURN },
    radius: null,
  };
}

function viewOf(light: CharacterLight | null, now: number, options: LightOption[], lightIt = vi.fn(async () => true)): CharacterLightView {
  return {
    light, now, options, lines: [], units: {}, fuel: { left: 0, name: null }, unitOf: () => null, lightIt,
    lightAnother: vi.fn(), douse: vi.fn(), refill: vi.fn(), refillAndLight: vi.fn(), reload: vi.fn(),
  } as unknown as CharacterLightView;
}

describe('the light going out (1)', () => {
  it('is "this turn" within one step, "next turn" within two, and nothing beyond', () => {
    // Purpose: the two rules, tried in order, give different answers at 1 and 2 steps left, and none at 3.
    expect(goingOut(rushlight(), 5 * TURN, TURN)).toBe('this');
    expect(goingOut(rushlight(), 4 * TURN, TURN)).toBe('next');
    expect(goingOut(rushlight(), 3 * TURN, TURN)).toBeNull();
    expect(goingOutWords('Rushlight', 'next')).toBe('Your rushlight goes out next turn');
    expect(goingOutWords('Reed lamp', 'this')).toBe('Your reed lamp goes out this turn');
  });

  it('is nothing when not lit, never running out, already out, or with no step known', () => {
    // Purpose: no item on a guess: the light's own warning colour in At hand says the rest.
    expect(goingOut(rushlight({ litAt: null }), 5 * TURN, TURN)).toBeNull();
    expect(goingOut(rushlight({ burnSeconds: null }), 5 * TURN, TURN)).toBeNull();
    expect(goingOut(rushlight(), 6 * TURN, TURN)).toBeNull();
    expect(goingOut(rushlight(), 5 * TURN, null)).toBeNull();
    expect(goingOut(null, 5 * TURN, TURN)).toBeNull();
  });
});

describe('Light another on a light still lit (2)', () => {
  it('takes another line of the same kind first, else any other line', () => {
    // Purpose: the order of the two rules shows where they differ (a lamp listed before a second stack of rushlights).
    const lamp = option('line-lamp', 'reed-lamp', 1);
    const second = option('line-rush-2', 'rushlight', 3);
    expect(anotherWhileLit([option('line-rush', 'rushlight', 2), lamp, second], rushlight())).toEqual({ kind: 'light', option: second });
    expect(anotherWhileLit([option('line-rush', 'rushlight', 2), lamp], rushlight())).toEqual({ kind: 'light', option: lamp });
  });

  it('is "same" with only more of the same stack, and "none" with nothing to light, the burning one not counted', () => {
    // Purpose: the database refuses lighting from the line that burns ("That light is already lit."), so the button
    // must say why instead of sending it; an empty holder needing fuel is not something to light, and a used-up light
    // still counted on its line while it burns is not a spare.
    expect(anotherWhileLit([option('line-rush', 'rushlight', 2)], rushlight())).toEqual({ kind: 'same' });
    expect(anotherWhileLit([option('line-rush', 'rushlight', 1)], rushlight())).toEqual({ kind: 'none' });
    expect(anotherWhileLit([option('line-lamp', 'reed-lamp', 1, true)], rushlight())).toEqual({ kind: 'none' });
  });
});

describe('the line under the words (3)', () => {
  it('counts the spare lights of its kind, not the one burning, a holder its refills, a spell nothing', () => {
    // Purpose: 92-11's "Torches left: 2", in the light's own name; the used-up light burning is still on its line until
    // it burns out, so it is not counted; 0 and many read alike.
    expect(spareWords(rushlight(), [option('line-rush', 'rushlight', 3), option('line-lamp', 'reed-lamp', 1)], 0)).toBe('Rushlights left: 2');
    expect(spareWords(rushlight(), [option('line-rush', 'rushlight', 1)], 0)).toBe('Rushlights left: 0');
    expect(spareWords(rushlight(), [option('line-rush', 'rushlight', 999)], 0)).toBe('Rushlights left: 998');
    expect(spareWords(rushlight(), [], 0)).toBe('Rushlights left: 0');
    expect(spareWords(rushlight({ fuelItem: 'fen-oil', name: 'Reed lamp' }), [], 3)).toBe('3 refills left');
    expect(spareWords(rushlight({ spellId: 'spark', name: 'Spark of the Fen' }), [], 0)).toBeNull();
  });
});

describe('the items in order (4)', () => {
  it('the light going out, then No light, then the roll the GM asks for', () => {
    // Purpose: one list in a fixed order, each with its source line ("Your light", "The GM asks").
    const items = playerUrgentItems({
      view: viewOf(rushlight(), 4 * TURN, [option('line-rush', 'rushlight', 3)]),
      noLight: { option: null, words: null, lightIt: () => undefined },
      roll: { title: 'Weather due: roll d6' },
      step: TURN,
    });
    expect(items.map((i) => [i.key, i.source, i.title, i.sub ?? null])).toEqual([
      ['light', 'Your light', 'Your rushlight goes out next turn', 'Rushlights left: 2'],
      ['no-light', 'Your light', 'No light', 'Nothing to light in your pack.'],
      ['roll', 'The GM asks', 'Weather due: roll d6', null],
    ]);
    expect(playerUrgentItems({ view: viewOf(rushlight(), 0, []), noLight: null, roll: null, step: TURN })).toEqual([]);
  });
});

const item = (key: string, title: string): PlayerUrgentItem => ({ key, source: 'Your light', title, action: <button type="button">Act {key}</button> });

describe('the "!" and its pop-up (5, 6)', () => {
  it('quiet: named "Urgent, nothing waiting"; a tap says "Nothing urgent."', async () => {
    // Purpose: 92-4's rule for the player: never a dead button; the quiet "!" answers in a pop-up.
    render(<PlayerUrgentDoor items={[]} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Urgent, nothing waiting' }));
    expect(screen.getByRole('dialog', { name: 'Nothing urgent.' })).toBeTruthy();
  });

  it('on: named "Urgent, 2 waiting"; a tap opens "Urgent" with "2 waiting", each source line, words and action', async () => {
    // Purpose: 92-11: the head, the count in words, and each item whole.
    render(<PlayerUrgentDoor items={[item('light', 'Your torch goes out next turn'), { key: 'roll', source: 'The GM asks', title: 'Weather due: roll d6' }]} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Urgent, 2 waiting' }));
    const pop = screen.getByRole('dialog', { name: 'Urgent' });
    expect(within(pop).getByText('2 waiting')).toBeTruthy();
    const light = within(pop).getByRole('region', { name: 'Your light' });
    expect(within(light).getByText('Your torch goes out next turn')).toBeTruthy();
    expect(within(light).getByRole('button', { name: 'Act light' })).toBeTruthy();
    expect(within(within(pop).getByRole('region', { name: 'The GM asks' })).getByText('Weather due: roll d6')).toBeTruthy();
  });

  it('closes by itself once nothing is left, and never opens by itself', async () => {
    // Purpose: the GM's rule for Urgent, kept for the player: the last item answered closes it; items arriving do not open it.
    const { rerender } = render(<PlayerUrgentDoor items={[]} />);
    rerender(<PlayerUrgentDoor items={[item('light', 'Your torch goes out this turn')]} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Urgent, 1 waiting' }));
    expect(screen.getByRole('dialog', { name: 'Urgent' })).toBeTruthy();
    rerender(<PlayerUrgentDoor items={[]} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Urgent, nothing waiting' })).toBeTruthy();
  });
});

describe('Light another in the pop-up (7)', () => {
  it('lights the other line at once', async () => {
    // Purpose: the built light act: one tap lights the lamp (with its own toast and Undo, as built).
    const lightIt = vi.fn(async () => true);
    const lamp = option('line-lamp', 'reed-lamp', 1);
    const items = playerUrgentItems({ view: viewOf(rushlight(), 5 * TURN, [option('line-rush', 'rushlight', 2), lamp], lightIt), noLight: null, roll: null, step: TURN });
    render(<PlayerUrgentDoor items={items} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Urgent, 1 waiting' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Urgent' })).getByRole('button', { name: 'Light another' }));
    expect(lightIt).toHaveBeenCalledWith(lamp);
  });

  it('with only the same stack, stays tappable and says why beside the button, lighting nothing', async () => {
    // Purpose: hard rule 10: the database would refuse it, so the tap explains instead of sending it.
    const lightIt = vi.fn(async () => true);
    const items = playerUrgentItems({ view: viewOf(rushlight(), 5 * TURN, [option('line-rush', 'rushlight', 2)], lightIt), noLight: null, roll: null, step: TURN });
    render(<PlayerUrgentDoor items={items} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Urgent, 1 waiting' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Urgent' })).getByRole('button', { name: 'Light another' }));
    expect(await screen.findByText('Your rushlight is still lit.')).toBeTruthy();
    expect(lightIt).not.toHaveBeenCalled();
  });
});

describe('a light burnt out (8; no toast, 92-T over lsc-b1, sitting C 19 Dec)', () => {
  /** The rushlight lit at 0 for 6 turns, burnt out at 6 turns; the clock at 7 turns. */
  const out = (extra: Partial<CharacterLight> = {}) => rushlight({ litAt: null, outAt: 6 * TURN, ...extra });
  const ringOf = () => ({ open: false, from: 'tile' as const, show: vi.fn(), close: vi.fn() });

  it('is "Your rushlight burnt out" with what is left under it, while something can light it again, step or none', () => {
    // Purpose: the "!" says the burnout once, in place of the toast; with no expedition step it still says it, as the
    // toast did; a spell's light "ended", in its own capitals.
    const options = [option('line-rush', 'rushlight', 2)];
    for (const step of [TURN, null]) {
      const items = playerUrgentItems({ view: viewOf(out(), 7 * TURN, options), noLight: null, roll: null, step });
      expect(items.map((i) => [i.key, i.source, i.title, i.sub])).toEqual([['light-out', 'Your light', 'Your rushlight burnt out', 'Rushlights left: 2']]);
    }
    expect(burntOutWords(out({ lineId: null, spellId: 'spark', name: 'Spark of the Fen' }))).toBe('Your Spark of the Fen ended');
  });

  it('is nothing with nothing to light again, nor while lit or only put out', () => {
    // Purpose: no urgent item with nothing to do; a light put out (no burnout) or lit is not "burnt out".
    expect(burntOut(viewOf(out(), 7 * TURN, []))).toBeNull();
    expect(burntOut(viewOf(rushlight({ litAt: null }), 7 * TURN, [option('line-rush', 'rushlight', 2)]))).toBeNull();
    expect(burntOut(viewOf(rushlight(), 2 * TURN, [option('line-rush', 'rushlight', 2)]))).toBeNull();
  });

  it('comes before No light when both show, each with its own action', () => {
    // Purpose: the order of the list where both rules hold: the player's own light first, then the dark.
    const items = playerUrgentItems({ view: viewOf(out(), 7 * TURN, [option('line-rush', 'rushlight', 2)]), noLight: { option: null, words: null, lightIt: () => undefined }, roll: null, step: TURN });
    expect(items.map((i) => i.key)).toEqual(['light-out', 'no-light']);
  });

  it('its Light another shuts the Urgent pop-up and opens the light ring\'s pop-up as one begun away from the tile', async () => {
    // Purpose: lsc-b1 kept: the ring's pop-up is the one door to the light's ways; it never lights by itself.
    const lightIt = vi.fn(async () => true);
    const view = { ...viewOf(out(), 7 * TURN, [option('line-rush', 'rushlight', 2)], lightIt), ring: ringOf() } as CharacterLightView;
    render(<PlayerUrgentDoor items={playerUrgentItems({ view, noLight: null, roll: null, step: TURN })} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Urgent, 1 waiting' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Urgent' })).getByRole('button', { name: 'Light another' }));
    expect(view.ring!.show).toHaveBeenCalledWith('urgent');
    expect(screen.queryByRole('dialog', { name: 'Urgent' })).toBeNull();
    expect(lightIt).not.toHaveBeenCalled();
  });
});
