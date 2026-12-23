// The pack checker's notes on a creature's or a person's picture (PF6 of spec pack-format-for-the-scene, G-312; 07 §9,
// `imageId`): a stat block's or a person's `imageId` that names no image, or an image that is not art, not revealable,
// or has no file or no alt (the app's own reader, readNamedArt in src/modules/library/packArt.ts, says each, and keeps
// no picture for it); and, in a bundle, a named picture, or one of a place's text (#2046), whose file the bundle doesn't
// hold (the import keeps none).
// Notes only: nothing blocks an import, and the exit code stays.
//
// Used by scripts/check-pack.mjs through scripts/pack-scene-format.mjs; tested in scripts/pack-pf6-pictures.test.mjs with the
// invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json.
import { keptPictures, readNamedArt } from '../src/modules/library/packArt.ts';

/** One file's notes on its creatures' and people's pictures; `picture` is the bundle's reader (null for a plain file). */
export function pictureNotes(file, { picture = null } = {}) {
  const { notes } = readNamedArt(file);
  if (!picture) return notes;
  const missing = keptPictures(file).filter((a) => !picture(a.file)).map((a) => `images: "${a.id}": the bundle has no picture at ${a.file}, so this picture is not kept.`);
  return [...notes, ...missing];
}
