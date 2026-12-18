// The shared P1-like character's heads for light, speed and charge's review (PR 1349), used by layoutP1Character.ts.
// Invented names and numbers only (hard rule 2).
//   `paces999`, the speed's messy data (lsc-5; frame 91-S2s; finding 4): 9,999 paces out of a fight and 999 in one
//     (the fight's formula a tenth of the speed, not a third).
//   `embersfoot`, the full sheet's foot rows as frames 91-F1 and 91-F2 draw them (lsc-6 round 3; finding 6): the
//     kindred's Second wind with 3 uses a day, one spent; the class's Oath of light, a drawback, with 1 use a day (an
//     ember beside "drawback"); Beacon call, gained at level 4 (not yet: "at level 4" alone).

type Data = Record<string, unknown>;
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
