// Runs each Explorer level's reference strategy on many random gardens.
const assert = require('assert');
const path = require('path');
const Engine = require(path.resolve(__dirname, '../js/engine.js'));
const { EXPLORER, makeGarden } = require(path.resolve(__dirname, '../js/explorer.js'));
const s = str => str.split(' ');
const STRATEGIES = [
  { main: s('P1'), p1: s('W?seed F P1') },
  { main: s('P1 R P1 W'), p1: s('F P1?clear') },
  { main: s('P1'), p1: s('W?seed F?clear W?seed J?hop P1') },
  { main: s('P1'), p1: s('P2 W?seed R F R P2 W?seed L F L P1'), p2: s('W?seed F?clear P2?clear') },
  { main: s('P1'), p1: s('W?seed R L?blocked L?blocked L?blocked F P1') },
  { main: s('P1'), p1: s('W?seed R L?blocked L?blocked L?blocked F P1') },
];
// A fixed program (no sensors) that solves garden #0 should fail on others — proves sensing matters.
const GARDENS = 300;
let failed = 0;
assert.strictEqual(EXPLORER.length, STRATEGIES.length);
EXPLORER.forEach((def, i) => {
  const prog = Object.assign({ main: [], p1: [], p2: [], p3: [] }, STRATEGIES[i]);
  const problems = [];
  for (const p of ['main', 'p1', 'p2', 'p3'])
    if (prog[p].length > (def.limits[p] || 0)) problems.push(`${p} uses ${prog[p].length} > ${def.limits[p] || 0}`);
  let maxSteps = 0, sizes = new Set();
  for (let g = 0; g < GARDENS; g++) {
    const level = Engine.parseLevel(makeGarden(def, 1000 + g * 7919, Engine.rng));
    sizes.add(level.width + 'x' + level.depth);
    for (const sd of level.seeds) if (Engine.heightAt(level, sd.x, sd.y) === null) problems.push(`seed off-map in garden ${g}`);
    const res = Engine.run(level, prog, def.maxSteps);
    maxSteps = Math.max(maxSteps, res.trace.length);
    if (!res.won) { problems.push(`garden ${g} not solved (${res.reason})\n${level.heights.map(r => r.join('')).join('\n')}`); break; }
  }
  console.log(`${problems.length ? 'FAIL' : 'ok  '} E${i + 1} ${def.name} — ${GARDENS} gardens, ${sizes.size} sizes, longest run ${maxSteps} steps${problems.length ? '\n  ' + problems.join('\n  ') : ''}`);
  if (problems.length) failed++;
});

// Sensor rules
const lvl = Engine.parseLevel({ map: ['0010'], start: [0, 0, 1], seeds: [[3, 0]] });
let r = Engine.run(lvl, { main: s('F?clear F?clear F?clear') });
assert.deepStrictEqual(r.trace.map(t => !!t.skip), [false, true, true], 'F?clear skips when a step is ahead');
r = Engine.run(lvl, { main: s('F J?hop J?hop W?seed') });
assert.strictEqual(r.won, true, 'hop sensor and seed sensor');
console.log(failed ? `\n${failed} explorer level(s) failed` : '\nall explorer levels solvable on every garden');
process.exit(failed ? 1 : 0);
