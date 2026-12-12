// @vitest-environment jsdom
// The tile grid (la-5; LA4 of docs/specs/look-of-the-app.md; page 79, 79-7 B1 and 79-11). Seam B: the drawn part, read
// as a person reads it. The four columns, the 12 px gaps and the phone's two columns are a real browser's to measure
// (tests/layout/tileGrid.spec.ts). Invented words only. In plain words:
//   1. A tile reads its label, then its figure, then its muted line, then what it holds, in that order.
//   2. A tile is static unless it holds a button, when it is outlined; its span and the phone's width are its own.
//   3. The grid keeps its tiles in the order given and, when named, is a group a screen reader hears by that name.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Tile, TileGrid } from './TileGrid.tsx';

afterEach(cleanup);

describe('the tile grid', () => {
  it('reads a tile as its label, its figure, its muted line, then what it holds', () => {
    render(
      <TileGrid>
        <Tile label="Armour class" figure="13" line="Nimbleness +1">
          <span>at night 15</span>
        </Tile>
      </TileGrid>,
    );
    const tile = document.querySelector('.tile')!;
    expect(tile.textContent).toBe('Armour class13Nimbleness +1at night 15');
    expect(tile.querySelector('.tile__label')?.textContent).toBe('Armour class');
    expect(tile.querySelector('.tile__figure')?.textContent).toBe('13');
    expect(tile.querySelector('.tile__line')?.textContent).toBe('Nimbleness +1');
  });

  it('draws a static tile by default and an outlined one when asked, with its own span and phone width', () => {
    render(
      <TileGrid>
        <Tile label="Movement" figure="120 paces" />
        <Tile look="outlined" cols={4} phone="full" label="Reed spear">
          <button type="button">Attack</button>
        </Tile>
        <Tile cols={2} rows={2} flush />
      </TileGrid>,
    );
    const [plain, outlined, big] = [...document.querySelectorAll('.tile')];
    expect(plain!.className).toBe('tile');
    expect(outlined!.className).toBe('tile tile--outlined tile--cols-4 tile--phone-full');
    expect(big!.className).toBe('tile tile--cols-2 tile--rows-2 tile--flush');
    expect(screen.getByRole('button', { name: 'Attack' })).toBeTruthy();
  });

  it('keeps the tiles in the order given, and is a named group only when given a name', () => {
    const { rerender } = render(
      <TileGrid>
        <Tile label="Hit points" />
        <Tile label="Armour class" />
      </TileGrid>,
    );
    expect([...document.querySelectorAll('.tile__label')].map((l) => l.textContent)).toEqual(['Hit points', 'Armour class']);
    expect(screen.queryByRole('group')).toBeNull();
    rerender(
      <TileGrid label="Vitals">
        <Tile label="Hit points" />
      </TileGrid>,
    );
    expect(screen.getByRole('group', { name: 'Vitals' })).toBeTruthy();
  });
});
