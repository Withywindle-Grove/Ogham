// A PDF made of finished page pictures (docs/specs/print-sheets.md, PRS1): one JPEG a page, edge to edge. A PDF can hold
// a JPEG as it is, so this writes the few objects round it by hand and needs no library (hard rule 9).

/** A page's paper, in points (72 an inch): the width and the height. */
const PAPERS = { a4: [595.276, 841.89], letter: [612, 792] } as const;

export type Paper = keyof typeof PAPERS;

export interface PageJpeg {
  jpeg: Uint8Array;
  /** The picture's size in pixels, as the JPEG says it. Colour (three channels), as a canvas gives it. */
  width: number;
  height: number;
  paper: Paper;
}

export function pagesPdf(pages: readonly PageJpeg[]): Blob {
  const parts: Uint8Array[] = [];
  const starts: number[] = [];
  let length = 0;
  const put = (bytes: Uint8Array | string) => {
    const part = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
    parts.push(part);
    length += part.length;
  };
  // Objects are numbered from 1 in the order they are written: the catalogue, the list of pages, then three for each page.
  const object = (head: string, stream?: Uint8Array | string) => {
    starts.push(length);
    put(`${starts.length} 0 obj\n${head}\n`);
    if (stream !== undefined) {
      put('stream\n');
      put(stream);
      put('\nendstream\n');
    }
    put('endobj\n');
  };
  const pageObject = (index: number) => 3 + index * 3;

  // Four bytes over 127 in the second line: they tell a program that this file is not text.
  put('%PDF-1.4\n%');
  put(new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${pageObject(i)} 0 R`).join(' ')}] >>`);
  pages.forEach(({ jpeg, width, height, paper }, i) => {
    const [across, down] = PAPERS[paper];
    const draw = `q ${across} 0 0 ${down} 0 0 cm /Sheet Do Q`;
    const own = pageObject(i);
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${across} ${down}] /Resources << /XObject << /Sheet ${own + 1} 0 R >> >> /Contents ${own + 2} 0 R >>`);
    object(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
    object(`<< /Length ${draw.length} >>`, draw);
  });

  // The table of where each object starts: a reader finds the pages by it, so every line is exactly 20 bytes long.
  const table = length;
  put(`xref\n0 ${starts.length + 1}\n0000000000 65535 f \n${starts.map((at) => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}`);
  put(`trailer\n<< /Size ${starts.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: 'application/pdf' });
}
