import { describe, expect, it } from 'vitest';
import { pagesPdf, type PageJpeg } from './pagesPdf.ts';

/** Bytes that no text encoding leaves as they are, so a page written as text would show. */
const JPEG = new Uint8Array([0xff, 0xd8, 0x00, 0x0a, 0x80, 0xfe, 0xff, 0xd9]);
const page = (over: Partial<PageJpeg> = {}): PageJpeg => ({ jpeg: JPEG, width: 2480, height: 3508, paper: 'a4', ...over });

/** The file read back, one character a byte. */
const read = async (pages: PageJpeg[]) => String.fromCharCode(...new Uint8Array(await pagesPdf(pages).arrayBuffer()));

describe('pagesPdf', () => {
  // Purpose: a reader finds as many pages as were given, each with its own paper's size.
  it('has one page for each picture, in the size of its paper', async () => {
    const pdf = await read([page(), page({ paper: 'letter' }), page()]);
    expect(pdf).toContain('/Count 3');
    expect([...pdf.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => [m[1], m[2]])).toEqual([
      ['595.276', '841.89'],
      ['612', '792'],
      ['595.276', '841.89'],
    ]);
  });

  // Purpose: the picture fills its page from edge to edge, and its bytes are the JPEG's own.
  it('puts the JPEG in as it is, over the whole page', async () => {
    const pdf = await read([page()]);
    expect(pdf).toContain('q 595.276 0 0 841.89 0 0 cm /Sheet Do Q');
    expect(pdf).toContain(`/Width 2480 /Height 3508 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${JPEG.length} >>\nstream\n${String.fromCharCode(...JPEG)}\nendstream`);
  });

  // Purpose: the table at the end points at the start of each object, so a strict reader opens the file without repair.
  it('has a table that points at each object', async () => {
    const pdf = await read([page(), page()]);
    const table = Number(/startxref\n(\d+)/.exec(pdf)![1]);
    expect(pdf.slice(table, table + 4)).toBe('xref');
    const starts = [...pdf.slice(table).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    expect(starts).toHaveLength(8);
    starts.forEach((at, i) => expect(pdf.slice(at).startsWith(`${i + 1} 0 obj`)).toBe(true));
  });
});
