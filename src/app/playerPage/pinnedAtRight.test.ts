// What stands pinned at the right of the new Player tab (#1837; ptb-22 to ptb-24; 99-P4). The side and the order are
// placePins' own (pinPlaces.test.ts); here, each tile's words and what its tap opens. Invented names.
import { describe, expect, it, vi } from 'vitest';
import type { Skill } from '../../modules/characters/play.ts';
import type { Pin } from '../../modules/characters/playState.ts';
import type { ChapterPack } from '../../modules/library/gearRules.ts';
import type { DetailPage, DetailPages } from '../../modules/characters/detailPages.ts';
import { pinnedAtRight } from './pinnedAtRight.ts';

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
const chapters = [{ packId: 'fen', name: 'Fen', setting: true, sections: [{ key: 'years', title: 'Growing older' }] }] as unknown as ChapterPack[];
const at = (...pins: Pin[]) => pinnedAtRight(pins, parts, pages, [{ name: 'Steady flame', uses: 1 }, { name: 'Turn the drowned', ownAct: true }], chapters);

describe('the tiles pinned at the right (#1837)', () => {
  // Purpose: each kind's words: a skill its percent alone, an ability and a rule the name, a detail its words; in the
  // player's order.
  it('says each kind’s words, in the player’s order', () => {
    const tiles = at({ kind: 'reference', key: 'fen:years' }, { kind: 'detail', key: 'languages' }, { kind: 'trait', key: 'Oath of light' }, { kind: 'skill', key: 'hark' });
    expect(tiles.map(({ name, percent, words }) => ({ name, percent, words }))).toEqual([
      { name: 'Growing older', percent: undefined, words: undefined },
      { name: 'Tongues', percent: undefined, words: 'Marsh, Old Reed' },
      { name: 'Oath of light', percent: undefined, words: undefined },
      { name: 'Hark', percent: '33%', words: undefined },
    ]);
  });

  // Purpose: an ability with uses, an act with its own button and a spell are the left's, so none is a tile here; nor is
  // a pin whose thing is gone, a section this reader may not read, or a field the GM keeps hidden (hard rule 5).
  it('leaves out the left’s pins and what the reader does not have', () => {
    expect(at({ kind: 'detail', key: 'curse' })).toEqual([]);
    expect(at({ kind: 'trait', key: 'Steady flame' }, { kind: 'trait', key: 'Turn the drowned' }, { kind: 'spell', key: 'hush' }, { kind: 'skill', key: 'gone' }, { kind: 'reference', key: 'fen:drowned' }, { kind: 'detail', key: 'eyes' })).toEqual([]);
  });

  // Purpose: a tap opens the book at the thing's page (a folded skill's at the row that stands for it; a detail's in the
  // Details book, #1839), and an ability with no page there its own entry; one with neither gives null, so the page
  // opens Details.
  it('opens each thing’s own page or entry', () => {
    expect(at({ kind: 'skill', key: 'EAR' }, { kind: 'trait', key: 'Oath of light' }).map((t) => t.open)).toEqual([{ book: 'skills', at: 'hark' }, { book: 'abilities', at: 'class:0' }]);
    expect(openOath).not.toHaveBeenCalled();
    expect(at({ kind: 'detail', key: 'class' }, { kind: 'detail', key: 'detail:looks' }).map((t) => t.open)).toEqual([{ detail: 'class' }, { detail: 'detail:looks' }]);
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
