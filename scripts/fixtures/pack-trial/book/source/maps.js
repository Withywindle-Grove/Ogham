// Draws the mill's maps from levels.json, in the page, before the print: each <svg class="level" data-level="…">.
// data-for="gm" has the room numbers, the S of a secret door and every feature; data-for="players" has none of these.
// Planted (fault 10): the players' map still draws the secret passage and its door, as if they were plain ones.
{
  const SQUARE = 15; // points
  const levels = JSON.parse(document.getElementById('levels').textContent);
  const within = ([x0, y0, x1, y1], x, y) => x >= x0 && x < x1 && y >= y0 && y < y1;
  const rect = ([x0, y0, x1, y1], css) => `<rect class="${css}" x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}"/>`;
  const line = (x1, y1, x2, y2, css) => `<line class="${css}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  const letter = (x, y, text, css) => `<text class="${css}" x="${x}" y="${y}">${text}</text>`;

  /** The part a square belongs to: a room, 'corridor', or null for rock. */
  const partAt = (level, x, y) =>
    level.rooms.find((room) => room.squares.some((r) => within(r, x, y))) ?? (level.corridors.some((r) => within(r, x, y)) ? 'corridor' : null);

  /** A cave's outline: its squares' edge walked once round, each corner moved a little, except where it meets a room. */
  function caveOutline(level, room) {
    const own = (x, y) => partAt(level, x, y) === room;
    const next = new Map();
    for (let y = 0; y < level.rows; y++) for (let x = 0; x < level.columns; x++) if (own(x, y)) {
      if (!own(x, y - 1)) next.set(`${x},${y}`, [x + 1, y]);
      if (!own(x + 1, y)) next.set(`${x + 1},${y}`, [x + 1, y + 1]);
      if (!own(x, y + 1)) next.set(`${x + 1},${y + 1}`, [x, y + 1]);
      if (!own(x - 1, y)) next.set(`${x},${y + 1}`, [x, y]);
    }
    const start = [...next.keys()][0].split(',').map(Number);
    const points = [];
    for (let at = start; points.length < next.size; at = next.get(at.join())) points.push(at);
    const middle = points.reduce(([a, b], [x, y]) => [a + x / points.length, b + y / points.length], [0, 0]);
    const moved = points.map(([x, y], i) => {
      const meets = [[x, y], [x - 1, y], [x, y - 1], [x - 1, y - 1]].some(([a, b]) => ![room, null].includes(partAt(level, a, b)));
      const by = meets ? 0 : 0.08 + 0.3 * ((i * 7) % 5) / 5;
      return [x + Math.sign(middle[0] - x) * by, y + Math.sign(middle[1] - y) * by];
    });
    const half = (a, b) => `${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2}`;
    return `M${half(moved.at(-1), moved[0])}${moved.map((p, i) => `Q${p.join(' ')} ${half(p, moved[(i + 1) % moved.length])}`).join('')}Z`;
  }

  const roundOrCave = (level, room, css) => {
    if (room.shape === 'cave') return `<path class="${css}" d="${caveOutline(level, room)}"/>`;
    const [x0, y0, x1, y1] = room.squares[0];
    return `<ellipse class="${css}" cx="${(x0 + x1) / 2}" cy="${(y0 + y1) / 2}" rx="${(x1 - x0) / 2}" ry="${(y1 - y0) / 2}"/>`;
  };

  /** The walls of the straight parts: each side of a square that has another part, or rock, past it. */
  function walls(level) {
    const straight = (part) => part !== null && !part.shape;
    const open = (x, y) => level.doors.some((door) => door.opening && door.x === x && door.y === y);
    const drawn = [];
    for (let y = 0; y <= level.rows; y++) for (let x = 0; x <= level.columns; x++) {
      const here = partAt(level, x, y);
      for (const [other, middle, end] of [
        [partAt(level, x - 1, y), [x, y + 0.5], [x, y + 1]],
        [partAt(level, x, y - 1), [x + 0.5, y], [x + 1, y]],
      ]) if (here !== other && (straight(here) || straight(other)) && !open(...middle)) drawn.push(line(x, y, ...end, 'wall'));
    }
    return drawn.join('');
  }

  const symbols = {
    /** A cave's outline is one closed line: the floor goes over it where the cave opens into the next part. */
    opening: ({ x, y }) => rect(Number.isInteger(x) ? [x - 0.2, y - 0.5, x + 0.2, y + 0.5] : [x - 0.5, y - 0.2, x + 0.5, y + 0.2], 'floor'),
    door: ({ x, y }) => rect(Number.isInteger(x) ? [x - 0.17, y - 0.4, x + 0.17, y + 0.4] : [x - 0.4, y - 0.17, x + 0.4, y + 0.17], 'door'),
    secret: ({ x, y }) => `${rect([x - 0.4, y - 0.4, x + 0.4, y + 0.4], 'secret')}${letter(x, y + 0.27, 'S', 'mark')}`,
    pillar: ({ at: [x, y] }) => `<circle class="pillar" cx="${x}" cy="${y}" r="0.28"/>`,
    water: ({ squares: [x0, y0, x1, y1] }) => {
      const waves = [];
      for (let y = y0 + 0.35; y < y1; y += 0.5) waves.push(`<path class="wave" d="M${x0 + 0.1} ${y}${'q.2 -.16 .4 0t.4 0'.repeat(Math.floor((x1 - x0 - 0.2) / 0.8 + 0.01))}"/>`);
      return rect([x0, y0, x1, y1], 'water') + waves.join('');
    },
    pit: ({ squares: [x0, y0, x1, y1] }) => rect([x0, y0, x1, y1], 'pit') + line(x0, y0, x1, y1, 'edge') + line(x1, y0, x0, y1, 'edge'),
    /** The treads get shorter on the way down. Every stair of the mill goes down to the south. */
    stairs: ({ squares: [x0, y0, x1, y1] }) => {
      const treads = [];
      const count = (y1 - y0) * 4;
      for (let i = 0; i < count; i++) {
        const short = (0.7 * i * (x1 - x0)) / (2 * count);
        treads.push(line(x0 + 0.08 + short, y0 + (i + 0.5) / 4, x1 - 0.08 - short, y0 + (i + 0.5) / 4, 'tread'));
      }
      return treads.join('');
    },
  };

  const SHAPES = ['cave', 'round'];
  function drawLevel(level, forGm) {
    const grid = [];
    for (let x = 0; x <= level.columns; x++) grid.push(line(x, 0, x, level.rows, 'grid'));
    for (let y = 0; y <= level.rows; y++) grid.push(line(0, y, level.columns, y, 'grid'));
    const shaped = level.rooms.filter((room) => SHAPES.includes(room.shape));
    const floors = [
      ...level.corridors.map((r) => rect(r, 'floor')),
      ...level.rooms.filter((room) => !room.shape).flatMap((room) => room.squares.map((r) => rect(r, 'floor'))),
      ...shaped.map((room) => roundOrCave(level, room, 'floor')),
    ].join('');
    const clip = `floors-${level.id}-${forGm ? 'gm' : 'players'}`;
    return [
      rect([0, 0, level.columns, level.rows], 'rock'),
      `<clipPath id="${clip}">${floors}</clipPath>`,
      floors,
      `<g clip-path="url(#${clip})">${level.features.filter(({ kind, seen }) => kind === 'water' && (forGm || seen)).map(symbols.water).join('')}${grid.join('')}</g>`,
      ...level.features.filter(({ kind, seen }) => kind !== 'water' && (forGm || seen)).map((feature) => symbols[feature.kind](feature)),
      ...level.stairs.map(symbols.stairs),
      ...shaped.map((room) => roundOrCave(level, room, 'wall outline')),
      ...level.doors.filter((door) => door.opening).map(symbols.opening),
      walls(level),
      ...level.doors.filter((door) => !door.opening).map((door) => (door.secret && forGm ? symbols.secret(door) : symbols.door(door))),
      ...(forGm ? level.rooms.map(({ key, squares: [[x0, y0, x1, y1]], label = [(x0 + x1) / 2, (y0 + y1) / 2] }) => `<circle class="disc" cx="${label[0]}" cy="${label[1]}" r="0.7"/>${letter(label[0], label[1] + 0.4, key, 'number')}`) : []),
    ].join('');
  }

  const northArrow = (level) => `<path class="north" d="M${level.columns - 1} .5l.4 1.1l-.4 -.25l-.4 .25z"/>${letter(level.columns - 1, 2.4, 'N', 'mark')}`;

  for (const svg of document.querySelectorAll('svg.level')) {
    const level = levels.find(({ id }) => id === svg.dataset.level);
    svg.setAttribute('viewBox', `0 0 ${level.columns} ${level.rows}`);
    svg.style.width = `${level.columns * SQUARE}pt`;
    svg.style.height = `${level.rows * SQUARE}pt`;
    svg.innerHTML = drawLevel(level, svg.dataset.for === 'gm') + northArrow(level);
  }

  // The legend's signs are the map's own.
  const signs = {
    door: symbols.door({ x: 1, y: 0.5 }) + line(1, 0, 1, 0.1, 'wall') + line(1, 0.9, 1, 1, 'wall'),
    secret: symbols.secret({ x: 1, y: 0.5 }),
    stairs: symbols.stairs({ squares: [0.5, 0, 1.5, 1] }),
    pillar: symbols.pillar({ at: [1, 0.5] }),
    water: symbols.water({ squares: [0, 0, 2, 1] }),
    pit: symbols.pit({ squares: [0.5, 0, 1.5, 1] }),
  };
  for (const svg of document.querySelectorAll('svg.sign')) {
    svg.setAttribute('viewBox', '-0.1 -0.1 2.2 1.2');
    svg.innerHTML = signs[svg.dataset.sign];
  }
}
