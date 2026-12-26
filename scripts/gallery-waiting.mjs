// The gallery's waiting list: sections whose approved pictures have not landed yet, each with its one-line reason.
// Remove a line when its four pictures land. `scripts/gallery-baselines.test.mjs` checks the list against the gallery
// and the approved pictures; `scripts/tip-green.mjs` and `scripts/gallery-from-run.mjs` read it too (retro of light,
// speed and charge, finding 1: a tip red only from these sections' pictures blocked every merge).

/** Section id to its reason. */
export const WAITING = {
  'magic-looks': 'new section (MGT4, #2131; page 104): the labelled CI run draws its four pictures',
  'prepared-spells': 'new section (MGT6, #2141; page 104): the labelled CI run draws its four pictures',
};

/** The four views each gallery section is drawn in. */
export const VIEWS = ['phone-light', 'phone-dark', 'tablet-light', 'tablet-dark'];

/** The picture names of the sections on the waiting list (or of `ids`). */
export function waitingPictures(ids = Object.keys(WAITING)) {
  return new Set(ids.flatMap((id) => VIEWS.map((view) => `${view}-${id}.png`)));
}
