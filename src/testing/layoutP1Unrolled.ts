// `?p1=unrolled` on the layout page (F-076, FB-2, #1368): the P1-like character's kindred (`bog-folk`) gets a usual
// age, height and weight, and the character keeps the age and height at the average (never rolled) and the weight
// rolled, so Details shows Weight alone. Invented figures. The layout page calls it after addP1Character
// (src/testing/layoutHarness.tsx); layoutP1Character.ts lists the head.
import type { FakeWorld } from './fakeDb.ts';

export function addUnrolledDetails(world: FakeWorld, actorId: string): void {
  const kindred = world.tables.library_entries.find((e) => e.id === 'entry-pack-p1-fen-race-bog-folk')!;
  kindred.data = { ...(kindred.data as Record<string, unknown>), usual: { age: { base: 0, dice: '3d6', times: 10, unit: 'years' }, height: { base: 48, dice: '1d6', unit: 'in' }, weight: { base: 150, dice: '3d10', unit: 'lb' } } };
  const actor = world.tables.actors.find((a) => a.id === actorId)!;
  actor.fields = { ...(actor.fields as Record<string, unknown>), _details: { tables: {}, age: '110', height: '52', weight: '171', averaged: ['age', 'height'] } };
  // With &lifespan=1 (#2611): the kindred has a lifespan with dice, and the character rolled theirs.
  if (new URLSearchParams(window.location.search).get('lifespan') !== '1') return;
  const data = kindred.data as { usual: Record<string, unknown> };
  kindred.data = { ...data, lifespan: '80 + 2d20 years', usual: { ...data.usual, lifespan: { base: 80, dice: '2d20', unit: 'years' } } };
  const fields = actor.fields as { _details: Record<string, unknown> };
  actor.fields = { ...fields, _details: { ...fields._details, lifespan: '103' } };
}
