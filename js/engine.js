// Sprout Bot — game rules. Pure logic, no DOM, so it can be tested in Node.
(function (root) {
  'use strict';

  // 0 = north (up the grid), 1 = east, 2 = south, 3 = west
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const ACTIONS = ['F', 'L', 'R', 'J', 'W'];
  const CALLS = { P1: 'p1', P2: 'p2' };

  function parseLevel(def) {
    const heights = def.map.map(row =>
      row.split('').map(ch => (ch === '.' ? null : parseInt(ch, 36))));
    return {
      name: def.name,
      hint: def.hint || '',
      heights,
      width: Math.max(...heights.map(r => r.length)),
      depth: heights.length,
      start: { x: def.start[0], y: def.start[1], dir: def.start[2] },
      seeds: def.seeds.map(([x, y]) => ({ x, y })),
      limits: Object.assign({ main: 12, p1: 0, p2: 0 }, def.limits),
    };
  }

  function heightAt(level, x, y) {
    const row = level.heights[y];
    if (!row || x < 0 || x >= row.length) return null;
    return row[x];
  }

  const key = (x, y) => x + ',' + y;

  /**
   * Runs a program and returns a trace of every action, for animation.
   * program = { main: [...], p1: [...], p2: [...] } with commands
   * 'F' forward, 'L' turn left, 'R' turn right, 'J' hop, 'W' water, 'P1', 'P2'.
   */
  function run(level, program, maxSteps = 600) {
    const seedKeys = new Set(level.seeds.map(s => key(s.x, s.y)));
    const bloomed = new Set();
    const st = { x: level.start.x, y: level.start.y, dir: level.start.dir };
    const snap = () => ({ x: st.x, y: st.y, dir: st.dir, bloomed: [...bloomed] });
    const initial = snap();
    const trace = [];
    const stack = [{ proc: 'main', i: 0 }];
    let steps = 0;
    let won = false;
    let reason = 'end';

    while (stack.length) {
      const frame = stack[stack.length - 1];
      const list = program[frame.proc] || [];
      if (frame.i >= list.length) { stack.pop(); continue; }
      const at = { proc: frame.proc, i: frame.i };
      const cmd = list[frame.i++];
      if (++steps > maxSteps) { reason = 'limit'; break; }

      if (CALLS[cmd]) {
        // Tail call: a call in the last slot replaces the current frame,
        // so "repeat forever" helpers never overflow.
        if (frame.i >= list.length) stack.pop();
        if (stack.length > 100) { reason = 'overflow'; break; }
        stack.push({ proc: CALLS[cmd], i: 0 });
        trace.push({ at, cmd, ok: true, call: true, state: snap() });
        continue;
      }

      let ok = true;
      const h = heightAt(level, st.x, st.y);
      const [dx, dy] = DIRS[st.dir];
      const tx = st.x + dx, ty = st.y + dy;
      const th = heightAt(level, tx, ty);

      switch (cmd) {
        case 'F':
          if (th !== null && th === h) { st.x = tx; st.y = ty; } else ok = false;
          break;
        case 'J':
          if (th !== null && (th === h + 1 || th < h)) { st.x = tx; st.y = ty; } else ok = false;
          break;
        case 'L': st.dir = (st.dir + 3) % 4; break;
        case 'R': st.dir = (st.dir + 1) % 4; break;
        case 'W': {
          const k = key(st.x, st.y);
          if (seedKeys.has(k) && !bloomed.has(k)) bloomed.add(k); else ok = false;
          break;
        }
        default: ok = false;
      }
      trace.push({ at, cmd, ok, state: snap() });
      if (bloomed.size === seedKeys.size) { won = true; reason = 'won'; break; }
    }
    return { initial, trace, won, reason };
  }

  function countCommands(program) {
    return ['main', 'p1', 'p2'].reduce((n, p) => n + (program[p] || []).length, 0);
  }

  const api = { DIRS, ACTIONS, parseLevel, heightAt, run, countCommands };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(this);
