// @vitest-environment jsdom
// The load bar (M1, pt-43; page 85, frames 85-M and 85-N, approved 2026-12-10) and its one-band form, the fill bar
// (pt-49): a block a band, pale to red, the load the dark fill. Invented figures only.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FillBar, LoadBar, loadBarFills } from './parts.tsx';

afterEach(cleanup);

const widths = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.load-bar__fill')].map((f) => f.style.inlineSize);

describe('the load bar', () => {
  // Purpose: each band's block fills by how far the load is through that band, so the bar reddens band by band.
  it('fills the bands passed, part of the one the load is in, none after', () => {
    expect(loadBarFills(173, [250, 500, 750, 1000])).toEqual([0.692, 0, 0, 0]);
    expect(loadBarFills(600, [250, 500, 750, 1000])).toEqual([1, 1, 0.4, 0]);
    expect(loadBarFills(0, [250, 500, 750, 1000])).toEqual([0, 0, 0, 0]);
    expect(loadBarFills(1000, [250, 500, 750, 1000])).toEqual([1, 1, 1, 1]);
  });

  // Purpose: bands of uneven size each fill by their own span, not by a share of the whole bar.
  it('measures each band by its own span', () => {
    expect(loadBarFills(500, [400, 1200])).toEqual([1, 0.125]);
  });

  // Purpose: past the last band every block is full, and a band with no span never divides by nothing.
  it('fills every block past the most, and copes with a band of no span', () => {
    expect(loadBarFills(1500, [250, 1000])).toEqual([1, 1]);
    expect(loadBarFills(300, [250, 250, 1000])).toEqual([1, 1, 0.067]);
  });

  // Purpose: the bar draws one block a band, graded pale to red, the load as the dark fill inside each.
  it('draws one block a band, graded from the first shade to the last', () => {
    const { container } = render(<LoadBar load={173} limits={[250, 500, 750, 1000]} />);
    const blocks = [...container.querySelectorAll('.load-bar__block')];
    expect(blocks).toHaveLength(4);
    expect(blocks.map((b) => b.className.match(/load-bar__block--(\d)/)?.[1])).toEqual(['1', '2', '3', '4']);
    expect(widths(container)).toEqual(['69.2%', '0%', '0%', '0%']);
    expect(container.querySelector('.load-bar')?.getAttribute('aria-hidden')).toBe('true');
  });

  // Purpose: two or three bands still run from the palest shade to the reddest, so the last band always reads as the worst.
  it('spreads two or three bands over the four shades, first and last fixed', () => {
    const two = render(<LoadBar load={0} limits={[400, 1200]} />);
    expect([...two.container.querySelectorAll('.load-bar__block')].map((b) => b.className.match(/--(\d)/)?.[1])).toEqual(['1', '4']);
    cleanup();
    const three = render(<LoadBar load={0} limits={[400, 800, 1200]} />);
    expect([...three.container.querySelectorAll('.load-bar__block')].map((b) => b.className.match(/--(\d)/)?.[1])).toEqual(['1', '3', '4']);
  });

  // Purpose: over the most the bar is drawn full in the warning colour (the words say it too, never colour alone).
  it('marks a load over the most', () => {
    const { container } = render(<LoadBar load={1300} limits={[250, 1000]} over />);
    expect(container.querySelector('.load-bar--over')).not.toBeNull();
    expect(widths(container)).toEqual(['100%', '100%']);
  });

  // Purpose: the Pack tab's tile names each band under its block, the band the load is in in bold (85-A1).
  it('names the bands under the blocks when asked, the current one marked', () => {
    const { container } = render(<LoadBar load={173} limits={[250, 500, 750, 1000]} names={['Unhurried', 'Laden', 'Slowed', 'Burdened']} />);
    const names = [...container.querySelectorAll('.load-bar__name')];
    expect(names.map((n) => n.textContent)).toEqual(['Unhurried', 'Laden', 'Slowed', 'Burdened']);
    expect(container.querySelectorAll('.load-bar__name--on')).toHaveLength(1);
    expect(container.querySelector('.load-bar__name--on')?.textContent).toBe('Unhurried');
  });

  // Purpose: with no bands there is nothing to draw.
  it('draws nothing without limits', () => {
    const { container } = render(<LoadBar load={10} limits={[]} />);
    expect(container.firstChild).toBeNull();
  });
});

describe('the fill bar (the load bar with one band)', () => {
  // Purpose: a container's fill is the load bar's one-band form: one graded track, the fill dark (pt-49).
  it('is one graded block filled by how full it is', () => {
    const { container } = render(<FillBar value={63} of={400} />);
    expect(container.querySelectorAll('.load-bar__block')).toHaveLength(1);
    expect(container.querySelector('.load-bar--one')).not.toBeNull();
    expect(widths(container)).toEqual(['15.8%']);
  });

  // Purpose: an empty container shows an empty track, and one past its most shows full, marked over.
  it('reads empty and over', () => {
    expect(widths(render(<FillBar value={0} of={50} />).container)).toEqual(['0%']);
    cleanup();
    const over = render(<FillBar value={60} of={50} />);
    expect(widths(over.container)).toEqual(['100%']);
    expect(over.container.querySelector('.load-bar--over')).not.toBeNull();
  });
});
