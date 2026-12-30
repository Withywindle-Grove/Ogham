// The stand-in's copy of how walls and hidden doors are sent to players (hard rule 5; #1590): as whole edges of squares, so
// that neither where a wall stands inside a square nor what is cut into it says where a door is. Used by dungeonDoors.ts.
// The copy, checked by the function-lineage check:
// mirrors: private.wall_edges from 20270102001070_maps_1590_1619_1863.sql
type Row = Record<string, unknown>;
type End = readonly [number, number];
interface Edge {
  line: [End, End];
  squares: End[];
}

const NEAR = 1e-6;

/** The edges one part of a wall shuts between the squares of a row; `down`: x and y were changed over, so of a column. */
function shutBy([a0, b0]: End, [a1, b1]: End, wide: number, high: number, down: boolean): Edge[] {
  // `+ 0`: no -0 from Math.ceil, which the database has not.
  const turned = (a: number, b: number): End => (down ? [b + 0, a + 0] : [a + 0, b + 0]);
  const edges: Edge[] = [];
  for (let beside = Math.max(0, Math.ceil(Math.min(b0, b1) - 0.5 - NEAR)); beside <= Math.min(high - 1, Math.floor(Math.max(b0, b1) - 0.5 + NEAR)); beside += 1) {
    const met = Math.abs(b1 - b0) > NEAR ? a0 + (a1 - a0) * Math.min(1, Math.max(0, (beside + 0.5 - b0) / (b1 - b0))) : null;
    const last = Math.min(wide - 1, Math.floor((met ?? Math.max(a0, a1)) - 0.5 + NEAR));
    for (let at = Math.max(-1, Math.ceil((met ?? Math.min(a0, a1)) - 1.5 - NEAR)); at <= last; at += 1)
      edges.push({ line: [turned(at + 1, beside), turned(at + 1, beside + 1)], squares: [at, at + 1].filter((q) => q >= 0 && q < wide).map((q) => turned(q, beside)) });
  }
  return edges;
}

/** The edges these walls and doors shut that touch a known square, each once, in the order of their numbers. */
export function wallEdges(pieces: readonly { line?: unknown }[], level: Row, known: ReadonlySet<string>): Edge[] {
  const [width, height] = [Number(level.width), Number(level.height)];
  const edges = new Map<string, Edge>();
  for (const { line } of pieces)
    (line as End[]).slice(1).forEach(([x1, y1], i) => {
      const [x0, y0] = (line as End[])[i]!;
      if (Math.abs(x1 - x0) <= NEAR && Math.abs(y1 - y0) <= NEAR) return;
      for (const edge of [...shutBy([x0, y0], [x1, y1], width, height, false), ...shutBy([y0, x0], [y1, x1], height, width, true)])
        if (edge.squares.some(([x, y]) => known.has(`${x},${y}`))) edges.set(JSON.stringify(edge.line), edge);
    });
  return [...edges.values()].sort((a, b) => a.line[0][0] - b.line[0][0] || a.line[0][1] - b.line[0][1] || a.line[1][0] - b.line[1][0]);
}
