// States of the Pack tab that a person sees only when something is missing, not read or full (the whole-loop review of PR
// 2193, item E), on the layout page and in tests, beside the pack's own world (`?new=pack&p1=four&packPage=…`):
//   &packState=stashCoin  the GM's own Party Stash is read, but not its coin
//   &packState=whose      the GM's "Whose pack" is not read at all
//   &packState=whoseStash its Party Stash is not read, the page under it is
//   &packState=scoreRule  the setting has a rule titled "Scores"; with &packPage=limit, whose strength moves the limit
//   &packState=noSpeed    no level of the load has a figure for its speed, the last a long line of words
//   &packState=noCoin     the setting names no coin; with &packPage=bare, whose purse is empty
//   &packState=notAllowed the class may use neither the spear in hand nor the coat worn
//   &packState=manyModifiers  the setting has 21 more modifiers for a thing; a thing may have 20
//   &packState=answered|answeredLong|answeredTwo  with &packPage=worth: a service in a town answered on the ring that nobody
//                         knows, in two lines, at length, or twice (#2682)
// The app's other reads of the same table answer. Every name is invented (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';

const FAILED = 'Failed to fetch';
export const SCORES_RULE = 'Each score runs from 3 to 18. A high Muscle lifts the limit of what a walker can carry, a low one lowers it.';
export const NO_FIGURE = 'At a crawl, with a rest at every milestone of the causeway';

const HUMS = 'The ring hums when the weir is high, and it goes quiet when the lamps are lit. The scribe has seen its twin once, on the hand of a keeper who would not say where it came from.';
const LOOKED_OVER = { service: 'Item, looked over', answer: 'It is a ferry pass from the old crossing.\nThe name on it has been scratched out.' };
/** What a service answered on the ring that nobody knows (#2682). */
const ANSWERS: Record<string, { service: string; answer: string }[]> = {
  answered: [LOOKED_OVER],
  answeredLong: [{ service: 'Item, looked over by the light of three lamps and written down in the great book of the house', answer: Array(5).fill(HUMS).join('\n') }],
  answeredTwo: [LOOKED_OVER, { service: 'Bone reading', answer: 'She heard water.' }],
};

/** The one read that fails, and what is on the screen when it is asked. */
const READS: Record<string, { table: keyof FakeWorld['tables']; when: () => boolean }> = {
  stashCoin: { table: 'purses', when: () => document.querySelector('.party-stash') !== null },
  whose: { table: 'locations', when: () => true },
  whoseStash: { table: 'locations', when: () => document.querySelector('.pack__whose button[aria-pressed="true"]')?.textContent === 'Party Stash' },
};

type Rules = { encumbrance: { coin: { tiers: object[] } }; gmReference?: unknown[] };

export function addPackState(world: FakeWorld, flag: string): void {
  const read = READS[flag];
  if (read) {
    const real = world.db.from.bind(world.db) as unknown as (table: string) => object;
    (world.db as unknown as { from: unknown }).from = (table: string) => {
      if (table !== read.table || !read.when()) return real(table);
      world.failTable(read.table, FAILED);
      const failing = real(table);
      world.failTable(read.table, null);
      return failing;
    };
    return;
  }
  const answers = ANSWERS[flag];
  if (answers) {
    // The setting speaks of towns, or no answer is asked for (KeptAnswers.tsx).
    const rulesSet = world.tables.library_entries.find((e) => e.pack_id === 'pack-p1-fen' && e.pack_entry_id === 'fen-rules')!;
    rulesSet.data = { ...(rulesSet.data as object), settlement: { services: [{ id: 'bones', name: 'Bone reading', kind: 'other' }] } };
    const ring = world.tables.inventory_lines.find((l) => l.id === 'line-pack-still-pool')!;
    for (const [n, { service, answer }] of answers.entries()) {
      const id = `left-ring-${n}`;
      world.tables.town_left_items.push({
        id, campaign_id: ring.campaign_id, actor_id: ring.actor_id, town_id: 'place-eel-market', place_key: 'place:ink-house', service_ref: 'service:old-ink:look', service, price: {}, left_seconds: 0, ready_days: 0,
        ended_by: 'collected', ended_seconds: 0, line_id: ring.id, undone: false, created_at: `2026-12-30T10:00:0${n}Z`,
      });
      world.tables.town_left_answers.push({ id, campaign_id: ring.campaign_id, answer });
    }
    return;
  }
  const entry = world.tables.library_entries.find((e) => e.pack_id === 'pack-p1-fen' && e.pack_entry_id === 'fen-rules')!;
  const rules = entry.data as unknown as Rules;
  if (flag === 'scoreRule') {
    const section = { id: 'fen-scores', title: 'Scores', rulesFor: 'character', entries: [{ heading: 'What a score does', source: 'Fen rules p. 9', text: SCORES_RULE }] };
    entry.data = { ...rules, gmReference: [...(rules.gmReference ?? []), section] };
  }
  if (flag === 'noSpeed') {
    const tiers = rules.encumbrance.coin.tiers.map((t, n, all) => ({ ...t, movement: n === all.length - 1 ? NO_FIGURE : 'At a crawl' }));
    entry.data = { ...rules, encumbrance: { ...rules.encumbrance, coin: { ...rules.encumbrance.coin, tiers } } };
  }
  if (flag === 'noCoin') {
    for (const e of world.tables.library_entries) if (e.kind === 'rulesSet' && String(e.pack_id).startsWith('pack-p1-')) (e.data as Record<string, unknown>).currency = [];
  }
  if (flag === 'notAllowed') {
    const warden = world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-fen-class-lantern-warden')!;
    Object.assign(warden.data as object, { weaponsAllowed: { mode: 'list', ids: ['eel-knife'], note: 'An oath keeps spears from a warden’s hand.' }, armourAllowed: { types: ['heavy'], note: 'Quilting will not stand near a keeper’s flame.' } });
  }
  if (flag === 'manyModifiers') {
    for (let n = 1; n <= 21; n += 1) {
      const name = n === 21 ? 'Quenched in the drowned market' : `Temper ${n}`;
      world.tables.library_entries.push({ ...entry, id: `entry-temper-${n}`, kind: 'condition', pack_entry_id: `temper-${n}`, name, data: { id: `temper-${n}`, name, appliesTo: 'item', notes: 'It holds its edge.' } });
    }
  }
}
