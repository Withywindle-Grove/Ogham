// Where a pop-up beside a tapped spot stands (#2390): it never covers the spot, and stays on the screen.
import { describe, expect, it } from 'vitest';
import { besidePlace } from './useBeside.ts';

const card = { width: 320, height: 180 };
const spotAt = (x: number, y: number) => ({ left: x - 22, right: x + 22, top: y - 22, bottom: y + 22 });
const place = (x: number, y: number, view = { width: 1180, height: 820 }) => besidePlace({ spot: spotAt(x, y), card, view, margin: 16, gap: 12 });

describe('a pop-up beside a spot', () => {
  // Purpose: at the right of the spot, in the middle of its height; at the left where the right has no room.
  it('stands at the right, else at the left', () => {
    expect(place(500, 400)).toEqual({ left: 534, top: 310 });
    expect(place(1000, 400)).toEqual({ left: 646, top: 310 });
  });

  // Purpose: near the top or the foot of the screen it keeps the margin.
  it('keeps the margin at the top and the foot', () => {
    expect(place(500, 30).top).toBe(16);
    expect(place(500, 810).top).toBe(820 - 16 - 180);
  });

  // Purpose: with no room at either side it stands under the spot, or over it near the foot.
  it('stands under or over the spot where neither side has room', () => {
    const narrow = { width: 700, height: 820 };
    expect(place(350, 200, narrow)).toEqual({ left: 190, top: 234 });
    expect(place(350, 700, narrow)).toEqual({ left: 190, top: 486 });
  });

  // Purpose: wherever the spot is, the card never covers it.
  it('never covers the spot', () => {
    for (const view of [{ width: 1180, height: 820 }, { width: 820, height: 1180 }, { width: 700, height: 600 }])
      for (let x = 30; x < view.width; x += 40)
        for (let y = 30; y < view.height; y += 40) {
          const at = place(x, y, view);
          const spot = spotAt(x, y);
          const clear = at.left >= spot.right || at.left + card.width <= spot.left || at.top >= spot.bottom || at.top + card.height <= spot.top;
          expect(clear, `${x}, ${y} of ${view.width}`).toBe(true);
        }
  });
});
