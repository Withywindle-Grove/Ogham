// The shared P1-like character's heads for light, speed and charge's review (PR 1349), used by layoutP1Character.ts.
// Invented names and numbers only (hard rule 2).
//   `paces999`, the speed's messy data (lsc-5; frame 91-S2s; finding 4): 9,999 paces out of a fight and 999 in one
//     (the fight's formula a tenth of the speed, not a third).
//   `embersfoot`, the full sheet's foot rows as frames 91-F1 and 91-F2 draw them (lsc-6 round 3; finding 6): the
//     kindred's Second wind with 3 uses a day, one spent; the class's Oath of light, a drawback, with 1 use a day (an
//     ember beside "drawback"); Beacon call, gained at level 4 (not yet: "at level 4" alone).
//   `burnsout`, the burnt-out light off the Player tab (lsc-b1; fix round 2, Important 1): the storm lantern lit with
//     one turn left and no oil, reed torches and marsh candles to light; `window.__burnOut()` moves the GM's clock on a
//     turn while the page is open, so the lantern burns out and the player's "!" offers Light another (two ways:
//     "Light which?"; no toast since sitting C of notices-for-the-gm, 19 Dec: 92-T).

import type { FakeWorld } from './fakeDb.ts';

type Data = Record<string, unknown>;
const TURN = 600;
const rec = (v: unknown): Data => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Data) : {});
const list = (v: unknown): Data[] => (Array.isArray(v) ? (v as Data[]) : []);

/** The fixture pack's entry `data` (of `kind`) as the head changes it; any other head or entry unchanged. */
export function withLscHeads(head: string, kind: string, data: Data): Data {
  if (head === 'paces999' && kind === 'rulesSet' && data.id === 'fen-rules') {
    const encumbrance = rec(data.encumbrance);
    const tiers = (mode: string) => ({ ...rec(encumbrance[mode]), tiers: list(rec(encumbrance[mode]).tiers).map((t) => ({ ...t, movement: '9999 paces' })) });
    const movement = rec(data.movement);
    return { ...data, encumbrance: { ...encumbrance, coin: tiers('coin'), slot: tiers('slot') }, movement: { ...movement, combat: { ...rec(movement.combat), formula: 'speed / 10' } } };
  }
  if (head !== 'embersfoot') return data;
  if (kind === 'race' && data.id === 'bog-folk') return { ...data, abilities: list(data.abilities).map((a) => (a.name === 'Second wind' ? { ...a, uses: { count: 3, per: 'day' } } : a)) };
  if (kind === 'class' && data.id === 'lantern-warden') {
    return {
      ...data,
      abilities: [
        ...list(data.abilities).map((a) => (a.name === 'Oath of light' ? { ...a, uses: { count: 1, per: 'day' } } : a)),
        { name: 'Beacon call', note: 'Calls the lost toward the light.', blurb: 'Calls the lost toward the light.', fromLevel: 4 },
      ],
    };
  }
  return data;
}

/** The play row's part the head sets: `embersfoot`, one use of Second wind spent. */
export const lscPlay = (head: string): Data => (head === 'embersfoot' ? { uses_spent: { 'Second wind': 1 } } : {});

/** `burnsout`'s second light to light beside the reed torches: marsh candles, used up, 4 turns each. */
export function addBurnsOutCandles(entry: (packId: string, kind: string, data: Data) => unknown, line: (id: string, name: string, extra: Data) => unknown): void {
  entry('pack-p1-lantern', 'lightType', { id: 'marsh-candle', name: 'Marsh candle', duration: 4, unit: 'turn', warnAt: 1, consumed: true });
  line('line-p1-candles', 'Marsh candle', { category: 'light', weight_coin: 1, qty: 2, stack: 10, item_data: { lightTypeId: 'marsh-candle' } });
}

/**
 * `burnsout`: `window.__burnOut()` moves the GM's clock on a turn, as his Advance by… does, so the storm lantern burns
 * out (the database puts it out with the move). `back` signs the page's own person in again.
 */
export function exposeBurnOut(world: FakeWorld, gm: string, back: () => void): void {
  (window as unknown as { __burnOut: () => Promise<string> }).__burnOut = async () => {
    const [{ runCommand }, { createAppRegistry }, { advanceTimeBy }] = await Promise.all([
      import('../core/commands.ts'),
      import('../app/commandRegistry.ts'),
      import('../modules/expedition/play.ts'),
    ]);
    const campaignId = String(world.tables.character_lights.find((l) => l.name === 'Storm lantern')!.campaign_id);
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaignId)!;
    world.signInAs(gm);
    const moved = await runCommand(createAppRegistry(), world.db, { id: gm, roles: { [campaignId]: 'gm' } }, advanceTimeBy, {
      campaignId,
      clock: { id: String(clock.id), campaignId, seconds: Number(clock.seconds), version: Number(clock.version) },
      seconds: TURN,
    });
    back();
    return moved.ok ? 'ok' : moved.message;
  };
}
