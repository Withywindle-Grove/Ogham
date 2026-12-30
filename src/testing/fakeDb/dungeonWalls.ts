// The stand-in's copy of how walls and hidden doors are sent to players (hard rule 5; #1590): as whole edges of squares, so
// that neither where a wall stands inside a square nor what is cut into it says where a door is. Used by dungeonDoors.ts.
// The copies, checked by the function-lineage check:
// mirrors: private.wall_edges from 20270102001070_maps_1590_1619_1863.sql
// mirrors: private.players_walls from 20270102001350_maps_2619_border_doors.sql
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

/** The edges these walls and doors shut, each once, by their line. */
function wallEdges(pieces: readonly { line?: unknown }[], level: Row): Map<string, Edge> {
  const [width, height] = [Number(level.width), Number(level.height)];
  const edges = new Map<string, Edge>();
  for (const { line } of pieces)
    (line as End[]).slice(1).forEach(([x1, y1], i) => {
      const [x0, y0] = (line as End[])[i]!;
      if (Math.abs(x1 - x0) <= NEAR && Math.abs(y1 - y0) <= NEAR) return;
      for (const edge of [...shutBy([x0, y0], [x1, y1], width, height, false), ...shutBy([y0, x0], [y1, x1], height, width, true)]) edges.set(JSON.stringify(edge.line), edge);
    });
  return edges;
}

/**
 * The walls players are sent, of the squares they know, in the order of their numbers: the file's walls, and each hidden
 * door as wall. In the grid's own border a hidden door is wall only where the border is walled there: the run of walls and
 * doors it stands in holds a wall, or a wall or a door turns away from the border at each end of it (a corridor's end; at
 * a corner, the other border's).
 * Elsewhere it is left out: a lone piece of wall would tell of it (#2619).
 */
export function playersWalls(level: Row, hidden: (door: number) => boolean, known: ReadonlySet<string>): Edge[] {
  const doors = (level.doors as Row[] | undefined) ?? [];
  const walls = wallEdges((level.walls as Row[] | undefined) ?? [], level);
  const pieces = new Map([...walls, ...wallEdges(doors, level)]);
  const at = (line: [End, End]) => JSON.stringify(line);
  /** What stands at the end of the run along the border, on this side of the edge. */
  const runEnd = ({ line: [from, to], squares }: Edge, on: boolean): 'wall' | 'turned' | 'open' => {
    const [x, y] = on ? to : from;
    const [col, row] = squares[0] as End;
    const upright = from[0] === to[0];
    const past = on ? 0 : -1;
    const next = at(upright ? [[x, y + past], [x, y + past + 1]] : [[x + past, y], [x + past + 1, y]]);
    const piece = pieces.get(next);
    if (piece) return walls.has(next) ? 'wall' : runEnd(piece, on);
    return pieces.has(at(upright ? [[col, y], [col + 1, y]] : [[x, row], [x, row + 1]])) ? 'turned' : 'open';
  };
  const walledThere = (edge: Edge) => {
    const ends = [runEnd(edge, true), runEnd(edge, false)];
    return ends.includes('wall') || !ends.includes('open');
  };
  const shut = [...wallEdges(doors.filter((_, i) => hidden(i)), level)].filter(([, edge]) => edge.squares.length > 1 || walledThere(edge));
  return [...new Map([...walls, ...shut]).values()]
    .filter((edge) => edge.squares.some(([x, y]) => known.has(`${x},${y}`)))
    .sort((a, b) => a.line[0][0] - b.line[0][0] || a.line[0][1] - b.line[0][1] || a.line[1][0] - b.line[1][0]);
}
