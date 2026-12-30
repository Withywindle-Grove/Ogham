// The P1 test character's `secret` and `secretmessy` heads (KG-4, #970; frames 83-2 and 83-P1 of
// docs/design/mockups/december/83-keep-pack-gaps-sitting-a.html): one status from a secret condition, as the database
// keeps it for players (#968): the name players see, the condition's ring colour, no condition id, no effect, its
// length a secret timer, and its truth in the GM's table. `secretmessy` gives it a long name players see and 99 stacks
// (the most the database stacks); `secretlevels` gives it two levels with secret names (#1273). Every name is
// invented (hard rule 2): "Fen lure", which players see as "Restless".
// Read by src/testing/layoutP1Character.ts.
import type { FakeWorld } from './fakeDb.ts';

const DAY = 24 * 3600;
/** The P1 campaign's clock (two turns in, as layoutP1Character.ts sets it). */
const NOW = 1200;

const LONG_NAME = 'Restless under the long-drowned lantern-bearer’s marsh lights';

export type SecretHead = 'secret' | 'secretmessy' | 'secretlevels';
export const isSecretHead = (head: string): head is SecretHead => ['secret', 'secretmessy', 'secretlevels'].includes(head);

const LEVELS = [{ id: 'uneasy', name: 'Uneasy' }, { id: 'drawn', name: 'Drawn to the water' }];

/** The secret condition, added to the P1 pack for these heads only: the GM reads it whole, players not at all. */
export const secretConditions = (head: SecretHead) => [
  {
    id: 'fen-lure',
    name: 'Fen lure',
    appearsAs: head === 'secretmessy' ? LONG_NAME : 'Restless',
    tone: 'harm',
    stacks: head === 'secretmessy',
    notes: 'Must follow the marsh lights at night, and walks toward the nearest still water until someone holds them back.',
    duration: { value: 3, unit: 'day' },
    gmOnly: ['name', 'notes', 'duration', ...(head === 'secretlevels' ? ['levels'] : [])],
    ...(head === 'secretlevels' ? { levels: LEVELS } : {}),
  },
];

/** Puts "Fen lure" on, through the P1 file's own `status` maker, with its secret timer and its truth. */
export function addSecretStatus(world: FakeWorld, campaign: string, head: SecretHead, status: (id: string, conditionId: string, name: string, extra: Record<string, unknown>) => unknown): void {
  const messy = head === 'secretmessy';
  const levelled = head === 'secretlevels';
  const playersName = messy ? LONG_NAME : 'Restless';
  status('status-p1-fen', 'fen-lure', playersName, { condition_id: null, tone: 'harm', secret: true, ...(messy ? { stacks: 99, stacking: true } : {}), ...(levelled ? { levels: LEVELS.map(() => ({})), level: 0 } : {}) });
  world.tables.status_secrets.push({ id: 'status-p1-fen', campaign_id: campaign, ends_at: NOW + 3 * DAY, total_seconds: 3 * DAY, unit: 'day', length_figures: null, version: 1 });
  world.tables.status_hidden_parts.push({
    id: 'status-p1-fen', campaign_id: campaign, condition_id: 'fen-lure', name: 'Fen lure', note: secretConditions(head)[0]!.notes, levels: levelled ? LEVELS : null,
    players_name: playersName, parts: ['name', 'notes', 'duration', ...(levelled ? ['levels'] : [])], shown: [], version: 1,
  });
}
