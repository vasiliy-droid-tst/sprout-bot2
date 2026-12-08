// Sprout Bot — UI, editing, animation and saved progress.
(function () {
  'use strict';
  const { parseLevel, heightAt, run, countCommands, DIRS } = window.Engine;
  const LEVELS = window.LEVELS;
  const $ = s => document.querySelector(s);

  const CMDS = [
    { id: 'F', label: '↑', name: 'Forward' },
    { id: 'L', label: '↰', name: 'Turn left' },
    { id: 'R', label: '↱', name: 'Turn right' },
    { id: 'J', label: '⤴', name: 'Hop' },
    { id: 'W', label: '💧', name: 'Water' },
    { id: 'P1', label: 'A', name: 'Helper A' },
    { id: 'P2', label: 'B', name: 'Helper B' },
  ];
  const LABEL = Object.fromEntries(CMDS.map(c => [c.id, c.label]));
  const PROCS = [['main', 'MAIN'], ['p1', 'A'], ['p2', 'B']];
  const SPEEDS = [1, 2, 4];

  // ---------- saved progress ----------
  const STORE = 'sproutbot.v2'; // v2: open-field levels
  const save = Object.assign({ current: 0, solved: {}, programs: {}, speed: 0 },
    JSON.parse(localStorage.getItem(STORE) || '{}'));
  const persist = () => localStorage.setItem(STORE, JSON.stringify(save));

  // ---------- state ----------
  let levelIndex = Math.min(save.current || 0, LEVELS.length - 1);
  let level, program, activeProc = 'main';
  let mode = 'edit';          // edit | running | paused | done
  let result = null, step = -1, stepStart = 0, stopAfterStep = false;

  const renderer = new Renderer($('#board'));

  // ---------- level loading ----------
  function loadLevel(i) {
    levelIndex = i;
    save.current = i; persist();
    level = parseLevel(LEVELS[i]);
    const saved = save.programs[i] || {};
    program = { main: [...(saved.main || [])], p1: [...(saved.p1 || [])], p2: [...(saved.p2 || [])] };
    activeProc = 'main';
    $('#levelNum').textContent = `${i + 1}/${LEVELS.length}`;
    $('#levelName').textContent = level.name;
    $('#hint').textContent = level.hint;
    renderer.setLevel(level);
    resetRun();
    buildPrograms();
    buildPalette();
  }

  function saveProgram() {
    save.programs[levelIndex] = program; persist();
  }

  // ---------- UI building ----------
  function buildPalette() {
    const pal = $('#palette');
    pal.innerHTML = '';
    for (const c of CMDS) {
      if (c.id === 'P1' && !level.limits.p1) continue;
      if (c.id === 'P2' && !level.limits.p2) continue;
      const b = document.createElement('button');
      b.className = `cmd c-${c.id}`;
      b.textContent = c.label;
      b.setAttribute('aria-label', c.name);
      b.onclick = () => addCmd(c.id);
      pal.appendChild(b);
    }
  }

  function buildPrograms() {
    const box = $('#programs');
    box.innerHTML = '';
    for (const [proc, label] of PROCS) {
      const limit = level.limits[proc];
      if (!limit) continue;
      const row = document.createElement('div');
      row.className = 'proc' + (proc === activeProc ? ' active' : '');
      row.dataset.proc = proc;
      row.innerHTML = `<div class="label">${label}</div><div class="slots"></div>`;
      const slots = row.querySelector('.slots');
      for (let i = 0; i < limit; i++) {
        const cmd = program[proc][i];
        const el = document.createElement(cmd ? 'button' : 'div');
        if (cmd) {
          el.className = `cmd c-${cmd}`;
          el.textContent = LABEL[cmd];
          el.setAttribute('aria-label', 'Remove');
          el.onclick = e => { e.stopPropagation(); removeCmd(proc, i); };
        } else el.className = 'slot';
        el.dataset.i = i;
        slots.appendChild(el);
      }
      row.onclick = () => { activeProc = proc; buildPrograms(); };
      box.appendChild(row);
    }
    renderer.resize();
  }

  function editable() {
    if (mode === 'edit') return true;
    resetRun(); // editing while a run is shown puts the bot back at the start
    return true;
  }

  function addCmd(id) {
    if (!editable()) return;
    const list = program[activeProc];
    if (list.length >= level.limits[activeProc]) {
      // jump to the next row that has room
      const next = PROCS.map(p => p[0]).find(p => level.limits[p] && program[p].length < level.limits[p]);
      if (!next) return toast('No empty slots left');
      activeProc = next;
    }
    program[activeProc].push(id);
    saveProgram(); buildPrograms();
  }

  function removeCmd(proc, i) {
    if (!editable()) return;
    program[proc].splice(i, 1);
    activeProc = proc;
    saveProgram(); buildPrograms();
  }

  // ---------- running ----------
  function resetRun() {
    mode = 'edit'; result = null; step = -1; stopAfterStep = false;
    document.body.classList.remove('locked');
    $('#runBtn').textContent = '▶ Run';
    $('#stepBtn').textContent = 'Step';
    highlight(null);
  }

  function startRun(paused) {
    if (countCommands(program) === 0) return toast('Add some commands first');
    result = run(level, program);
    step = -1;
    document.body.classList.add('locked');
    mode = paused ? 'paused' : 'running';
    $('#runBtn').textContent = '■ Reset';
    advance();
  }

  function advance() {
    step++;
    stepStart = performance.now();
    if (step >= result.trace.length) return finish();
    const e = result.trace[step];
    highlight(e.at);
  }

  function finish() {
    mode = 'done';
    step = result.trace.length;
    highlight(null);
    if (result.won) {
      const used = countCommands(program);
      const prev = save.solved[levelIndex];
      save.solved[levelIndex] = prev ? Math.min(prev, used) : used; persist();
      setTimeout(() => showWin(used, prev), 500);
    } else if (result.reason === 'limit') {
      toast('The bot got stuck in a loop');
    } else {
      const left = level.seeds.length - (result.trace.at(-1)?.state.bloomed.length || 0);
      toast(`${left} seed${left === 1 ? '' : 's'} still thirsty`);
    }
  }

  function stepDuration(e) {
    const base = e.call ? 120 : 420;
    return base / SPEEDS[save.speed || 0];
  }

  function highlight(at) {
    document.querySelectorAll('.cmd.running').forEach(el => el.classList.remove('running'));
    if (!at) return;
    const el = document.querySelector(`.proc[data-proc="${at.proc}"] .slots > [data-i="${at.i}"]`);
    if (el) el.classList.add('running');
  }

  // ---------- animation ----------
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

  function botPose(now) {
    const startState = { x: level.start.x, y: level.start.y, dir: level.start.dir, bloomed: [] };
    if (!result || step < 0) return pose(startState, startState, null, 1, now);
    if (step >= result.trace.length) {
      const last = result.trace.at(-1)?.state || startState;
      return pose(last, last, null, 1, now);
    }
    const e = result.trace[step];
    const prev = step > 0 ? result.trace[step - 1].state : startState;
    const t = Math.min(1, (now - stepStart) / stepDuration(e));
    if (t >= 1 && (mode === 'running' || mode === 'paused')) {
      if (mode === 'paused' || stopAfterStep) {
        // keep showing the end of this step until the user taps Step again
        return pose(e.state, e.state, null, 1, now);
      }
      advance();
      return botPose(now);
    }
    return pose(prev, e.state, e, t, now);
  }

  function pose(a, b, e, t, now) {
    const ha = heightAt(level, a.x, a.y), hb = heightAt(level, b.x, b.y);
    const te = ease(t);
    const p = {
      x: lerp(a.x, b.x, te), y: lerp(a.y, b.y, te), h: lerp(ha, hb, te),
      fx: b.x, fy: b.y, angle: a.dir * Math.PI / 2, lift: 0, splash: 0, puzzled: 0, squash: 0,
    };
    let bloomed = new Set(a.bloomed);
    if (!e || e.call) return { bot: Object.assign(p, { angle: b.dir * Math.PI / 2 }), bloomed: new Set(b.bloomed) };

    switch (e.cmd) {
      case 'L': case 'R': {
        let d = b.dir - a.dir;
        if (d > 2) d -= 4; if (d < -2) d += 4;
        p.angle = (a.dir + d * te) * Math.PI / 2;
        break;
      }
      case 'J':
        if (e.ok) {
          p.lift = Math.sin(Math.PI * t) * 22;
          p.h = lerp(ha, hb, t);
          p.squash = t > 0.85 ? (1 - t) * 0.6 : 0;
          break;
        }
        // fall through: a failed hop bumps like a failed roll
      case 'F':
        if (!e.ok) {
          const [dx, dy] = DIRS[a.dir];
          const k = Math.sin(Math.PI * t) * 0.16;
          p.x = a.x + dx * k; p.y = a.y + dy * k; p.h = ha;
          p.puzzled = Math.sin(Math.PI * t);
          if (e.cmd === 'J') p.lift = Math.sin(Math.PI * t) * 8;
        }
        break;
      case 'W':
        p.splash = t < 0.8 ? 1 - t / 0.8 : 0;
        if (!e.ok) p.puzzled = Math.max(0, Math.sin(Math.PI * t));
        if (t > 0.55) bloomed = new Set(b.bloomed);
        break;
    }
    return { bot: p, bloomed };
  }

  function frame(now) {
    if (level) {
      const { bot, bloomed } = botPose(now);
      renderer.draw(bot, bloomed, now);
    }
    requestAnimationFrame(frame);
  }

  // ---------- dialogs ----------
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 2200);
  }

  function showWin(used, prev) {
    const best = save.solved[levelIndex];
    let text = `You used ${used} command${used === 1 ? '' : 's'}.`;
    if (prev && used < prev) text += ' New personal best!';
    else if (prev && best < used) text += ` Your best is ${best}.`;
    $('#winText').textContent = text;
    $('#nextBtn').textContent = levelIndex === LEVELS.length - 1 ? 'Choose a garden' : 'Next garden →';
    $('#winSheet').classList.remove('hidden');
  }

  function showLevels() {
    const grid = $('#levelGrid');
    grid.innerHTML = '';
    LEVELS.forEach((def, i) => {
      const b = document.createElement('button');
      b.textContent = i + 1;
      b.title = def.name;
      if (save.solved[i]) b.classList.add('done');
      if (i === levelIndex) b.classList.add('current');
      b.onclick = () => { $('#levelSelect').classList.add('hidden'); loadLevel(i); };
      grid.appendChild(b);
    });
    $('#levelSelect').classList.remove('hidden');
  }

  // ---------- wiring ----------
  $('#runBtn').onclick = () => {
    if (mode === 'edit') startRun(false);
    else resetRun();
  };
  $('#stepBtn').onclick = () => {
    if (mode === 'edit') { startRun(true); return; }
    if (mode === 'running') { mode = 'paused'; return; }
    if (mode === 'paused') {
      const e = result.trace[step];
      if (performance.now() - stepStart < stepDuration(e)) return; // still animating
      advance();
    }
    if (mode === 'done') { resetRun(); startRun(true); }
  };
  $('#speedBtn').onclick = () => {
    save.speed = ((save.speed || 0) + 1) % SPEEDS.length; persist();
    $('#speedBtn').textContent = SPEEDS[save.speed] + '×';
  };
  $('#speedBtn').textContent = SPEEDS[save.speed || 0] + '×';
  $('#clearBtn').onclick = () => {
    resetRun();
    program = { main: [], p1: [], p2: [] }; activeProc = 'main';
    saveProgram(); buildPrograms();
  };
  $('#menuBtn').onclick = showLevels;
  $('#helpBtn').onclick = () => $('#helpSheet').classList.remove('hidden');
  document.querySelectorAll('.overlay .close').forEach(b =>
    b.onclick = () => b.closest('.overlay').classList.add('hidden'));
  document.querySelectorAll('.overlay').forEach(o =>
    o.addEventListener('click', e => { if (e.target === o) o.classList.add('hidden'); }));
  $('#replayBtn').onclick = () => $('#winSheet').classList.add('hidden');
  $('#nextBtn').onclick = () => {
    $('#winSheet').classList.add('hidden');
    if (levelIndex < LEVELS.length - 1) loadLevel(levelIndex + 1); else showLevels();
  };
  window.addEventListener('resize', () => renderer.resize());
  if (renderer.resetView) {
    $('#viewBtn').classList.remove('hidden');
    $('#viewBtn').onclick = () => renderer.resetView();
  }

  loadLevel(levelIndex);
  if (!localStorage.getItem(STORE + '.seenHelp')) {
    localStorage.setItem(STORE + '.seenHelp', '1');
    $('#helpSheet').classList.remove('hidden');
  }
  requestAnimationFrame(frame);
})();
