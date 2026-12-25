// The gallery's waiting list: sections whose approved pictures have not landed yet, each with its one-line reason.
// Remove a line when its four pictures land. `scripts/gallery-baselines.test.mjs` checks the list against the gallery
// and the approved pictures; `scripts/tip-green.mjs` and `scripts/gallery-from-run.mjs` read it too (retro of light,
// speed and charge, finding 1: a tip red only from these sections' pictures blocked every merge).

/** Section id to its reason. */
export const WAITING = {
  'button-group': 'new section (#897 part A, la-4): the labelled CI run draws its four pictures',
  'tile-grid': 'new section (#900, la-5): the labelled CI run draws its four pictures',
  'menu-bar': 'new section (#1167, mpd-1 to mpd-3): the labelled CI run draws its four pictures',
  'pack-picks': 'new section (LR-5, #1026, pt-38 and pt-39): the labelled CI run draws its four pictures',
  'magic-rules': "loop 9a, RC-3 #981: a new section (84-G1); its pictures land from CI with the spec's layout run",
  'spell-lists': 'new section (RC-4 #982, 84-H1): its pictures are committed from the labelled CI run',
  'button-tip': 'new section (#1332, page 92 part 2, 92-8 and 92-P3): the labelled CI run draws its four pictures',
  'raised-tiles': 'new section (scene-build, #1654; 97-G1, 97-G5, 97-H1): the labelled CI run draws its four pictures',
  'book-rows': 'new section (scene-build, #1671; 97-G1, 97-H2): the labelled CI run draws its four pictures',
  'players-vote': 'new section (scene-build, #1686; 97-P24, 97-P28): the labelled CI run draws its four pictures',
  'players-quest': 'new section (scene-build, #1691; 97-P10, 97-P11, 97-P35): the labelled CI run draws its four pictures',
  'players-suggest': 'new section (scene-build, #1690; 97-P13 to 97-P17): the labelled CI run draws its four pictures',
  timers: 'new section (scene-build, #1687; 97-G49, 97-P26): the labelled CI run draws its four pictures',
  'notice-tiles': 'new section (scene-build, #1689; 97-P1): the labelled CI run draws its four pictures',
  'trap-pop-up': 'new section (scene-build, #1697; 97-G70 to 97-G75): the labelled CI run draws its four pictures',
  'magic-looks': 'new section (MGT4, #2131; page 104): the labelled CI run draws its four pictures',
  'prepared-spells': 'new section (MGT6, #2141; page 104): the labelled CI run draws its four pictures',
};

/** The four views each gallery section is drawn in. */
export const VIEWS = ['phone-light', 'phone-dark', 'tablet-light', 'tablet-dark'];

/** The picture names of the sections on the waiting list (or of `ids`). */
export function waitingPictures(ids = Object.keys(WAITING)) {
  return new Set(ids.flatMap((id) => VIEWS.map((view) => `${view}-${id}.png`)));
}
