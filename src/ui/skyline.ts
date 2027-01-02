// The skyline that the app draws for a town with no picture (town TWN6, #2253; twn-15; pictures M105 and M109, approved
// 2026-12-27, in the private notes). It is the approved drawing's own script (`skyline.js` there), its shapes and its
// chances in the same order: change the order of two chances here and every town looks different. A number made from the
// name drives every chance, so the same name and size give the same picture on each device, and nothing is stored.
// `Skyline.tsx` paints it.

/** The four sizes of the approved drawing, small to large. */
export type SkylineSize = 'hamlet' | 'village' | 'town' | 'city';

/** What a shape is, which names its colour (`.skyline__<paint>`, Skyline.css). */
export type SkylinePaint =
  | 'sun'
  | 'cloud'
  | `hill-${'far' | 'near'}`
  | `tree-far-${1 | 2}`
  | `tree-mid-${1 | 2 | 3 | 4}`
  | `tree-near-${1 | 2 | 3}`
  | `wall-${'far' | 'mid' | 'near' | 'tower'}`
  | `roof-${'far' | 'mid' | 'near'}`
  | 'window-dark'
  | 'window-lit'
  | 'flag'
  | 'ground';

/** One shape, an SVG path. The later lies over the earlier. */
export interface SkylineShape {
  paint: SkylinePaint;
  d: string;
}

export const SKYLINE_WIDTH = 1180;
export const SKYLINE_HEIGHT = 820;

/** How wide the houses stand, of the picture's width. */
const SPAN: Record<SkylineSize, number> = { hamlet: 330, village: 560, town: 840, city: SKYLINE_WIDTH };

const isSize = (word: string): word is SkylineSize => Object.hasOwn(SPAN, word);

/**
 * The size for a pack's own word: its last word is one of the four ("Village", "Small town"). Any other word, or none, is
 * null: the pack may call its sizes what it likes.
 */
export function skylineSizeOf(word: string | null | undefined): SkylineSize | null {
  const last = (word ?? '').trim().toLowerCase().split(/\s+/).at(-1)!;
  return isSize(last) ? last : null;
}

/** Chances from 0 to 1 in a fixed order, from the name alone. */
function chancesOf(name: string): () => number {
  let h = 2166136261;
  for (const letter of name) h = Math.imul(h ^ letter.codePointAt(0)!, 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h ^= h >>> 13;
    return ((h >>> 0) % 10000) / 10000;
  };
}

/** A tenth of a unit is finer than any screen shows, and the same on each device. */
const tenth = (n: number) => Math.round(n * 10) / 10;
const path = (parts: TemplateStringsArray, ...numbers: number[]): string => String.raw(parts, ...numbers.map(tenth));

const box = (x: number, y: number, width: number, height: number) => path`M${x} ${y}h${width}v${height}h${-width}z`;
/**
 * Drawn the same way round as `box`, so a trunk makes no hole in its crown. The radius is rounded before it is doubled:
 * a width a tenth off twice the radius moves the whole curve by pixels.
 */
const oval = (x: number, y: number, wide: number, ry: number) => {
  const rx = tenth(wide);
  return path`M${x - rx} ${y}a${rx} ${ry} 0 1 1 ${rx * 2} 0a${rx} ${ry} 0 1 1 ${-rx * 2} 0z`;
};

interface HouseLook {
  wall: SkylinePaint;
  roof: SkylinePaint;
  window: SkylinePaint;
  /** The chance that a window is there. */
  lit: number;
}

interface HouseRow extends HouseLook {
  y: number;
  width: readonly [number, number];
  height: readonly [number, number];
  from: number;
  to: number;
}

/** The skyline's shapes, back to front. No size draws a village (ours: the approved script has no picture for it). */
export function skylineShapes(name: string, size: SkylineSize | null): SkylineShape[] {
  const chance = chancesOf(name);
  const between = (low: number, high: number) => low + (high - low) * chance();
  const shapes: SkylineShape[] = [];
  const add = (paint: SkylinePaint, d: string) => shapes.push({ paint, d });

  const hill = (paint: SkylinePaint, y: number, swell: number) => {
    let d = path`M0 ${SKYLINE_HEIGHT}V${y}`;
    for (let x = 0; x <= SKYLINE_WIDTH; x += 20) d += path`L${x} ${y + Math.sin(x / 170 + y) * swell + Math.sin(x / 67 + y * 2) * swell * 0.35}`;
    add(paint, `${d}V${SKYLINE_HEIGHT}z`);
  };
  const tree = (paint: SkylinePaint, x: number, y: number, tall: number, pointed: boolean) => {
    if (pointed) return add(paint, path`M${x} ${y - tall * 2.2}L${x + tall * 0.62} ${y}H${x - tall * 0.62}z`);
    return add(paint, oval(x, y - tall, tall * 0.62, tall) + box(x - 2, y - tall * 0.5, 4, tall * 0.6));
  };
  const house = (x: number, y: number, width: number, height: number, look: HouseLook) => {
    const pitch = between(0.55, 0.95) * width;
    const flat = chance() < 0.4;
    const top = y - height;
    if (chance() < 0.5) add(look.roof, box(x + width * 0.68, top - pitch * 0.72, width * 0.13, pitch * 0.6));
    add(look.wall, box(x, top, width, height + 200));
    add(
      look.roof,
      flat
        ? path`M${x - 6} ${top}L${x + width * 0.14} ${top - pitch * 0.6}H${x + width * 0.86}L${x + width + 6} ${top}z`
        : path`M${x - 6} ${top}L${x + width / 2} ${top - pitch}L${x + width + 6} ${top}z`,
    );
    const across = width > 62 ? 2 : 1;
    const floors = height > 70 ? 2 : 1;
    for (let i = 0; i < across; i++)
      for (let floor = 0; floor < floors; floor++)
        if (chance() < look.lit) add(look.window, path`M${x + (width * (i + 0.5)) / across - 6} ${top + 34 + floor * 38}v-12a6 7 0 0 1 12 0v12z`);
  };
  const houses = ({ y, width, height, from, to, ...look }: HouseRow) => {
    let x = from;
    while (x < to) {
      const wide = between(...width);
      house(x, y + between(-8, 8), wide, between(...height), look);
      const gap = chance() < 0.2 ? 46 : 8;
      x += wide + between(-4, gap);
    }
  };

  add('sun', oval(between(300, 880), 235, 92, 92));
  for (let i = 0; i < 4; i++) {
    const [x, y, wide] = [between(0, 1000), between(60, 210), between(130, 260)];
    // The approved script shows seven tenths of each cloud, its right end.
    add('cloud', path`M${x + wide * 0.3} ${y}h${wide * 0.7}a9 9 0 0 1 0 18h${wide * -0.7}a9 9 0 0 1 0 -18z`);
  }

  hill('hill-far', 385, 26);
  for (let i = 0; i < 70; i++) {
    const [x, y, tall] = [between(0, SKYLINE_WIDTH), between(395, 425), between(16, 30)];
    tree(chance() < 0.5 ? 'tree-far-1' : 'tree-far-2', x, y, tall, chance() < 0.5);
  }
  hill('hill-near', 438, 16);

  const span = SPAN[size ?? 'village'];
  const left = (SKYLINE_WIDTH - span) / 2 + between(-60, 60);
  const right = left + span;
  for (let i = 0; i < 46; i++) {
    const x = between(0, SKYLINE_WIDTH);
    if (x >= left - 10 && x <= right + 10) continue;
    const [y, tall] = [between(455, 480), between(28, 52)];
    tree((['tree-mid-1', 'tree-mid-2', 'tree-mid-3', 'tree-mid-4'] as const)[i % 4]!, x, y, tall, chance() < 0.4);
  }

  houses({ y: 478, width: [46, 78], height: [46, 84], from: left + 40, to: right - 50, wall: 'wall-far', roof: 'roof-far', window: 'window-dark', lit: 0.8 });
  if (size !== 'hamlet') {
    // The tower with its flag, and the hall beside it.
    const x = (left + right) / 2 + between(-120, 60);
    const tall = size === 'town' || size === 'city' ? 300 : 210;
    const eaves = 500 - tall * 0.55;
    const tip = 500 - tall * 1.25;
    add('roof-mid', path`M${x} 510V${eaves}L${x + 29} ${tip}L${x + 58} ${eaves}V510z`);
    add('wall-tower', box(x, eaves, 58, tall * 0.6));
    add('window-dark', path`M${x + 21} ${500 - tall * 0.36}v-16a8 10 0 0 1 16 0v16z`);
    add('window-dark', box(x + 27, tip - 26, 4, 30));
    add('flag', path`M${x + 31} ${tip - 26}l24 7l-24 7z`);
    house(x + 50, 506, 118, 74, { wall: 'wall-tower', roof: 'roof-mid', window: 'window-dark', lit: 1 });
  }
  houses({ y: 540, width: [60, 98], height: [58, 98], from: left - 10, to: right - 20, wall: 'wall-mid', roof: 'roof-mid', window: 'window-lit', lit: 0.75 });
  hill('ground', 612, 8);
  houses({ y: 640, width: [74, 120], height: [60, 100], from: Math.max(-20, left - 120), to: Math.min(SKYLINE_WIDTH, right + 90), wall: 'wall-near', roof: 'roof-near', window: 'window-lit', lit: 0.7 });
  for (let i = 0; i < 22; i++) {
    const x = chance() < 0.5 ? between(-10, left - 70) : between(right + 60, SKYLINE_WIDTH + 10);
    const [y, tall] = [between(620, 680), between(50, 86)];
    tree((['tree-near-1', 'tree-near-2', 'tree-near-3'] as const)[i % 3]!, x, y, tall, chance() < 0.4);
  }
  return shapes;
}
