// @vitest-environment jsdom
// The book format's one look (spec docs/specs/creation-entry-format.md, CEF1, #704; rulings cef-1, cef-2, cef-7, cef-10,
// cef-11, docs/design/rulings/creation-entry-format-a-2026-12-06.md; page 70, frames A1, D1 to D4, E1, F1 to F5). The
// shared parts every entry and pop-up in the book's format read: the name, the sub-headings, the labelled lines, the
// foot and the tokens. jsdom applies no stylesheet, so the rules are read from the CSS itself; the computed look is
// checked in a real browser (tests/layout/bookLook.spec.ts). Invented names only (hard rule 2).
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BookType, EntryPanel } from './creation.tsx';
import { Dialog } from './Dialog.tsx';

afterEach(cleanup);

const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };
const css = (path: string) => fs.readFileSync(path, 'utf8').replace(/\s+/g, ' ');

/** The declarations of the first rule whose selector list is exactly `selector`, in one line. */
function rule(path: string, selector: string): string {
  const text = css(path).replace(/\/\*.*?\*\//g, '');
  // The whole selector of a rule, not the end of a longer one.
  const found = [...text.matchAll(/(?:^|\})\s*([^{}]+?)\s*\{/g)].find((m) => m[1] === selector);
  expect(found, `${selector} in ${path}`).toBeDefined();
  const open = found!.index! + found![0].length;
  return text.slice(open, text.indexOf('}', open));
}

/** One theme's block of tokens.css: light (`:root`), the dark media query, or the explicit dark theme. */
function tokens(block: 'light' | 'dark-media' | 'dark-theme'): string {
  const text = css('src/ui/tokens.css');
  if (block === 'light') return text.slice(text.indexOf(':root {'), text.indexOf('@media (prefers-color-scheme: dark)'));
  const at = block === 'dark-media' ? text.indexOf('@media (prefers-color-scheme: dark)') : text.indexOf(":root[data-theme='dark'] {");
  return text.slice(at, text.indexOf('}', at));
}

describe("the entry's name (cef-2)", () => {
  it('reads in its own case as the book heading, in the book label’s red, at 700 and 24 px, with no capitals or tracking', () => {
    // Purpose: the name is a calm heading, not shouting capitals: Bitter 700 in its own case, in the label's red.
    render(
      <BookType>
        <EntryPanel name="Warden of the Drowned Lantern Fen" meta="Fen Rules, p. 12" lead="Keeps the marsh lamps." headings={[]} onPick={() => {}} onClose={() => {}} asSheet />
      </BookType>,
    );
    const name = within(screen.getByRole('dialog')).getByRole('heading', { name: 'Warden of the Drowned Lantern Fen' });
    expect(name.className).toBe('dialog__title');
    expect(name.textContent).toBe('Warden of the Drowned Lantern Fen');
    // A pop-up's title (std-5) and an entry's name beside a step: one look, two rules.
    for (const look of [rule('src/ui/Dialog.css', '.dialog__title'), rule('src/ui/creation.css', '.book-heading')]) {
      for (const line of ['font-family: var(--font-book-text);', 'font-weight: var(--weight-book-name);', 'font-size: var(--text-24);', 'color: var(--book-label);']) expect(look).toContain(line);
      expect(look).not.toContain('text-transform');
      expect(look).not.toContain('letter-spacing');
    }
  });

  it('sits 8 px over what follows: the head row of a book pop-up adds nothing to the card’s 8 px gap', () => {
    // Purpose: a two-line name keeps its distance (finding 4): the card's gap is --space-2, and no head takes a margin of
    // its own under it.
    expect(css('src/ui/tokens.css')).toContain('--gap: var(--space-2);');
    expect(rule('src/ui/Dialog.css', '.dialog')).toContain('gap: var(--gap);');
    expect(rule('src/ui/Dialog.css', '.dialog__head')).not.toMatch(/margin-block-end|margin:/);
  });
});

describe('the sub-headings and the labelled lines (finding 1, finding 2, cef-10)', () => {
  it('a sub-heading is Bitter 700 at 20 px in the sub-heading colour, which is ink in light and muted in dark', () => {
    // Purpose: the red name is the only red heading: sub-headings sit under it in ink (muted in dark), at its weight.
    const look = rule('src/ui/bookFaces.css', '.book-subhead');
    for (const line of ['font-family: var(--font-book-text);', 'font-weight: var(--weight-book-name);', 'font-size: var(--text-20);', 'color: var(--book-subhead);']) expect(look).toContain(line);
    expect(tokens('light')).toContain('--book-subhead: var(--ink);');
    expect(tokens('dark-media')).toContain('--book-subhead: var(--muted);');
    expect(tokens('dark-theme')).toContain('--book-subhead: var(--muted);');
  });

  it("creation's step headings take the sub-heading's look too", () => {
    // Purpose: a pick group's title and a field group's legend ("Hit points", "Who they are") match the entries' (cef-10).
    const look = rule('src/ui/creation.css', '.book-type :is(.pick-group__title, .campaign-fields__legend)');
    for (const line of ['font-weight: var(--weight-book-name);', 'color: var(--book-subhead);']) expect(look).toContain(line);
  });

  it('labelled lines sit 8 px apart, and a patron’s ladder keeps its indent', () => {
    // Purpose: a long entry reads as lines, not one block (finding 2); the ladder's tiers stay under their label.
    expect(rule('src/ui/bookFaces.css', '.book-line')).toContain('margin: 0 0 var(--space-2);');
    expect(rule('src/ui/bookFaces.css', '.book-line--sub')).toContain('margin-inline-start: var(--space-4);');
  });
});

describe('the foot (cef-7)', () => {
  it("an entry's foot and a pop-up's foot have no rule over them, and keep their space", () => {
    // Purpose: nothing cuts Pick or Move points off from what they act on; the space still keeps reading and acting
    // apart. A reading pop-up's foot is the one foot since #2321 (105-2: 8 px over it, beside the card's own gap).
    for (const [path, selector, space] of [
      ['src/ui/creation.css', '.entry-panel__foot', 'padding-block-start: var(--space-3);'],
      ['src/ui/Dialog.css', '.dialog__actions', 'margin-block-start: var(--space-2);'],
    ] as const) {
      const look = rule(path, selector);
      expect(look).not.toMatch(/border/);
      expect(look).toContain(space);
    }
  });

  it("a long reading pop-up's foot takes the hair rule its words scroll under, as every other foot does", () => {
    // Purpose: when a reading pop-up's words run on under its button, the thin line shows they go on (Francis, 9 Dec, the
    // decision card on cef-7 against FX2-7 / frame 72-B3); cef-7's "no rule" holds only where nothing scrolls.
    const text = css('src/ui/Dialog.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const found = /\.dialog--overflows > \.dialog__actions:last-child,\s*\.dialog--overflows > :last-child > \.dialog__actions:last-child\s*\{([^}]*)\}/.exec(text);
    expect(found, 'the long foot rule, a reading foot not left out').not.toBeNull();
    expect(found![1]).toContain('border-block-start: var(--line-hair) solid var(--rule);');
    expect(text).not.toMatch(/:not\(\.dialog__reading-foot\)/);
  });

  it("a reading pop-up's own button stands alone in the one foot", () => {
    // Purpose: a pop-up you only read closes by its ✕; a foot holds only a button that does more (std-6, onp-5).
    render(
      <Dialog label="Bog lurker" reading readingAction={<button type="button">Move points</button>} onClose={() => {}}>
        <p>Waits under the reeds.</p>
      </Dialog>,
    );
    const foot = screen.getByRole('dialog').querySelector('.dialog__reading-foot')!;
    expect(within(foot as HTMLElement).getAllByRole('button').map((b) => b.textContent)).toEqual(['Move points']);
    expect(foot.classList.contains('dialog__actions')).toBe(true);
  });
});

describe('the tokens (cef-11, finding 14, finding 1)', () => {
  it('in dark the book label is the rose brick in both dark blocks; light keeps the brick and the accent is untouched', () => {
    // Purpose: in dark the name and labels part from the copper link and Pick (cef-11); light mode does not move.
    expect(tokens('light')).toContain('--book-label: #b5482c;');
    expect(tokens('light')).toContain('--accent: #6e2a1f;');
    for (const block of ['dark-media', 'dark-theme'] as const) {
      expect(tokens(block)).toContain('--book-label: #e9877c;');
      expect(tokens(block)).toContain('--accent: #c9875a;');
    }
  });

  it('the book table’s title bar reads its letter-spacing from a token', () => {
    // Purpose: hard rule 7: the bar's tracking is a token, not a raw value (no visible change).
    expect(rule('src/ui/creation.css', '.book-table caption, .book-tap-head__bar')).toContain('letter-spacing: var(--tracking-book-bar);');
    expect(tokens('light')).toContain('--tracking-book-bar: 0.06em;');
  });

  it('the tokens no reader uses any more are gone', () => {
    // Purpose: the name's old 900 and the sub-heading's old 800 left with the old look; nothing reads them.
    const all = ['src/ui/tokens.css', 'src/ui/creation.css', 'src/ui/bookFaces.css', 'src/ui/Dialog.css'].map(css).join(' ');
    expect(all).not.toContain('--weight-book-heading');
    expect(all).not.toContain('--weight-book-subhead');
  });
});
