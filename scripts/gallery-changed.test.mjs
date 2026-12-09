// Tests for scripts/gallery-changed.mjs (retro of the creation entry format loop, finding 4). Purposes, as sentences:
// - A picture counts as changed when its size differs or more than CI's ratio of its pixels differ; a few
//   anti-aliased pixels do not count.
// - A section drawn on one side only (added or removed) counts as changed.
// - Only section pictures are compared: the whole-page pictures are left out.
// - The line reads exactly as the pull request's text needs it, "none" included.
import { describe, expect, it } from 'vitest';
import { CHANGED_RATIO, changedPictures, galleryLine, isChanged, sectionPictures } from './gallery-changed.mjs';

describe('isChanged', () => {
  it('counts a new size, and more than the ratio of pixels, but not a few anti-aliased ones', () => {
    expect(isChanged({ sameSize: false, differing: 0, total: 0 })).toBe(true);
    expect(isChanged({ sameSize: true, differing: 3, total: 100_000 })).toBe(false);
    expect(isChanged({ sameSize: true, differing: 100_000 * CHANGED_RATIO + 1, total: 100_000 })).toBe(true);
  });
});

describe('changedPictures', () => {
  it('lists pictures changed, added or removed, in name order', () => {
    const before = ['phone-dark-lantern.png', 'tablet-light-bog.png', 'tablet-light-old.png'];
    const after = ['phone-dark-lantern.png', 'tablet-light-bog.png', 'tablet-light-new.png'];
    const compare = (name) =>
      name === 'tablet-light-bog.png' ? { sameSize: true, differing: 900, total: 10_000 } : { sameSize: true, differing: 0, total: 10_000 };
    expect(changedPictures(before, after, compare)).toEqual(['tablet-light-bog.png', 'tablet-light-new.png', 'tablet-light-old.png']);
  });
});

describe('sectionPictures and galleryLine', () => {
  it('leaves out the whole-page pictures and writes the one line', () => {
    expect(sectionPictures(['gallery-phone-dark.png', 'phone-dark-lantern.png', 'notes.txt'])).toEqual(['phone-dark-lantern.png']);
    expect(galleryLine([])).toBe('Gallery pictures expected to change: none');
    expect(galleryLine(['a.png', 'b.png'])).toBe('Gallery pictures expected to change: a.png, b.png');
  });
});
