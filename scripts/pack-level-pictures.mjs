// The pack checker's findings on the pictures of the new Scene (#2046; 07 Adventure packs §2, "A picture in a place's
// text" and "Two pictures of one level"):
//  - a picture block of a place's text that names an image the pack doesn't hold: an error; one whose image can't be
//    kept (another type, art that isn't revealable, no file, no alt), and a mark on a picture block: notes;
//  - a level's `gmPicture` or `playersPicture` that names no map of the pack, or whose `grid` isn't a rectangle inside
//    0 to 100 with a size; and a `playersPicture` that players may not get (not revealable, or the GM's picture of any
//    level, by its id or its file): errors;
//  - a level with a map file and no `playersPicture`: a warning, because nothing here can see whether the file's picture
//    prints room names or a secret. The pack reviewer looks;
//  - a `gmPicture` that also names places (`locationIds`), which would offer it there with an eye: a warning;
//  - a `playersPicture` beside `"draw": true`, which is never shown: a note.
// Errors make the exit code 1; a warning or a note doesn't. What each side gets is the app's own reader's to say
// (levelPictures.ts), and which pictures are kept is the importer's (packArt.ts, packMaps.ts).
//
// Used by scripts/pack-ruled-fields.mjs; tested in scripts/pack-level-pictures.test.mjs with invented packs.
import { MARK_KEYS } from '../src/modules/expedition/bookRows.ts';
import { readPictureGrid } from '../src/modules/expedition/levelPictures.ts';
import { readBookPictures } from '../src/modules/library/packArt.ts';
import { notForPlayers, readPackMaps } from '../src/modules/library/packMaps.ts';
import { BLOCK_MARKERS, isRuleTextBlocks, PICTURE_MARKER } from '../src/modules/library/ruleText.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value) => (typeof value === 'string' ? value.trim() : '');
const isWritten = (value) => value !== undefined && value !== null;
const label = (entry) => words(entry.id) || words(entry.name) || '(no id)';
const SIDES = ['gmPicture', 'playersPicture'];

/** The findings on one level's two pictures; `maps`: the maps the import keeps, by id; `barred`: `notForPlayers`. */
function levelFindings(level, maps, barred) {
  const where = `locations: "${label(level)}" vtt`;
  const found = [];
  const error = (text) => found.push({ level: 'error', text });
  for (const side of SIDES) {
    const raw = level.vtt[side];
    if (raw === undefined || raw === null) continue;
    if (!isObject(raw)) {
      error(`${where}: ${side} should be { "image": "<map image id>", "grid": [left, top, right, bottom] }; it is not read.`);
      continue;
    }
    const image = words(raw.image);
    if (!image) error(`${where}: ${side} names no image; it is not read.`);
    else if (!maps.has(image)) error(`${where}: ${side} names "${image}", which isn't one of this pack's maps (an image of type map, with a file and an alt).`);
    if (!readPictureGrid(raw.grid))
      error(`${where}: ${side}: grid ${JSON.stringify(raw.grid) ?? '(none)'} should be [left, top, right, bottom], each a percentage of the picture from 0 to 100, right past left and bottom past top; it is not read.`);
  }
  const [gm, players] = SIDES.map((side) => (isObject(level.vtt[side]) ? words(level.vtt[side].image) : ''));
  if (barred.has(players)) error(`${where}: playersPicture names "${players}", ${barred.get(players)}; the players' picture is a blank one of its own, and this one is left out.`);
  const warn = (text) => found.push({ level: 'warning', text });
  if (maps.get(gm)?.locationIds.length > 0) warn(`${where}: gmPicture names "${gm}", which also names places (locationIds): each of them offers it as its map, and one tap on its eye shows the labels to the players. Leave its locationIds out.`);
  const { file, draw, gmPicture, playersPicture } = level.vtt;
  if (words(file) && !isWritten(playersPicture)) {
    // The two pictures and `draw` are read by no screen before #2044; the players' copy is still made from the file's.
    const yet = isWritten(gmPicture) || draw === true ? ' The app will draw their map here (07 §2), but until #2044 it still sends them the picture in the map file.' : ' The players get the picture in the map file.';
    warn(`${where}: no playersPicture.${yet} Look at that picture: it may show no room name, no number and no secret.`);
  }
  if (draw === true && isWritten(playersPicture)) found.push({ level: 'note', text: `${where}: "draw": true beside a playersPicture: the app draws this level, so the players never see that picture.` });
  return found;
}

/** What means nothing on a block with a picture: a mark on the picture, and a picture beside words. */
function markNotes(place) {
  const text = isObject(place.gm) ? place.gm.text : null;
  if (!isRuleTextBlocks(text)) return [];
  return text.blocks.flatMap((block, i) => {
    if (!isObject(block) || !(PICTURE_MARKER in block)) return [];
    if (BLOCK_MARKERS.some((key) => key in block)) return [{ level: 'note', text: `locations: "${label(place)}": gm.text block ${i + 1}: a picture beside words in one block is not read; give it a block of its own.` }];
    const marks = MARK_KEYS.filter((key) => key in block);
    return marks.length > 0 ? [{ level: 'note', text: `locations: "${label(place)}": gm.text block ${i + 1}: a picture carries no mark (${marks.join(', ')}); its row is its image's id.` }] : [];
  });
}

/** Every finding above for one pack file, as { level, text }. Never throws. */
export function pictureFindings(file) {
  if (!isObject(file)) return [];
  const places = (Array.isArray(file.locations) ? file.locations : []).filter(isObject);
  const { missing, notes } = readBookPictures(file);
  const maps = new Map(readPackMaps(file).maps.map((map) => [map.id, map]));
  const barred = notForPlayers(file);
  return [
    ...missing.map((text) => ({ level: 'error', text })),
    ...notes.map((text) => ({ level: 'note', text })),
    ...places.flatMap(markNotes),
    ...places.filter((place) => isObject(place.vtt)).flatMap((level) => levelFindings(level, maps, barred)),
  ];
}
