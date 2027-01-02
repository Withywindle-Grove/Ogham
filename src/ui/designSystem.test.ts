// The design system's automatic checks (docs/06 "Gallery and screenshot tests"; ruled 2026-10-25): every token
// pair has enough contrast in both themes, no stylesheet uses raw spacing, type or colour values, and the app's own
// text follows the words guide. The browser checks (targets, text sizes, screenshots) are in tests/layout.
import { describe, expect, it } from 'vitest';
import { KNOWN_INLINE_BREAKS } from './inlineStyles.known.ts';
import { copyProblems, footClassesIn, partCopies, styleRules } from './partCopies.ts';
import { ALLOWED_COPIES, KNOWN_COPIES } from './partCopies.known.ts';
import { inlineProblems, inlineRawValues, literals, rawValues } from './rawValues.ts';
import { wordProblems } from './words.ts';

// The files are listed by Vite and read from disk (CSS read through Vite comes back empty in tests). Node's file
// reader is loaded by name so the app's type settings needn't include Node.
const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };
const read = (paths: string[]) => Object.fromEntries(paths.map((p) => [p, fs.readFileSync(`.${p}`, 'utf8')]));
const styles = read(Object.keys(import.meta.glob('/src/**/*.css')));
const screens = read(Object.keys(import.meta.glob(['/src/**/*.tsx', '!/src/**/*.test.tsx', '!/src/testing/**'])));
const tokensCss = styles['/src/ui/tokens.css']!;

/** A theme's colour tokens, read from tokens.css: the :root block (light) or the data-theme="dark" block. */
function colours(theme: 'light' | 'dark'): Record<string, string> {
  const read = (block: string) => Object.fromEntries([...block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1]!, m[2]!.toLowerCase()]));
  if (theme === 'light') return read(tokensCss.slice(tokensCss.indexOf(':root {'), tokensCss.indexOf('/* Spacing scale')));
  const darkAt = tokensCss.indexOf(":root[data-theme='dark'] {");
  return read(tokensCss.slice(darkAt, tokensCss.indexOf('}', darkAt)));
}

function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** A colour washed over another, as `color-mix(in srgb, top share, ground)` draws it. */
function mix(top: string, ground: string, share: number): string {
  const channel = (i: number) => Math.round(parseInt(top.slice(i, i + 2), 16) * share + parseInt(ground.slice(i, i + 2), 16) * (1 - share));
  return `#${[1, 3, 5].map((i) => channel(i).toString(16).padStart(2, '0')).join('')}`;
}

describe('contrast, both themes (WCAG 2.2 AA)', () => {
  for (const theme of ['light', 'dark'] as const) {
    const c = colours(theme);
    it(`${theme}: text tokens are at least 4.5:1 on page, surface and sheet; control edges and the focus ring at least 3:1`, () => {
      const short: string[] = [];
      for (const bg of ['page', 'surface', 'sheet']) {
        for (const fg of ['ink', 'muted', 'accent', 'warning', 'danger', 'info', 'book-label'])
          if (contrast(c[fg]!, c[bg]!) < 4.5) short.push(`${fg} on ${bg}: ${contrast(c[fg]!, c[bg]!).toFixed(2)}`);
        for (const edge of ['control', 'outline']) if (contrast(c[edge]!, c[bg]!) < 3) short.push(`${edge} on ${bg}: ${contrast(c[edge]!, c[bg]!).toFixed(2)}`);
      }
      // A control's edge also sits on a pop-up and on the Selected wash (sp-22, 2026-11-30): a secondary button in a
      // pop-up's foot, and "Back to the party" on the reading-ahead line.
      for (const bg of ['popup', 'selected']) if (contrast(c.control!, c[bg]!) < 3) short.push(`control on ${bg}: ${contrast(c.control!, c[bg]!).toFixed(2)}`);
      if (contrast(c['on-accent']!, c.accent!) < 4.5) short.push('on-accent on accent');
      // A stat block's labels (December 5c, cr-c2) are text in the pop-up too.
      if (contrast(c['book-label']!, c.popup!) < 4.5) short.push(`book-label on popup: ${contrast(c['book-label']!, c.popup!).toFixed(2)}`);
      // The book format's sub-headings and a book table's band (dec-10 S3): the sub-heading (`--book-subhead`, ink in
      // light and muted in dark since page 70's finding 1; bookLook.test.tsx holds its values) is text on every ground
      // an entry sits on, the pop-up included; the band holds a table's text.
      for (const fg of ['ink', 'muted']) if (contrast(c[fg]!, c.popup!) < 4.5) short.push(`${fg} on popup: ${contrast(c[fg]!, c.popup!).toFixed(2)}`);
      for (const fg of ['ink', 'muted']) if (contrast(c[fg]!, c['book-band']!) < 4.5) short.push(`${fg} on book-band: ${contrast(c[fg]!, c['book-band']!).toFixed(2)}`);
      // The Selected wash (tf-4): ink and muted text on it, and its edge against it and the pop-up behind.
      for (const fg of ['ink', 'muted']) if (contrast(c[fg]!, c.selected!) < 4.5) short.push(`${fg} on selected`);
      for (const bg of ['selected', 'popup', 'sheet']) if (contrast(c['selected-edge']!, c[bg]!) < 3) short.push(`selected-edge on ${bg}`);
      // The row of choices (std-51): its quiet words on the track, and the picked ones on the pill.
      if (contrast(c.muted!, c['choice-track']!) < 4.5) short.push('muted on choice-track');
      const pill = c['choice-pill'] ?? c.popup!;
      if (contrast(c.ink!, pill) < 4.5) short.push('ink on choice-pill');
      for (const tone of ['danger', 'safe', 'spent']) if (contrast(c.ink!, mix(c[tone]!, pill, 0.22)) < 4.5) short.push(`ink on the pill of ${tone}`);
      // Notes: the ramp's quiet fill behind the darkest step (light) or ink (dark).
      for (const tone of ['warning', 'danger', 'info']) {
        const text = theme === 'light' ? c[`${tone}-5`]! : c.ink!;
        if (contrast(text, c[`${tone}-1`]!) < 4.5) short.push(`${tone} note`);
      }
      expect(short).toEqual([]);
    });

    // The button fill (la-1, la-2; page 79's measured table): an ordinary button's words, and a danger word, are text on
    // the fill; ink stays readable while pressed; and the fill stands a step apart from the sheet and the pop-up it sits
    // on (light 1.22:1 on both, dark 1.42:1 and 1.28:1), so a button reads as something to press.
    it(`${theme}: ink is at least 4.5:1 on the button fill and the pressed fill; the fill is a step apart from sheet and pop-up`, () => {
      const short: string[] = [];
      for (const bg of ['button-fill', 'button-press']) if (contrast(c.ink!, c[bg]!) < 4.5) short.push(`ink on ${bg}: ${contrast(c.ink!, c[bg]!).toFixed(2)}`);
      for (const fg of ['muted', 'danger']) if (contrast(c[fg]!, c['button-fill']!) < 4.5) short.push(`${fg} on button-fill: ${contrast(c[fg]!, c['button-fill']!).toFixed(2)}`);
      for (const bg of ['sheet', 'popup']) if (contrast(c['button-fill']!, c[bg]!) < 1.2) short.push(`button-fill on ${bg}: ${contrast(c['button-fill']!, c[bg]!).toFixed(2)}`);
      expect(short).toEqual([]);
    });

    // Purpose (prt-8; page 105): the edge and the lines of a joined pill are graphics, so they stand out from the button
    // fill and from the pop-up. In light the token names another colour token; in dark it has a colour of its own.
    it(`${theme}: a joined pill's line is at least 3:1 on the button fill and the pop-up`, () => {
      const named = /--pill-line:\s*var\(--([a-z0-9-]+)\)/.exec(tokensCss)?.[1] ?? '';
      const line = c['pill-line'] ?? c[named]!;
      const short = ['button-fill', 'popup'].filter((bg) => contrast(line, c[bg]!) < 3).map((bg) => `pill-line on ${bg}: ${contrast(line, c[bg]!).toFixed(2)}`);
      expect(short).toEqual([]);
    });

    // Purpose (scene-build #1676, 97-G35): the number of the place where the party is stands on a disc of the lamp's
    // light, and the other places' numbers on a muted disc: each reads at 4.5:1. The number on the light has one colour
    // for both modes, so it is read from the light block.
    it(`${theme}: a place's number reads at 4.5:1 on its disc, the party's and any other`, () => {
      expect(contrast({ ...colours('light'), ...c }['on-glow']!, c['light-glow']!)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.popup!, c.muted!)).toBeGreaterThanOrEqual(4.5);
    });

    // Purpose (scene-build #1697; 97-G71 to 97-G74): the state a trap is in is a word on a filled button, red, green or
    // blue: the word reads at 4.5:1 on each; and the trap's ring in that colour is a graphic on the pop-up, 3:1.
    it(`${theme}: a state's word reads at 4.5:1 on its fill, and its ring at 3:1 on the pop-up`, () => {
      const short: string[] = [];
      for (const fill of ['danger', 'safe', 'spent']) {
        if (contrast(c['on-accent']!, c[fill]!) < 4.5) short.push(`on-accent on ${fill}: ${contrast(c['on-accent']!, c[fill]!).toFixed(2)}`);
        for (const bg of ['popup', 'sheet']) if (contrast(c[fill]!, c[bg]!) < 3) short.push(`${fill} on ${bg}: ${contrast(c[fill]!, c[bg]!).toFixed(2)}`);
      }
      expect(short).toEqual([]);
    });

    // S12 (st-10, 2026-11-14): a light's ring on a party circle is a graphic on its rank's surface, inside the card's
    // sheet on the page: the lit-light glow reaches 3:1 on all three.
    it(`${theme}: the lit-light glow is at least 3:1 on page, surface and sheet (a light's ring is a graphic)`, () => {
      const short = ['page', 'surface', 'sheet'].filter((bg) => contrast(c['light-glow']!, c[bg]!) < 3).map((bg) => `light-glow on ${bg}: ${contrast(c['light-glow']!, c[bg]!).toFixed(2)}`);
      expect(short).toEqual([]);
    });

    // The sign of a row that gives treasure (#2383; Francis, 2026-12-29: the open hand alone) is a graphic on the card and
    // in a box.
    it(`${theme}: the open hand of a row that gives is at least 3:1 on the card and in a box`, () => {
      const short = ['page', 'surface'].filter((bg) => contrast(c['give-hand']!, c[bg]!) < 3).map((bg) => `give-hand on ${bg}: ${contrast(c['give-hand']!, c[bg]!).toFixed(2)}`);
      expect(short).toEqual([]);
    });

    // K1 Rose, the leaving fill (pt-39; page 85, 85-K): Give, Use and Drop's words are ink on the fill, and the fill's
    // edge marks the button out on the sheet and the pop-up it sits on.
    it(`${theme}: ink is at least 4.5:1 on the leaving fill; its edge at least 3:1 on sheet and pop-up`, () => {
      const short: string[] = [];
      if (contrast(c.ink!, c['leaving-fill']!) < 4.5) short.push(`ink on leaving-fill: ${contrast(c.ink!, c['leaving-fill']!).toFixed(2)}`);
      for (const bg of ['sheet', 'popup']) if (contrast(c['leaving-edge']!, c[bg]!) < 3) short.push(`leaving-edge on ${bg}: ${contrast(c['leaving-edge']!, c[bg]!).toFixed(2)}`);
      expect(short).toEqual([]);
    });

    // J2, the track (pt-38; page 85, 85-J): its tokens name other colour tokens; the words of a button on the track are
    // ink at least 4.5:1, and the chosen one's words at least 4.5:1 on its raised face (16 px bold is not large text).
    it(`${theme}: the track's words are at least 4.5:1 on the track, the chosen one's on its raised face`, () => {
      const darkAt = tokensCss.indexOf(":root[data-theme='dark'] {");
      const block = theme === 'light' ? tokensCss.slice(tokensCss.indexOf(':root {'), tokensCss.indexOf('/* Spacing scale')) : tokensCss.slice(darkAt, tokensCss.indexOf('}', darkAt));
      const named = (token: string) => {
        const m = new RegExp(`--${token}:\\s*var\\(--([a-z0-9-]+)\\)`).exec(block);
        expect(m, `--${token} names a colour token`).not.toBeNull();
        return c[m![1]!]!;
      };
      const short: string[] = [];
      if (contrast(c.ink!, named('track')) < 4.5) short.push(`ink on track: ${contrast(c.ink!, named('track')).toFixed(2)}`);
      if (contrast(named('track-chosen-text'), named('track-chosen')) < 4.5) short.push(`track-chosen-text on track-chosen: ${contrast(named('track-chosen-text'), named('track-chosen')).toFixed(2)}`);
      expect(short).toEqual([]);
    });

    // Rows of three's "here" (ruling 7b of sitting C on PR 1053; 85-B1): the place a thing is in has the chosen words'
    // colour on the Selected wash, so those words are at least 4.5:1 on it.
    it(`${theme}: the here look's words are at least 4.5:1 on the Selected wash`, () => {
      const darkAt = tokensCss.indexOf(":root[data-theme='dark'] {");
      const block = theme === 'light' ? tokensCss.slice(tokensCss.indexOf(':root {'), tokensCss.indexOf('/* Spacing scale')) : tokensCss.slice(darkAt, tokensCss.indexOf('}', darkAt));
      const m = /--track-chosen-text:\s*var\(--([a-z0-9-]+)\)/.exec(block);
      expect(m, '--track-chosen-text names a colour token').not.toBeNull();
      expect(contrast(c[m![1]!]!, c.selected!)).toBeGreaterThanOrEqual(4.5);
    });

    // Purpose (crosshatch-maps CM2, #1861; page 98): on a level the app draws, the hatch, the dots, and the edge of the
    // floor stand out from their ground, and the GM's two floors differ in brightness, not in hue alone.
    it(`${theme}: a level the app draws: hatch and dots 3:1, the floor's edge 12:1, the two floors 1.6:1`, () => {
      const pairs: [string, string, number][] = [
        ['map-hatch', 'map-ground', 3],
        ['map-players-hatch', 'map-players-ground', 3],
        ['map-dots', 'map-players-ground', 3],
        ['map-floor', 'map-floor-unexplored', 1.6],
        ['map-wall', 'map-floor', 3],
        ['map-wall', 'map-floor-unexplored', 3],
        // The edge of the floor: its wall on the GM's ground; on the players' ground the floor itself in light, the wall in dark.
        ['map-wall', 'map-ground', 12],
        [theme === 'light' ? 'map-floor' : 'map-wall', 'map-players-ground', 12],
      ];
      const short = pairs.filter(([a, b, least]) => contrast(c[a]!, c[b]!) < least).map(([a, b]) => `${a} on ${b}: ${contrast(c[a]!, c[b]!).toFixed(2)}`);
      expect(short).toEqual([]);
    });

    // Purpose (RC-5; 84-M): an ember's core is a graphic that says a casting is left, so each kind's core reaches 3:1
    // on every surface a spell row, a tile or a pinned block sits on; the plain kind too, a use left (lsc-6).
    it(`${theme}: each ember's core is at least 3:1 on page, surface, sheet and pop-up`, () => {
      const short = ['ember-arcane', 'ember-divine', 'ember-plain'].flatMap((ember) =>
        ['page', 'surface', 'sheet', 'popup'].filter((bg) => contrast(c[ember]!, c[bg]!) < 3).map((bg) => `${ember} on ${bg}: ${contrast(c[ember]!, c[bg]!).toFixed(2)}`),
      );
      expect(short).toEqual([]);
    });

    // Purpose (scene-build, #1654; page 97): a raised tile's words are at least 4.5:1 on its fill and on the accent, and
    // its icons, the quiet eye and the diagram's sun and moon are graphics of at least 3:1.
    it(`${theme}: the raised tile's words are at least 4.5:1, its icons and the quiet eye 3:1; the diagram's sun and moon 3:1 on the page`, () => {
      // The dark fill is a mix of the ink over the page: worked out here from the share the token gives.
      const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      const mixed = (share: number) => `#${channels(c.ink!).map((v, i) => Math.round(v * share + channels(c.page!)[i]! * (1 - share)).toString(16).padStart(2, '0')).join('')}`;
      const darkAt = tokensCss.indexOf(":root[data-theme='dark'] {");
      const share = /--tile-fill: color-mix\(in srgb, var\(--ink\) (\d+)%, var\(--page\)\)/.exec(tokensCss.slice(darkAt));
      expect(share, 'the dark fill is the ink over the page').not.toBeNull();
      expect(tokensCss.slice(0, darkAt)).toContain('--tile-fill: var(--page);');
      const fill = theme === 'light' ? c.page! : mixed(Number(share![1]) / 100);
      const pairs: [string, string, string, number][] = [
        ['ink on the fill', c.ink!, fill, 4.5],
        ['on-accent on accent', c['on-accent']!, c.accent!, 4.5],
        ['muted (icon, quiet eye) on the fill', c.muted!, fill, 3],
        ['info icon on the fill', c.info!, fill, 3],
        ['accent icon and edge on the fill', c.accent!, fill, 3],
        ['a waiting level (blue edge and bar, #1842) on the fill', c['level-waits']!, fill, 3],
        ['a level to take (gold edge and bar, #1842) on the fill', c['level-ready']!, fill, 3],
        // One colour for each meaning (std-24, std-27; #2455), on a tile and on an opened one.
        ...['sky-plum', 'sky-rose', 'sky-amber', 'sky-coral', 'sky-green', 'info', 'coin-gold', 'coin-silver', 'coin-copper', 'coin-pale'].flatMap((tone): [string, string, string, number][] => [
          [`${tone} on the fill`, c[tone]!, fill, 3],
          [`${tone} on an opened tile`, c[tone]!, c.selected!, 3],
        ]),
        ['a heading on the fill (std-23)', c['book-label']!, fill, 4.5],
        ['sun on the page', c['light-glow']!, c.page!, 3],
        ['moon on the page', c.moon!, c.page!, 3],
      ];
      expect(pairs.filter(([, fg, bg, least]) => contrast(fg, bg) < least).map(([what, fg, bg]) => `${what}: ${contrast(fg, bg).toFixed(2)}`)).toEqual([]);
    });

    // Purpose (MGT4, #2131; page 104): the red of disfavour is an icon's or an edge's colour, 3:1 on every ground page
    // 104 puts it on, its own wash included (14% on a tile, 18% on a pop-up); words on those washes are ink or muted,
    // 4.5:1. The raised tile is the page in light, the ink at 11% over the page in dark (97-G1).
    it(`${theme}: the red of disfavour is at least 3:1 on its grounds and washes; words on the washes at least 4.5:1`, () => {
      const tile = theme === 'light' ? c.page! : mix(c.ink!, c.page!, 0.11);
      const washes = { 'the tile’s wash': mix(c.disfavour!, tile, 0.14), 'the pop-up’s wash': mix(c.disfavour!, c.popup!, 0.18) };
      const grounds = { page: c.page!, surface: c.surface!, sheet: c.sheet!, popup: c.popup!, tile, ...washes };
      const short = Object.entries(grounds).filter(([, bg]) => contrast(c.disfavour!, bg) < 3).map(([name]) => `disfavour on ${name}`);
      for (const [name, bg] of Object.entries(washes)) for (const fg of ['ink', 'muted']) if (contrast(c[fg]!, bg) < 4.5) short.push(`${fg} on ${name}`);
      expect(short).toEqual([]);
    });

    // Purpose (#2688): the gold of favour is an icon's or an edge's colour too: 3:1 on the open book's page and a pop-up, and
    // on the chip's own wash (14% over the pop-up); the chip's word on that wash is ink, 4.5:1.
    it(`${theme}: the gold of favour is at least 3:1 on its grounds and its chip's wash; the word on the wash at least 4.5:1`, () => {
      const wash = mix(c.favoured!, c.popup!, 0.14);
      const grounds = { page: c.page!, surface: c.surface!, sheet: c.sheet!, popup: c.popup!, 'the chip’s wash': wash };
      expect(Object.entries(grounds).filter(([, bg]) => contrast(c.favoured!, bg) < 3).map(([name]) => name)).toEqual([]);
      expect(contrast(c.ink!, wash)).toBeGreaterThanOrEqual(4.5);
      for (const css of ['PatronIcon.css', 'PatronStandingChip.css']) expect(styles[`/src/ui/${css}`]).toContain('var(--favoured)');
    });

    // Purpose (std-40, #2492): the name on a book's rules tile is ink, at least 4.5:1 on its pale blue, which is the info
    // blue over the raised tile's fill: 14% in light, 24% in dark, in both of the dark theme's places.
    it(`${theme}: ink is at least 4.5:1 on a rules tile`, () => {
      const shares = [...tokensCss.matchAll(/--tile-rule: color-mix\(in srgb, var\(--info\) (\d+)%, var\(--tile-fill\)\);/g)].map((m) => Number(m[1]));
      expect(shares).toEqual([14, 24, 24]);
      const tile = theme === 'light' ? c.page! : mix(c.ink!, c.page!, 0.11);
      expect(contrast(c.ink!, mix(c.info!, tile, shares[theme === 'light' ? 0 : 1]! / 100))).toBeGreaterThanOrEqual(4.5);
    });

    // Purpose (MGT4; 104-F1, 104-G1): the headings on the open book's pale band are ink, 4.5:1, and muted words are too.
    it(`${theme}: ink and muted words are at least 4.5:1 on the open book’s band`, () => {
      expect(['ink', 'muted'].filter((fg) => contrast(c[fg]!, c['open-book-band']!) < 4.5)).toEqual([]);
    });
  }

  // Purpose (MGT4; 104-D10): the gold symbol on each spell book's cover is measured against 3:1. Five approved covers
  // fall short; their numbers stand here until Francis rules (#2131), so a changed colour shows. The book's title under
  // the picture says which book it is, never the symbol alone.
  it('the gold symbol on each spell book’s cover: 3:1, or the measured shortfall of the approved colour', () => {
    const c = colours('light');
    const measured = Object.fromEntries(['moss', 'slate', 'russet', 'umber', 'plum', 'iron'].map((id) => [id, contrast(c['cover-gold']!, c[`cover-${id}`]!).toFixed(2)]));
    expect(measured).toEqual({ moss: '2.62', slate: '2.74', russet: '3.13', umber: '2.71', plum: '2.98', iron: '2.78' });
  });
});

describe('tokens only', () => {
  it('no stylesheet uses a raw spacing, type or colour value (tokens.css is where they live)', () => {
    const raw = Object.entries(styles)
      .filter(([path]) => !path.endsWith('/tokens.css'))
      .flatMap(([path, css]) => rawValues(css).map((v) => `${path}:${v.line} ${v.property}: ${v.value}`));
    expect(raw).toEqual([]);
  });

  it('the checker finds raw values and leaves tokens, 0, sizes and borders alone', () => {
    const css = '.a {\n  padding: 6px 0;\n  font-size: 13px;\n  color: #ff0000;\n  margin: var(--space-2);\n  width: 320px;\n  border: 1px solid var(--rule);\n  gap: 0;\n}';
    expect(rawValues(css).map((v) => v.kind)).toEqual(['spacing', 'type', 'colour']);
  });
});

// Check 5 (hard rule 7; docs/specs/hard-rule-and-size-checks.md): the same rule for inline `style` values in the app's
// components. Planted sources use invented names only.
describe('tokens only in inline styles', () => {
  const found = (source: string) => inlineRawValues(source).map((v) => `${v.line} ${v.property}: ${v.kind}`);

  // Purpose: a length written with a unit in an inline style fails, naming its line, property and kind.
  it('a px or rem length fails', () => {
    expect(found('<p className="bog" style={{ padding: \'12px\' }}>\n  <i style={{ marginTop: "1.5rem" }} />\n</p>')).toEqual(['1 padding: length', '2 margin-top: length']);
  });

  // Purpose: a colour written as a literal fails, whether hex, rgb or a named colour, on its own or inside a ternary.
  it('a hex, rgb or named colour fails', () => {
    const source = "<b style={{ color: '#7a1f1f', background: lit ? 'rgb(10, 20, 30)' : 'var(--surface)' }} />\n<s style={{ borderColor: 'SlateGray' }} />";
    expect(found(source)).toEqual(['1 color: colour', '1 background: colour', '2 border-color: colour']);
  });

  // Purpose: a colour word in a value that isn't a colour (an animation's name, a picture's file name) passes, while a
  // colour name on a colour property or a custom property, and a hex, rgb or hsl value on any property, still fail.
  it('a colour name counts only on a colour property; hex, rgb and hsl count everywhere', () => {
    const source = [
      "<a style={{ animationName: 'tan', backgroundImage: 'url(snow.png)', background: 'url(snow.png) no-repeat', gridArea: 'red', fontFamily: 'Plum Serif' }} />",
      "<a style={{ outline: 'thin solid red', borderTop: 'solid navy', fill: 'olive', '--edge': 'teal' }} />",
      "<a style={{ boxShadow: 'inset 0 0 0 #123456', '--glow': 'hsl(10 20% 30%)', filter: 'drop-shadow(rgb(1 2 3))' }} />",
    ].join('\n');
    expect(found(source)).toEqual([
      '2 outline: colour', '2 border-top: colour', '2 fill: colour', '2 --edge: colour',
      '3 box-shadow: colour', '3 --glow: colour', '3 filter: colour',
    ]);
  });

  // Purpose: a unit length fails on a size or border property too (the spec's check 5 names any length with a unit),
  // unlike the stylesheet scan, which leaves sizes and borders alone.
  it('a unit length on width, height or border fails', () => {
    const source = "<u style={{ width: '320px', maxHeight: '12rem', border: '1px solid var(--rule)' }} />";
    expect(found(source)).toEqual(['1 width: length', '1 max-height: length', '1 border: length']);
  });

  // Purpose: a bare number on a spacing, size or type property is a pixel value React writes for you, so it fails too.
  it('a bare number on padding, width or font size fails', () => {
    const source = '<u style={{ padding: 12, width: wide ? 320 : -4, fontSize: (18) }} />';
    expect(found(source)).toEqual(['1 padding: bare number', '1 width: bare number', '1 font-size: bare number']);
  });

  // Purpose: what the rule allows passes: tokens, a calc() of tokens, 0, percentages, bare numbers on properties that
  // aren't spacing, size, type or colour, and values only known at run time (a measured position, a data fraction).
  it('a token, a calc of tokens, 0, a percentage and a bare number on flex, order, opacity or z-index pass', () => {
    const source = [
      "<a style={{ padding: 'var(--space-2) var(--space-3)', marginLeft: `calc(var(--space-5) * ${depth})`, gap: 'calc(var(--space-1) + var(--space-2))' }} />",
      "<a style={{ margin: 0, top: '0', inset: '0px', inlineSize: '56%', width: `${share * 100}%`, color: 'var(--ink)', background: 'transparent' }} />",
      "<a style={{ flex: 1, order: 2, opacity: 0.5, zIndex: 3, animationName: 'tan-fade', fontFamily: 'Lantern Sans' }} />",
      "<a style={shown ? ({ top: spot.top, '--lift-top': `${lift.top}px`, transform: `translateY(${by}px)`, ...rest } as Place) : undefined} />",
    ].join('\n');
    expect(found(source)).toEqual([]);
  });

  // Purpose: a bare number on a weight, radius, border, outline or stroke property fails too: each has a token.
  it('a bare number on font weight, border radius, border width, outline or stroke width fails', () => {
    const source = '<u style={{ fontWeight: 700, borderRadius: 8, borderTopWidth: 2, outlineOffset: 2, strokeWidth: 2 }} />';
    expect(found(source)).toEqual(['1 font-weight: bare number', '1 border-radius: bare number', '1 border-top-width: bare number', '1 outline-offset: bare number', '1 stroke-width: bare number']);
  });

  // Purpose: a comment line in a style object doesn't hide the member after it (it would pass silently otherwise).
  it('a comment before a member does not hide its bare number', () => {
    const source = '<u\n  style={{\n    // the gutter\n    padding: 12,\n    /* a note */ margin: 4,\n  }}\n/>';
    expect(found(source)).toEqual(['4 padding: bare number', '5 margin: bare number']);
  });

  // Purpose: a template with a `${` that never closes ends the scan instead of hanging the test run.
  it('an unclosed template part ends instead of looping', () => {
    expect(literals('`12px ${gap')).toEqual(['12px ']);
  });

  // Purpose: React writes line height, font weight and stroke width without a unit, so the message doesn't call their
  // number pixels.
  it('a bare line height or stroke width is reported as a bare number, not pixels', () => {
    expect(inlineProblems({ '/src/app/Bog.tsx': '<i style={{ lineHeight: 1.5, strokeWidth: 2, gap: 4 }} />' }, [])).toEqual([
      '/src/app/Bog.tsx:1 line-height: 1.5 is a bare number; use a token (hard rule 7)',
      '/src/app/Bog.tsx:1 stroke-width: 2 is a bare number; use a token (hard rule 7)',
      '/src/app/Bog.tsx:1 gap: 4 is a bare number (pixels); use a token (hard rule 7)',
    ]);
  });

  // Purpose: the known list only gets shorter: a listed break passes, a new one fails, and a fixed one still listed fails.
  it('a break on the known list passes; a new break, or a listed one that no longer breaks, fails', () => {
    const breaks = { '/src/app/Bog.tsx': "<i style={{ padding: '4px', color: 'red' }} />", '/src/app/Lurker.tsx': "<i style={{ gap: 'var(--space-1)' }} />" };
    const known = [
      { file: '/src/app/Bog.tsx', property: 'padding', reason: 'a planted old case' },
      { file: '/src/app/Lurker.tsx', property: 'gap', reason: 'fixed since' },
    ];
    expect(inlineProblems(breaks, known)).toEqual([
      "/src/app/Bog.tsx:1 color: 'red' is a raw colour; use a token (hard rule 7)",
      '/src/app/Lurker.tsx gap is on the known list (src/ui/inlineStyles.known.ts) but no longer breaks: take it off the list',
    ]);
  });

  // Purpose: the real components pass: every inline raw value is on the known list, and every listed one still breaks.
  it("the app's components write no raw value in an inline style outside the known list", () => {
    const components = Object.fromEntries(Object.entries(screens).filter(([path]) => !path.startsWith('/src/gallery/')));
    expect(inlineProblems(components, KNOWN_INLINE_BREAKS)).toEqual([]);
  });
});

// A screen's own copy of a shared part (docs/06, The standard look; #2307): each kind of part has one home, and today's
// copies are a list that only gets shorter.
describe('no new copy of a shared part', () => {
  const file = '/src/app/Bog.css';
  const kindsIn = (css: string, footClasses?: Set<string>) => partCopies({ [file]: css }, footClasses).map((c) => c.kind);

  // Purpose: a new copy of each kind fails, and its message says which shared part to use.
  it('a new copy of each kind fails, with the part to use in its place', () => {
    const css = [
      '.bog { box-shadow: var(--shadow-tile); }',
      '.dialog__actions > .bog__go { flex: 1; }',
      '.bog__name { font-family: var(--font-folio-body); }',
      '.bog__row { border-bottom: var(--line-hair) dotted var(--rule); }',
    ].join('\n');
    expect(copyProblems(partCopies({ [file]: css }), [], [])).toEqual([
      '/src/app/Bog.css:1 .bog draws its own raised tile; give it the class tile-surface (src/ui/tileSurface.css)',
      "/src/app/Bog.css:2 .dialog__actions > .bog__go lays out a pop-up's foot by itself; use the shared foot (src/ui/Dialog.css)",
      '/src/app/Bog.css:3 .bog__name names an old typeface; use --font-book-text, or --font-heading and --font-body, which the root sets',
      '/src/app/Bog.css:4 .bog__row draws a dotted or double line; a line between rows is thin and solid, in --rule',
    ]);
  });

  // Purpose: a line hidden behind a token, a style of its own or a custom property is still found; a solid line, a
  // dotted underline under words, the new typeface's tokens and a comment are no copies.
  it('finds a line behind a token or a name of its own, and leaves a solid line, an underline and a comment alone', () => {
    for (const line of ['border-top: var(--divider)', 'border-block-end: var(--row-rule)', 'border-style: dotted', 'border-top: 3px double var(--rule)', '--bog-line: 1px dotted var(--rule)'])
      expect(kindsIn(`.bog { ${line}; }`), line).toEqual(['line']);
    expect(kindsIn('.bog { font-weight: var(--weight-folio-heading) }')).toEqual(['typeface']);
    for (const fine of ['border-top: var(--line-hair) solid var(--rule)', 'text-decoration: underline dotted', 'font-family: var(--font-heading), var(--font-body)', 'box-shadow: var(--tile-glow)'])
      expect(kindsIn(`.bog { ${fine}; }`), fine).toEqual([]);
    expect(kindsIn('/* .bog { box-shadow: var(--shadow-tile); } */\n.bog { /* border: 1px dotted; */ color: var(--ink); }')).toEqual([]);
  });

  // Purpose (#2324): a section heading, a small name and an error band of a page's own are found, each with the part to
  // use; a button or a row's name in the same size, a thin warning edge and a rule that only places the shared line are not.
  it('finds a heading, a small name and an error line of its own, and leaves what only looks near them', () => {
    const css = [
      '.bog__title { font-size: var(--text-20); font-weight: var(--weight-book-name); }',
      '.bog__what { font-family: var(--font-book-descriptor); }',
      '.bog__failed { border-left: 4px solid var(--warning); }',
    ].join('\n');
    expect(copyProblems(partCopies({ [file]: css }), [], [])).toEqual([
      '/src/app/Bog.css:1 .bog__title draws its own section heading; use SectionHeading (src/ui/SectionHeading.tsx)',
      '/src/app/Bog.css:2 .bog__what draws its own small name; use SmallName (src/ui/SmallName.tsx)',
      '/src/app/Bog.css:3 .bog__failed draws its own error line; use ErrorLine (src/ui/ErrorLine.tsx), or the warning sign where it is no error',
    ]);
    const big = 'font-size: var(--text-20); font-weight: 700';
    for (const [rule, kinds] of [
      [`.bog h3 { ${big} }`, ['heading']],
      [`.bog__head { ${big} }`, ['heading']],
      ['.bog { font-variant: small-caps }', ['small name']],
      ['.bog { border-inline-start: 4px solid var(--warning) }', ['error']],
      ['.bog > .form-error { background: none }', ['error']],
      [`.bog__name { ${big} }`, []],
      [`.bog__go { ${big} }`, []],
      ['.bog__title { font-size: var(--text-20) }', []],
      ['.bog { border: 1px solid var(--warning) }', []],
      ['.bog > .form-error { flex: 1; margin: 0 }', []],
    ] as const)
      expect(kindsIn(rule), rule).toEqual(kinds);
  });

  // Purpose (#2322): a page's rule that draws the shared row of choices anew is found; one that only places it, or styles
  // what holds it, is not.
  it('finds a page that draws the row of choices its own way', () => {
    expect(kindsIn('.bog > .button-row { background: none }')).toEqual(['choice']);
    expect(kindsIn('.bog .button-row > button { font-size: var(--text-16) }')).toEqual(['choice']);
    expect(kindsIn('.bog > .button-row { flex: none }')).toEqual([]);
    expect(kindsIn('.bog:has(> .button-row) { background: none }')).toEqual([]);
  });

  // Purpose (#2323): a page's rule that draws the pill of − and + anew is found; one that only places the pill or gives
  // its number a width, and the average's line under it, is not.
  it('finds a page that draws its own − and +', () => {
    expect(kindsIn('.bog .stepper__step { border: 0 }')).toEqual(['stepper']);
    expect(kindsIn('.bog > .typed-stepper { background: none }')).toEqual(['stepper']);
    expect(kindsIn('.bog__stepper { border-radius: var(--radius) }')).toEqual(['stepper']);
    expect(kindsIn('.bog .stepper__value { min-inline-size: 6em }')).toEqual([]);
    expect(kindsIn('.bog .average-stepper__line { border: 0 }')).toEqual([]);
  });

  // Purpose: a part's own home may hold it, and no other file.
  it("a part's home is no copy", () => {
    const homes = { '/src/ui/tileSurface.css': '.a { box-shadow: var(--shadow-tile); }','/src/ui/Dialog.css': '.dialog__actions { gap: 0; }', '/src/ui/tokens.css': ':root { --row-rule: 1px dotted red; --font-body: var(--font-folio-body); }' };
    expect(partCopies(homes)).toEqual([]);
    expect(partCopies({ '/src/ui/Dialog.css': homes['/src/ui/tileSurface.css'] }).map((c) => c.kind)).toEqual(['tile']);
  });

  // Purpose: a foot styled through the page's own class counts, where a component writes that class beside
  // dialog__actions; a class of the same shape that stands elsewhere does not.
  it("a foot's own class counts where a component puts it beside dialog__actions", () => {
    const feet = footClassesIn({ '/src/app/Bog.tsx': '<div className="dialog__actions bog__foot">\n// the foot (`.dialog__actions`)\n<p className="fen__foot" />' });
    expect([...feet]).toEqual(['bog__foot']);
    expect(kindsIn('.bog__foot > button { flex: 1; }', feet)).toEqual(['foot']);
    expect(kindsIn('.fen__foot, .bog__foot-note { flex: 1; }', feet)).toEqual([]);
  });

  // Purpose: rules inside @media count, with their own line and their selector on one line; braces in a string do not
  // break the reading.
  it('reads rules inside a media query, and a string that holds a brace', () => {
    const css = ".bog::before { content: '}'; }\n@media (max-width: 599px) {\n  .bog,\n  .fen {\n    box-shadow: var(--shadow-tile);\n  }\n}\n.fen { color: var(--ink) }";
    expect(partCopies({ [file]: css })).toEqual([{ file, kind: 'tile', selector: '.bog, .fen', line: 3 }]);
  });

  // Purpose: the lists count rules, not files. A listed copy passes; a second rule in the same file fails, with the
  // same selector too; a listed one that is gone must come off the list.
  it('a listed copy passes; a second one in its file, or a listed one that is gone, fails', () => {
    const tile = (selector: string) => `${selector} { box-shadow: var(--shadow-tile); }`;
    const known = [{ file, kind: 'tile' as const, selector: '.bog' }];
    const problems = (css: string) => copyProblems(partCopies({ [file]: css }), known, [{ file, kind: 'line', selector: '.way', reason: 'a planted hidden way' }]);
    const way = '.way { border-style: dotted; }';
    expect(problems(`${tile('.bog')} ${way}`)).toEqual([]);
    expect(problems(`${tile('.bog')} ${way}\n${tile('.fen')}`)).toEqual(['/src/app/Bog.css:2 .fen draws its own raised tile; give it the class tile-surface (src/ui/tileSurface.css)']);
    expect(problems(`${tile('.bog')} ${way}\n${tile('.bog')}`)).toEqual(['/src/app/Bog.css:2 .bog draws its own raised tile; give it the class tile-surface (src/ui/tileSurface.css)']);
    expect(problems(way)).toEqual(['/src/app/Bog.css | tile | .bog is on a list in src/ui/partCopies.known.ts but is gone: take it off the list']);
    expect(problems(tile('.bog'))).toEqual(['/src/app/Bog.css | line | .way is on a list in src/ui/partCopies.known.ts but is gone: take it off the list']);
  });

  // Purpose: the real stylesheets hold no copy that is not on a list, and every listed one is still there.
  it("the app's stylesheets hold no copy of a shared part outside the known list", () => {
    expect(copyProblems(partCopies(styles, footClassesIn(screens)), KNOWN_COPIES, ALLOWED_COPIES)).toEqual([]);
  });
});

// The raised tile's surface (#2308; std-3, std-13): one rule that every tile takes by its class.
describe('the tile surface', () => {
  // Purpose: the surface is one rule, weaker than any class, so a part's own edge, corner or fill wins over it.
  it('is one rule: the fill, the card corner, the shadow and no edge, weaker than any class', () => {
    expect(styleRules(styles['/src/ui/tileSurface.css']!).map(({ selector, declarations }) => ({ selector, declarations }))).toEqual([
      {
        selector: ':where(.tile-surface, .raised-tile)',
        declarations: [
          { property: 'border', value: '0' },
          { property: 'border-radius', value: 'var(--radius-card)' },
          { property: 'background', value: 'var(--tile-fill)' },
          { property: 'box-shadow', value: 'var(--shadow-tile)' },
        ],
      },
    ]);
  });

  // Purpose: no part loads the surface itself, so each page that starts the app, the gallery or the layout checks does.
  it('is loaded with the base sheets by the app, the gallery and the layout page', () => {
    for (const [path, source] of Object.entries(read(['/src/main.tsx', '/src/gallery/main.tsx', '/src/testing/layoutHarness.tsx'])))
      expect(source, path).toMatch(/import '\.{1,2}\/(ui\/)?base\.css';[\s\S]*import '\.{1,2}\/(ui\/)?tileSurface\.css';/);
  });
});

describe('one Close (tf-8)', () => {
  it('no screen writes Close as a text button: every Close is the ✕ part (CloseButton)', () => {
    const found = Object.entries(screens).flatMap(([path, source]) =>
      // A button with its own name (the disappearing message's "Close the message") is an action, not a view's Close.
      source.split(/\r?\n/).flatMap((line, n, lines) => ((/^\s*(‹ )?Close\s*$/.test(line) && !/aria-label=/.test(lines[n - 1] ?? '')) || /['"]‹ Close['"]/.test(line) ? [`${path}:${n + 1}`] : [])),
    );
    expect(found).toEqual([]);
  });

  // Purpose (ruled B 2026-11-03, tf-8's scope check): no pop-up has a Back ‹ that only closes it; a Back always goes
  // back a step, and closing is the ✕.
  it('no Back button closes a pop-up: a Back that would is the ✕ instead', () => {
    const closes = /aria-label="Back[^"]*"[^>]*onClick=\{(?:onClose|close|\(\) => (?:onClose|close(?:\.current)?)\(\))\}/;
    const found = Object.entries(screens).flatMap(([path, source]) => source.split(/\r?\n/).flatMap((line, n) => (closes.test(line) ? [`${path}:${n + 1}`] : [])));
    expect(found).toEqual([]);
    expect(closes.test('<button type="button" className="dialog__back" aria-label="Back" onClick={() => close.current()}>')).toBe(true);
  });
});

/**
 * Where stylesheets define and use a custom property: each rule that does, by file and selector. Comments are dropped
 * first, so a comment naming the token is neither.
 */
function tokenPlaces(sheets: Readonly<Record<string, string>>, token: string): { defines: string[]; uses: string[] } {
  const defines: string[] = [];
  const uses: string[] = [];
  const name = token.replace(/[-]/g, '\\-');
  for (const [path, css] of Object.entries(sheets)) {
    for (const rule of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const at = `${path} ${rule[1]!.trim()}`;
      if (new RegExp(`(^|[;\\s])${name}\\s*:`).test(rule[2]!)) defines.push(at);
      if (new RegExp(`var\\(\\s*${name}\\b`).test(rule[2]!)) uses.push(at);
    }
  }
  return { defines, uses };
}

/** The type tokens a sheet sets to a size under 14 px, as "--text-12: 12px". */
const smallTypeTokens = (css: string): string[] =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--text-[\w-]+)\s*:\s*(?:calc\(\s*)?(\d+(?:\.\d+)?)px/g)].flatMap(([, name, size]) => (Number(size) < 14 ? [`${name}: ${size}px`] : []));

describe('no :has() on what a part changes while it measures', () => {
  // Purpose: no sheet asks with `:has()` for an attribute that a part changes while it measures. With such a rule, each
  // change makes the browser work through the whole page again: two of them made the gallery take 25 s to open in place
  // of 5, and every page of the app loaded them.
  // The attributes are those a part sets from what it has measured: ButtonRow's data-shape, RaisedTile's data-measuring
  // and data-smallest, SceneBand's data-fit, LevelTabs' data-share, data-cut-start and data-cut-end, and GmDungeonMap's
  // data-scrolled. A new part that measures itself adds its attribute here. Classes that a part toggles while it measures
  // are not covered.
  it('no sheet has such a rule', () => {
    const measured = /\[data-(shape|measuring|smallest|fit|share|cut-start|cut-end|scrolled)(?![\w-])/;
    /** What stands inside the brackets of each `:has(…)` of a selector, nested brackets included. A bracket in a quoted value is counted too: no sheet has one. */
    const insideHas = (selector: string): string[] =>
      [...selector.matchAll(/:has\(/g)].map((has) => {
        const from = has.index + has[0].length;
        let depth = 1;
        let to = from;
        for (; to < selector.length; to++) {
          if (selector[to] === '(') depth++;
          else if (selector[to] === ')' && --depth === 0) break;
        }
        return selector.slice(from, to);
      });
    const slowRules = (css: string): string[] =>
      [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)].flatMap(([, selector]) => (insideHas(selector!).some((inside) => measured.test(inside)) ? [selector!.trim()] : []));
    expect(Object.entries(styles).flatMap(([path, css]) => slowRules(css).map((s) => `${path} ${s}`))).toEqual([]);
    // The check finds one, also past a nested bracket, and leaves a comment, a plain attribute rule, another `:has()`
    // and an attribute that stands after the `:has()` alone.
    const slow = ".fen-row:has(> :is([data-shape='two'], [data-shape='list'])) + .fen-tile";
    const nested = '.fen:has(> :not(.lantern) [data-cut-end])';
    const harmless = ".fen:has(> .lantern) > [data-shape='list']";
    expect(
      slowRules(`/* .old:has([data-shape]) {} */ ${slow} { display: block; } ${nested} { gap: 0; } .fen > [data-shape='list'] + .fen-tile { gap: 0; } .fen:has(> .lantern) { gap: 0; } ${harmless} { gap: 0; }`),
    ).toEqual([slow, nested]);
  });
});

// Nothing is under 14 px (06, Type). The one exception, the at-times line's 12 px token (pp-24), is out since #2574:
// no sheet sets a smaller type token, and none defines, uses or sets inline the old one.
describe('no type size under 14 px', () => {
  it('no type token is under 14 px, and --text-save-line is nowhere', () => {
    expect(Object.entries(styles).flatMap(([path, css]) => smallTypeTokens(css).map((t) => `${path} ${t}`))).toEqual([]);
    expect(tokenPlaces(styles, '--text-save-line')).toEqual({ defines: [], uses: [] });
    const inline = Object.entries(screens).flatMap(([path, source]) => (source.includes('--text-save-line') ? [path] : []));
    expect(inline).toEqual([]);
    // The check finds a small token, scaled or not, and leaves 14 px, a comment and another kind of token alone.
    expect(smallTypeTokens(':root { --text-12: calc(12px * var(--text-scale, 1)); --text-note: 13.5px; --text-14: calc(14px * 1); /* --text-10: 10px; */ --space-3: 12px; }')).toEqual(['--text-12: 12px', '--text-note: 13.5px']);
  });

  it('the check finds a second use, a second definition, and leaves a comment alone', () => {
    const planted = {
      '/a.css': ':root {\n  --text-save-line: calc(12px * var(--text-scale, 1));\n}',
      '/b.css': '/* --text-save-line was the one exception */\n.stat-tile__at-times {\n  font-size: var(--text-save-line);\n}\n@media (min-width: 40rem) {\n  .bog-lurker__note { font-size: var(--text-save-line); }\n}',
      '/c.css': '.marsh { --text-save-line: 13px; }',
    };
    expect(tokenPlaces(planted, '--text-save-line')).toEqual({
      defines: ['/a.css :root', '/c.css .marsh'],
      uses: ['/b.css .stat-tile__at-times', '/b.css .bog-lurker__note'],
    });
  });
});

describe('words guide', () => {
  it("the app's own text has no exclamation marks, Title Case labels or listed phrases", () => {
    const found = Object.entries(screens).flatMap(([path, source]) => wordProblems(source).map((p) => `${path}:${p.line} ${p.why}: ${p.text}`));
    expect(found).toEqual([]);
  });

  it('the checker catches each kind and passes plain sentence case', () => {
    const source = ['<p>Saved successfully!</p>', "const label = 'Add New Item';", "const hint = 'Add item to the Party stash';", "const x = a !== b;"].join('\n');
    expect(wordProblems(source).map((p) => p.why)).toEqual(['exclamation mark', '"successfully"', 'Title Case']);
  });

  // Purpose (pkb-26, #1885): the one ruled text with an exclamation mark passes, and only as it was ruled.
  it('passes "Cannot move!" alone, and no longer text that holds it', () => {
    expect(wordProblems('<span>Cannot move!</span>')).toEqual([]);
    expect(wordProblems('<span>You cannot move!</span>').map((p) => p.why)).toEqual(['exclamation mark']);
  });
});
