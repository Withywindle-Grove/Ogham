// @vitest-environment jsdom
// The map tile (#1669; 97-G1) and the map pop-up (plan dec-7 piece 5a; mc-32, mc-43, mc-43a; mockup december/01): pure
// parts on an invented picture address. jsdom measures nothing, so the frame's and the picture's sizes are given here:
// a 1,200 by 800 picture in a 400 by 300 frame (fitted, one third: 33%).
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Dialog } from './Dialog.tsx';
import { MapPopup, MapTile, type MapSource } from './MapParts.tsx';

const HARBOUR: MapSource = { src: '/invented-harbour.svg', alt: 'The Drowned Harbour, its map' };

const restore: (() => void)[] = [];
function fake<T extends object>(proto: T, key: string, get: (this: HTMLElement) => number) {
  const before = Object.getOwnPropertyDescriptor(proto, key);
  Object.defineProperty(proto, key, { configurable: true, get });
  restore.push(() => (before ? Object.defineProperty(proto, key, before) : delete (proto as Record<string, unknown>)[key]));
}
beforeAll(() => {
  fake(HTMLElement.prototype, 'clientWidth', function () {
    return this.classList.contains('map-picture') ? 400 : 0;
  });
  fake(HTMLElement.prototype, 'clientHeight', function () {
    return this.classList.contains('map-picture') ? 300 : 0;
  });
  fake(HTMLImageElement.prototype, 'naturalWidth', () => 1200);
  fake(HTMLImageElement.prototype, 'naturalHeight', () => 800);
});
afterAll(() => restore.forEach((undo) => undo()));
afterEach(cleanup);

/** The picture has come. */
function loaded(container: HTMLElement | Document = document) {
  const img = container.querySelector('img.map-picture__img');
  if (!img) throw new Error('no picture');
  act(() => {
    fireEvent.load(img);
  });
  return img as HTMLImageElement;
}

const percent = () => document.querySelector('.map-popup__percent')?.textContent;
const fit = () => screen.getByRole('button', { name: 'Fit' });

/** The tile's picture. */
const tilePicture = () => document.querySelector<HTMLImageElement>('img.map-tile__picture');

describe('the map tile (97-G1; in place of the map card, #1693)', () => {
  // Purpose: the tile is the picture alone: no heading, no words, no tools; it shows once the picture has come.
  it('shows the picture alone, with no words and no tools', () => {
    render(<MapTile source={HARBOUR} onOpen={() => undefined} />);
    const tile = screen.getByRole('region', { name: 'The map' });
    expect(tile.getAttribute('aria-busy')).toBe('true');
    fireEvent.load(tilePicture()!);
    expect(tile.getAttribute('aria-busy')).toBeNull();
    expect(tilePicture()!.hasAttribute('data-ready')).toBe(true);
    expect(within(tile).queryByRole('heading')).toBeNull();
    expect(tile.textContent).toBe('');
    expect(within(tile).getAllByRole('button')).toHaveLength(1);
  });

  // Purpose: a tap (a click) on the picture opens the map whole, and so does Enter on it: there is no button for that.
  it('opens the map whole on a tap or Enter', async () => {
    const onOpen = vi.fn();
    render(<MapTile source={HARBOUR} onOpen={onOpen} />);
    const picture = screen.getByRole('button', { name: 'The Drowned Harbour, its map: show the map whole' });
    await userEvent.click(picture);
    expect(onOpen).toHaveBeenCalledTimes(1);
    picture.focus();
    await userEvent.keyboard('{Enter}');
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  // Purpose: while the picture is on its way the tile is busy, with no broken picture; a failed picture says so plainly
  // with Try again, which asks the caller again, and there is nothing left that opens it.
  it('is busy while loading, and offers Try again on a failure', async () => {
    const onRetry = vi.fn();
    const { rerender } = render(<MapTile source={{ ...HARBOUR, src: null }} onOpen={() => undefined} onRetry={onRetry} />);
    expect(screen.getByRole('region', { name: 'The map' }).getAttribute('aria-busy')).toBe('true');
    expect(tilePicture()).toBeNull();
    rerender(<MapTile source={{ ...HARBOUR, src: null, failed: true }} onOpen={() => undefined} onRetry={onRetry} />);
    expect(screen.getByText('The map’s picture couldn’t load.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /show the map whole/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  // Purpose: a picture whose address fails to load shows the failed frame, not a broken picture.
  it('shows the failed frame when the picture itself fails', () => {
    render(<MapTile source={HARBOUR} onOpen={() => undefined} />);
    act(() => {
      fireEvent.error(tilePicture()!);
    });
    expect(screen.getByText('The map’s picture couldn’t load.')).toBeTruthy();
    expect(tilePicture()).toBeNull();
  });
});

describe('the map pop-up (mc-43, mc-43a)', () => {
  // Purpose: the pop-up names the place to a screen reader and draws no title (#1745), opens fitted (Fit marked as the
  // current view), and shows the figure to the left of the two magnifiers, then Fit; the ✕ is its only way to close (no
  // Close button).
  it('opens fitted with no title, the figure left of the magnifiers, and only the ✕ to close', () => {
    render(<MapPopup source={HARBOUR} place="The Drowned Harbour" onClose={() => undefined} />);
    loaded();
    const dialog = screen.getByRole('dialog', { name: 'The Drowned Harbour: The map' });
    expect(within(dialog).queryByText('The Drowned Harbour')).toBeNull();
    expect(within(dialog).queryAllByRole('heading')).toHaveLength(0);
    expect(percent()).toBe('33%');
    expect(fit().getAttribute('aria-pressed')).toBe('true');
    const zoom = within(dialog).getByRole('group', { name: 'Zoom' });
    expect([...zoom.children].map((el) => el.getAttribute('aria-label') ?? el.textContent)).toEqual(['33%', 'Zoom out', 'Zoom in', 'Fit']);
    expect(within(dialog).getAllByRole('button', { name: /close/i })).toHaveLength(1);
  });

  // Purpose: nothing is drawn over the picture (mc-32): the frame holds the picture and nothing else.
  it('draws nothing over the picture', () => {
    render(<MapPopup source={HARBOUR} place="The Drowned Harbour" onClose={() => undefined} />);
    loaded();
    const frame = document.querySelector('.map-popup__body .map-picture')!;
    expect([...frame.children].map((el) => el.tagName)).toEqual(['IMG']);
    expect(screen.getByRole('img', { name: 'The Drowned Harbour, its map' })).toBeTruthy();
  });

  // Purpose: zoom in makes the picture larger and lifts the Fit mark; Fit brings back the whole picture and the mark.
  it('zooms in with the magnifier and back with Fit', async () => {
    render(<MapPopup source={HARBOUR} place="The Drowned Harbour" onClose={() => undefined} />);
    loaded();
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(percent()).toBe('50%');
    expect(fit().getAttribute('aria-pressed')).toBe('false');
    await userEvent.click(fit());
    expect(percent()).toBe('33%');
    expect(fit().getAttribute('aria-pressed')).toBe('true');
  });

  // Purpose: a touch that travels further than about 10 px is a drag and moves the picture; a shorter one leaves it be
  // (dp-1).
  it('moves the picture on a drag, and not on a touch of a few px', () => {
    render(<MapPopup source={HARBOUR} place="The Drowned Harbour" onClose={() => undefined} />);
    const img = loaded();
    const frame = document.querySelector('.map-popup__body .map-picture')!;
    // Zoomed in first, so there is room to move.
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    const before = img.style.transform;
    const touch = (to: number) => {
      fireEvent.pointerDown(frame, { pointerId: 1, clientX: 200, clientY: 150, button: 0 });
      fireEvent.pointerMove(frame, { pointerId: 1, clientX: to, clientY: 150 });
      fireEvent.pointerUp(frame, { pointerId: 1, clientX: to, clientY: 150 });
    };
    touch(208);
    expect(img.style.transform).toBe(before);
    touch(240);
    expect(img.style.transform).not.toBe(before);
  });

  // Purpose (#2389; mbm-1, mc-32): a tap on a number means its place, fitted and zoomed; a drag that ends on it, a pinch, a
  // touch the system took over and a tap elsewhere mean nothing; nothing is drawn for a pin. The picture is fitted at a
  // third of its size, 16.7 px down: the pin at 25%, 50% is at (100, 150).
  it('a tap on a number says its place; a drag, a pinch or a tap elsewhere says nothing', () => {
    const onKey = vi.fn();
    render(<MapPopup source={HARBOUR} place="The Drowned Harbour" onKey={onKey} pins={[{ locationId: 'wreck', x: 25, y: 50 }]} onClose={() => undefined} />);
    const frame = () => document.querySelector('.map-popup__body .map-picture')!;
    const finger = (kind: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel', x: number, y: number, pointerId = 1) => fireEvent[kind](frame(), { pointerId, clientX: x, clientY: y, button: 0 });
    const tap = (x: number, y: number) => {
      finger('pointerDown', x, y);
      finger('pointerUp', x, y);
    };
    // Before the picture has come, a tap means nothing.
    tap(100, 150);
    loaded();
    tap(140, 150);
    finger('pointerDown', 160, 150);
    finger('pointerMove', 100, 150);
    finger('pointerUp', 100, 150);
    finger('pointerDown', 100, 150);
    finger('pointerDown', 200, 150, 2);
    finger('pointerUp', 200, 150, 2);
    finger('pointerUp', 100, 150);
    finger('pointerDown', 100, 150);
    finger('pointerCancel', 100, 150);
    expect(onKey).not.toHaveBeenCalled();
    fireEvent.click(fit());
    tap(108, 155);
    expect(onKey.mock.calls).toEqual([['wreck']]);
    // One step in about the middle (200, 150): the pin moves out to 50.
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    tap(100, 150);
    expect(onKey).toHaveBeenCalledTimes(1);
    tap(50, 150);
    expect(onKey).toHaveBeenCalledTimes(2);
    expect(frame().children).toHaveLength(1);
  });

  // Purpose (#2390; mbm-6): a ring stands on its spot, fitted and zoomed (the picture as in the test above); a tap within
  // 22 px of its middle opens its pop-up and one a pixel further does not, nor does a drag; the keyboard opens it too;
  // its ✕ closes it alone, the map stays, and so it goes with its ring.
  it('a tap on a ring opens its own pop-up over the map, by a finger and by the keyboard', () => {
    const shown = (rings = [{ id: 'wreck', x: 25, y: 50, name: 'The wreck', said: 'Suggest The wreck: rowing, 1 turn' }]) => (
      <MapPopup source={HARBOUR} place="The Drowned Harbour" rings={rings} ringPopUp={(ring) => <p>{ring.id} is here</p>} onClose={() => undefined} />
    );
    const { rerender } = render(shown());
    expect(document.querySelector('.map-ring')).toBeNull();
    loaded();
    const frame = document.querySelector('.map-popup__body .map-picture')!;
    const ring = () => screen.getByRole('button', { name: 'Suggest The wreck: rowing, 1 turn' });
    const tap = (x: number, from = x) => {
      fireEvent.pointerDown(frame, { pointerId: 1, clientX: from, clientY: 150, button: 0 });
      fireEvent.pointerMove(frame, { pointerId: 1, clientX: x, clientY: 150 });
      fireEvent.pointerUp(frame, { pointerId: 1, clientX: x, clientY: 150 });
    };
    const popUp = () => screen.queryByRole('dialog', { name: 'The wreck' });
    expect([ring().style.insetInlineStart, ring().style.insetBlockStart]).toEqual(['100px', '150px']);
    tap(123);
    tap(100, 160);
    expect(popUp()).toBeNull();
    tap(121);
    expect(within(popUp()!).getByText('wreck is here')).toBeTruthy();
    expect(ring().hasAttribute('data-open')).toBe(true);
    fireEvent.click(within(popUp()!).getByRole('button', { name: 'Close' }));
    expect(popUp()).toBeNull();
    expect(screen.getByRole('dialog', { name: 'The Drowned Harbour: The map' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(ring().style.insetInlineStart).toBe('50px');
    fireEvent.click(ring(), { detail: 1 });
    expect(popUp()).toBeNull();
    fireEvent.click(ring(), { detail: 0 });
    expect(popUp()).toBeTruthy();
    rerender(shown([]));
    expect(popUp()).toBeNull();
  });

  // Purpose: zoomed out as far as it goes, the map is fitted again and Fit is marked (never smaller than whole).
  it('stops at the whole picture when zoomed out', async () => {
    render(<MapPopup source={HARBOUR} place="The Drowned Harbour" onClose={() => undefined} />);
    loaded();
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    await userEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    await userEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(percent()).toBe('33%');
    expect(fit().getAttribute('aria-pressed')).toBe('true');
  });

  // Purpose: on a PC, + zooms in, − zooms out, an arrow moves the picture, and 0 is Fit (M5).
  it('answers the keys', () => {
    render(<MapPopup source={HARBOUR} place="The Drowned Harbour" onClose={() => undefined} />);
    const img = loaded();
    fireEvent.keyDown(window, { key: '+' });
    fireEvent.keyDown(window, { key: '+' });
    expect(percent()).toBe('75%');
    const before = img.style.transform;
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(img.style.transform).not.toBe(before);
    fireEvent.keyDown(window, { key: '-' });
    expect(percent()).toBe('50%');
    fireEvent.keyDown(window, { key: '0' });
    expect(percent()).toBe('33%');
  });

  // Purpose: with a pop-up open over the map (a door's, a rule to read), the arrows are that pop-up's: the map behind it
  // must not wander off.
  it('leaves the keys to a pop-up over it', () => {
    const map = (over: boolean) => (
      <>
        <MapPopup source={HARBOUR} place="The Drowned Harbour" onClose={() => undefined} />
        {over && <Dialog label="A rule to read" onClose={() => undefined}>Words</Dialog>}
      </>
    );
    const { rerender } = render(map(true));
    loaded();
    fireEvent.keyDown(window, { key: '+' });
    expect(percent()).toBe('33%');
    rerender(map(false));
    fireEvent.keyDown(window, { key: '+' });
    expect(percent()).toBe('50%');
  });

  // Purpose: the wheel zooms about the pointer (M5).
  it('zooms with the mouse wheel', () => {
    render(<MapPopup source={HARBOUR} place="The Drowned Harbour" onClose={() => undefined} />);
    loaded();
    fireEvent.wheel(document.querySelector('.map-popup__body .map-picture')!, { deltaY: -400, clientX: 100, clientY: 100 });
    expect(percent()).not.toBe('33%');
  });

  // Purpose: the eye goes beside the ✕ in the head, where the caller puts it.
  it('puts the caller’s head tool beside the ✕', () => {
    render(<MapPopup source={HARBOUR} place="The Drowned Harbour" headTools={<button type="button">Eye</button>} onClose={() => undefined} />);
    const head = document.querySelector('.dialog__head')!;
    expect([...head.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Eye', 'Close']);
  });

  // Purpose: loading shows a still block and one line; a failed picture one plain sentence, Try again and the line
  // that the place still works; neither shows the zoom tools (frames 5 and 6).
  it('shows the loading and failed frames without tools', () => {
    const { rerender } = render(<MapPopup source={{ ...HARBOUR, src: null }} place="The Drowned Harbour" onClose={() => undefined} />);
    expect(screen.getByText('The picture is on its way.')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Zoom' })).toBeNull();
    rerender(<MapPopup source={{ ...HARBOUR, src: null, failed: true }} place="The Drowned Harbour" onClose={() => undefined} />);
    expect(screen.getByText('The map’s picture couldn’t load.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.getByText('Everything else about the place still works: the locations are in the list.')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Zoom' })).toBeNull();
  });

  // Purpose (FX3-6, fx3-6; page 97, 97-G38): given a key, the pop-up lists it, number then name, in the order given, the
  // party's row marked, beside the picture, which keeps its frame; with no `onKey` its rows are words only.
  it("lists a given key, number then name, the party's row marked, as words only without onKey", () => {
    const key = [
      { number: '1', name: 'The jetty' },
      { number: '2', name: 'The wreck', here: true as const },
      { number: '7', name: '' },
    ];
    render(<MapPopup source={HARBOUR} place="The Drowned Harbour" mapKey={key} onClose={() => undefined} />);
    loaded();
    const region = screen.getByRole('region', { name: 'Key' });
    expect(within(region).getAllByRole('listitem').map((li) => li.textContent!.trim())).toEqual(['1 The jetty', '2 The wreck Party here', '7']);
    expect(within(region).queryAllByRole('button')).toHaveLength(0);
    expect(within(region).queryAllByRole('link')).toHaveLength(0);
    expect(document.querySelector('.map-popup__body .map-picture img')).toBeTruthy();
  });

  // Purpose (#2387; mbm-1): with `onKey` each row is one button that says its place, by touch and by keyboard.
  it('each row of the key is a tap that says its place', async () => {
    const onKey = vi.fn();
    const key = [
      { entryId: 'jetty', number: '1', name: 'The jetty', here: true as const },
      { entryId: 'wreck', number: '2', name: 'The wreck' },
    ];
    render(<MapPopup source={HARBOUR} place="The Drowned Harbour" mapKey={key} onKey={onKey} onClose={() => undefined} />);
    loaded();
    const region = screen.getByRole('region', { name: 'Key' });
    await userEvent.click(within(region).getByRole('button', { name: '2 The wreck' }));
    within(region).getByRole('button', { name: '1 The jetty Party here' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(onKey.mock.calls).toEqual([['wreck'], ['jetty']]);
  });

  // Purpose: a long key scrolls from the keyboard: it takes the focus, and there the arrows scroll its rows and leave
  // the map where it is (elsewhere in the pop-up they still move the map).
  it('takes the focus, and the arrows there leave the map be', async () => {
    render(<MapPopup source={HARBOUR} place="The Drowned Harbour" mapKey={[{ number: '1', name: 'The jetty' }]} onClose={() => undefined} />);
    loaded();
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    const img = document.querySelector('img.map-picture__img') as HTMLImageElement;
    const before = img.style.transform;
    const key = screen.getByRole('region', { name: 'Key' });
    key.focus();
    expect(document.activeElement).toBe(key);
    fireEvent.keyDown(key, { key: 'ArrowRight' });
    expect(img.style.transform).toBe(before);
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    expect(img.style.transform).not.toBe(before);
  });

  // Purpose: with no key, or an empty one (no numbered place), there is no Key at all.
  it('has no key without one, or with an empty one', () => {
    const { rerender } = render(<MapPopup source={HARBOUR} place="The Drowned Harbour" onClose={() => undefined} />);
    expect(screen.queryByRole('region', { name: 'Key' })).toBeNull();
    expect(screen.queryByText('Key')).toBeNull();
    rerender(<MapPopup source={HARBOUR} place="The Drowned Harbour" mapKey={[]} onClose={() => undefined} />);
    expect(screen.queryByRole('region', { name: 'Key' })).toBeNull();
  });

  // Purpose: Escape closes it, as every pop-up.
  it('closes on Escape', () => {
    const onClose = vi.fn();
    render(<MapPopup source={HARBOUR} place="The Drowned Harbour" onClose={onClose} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
