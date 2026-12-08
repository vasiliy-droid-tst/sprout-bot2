// Sprout Bot — isometric canvas renderer.
(function (root) {
  'use strict';
  const TW = 64, TH = 32, HH = 18, BASE = 10; // tile width/height, step height, base thickness

  const iso = (x, y, h) => ({ x: (x - y) * TW / 2, y: (x + y) * TH / 2 - h * HH });

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * f))));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }

  const TOPS = ['#8fcf6b', '#9fd677', '#afdc84', '#bfe391', '#cfe99e', '#dcefb0'];

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.level = null;
    }

    setLevel(level) {
      this.level = level;
      // bounds of the whole board in iso space
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      level.heights.forEach((row, y) => row.forEach((h, x) => {
        if (h === null) return;
        const p = iso(x, y, h);
        minX = Math.min(minX, p.x - TW / 2); maxX = Math.max(maxX, p.x + TW / 2);
        minY = Math.min(minY, p.y - 60); // room for the bot
        maxY = Math.max(maxY, p.y + TH + h * HH + BASE);
      }));
      this.bounds = { minX, maxX, minY, maxY };
      this.resize();
    }

    resize() {
      const c = this.canvas, dpr = window.devicePixelRatio || 1;
      const w = c.clientWidth, h = c.clientHeight;
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      if (!this.bounds) return;
      const b = this.bounds, pad = 24, top = 26; // leave space for the hint text
      const bw = b.maxX - b.minX, bh = b.maxY - b.minY;
      this.scale = Math.min((w - pad * 2) / bw, (h - pad - top) / bh, 1.6);
      this.ox = (w - bw * this.scale) / 2 - b.minX * this.scale;
      this.oy = top + (h - top - pad - bh * this.scale) / 2 - b.minY * this.scale;
      this.dpr = dpr;
    }

    /** bot: {x, y, h, angle (radians, 0 = north), squash, splash} ; bloomed: Set of "x,y" ; time: ms */
    draw(bot, bloomed, time, revealed) {
      this.revealed = revealed || null;
      const { ctx, level } = this;
      if (!level) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.setTransform(this.dpr * this.scale, 0, 0, this.dpr * this.scale, this.dpr * this.ox, this.dpr * this.oy);

      const seeds = new Set(level.seeds.map(s => s.x + ',' + s.y));
      const items = [];
      level.heights.forEach((row, y) => row.forEach((h, x) => {
        if (h !== null) items.push({ order: x + y, sub: 0, draw: () => this.tile(x, y, h, seeds, bloomed, time) });
      }));
      items.push({ order: Math.max(Math.round(bot.fx + bot.fy), Math.round(bot.x + bot.y)), sub: 1,
        draw: () => this.bot(bot, time) });
      items.sort((a, b) => a.order - b.order || a.sub - b.sub);
      items.forEach(it => it.draw());
    }

    tile(x, y, h, seeds, bloomed, time) {
      if (this.revealed && !this.revealed.has(x + ',' + y)) {
        // fog: a pale flat tile that hides height and seeds
        const ctx = this.ctx, p = iso(x, y, 0);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + TW / 2, p.y + TH / 2); ctx.lineTo(p.x, p.y + TH); ctx.lineTo(p.x - TW / 2, p.y + TH / 2);
        ctx.closePath(); ctx.fillStyle = 'rgba(225,232,222,.95)'; ctx.fill();
        return;
      }
      const ctx = this.ctx, p = iso(x, y, h);
      const top = TOPS[Math.min(h, TOPS.length - 1)];
      const depth = h * HH + BASE;
      // left face
      ctx.beginPath();
      ctx.moveTo(p.x - TW / 2, p.y + TH / 2); ctx.lineTo(p.x, p.y + TH);
      ctx.lineTo(p.x, p.y + TH + depth); ctx.lineTo(p.x - TW / 2, p.y + TH / 2 + depth); ctx.closePath();
      ctx.fillStyle = '#a07a52'; ctx.fill();
      // right face
      ctx.beginPath();
      ctx.moveTo(p.x + TW / 2, p.y + TH / 2); ctx.lineTo(p.x, p.y + TH);
      ctx.lineTo(p.x, p.y + TH + depth); ctx.lineTo(p.x + TW / 2, p.y + TH / 2 + depth); ctx.closePath();
      ctx.fillStyle = '#86633f'; ctx.fill();
      // grass lip
      ctx.fillStyle = shade(top, 0.72);
      ctx.beginPath();
      ctx.moveTo(p.x - TW / 2, p.y + TH / 2); ctx.lineTo(p.x, p.y + TH); ctx.lineTo(p.x + TW / 2, p.y + TH / 2);
      ctx.lineTo(p.x + TW / 2, p.y + TH / 2 + 5); ctx.lineTo(p.x, p.y + TH + 5); ctx.lineTo(p.x - TW / 2, p.y + TH / 2 + 5);
      ctx.closePath(); ctx.fill();
      // top
      ctx.beginPath();
      ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + TW / 2, p.y + TH / 2); ctx.lineTo(p.x, p.y + TH); ctx.lineTo(p.x - TW / 2, p.y + TH / 2);
      ctx.closePath(); ctx.fillStyle = top; ctx.fill();
      ctx.strokeStyle = 'rgba(40,70,30,.18)'; ctx.lineWidth = 1; ctx.stroke();

      const k = x + ',' + y;
      if (seeds.has(k)) {
        const cx = p.x, cy = p.y + TH / 2;
        // soil patch
        ctx.beginPath(); ctx.ellipse(cx, cy, 17, 8.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = bloomed.has(k) ? '#6e4b2e' : '#8a5f3a'; ctx.fill();
        if (bloomed.has(k)) this.flower(cx, cy, time); else this.sprout(cx, cy, time);
      }
    }

    sprout(cx, cy, time) {
      const ctx = this.ctx, sway = Math.sin(time / 500 + cx) * 1.5;
      ctx.strokeStyle = '#3f8a35'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(cx, cy - 6, cx + sway, cy - 10); ctx.stroke();
      ctx.fillStyle = '#5cb84a';
      ctx.beginPath(); ctx.ellipse(cx + sway - 4, cy - 10, 4.5, 2.2, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + sway + 4, cy - 11, 4.5, 2.2, 0.5, 0, Math.PI * 2); ctx.fill();
    }

    flower(cx, cy, time) {
      const ctx = this.ctx, sway = Math.sin(time / 600 + cx) * 1.2;
      const fx = cx + sway, fy = cy - 22;
      ctx.strokeStyle = '#3f8a35'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(cx - 2, cy - 12, fx, fy); ctx.stroke();
      ctx.fillStyle = '#5cb84a';
      ctx.beginPath(); ctx.ellipse(cx - 5, cy - 8, 5, 2.4, -0.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff8fb1';
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3 + time / 3000;
        ctx.beginPath(); ctx.ellipse(fx + Math.cos(a) * 6, fy + Math.sin(a) * 4.2, 4.6, 3.4, a, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(fx, fy, 3.6, 0, Math.PI * 2); ctx.fill();
    }

    bot(b, time) {
      const ctx = this.ctx;
      const g = iso(b.x, b.y, b.h);
      const gx = g.x, gy = g.y + TH / 2;          // ground point (centre of tile top)
      const lift = b.lift || 0;
      // facing vector in screen space
      const vx = Math.sin(b.angle), vy = -Math.cos(b.angle);
      let sx = (vx - vy) * TW / 2, sy = (vx + vy) * TH / 2;
      const len = Math.hypot(sx, sy) || 1; sx /= len; sy /= len;
      const bob = Math.sin(time / 300) * 1.2;
      const cy = gy - 20 - lift + bob;            // body centre
      const facingViewer = sy > -0.15;

      // shadow
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      ctx.beginPath(); ctx.ellipse(gx, gy + (b.groundDrop || 0), 15 - Math.min(lift, 30) / 6, 7, 0, 0, Math.PI * 2); ctx.fill();

      const drawSpout = () => {
        ctx.strokeStyle = '#e07b39'; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(gx + sx * 8, cy + 3 + sy * 5); ctx.lineTo(gx + sx * 22, cy - 4 + sy * 11); ctx.stroke();
        ctx.fillStyle = '#c96526';
        ctx.beginPath(); ctx.arc(gx + sx * 23, cy - 5 + sy * 11.5, 3.5, 0, Math.PI * 2); ctx.fill();
      };
      if (!facingViewer) drawSpout();

      // wheels
      ctx.fillStyle = '#3b4a52';
      ctx.beginPath(); ctx.ellipse(gx - 9, cy + 13, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(gx + 9, cy + 13, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
      // body: rounded pot shape
      const squash = b.squash || 0;
      ctx.save(); ctx.translate(gx, cy); ctx.scale(1 + squash, 1 - squash);
      const grad = ctx.createLinearGradient(-14, -14, 14, 14);
      grad.addColorStop(0, '#7fd3c4'); grad.addColorStop(1, '#3a9e8d');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-13, -10); ctx.lineTo(13, -10); ctx.quadraticCurveTo(15, 12, 9, 14);
      ctx.lineTo(-9, 14); ctx.quadraticCurveTo(-15, 12, -13, -10); ctx.closePath(); ctx.fill();
      // rim
      ctx.fillStyle = '#2f7f72';
      ctx.beginPath(); ctx.ellipse(0, -10, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5cbcad';
      ctx.beginPath(); ctx.ellipse(0, -10, 11, 3.5, 0, 0, Math.PI * 2); ctx.fill();
      // face
      if (facingViewer) {
        const ex = sx * 5;
        ctx.fillStyle = '#fffdf6';
        ctx.beginPath(); ctx.ellipse(ex, 2, 9, 6.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#23342a';
        const blink = (Math.floor(time / 2600) % 2 === 0 && time % 2600 < 120) ? 0.3 : 1;
        ctx.beginPath(); ctx.ellipse(ex - 3.5 + sx * 2, 2, 1.8, 2.4 * blink, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(ex + 3.5 + sx * 2, 2, 1.8, 2.4 * blink, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      // leaf antenna
      ctx.strokeStyle = '#3f8a35'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(gx, cy - 13); ctx.quadraticCurveTo(gx + 1, cy - 22, gx + 3, cy - 26); ctx.stroke();
      ctx.fillStyle = '#5cb84a';
      ctx.beginPath(); ctx.ellipse(gx + 7, cy - 27, 6, 3, -0.4 + Math.sin(time / 400) * 0.15, 0, Math.PI * 2); ctx.fill();

      if (facingViewer) drawSpout();

      // water drops
      if (b.splash > 0) {
        ctx.fillStyle = 'rgba(70,170,230,.85)';
        const t = 1 - b.splash;
        for (let i = 0; i < 5; i++) {
          const dx = gx + sx * 24 + (i - 2) * 3, dy = cy - 4 + sy * 12 + t * 26 + (i % 2) * 4;
          ctx.beginPath(); ctx.ellipse(dx, dy, 1.8, 2.8, 0, 0, Math.PI * 2); ctx.fill();
        }
      }
      if (b.puzzled > 0) {
        ctx.fillStyle = `rgba(35,52,42,${b.puzzled})`;
        ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('?', gx + 16, cy - 26);
      }
    }
  }

  root.Renderer = Renderer;
  root.isoHeight = HH;
})(this);
