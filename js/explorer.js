// Sprout Bot — Part 2: Explorer. Every run tests your program on fresh random
// gardens hidden in fog, so it has to work like an autonomous robot: sense, then act.
// generate(rand) returns a level definition in the same format as levels.js.
(function (root) {
  'use strict';
  const int = (rand, lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
  const pick = (rand, arr) => arr[Math.floor(rand() * arr.length)];
  const field = (w, h, ch = '0') => Array.from({ length: h }, () => ch.repeat(w));
  function shuffle(rand, arr) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  }

  // Perfect maze: cells on even coordinates, hedges (height 2) everywhere else.
  function maze(rand, cw, ch, seedCount) {
    const W = cw * 2 - 1, H = ch * 2 - 1;
    const g = Array.from({ length: H }, () => Array(W).fill(2));
    const seen = new Set();
    const stack = [[0, 0]];
    g[0][0] = 0; seen.add('0,0');
    while (stack.length) {
      const [cx, cy] = stack[stack.length - 1];
      const next = shuffle(rand, [[1, 0], [-1, 0], [0, 1], [0, -1]])
        .map(([dx, dy]) => [cx + dx, cy + dy, dx, dy])
        .filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < cw && ny < ch && !seen.has(nx + ',' + ny));
      if (!next.length) { stack.pop(); continue; }
      const [nx, ny, dx, dy] = next[0];
      g[cy * 2 + dy][cx * 2 + dx] = 0;
      g[ny * 2][nx * 2] = 0;
      seen.add(nx + ',' + ny);
      stack.push([nx, ny]);
    }
    // seeds go in dead ends first (the hardest places to reach), never on the start
    const open = (x, y) => y >= 0 && x >= 0 && y < H && x < W && g[y][x] === 0;
    const cells = [];
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (x || y) cells.push([x * 2, y * 2]);
    const exits = ([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => open(x + dx, y + dy)).length;
    const ordered = shuffle(rand, cells).sort((a, b) => exits(a) - exits(b));
    return {
      map: g.map(r => r.join('')),
      start: [0, 0, open(1, 0) ? 1 : 2],
      seeds: ordered.slice(0, seedCount),
    };
  }

  const EXPLORER = [
    {
      name: 'Seed Sense',
      hint: 'Tap a placed block to give it a sensor: 🌱 means "only if standing on a seed". The rows change every run!',
      limits: { main: 1, p1: 3 },
      generate(rand) {
        const w = int(rand, 4, 9);
        const seeds = [];
        for (let x = 1; x < w; x++) if (rand() < 0.45) seeds.push([x, 1]);
        if (!seeds.length) seeds.push([w - 1, 1]);
        return { map: field(w, 3), start: [0, 1, 1], seeds };
      },
    },
    {
      name: 'Until the Edge',
      hint: 'Sensor ↑ means "only if the way ahead is clear". A helper that calls itself with ↑ keeps rolling until it hits the edge.',
      limits: { main: 4, p1: 2 },
      generate(rand) {
        const w = int(rand, 3, 7), h = int(rand, 3, 6);
        return { map: field(w, h), start: [0, 0, 1], seeds: [[w - 1, h - 1]] };
      },
    },
    {
      name: 'Bumpy Road',
      hint: 'Roll when it is flat (↑), hop when you can (⤴). Check for seeds after every move.',
      limits: { main: 1, p1: 5 },
      generate(rand) {
        const w = int(rand, 5, 9);
        const hs = [0];
        for (let x = 1; x < w; x++) {
          const h = hs[x - 1];
          const options = [h, h, Math.min(h + 1, 4)];
          if (h > 0) options.push(int(rand, 0, h - 1));
          hs.push(pick(rand, options));
        }
        const row = hs.map(h => String(h)).join('');
        const seeds = [[w - 1, 1]];
        for (let x = 1; x < w - 1; x++) if (rand() < 0.35) seeds.push([x, 1]);
        return { map: [row, row, row], start: [0, 1, 1], seeds };
      },
    },
    {
      name: 'Lawn Sweep',
      hint: 'Seeds can be anywhere. Sweep every row: along, turn, down, turn, back.',
      limits: { main: 1, p1: 11, p2: 3 },
      generate(rand) {
        const w = int(rand, 3, 6), h = int(rand, 3, 5);
        const all = [];
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x || y) all.push([x, y]);
        return { map: field(w, h), start: [0, 0, 1], seeds: shuffle(rand, all).slice(0, int(rand, 2, 5)) };
      },
    },
    {
      name: 'Hedge Maze',
      hint: 'Keep a hand on the right-hand hedge and you will reach every corner. ▶ means "only if right is open", ⛔ "only if blocked ahead".',
      limits: { main: 1, p1: 7 },
      generate(rand) { return maze(rand, int(rand, 3, 4), int(rand, 3, 4), 1); },
    },
    {
      name: 'The Labyrinth',
      hint: 'A bigger maze with three seeds. If your bot really is autonomous, nothing changes.',
      limits: { main: 1, p1: 7, p2: 3, p3: 3 },
      generate(rand) { return maze(rand, 5, 5, 3); },
    },
  ].map(l => Object.assign(l, { conditions: true, gardens: 5, maxSteps: 6000 }));

  /** Builds one random garden for an Explorer level. */
  function makeGarden(def, seed, rngFn) {
    const g = def.generate(rngFn(seed));
    return Object.assign({ name: def.name, hint: def.hint, limits: def.limits, conditions: true }, g);
  }

  const api = { EXPLORER, makeGarden };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(this);
