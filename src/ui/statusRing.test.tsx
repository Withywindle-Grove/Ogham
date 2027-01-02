// @vitest-environment jsdom
// The Status ring part (06 Components; plan m5b-creation-retest-3 F; mockups players/02, players/03). Purposes:
//   A tile is one button (the tap), named for a screen reader; its ring, name and words are decorative inside it.
//   The arc draws the share of the time left: 4 of 6 is two thirds of the circle; 0 left draws no arc.
//   The ring's colour is its tone's token (light → glow, harm → danger, boon → info, neutral → ink), set on the ring.
//   A known icon draws its symbol; an unknown one, or none, draws the first letter in ink.
//   No end: the track is dashed and there is no arc.
//   The sheet's big ring is 84 px with a 7 px stroke; the tile's 52 px with 5.
//   The name stops at two lines (then …), the tile is 72 px wide and at least 88 tall: the CSS says so.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LightRing, StatusRing, StatusRingMark } from './StatusRing.tsx';

afterEach(() => cleanup());

/** The part's own CSS, read from disk (the test runner doesn't load style sheets). */
async function ringCss() {
  const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };
  return fs.readFileSync('./src/ui/StatusRing.css', 'utf8');
}

const arcOf = (root: ParentNode) => root.querySelector('.status-ring__arc');
const dashShare = (el: Element) => {
  const [drawn, length] = (el.getAttribute('stroke-dasharray') ?? '').split(' ').map(Number);
  return drawn! / length!;
};

describe('the Status ring tile', () => {
  it('is one button, named for a screen reader, that opens the sheet', async () => {
    const onOpen = vi.fn();
    render(<StatusRing name="Blessed" icon="star" tone="boon" fraction={4 / 6} words="4 turns" label="Blessed, 4 turns left. Details" onOpen={onOpen} />);
    const button = screen.getByRole('button', { name: 'Blessed, 4 turns left. Details' });
    expect(button.textContent).toContain('Blessed');
    expect(button.textContent).toContain('4 turns');
    await userEvent.setup().click(button);
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('draws two thirds of the circle for 4 of 6, and no arc at 0 left', () => {
    const { container, rerender } = render(<StatusRingMark name="Blessed" icon="star" tone="boon" fraction={4 / 6} />);
    expect(dashShare(arcOf(container)!)).toBeCloseTo(2 / 3, 3);
    rerender(<StatusRingMark name="Blessed" icon="star" tone="boon" fraction={0} />);
    expect(arcOf(container)).toBeNull();
    expect(container.querySelector('.status-ring__track')).not.toBeNull();
  });

  it("takes its tone's colour token", () => {
    const tones = { light: 'var(--light-glow)', harm: 'var(--danger)', boon: 'var(--info)', neutral: 'var(--ink)' } as const;
    for (const [tone, token] of Object.entries(tones)) {
      const { container } = render(<StatusRingMark name="Torch-lit" icon="flame" tone={tone} fraction={1} />);
      const mark = container.querySelector<HTMLElement>('.status-ring__mark')!;
      expect(mark.style.getPropertyValue('--ring-tone')).toBe(token);
      cleanup();
    }
  });

  it('draws its symbol for a known icon; for an unknown one, or none, the first letter in ink', () => {
    const { container, rerender } = render(<StatusRingMark name="Poisoned" icon="drop" tone="harm" fraction={1} />);
    expect(container.querySelector('.status-ring__symbol svg')).not.toBeNull();
    expect(container.querySelector('.status-ring__letter')).toBeNull();
    rerender(<StatusRingMark name="muddy boots" icon="no-such-symbol" fraction={1} />);
    expect(container.querySelector('.status-ring__letter')?.textContent).toBe('M');
    expect(container.querySelector<HTMLElement>('.status-ring__mark')!.style.getPropertyValue('--ring-tone')).toBe('var(--ink)');
    rerender(<StatusRingMark name="Weary" fraction={1} />);
    expect(container.querySelector('.status-ring__letter')?.textContent).toBe('W');
  });

  it('with no end, dashes the track and draws no arc', async () => {
    const css = await ringCss();
    const { container } = render(<StatusRingMark name="Down" icon="bed" tone="harm" fraction={1} endless />);
    expect(container.querySelector('.status-ring__track--endless')).not.toBeNull();
    expect(arcOf(container)).toBeNull();
    expect(css).toMatch(/\.status-ring__track--endless \{[^}]*stroke-dasharray/);
  });

  it('is 84 px with a 7 px stroke in the sheet, 52 px with 5 on the tile', () => {
    const { container, rerender } = render(<StatusRingMark name="Blessed" fraction={1} big />);
    const svg = () => container.querySelector('svg.status-ring__svg')!;
    expect(svg().getAttribute('width')).toBe('84');
    expect(container.querySelector('.status-ring__track')!.getAttribute('stroke-width')).toBe('7');
    rerender(<StatusRingMark name="Blessed" fraction={1} />);
    expect(svg().getAttribute('width')).toBe('52');
    expect(container.querySelector('.status-ring__track')!.getAttribute('stroke-width')).toBe('5');
  });

  // Variant bare (S12, the party circle): the symbol alone in its tone, no ring; a letter drawn in ink, as text.
  it('bare: the symbol in its tone with no ring; with no symbol, the letter ("•" for a blank name) in ink', async () => {
    const { container, rerender } = render(<StatusRingMark name="Weary" icon="flame" tone="light" fraction={null} bare />);
    expect(container.querySelector('svg.status-ring__svg')).toBeNull();
    expect(container.querySelector('.status-ring__mark--bare')!.getAttribute('data-tone')).toBe('light');
    expect(container.querySelector('.status-ring__symbol svg')).not.toBeNull();
    rerender(<StatusRingMark name="  " tone="light" fraction={null} bare />);
    expect(container.querySelector('.status-ring__letter--bare')!.textContent).toBe('•');
    expect(await ringCss()).toMatch(/\.status-ring__letter--bare \{[^}]*color: var\(--ink\)/);
  });

  // #1272 (kpgc-1; frames 83-2 and 83-P1): a secret condition's ring, as a player sees it, has no arc, so its whole
  // track takes the tone's colour; its letter is in the page's own face, so no older typeface is left on a page in the
  // standard look (#2455).
  it('secret: the whole track in its tone, the letter in the page’s face', async () => {
    const css = await ringCss();
    const { container } = render(<StatusRingMark name="Restless" tone="harm" fraction={null} secret big />);
    expect(container.querySelector('.status-ring__mark--secret')).not.toBeNull();
    expect(arcOf(container)).toBeNull();
    expect(css).toMatch(/\.status-ring__mark--secret \.status-ring__track \{[^}]*stroke: var\(--ring-tone/);
    expect(css).toMatch(/\.status-ring__mark--secret \.status-ring__letter \{[^}]*font-family: var\(--font-body\)/);
  });

  it('stops a long name at two lines, in a 72 × 88 tile', async () => {
    const css = await ringCss();
    expect(css).toMatch(/\.status-ring__name \{[^}]*-webkit-line-clamp: 2/);
    expect(css).toMatch(/\.status-ring \{[^}]*inline-size: 72px;[^}]*min-block-size: 88px/);
    expect(css).not.toMatch(/border-radius: var\(--radius-(pill|card|sheet)\)/);
  });
});

// Variant light ring (lsc-1, lsc-2; page 91, 91-P and 91-L2b). Purposes:
//   The light ring is one button named for what it does ("Put out Torch"), the time left inside it ("4" over "turns",
//   decorative), and a tap runs it; it is 96 px across, a round target with no edge, its size a token.
//   Lit, the arc is the share left in the glow colour, and it glows (the lit class, whose CSS holds a halo and a wash
//   from --light-glow). Not lit: no arc, no glow, the colour muted. With no figure and not lit, the flame.
describe('the light ring', () => {
  it('is one button named for its action, the time left inside it, 96 px with no edge', async () => {
    const onTap = vi.fn();
    render(<LightRing label="Put out Torch" onTap={onTap} lit fraction={4 / 6} figure="4" word="turns" />);
    const tap = screen.getByRole('button', { name: 'Put out Torch' });
    expect(tap.querySelector('.light-ring__figure')!.textContent).toBe('4');
    expect(tap.querySelector('.light-ring__word')!.textContent).toBe('turns');
    expect(tap.querySelector('.status-ring__mark')!.getAttribute('aria-hidden')).toBe('true');
    await userEvent.setup().click(tap);
    expect(onTap).toHaveBeenCalledTimes(1);
    const css = await ringCss();
    expect(css).toMatch(/\.light-ring \{[^}]*inline-size: var\(--light-ring\);[^}]*block-size: var\(--light-ring\);[^}]*border: 0;/);
    expect(css).toMatch(/\.light-ring:active \{[^}]*background: var\(--tint\)/);
    const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };
    expect(fs.readFileSync('./src/ui/tokens.css', 'utf8')).toMatch(/--light-ring: 96px;/);
  });

  it('lit: the arc in the glow colour and the glow; its CSS draws a halo and a wash from --light-glow', async () => {
    const { container } = render(<LightRing label="Put out Torch" onTap={() => undefined} lit fraction={4 / 6} figure="4" word="turns" />);
    const mark = container.querySelector<HTMLElement>('.status-ring__mark')!;
    expect(mark.style.getPropertyValue('--ring-tone')).toBe('var(--light-glow)');
    expect(mark.classList.contains('light-ring__mark--lit')).toBe(true);
    expect(arcOf(container)).not.toBeNull();
    const css = await ringCss();
    expect(css).toMatch(/\.light-ring__mark--lit \{[^}]*box-shadow:[^}]*var\(--light-glow\)[^}]*inset[^}]*var\(--light-glow\)/);
  });

  it('not lit: no arc, no glow, muted; with no figure, the flame', () => {
    const { container } = render(<LightRing label="Light: choose which" onTap={() => undefined} lit={false} fraction={1} figure={null} word="" />);
    const mark = container.querySelector<HTMLElement>('.status-ring__mark')!;
    expect(arcOf(container)).toBeNull();
    expect(mark.classList.contains('light-ring__mark--lit')).toBe(false);
    expect(mark.style.getPropertyValue('--ring-tone')).toBe('var(--muted)');
    expect(container.querySelectorAll('.light-ring__inside svg path')).toHaveLength(1);
  });
});
