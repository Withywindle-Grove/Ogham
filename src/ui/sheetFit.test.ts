// How a sheet fits a tablet's screen (creation retest 4, 2026-11-09). Read from the stylesheet: jsdom draws no layout;
// the gallery's sheet specimens show it in a real browser. Purposes:
//   T2: on an iPad the last row and the foot of a sheet were cut off at the bottom. A sheet on a tablet keeps its foot
//       clear of the home indicator (the safe area in its padding) and is never taller than the screen. (A sheet is
//       no longer placed beside its button: pw-1, loop 6; it is centred, as every card.)
//   T4: a table sheet (trinkets, backgrounds, names, any describing table, the kit's rolls) takes the screen's width on
//       a tablet, by one rule for every table sheet, instead of the 440 px card that wrapped its rows as on a phone.
import { describe, expect, it } from 'vitest';

const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };
const css = fs.readFileSync('./src/ui/Dialog.css', 'utf8');

/** The body of the rule for `selector` inside the media block that starts with `media` ('' for none at the top level). */
function rule(selector: string, media = ''): string {
  const from = media ? css.indexOf(media) : 0;
  if (from < 0) return '';
  // The selector alone on its line, never as part of a longer one.
  const found = new RegExp(`(^|\\n)[ \\t]*${selector.replace(/[.]/g, '\\.')} \\{`).exec(css.slice(from));
  if (!found) return '';
  const at = from + found.index;
  return css.slice(at, css.indexOf('}', at));
}

describe('a sheet on a tablet (T2)', () => {
  it('keeps its foot clear of the home indicator and fits the screen', () => {
    const tablet = rule('.dialog--sheet', '@media (min-width: 700px)');
    // Its bottom padding (FX2-7: through `--dialog-pad-end`, so its foot that stays in view fills it too): the card's own
    // space there (#1952) and the safe area.
    expect(tablet).toContain('--dialog-pad-end: calc(var(--dialog-pad-foot) + env(safe-area-inset-bottom))');
    expect(tablet).toContain('env(safe-area-inset-bottom)');
    expect(tablet).toMatch(/max-height: calc\(100dvh/);
  });
});

describe('a table sheet on a tablet (T4)', () => {
  it('takes the screen’s width up to the page’s, one rule for every table sheet', () => {
    const table = rule('.dialog--table', '@media (min-width: 700px)');
    expect(table).toContain('width: min(1024px, 100%)');
  });
});

// Pop-ups fit the screen (FX2-7, #748; frame 72-B3). The real-browser check is tests/layout/popupsFit.spec.ts; these
// keep the rules it rests on from being dropped by a later edit.
describe('pop-ups fit the screen (FX2-7)', () => {
  const safe = 'var(--top-clear) - env(safe-area-inset-bottom)';

  // Purpose (#2161): the space at the top is the larger of 24 px and the device's own inset, never their sum, and it has
  // one home: no other stylesheet of the app reads the inset itself.
  it('the top of the window has one token, the larger of 24 px and the inset', () => {
    const tokens = fs.readFileSync('./src/ui/tokens.css', 'utf8');
    expect(tokens).toContain('--top-clear: max(var(--space-5), env(safe-area-inset-top, 0px));');
    const sheets = Object.entries(import.meta.glob<string>(['../**/*.css', '!../gallery/**'], { query: '?raw', import: 'default', eager: true }));
    expect(sheets.length).toBeGreaterThan(50);
    for (const path of ['src/app/TopRow.css', 'src/app/LogPanel.css', 'src/app/TownArrival.css']) expect(fs.readFileSync(`./${path}`, 'utf8')).toContain('var(--top-clear)');
    expect(sheets.filter(([path, text]) => !path.endsWith('/tokens.css') && text.includes('safe-area-inset-top')).map(([path]) => path)).toEqual([]);
  });

  it('a card is never taller than the screen less its margins and the safe areas (B20)', () => {
    expect(rule('.dialog')).toContain(`max-height: calc(100dvh - 2 * var(--gutter) - ${safe})`);
  });

  it('a picture is the screen’s height less its margins and the safe areas (B20)', () => {
    expect(rule('.dialog--picture')).toContain(`height: calc(100dvh - 2 * var(--gutter) - ${safe})`);
  });

  it('a centred card keeps clear of the notch and the home bar (B20)', () => {
    const backdrop = rule('.dialog__backdrop');
    expect(backdrop).toContain('var(--top-clear)');
    expect(backdrop).toContain('env(safe-area-inset-bottom)');
  });

  it("the phone's sheet from the foot is at most 90% high, as built", () => {
    expect(css).toMatch(/\.dialog--sheet,\r?\n\s+\.dialog--sheet\.dialog--wide \{[^}]*max-height: 90dvh;/);
  });

  // Purpose (#1952): the space inside a pop-up is the app's `--pad` on every side, but for the variant the Scene gives.
  it('the space inside is the app’s own, unless the Scene opens it', () => {
    for (const side of ['--dialog-pad', '--dialog-pad-side', '--dialog-pad-foot']) expect(rule('.dialog')).toContain(`${side}: var(--pad);`);
    expect(rule('.dialog--scene')).toMatch(/--dialog-pad:.*--dialog-pad-side:.*--dialog-pad-foot:/s);
  });

  it('the head and the foot stay in view while the words scroll, on the card’s own colour', () => {
    const at = css.indexOf('.dialog:not(.dialog--preview) > .dialog__head {');
    const head = css.slice(at, css.indexOf('}', at));
    expect(head).toContain('position: sticky');
    expect(head).toContain('background: var(--dialog-ground)');
    expect(head).toContain('top: calc(0px - var(--dialog-pad-top))');
    expect(rule('.dialog')).toContain('padding: var(--dialog-pad-top) var(--dialog-pad-side) var(--dialog-pad-end)');
    expect(css).toMatch(/> :last-child > \.dialog__actions:last-child \{[^}]*position: sticky;[^}]*bottom: calc\(0px - var\(--dialog-pad-end\)\)/);
  });

  // Purpose (#2161): a form that fills the window's height (a picture, a wide pop-up, the drawer) has the empty top in
  // the token its sticky head reaches through, so no row that scrolls shows over the head.
  it('the empty top of a form that fills the height is the head’s too', () => {
    expect(css.match(/--dialog-pad-top: calc\(var\(--dialog-pad\) \+ var\(--top-clear\)\);/g)).toHaveLength(3);
    expect(css).not.toMatch(/padding-top: calc\(var\(--dialog-pad\)/);
  });
});
