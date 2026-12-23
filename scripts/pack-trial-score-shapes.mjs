// The shapes that the trial's score meets in a pack file (spec pack-creator-test-book, TB4; #1935).

export const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
/** A field of an object; never one that every object inherits ("constructor"). */
export const own = (object, name) => (isObject(object) && Object.hasOwn(object, name) ? object[name] : undefined);
/** Left out: 07 lets a pack leave an empty value out or write it as null. */
export const isEmpty = (value) =>
  value === undefined || value === null || value === '' || (Array.isArray(value) ? value.every(isEmpty) : isObject(value) && Object.values(value).every(isEmpty));

/** The words an entry or a list's member goes by: its name, or for a table's row its key or its range. */
export function nameOf(value) {
  for (const field of ['name', 'title', 'heading', 'label', 'key', 'n']) {
    const name = own(value, field);
    if (typeof name === 'string' && name.trim() !== '') return name;
    if (typeof name === 'number') return String(name);
  }
  return own(value, 'min') === undefined ? null : `${value.min}-${own(value, 'max') ?? value.min}`;
}

const MARKERS = ['p', 'h', 'lead', 'list', 'table', 'tableRef', 'box', 'statLine'];
/** A block of rule text (07, Rule text set out like the book). */
export const isBlock = (value) => MARKERS.some((marker) => own(value, marker) !== undefined);

/**
 * Two ways 07 lets a pack write one thing, brought to the same shape: plain words and one paragraph block; words and
 * { text }; one thing and a list of one.
 */
export function sameShape(a, b) {
  const lift = (value, like) => {
    if (isEmpty(value) || isEmpty(like)) return value;
    if (Array.isArray(like) && !Array.isArray(value)) return [value];
    if (typeof value === 'string' && Array.isArray(own(like, 'blocks'))) return { blocks: [{ p: value }] };
    if (typeof value === 'string' && typeof own(like, 'text') === 'string') return { text: value };
    return value;
  };
  return [lift(a, b), lift(b, a)];
}

/** The whole squares that a list of rectangles covers, "x,y" each (07, A level's map: up to but not including x1, y1). */
export function squaresOf(rectangles) {
  const covered = new Set();
  for (const rectangle of Array.isArray(rectangles) ? rectangles : []) {
    if (!Array.isArray(rectangle) || rectangle.length !== 4 || !rectangle.every(Number.isInteger)) return null;
    const [x0, y0, x1, y1] = rectangle;
    if ((x1 - x0) * (y1 - y0) > 1e6) return null;
    for (let x = x0; x < x1; x += 1) for (let y = y0; y < y1; y += 1) covered.add(`${x},${y}`);
  }
  return covered;
}
