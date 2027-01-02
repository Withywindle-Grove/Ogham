// @vitest-environment jsdom
// The tree of places as a picker on one card (#2496; the drawing `near-and-tree`, approved 2026-12-29), alone, as any
// screen can hold it: the path, hexes under their Region, and what a tap gives. Invented places only.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { canBeAt, holdersOfLocations, pathTo, type PackPlace } from '../modules/expedition/placeTree.ts';
import { levelOf, usePlaceTree, type TreePlace } from './PlaceTree.tsx';

afterEach(() => cleanup());

const at = (entryId: string, name: string, type: string, parentId: string | null, extra: Partial<PackPlace> = {}): PackPlace => ({
  packId: 'pack-mere', packName: 'The Mere', packKind: 'setting', entryId, name, type, parentId, key: null, hex: null, settlement: false, terrain: null, ...extra,
});
const hex = (number: string, parentId: string) => at(`h${number}`, `Hex ${number}`, 'location', parentId, { hex: number, key: number });

/** One setting of two Regions, each with hexes of its own; the North has more than a level shows at once. */
const PLACES = [
  at('setting', 'The Mere', 'region', null),
  at('north', 'The North Fen', 'region', 'setting'),
  at('south', 'The South Fen', 'region', 'setting'),
  ...Array.from({ length: 43 }, (_, i) => hex(`04${String(i + 1).padStart(2, '0')}`, 'north')),
  hex('0312', 'south'),
  at('barrow', 'The Barrow', 'location', 'h0412'),
];
const place = (id: string) => PLACES.find((p) => p.entryId === id)!;

function Holder({ onPick }: { onPick: (place: TreePlace) => void }) {
  const tree = usePlaceTree({ places: PLACES, known: [], here: { pack: place('barrow'), id: null }, isPicked: () => false, onPick });
  return (
    <>
      {tree.path}
      {tree.level}
    </>
  );
}

const names = (el: HTMLElement) => within(el).getAllByRole('button').map((one) => one.textContent?.trim());
const level = (name: string) => screen.getByRole('region', { name });

// Purpose: a Region inside a Region has a step of its own on the path, each step opens, and a hex stands under its own
// Region and no other; nothing is open, and nothing is picked, before a tap.
it('puts each hex under its Region, and opens each step of the path', async () => {
  const user = userEvent.setup();
  const onPick = vi.fn<(place: TreePlace) => void>();
  render(<Holder onPick={onPick} />);
  expect(screen.queryByRole('region')).toBeNull();
  expect(names(screen.getByRole('navigation'))).toEqual(['World', 'The Mere', 'The North Fen', 'Hex 0412']);

  await user.click(screen.getByRole('button', { name: 'World' }));
  expect(names(level('World'))).toEqual(['The Mere Region Party here']);
  await user.click(within(level('World')).getByRole('button'));
  expect(names(level('The Mere'))).toEqual(['The North Fen Region Party here', 'The South Fen Region']);
  await user.click(within(level('The Mere')).getByRole('button', { name: 'The South Fen Region' }));
  expect(names(level('The South Fen'))).toHaveLength(1);
  expect(document.activeElement).toBe(level('The South Fen'));
  expect(onPick).not.toHaveBeenCalled();

  await user.click(within(level('The South Fen')).getByRole('button'));
  expect(onPick).toHaveBeenCalledExactlyOnceWith({ kind: 'pack', place: place('h0312') });
});

// Purpose (#2254): `opensAt` has a level open before any tap, the one that holds a place or World, and takes no focus; a
// tap opens another as ever. Without it nothing is open (the first test): End expedition's pop-up stays as it is.
it('opens on a level when it is told one', async () => {
  const user = userEvent.setup();
  function Opened({ of }: { of: PackPlace | null }) {
    const tree = usePlaceTree({ places: PLACES, known: [], here: { pack: null, id: null }, opensAt: levelOf(PLACES, of), isPicked: () => false, onPick: () => undefined });
    return (
      <>
        {tree.path}
        {tree.level}
      </>
    );
  }
  const { unmount } = render(<Opened of={place('h0312')} />);
  expect(names(level('The South Fen'))).toHaveLength(1);
  expect(names(screen.getByRole('navigation'))).toEqual(['World', 'The Mere']);
  expect(document.activeElement).toBe(document.body);
  await user.click(screen.getByRole('button', { name: 'The Mere' }));
  expect(names(level('The Mere'))).toHaveLength(2);
  unmount();
  render(<Opened of={null} />);
  expect(names(level('World'))).toEqual(['The Mere Region']);
  expect(screen.queryByRole('navigation')).toBeNull();
});

// Purpose (#2503): two packs can each have an outermost place of one name and kind, so World then says whose each is;
// with `kinds` off (a player's sheet, whose places come without it) no row says what it is.
it('names the pack of two places alike under World, and leaves the kinds out when told to', () => {
  const twins = [at('fen', 'The Reed Fen', 'region', null), at('fen', 'The Reed Fen', 'region', null, { packId: 'pack-old', packName: 'The Old Mere' }), at('isle', 'Heron Isle', 'area', null)];
  function World({ kinds }: { kinds?: boolean }) {
    return usePlaceTree({ places: twins, known: [], here: { pack: null, id: null }, opensAt: 'world', kinds, onPick: () => undefined }).level;
  }
  const { unmount } = render(<World />);
  expect(names(level('World'))).toEqual(['Heron Isle Area', 'The Reed Fen Region, The Mere', 'The Reed Fen Region, The Old Mere']);
  unmount();
  render(<World kinds={false} />);
  expect(names(level('World'))).toEqual(['Heron Isle', 'The Reed Fen', 'The Reed Fen']);
});

// Purpose: a Region with many hexes shows forty, and the rest on a tap.
it('shows the rest of a long level on a tap', async () => {
  const user = userEvent.setup();
  render(<Holder onPick={() => undefined} />);
  await user.click(screen.getByRole('button', { name: 'The North Fen' }));
  expect(names(level('The North Fen'))).toHaveLength(41);
  await user.click(screen.getByRole('button', { name: 'Show 3 more hexes, by map number' }));
  expect(names(level('The North Fen'))).toHaveLength(43);
});

// Purpose: the path runs from the outermost place in; the party can't be at a Region or an Area that only holds places,
// and it can at a settlement or a hex that holds some.
it('gives the way up, and says where the party can be', () => {
  expect(pathTo(PLACES, place('barrow')).map((p) => p.entryId)).toEqual(['setting', 'north', 'h0412']);
  const places = [...PLACES, at('port', 'Eelport', 'area', 'south', { settlement: true }), at('quay', 'The Quay', 'location', 'port'), at('marsh', 'The Marsh', 'area', 'south'), at('hut', 'The Hut', 'location', 'marsh')];
  const holders = holdersOfLocations(places);
  expect(places.filter((p) => !canBeAt(p, holders)).map((p) => p.entryId)).toEqual(['setting', 'north', 'south', 'marsh']);
});
