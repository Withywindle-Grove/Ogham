// The doors of the GM's dungeon map as things to tap (GmDungeonMap.tsx; SB21; 97-G63, 97-H24; #1793): the ring round the one
// whose pop-up is open, how far the picture moves up so that it stays in view, and a button a door for the keyboard and
// a screen reader. A finger's tap is useMarkerDrag.tsx's, which finds the nearest door.
import { useLayoutEffect, useState, type RefObject } from 'react';
import type { DoorBox } from '../modules/expedition/doorShape.ts';
import type { Point } from '../modules/expedition/mapView.ts';

/** What a tap on the map's doors does, in the order of the grid's doors, and the one whose pop-up is open. */
export interface MapDoors {
  doors: readonly { /** "The door between Gate hall and Long store, locked". */ name: string; pick: () => void }[];
  picked: number | null;
  /** The top edge of its pop-up on the screen; null: not measured. */
  popUpTop: number | null;
}

/** The space between a door and its ring, and the ring's own width with its light edges, in pixels. */
const RING_ROOM = 9;
const RING_WIDTH = 8;
/** How far the ring's foot stands under the door's, with a little ground under it. */
export const RING_REACH = RING_ROOM + RING_WIDTH;

/** The ring round the tapped door: the plan's colour between two light edges. */
export function DoorRing({ from, to }: { from: Point; to: Point }) {
  const box = { x: from.x - RING_ROOM, y: from.y - RING_ROOM, width: to.x - from.x + 2 * RING_ROOM, height: to.y - from.y + 2 * RING_ROOM, rx: 8 };
  return (
    <g className="gm-map__door-ring">
      <rect className="gm-map__door-ring-edge" {...box} />
      <rect className="gm-map__door-ring-ink" {...box} />
    </g>
  );
}

/** How far the picture moves up in its frame so that `foot` (a point of the frame) stands over the pop-up's top edge. */
export function useLift({ frameRef, foot, popUpTop }: { frameRef: RefObject<HTMLDivElement | null>; foot: number | null; popUpTop: number | null }): number {
  const [lift, setLift] = useState(0);
  useLayoutEffect(() => {
    const top = frameRef.current?.getBoundingClientRect().top ?? 0;
    setLift(foot === null || popUpTop === null ? 0 : Math.max(0, Math.round(top + foot - popUpTop)));
  }, [frameRef, foot, popUpTop]);
  // Gone with the pop-up in the same draw: a door's button that left the frame for one would lose the focus it gets back.
  return foot === null || popUpTop === null ? 0 : lift;
}

export function DoorButtons({ taps, boxes, screen, frame, buttons }: {
  taps: MapDoors;
  boxes: readonly (DoorBox | null)[];
  /** Where a point of the grid stands in the frame. */
  screen: (point: Point) => Point;
  frame: { width: number; height: number };
  /** Kept by number: a finger's tap gives the door's button the focus. */
  buttons: RefObject<Map<number, HTMLButtonElement>>;
}) {
  return taps.doors.map((door, i) => {
    const box = boxes[i];
    const at = box && screen({ x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 });
    // One off the frame is nothing to go to; the tapped one's stays, for the focus to come back to.
    if (!at || (i !== taps.picked && (at.x < 0 || at.y < 0 || at.x > frame.width || at.y > frame.height))) return null;
    return (
      <button
        key={i}
        ref={(el) => {
          if (el) buttons.current.set(i, el);
          else buttons.current.delete(i);
        }}
        type="button"
        className="gm-map__door"
        aria-label={door.name}
        style={{ insetInlineStart: at.x, insetBlockStart: at.y }}
        onClick={door.pick}
      />
    );
  });
}
