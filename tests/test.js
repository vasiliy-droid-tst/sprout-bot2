const assert = require('assert');
const path = require('path');
const Engine = require(path.resolve(__dirname, '../js/engine.js'));
const LEVELS = require(path.resolve(__dirname, '../js/levels.js'));
const SOLUTIONS = require(path.resolve(__dirname, 'solutions.js'));

assert.strictEqual(LEVELS.length, SOLUTIONS.length, 'one solution per level');
let failed = 0;
LEVELS.forEach((def, i) => {
  const level = Engine.parseLevel(def);
  const prog = Object.assign({ main: [], p1: [], p2: [] }, SOLUTIONS[i]);
  const problems = [];
  for (const p of ['main', 'p1', 'p2'])
    if (prog[p].length > level.limits[p]) problems.push(`${p} uses ${prog[p].length} > ${level.limits[p]}`);
  for (const sd of level.seeds)
    if (Engine.heightAt(level, sd.x, sd.y) === null) problems.push(`seed off-map ${sd.x},${sd.y}`);
  if (Engine.heightAt(level, level.start.x, level.start.y) === null) problems.push('start off-map');
  const res = Engine.run(level, prog);
  if (!res.won) problems.push(`not solved (${res.reason}, bloomed ${res.trace.at(-1)?.state.bloomed.length}/${level.seeds.length})`);
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${String(i + 1).padStart(2)} ${def.name}${problems.length ? ' — ' + problems.join('; ') : ''}`);
  if (problems.length) failed++;
});

// Rule checks
const flat = Engine.parseLevel({ name: 't', map: ['0130'], start: [0, 0, 1], seeds: [[3, 0]] });
let r = Engine.run(flat, { main: ['F'] });
assert.strictEqual(r.trace[0].ok, false, 'cannot roll up a step');
r = Engine.run(flat, { main: ['J', 'J'] });
assert.deepStrictEqual([r.trace[0].ok, r.trace[1].ok], [true, false], 'hop up only one step');
r = Engine.run(flat, { main: ['P1'], p1: ['L', 'P1'] });
assert.strictEqual(r.reason, 'limit', 'endless loop stops at step limit');
console.log(failed ? `\n${failed} level(s) failed` : '\nall levels solvable within limits');
process.exit(failed ? 1 : 0);
