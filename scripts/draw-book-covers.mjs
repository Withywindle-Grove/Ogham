// Draws the six spell books' pictures (MGT4, #2131; page 104, 104-D7 and 104-D10): src/ui/bookCovers/<id>.png.
//   node scripts/draw-book-covers.mjs
// Run it after a change to a `--cover-*` token (src/ui/tokens.css) or to a symbol, and commit the pictures.
// The book is the app's own drawing, seen from its tail and its fore edge: P(u, v, z) goes u from the spine to the fore
// edge, v from the tail to the head, z down through the book. The symbols are the icon set's (src/ui/iconSet/).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromiumPath } from './frames.mjs';

const root = new URL('../', import.meta.url);
/** Each cover, in the order books are given them (src/ui/bookCovers.ts), and its symbol in the icon set. */
export const COVERS = [
  ['moss', 'linden-leaf'],
  ['slate', 'moon'],
  ['russet', 'flame'],
  ['umber', 'mountains'],
  ['plum', 'third-eye'],
  ['iron', 'book-key'],
];
/** The drawing's box, and the picture's size: three times the 124 px a tablet shows, for the sharpest screens. */
const BOX = { x: 4, y: 14, width: 150, height: 112 };
export const SIZE = { width: 372, height: 278 };

const CORNER = [16, 62];
const TO_FORE_EDGE = [86, 35];
const TO_HEAD = [46, -43];
const DEPTH = 19;
const BOARD = 3;
const SYMBOL_WIDTH = 0.44;
const SYMBOL_HEIGHT = SYMBOL_WIDTH * 1.16;

const round = (x) => Math.round(x * 100) / 100;
const P = (u, v, z = 0) => [0, 1].map((i) => round(CORNER[i] + u * TO_FORE_EDGE[i] + v * TO_HEAD[i] + (i ? z : 0)));
const at = (...point) => P(...point).join(' ');
const shape = (points, fill) => `<path d="M${points.map((p) => p.join(' ')).join('L')}Z" fill="${fill}"/>`;

/** The cover tokens' values, by name without the dashes. */
export function coverTokens() {
  const css = readFileSync(new URL('src/ui/tokens.css', root), 'utf8');
  return Object.fromEntries([...css.matchAll(/--(cover-[a-z-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
}

function symbolPath(name) {
  return /fill="#fff" d="([^"]+)"/.exec(readFileSync(new URL(`src/ui/iconSet/${name}.svg`, root), 'utf8'))[1];
}

/** One cover's drawing as an SVG document. */
export function coverSvg([id, symbol], tokens = coverTokens()) {
  const colour = (name) => {
    const value = tokens[`cover-${name}`];
    if (!value) throw new Error(`src/ui/tokens.css has no --cover-${name}`);
    return value;
  };
  const cover = colour(id);
  const edge = colour(`${id}-edge`);
  const foot = DEPTH + BOARD;
  const [left, top] = [round(P(0, 0)[0] - 7), P(0, 0)[1]];
  const corner = (right, head) => {
    const f = (x, y) => at(right ? 1 - x : x, head ? 1 - y : y);
    return `<path d="M${f(0, 0)}L${f(0.17, 0)}Q${f(0.13, 0.11)} ${f(0, 0.19)}Z" fill="${colour('brass')}"/>`;
  };
  const leaf = (share) => {
    const z = BOARD + share * (DEPTH - BOARD);
    return `M${at(0.03, 0.02, z)}L${at(0.97, 0.02, z)}L${at(0.97, 0.98, z)}`;
  };
  const scale = [...TO_FORE_EDGE.map((x) => (x * SYMBOL_WIDTH) / 512), ...TO_HEAD.map((x) => (-x * SYMBOL_HEIGHT) / 512)].map((x) => x.toFixed(5));
  const face = [P(0, 0), P(1, 0), P(1, 1), P(0, 1)];
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BOX.x} ${BOX.y} ${BOX.width} ${BOX.height}" width="${SIZE.width}" height="${SIZE.height}">`,
    '<defs><linearGradient id="light" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".13"/><stop offset="1" stop-color="#000" stop-opacity=".08"/></linearGradient>',
    '<radialGradient id="shadow"><stop offset=".5" stop-opacity=".22"/><stop offset="1" stop-opacity="0"/></radialGradient></defs>',
    '<ellipse cx="84" cy="108" rx="58" ry="13" fill="url(#shadow)"/>',
    // The back board.
    shape([P(0, 0, DEPTH), P(1, 0, DEPTH), P(1, 0, foot), P(0, 0, foot)], cover),
    shape([P(1, 0, DEPTH), P(1, 1, DEPTH), P(1, 1, foot), P(1, 0, foot)], edge),
    shape([P(0, 0, DEPTH), P(1, 0, DEPTH), P(1, 1, DEPTH), P(0, 1, DEPTH)], edge),
    // The leaves: the tail, the fore edge, and two lines between them.
    shape([P(0, 0, BOARD), P(0.97, 0.02, BOARD), P(0.97, 0.02, DEPTH), P(0, 0, DEPTH)], colour('leaves')),
    shape([P(0.97, 0.02, BOARD), P(0.97, 0.98, BOARD), P(0.97, 0.98, DEPTH), P(0.97, 0.02, DEPTH)], colour('leaves-end')),
    `<path d="${[0.33, 0.66].map(leaf).join('')}" stroke="${colour('leaves-line')}" stroke-width=".6" fill="none" opacity=".7"/>`,
    // The rounded spine, then the ribbon.
    `<path d="M${at(0, 0)}C${left} ${top} ${left} ${round(top + foot + 1)} ${at(0, 0, foot)}L${at(0.05, 0, foot)}C${round(left + 7)} ${round(top + foot)} ${round(left + 7)} ${round(top + 5)} ${at(0.05, 0, BOARD)}Z" fill="${edge}"/>`,
    `<path d="M${at(0.47, 0, 8)}L${at(0.55, 0, 8)}c-1 8 -5 11 -7 17l-2.4 8l-2.3 -3.4l-4.2 1.1c3 -8 7 -12 9 -23Z" fill="${edge}"/>`,
    // The front board: its two edges, its face, the light on it.
    shape([P(0, 0), P(1, 0), P(1, 0, BOARD), P(0, 0, BOARD)], edge),
    shape([P(1, 0), P(1, 1), P(1, 1, BOARD), P(1, 0, BOARD)], edge),
    shape(face, cover),
    shape(face, 'url(#light)'),
    // The brass: four corners, and where they turn over the board's edges.
    corner(false, false) + corner(true, false) + corner(true, true) + corner(false, true),
    shape([P(0, 0), P(0.17, 0), P(0.17, 0, BOARD), P(0, 0, BOARD)], colour('brass-side')),
    shape([P(0.83, 0), P(1, 0), P(1, 0, BOARD), P(0.83, 0, BOARD)], colour('brass-side')),
    shape([P(1, 0), P(1, 0.19), P(1, 0.19, BOARD), P(1, 0, BOARD)], colour('brass-end')),
    shape([P(1, 0.81), P(1, 1), P(1, 1, BOARD), P(1, 0.81, BOARD)], colour('brass-end')),
    `<path transform="matrix(${scale.join(' ')} ${at(0.5 - SYMBOL_WIDTH / 2, 0.5 + SYMBOL_HEIGHT / 2)})" fill="${colour('gold')}" d="${symbolPath(symbol)}"/>`,
    '</svg>',
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({ executablePath: chromiumPath() });
  const page = await browser.newPage({ viewport: SIZE });
  const folder = new URL('src/ui/bookCovers/', root);
  mkdirSync(folder, { recursive: true });
  for (const cover of COVERS) {
    await page.setContent(`<style>body{margin:0}svg{display:block}</style>${coverSvg(cover)}`);
    const file = fileURLToPath(new URL(`${cover[0]}.png`, folder));
    writeFileSync(file, await page.screenshot({ omitBackground: true }));
    console.log(file);
  }
  await browser.close();
}
