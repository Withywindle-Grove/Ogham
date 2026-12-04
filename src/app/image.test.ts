import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitWithin, MAP_SIZE, MAP_TOO_LARGE, messagePicture, PhotoError, shrinkImage, shrinkMap } from './image.ts';

describe('shrinking a photo', () => {
  it('fits the longest side within the limit, keeping the shape', () => {
    expect(fitWithin(4032, 3024, 512)).toEqual({ width: 512, height: 384 });
    expect(fitWithin(3024, 4032, 512)).toEqual({ width: 384, height: 512 });
  });

  it('never makes a small picture bigger', () => {
    expect(fitWithin(300, 200, 512)).toEqual({ width: 300, height: 200 });
  });

  it('refuses a file that is not a picture, in plain words', async () => {
    await expect(shrinkImage(new Blob(['notes'], { type: 'text/plain' }))).rejects.toBeInstanceOf(PhotoError);
  });
});

describe("a map's copy (dec-7 5m-2)", () => {
  afterEach(() => vi.unstubAllGlobals());
  /** A stand-in for the browser's picture reader: a picture of this size. */
  const pictureOf = (width: number, height: number) => vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width, height, close: () => undefined })));

  // Purpose: a map over the size limit is refused in the approved words, and nothing is read.
  it('refuses a map over the limit in plain words', async () => {
    const huge = new Blob([new Uint8Array(26 * 1024 * 1024)], { type: 'image/png' });
    await expect(shrinkMap(huge)).rejects.toThrow(MAP_TOO_LARGE);
  });

  // Purpose: a file that isn't a picture is refused in today's words for a place's picture.
  it('refuses a file that is not a picture', async () => {
    await expect(shrinkMap(new Blob(['notes'], { type: 'text/plain' }))).rejects.toThrow("That isn't a picture. Choose a photo or image file.");
  });

  // Purpose: mc-32: a map already within 2400 px on its longest side is sent exactly as it came, never redrawn.
  it('sends a map that already fits as it came', async () => {
    pictureOf(MAP_SIZE, 1600);
    const file = new Blob(['a chart'], { type: 'image/png' });
    expect(await shrinkMap(file)).toBe(file);
  });

  // Purpose: the longest side is held to 2400 px, keeping the shape.
  it('fits a large map within 2400 px', () => {
    expect(fitWithin(6000, 4000, MAP_SIZE)).toEqual({ width: 2400, height: 1600 });
  });
});

describe("a message's picture (#454)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // Purpose: JPEG, PNG, WebP and GIF go exactly as they came, whatever their size: they are never even opened.
  it.each(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])('sends %s as it came', async (type) => {
    const read = vi.fn();
    vi.stubGlobal('createImageBitmap', read);
    const file = new Blob(['a ledger'], { type });
    expect(await messagePicture(file)).toBe(file);
    expect(read).not.toHaveBeenCalled();
  });

  // Purpose: a picture of any other type is redrawn as JPEG, held to a map's size.
  it.each(['image/heic', 'image/avif'])('redraws %s as JPEG', async (type) => {
    vi.stubGlobal('createImageBitmap', async () => ({ width: 4800, height: 3600, close: () => undefined }));
    const canvas = { width: 0, height: 0, getContext: () => ({ drawImage: () => undefined }), toBlob: (done: (blob: Blob) => void, as: string) => done(new Blob(['redrawn'], { type: as })) };
    vi.stubGlobal('document', { createElement: () => canvas });
    expect((await messagePicture(new Blob(['a ledger'], { type }))).type).toBe('image/jpeg');
    expect([canvas.width, canvas.height]).toEqual([2400, 1800]);
  });

  /** A stand-in `<img>`: `decode` opens the picture at this size, or fails with none. */
  function images(size: { width: number; height: number } | null) {
    const opened: string[] = [];
    vi.stubGlobal(
      'Image',
      class {
        src = '';
        naturalWidth = 0;
        naturalHeight = 0;
        async decode() {
          opened.push(this.src);
          if (!size) throw new Error('EncodingError');
          this.naturalWidth = size.width;
          this.naturalHeight = size.height;
        }
      },
    );
    const revoked: string[] = [];
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:ledger');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => void revoked.push(url));
    return { opened, revoked };
  }
  const canvasStandIn = () => {
    const canvas = { width: 0, height: 0, drawn: null as unknown, getContext: () => ({ drawImage: (source: unknown) => (canvas.drawn = source) }), toBlob: (done: (blob: Blob) => void, as: string) => done(new Blob(['redrawn'], { type: as })) };
    vi.stubGlobal('document', { createElement: () => canvas });
    return canvas;
  };

  // Purpose (review of #475, finding 1): a picture the browser's picture reader can't open (an SVG) is opened through an
  // <img> instead and redrawn as JPEG, held to a map's size; its object URL is let go once drawn.
  it("opens one the picture reader can't through an <img>, and redraws it as JPEG", async () => {
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('InvalidStateError')));
    const { opened, revoked } = images({ width: 4800, height: 1200 });
    const canvas = canvasStandIn();
    expect((await messagePicture(new Blob(['<svg/>'], { type: 'image/svg+xml' }))).type).toBe('image/jpeg');
    expect([canvas.width, canvas.height]).toEqual([2400, 600]);
    expect(opened).toEqual(['blob:ledger']);
    expect(revoked).toEqual(['blob:ledger']);
  });

  // Purpose: a picture neither the picture reader nor an <img> can open, or one with no size of its own, is refused in
  // plain words, and its object URL is let go.
  it.each([
    ['nor an <img> can open', null],
    ['opens with no size of its own', { width: 0, height: 0 }],
  ])("refuses a picture the picture reader can't open %s", async (_, size) => {
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('InvalidStateError')));
    const { revoked } = images(size);
    await expect(messagePicture(new Blob(['a ledger'], { type: 'image/tiff' }))).rejects.toThrow("Couldn't read that picture. Try a JPEG or PNG.");
    expect(revoked).toEqual(['blob:ledger']);
  });

  // Purpose: a browser that won't hand back what an <img> drew (a "tainted" canvas) refuses the picture; nothing is sent.
  it('refuses a picture the canvas will not hand back', async () => {
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('InvalidStateError')));
    images({ width: 400, height: 300 });
    const canvas = canvasStandIn();
    canvas.toBlob = () => {
      throw new Error('SecurityError');
    };
    await expect(messagePicture(new Blob(['<svg/>'], { type: 'image/svg+xml' }))).rejects.toThrow("Couldn't prepare that picture on this device.");
  });

  // Purpose: the <img> is for a message's picture only; a portrait the picture reader can't open is refused as before.
  it('never opens a portrait through an <img>', async () => {
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('InvalidStateError')));
    const { opened } = images({ width: 400, height: 300 });
    await expect(shrinkImage(new Blob(['<svg/>'], { type: 'image/svg+xml' }))).rejects.toThrow("Couldn't read that picture. Try a JPEG or PNG.");
    expect(opened).toEqual([]);
  });
});
