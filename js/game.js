// Sprout Bot — UI, editing, animation and saved progress.
(function () {
  'use strict';
  const { parseLevel, heightAt, run, countCommands, splitCmd, rng, DIRS, CONDITIONS } = window.Engine;
  const LEVELS = window.LEVELS;
  const EXPLORER = window.EXPLORER;
  const makeGarden = window.makeGarden;
  const $ = s => document.querySelector(s);

  const CMDS = [
    { id: 'F', label: '↑', name: 'Forward' },
    { id: 'L', label: '↰', name: 'Turn left' },
    { id: 'R', label: '↱', name: 'Turn right' },
    { id: 'J', label: '⤴', name: 'Hop' },
    { id: 'W', label: '💧', name: 'Water' },
    { id: 'P1', label: 'A', name: 'Helper A' },
    { id: 'P2', label: 'B', name: 'Helper B' },
    { id: 'P3', label: 'C', name: 'Helper C' },
  ];
  const LABEL = Object.fromEntries(CMDS.map(c => [c.id, c.label]));
  const PROCS = [['main', 'MAIN'], ['p1', 'A'], ['p2', 'B'], ['p3', 'C']];
  const COND = {
    seed: { icon: '🌱', text: 'only if standing on a thirsty seed' },
    clear: { icon: '↑', text: 'only if the way ahead is flat (can roll)' },
    hop: { icon: '⤴', text: 'only if the bot can hop ahead' },
    blocked: { icon: '⛔', text: 'only if blocked ahead (no roll, no hop)' },
    left: { icon: '◀', text: 'only if the left side is open' },
    right: { icon: '▶', text: 'only if the right side is open' },
  };
  const SPEEDS = [1, 2, 4, 8];

  // ---------- saved progress ----------
  const STORE = 'sproutbot.v2';
  const save = Object.assign({ current: 0, solved: {}, programs: {}, speed: 0 },
    JSON.parse(localStorage.getItem(STORE) || '{}'));
  const persist = () => localStorage.setItem(STORE, JSON.stringify(save));

  // Levels are identified by id: "3" for Gardener level 4, "e1" for Explorer level 2.
  const refOf = id => (String(id).startsWith('e')
    ? { part: 2, index: +String(id).slice(1) } : { part: 1, index: +id });
  const idOf = ref => (ref.part === 2 ? 'e' + ref.index : String(ref.index));
  const defOf = ref => (ref.part === 2 ? EXPLORER[ref.index] : LEVELS[ref.index]);
  const partLen = part => (part === 2 ? EXPLORER.length : LEVELS.length);

  // ---------- state ----------
  let ref = refOf(save.current || 0);
  if (!defOf(ref)) ref = { part: 1, index: 0 };
  let def, level, program, activeProc = 'main';
  let mode = 'edit';          // edit | running | paused | done
  let result = null, step = -1, stepStart = 0;
  let explorer = false, gardenSeeds = [], gardenIndex = 0, previewSeed = 0, revealed = null;
  let pendingNext = null;

  const renderer = new Renderer($('#board'));

  // ---------- level loading ----------
  function loadLevel(r) {
    ref = r;
    def = defOf(r);
    explorer = r.part === 2;
    save.current = idOf(r); persist();
    const saved = save.programs[idOf(r)] || {};
    program = {};
    for (const [p] of PROCS) program[p] = [...(saved[p] || [])];
    activeProc = 'main';
    $('#levelNum').textContent = explorer ? `E${r.index + 1}` : `${r.index + 1}/${LEVELS.length}`;
    $('#levelName').textContent = def.name;
    $('#hint').textContent = def.hint;
    document.body.classList.toggle('explorer', explorer);
    previewSeed = newSeed();
    showGarden(explorer ? previewSeed : null);
    resetRun();
    buildPrograms();
    buildPalette();
  }

  const newSeed = () => Math.floor(Math.random() * 2 ** 31);

  function showGarden(seed) {
    level = parseLevel(explorer ? makeGarden(def, seed, rng) : def);
    renderer.setLevel(level);
    resetFog();
  }

  function resetFog() {
    revealed = explorer ? new Set() : null;
    if (explorer) reveal(level.start.x, level.start.y);
  }

  function reveal(x, y) {
    if (!revealed) return;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) revealed.add((x + dx) + ',' + (y + dy));
  }

  function saveProgram() {
    save.programs[idOf(ref)] = program; persist();
  }

  // ---------- UI building ----------
  function buildPalette() {
    const pal = $('#palette');
    pal.innerHTML = '';
    for (const c of CMDS) {
      const proc = { P1: 'p1', P2: 'p2', P3: 'p3' }[c.id];
      if (proc && !level.limits[proc]) continue;
      const b = document.createElement('button');
      b.className = `cmd c-${c.id}`;
      b.textContent = c.label;
      b.setAttribute('aria-label', c.name);
      b.onclick = () => addCmd(c.id);
      pal.appendChild(b);
    }
  }

  function cmdElement(full) {
    const [cmd, cond] = splitCmd(full);
    const el = document.createElement('button');
    el.className = `cmd c-${cmd}`;
    el.textContent = LABEL[cmd];
    if (cond) {
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = COND[cond].icon;
      el.appendChild(badge);
    }
    return el;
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
        let el;
        if (cmd) {
          el = cmdElement(cmd);
          el.setAttribute('aria-label', explorer ? 'Edit block' : 'Remove');
          el.onclick = e => {
            e.stopPropagation();
            if (explorer) openCondMenu(proc, i, el); else removeCmd(proc, i);
          };
        } else {
          el = document.createElement('div');
          el.className = 'slot';
        }
        el.dataset.i = i;
        slots.appendChild(el);
      }
      row.onclick = () => { activeProc = proc; buildPrograms(); };
      box.appendChild(row);
    }
    renderer.resize();
  }

  // Sensor menu for a placed block (Explorer only)
  function openCondMenu(proc, i, anchor) {
    if (mode !== 'edit') resetRun();
    const menu = $('#condMenu');
    const [cmd, cur] = splitCmd(program[proc][i]);
    menu.innerHTML = `<div class="menu-title">Run this ${LABEL[cmd]} block…</div>`;
    const opt = (cond, icon, text) => {
      const b = document.createElement('button');
      b.className = 'menu-opt' + (cond === cur ? ' on' : '');
      b.innerHTML = `<span class="menu-icon">${icon}</span>${text}`;
      b.onclick = () => {
        program[proc][i] = cond ? `${cmd}?${cond}` : cmd;
        closeCondMenu(); saveProgram(); buildPrograms();
      };
      menu.appendChild(b);
    };
    opt(null, '•', 'always');
    for (const c of CONDITIONS) opt(c, COND[c].icon, COND[c].text);
    const del = document.createElement('button');
    del.className = 'menu-opt danger';
    del.innerHTML = '<span class="menu-icon">🗑</span>Remove block';
    del.onclick = () => { closeCondMenu(); removeCmd(proc, i); };
    menu.appendChild(del);
    $('#condOverlay').classList.remove('hidden');
  }
  function closeCondMenu() { $('#condOverlay').classList.add('hidden'); }

  function addCmd(id) {
    if (mode !== 'edit') resetRun();
    const list = program[activeProc];
    if (list.length >= level.limits[activeProc]) {
      const next = PROCS.map(p => p[0]).find(p => level.limits[p] && program[p].length < level.limits[p]);
      if (!next) return toast('No empty slots left');
      activeProc = next;
    }
    program[activeProc].push(id);
    saveProgram(); buildPrograms();
  }

  function removeCmd(proc, i) {
    if (mode !== 'edit') resetRun();
    program[proc].splice(i, 1);
    activeProc = proc;
    saveProgram(); buildPrograms();
  }

  // ---------- garden progress dots (Explorer) ----------
  // keep the dots just below the hint, however many lines it wraps to
  function placeDots() {
    $('#gardens').style.top = ($('#hint').offsetTop + $('#hint').offsetHeight + 6) + 'px';
  }

  function showDots(states) {
    const box = $('#gardens');
    placeDots();
    if (!explorer) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    box.innerHTML = '';
    for (let i = 0; i < def.gardens; i++) {
      const d = document.createElement('span');
      d.className = 'dot ' + (states[i] || '');
      d.textContent = i + 1;
      box.appendChild(d);
    }
  }
  let dotStates = [];

  // ---------- running ----------
  function resetRun() {
    clearTimeout(pendingNext); pendingNext = null;
    mode = 'edit'; result = null; step = -1;
    document.body.classList.remove('locked');
    $('#runBtn').textContent = explorer ? `▶ Test ×${def.gardens}` : '▶ Run';
    highlight(null);
    if (explorer && gardenIndex !== 0) { gardenIndex = 0; showGarden(previewSeed); }
    else resetFog();
    dotStates = [];
    showDots(dotStates);
  }

  function startRun(paused) {
    if (countCommands(program) === 0) return toast('Add some commands first');
    document.body.classList.add('locked');
    mode = paused ? 'paused' : 'running';
    $('#runBtn').textContent = '■ Reset';
    if (explorer) {
      gardenSeeds = [previewSeed];
      while (gardenSeeds.length < def.gardens) gardenSeeds.push(newSeed());
      gardenIndex = 0;
      dotStates = ['now'];
      showDots(dotStates);
    }
    beginGarden();
  }

  function beginGarden() {
    if (explorer && gardenIndex > 0) showGarden(gardenSeeds[gardenIndex]);
    else resetFog();
    result = run(level, program, def.maxSteps || 600);
    step = -1;
    advance();
  }

  function advance() {
    step++;
    stepStart = performance.now();
    if (step >= result.trace.length) return finish();
    const e = result.trace[step];
    reveal(e.state.x, e.state.y);
    highlight(e.at, e.skip);
  }

  function finish() {
    const wasPaused = mode === 'paused';
    mode = 'done';
    step = result.trace.length;
    highlight(null);
    if (result.won) {
      if (explorer && gardenIndex < def.gardens - 1) {
        dotStates[gardenIndex] = 'ok';
        gardenIndex++;
        dotStates[gardenIndex] = 'now';
        showDots(dotStates);
        pendingNext = setTimeout(() => { pendingNext = null; mode = wasPaused ? 'paused' : 'running'; beginGarden(); }, 700);
        return;
      }
      if (explorer) { dotStates[gardenIndex] = 'ok'; showDots(dotStates); }
      const used = countCommands(program);
      const id = idOf(ref);
      const prev = save.solved[id];
      save.solved[id] = prev ? Math.min(prev, used) : used; persist();
      setTimeout(() => showWin(used, prev), 500);
      return;
    }
    if (explorer) { dotStates[gardenIndex] = 'bad'; showDots(dotStates); }
    const where = explorer ? `Garden ${gardenIndex + 1}: ` : '';
    if (result.reason === 'limit') toast(where + 'the bot got stuck in a loop');
    else {
      const left = level.seeds.length - (result.trace.at(-1)?.state.bloomed.length || 0);
      toast(`${where}${left} seed${left === 1 ? '' : 's'} still thirsty`);
    }
    if (revealed) level.heights.forEach((row, y) => row.forEach((_, x) => revealed.add(x + ',' + y)));
  }

  function stepDuration(e) {
    const base = e.skip ? 90 : e.call ? 120 : 420;
    return base / SPEEDS[save.speed || 0];
  }

  function highlight(at, skipped) {
    document.querySelectorAll('.cmd.running').forEach(el => el.classList.remove('running', 'skipped'));
    if (!at) return;
    const el = document.querySelector(`.proc[data-proc="${at.proc}"] .slots > [data-i="${at.i}"]`);
    if (el) { el.classList.add('running'); if (skipped) el.classList.add('skipped'); }
  }

  // ---------- animation ----------
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

  function botPose(now) {
    const startState = { x: level.start.x, y: level.start.y, dir: level.start.dir, bloomed: [] };
    if (!result || step < 0) return pose(startState, startState, null, 1);
    if (step >= result.trace.length) {
      const last = result.trace.at(-1)?.state || startState;
      return pose(last, last, null, 1);
    }
    const e = result.trace[step];
    const prev = step > 0 ? result.trace[step - 1].state : startState;
    const t = Math.min(1, (now - stepStart) / stepDuration(e));
    if (t >= 1 && (mode === 'running' || mode === 'paused')) {
      if (mode === 'paused') return pose(e.state, e.state, null, 1);
      advance();
      return botPose(now);
    }
    return pose(prev, e.state, e, t);
  }

  function pose(a, b, e, t) {
    const ha = heightAt(level, a.x, a.y), hb = heightAt(level, b.x, b.y);
    const te = ease(t);
    const p = {
      x: lerp(a.x, b.x, te), y: lerp(a.y, b.y, te), h: lerp(ha, hb, te),
      fx: b.x, fy: b.y, angle: a.dir * Math.PI / 2, lift: 0, splash: 0, puzzled: 0, squash: 0,
    };
    let bloomed = new Set(a.bloomed);
    if (!e || e.call || e.skip) return { bot: Object.assign(p, { angle: b.dir * Math.PI / 2 }), bloomed: new Set(b.bloomed) };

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
      renderer.draw(bot, bloomed, now, revealed);
    }
    requestAnimationFrame(frame);
  }

  // ---------- dialogs ----------
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 2600);
  }

  function nextRef() {
    if (ref.index < partLen(ref.part) - 1) return { part: ref.part, index: ref.index + 1 };
    if (ref.part === 1) return { part: 2, index: 0 };
    return null;
  }

  function showWin(used, prev) {
    const best = save.solved[idOf(ref)];
    let text = explorer
      ? `Your bot handled ${def.gardens} gardens it had never seen, using ${used} command${used === 1 ? '' : 's'}.`
      : `You used ${used} command${used === 1 ? '' : 's'}.`;
    if (prev && used < prev) text += ' New personal best!';
    else if (prev && best < used) text += ` Your best is ${best}.`;
    $('#winTitle').textContent = explorer ? 'Fully autonomous!' : 'Garden in bloom!';
    $('#winText').textContent = text;
    const n = nextRef();
    $('#nextBtn').textContent = !n ? 'Choose a garden'
      : n.part !== ref.part ? 'Start Part 2 →' : 'Next garden →';
    $('#winSheet').classList.remove('hidden');
  }

  function showLevels() {
    const fill = (grid, part, list) => {
      grid.innerHTML = '';
      list.forEach((d, i) => {
        const r = { part, index: i };
        const b = document.createElement('button');
        b.textContent = part === 2 ? 'E' + (i + 1) : i + 1;
        b.title = d.name;
        if (save.solved[idOf(r)]) b.classList.add('done');
        if (part === ref.part && i === ref.index) b.classList.add('current');
        b.onclick = () => { $('#levelSelect').classList.add('hidden'); loadLevel(r); };
        grid.appendChild(b);
      });
    };
    fill($('#levelGrid'), 1, LEVELS);
    fill($('#levelGrid2'), 2, EXPLORER);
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
      if (e && performance.now() - stepStart < stepDuration(e)) return; // still animating
      advance();
    }
    if (mode === 'done' && !pendingNext) { resetRun(); startRun(true); }
  };
  $('#speedBtn').onclick = () => {
    save.speed = ((save.speed || 0) + 1) % SPEEDS.length; persist();
    $('#speedBtn').textContent = SPEEDS[save.speed] + '×';
  };
  $('#speedBtn').textContent = SPEEDS[save.speed || 0] + '×';
  $('#clearBtn').onclick = () => {
    resetRun();
    for (const [p] of PROCS) program[p] = [];
    activeProc = 'main';
    saveProgram(); buildPrograms();
  };
  $('#diceBtn').onclick = () => {
    resetRun();
    previewSeed = newSeed();
    showGarden(previewSeed);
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
    const n = nextRef();
    if (n) loadLevel(n); else showLevels();
  };
  window.addEventListener('resize', () => { renderer.resize(); placeDots(); });
  if (renderer.resetView) {
    $('#viewBtn').classList.remove('hidden');
    $('#viewBtn').onclick = () => renderer.resetView();
  }

  loadLevel(ref);
  if (!localStorage.getItem(STORE + '.seenHelp')) {
    localStorage.setItem(STORE + '.seenHelp', '1');
    $('#helpSheet').classList.remove('hidden');
  }
  requestAnimationFrame(frame);
})();
