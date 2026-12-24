// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { giveFile } from './giveFile.ts';

const file = new File(['%PDF-1.4'], 'Brannoch.pdf', { type: 'application/pdf' });
let downloads: string[];

/** The device: whether it says it can share files, what its share sheet does, and whether its main pointer is a finger. */
function device({ canShare, share, finger }: { canShare?: boolean; share?: () => Promise<void>; finger: boolean }) {
  vi.stubGlobal('navigator', { ...(canShare === undefined ? {} : { canShare: () => canShare }), share });
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' && finger }));
}

beforeEach(() => {
  downloads = [];
  URL.createObjectURL = () => 'blob:pdf';
  URL.revokeObjectURL = () => undefined;
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('giveFile', () => {
  // Purpose: a tablet that can share the file opens its share sheet with it, and nothing is downloaded as well.
  it('opens the share sheet on a tablet', async () => {
    const share = vi.fn(() => Promise.resolve());
    device({ canShare: true, share, finger: true });
    expect(await giveFile(file)).toBe('shared');
    expect(share).toHaveBeenCalledWith({ files: [file] });
    expect(downloads).toEqual([]);
  });

  // Purpose: a PC downloads the file even when its browser can share, since its share window has no Print.
  it('downloads on a PC that can share', async () => {
    const share = vi.fn(() => Promise.resolve());
    device({ canShare: true, share, finger: false });
    expect(await giveFile(file)).toBe('downloaded');
    expect(share).not.toHaveBeenCalled();
    expect(downloads).toEqual(['Brannoch.pdf']);
  });

  // Purpose: a tablet whose browser shares no files, or can't say, still gets the file.
  it.each([false, undefined])('downloads on a tablet that shares no files (canShare: %s)', async (canShare) => {
    device({ canShare, finger: true });
    expect(await giveFile(file)).toBe('downloaded');
    expect(downloads).toEqual(['Brannoch.pdf']);
  });

  // Purpose: closing the share sheet is a choice, not a fault: nothing is downloaded behind the person's back.
  it('does nothing more when the person closes the share sheet', async () => {
    device({ canShare: true, share: () => Promise.reject(new DOMException('closed', 'AbortError')), finger: true });
    expect(await giveFile(file)).toBe('closed');
    expect(downloads).toEqual([]);
  });

  // Purpose: a second tap while the share sheet opens does nothing more: no download behind the sheet.
  it('does nothing more on a second tap while the share sheet opens', async () => {
    device({ canShare: true, share: () => Promise.reject(new DOMException('already open', 'InvalidStateError')), finger: true });
    expect(await giveFile(file)).toBe('closed');
    expect(downloads).toEqual([]);
  });

  // Purpose: when neither the share sheet nor the download works, the caller hears it and can say so.
  it('says so when the download fails too', async () => {
    device({ canShare: false, finger: true });
    URL.createObjectURL = () => {
      throw new Error('no room');
    };
    expect(await giveFile(file)).toBe('failed');
  });

  // Purpose: a share that the device refuses still gives the person the file.
  it('downloads when the share sheet does not open', async () => {
    device({ canShare: true, share: () => Promise.reject(new DOMException('no', 'NotAllowedError')), finger: true });
    expect(await giveFile(file)).toBe('downloaded');
    expect(downloads).toEqual(['Brannoch.pdf']);
  });
});
