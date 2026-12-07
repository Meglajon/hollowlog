// Journey Through Hollow Log - puzzle doors. No hints, no skips.
window.HL = window.HL || {};
(() => {
  const HL = window.HL;
  const { VW, VH, OUT } = HL;
  const TAU = Math.PI * 2;

  function frame(c, x, y, w, h, flash) {
    c.fillStyle = 'rgba(15,10,6,0.78)'; c.fillRect(0, 0, VW, VH);
    HL.roundRect(c, x - 16, y - 16, w + 32, h + 32, 18);
    c.fillStyle = '#4d3625'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 4; c.stroke();
    HL.roundRect(c, x, y, w, h, 8);
    c.fillStyle = flash ? '#e5cbc0' : '#e5dec9'; c.fill();
    c.strokeStyle = '#a89575'; c.lineWidth = 2; c.stroke();
  }

  function leaveButton(c) {
    HL.roundRect(c, 18, 18, 112, 40, 10);
    c.fillStyle = '#694c35'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 3; c.stroke();
    HL.text(c, '← Leave', 74, 38, 18, '#f7f0de', 'center', null);
  }
  HL.hitLeave = p => p.x >= 18 && p.x <= 130 && p.y >= 18 && p.y <= 58;

  // ------------------------------------------------------------ maze
  function makeMaze(seed, n) {
    const rnd = HL.rng(seed);
    const open = new Uint8Array(n * n); // bits: 1 up, 2 right, 4 down, 8 left
    const seen = new Uint8Array(n * n);
    const D = [[0, -1, 1, 4], [1, 0, 2, 8], [0, 1, 4, 1], [-1, 0, 8, 2]];
    // "growing tree": mostly carry on from the newest cell (long winding corridors),
    // sometimes branch off from any open cell (side passages and dead ends)
    const live = [0]; seen[0] = 1;
    while (live.length) {
      const k = rnd() < 0.75 ? live.length - 1 : Math.floor(rnd() * live.length);
      const c = live[k], cx = c % n, cy = (c / n) | 0;
      const opts = D.filter(d => { const x = cx + d[0], y = cy + d[1]; return x >= 0 && y >= 0 && x < n && y < n && !seen[y * n + x]; });
      if (!opts.length) { live.splice(k, 1); continue; }
      const d = opts[Math.floor(rnd() * opts.length)];
      const ni = (cy + d[1]) * n + cx + d[0];
      open[c] |= d[2]; open[ni] |= d[3]; seen[ni] = 1; live.push(ni);
    }
    // the goal is the edge cell furthest along the paths from the start, so the route is always long
    const dist = new Int32Array(n * n).fill(-1); dist[0] = 0;
    const q = [0];
    for (let i = 0; i < q.length; i++) {
      const c = q[i], cx = c % n, cy = (c / n) | 0;
      for (const d of D) if (open[c] & d[2]) { const ni = (cy + d[1]) * n + cx + d[0]; if (dist[ni] < 0) { dist[ni] = dist[c] + 1; q.push(ni); } }
    }
    let best = n * n - 1;
    for (let i = 0; i < n * n; i++) {
      const x = i % n, y = (i / n) | 0;
      if ((x === n - 1 || y === n - 1) && dist[i] > dist[best]) best = i;
    }
    let deadEnds = 0;
    for (const o of open) if (o === 1 || o === 2 || o === 4 || o === 8) deadEnds++;
    return { open, goal: { x: best % n, y: (best / n) | 0 }, pathLen: dist[best], deadEnds };
  }

  HL.MazePuzzle = class {
    constructor(seed, n, opts = {}) {
      this.kind = 'maze';
      this.n = n;
      // fog: you only see the paths you have explored, plus a little way around you
      this.fog = !!opts.fog;
      this.seen = new Uint8Array(n * n);
      // try a batch of mazes from this door's seed and keep the hardest: a long route AND lots of dead ends
      let best = null;
      for (let k = 0; k < 25; k++) {
        const m = makeMaze(seed + k * 7919, n);
        m.score = m.pathLen * m.deadEnds;
        if (!best || m.score > best.score) best = m;
      }
      this.open = best.open; this.goal = best.goal; this.pathLen = best.pathLen; this.deadEnds = best.deadEnds;
      this.cur = { x: 0, y: 0 };
      this.trail = [{ x: 0, y: 0 }];
      this.solved = false; this.doneT = 0;
      this.size = 440; this.px = (VW - this.size) / 2; this.py = (VH - this.size) / 2 + 22;
      this.cs = this.size / n; this.drag = false;
      this.reveal(0, 0);
    }
    reveal(cx, cy) {
      const n = this.n;
      for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 2; x <= cx + 2; x++)
        if (x >= 0 && y >= 0 && x < n && y < n && Math.abs(x - cx) + Math.abs(y - cy) <= 2) this.seen[y * n + x] = 1;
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
      this.reveal(nx, ny);
      HL.audio.sfx('tick');
      if (nx === this.goal.x && ny === this.goal.y) { this.solved = true; HL.audio.sfx('solve'); }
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
      HL.text(c, 'Puzzle door: find the way through', VW / 2, 30, 24, '#f0e2c4');
      HL.text(c, this.fog ? 'It is dark in here: the paths only show once you get close. Drag, or use the arrow keys'
        : 'Drag through the maze, or use the arrow keys', VW / 2, 58, 15, '#dacbae', 'center', null, 'normal');
      // trail
      c.strokeStyle = 'rgba(97,134,74,0.7)'; c.lineWidth = cs * 0.28; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath();
      this.trail.forEach((q, i) => { const x = px + (q.x + 0.5) * cs, y = py + (q.y + 0.5) * cs; i ? c.lineTo(x, y) : c.moveTo(x, y); });
      c.stroke();
      // walls
      c.strokeStyle = '#3f2c1d'; c.lineWidth = 3.5; c.lineCap = 'round';
      c.beginPath();
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const o = this.open[y * n + x], X = px + x * cs, Y = py + y * cs;
        if (!(o & 1)) { c.moveTo(X, Y); c.lineTo(X + cs, Y); }
        if (!(o & 8)) { c.moveTo(X, Y); c.lineTo(X, Y + cs); }
        if (x === n - 1 && !(o & 2)) { c.moveTo(X + cs, Y); c.lineTo(X + cs, Y + cs); }
        if (y === n - 1 && !(o & 4)) { c.moveTo(X, Y + cs); c.lineTo(X + cs, Y + cs); }
      }
      c.stroke();
      // fog over the cells you have not seen yet (all of it lifts once you are through)
      if (this.fog && !this.solved) {
        c.fillStyle = '#6b5a47';
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++)
          if (!this.seen[y * n + x]) c.fillRect(px + x * cs - 0.5, py + y * cs - 0.5, cs + 1, cs + 1);
      }
      // the goal always shows, so you know which way to head
      HL.drawBerry(c, px + (this.goal.x + 0.5) * cs, py + (this.goal.y + 0.5) * cs, t, true);
      HL.drawWoodlouse(c, { x: px + (this.cur.x + 0.5) * cs, y: py + (this.cur.y + 0.5) * cs, mode: 'ball', roll: t * 0.05, scale: cs / 28 });
      if (this.solved) HL.text(c, 'The door creaks open!', VW / 2, VH - 22, 24, '#c8e0ac');
      leaveButton(c);
    }
  };

  // ------------------------------------------------------------ colour links
  // Pairs of coloured dots on a grid. Draw a line from each dot to its twin; lines can't cross,
  // and every square has to be used. Puzzles are made by first cutting the whole grid into
  // winding paths (so there is always an answer), then showing only the two ends of each path.
  const LINK_COLOURS = ['#c46a5c', '#5f87b0', '#d4b456', '#6d9a57', '#8f6fa8', '#d08a4f', '#4f9a97', '#d38aa6', '#8b6a4c', '#7f8a96'];

  function makeLinks(seed, n, kmin, kmax) {
    const rnd = HL.rng(seed);
    const nb = c => { const x = c % n, y = (c / n) | 0, o = []; if (y > 0) o.push(c - n); if (x < n - 1) o.push(c + 1); if (y < n - 1) o.push(c + n); if (x > 0) o.push(c - 1); return o; };
    const adj = (a, b) => nb(a).includes(b);
    for (let attempt = 0; attempt < 3000; attempt++) {
      const owner = new Int16Array(n * n).fill(-1);
      let paths = [];
      const order = [...Array(n * n).keys()];
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      const want = (n * n) / ((kmin + kmax) / 2);
      for (const s of order) {
        if (owner[s] >= 0) continue;
        const id = paths.length, path = [s]; owner[s] = id;
        const len = Math.max(3, Math.round(want * (0.6 + 0.8 * rnd())));
        while (path.length < len) {
          const free = nb(path[path.length - 1]).filter(c => owner[c] < 0);
          if (!free.length) break;
          // hug the walls and other paths (fewest free neighbours first), so no little holes are left behind
          free.sort((a, b) => nb(a).filter(c => owner[c] < 0).length - nb(b).filter(c => owner[c] < 0).length || rnd() - 0.5);
          const c = free[0]; owner[c] = id; path.push(c);
        }
        paths.push(path);
      }
      // join short scraps onto a neighbouring path's end
      for (let changed = true; changed;) {
        changed = false;
        for (let i = 0; i < paths.length && !changed; i++) {
          const p = paths[i]; if (p.length >= 3) continue;
          for (let j = 0; j < paths.length && !changed; j++) {
            if (i === j) continue;
            const q = paths[j];
            const pe = [p[0], p[p.length - 1]], qe = [q[0], q[q.length - 1]];
            for (let a = 0; a < 2 && !changed; a++) for (let b = 0; b < 2 && !changed; b++) {
              if (!adj(pe[a], qe[b])) continue;
              const P = a === 0 ? p.slice().reverse() : p.slice(); // P ends at the touching end
              const Q = b === 0 ? q.slice() : q.slice().reverse(); // Q starts at the touching end
              paths[j] = [...P, ...Q]; paths.splice(i, 1); changed = true;
            }
          }
        }
      }
      if (paths.length < kmin || paths.length > kmax) continue;
      // no scraps, and no pair whose dots sit right next to each other (too easy)
      if (paths.some(p => p.length < 3 || adj(p[0], p[p.length - 1]))) continue;
      return paths;
    }
    return null;
  }

  HL.LinkPuzzle = class {
    constructor(seed, n = 6) {
      this.kind = 'link';
      this.n = n;
      const k = Math.min(LINK_COLOURS.length, n - 1);
      let sol = null;
      for (let s = 0; !sol; s++) sol = makeLinks(seed + s * 104729, n, Math.max(3, k - 1), k);
      this.k = sol.length;
      this.endAt = new Int16Array(n * n).fill(-1);
      sol.forEach((p, c) => { this.endAt[p[0]] = c; this.endAt[p[p.length - 1]] = c; });
      this.sol = sol; // kept for testing only; never shown
      this.paths = sol.map(() => []);
      this.active = -1;
      this.solved = false; this.doneT = 0;
      this.size = 400; this.px = (VW - this.size) / 2; this.py = (VH - this.size) / 2 + 22;
      this.cs = this.size / n;
    }
    cellAt(p) {
      const x = Math.floor((p.x - this.px) / this.cs), y = Math.floor((p.y - this.py) / this.cs);
      return x >= 0 && y >= 0 && x < this.n && y < this.n ? y * this.n + x : -1;
    }
    complete(c) { const p = this.paths[c]; return p.length > 1 && this.endAt[p[p.length - 1]] === c; }
    filled() { let f = 0; for (const p of this.paths) f += p.length; return f; }
    pointerDown(pt) {
      if (this.solved) return;
      const cell = this.cellAt(pt);
      if (cell < 0) return;
      if (this.endAt[cell] >= 0) { this.active = this.endAt[cell]; this.paths[this.active] = [cell]; HL.audio.sfx('tick'); return; }
      for (let c = 0; c < this.k; c++) {
        const i = this.paths[c].indexOf(cell);
        if (i >= 0) { this.paths[c].length = i + 1; this.active = c; return; }
      }
    }
    pointerMove(pt) {
      if (this.active < 0 || this.solved) return;
      const n = this.n, target = this.cellAt(pt);
      if (target < 0) return;
      const path = this.paths[this.active];
      // walk one square at a time towards the pointer, so fast drags don't skip squares
      for (let guard = 0; guard < n * 2; guard++) {
        const cur = path[path.length - 1];
        if (cur === target) break;
        const dx = target % n - cur % n, dy = ((target / n) | 0) - ((cur / n) | 0);
        const next = Math.abs(dx) >= Math.abs(dy) ? cur + Math.sign(dx) : cur + Math.sign(dy) * n;
        if (!this.enter(next)) break;
      }
    }
    enter(cell) {
      const c = this.active, path = this.paths[c];
      const back = path.indexOf(cell);
      if (back >= 0) { path.length = back + 1; return true; } // went back over your own line
      if (this.complete(c)) return false;
      const e = this.endAt[cell];
      if (e >= 0 && e !== c) return false; // another colour's dot
      for (let o = 0; o < this.k; o++) {
        if (o === c) continue;
        const j = this.paths[o].indexOf(cell);
        if (j >= 0) this.paths[o].length = j; // cut through another line: it snaps back to here
      }
      path.push(cell);
      if (e === c) { HL.audio.sfx('berry'); this.active = -1; this.check(); }
      else HL.audio.sfx('tick');
      return true;
    }
    pointerUp() { this.active = -1; this.check(); }
    check() {
      if (this.solved) return;
      if (this.paths.every((_, c) => this.complete(c)) && this.filled() === this.n * this.n) { this.solved = true; HL.audio.sfx('solve'); }
    }
    onKey() {}
    update() { if (this.solved) this.doneT++; }
    draw(c, t) {
      const { px, py, size, cs, n } = this;
      frame(c, px, py, size, size, false);
      HL.text(c, 'Puzzle door: join the colours', VW / 2, 30, 24, '#f0e2c4');
      HL.text(c, 'Drag a line from each dot to its twin. Lines can\'t cross, and every square must be used.', VW / 2, 58, 15, '#dacbae', 'center', null, 'normal');
      // grid
      c.strokeStyle = 'rgba(120,98,70,0.35)'; c.lineWidth = 1.5; c.beginPath();
      for (let i = 1; i < n; i++) { c.moveTo(px + i * cs, py + 4); c.lineTo(px + i * cs, py + size - 4); c.moveTo(px + 4, py + i * cs); c.lineTo(px + size - 4, py + i * cs); }
      c.stroke();
      const ctr = i => [px + (i % n + 0.5) * cs, py + (((i / n) | 0) + 0.5) * cs];
      // lines: a soft tint on each square, then a bold rounded line through the middle
      this.paths.forEach((p, k) => {
        if (!p.length) return;
        const col = LINK_COLOURS[k];
        c.globalAlpha = this.complete(k) ? 0.32 : 0.18; c.fillStyle = col;
        for (const i of p) HL.roundRect(c, px + (i % n) * cs + 3, py + ((i / n) | 0) * cs + 3, cs - 6, cs - 6, 8), c.fill();
        c.globalAlpha = 1;
        if (p.length > 1) {
          c.lineCap = 'round'; c.lineJoin = 'round';
          c.beginPath(); p.forEach((i, j) => { const [x, y] = ctr(i); j ? c.lineTo(x, y) : c.moveTo(x, y); });
          c.strokeStyle = OUT; c.lineWidth = cs * 0.34; c.stroke();
          c.strokeStyle = col; c.lineWidth = cs * 0.34 - 5; c.stroke();
        }
      });
      // the dots
      for (let i = 0; i < n * n; i++) {
        const k = this.endAt[i]; if (k < 0) continue;
        const [x, y] = ctr(i), r = cs * 0.3 * (this.complete(k) ? 1 + 0.06 * Math.sin(t * 0.15) : 1);
        c.fillStyle = LINK_COLOURS[k]; c.strokeStyle = OUT; c.lineWidth = 3;
        c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.arc(x - r * 0.35, y - r * 0.35, r * 0.25, 0, TAU); c.fill();
      }
      const joined = this.paths.filter((_, k) => this.complete(k)).length;
      if (this.solved) HL.text(c, 'Every colour is joined! The door swings open.', VW / 2, VH - 22, 24, '#c8e0ac');
      else HL.text(c, `Joined ${joined} of ${this.k}   ·   Squares used ${this.filled()} of ${n * n}`, VW / 2, VH - 22, 16, '#dacbae', 'center', null, 'normal');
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
    woodlouse: { outline: woodlouseOutline, fill: 'rgba(136,145,154,A)', label: 'A woodlouse!' },
    leaf: { outline: leafOutline, fill: 'rgba(109,145,81,A)', label: 'A bramble leaf!' },
    mushroom: { outline: mushroomOutline, fill: 'rgba(185,120,99,A)', label: 'A toadstool!' },
    acorn: { outline: acornOutline, fill: 'rgba(156,119,83,A)', label: 'An acorn!' },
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
    constructor(seed, shape = 'woodlouse', count = 24, decoys = 12, opts = {}) {
      this.kind = 'dots';
      // counting rule: in 1s, 2s, 3s... and optionally backwards
      this.stepBy = opts.step || 1; this.down = !!opts.down;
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
        p.label = String(this.value(i));
        const off = 10 + 3 * p.label.length; // longer numbers sit a little further out
        p.lx = p.x + nx * off; p.ly = p.y + ny * off;
      });
      const rnd = HL.rng(seed);
      this.decoys = [];
      for (let tries = 0; this.decoys.length < decoys && tries < 6000; tries++) {
        const q = { x: this.px + 30 + rnd() * (this.w - 60), y: this.py + 30 + rnd() * (this.h - 60) };
        // keep clear of every dot, and keep this decoy's number clear of every other number
        const qlx = q.x + 12, qly = q.y - 11;
        if ([...this.pts, ...this.decoys].every(o => Math.hypot(o.x - q.x, o.y - q.y) > 30)
          && this.pts.every(o => Math.hypot(o.lx - qlx, o.ly - qly) > 26 && Math.hypot(o.x - qlx, o.y - qly) > 16)
          && this.decoys.every(o => Math.hypot(o.x + 12 - qlx, o.y - 11 - qly) > 26)) this.decoys.push(q);
      }
      // when counting in 2s or more, the decoys carry numbers too: numbers just off the count
      // (7 among the 2s, 14 among the 3s), so you have to know the next number, not just spot a label
      if (this.stepBy > 1) for (const q of this.decoys) {
        const v = this.value(Math.floor(rnd() * N));
        const k = 1 + Math.floor(rnd() * (this.stepBy - 1));
        q.label = String(Math.max(1, rnd() < 0.5 ? v - k : v + k));
      }
    }
    value(i) { return (this.down ? this.pts.length - i : i + 1) * this.stepBy; }
    rule() {
      const k = this.stepBy, N = this.pts.length;
      if (this.down) return k === 1 ? `Count backwards from ${N} down to 1.` : `Count backwards in ${k}s, from ${N * k} down to ${k}.`;
      return k === 1 ? `Tap the dots from 1 to ${N}.` : `Count in ${k}s: ${k}, ${2 * k}, ${3 * k}… up to ${N * k}.`;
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
      c.strokeStyle = '#3f2c1d'; c.lineWidth = 3; c.lineCap = 'round';
      if (this.shape === 'woodlouse') {
        const a0 = m(0.45, 0.01), a1 = m(0.62, -0.16), a2 = m(0.5, 0.04), a3 = m(0.66, -0.04);
        c.beginPath(); c.moveTo(a0.x, a0.y); c.quadraticCurveTo(a0.x + 30 * s, a1.y + 10 * s, a1.x, a1.y);
        c.moveTo(a2.x, a2.y); c.quadraticCurveTo(a2.x + 30 * s, a3.y, a3.x, a3.y); c.stroke();
        const e = m(0.46, 0.05);
        c.fillStyle = '#ffffff'; c.beginPath(); c.arc(e.x, e.y, 6, 0, TAU); c.fill(); c.stroke();
        c.fillStyle = '#17181a'; c.beginPath(); c.arc(e.x + 2, e.y, 3, 0, TAU); c.fill();
      } else if (this.shape === 'leaf') {
        const a = m(0.02, 0.48), b = m(0, -0.36);
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y);
        for (let k = 0; k < 4; k++) {
          const y = 0.22 - k * 0.15, o = m(0, y), l = m(-0.18, y - 0.1), r = m(0.18, y - 0.1);
          c.moveTo(o.x, o.y); c.lineTo(l.x, l.y); c.moveTo(o.x, o.y); c.lineTo(r.x, r.y);
        }
        c.stroke();
      } else if (this.shape === 'mushroom') {
        c.fillStyle = '#f7f0de';
        for (const [x, y, r] of [[-0.22, -0.08, 0.05], [0.05, -0.18, 0.06], [0.25, -0.05, 0.04], [-0.05, -0.02, 0.035]]) {
          const q = m(x, y); c.beginPath(); c.arc(q.x, q.y, r * this.sc, 0, TAU); c.fill();
        }
      } else if (this.shape === 'acorn') {
        c.lineWidth = 2;
        for (let k = -3; k <= 3; k++) { const a = m(k * 0.09, -0.24), b = m(k * 0.09 + 0.05, -0.04); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
        // the little stalk on top
        const s0 = m(0, -0.27), s1 = m(0.04, -0.4);
        c.lineWidth = 7; c.strokeStyle = '#3f2c1d'; c.beginPath(); c.moveTo(s0.x, s0.y); c.lineTo(s1.x, s1.y); c.stroke();
        c.lineWidth = 4; c.strokeStyle = '#775a3f'; c.beginPath(); c.moveTo(s0.x, s0.y); c.lineTo(s1.x, s1.y); c.stroke();
      }
    }
    draw(c, t) {
      frame(c, this.px, this.py, this.w, this.h, this.flash > 0);
      HL.text(c, 'Puzzle door: join the dots in order', VW / 2, 30, 24, '#f0e2c4');
      HL.text(c, `${this.rule()} A wrong dot snaps the thread.`, VW / 2, 58, 15, '#dacbae', 'center', null, 'normal');
      const P = this.pts;
      if (this.solved) {
        c.beginPath(); P.forEach((q, i) => i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)); c.closePath();
        const a = Math.min(1, this.doneT / 30);
        c.fillStyle = SHAPES[this.shape].fill.replace('A', a); c.fill();
        c.globalAlpha = a; this.decorate(c); c.globalAlpha = 1;
      }
      if (this.next > 1 || this.solved) {
        c.strokeStyle = '#3f2c1d'; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath();
        const upto = this.solved ? P.length : this.next;
        for (let i = 0; i < upto; i++) i ? c.lineTo(P[i].x, P[i].y) : c.moveTo(P[i].x, P[i].y);
        if (this.solved) c.closePath();
        c.stroke();
      }
      c.font = 'bold 12px "Trebuchet MS", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      if (!this.solved) for (const q of this.decoys) {
        c.fillStyle = '#261b13'; c.beginPath(); c.arc(q.x, q.y, 4.5, 0, TAU); c.fill();
        if (q.label) { c.fillStyle = '#5b412c'; c.fillText(q.label, q.x + 4 + 3.5 * q.label.length, q.y - 11); }
      }
      P.forEach((q, i) => {
        c.fillStyle = i < this.next ? '#61864a' : '#261b13';
        c.beginPath(); c.arc(q.x, q.y, i < this.next ? 5.5 : 4.5, 0, TAU); c.fill();
        c.fillStyle = '#5b412c'; c.fillText(q.label, q.lx, q.ly);
      });
      if (this.solved) HL.text(c, SHAPES[this.shape].label + ' The door swings open.', VW / 2, VH - 22, 24, '#c8e0ac');
      leaveButton(c);
    }
  };
})();
