// @vitest-environment jsdom
// The names a pack links, as Book rows draws them (#2355), without the page round them. Invented names only.
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bookCardOf } from '../modules/expedition/bookCard.ts';
import { bookRowsOf } from '../modules/expedition/bookRows.ts';
import { BookRows, PlayersBookRows } from './BookRows.tsx';

afterEach(cleanup);

const nothing = () => undefined;
const LURKER = '[[statBlock:bog-lurker|bog lurker]]';
const cardOf = (blocks: Record<string, unknown>[], contents: Record<string, unknown>[] = []) => bookCardOf<never>(bookRowsOf({ id: 'fen', name: 'The Fen', contents, gm: { text: { blocks } } }, []));

function draw(blocks: Record<string, unknown>[], contents: Record<string, unknown>[] = []) {
  const onOpen = vi.fn();
  const onTrap = vi.fn();
  const { container } = render(
    <BookRows card={cardOf(blocks, contents)} tableEntry={() => null} eyes={null} onTap={nothing} onCreature={nothing} links={{ canOpen: () => true, onOpen }} traps={{ has: (id) => id === 'snare', onOpen: onTrap }} />,
  );
  return { container, onOpen, onTrap };
}

describe('linked names in the rows', () => {
  // Purpose (#2096): a creature linked in a danger box is opened with whom that box meets, as its stat line is, so its
  // Fight starts the box's own group; one linked in a plain row is opened with nobody.
  it('says whom the danger box round it meets', () => {
    const { onOpen } = draw([{ p: `Tracks of a ${LURKER}.` }, { title: 'Danger', box: [{ p: `Two of the ${LURKER} wait.` }], tap: { fight: ['bog-lurker'] } }], [{ statBlockId: 'bog-lurker', count: '2' }]);
    const [plain, boxed] = screen.getAllByRole('link');
    plain!.click();
    boxed!.click();
    expect(onOpen.mock.calls.map(([link, at, box]) => [link.id, at, box.map((foe: { statBlockId: string }) => foe.statBlockId)])).toEqual([
      ['bog-lurker', plain, []],
      ['bog-lurker', boxed, ['bog-lurker']],
    ]);
  });

  // Purpose: the name that begins a trap's row opens the trap and nothing else, also where the pack links it; a second
  // name in that row opens its own entry.
  it('keeps a trap’s own name for the trap', () => {
    const { onOpen, onTrap } = draw([{ id: 'snare', lead: LURKER, text: `Set for the ${LURKER}.` }]);
    const [trap, creature, ...more] = screen.getAllByRole('link');
    expect([trap!.getAttribute('aria-label'), more.length]).toEqual(['Open the trap: bog lurker', 0]);
    trap!.click();
    expect([onTrap.mock.calls.length, onOpen.mock.calls.length]).toEqual([1, 0]);
    creature!.click();
    expect([onTrap.mock.calls.length, onOpen.mock.calls.length]).toEqual([1, 1]);
  });

  // Purpose: a heading that folds, or that is a trap's, is a tap of its own, so a name in it is words; no tap stands
  // inside another. A heading with nothing under it has no tap, so its link opens.
  it('puts no link inside a heading’s own tap', () => {
    const { container } = draw([{ h: `Nest of the ${LURKER}` }, { p: 'Reeds.' }, { id: 'snare', h: `Snare of the ${LURKER}` }, { h: `Grave of the ${LURKER}` }]);
    expect(container.querySelectorAll('button [role="link"], [role="link"] [role="link"]')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Nest of the bog lurker' })).toBeTruthy();
    expect(within(screen.getByRole('heading', { name: /Grave/ })).getByRole('link', { name: 'bog lurker' })).toBeTruthy();
  });

  // Purpose (hard rule 5's look, 97-P2): a player's card draws a mark that reached it as a bold name, in a table as plain
  // words, and never as a tap.
  it('gives a player no link', () => {
    render(<PlayersBookRows card={cardOf([{ p: `A ${LURKER}.` }, { table: { title: 'Drift', die: 'd4', columns: ['', 'Find'], rows: [['1–4', LURKER]] } }])} rowClass={() => ''} spark={() => false} />);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(screen.getAllByText('bog lurker').map((el) => el.tagName)).toEqual(['STRONG', 'TD']);
  });
});
