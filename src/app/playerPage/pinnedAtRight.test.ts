// What stands pinned at the right of the new Player tab (#1837; ptb-22 to ptb-24; 99-P4). The side and the order are
// placePins' own (pinPlaces.test.ts); here, each tile's words and what its tap opens. Invented names.
import { describe, expect, it, vi } from 'vitest';
import type { Skill } from '../../modules/characters/play.ts';
import type { Pin } from '../../modules/characters/playState.ts';
import type { DetailPage, DetailPages } from '../../modules/characters/detailPages.ts';
import { pinnedAtRight, pinnedDetails } from './pinnedAtRight.ts';

const skill = (code: string, name: string, hits: number, more: object = {}) =>
  ({ code, name, shown: `${hits}-in-6`, odds: null, chance: { hits, sides: 6 }, gmRolls: false, group: 'everyone', ...more }) as unknown as Skill;
const openOath = vi.fn();
const openFaith = vi.fn();
const HARK = skill('hark', 'Hark', 2, { hides: [skill('EAR', 'Sharp ears', 1)] });
const parts = {
  pinnable: [{ key: 'a', name: 'Oath of light', onOpen: openOath }, { key: 'b', name: 'Lamp-friend' }, { key: 'c', name: 'Steady flame' }, { key: 'd', name: 'Lantern faith', onOpen: openFaith }],
  books: { abilities: [{ id: 'class:0', name: 'Oath of light' }] },
  pinned: { skills: [HARK, skill('climb', 'Climb', 3)] },
};
const page = (key: string, label: string, words: string, more: Partial<DetailPage> = {}): DetailPage => ({ key, label, heading: label, words, blocks: [], source: '', packId: null, ...more });
const pages: DetailPages = {
  who: [page('class', 'Calling', 'Lantern Warden'), page('languages', 'Tongues', 'Marsh, Old Reed'), page('patron', 'Patron', 'Old Mother Sedge')],
  own: [page('detail:looks', 'Looks', 'Wet hair')],
  hidden: [page('curse', 'Curse', 'The drowned know him', { hidden: true })],
};
const rules = new Map([['fen:years', 'Growing older']]);
const at = (...pins: Pin[]) => pinnedAtRight(pins, parts, [{ name: 'Steady flame', uses: 1 }, { name: 'Turn the drowned', ownAct: true }], rules);
const detail = (key: string): Pin => ({ kind: 'detail', key });

describe('the tiles pinned at the right (#1837)', () => {
  // Purpose: each kind's words: a skill its check (#2532), an ability and a rule the name; in the player's order.
  it('says each kind’s words, in the player’s order', () => {
    const tiles = at({ kind: 'reference', key: 'fen:years' }, { kind: 'trait', key: 'Oath of light' }, { kind: 'skill', key: 'hark' });
    expect(tiles.map(({ name, check, words }) => ({ name, check: check?.shown, words }))).toEqual([
      { name: 'Growing older', check: undefined, words: undefined },
      { name: 'Oath of light', check: undefined, words: undefined },
      { name: 'Hark', check: '2-in-6', words: undefined },
    ]);
  });

  // Purpose: an ability with uses, an act with its own button, a spell and a detail are the left's, so none is a tile
  // here; nor is a pin whose thing is gone or a section this reader may not read (hard rule 5).
  it('leaves out the left’s pins and what the reader does not have', () => {
    expect(at(detail('languages'), { kind: 'trait', key: 'Steady flame' }, { kind: 'trait', key: 'Turn the drowned' }, { kind: 'spell', key: 'hush' }, { kind: 'skill', key: 'gone' }, { kind: 'reference', key: 'fen:drowned' })).toEqual([]);
  });

  // Purpose: a tap opens the book at the thing's page (a folded skill's at the row that stands for it), and an ability
  // with no page there its own entry; one with neither gives null, so the page opens Details.
  it('opens each thing’s own page or entry', () => {
    expect(at({ kind: 'skill', key: 'EAR' }, { kind: 'trait', key: 'Oath of light' }).map((t) => t.open)).toEqual([{ book: 'skills', at: 'hark' }, { book: 'abilities', at: 'class:0' }]);
    expect(openOath).not.toHaveBeenCalled();
    (at({ kind: 'trait', key: 'Lantern faith' })[0]!.open as () => void)();
    expect(openFaith).toHaveBeenCalledOnce();
    expect(at({ kind: 'trait', key: 'Lamp-friend' })[0]!.open).toBeNull();
    expect(at({ kind: 'reference', key: 'fen:years' })[0]!.open).toEqual({ rule: 'fen:years' });
  });

  // Purpose: a class skill folded into everyone's row shows as that row, and both pinned show once.
  it('shows a folded skill as the row that stands for it, once', () => {
    expect(at({ kind: 'skill', key: 'EAR' }, { kind: 'skill', key: 'hark' }).map((t) => t.name)).toEqual(['Hark']);
  });
});

describe('the details pinned at the foot of the left (Francis, 29 Dec 2026)', () => {
  // Purpose: each pinned detail has its page's name and words, in the player's order whatever else is pinned between, and
  // its tap opens the Details book at its page (#1839).
  it('says each detail’s words, in the player’s order, and opens its page', () => {
    expect(pinnedDetails([detail('detail:looks'), { kind: 'skill', key: 'hark' }, detail('languages')], pages)).toEqual([
      { key: 'detail:detail:looks', name: 'Looks', words: 'Wet hair', open: { detail: 'detail:looks' } },
      { key: 'detail:languages', name: 'Tongues', words: 'Marsh, Old Reed', open: { detail: 'languages' } },
    ]);
  });

  // Purpose: a field the GM keeps hidden, and a detail that is gone, are no tile (hard rule 5).
  it('leaves out what the GM keeps hidden, and what is gone', () => {
    expect(pinnedDetails([detail('curse'), detail('eyes')], pages)).toEqual([]);
  });
});
