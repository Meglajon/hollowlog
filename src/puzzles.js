// Journey Through Hollow Log - puzzle doors. No hints, no skips.
window.HL = window.HL || {};
(() => {
  const HL = window.HL;
  const { VW, VH, OUT } = HL;
  const TAU = Math.PI * 2;

  function frame(c, x, y, w, h, flash) {
    c.fillStyle = 'rgba(18,9,3,0.78)'; c.fillRect(0, 0, VW, VH);
    HL.roundRect(c, x - 16, y - 16, w + 32, h + 32, 18);
    c.fillStyle = '#5a3418'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 4; c.stroke();
    HL.roundRect(c, x, y, w, h, 8);
    c.fillStyle = flash ? '#f1c6b4' : '#efe2bf'; c.fill();
    c.strokeStyle = '#b99a64'; c.lineWidth = 2; c.stroke();
  }

  function leaveButton(c) {
    HL.roundRect(c, 18, 18, 112, 40, 10);
    c.fillStyle = '#7a4a24'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 3; c.stroke();
    HL.text(c, '← Leave', 74, 38, 18, '#fff3d6', 'center', null);
  }
  HL.hitLeave = p => p.x >= 18 && p.x <= 130 && p.y >= 18 && p.y <= 58;

  // ------------------------------------------------------------ maze
  HL.MazePuzzle = class {
    constructor(seed, n) {
      this.kind = 'maze';
      this.n = n;
      const rnd = HL.rng(seed);
      const open = this.open = new Uint8Array(n * n); // bits: 1 up, 2 right, 4 down, 8 left
      const seen = new Uint8Array(n * n);
      const D = [[0, -1, 1, 4], [1, 0, 2, 8], [0, 1, 4, 1], [-1, 0, 8, 2]];
      const stack = [0]; seen[0] = 1;
      while (stack.length) {
        const c = stack[stack.length - 1], cx = c % n, cy = (c / n) | 0;
        const opts = D.filter(d => { const x = cx + d[0], y = cy + d[1]; return x >= 0 && y >= 0 && x < n && y < n && !seen[y * n + x]; });
        if (!opts.length) { stack.pop(); continue; }
        const d = opts[Math.floor(rnd() * opts.length)];
        const ni = (cy + d[1]) * n + cx + d[0];
        open[c] |= d[2]; open[ni] |= d[3]; seen[ni] = 1; stack.push(ni);
      }
      this.cur = { x: 0, y: 0 };
      this.trail = [{ x: 0, y: 0 }];
      this.solved = false; this.doneT = 0;
      this.size = 430; this.px = (VW - this.size) / 2; this.py = (VH - this.size) / 2 + 22;
      this.cs = this.size / n; this.drag = false;
    }
    step(dx, dy) {
      if (this.solved) return false;
      const n = this.n, c = this.cur;
      const bit = dy < 0 ? 1 : dx > 0 ? 2 : dy > 0 ? 4 : 8;
      if (!(this.open[c.y * n + c.x] & bit)) return false;
      const nx = c.x + dx, ny = c.y + dy;
      const tr = this.trail, prev = tr[tr.length - 2];
      if (prev && prev.x === nx && prev.y === ny) tr.pop(); else tr.push({ x: nx, y: ny });
      this.cur = { x: nx, y: ny };
      HL.audio.sfx('tick');
      if (nx === n - 1 && ny === n - 1) { this.solved = true; HL.audio.sfx('solve'); }
      return true;
    }
    onKey(code) {
      const m = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }[code];
      if (m) this.step(m[0], m[1]);
    }
    follow(p) {
      const n = this.n;
      const tx = Math.max(0, Math.min(n - 1, Math.floor((p.x - this.px) / this.cs)));
      const ty = Math.max(0, Math.min(n - 1, Math.floor((p.y - this.py) / this.cs)));
      for (let i = 0; i < n * 4; i++) {
        const dx = tx - this.cur.x, dy = ty - this.cur.y;
        if (!dx && !dy) break;
        const tries = Math.abs(dx) >= Math.abs(dy) ? [[Math.sign(dx), 0], [0, Math.sign(dy)]] : [[0, Math.sign(dy)], [Math.sign(dx), 0]];
        let moved = false;
        for (const [a, b] of tries) if ((a || b) && this.step(a, b)) { moved = true; break; }
        if (!moved) break;
      }
    }
    pointerDown(p) {
      if (p.x >= this.px - 20 && p.x <= this.px + this.size + 20 && p.y >= this.py - 20 && p.y <= this.py + this.size + 20) { this.drag = true; this.follow(p); }
    }
    pointerMove(p) { if (this.drag) this.follow(p); }
    pointerUp() { this.drag = false; }
    update() { if (this.solved) this.doneT++; }
    draw(c, t) {
      const { px, py, size, cs, n } = this;
      frame(c, px, py, size, size, false);
      HL.text(c, 'Puzzle door: find the way through', VW / 2, 30, 24, '#ffe7b5');
      HL.text(c, 'Drag through the maze, or use the arrow keys', VW / 2, 58, 15, '#e8cfa0', 'center', null, 'normal');
      // goal
      const gx = px + (n - 0.5) * cs, gy = py + (n - 0.5) * cs;
      HL.drawBerry(c, gx, gy, t, true);
      // trail
      c.strokeStyle = 'rgba(93,154,54,0.7)'; c.lineWidth = cs * 0.28; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath();
      this.trail.forEach((q, i) => { const x = px + (q.x + 0.5) * cs, y = py + (q.y + 0.5) * cs; i ? c.lineTo(x, y) : c.moveTo(x, y); });
      c.stroke();
      // walls
      c.strokeStyle = '#4a2a12'; c.lineWidth = 3.5; c.lineCap = 'round';
      c.beginPath();
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const o = this.open[y * n + x], X = px + x * cs, Y = py + y * cs;
        if (!(o & 1)) { c.moveTo(X, Y); c.lineTo(X + cs, Y); }
        if (!(o & 8)) { c.moveTo(X, Y); c.lineTo(X, Y + cs); }
        if (x === n - 1 && !(o & 2)) { c.moveTo(X + cs, Y); c.lineTo(X + cs, Y + cs); }
        if (y === n - 1 && !(o & 4)) { c.moveTo(X, Y + cs); c.lineTo(X + cs, Y + cs); }
      }
      c.stroke();
      HL.drawWoodlouse(c, { x: px + (this.cur.x + 0.5) * cs, y: py + (this.cur.y + 0.5) * cs, mode: 'ball', roll: t * 0.05, scale: cs / 28 });
      if (this.solved) HL.text(c, 'The door creaks open!', VW / 2, VH - 22, 24, '#c9f29a');
      leaveButton(c);
    }
  };

  // ------------------------------------------------------------ join the dots
  function woodlouseOutline() {
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      let y = 0.12 - 0.44 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.03)), 0.8);
      if (i % 2) y -= 0.035;
      pts.push([-0.44 + 0.82 * t, y]);
    }
    pts.push([0.44, 0.0], [0.51, 0.06], [0.46, 0.13]);
    for (let j = 0; j < 8; j++) pts.push([0.36 - j * 0.1, j % 2 ? 0.2 : 0.13]);
    return pts;
  }


  // ------------------------------------------------------------ join-the-dots pictures (outlines in rough -0.5..0.5 space)
  function leafOutline() {
    const right = [], left = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const x = 0.3 * Math.pow(Math.sin(Math.PI * t), 0.9) * (1 + 0.1 * Math.sin(12 * Math.PI * t));
      right.push([x, -0.42 + 0.78 * t]);
      left.push([-x, -0.42 + 0.78 * t]);
    }
    // the stem is drawn afterwards, so the dot numbers never bunch up on it
    return [...right, ...left.reverse().slice(1, -1)];
  }
  function mushroomOutline() {
    const pts = [];
    for (let i = 0; i <= 30; i++) { const a = Math.PI + Math.PI * i / 30; pts.push([0.45 * Math.cos(a), 0.05 + 0.33 * Math.sin(a)]); }
    pts.push([0.3, 0.07], [0.13, 0.07], [0.14, 0.24], [0.15, 0.4], [0, 0.42], [-0.15, 0.4], [-0.14, 0.24], [-0.13, 0.07], [-0.3, 0.07]);
    return pts;
  }
  function acornOutline() {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, x = -0.36 + 0.72 * t;
      let y = -0.04 - 0.22 * Math.sqrt(Math.max(0, 1 - Math.pow(x / 0.36, 2)));
      if (i % 2) y -= 0.025;
      pts.push([x, y]);
    }
    for (let i = 0; i <= 20; i++) {
      const b = Math.PI * i / 20;
      const y = 0.0 + 0.38 * Math.sin(b);
      pts.push([0.3 * Math.cos(b) * (1 - 0.35 * Math.pow(Math.sin(b), 6)), y + (i === 10 ? 0.06 : 0)]);
    }
    return pts;
  }

  const SHAPES = {
    woodlouse: { outline: woodlouseOutline, fill: 'rgba(130,145,160,A)', label: 'A woodlouse!' },
    leaf: { outline: leafOutline, fill: 'rgba(106,166,60,A)', label: 'A bramble leaf!' },
    mushroom: { outline: mushroomOutline, fill: 'rgba(214,106,70,A)', label: 'A toadstool!' },
    acorn: { outline: acornOutline, fill: 'rgba(181,118,58,A)', label: 'An acorn!' },
  };

  // spread n dots evenly around a closed outline
  function resample(poly, n) {
    if (poly.length === n) return poly.slice();
    const seg = poly.map((p, i) => { const q = poly[(i + 1) % poly.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); });
    const total = seg.reduce((a, b) => a + b, 0);
    const out = [];
    let i = 0, acc = 0;
    for (let k = 0; k < n; k++) {
      const d = k * total / n;
      while (acc + seg[i] < d) { acc += seg[i]; i++; }
      const t = seg[i] ? (d - acc) / seg[i] : 0, p = poly[i], q = poly[(i + 1) % poly.length];
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
    return out;
  }

  HL.DotsPuzzle = class {
    constructor(seed, shape = 'woodlouse', count = 24, decoys = 12) {
      this.kind = 'dots';
      this.shape = SHAPES[shape] ? shape : 'woodlouse';
      const S = SHAPES[this.shape];
      this.w = 600; this.h = 400; this.px = (VW - this.w) / 2; this.py = (VH - this.h) / 2 + 22;
      const base = S.outline();
      // fit the picture inside the panel, leaving room for the numbers
      const xs = base.map(p => p[0]), ys = base.map(p => p[1]);
      const bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys);
      const sc = Math.min((this.w - 110) / bw, (this.h - 90) / bh);
      const ox = this.px + this.w / 2 - (Math.min(...xs) + bw / 2) * sc, oy = this.py + this.h / 2 - (Math.min(...ys) + bh / 2) * sc;
      this.map = (x, y) => ({ x: ox + x * sc, y: oy + y * sc });
      this.sc = sc;
      this.pts = resample(base, count).map(([x, y]) => this.map(x, y));
      const mx = this.pts.reduce((s, p) => s + p.x, 0) / this.pts.length, my = this.pts.reduce((s, p) => s + p.y, 0) / this.pts.length;
      // put each number just outside the line, along the outline's own outward direction,
      // so numbers on thin parts (brims, stems) sit side by side instead of piling up
      const P = this.pts, N = P.length;
      let area = 0;
      P.forEach((p, i) => { const q = P[(i + 1) % N]; area += p.x * q.y - q.x * p.y; });
      const side = area > 0 ? 1 : -1;
      P.forEach((p, i) => {
        const a = P[(i - 1 + N) % N], b = P[(i + 1) % N];
        let nx = b.y - a.y, ny = -(b.x - a.x);
        const d = Math.hypot(nx, ny) || 1; nx = nx / d * side; ny = ny / d * side;
        p.lx = p.x + nx * 14; p.ly = p.y + ny * 14;
      });
      const rnd = HL.rng(seed);
      this.decoys = [];
      for (let tries = 0; this.decoys.length < decoys && tries < 4000; tries++) {
        const q = { x: this.px + 30 + rnd() * (this.w - 60), y: this.py + 30 + rnd() * (this.h - 60) };
        if ([...this.pts, ...this.decoys].every(o => Math.hypot(o.x - q.x, o.y - q.y) > 34)) this.decoys.push(q);
      }
      this.next = 0; this.flash = 0; this.solved = false; this.doneT = 0;
    }
    pointerDown(p) {
      if (this.solved) return;
      let best = null, bd = 22;
      this.pts.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = i; } });
      this.decoys.forEach(q => { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = -1; } });
      if (best === null) return;
      if (best === this.next) {
        this.next++;
        if (this.next === this.pts.length) { this.solved = true; HL.audio.sfx('solve'); }
        else HL.audio.sfx('tick');
      } else if (best !== this.next - 1) {
        this.next = 0; this.flash = 24; HL.audio.sfx('snap');
      }
    }
    pointerMove() {}
    pointerUp() {}
    onKey() {}
    update() { if (this.flash > 0) this.flash--; if (this.solved) this.doneT++; }
    decorate(c) {
      const m = this.map, s = this.sc / 460;
      c.strokeStyle = '#4a2a12'; c.lineWidth = 3; c.lineCap = 'round';
      if (this.shape === 'woodlouse') {
        const a0 = m(0.45, 0.01), a1 = m(0.62, -0.16), a2 = m(0.5, 0.04), a3 = m(0.66, -0.04);
        c.beginPath(); c.moveTo(a0.x, a0.y); c.quadraticCurveTo(a0.x + 30 * s, a1.y + 10 * s, a1.x, a1.y);
        c.moveTo(a2.x, a2.y); c.quadraticCurveTo(a2.x + 30 * s, a3.y, a3.x, a3.y); c.stroke();
        const e = m(0.46, 0.05);
        c.fillStyle = '#fff'; c.beginPath(); c.arc(e.x, e.y, 6, 0, TAU); c.fill(); c.stroke();
        c.fillStyle = '#16181b'; c.beginPath(); c.arc(e.x + 2, e.y, 3, 0, TAU); c.fill();
      } else if (this.shape === 'leaf') {
        const a = m(0.02, 0.48), b = m(0, -0.36);
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y);
        for (let k = 0; k < 4; k++) {
          const y = 0.22 - k * 0.15, o = m(0, y), l = m(-0.18, y - 0.1), r = m(0.18, y - 0.1);
          c.moveTo(o.x, o.y); c.lineTo(l.x, l.y); c.moveTo(o.x, o.y); c.lineTo(r.x, r.y);
        }
        c.stroke();
      } else if (this.shape === 'mushroom') {
        c.fillStyle = '#fff4d6';
        for (const [x, y, r] of [[-0.22, -0.08, 0.05], [0.05, -0.18, 0.06], [0.25, -0.05, 0.04], [-0.05, -0.02, 0.035]]) {
          const q = m(x, y); c.beginPath(); c.arc(q.x, q.y, r * this.sc, 0, TAU); c.fill();
        }
      } else if (this.shape === 'acorn') {
        c.lineWidth = 2;
        for (let k = -3; k <= 3; k++) { const a = m(k * 0.09, -0.24), b = m(k * 0.09 + 0.05, -0.04); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
        // the little stalk on top
        const s0 = m(0, -0.27), s1 = m(0.04, -0.4);
        c.lineWidth = 7; c.strokeStyle = '#4a2a12'; c.beginPath(); c.moveTo(s0.x, s0.y); c.lineTo(s1.x, s1.y); c.stroke();
        c.lineWidth = 4; c.strokeStyle = '#8a5a2c'; c.beginPath(); c.moveTo(s0.x, s0.y); c.lineTo(s1.x, s1.y); c.stroke();
      }
    }
    draw(c, t) {
      frame(c, this.px, this.py, this.w, this.h, this.flash > 0);
      HL.text(c, 'Puzzle door: join the dots in order', VW / 2, 30, 24, '#ffe7b5');
      HL.text(c, `Tap the dots from 1 to ${this.pts.length}. A wrong dot snaps the thread.`, VW / 2, 58, 15, '#e8cfa0', 'center', null, 'normal');
      const P = this.pts;
      if (this.solved) {
        c.beginPath(); P.forEach((q, i) => i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)); c.closePath();
        const a = Math.min(1, this.doneT / 30);
        c.fillStyle = SHAPES[this.shape].fill.replace('A', a); c.fill();
        c.globalAlpha = a; this.decorate(c); c.globalAlpha = 1;
      }
      if (this.next > 1 || this.solved) {
        c.strokeStyle = '#4a2a12'; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath();
        const upto = this.solved ? P.length : this.next;
        for (let i = 0; i < upto; i++) i ? c.lineTo(P[i].x, P[i].y) : c.moveTo(P[i].x, P[i].y);
        if (this.solved) c.closePath();
        c.stroke();
      }
      c.font = 'bold 12px "Trebuchet MS", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      if (!this.solved) for (const q of this.decoys) { c.fillStyle = '#2d1a0c'; c.beginPath(); c.arc(q.x, q.y, 4.5, 0, TAU); c.fill(); }
      P.forEach((q, i) => {
        c.fillStyle = i < this.next ? '#5d9a36' : '#2d1a0c';
        c.beginPath(); c.arc(q.x, q.y, i < this.next ? 5.5 : 4.5, 0, TAU); c.fill();
        c.fillStyle = '#6b3f1c'; c.fillText(String(i + 1), q.lx, q.ly);
      });
      if (this.solved) HL.text(c, SHAPES[this.shape].label + ' The door swings open.', VW / 2, VH - 22, 24, '#c9f29a');
      leaveButton(c);
    }
  };
})();
