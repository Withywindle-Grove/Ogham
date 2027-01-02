// Which picture of a level each side gets (#2046; sfm-2, sfm-3; 07 Adventure packs §2, "Two pictures of one level"), from
// a level's `vtt` block. Invented ids only. In plain words:
//   * the GM gets the labelled picture, the players the blank one, each with its own rectangle;
//   * players never get the GM's picture, however the block is written (hard rule 5);
//   * a level with only a map file stays as it is today;
//   * `draw: true` wins over every picture.
import { describe, expect, it } from 'vitest';
import { drawsForGm, KEPT_SOURCES, levelGrounds, levelSources, readLevelPicture, sourceKey, type LevelGround } from './levelPictures.ts';

const WHOLE = [0, 0, 100, 100];
const LABELS = { image: 'cellar-labels', grid: [4, 3.5, 96, 97] };
const BLANK = { image: 'cellar-blank', grid: WHOLE };
const FILE = 'maps/cellar.uvtt';
/** What a side gets, in one word: the picture's id, or where else it comes from. */
const word = (ground: LevelGround) => (ground.from === 'picture' ? ground.picture.image : ground.from);
const both = (vtt: unknown, complete = true) => {
  const { gm, players } = levelGrounds(vtt, complete);
  return [word(gm), word(players)];
};

describe('the picture each side of a level gets', () => {
  // Purpose: each row of the table in 07, and the next one, on a level that fits both: the order is the rule.
  it.each([
    ['both pictures and a file', { file: FILE, gmPicture: LABELS, playersPicture: BLANK }, true, ['cellar-labels', 'cellar-blank']],
    ['the GM’s picture and a file, squares complete', { file: FILE, gmPicture: LABELS }, true, ['cellar-labels', 'drawing']],
    ['the GM’s picture and a file, squares not complete', { file: FILE, gmPicture: LABELS }, false, ['cellar-labels', 'nothing']],
    ['the players’ picture and a file', { file: FILE, playersPicture: BLANK }, true, ['file', 'cellar-blank']],
    ['the players’ picture alone', { playersPicture: BLANK }, true, ['cellar-blank', 'cellar-blank']],
    ['only a file', { file: FILE }, true, ['file', 'file']],
    ['only squares', {}, true, ['drawing', 'drawing']],
    ['nothing', {}, false, ['nothing', 'nothing']],
    ['draw: true over both pictures', { file: FILE, gmPicture: LABELS, playersPicture: BLANK, draw: true }, true, ['drawing', 'drawing']],
    ['draw: true, squares not complete', { file: FILE, gmPicture: LABELS, playersPicture: BLANK, draw: true }, false, ['cellar-labels', 'nothing']],
  ])('%s', (_, vtt, complete, wanted) => {
    expect(both(vtt, complete)).toEqual(wanted);
  });

  // Purpose (hard rule 5; the ticket's condition 2): the labelled picture never reaches the players, with every other
  // field there or not, with their own picture written wrong, and with the labelled one named for them too.
  it('never gives the players the GM’s picture', () => {
    const theirs = [undefined, null, BLANK, 'cellar-labels', { image: 'cellar-blank' }, { image: 'cellar-blank', grid: [0, 0, 101, 100] }, LABELS, { image: ' cellar-labels ', grid: WHOLE }];
    const labelled = [LABELS, { image: 'cellar-labels', grid: WHOLE }, { image: 'cellar-labels' }];
    for (const gmPicture of labelled)
      for (const playersPicture of theirs)
        for (const file of [undefined, FILE])
          for (const draw of [undefined, true])
            for (const complete of [true, false]) {
              const { players } = levelGrounds({ gmPicture, playersPicture, file, draw }, complete);
              expect(word(players), JSON.stringify({ gmPicture, playersPicture, file, draw, complete })).not.toBe('cellar-labels');
              // Nor the file's: a level that has a labelled picture gives the players the blank one or the drawing.
              expect(players.from).not.toBe('file');
            }
  });

  // Purpose: each picture has its own rectangle, because one page may hold two floors.
  it('keeps each picture’s own rectangle', () => {
    const { gm, players } = levelGrounds({ gmPicture: LABELS, playersPicture: BLANK }, false);
    expect(gm).toEqual({ from: 'picture', picture: { image: 'cellar-labels', grid: { left: 4, top: 3.5, right: 96, bottom: 97 } } });
    expect(players).toEqual({ from: 'picture', picture: { image: 'cellar-blank', grid: { left: 0, top: 0, right: 100, bottom: 100 } } });
  });
});

describe('where each side’s picture comes from (#2044)', () => {
  const part = (grid: number[]) => ({ left: grid[0], top: grid[1], right: grid[2], bottom: grid[3] });
  const labels = { from: 'pack', path: 'pack-gull/cellar-labels', part: part(LABELS.grid), labelled: true };
  const blank = { from: 'pack', path: 'pack-gull/cellar-blank', part: part(WHOLE), labelled: false };
  const kept = { from: 'kept' };
  const nothing = { from: 'nothing' };

  // Purpose: the table in 07 as the app does it before it draws a level itself (#1864): where players would get a drawing
  // they get nothing, and the picture kept with the grid is theirs only where the pack names no other.
  it.each([
    ['both pictures', { file: FILE, gmPicture: LABELS, playersPicture: BLANK }, labels, blank],
    ['the GM’s picture', { file: FILE, gmPicture: LABELS }, labels, nothing],
    ['the players’ picture', { file: FILE, playersPicture: BLANK }, kept, blank],
    ['only a file', { file: FILE }, kept, kept],
    ['draw: true', { file: FILE, gmPicture: LABELS, playersPicture: BLANK, draw: true }, labels, nothing],
    ['no block at all', undefined, kept, kept],
  ])('%s', (_, vtt, gm, players) => {
    expect(levelSources('pack-gull', vtt, true)).toEqual({ gm, players });
  });

  // Purpose: with no picture kept, nothing stands in for the file's.
  it('gives nothing where the campaign keeps no picture of the level', () => {
    expect(levelSources('pack-gull', {}, false)).toEqual({ gm: nothing, players: nothing });
    expect(levelSources('pack-gull', { playersPicture: BLANK }, false)).toEqual({ gm: blank, players: blank });
  });

  // Purpose (#1864): a level whose squares are complete is drawn for a side with no picture of its own; a picture of the
  // pack still wins, and so does the map file that the campaign keeps, whose squares need not be the pack's.
  it('gives the app’s drawing where the squares are complete and there is no picture', () => {
    const drawing = { from: 'drawing' };
    expect(levelSources('pack-gull', {}, false, true)).toEqual({ gm: drawing, players: drawing });
    expect(levelSources('pack-gull', { file: FILE }, false, true)).toEqual({ gm: drawing, players: drawing });
    expect(levelSources('pack-gull', { gmPicture: LABELS }, false, true).players).toEqual(drawing);
    expect(levelSources('pack-gull', { playersPicture: BLANK }, false, true)).toEqual({ gm: blank, players: blank });
    expect(levelSources('pack-gull', { file: FILE }, true, true)).toEqual({ gm: kept, players: kept });
  });

  // Purpose (#1866): the app judges a map file only where the GM would else see its drawing: a picture of the pack that the
  // GM sees is never judged against a file, and `draw: true` asks for the drawing over every picture.
  it.each([
    ['only squares and a file', { file: FILE }, true],
    ['the GM’s picture', { file: FILE, gmPicture: LABELS }, false],
    ['the players’ picture and a file', { file: FILE, playersPicture: BLANK }, false],
    ['draw: true over both pictures', { file: FILE, gmPicture: LABELS, playersPicture: BLANK, draw: true }, true],
  ])('says whether the app draws the GM’s map: %s', (_, vtt, wanted) => {
    expect(drawsForGm(vtt)).toBe(wanted);
  });

  // Purpose: a copy is made again when the picture, or only its rectangle, changes, and not for anything else.
  it('has a key that changes with the picture and its rectangle', () => {
    const key = (playersPicture: unknown) => sourceKey(levelSources('pack-gull', { playersPicture }, true).players);
    expect(key(BLANK)).toBe(key({ ...BLANK, note: 'x' }));
    expect(new Set([key(BLANK), key({ ...BLANK, grid: [0, 0, 100, 99] }), key({ ...BLANK, image: 'other' }), sourceKey(KEPT_SOURCES.players)]).size).toBe(4);
  });
});

describe('a level’s picture as written', () => {
  // Purpose: a rectangle outside the picture, turned round, with no size, or not four numbers isn't guessed at.
  it.each([[[-1, 0, 100, 100]], [[0, 0, 100, 100.5]], [[50, 0, 50, 100]], [[0, 60, 100, 60]], [[90, 0, 10, 100]], [[0, 0, 100]], [['0', 0, 100, 100]], [undefined]])('reads no picture with the rectangle %j', (grid) => {
    expect(readLevelPicture({ image: 'cellar-blank', grid })).toBeNull();
  });
});
