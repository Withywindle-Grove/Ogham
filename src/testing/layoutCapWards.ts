// The P1 test character's `wards` head (pp-17, #631; frames 64-D1 to D3 of
// docs/design/mockups/december/64-player-pack-loop-sitting-a.html): the Lantern Warden's Lantern wards, a class ability
// with a `cap` of two at Brannoch's level (Mist ward and Lamp ward), and two of his running: Mist ward on himself (the
// oldest, 2 turns left) and Lamp ward on Cole Ashgrove-under-the-Long-Causeway (the 37-letter name, 5 turns left).
// With `as=gm`, + Status on Brannoch's card for Lamp ward asks "Whose?", then "Which ward ends?" (64-D1, D3); with
// `as=player`, Mist ward's sheet says "Yours: 2 of 2 running" and on whom (64-D2).
// Every name and number is invented (hard rule 2). Read by src/testing/layoutP1Character.ts only.
import type { FakeWorld } from './fakeDb.ts';

const TURN = 600;
/** The P1 campaign's clock (two turns in, as layoutP1Character.ts sets it). */
const NOW = 2 * TURN;

/** The second wearer: a 37-letter name, as D1's rows must fit it. */
export const WARD_WEARER = 'Cole Ashgrove-under-the-Long-Causeway';

/** The two warded conditions, added to the P1 pack for the wards head only. */
export const WARD_CONDITIONS = [
  { id: 'mist-ward', name: 'Mist ward', icon: 'eye-half', tone: 'boon', notes: 'Hidden in the fen mist.', duration: { value: 6, unit: 'turn' } },
  { id: 'lamp-ward', name: 'Lamp ward', icon: 'star', tone: 'boon', notes: '+1 to saves while the lamp burns.', duration: { value: 6, unit: 'turn' } },
];

/** The Warden's ability with the cap: two wards at once from level 1, three from level 5. */
export const WARD_ABILITY = { name: 'Lantern wards', note: 'No more than two wards at once.', cap: { byLevel: [{ level: 1, count: 2 }, { level: 5, count: 3 }], conditions: ['mist-ward', 'lamp-ward'] } };

/**
 * Brannoch's two running wards: Mist ward on him (through the P1 file's own `status` maker) and Lamp ward on Cole, a
 * second character in play with no player of his own.
 */
export function addWards(world: FakeWorld, campaign: string, brannoch: string, status: (id: string, conditionId: string, name: string, extra: Record<string, unknown>) => unknown): void {
  status('status-p1-mist', 'mist-ward', 'Mist ward', { ends_at: NOW + 2 * TURN, total_seconds: 6 * TURN, unit: 'turn', caster_id: brannoch, created_at: '2026-11-15T09:00:00Z' });
  const cole = world.addCharacter(campaign, WARD_WEARER, { approval: 'approved' });
  world.tables.character_statuses.push({
    id: 'status-cole-lamp', campaign_id: campaign, actor_id: cole, name: 'Lamp ward', condition_id: 'lamp-ward', icon: null, stacks: 1, stacking: false, levels: null, level: null, source: 'condition', note: null,
    started_at: 0, ends_at: NOW + 5 * TURN, total_seconds: 6 * TURN, unit: 'turn', secret: false, caster_id: brannoch, ended_at: null, end_reason: null, undone: false, version: 1, created_at: '2026-11-15T09:05:00Z',
  });
}
