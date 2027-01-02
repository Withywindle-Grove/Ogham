// @vitest-environment jsdom
// Start expedition's Where as the tree of places (#2503; the drawing `place-tree`, approved 2026-12-29; the type word, A,
// 2027-01-02). Invented packs and places. What it checks, in plain words:
//   * it opens on the level that holds the place picked, else the place last visited, else World;
//   * a level lists its places by number, then those with none, and each says what it is;
//   * a tap on a place picks it at once, from the tree or from Recently visited; a row that holds places goes in;
//   * the picked row is ticked, listed even past the first forty, and scrolled into view;
//   * there is no search and no Near here;
//   * New place with no name typed: Set place stays a button and says why, and picks nothing (the audit's finding 3).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Place } from '../modules/expedition/placePlay.ts';
import type { PackPlace } from '../modules/expedition/placeTree.ts';
import { pickInTree, rowNamed } from '../testing/pickPlace.ts';
import { PlacePickerBody, type PickedPlace } from './PlacePicker.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const place = (packId: string, packName: string) => (entryId: string, name: string, type: string, parentId: string | null, extra: Partial<PackPlace> = {}): PackPlace => ({
  packId,
  packName,
  packKind: 'adventure',
  entryId,
  name,
  type,
  parentId,
  key: null,
  hex: null,
  settlement: false,
  terrain: null,
  ...extra,
});
const isle = place('pack-isle', 'Saltwick Isle');
const marsh = place('pack-reed', 'The Reed Marches');

/** An adventure of two Areas: the Harbour's seven Locations out of order in the pack, the Beach's one. */
const ISLE: PackPlace[] = [
  isle('island', 'Saltwick Island', 'region', null),
  isle('harbour', 'The Drowned Harbour', 'area', 'island'),
  isle('gate', 'The Sea Gate', 'location', 'harbour', { key: '10' }),
  isle('jetty', 'The Jetty', 'location', 'harbour', { key: '1' }),
  isle('mooring', 'The Old Mooring', 'location', 'harbour'),
  isle('mole', 'The Outer Mole', 'location', 'harbour', { key: '11' }),
  isle('anchorage', 'The Anchorage', 'location', 'harbour', { key: '0' }),
  isle('wreck', 'The Wreck', 'location', 'harbour', { key: '2' }),
  isle('breakwater', 'The Breakwater', 'location', 'harbour', { key: '3' }),
  isle('beach', 'The Shingle Beach', 'area', 'island'),
  isle('wrack', 'The Wrack Line', 'location', 'beach', { key: '1' }),
];

/** A region pack with no Location: an Area of buildings, and one of 205 hexes, the first with a town of its name. */
const hexKey = (n: number) => `T${String.fromCharCode(65 + Math.floor(n / 26))}${String.fromCharCode(65 + (n % 26))}`;
const MARCHES: PackPlace[] = [
  marsh('marches', 'The Reed Marches', 'region', null),
  marsh('moss', 'Moss Landing', 'area', 'marches'),
  marsh('post', 'The Reeve’s Post', 'building', 'moss', { key: '2' }),
  marsh('ford', 'The Ford', 'building', 'moss'),
  marsh('thorn', 'Thornwater', 'area', 'marches'),
  ...Array.from({ length: 205 }, (_, n) => marsh(`thorn-${n}`, `Thorn hex ${n}`, 'location', 'thorn', { key: hexKey(n), hex: hexKey(n) })),
  marsh('town', 'Thorn hex 0', 'area', 'thorn-0', { settlement: true, size: 'Small town' }),
];

/** A campaign place the party stood at, made from a pack's place. */
const visited = (from: PackPlace): Place => ({ id: `place-${from.entryId}`, campaignId: 'c1', name: from.name, description: '', notes: null, version: 1, notesVersion: 1, pack: { packId: from.packId, entryId: from.entryId, type: from.type, parentId: from.parentId ?? '', key: from.key ?? '' }, playersName: '', regionId: '', terrainId: '' });
const at = (entryId: string) => [...ISLE, ...MARCHES].find((p) => p.entryId === entryId)!;

function show(places: PackPlace[], recent: Place[] = [], ticked: PackPlace | null = null) {
  const picked: PickedPlace[] = [];
  render(<PlacePickerBody start places={places} recent={recent} current={null} picked={ticked} onPick={(p) => picked.push(p)} />);
  return picked;
}
const level = (name: string) => within(screen.getByRole('region', { name }));
const rows = (name: string) => level(name).getAllByRole('button').map((b) => b.textContent?.trim());
const path = () => within(screen.getByRole('navigation')).getAllByRole('button').map((b) => b.textContent?.trim());

describe('the level Where opens on (#2503)', () => {
  // Purpose: the next trip starts near the last one: the level that holds the place last visited is open.
  it('opens the level of the place last visited', () => {
    show(ISLE, [visited(at('wrack')), visited(at('jetty'))]);
    expect(rows('The Shingle Beach')).toEqual(['1 The Wrack Line Location']);
    expect(path()).toEqual(['World', 'Saltwick Island']);
  });

  // Purpose: a place picked already comes before the place last visited.
  it('opens the level of the place picked, not of the place last visited', () => {
    show(ISLE, [visited(at('jetty'))], at('wrack'));
    expect(level('The Shingle Beach').getByRole('button', { name: rowNamed('The Wrack Line'), pressed: true })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'The Drowned Harbour' })).toBeNull();
  });

  // Purpose: with no place picked or visited, World is open with each pack's outermost places; no search, no Near here.
  it('opens World where there is neither', () => {
    show([...ISLE, ...MARCHES]);
    expect(rows('World')).toEqual(['Saltwick Island Region', 'The Reed Marches Region']);
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Near here' })).toBeNull();
  });
});

describe('the rows of a level (#2503)', () => {
  // Purpose (#821): an Area's places go by number, then those with none.
  it('lists numbers in order, then the places with none', () => {
    show(ISLE, [visited(at('jetty'))]);
    expect(rows('The Drowned Harbour').map((one) => one?.replace(/ Location$/, ''))).toEqual(['0 The Anchorage', '1 The Jetty', '2 The Wreck', '3 The Breakwater', '10 The Sea Gate', '11 The Outer Mole', 'The Old Mooring']);
  });

  // Purpose (Francis, 2027-01-02, A): a hex and its town of the same name differ by their type word: "Hex", "Small town".
  it('tells a hex from its town of the same name', async () => {
    const picked = show(MARCHES, [], at('thorn-1'));
    await userEvent.click(level('Thornwater').getByRole('button', { name: 'TAA Thorn hex 0 Hex' }));
    expect(rows('Thorn hex 0')).toEqual(['TAA Thorn hex 0 Hex', 'Thorn hex 0 Small town']);
    await userEvent.click(level('Thorn hex 0').getByRole('button', { name: 'Thorn hex 0 Small town' }));
    expect(picked).toEqual([{ kind: 'pack', place: at('town') }]);
  });

  // Purpose: a Region that holds no Location is a place to pick, first in its own level; one that holds some is not.
  it('offers a Region that holds no Location, and no other', async () => {
    const picked = show([...ISLE, ...MARCHES]);
    await userEvent.click(level('World').getByRole('button', { name: rowNamed('The Reed Marches') }));
    expect(rows('The Reed Marches')).toEqual(['The Reed Marches Region', 'Moss Landing Area', 'Thornwater Area']);
    await userEvent.click(level('The Reed Marches').getByRole('button', { name: 'The Reed Marches Region' }));
    expect(picked).toEqual([{ kind: 'pack', place: at('marches') }]);
    await userEvent.click(screen.getByRole('button', { name: 'World' }));
    await userEvent.click(level('World').getByRole('button', { name: rowNamed('Saltwick Island') }));
    expect(rows('Saltwick Island')).toEqual(['The Drowned Harbour Area', 'The Shingle Beach Area']);
  });
});

describe('a place that holds places (the review of #2503)', () => {
  // Purpose (p2p-2): a town that holds Locations is no pick, as any other Area that does: the party stands at one of them.
  it('a town that holds Locations is not in its own level; one that holds buildings is', async () => {
    const town = isle('quay', 'Quay Town', 'area', 'island', { settlement: true, size: 'Small town' });
    show([...ISLE, town, isle('inn', 'The Eel Inn', 'location', 'quay')]);
    await pickInTree(userEvent, 'Saltwick Island', 'Quay Town');
    expect(rows('Quay Town')).toEqual(['The Eel Inn Location']);
    cleanup();
    show([...ISLE, town, isle('inn', 'The Eel Inn', 'building', 'quay')]);
    await pickInTree(userEvent, 'Saltwick Island', 'Quay Town');
    expect(rows('Quay Town')).toEqual(['Quay Town Small town', 'The Eel Inn Building']);
  });

  // Purpose: a hex that holds its town, picked before, is ticked when Where opens again: its own level is open, it is first.
  it('opens the level of a hex picked before, with the hex ticked', () => {
    const seen = scrolled();
    show(MARCHES, [], at('thorn-0'));
    const hex = level('Thorn hex 0').getByRole('button', { name: 'TAA Thorn hex 0 Hex', pressed: true });
    expect(seen).toEqual([hex]);
  });

  // Purpose: nothing on Start moves under a tap while the packs' places are read; offline, what works stays.
  it('shows the loading rows alone until the places are read', () => {
    render(<PlacePickerBody start places={null} recent={[visited(at('wrack'))]} current={null} onPick={() => undefined} />);
    expect(screen.queryAllByRole('button')).toEqual([]);
    cleanup();
    render(<PlacePickerBody start offline places={null} recent={[visited(at('wrack'))]} current={null} onPick={() => undefined} />);
    expect(screen.getByRole('button', { name: 'New place' })).toBeTruthy();
    expect(level('Recently visited').getAllByRole('button')).toHaveLength(1);
  });
});

/** Records the elements scrolled into view (jsdom has no scrolling of its own). */
function scrolled(): Element[] {
  const seen: Element[] = [];
  Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
    seen.push(this);
  });
  return seen;
}

describe('the list reopened (the audit’s finding 1)', () => {
  // Purpose: a ticked place's row is scrolled into view, not Recently visited's copy of it.
  it("scrolls the ticked place's row into view", () => {
    const seen = scrolled();
    show(ISLE, [visited(at('wrack'))], at('wrack'));
    expect(seen).toEqual([level('The Shingle Beach').getByRole('button', { name: rowNamed('The Wrack Line'), pressed: true })]);
  });

  // Purpose: a place ticked past the first forty rows of its level is listed, to be seen.
  it('lists a ticked place past the first forty rows', () => {
    const seen = scrolled();
    show(MARCHES, [], at('thorn-204'));
    expect(seen).toEqual([level('Thornwater').getByRole('button', { name: rowNamed('Thorn hex 204'), pressed: true })]);
  });
});

describe('a tap on a place', () => {
  // Purpose: a tap on a place picks it at once, from a level of any pack or from Recently visited.
  it('picks it at once', async () => {
    const wreck = visited(at('wreck'));
    const picked = show([...ISLE, ...MARCHES], [wreck]);
    await userEvent.click(level('The Drowned Harbour').getByRole('button', { name: rowNamed('The Jetty') }));
    const recent = level('Recently visited').getByRole('button');
    expect(recent.textContent).toContain('2. The Wreck');
    expect(recent.textContent).toContain('Location, The Drowned Harbour');
    await userEvent.click(recent);
    await pickInTree(userEvent, 'The Reed Marches', 'Moss Landing', 'The Ford');
    expect(picked).toEqual([
      { kind: 'pack', place: at('jetty') },
      { kind: 'place', place: wreck },
      { kind: 'pack', place: at('ford') },
    ]);
  });
});

describe("New place with no name typed (the audit's finding 3; hard rule 10)", () => {
  // Purpose: with no name typed, Set place stays a button and a tap says why in a pop-up, and nothing is picked.
  it('says why and picks nothing', async () => {
    const picked = show(ISLE);
    await userEvent.click(screen.getByRole('button', { name: 'New place' }));
    await userEvent.type(screen.getByRole('textbox', { name: "A place that isn't listed" }), '   ');
    await userEvent.click(screen.getByRole('button', { name: 'Set place' }));
    const why = screen.getByRole('dialog', { name: "Can't set the place" });
    expect(within(why).getByText('Type a name first.')).toBeTruthy();
    expect(picked).toEqual([]);
    await userEvent.click(within(why).getByRole('button', { name: /Close/ }));
    expect(screen.queryByRole('dialog', { name: "Can't set the place" })).toBeNull();
    expect(screen.getByRole('textbox', { name: "A place that isn't listed" })).toBeTruthy();
  });

  // Purpose: where the caller allows it (Where now?), an empty name still moves on, unnamed, with no pop-up.
  it('moves on, unnamed, where that is allowed', async () => {
    const picked: PickedPlace[] = [];
    render(<PlacePickerBody places={[]} recent={[]} current={null} allowUnnamed onPick={(p) => picked.push(p)} />);
    await userEvent.click(screen.getByRole('button', { name: 'New place' }));
    await userEvent.click(screen.getByRole('button', { name: 'Move on, unnamed' }));
    expect(picked).toEqual([{ kind: 'unnamed' }]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
