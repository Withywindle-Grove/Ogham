// The gallery's waiting list: sections whose approved pictures have not landed yet, each with its one-line reason.
// Remove a line when its four pictures land. `scripts/gallery-baselines.test.mjs` checks the list against the gallery
// and the approved pictures; `scripts/tip-green.mjs` and `scripts/gallery-from-run.mjs` read it too (retro of light,
// speed and charge, finding 1: a tip red only from these sections' pictures blocked every merge).

/** Section id to its reason. */
export const WAITING = {
  'choice-row': 'new in #2322; #2326 draws the pictures of all the shared parts once',
  'minus-plus': 'new in #2323; #2326 draws the pictures of all the shared parts once',
  'text-parts': 'new in #2324; #2326 draws the pictures of all the shared parts once',
};

/** The four views each gallery section is drawn in. */
export const VIEWS = ['phone-light', 'phone-dark', 'tablet-light', 'tablet-dark'];

/** The picture names of the sections on the waiting list (or of `ids`). */
export function waitingPictures(ids = Object.keys(WAITING)) {
  return new Set(ids.flatMap((id) => VIEWS.map((view) => `${view}-${id}.png`)));
}
