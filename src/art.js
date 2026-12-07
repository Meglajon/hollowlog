// Journey Through Hollow Log - all drawing is done in code: smooth cartoon shapes with bold outlines.
window.HL = window.HL || {};
(() => {
  const HL = window.HL;
  const TS = HL.TS = 32;
  HL.VW = 960; HL.VH = 540;
  const OUT = HL.OUT = '#1f1510';
  const TAU = Math.PI * 2;

  HL.rng = function (seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const hash = HL.hash = function (x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  HL.isSolid = c => c === '#' || c === 'M' || c === 'x' || c === 'D' || c === 'J' || c === 'L';

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  HL.roundRect = roundRect;

  HL.text = function (c, str, x, y, size, color, align = 'center', outline = OUT, weight = 'bold') {
    c.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
    c.textAlign = align; c.textBaseline = 'middle';
    if (outline) { c.lineJoin = 'round'; c.lineWidth = Math.max(3, size / 6); c.strokeStyle = outline; c.strokeText(str, x, y); }
    c.fillStyle = color; c.fillText(str, x, y);
  };

  // ---------------------------------------------------------------- tiles
  function tileAt(L, x, y) {
    if (x < 0 || y < 0 || x >= L.w || y >= L.h) return '#';
    return L.grid[y][x];
  }
  const open = c => !HL.isSolid(c);

  // ---- rounded blocks: square sides where blocks join, rounded corners where they stick out
  const R = 11, LW = 4;
  function exposure(L, x, y) {
    const up = open(tileAt(L, x, y - 1)), dn = open(tileAt(L, x, y + 1));
    const lf = open(tileAt(L, x - 1, y)), rt = open(tileAt(L, x + 1, y));
    return { up, dn, lf, rt, tl: up && lf, tr: up && rt, bl: dn && lf, br: dn && rt };
  }
  function blockPath(c, px, py, e, inset) {
    const l = px + (e.lf ? inset : 0), r = px + TS - (e.rt ? inset : 0);
    const t = py + (e.up ? inset : 0), b = py + TS - (e.dn ? inset : 0);
    const k = on => on ? Math.max(0, R - inset) : 0;
    const tl = k(e.tl), tr = k(e.tr), br = k(e.br), bl = k(e.bl);
    c.beginPath();
    c.moveTo(l + tl, t);
    c.lineTo(r - tr, t); if (tr) c.arc(r - tr, t + tr, tr, -Math.PI / 2, 0);
    c.lineTo(r, b - br); if (br) c.arc(r - br, b - br, br, 0, Math.PI / 2);
    c.lineTo(l + bl, b); if (bl) c.arc(l + bl, b - bl, bl, Math.PI / 2, Math.PI);
    c.lineTo(l, t + tl); if (tl) c.arc(l + tl, t + tl, tl, Math.PI, Math.PI * 1.5);
    c.closePath();
  }
  // draws the outline shape, then clips to the inside so the caller can paint the body
  function beginBlock(c, px, py, e) {
    blockPath(c, px, py, e, 0); c.fillStyle = OUT; c.fill();
    c.save(); blockPath(c, px, py, e, LW); c.clip();
  }
  // smooth the inside corner where two blocks meet at a right angle
  function fillets(c, L, x, y) {
    const px = x * TS, py = y * TS, f = 9;
    const solidBlock = (tx, ty) => { const t = tileAt(L, tx, ty); return t === '#' || t === 'M'; };
    c.fillStyle = OUT;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      if (!solidBlock(x + sx, y) || !solidBlock(x, y + sy)) continue;
      const cx = px + (sx > 0 ? TS : 0), cy = py + (sy > 0 ? TS : 0);
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx - sx * f, cy);
      c.arcTo(cx, cy, cx, cy - sy * f, f); c.closePath(); c.fill();
    }
  }

  function woodTile(c, L, x, y) {
    const px = x * TS, py = y * TS, h = hash(x, y);
    const e = exposure(L, x, y);
    beginBlock(c, px, py, e);
    c.fillStyle = h < 0.5 ? '#604533' : '#684c3a';
    c.fillRect(px, py, TS, TS);
    if (!e.up && !e.dn && !e.lf && !e.rt) { c.fillStyle = 'rgba(16,9,6,0.18)'; c.fillRect(px, py, TS, TS); }
    c.strokeStyle = 'rgba(30,19,13,0.22)'; c.lineWidth = 1.5; c.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      c.beginPath();
      for (let i = 0; i <= 8; i++) {
        const xx = px + i * 4, yy = py + 5 + k * 11 + Math.sin(xx / 19 + k * 1.7 + y) * 2.2;
        i ? c.lineTo(xx, yy) : c.moveTo(xx, yy);
      }
      c.stroke();
    }
    if (h > 0.93) {
      c.fillStyle = '#432e21'; c.beginPath(); c.ellipse(px + 16, py + 16, 6, 4, 0, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(30,19,13,0.45)'; c.beginPath(); c.ellipse(px + 16, py + 16, 9, 6, 0, 0, TAU); c.stroke();
    }
    // soft light along exposed tops
    if (e.up) { c.fillStyle = 'rgba(193,161,131,0.45)'; c.fillRect(px, py + LW, TS, 3); }
    c.restore();
    if (open(tileAt(L, x, y - 1)) && tileAt(L, x, y - 1) !== '~' && hash(x, y + 99) > 0.5) {
      // little moss tufts on exposed tops: the bramble-hedge green peeking in
      for (let k = 0; k < 3; k++) {
        if ((k === 0 && e.tl) || (k === 2 && e.tr)) continue; // keep tufts off the rounded corners
        const bx = px + 6 + k * 10 + hash(x + k, y) * 3, r = 3.5 + hash(x, y + k) * 2.5;
        c.fillStyle = k % 2 ? '#61864a' : '#517441';
        c.beginPath(); c.arc(bx, py + 3, r, Math.PI, 0); c.fill();
        c.strokeStyle = OUT; c.lineWidth = 1.5; c.stroke();
      }
    }
    if (tileAt(L, x, y - 1) === ' ' && tileAt(L, x, y - 2) === ' ') {
      const d = hash(x * 3 + 11, y * 5 + 7);
      c.strokeStyle = OUT; c.lineWidth = 1.3;
      if (d < 0.07) {
        // a pair of tiny toadstools
        for (const [ox, sz] of [[10, 1], [19, 0.7]]) {
          const bx = px + ox, h = 7 * sz;
          c.fillStyle = '#eae3d1'; c.fillRect(bx - 1.5 * sz, py - h, 3 * sz, h); c.strokeRect(bx - 1.5 * sz, py - h, 3 * sz, h);
          c.fillStyle = '#ba675b'; c.beginPath(); c.ellipse(bx, py - h, 5.5 * sz, 4 * sz, 0, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
          c.fillStyle = '#f7f0de'; c.beginPath(); c.arc(bx - 2 * sz, py - h - 1.8 * sz, 0.9 * sz + 0.3, 0, TAU); c.arc(bx + 1.8 * sz, py - h - 2.4 * sz, 0.8 * sz + 0.3, 0, TAU); c.fill();
        }
      } else if (d < 0.13) {
        // a little flower
        const bx = px + 8 + hash(x, y + 3) * 16;
        c.strokeStyle = '#415c31'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(bx, py + 1); c.lineTo(bx, py - 7); c.stroke();
        const col = ['#ecd0da', '#eee5b9', '#d9e5f5'][Math.floor(hash(x + 5, y) * 3)];
        c.fillStyle = col; c.strokeStyle = OUT; c.lineWidth = 1;
        for (let k = 0; k < 5; k++) { const a = k * TAU / 5; c.beginPath(); c.arc(bx + Math.cos(a) * 2.6, py - 9 + Math.sin(a) * 2.6, 2, 0, TAU); c.fill(); c.stroke(); }
        c.fillStyle = '#cda65f'; c.beginPath(); c.arc(bx, py - 9, 1.6, 0, TAU); c.fill();
      } else if (d < 0.19) {
        // clover
        const bx = px + 6 + hash(x + 2, y) * 18;
        c.fillStyle = '#6e9555';
        for (const a of [-2.2, -1.1, 0]) { c.beginPath(); c.arc(bx + Math.cos(a - 0.5) * 3, py - 4 + Math.sin(a - 0.5) * 3, 2.4, 0, TAU); c.fill(); c.stroke(); }
      }
    }
  }

  function mossTile(c, L, x, y) {
    const px = x * TS, py = y * TS;
    const e = exposure(L, x, y);
    beginBlock(c, px, py, e);
    c.fillStyle = '#456337'; c.fillRect(px, py, TS, TS);
    for (let k = 0; k < 5; k++) {
      const a = hash(x * 7 + k, y * 13 + k), b = hash(x + k * 3, y - k);
      c.fillStyle = k % 2 ? '#567a45' : '#38532c';
      c.beginPath(); c.arc(px + a * TS, py + b * TS, 4 + a * 5, 0, TAU); c.fill();
    }
    c.fillStyle = '#88ad67';
    for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(px + hash(x, y * 3 + k) * TS, py + hash(x * 5 + k, y) * TS, 1.5, 0, TAU); c.fill(); }
    c.restore();
    // fuzzy moss spilling over exposed edges (kept clear of the rounded corners)
    const bump = (bx, by, start) => {
      c.fillStyle = '#517441'; c.beginPath(); c.arc(bx, by, 4, start, start + Math.PI); c.fill();
      c.strokeStyle = OUT; c.lineWidth = 1.5; c.stroke();
    };
    for (let k = 0; k < 4; k++) {
      const o = 4 + k * 8, first = k === 0, last = k === 3;
      if (e.up && !(first && e.tl) && !(last && e.tr)) bump(px + o, py + 1, Math.PI);
      if (e.dn && !(first && e.bl) && !(last && e.br)) bump(px + o, py + TS - 1, 0);
      if (e.lf && !(first && e.tl) && !(last && e.bl)) bump(px + 1, py + o, Math.PI / 2);
      if (e.rt && !(first && e.tr) && !(last && e.br)) bump(px + TS - 1, py + o, -Math.PI / 2);
    }
  }

  // crumbly bark: separate rounded bricks, so it reads as breakable
  function crumbleTile(c, L, x, y) {
    const px = x * TS, py = y * TS;
    roundRect(c, px + 1.5, py + 1.5, TS - 3, TS - 3, 7);
    c.fillStyle = '#937558'; c.fill();
    c.save(); c.clip();
    c.fillStyle = '#7b6046';
    for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(px + 5 + hash(x + k, y) * 22, py + 5 + hash(x, y + k) * 22, 2, 0, TAU); c.fill(); }
    c.strokeStyle = 'rgba(31,21,16,0.75)'; c.lineWidth = 1.6; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath();
    const j = hash(x, y) * 8;
    c.moveTo(px + 6 + j, py + 4); c.lineTo(px + 13, py + 12 + j / 2); c.lineTo(px + 10, py + 21); c.lineTo(px + 15, py + 28);
    c.moveTo(px + 13, py + 12 + j / 2); c.lineTo(px + 25, py + 16);
    c.stroke();
    c.restore();
    roundRect(c, px + 1.5, py + 1.5, TS - 3, TS - 3, 7);
    c.strokeStyle = OUT; c.lineWidth = 2.5; c.stroke();
  }

  function thornTile(c, L, x, y) {
    const px = x * TS, py = y * TS, base = py + TS - 6;
    const stem = () => { c.beginPath(); c.moveTo(px - 1, base); c.bezierCurveTo(px + 10, base - 6, px + 22, base + 4, px + TS + 1, base); };
    for (const k of [5, 15, 25]) {
      const hgt = 13 + hash(x * 3 + k, y) * 9;
      c.beginPath(); c.moveTo(px + k - 4.5, base); c.lineTo(px + k + (hash(x, k) - 0.5) * 3, base - hgt); c.lineTo(px + k + 4.5, base); c.closePath();
      c.fillStyle = '#8b4f42'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.8; c.stroke();
    }
    c.lineCap = 'round';
    stem(); c.strokeStyle = OUT; c.lineWidth = 8; c.stroke();
    stem(); c.strokeStyle = '#415c31'; c.lineWidth = 4.5; c.stroke();
    c.lineCap = 'butt';
    if (hash(x, y + 5) > 0.5) {
      c.fillStyle = '#61864a'; c.beginPath(); c.ellipse(px + 20, base - 4, 6, 3, -0.6, 0, TAU); c.fill();
      c.strokeStyle = OUT; c.lineWidth = 1.5; c.stroke();
    }
  }

  function twigTile(c, L, x, y) {
    const px = x * TS, py = y * TS;
    roundRect(c, px - 1, py + 2, TS + 2, 10, 5);
    c.fillStyle = '#795b41'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 2.5; c.stroke();
    c.fillStyle = '#987959'; c.fillRect(px + 3, py + 4, TS - 6, 2);
    if (tileAt(L, x + 1, y) !== '=' && hash(x, y) > 0.3) {
      c.fillStyle = '#61864a'; c.beginPath(); c.ellipse(px + TS + 4, py + 2, 8, 4, -0.5, 0, TAU); c.fill();
      c.strokeStyle = OUT; c.lineWidth = 1.5; c.stroke();
    }
  }

  HL.renderTiles = function (L) {
    const cv = L.tileCanvas || document.createElement('canvas');
    cv.width = L.w * TS; cv.height = L.h * TS;
    const c = cv.getContext('2d');
    c.clearRect(0, 0, cv.width, cv.height);
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const t = L.grid[y][x];
      if (t === '#') woodTile(c, L, x, y);
      else if (t === 'M') mossTile(c, L, x, y);
      else if (t === 'x') crumbleTile(c, L, x, y);
      else if (t === '^') thornTile(c, L, x, y);
      else if (t === '=') twigTile(c, L, x, y);
      else if (t === 'D' || t === 'J' || t === 'L') { c.fillStyle = '#312218'; c.fillRect(x * TS, y * TS, TS, TS); }
      if (!HL.isSolid(t)) fillets(c, L, x, y);
    }
    L.tileCanvas = cv;
    L.dirty = false;
  };

  // ---------------------------------------------------------------- background
  HL.drawLogBackground = function (c, camX, camY, t) {
    const VW = HL.VW, VH = HL.VH;
    const g = c.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#35251c'); g.addColorStop(0.55, '#402d21'); g.addColorStop(1, '#241811');
    c.fillStyle = g; c.fillRect(0, 0, VW, VH);
    // far wood grain
    c.strokeStyle = 'rgba(103,73,52,0.22)'; c.lineWidth = 3;
    const ox = -camX * 0.25, oy = -camY * 0.25;
    for (let i = 0; i < 14; i++) {
      c.beginPath();
      for (let x = -20; x <= VW + 20; x += 20) {
        const wx = x - ox;
        const y = oy + 30 + i * 44 + Math.sin(wx / 140 + i) * 10 + Math.sin(wx / 47 + i * 2) * 3;
        x === -20 ? c.moveTo(x, y) : c.lineTo(x, y);
      }
      c.stroke();
    }
    // knotholes letting in warm light
    const par = 0.5, spacing = 620;
    const first = Math.floor((camX * par - 200) / spacing);
    for (let k = first; k < first + 4; k++) {
      const hx = k * spacing + 260 - camX * par, hy = 70 - camY * par;
      const sway = Math.sin(t * 0.01 + k) * 12;
      const lg = c.createLinearGradient(hx, hy, hx + 60 + sway, hy + 520);
      lg.addColorStop(0, 'rgba(232,207,163,0.22)'); lg.addColorStop(1, 'rgba(232,207,163,0)');
      c.fillStyle = lg;
      c.beginPath(); c.moveTo(hx - 18, hy); c.lineTo(hx + 18, hy); c.lineTo(hx + 130 + sway, hy + 560); c.lineTo(hx - 40 + sway, hy + 560); c.closePath(); c.fill();
      const rg = c.createRadialGradient(hx, hy, 2, hx, hy, 40);
      rg.addColorStop(0, 'rgba(242,233,203,0.9)'); rg.addColorStop(1, 'rgba(228,195,147,0)');
      c.fillStyle = rg; c.beginPath(); c.arc(hx, hy, 40, 0, TAU); c.fill();
      c.fillStyle = '#f5eed9'; c.beginPath(); c.ellipse(hx, hy, 14, 9, 0, 0, TAU); c.fill();
      c.strokeStyle = '#261a12'; c.lineWidth = 4; c.stroke();
    }
    // drifting dust motes
    c.fillStyle = 'rgba(238,220,187,0.5)';
    for (let i = 0; i < 40; i++) {
      const sx = (hash(i, 1) * 1400 + t * (0.15 + hash(i, 2) * 0.2) - camX * 0.6) % 1400;
      const x = ((sx % 1400) + 1400) % 1400 - 200;
      const y = (hash(i, 3) * VH + Math.sin(t * 0.02 + i) * 10 - camY * 0.4 + 600) % VH;
      c.beginPath(); c.arc(x, y, 1 + hash(i, 4) * 1.4, 0, TAU); c.fill();
    }
  };

  HL.drawVignette = function (c) {
    const VW = HL.VW, VH = HL.VH;
    const g = c.createRadialGradient(VW / 2, VH / 2, VH * 0.35, VW / 2, VH / 2, VH * 0.95);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(8,4,2,0.55)');
    c.fillStyle = g; c.fillRect(0, 0, VW, VH);
  };

  // ---------------------------------------------------------------- little shapes
  function drawSparkle(c, x, y, r) {
    c.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * 0.28 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath(); c.fill();
  }
  HL.drawSparkle = drawSparkle;
  HL.drawHeart = function (c, x, y, r, color, outline = true) {
    c.save(); c.translate(x, y); c.scale(r / 10, r / 10);
    c.beginPath(); c.moveTo(0, 9);
    c.bezierCurveTo(-12, 1, -10, -9, -4.5, -8); c.bezierCurveTo(-2, -7.6, 0, -5, 0, -3.5);
    c.bezierCurveTo(0, -5, 2, -7.6, 4.5, -8); c.bezierCurveTo(10, -9, 12, 1, 0, 9); c.closePath();
    c.fillStyle = color; c.fill();
    if (outline) { c.strokeStyle = OUT; c.lineWidth = 2.2; c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.ellipse(-4.5, -4, 2, 1.4, -0.6, 0, TAU); c.fill();
    c.restore();
  };

  // ---------------------------------------------------------------- woodlouse
  function sideEye(c, x, y, expr, blink) {
    // rosy cheek and a little smile first, so the eye sits on top
    c.fillStyle = 'rgba(230,155,167,0.55)'; c.beginPath(); c.ellipse(x - 3.2, y + 4.6, 2.8, 1.8, 0, 0, TAU); c.fill();
    c.strokeStyle = OUT; c.lineWidth = 1.2; c.lineCap = 'round';
    c.beginPath();
    if (expr === 'shocked') { c.ellipse(x + 2.4, y + 5.2, 1.1, 1.5, 0, 0, TAU); }
    else if (expr === 'determined') { c.moveTo(x + 0.6, y + 5.4); c.lineTo(x + 3.4, y + 5); }
    else { c.arc(x + 1.8, y + 4.2, 1.7, 0.3, Math.PI - 0.6); }
    c.stroke();
    if (blink || expr === 'sleepy') {
      c.lineWidth = 1.5; c.beginPath(); c.arc(x, y - 0.2, 2.8, 0.25, Math.PI - 0.25); c.stroke();
      return;
    }
    c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(x, y - 0.4, 3.6, 4.1, 0, 0, TAU); c.fill();
    c.strokeStyle = OUT; c.lineWidth = 1.2; c.stroke();
    const pr = expr === 'shocked' ? 1.2 : 2.5;
    c.fillStyle = '#17181a'; c.beginPath(); c.ellipse(x + 1, y, pr, pr * 1.15, 0, 0, TAU); c.fill();
    if (expr !== 'shocked') {
      c.fillStyle = '#ffffff';
      c.beginPath(); c.arc(x + 1.9, y - 1.1, 1.05, 0, TAU); c.fill();
      c.beginPath(); c.arc(x + 0.1, y + 1.1, 0.5, 0, TAU); c.fill();
    }
    c.strokeStyle = OUT; c.lineWidth = 1.4; c.beginPath();
    if (expr === 'worried') { c.moveTo(x - 3, y - 5.5); c.lineTo(x + 2.5, y - 7); }
    else if (expr === 'determined') { c.moveTo(x - 3, y - 7); c.lineTo(x + 3, y - 5); }
    if (expr === 'worried' || expr === 'determined') c.stroke();
  }

  function drawBall(c, ang) {
    const r = 11;
    const g = c.createRadialGradient(-4, -5, 2, 0, 0, r);
    g.addColorStop(0, '#bdc4cb'); g.addColorStop(1, '#5b6169');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    c.save(); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip();
    c.rotate(ang);
    c.strokeStyle = 'rgba(33,36,41,0.6)'; c.lineWidth = 1.6;
    for (let i = -2; i <= 2; i++) { c.beginPath(); c.ellipse(i * 4.4, 0, 2.2, r + 1, 0, -Math.PI / 2, Math.PI / 2); c.stroke(); }
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, r - 3.5, Math.PI * 1.1, Math.PI * 1.45); c.stroke();
    c.strokeStyle = OUT; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
    // little closed happy eyes peeking out of the curl
    c.save(); c.rotate(ang); c.strokeStyle = OUT; c.lineWidth = 1.4; c.lineCap = 'round';
    c.beginPath(); c.arc(4.5, 4.5, 1.8, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
    c.fillStyle = 'rgba(230,155,167,0.6)'; c.beginPath(); c.arc(2, 7.2, 1.5, 0, TAU); c.fill();
    c.restore();
  }

  // o: {x, y, facing, mode: walk|ball|wall|ceil, wallDir, t, walking, roll, expr, scale, glide}
  HL.drawWoodlouse = function (c, o) {
    c.save();
    c.translate(o.x, o.y);
    const s = o.scale || 1; c.scale(s, s);
    if (o.glide) drawPuff(c, 0, -26, o.t, 1);
    if (o.mode === 'ball') { drawBall(c, o.roll || 0); c.restore(); return; }
    if (o.mode === 'wall') { c.scale(o.wallDir, 1); c.rotate(-Math.PI / 2); }
    else if (o.mode === 'ceil') c.scale(o.facing, -1);
    else c.scale(o.facing, 1);
    // squash and stretch around the feet: sq < 1 squashes (landing), > 1 stretches (jumping)
    const sq = o.sq || 1;
    if (sq !== 1) { c.translate(0, 11); c.scale(1 + (1 - sq) * 0.7, sq); c.translate(0, -11); }
    c.lineCap = 'round';
    c.strokeStyle = '#2c2e31'; c.lineWidth = 2.2;
    for (let i = 0; i < 7; i++) {
      const lx = -13 + i * 4.4, sw = o.walking ? Math.sin(o.t * 0.45 + i * 1.3) * 2.4 : 0;
      c.beginPath(); c.moveTo(lx, 5); c.lineTo(lx + sw, 11); c.stroke();
    }
    c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(-15, 6); c.lineTo(-21, 9); c.moveTo(-15, 4); c.lineTo(-22, 4.5); c.stroke();
    const aw = Math.sin(o.t * 0.12) * 2;
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(17, -2); c.quadraticCurveTo(22, -12, 27, -13 + aw); c.moveTo(18, -1); c.quadraticCurveTo(26, -6, 31, -5 - aw); c.stroke();
    // bobbles on the antenna tips
    c.fillStyle = '#828991';
    for (const [bx, by] of [[27, -13 + aw], [31, -5 - aw]]) { c.beginPath(); c.arc(bx, by, 2.2, 0, TAU); c.fill(); c.lineWidth = 1.2; c.stroke(); }
    // body
    const body = () => { c.beginPath(); c.moveTo(-17, 7); c.bezierCurveTo(-19, -14, 15, -15, 19, 4); c.lineTo(18, 7); c.closePath(); };
    const g = c.createLinearGradient(0, -12, 0, 7);
    g.addColorStop(0, '#abb3bb'); g.addColorStop(1, '#5f666e');
    body(); c.fillStyle = g; c.fill();
    c.strokeStyle = 'rgba(33,36,41,0.55)'; c.lineWidth = 1.6;
    for (let i = 1; i <= 6; i++) {
      const sx = -16.5 + i * 4.7, top = -11 * (1 - Math.pow((sx + 0.5) / 18.5, 2));
      c.beginPath(); c.moveTo(sx, 6); c.quadraticCurveTo(sx + 1.2, (6 + top) / 2, sx - 1, top + 1); c.stroke();
    }
    c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-11, -6); c.quadraticCurveTo(0, -13, 10, -7); c.stroke();
    body(); c.strokeStyle = OUT; c.lineWidth = 2.5; c.stroke();
    c.fillStyle = '#5f656c'; c.beginPath(); c.ellipse(16.5, 1.5, 7, 6.5, 0, 0, TAU); c.fill();
    c.strokeStyle = OUT; c.lineWidth = 2; c.stroke();
    const blink = o.blink !== undefined ? o.blink : (performance.now() / 16.7 + (o.x || 0) * 5) % 240 < 7;
    sideEye(c, 18, -0.5, o.expr, blink);
    c.restore();
  };

  // Front-on portrait for conversations. expr: happy | worried | determined | shocked
  HL.drawFace = function (c, cx, cy, s, expr) {
    c.save(); c.translate(cx, cy); c.scale(s, s);
    c.lineCap = 'round';
    c.strokeStyle = OUT; c.lineWidth = 3;
    c.beginPath(); c.moveTo(-12, -28); c.quadraticCurveTo(-26, -48, -36, -50); c.moveTo(12, -28); c.quadraticCurveTo(26, -48, 36, -50); c.stroke();
    const g = c.createLinearGradient(0, -34, 0, 34);
    g.addColorStop(0, '#b3bbc3'); g.addColorStop(1, '#5f666e');
    c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, 40, 34, 0, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(33,36,41,0.45)'; c.lineWidth = 2;
    for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(0, -10 + i * 9, 36 - i * 2, 20, 0, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
    c.strokeStyle = OUT; c.lineWidth = 3.5; c.beginPath(); c.ellipse(0, 0, 40, 34, 0, 0, TAU); c.stroke();
    for (const sx of [-14, 14]) {
      c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(sx, 2, 9, 11, 0, 0, TAU); c.fill();
      c.strokeStyle = OUT; c.lineWidth = 2.5; c.stroke();
      const pr = expr === 'shocked' ? 3 : 5;
      c.fillStyle = '#17181a'; c.beginPath(); c.arc(sx + (expr === 'worried' ? 0 : 1.5), 4, pr, 0, TAU); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(sx + 3.5, 0, 2.4, 0, TAU); c.fill();
      c.beginPath(); c.arc(sx - 1, 7, 1.1, 0, TAU); c.fill();
    }
    c.strokeStyle = OUT; c.lineWidth = 3; c.beginPath();
    if (expr === 'worried') { c.moveTo(-22, -12); c.lineTo(-7, -17); c.moveTo(22, -12); c.lineTo(7, -17); }
    else if (expr === 'determined') { c.moveTo(-23, -17); c.lineTo(-7, -11); c.moveTo(23, -17); c.lineTo(7, -11); }
    else if (expr === 'shocked') { c.moveTo(-21, -17); c.quadraticCurveTo(-14, -22, -7, -17); c.moveTo(21, -17); c.quadraticCurveTo(14, -22, 7, -17); }
    c.stroke();
    c.beginPath();
    if (expr === 'happy') { c.moveTo(-9, 18); c.quadraticCurveTo(0, 26, 9, 18); }
    else if (expr === 'worried') { c.moveTo(-8, 22); c.quadraticCurveTo(-4, 18, 0, 21); c.quadraticCurveTo(4, 24, 8, 20); }
    else if (expr === 'determined') { c.moveTo(-8, 21); c.lineTo(8, 19); }
    c.stroke();
    if (expr === 'shocked') { c.fillStyle = '#331f1c'; c.beginPath(); c.ellipse(0, 21, 4, 5, 0, 0, TAU); c.fill(); c.stroke(); }
    {
      c.fillStyle = expr === 'happy' ? 'rgba(224,146,158,0.55)' : 'rgba(224,146,158,0.3)';
      c.beginPath(); c.arc(-25, 14, 5, 0, TAU); c.arc(25, 14, 5, 0, TAU); c.fill();
    }
    c.restore();
  };

  // ---------------------------------------------------------------- snail (friendly neighbour)
  HL.drawSnail = function (c, x, y, t, facing = 1) {
    c.save(); c.translate(x, y); c.scale(facing, 1);
    const bob = Math.sin(t * 0.05) * 1.2;
    c.fillStyle = '#cabb9e'; c.strokeStyle = OUT; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(-26, 0); c.quadraticCurveTo(-28, -8, -12, -8); c.lineTo(14, -8);
    c.quadraticCurveTo(22, -26 + bob, 26, -24 + bob); c.quadraticCurveTo(30, -10, 24, 0); c.closePath(); c.fill(); c.stroke();
    c.lineWidth = 2; c.beginPath(); c.moveTo(22, -22 + bob); c.lineTo(20, -34 + bob); c.moveTo(25, -22 + bob); c.lineTo(28, -33 + bob); c.stroke();
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(20, -35 + bob, 3, 0, TAU); c.arc(28, -34 + bob, 3, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#111111'; c.beginPath(); c.arc(21, -35 + bob, 1.6, 0, TAU); c.arc(29, -34 + bob, 1.6, 0, TAU); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(21.7, -35.8 + bob, 0.7, 0, TAU); c.arc(29.7, -34.8 + bob, 0.7, 0, TAU); c.fill();
    c.beginPath(); c.arc(24, -16 + bob, 3, 0.2, Math.PI - 0.2); c.stroke();
    c.fillStyle = 'rgba(224,146,158,0.5)'; c.beginPath(); c.ellipse(19, -13 + bob, 3, 2, 0, 0, TAU); c.fill();
    // shell
    c.fillStyle = '#845f44'; c.beginPath(); c.arc(-4, -18, 15, 0, TAU); c.fill(); c.stroke();
    c.strokeStyle = '#503524'; c.lineWidth = 2.5; c.beginPath();
    for (let a = 0; a < 10; a += 0.2) { const r = 13 - a * 1.2; const px = -4 + Math.cos(a) * r, py = -18 + Math.sin(a) * r; a ? c.lineTo(px, py) : c.moveTo(px, py); }
    c.stroke();
    c.restore();
  };

  HL.drawSnailFace = function (c, cx, cy, s) {
    c.save(); c.translate(cx, cy); c.scale(s, s);
    c.strokeStyle = OUT; c.lineWidth = 3;
    c.fillStyle = '#845f44'; c.beginPath(); c.arc(16, 8, 32, 0, TAU); c.fill(); c.stroke();
    c.strokeStyle = '#503524'; c.lineWidth = 4; c.beginPath();
    for (let a = 0; a < 11; a += 0.15) { const r = 28 - a * 2.4; const px = 16 + Math.cos(a) * r, py = 8 + Math.sin(a) * r; a ? c.lineTo(px, py) : c.moveTo(px, py); }
    c.stroke();
    c.fillStyle = '#cabb9e'; c.strokeStyle = OUT; c.lineWidth = 3;
    c.beginPath(); c.ellipse(-14, 14, 26, 24, 0, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-24, -6); c.lineTo(-30, -36); c.moveTo(-6, -6); c.lineTo(-2, -36); c.stroke();
    for (const ex of [-30, -2]) {
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(ex, -38, 7, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = '#111111'; c.beginPath(); c.arc(ex + 1, -37, 3.6, 0, TAU); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(ex + 2.4, -38.6, 1.4, 0, TAU); c.fill();
    }
    c.beginPath(); c.arc(-14, 18, 8, 0.2, Math.PI - 0.2); c.stroke();
    c.fillStyle = 'rgba(224,146,158,0.5)'; c.beginPath(); c.ellipse(-31, 16, 6, 4, 0, 0, TAU); c.ellipse(3, 16, 6, 4, 0, 0, TAU); c.fill();
    c.restore();
  };

  // ---------------------------------------------------------------- baddies and objects
  HL.drawSpider = function (c, x, y, t, anchorY, dead) {
    if (!dead && anchorY !== undefined) {
      c.strokeStyle = 'rgba(237,237,243,0.75)'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(x, anchorY); c.lineTo(x, y - 10); c.stroke();
    }
    c.save(); c.translate(x, y);
    if (dead) c.rotate(t * 0.3);
    c.strokeStyle = OUT; c.lineWidth = 2.6; c.lineCap = 'round'; c.lineJoin = 'round';
    for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
      const w = Math.sin(t * 0.2 + k + side) * 2;
      c.beginPath(); c.moveTo(side * 4, -2 + k * 3);
      c.lineTo(side * (15 + k), -9 + k * 5 + w); c.lineTo(side * (19 + k * 0.5), 5 + k * 5 - w); c.stroke();
    }
    c.fillStyle = '#30273a'; c.lineWidth = 2.5;
    c.beginPath(); c.ellipse(0, -5, 10, 11, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#724c7e'; c.beginPath(); c.ellipse(0, -8, 4, 5, 0, 0, TAU); c.fill();
    c.fillStyle = '#3b3147'; c.beginPath(); c.arc(0, 8, 8, 0, TAU); c.fill(); c.stroke();
    if (dead) {
      c.strokeStyle = '#dddddd'; c.lineWidth = 1.5;
      for (const ex of [-3.2, 3.2]) { c.beginPath(); c.moveTo(ex - 1.8, 6.2); c.lineTo(ex + 1.8, 9.8); c.moveTo(ex + 1.8, 6.2); c.lineTo(ex - 1.8, 9.8); c.stroke(); }
    } else {
      for (const ex of [-3.4, 3.4]) {
        c.fillStyle = '#ffffff'; c.beginPath(); c.arc(ex, 8, 3.3, 0, TAU); c.fill();
        c.fillStyle = '#a34551'; c.beginPath(); c.arc(ex, 9, 1.9, 0, TAU); c.fill();
        c.fillStyle = '#ffffff'; c.beginPath(); c.arc(ex + 0.8, 8.1, 0.7, 0, TAU); c.fill();
      }
      c.fillStyle = '#de857b'; c.beginPath(); c.arc(-6.5, 3.6, 1, 0, TAU); c.arc(6.5, 3.6, 1, 0, TAU); c.fill();
      c.strokeStyle = OUT; c.lineWidth = 1.6; c.beginPath();
      c.moveTo(-6.5, 3.8); c.lineTo(-1.2, 5.6); c.moveTo(6.5, 3.8); c.lineTo(1.2, 5.6); c.stroke();
    }
    c.strokeStyle = '#eeeeee'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(-2, 14); c.lineTo(-1.5, 16.5); c.moveTo(2, 14); c.lineTo(1.5, 16.5); c.stroke();
    c.restore();
  };

  HL.drawBerry = function (c, x, y, t, golden) {
    const by = y + Math.sin(t * 0.07 + x * 0.05) * 2;
    c.save(); c.translate(x, by);
    if (golden) {
      const g = c.createRadialGradient(0, 0, 2, 0, 0, 22);
      g.addColorStop(0, 'rgba(228,213,147,0.6)'); g.addColorStop(1, 'rgba(228,213,147,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 22, 0, TAU); c.fill();
    }
    const pts = [[0, -4], [-4, -1], [4, -1], [-2.5, 3.5], [2.5, 3.5], [0, 0.5], [0, 6]];
    for (const [px, py] of pts) {
      c.fillStyle = golden ? '#cbae57' : '#41223a'; c.beginPath(); c.arc(px, py, 3.4, 0, TAU); c.fill();
      c.strokeStyle = OUT; c.lineWidth = 1.2; c.stroke();
      c.fillStyle = golden ? '#f3edce' : '#936186'; c.beginPath(); c.arc(px - 1, py - 1, 1, 0, TAU); c.fill();
    }
    c.fillStyle = '#61864a'; c.beginPath(); c.ellipse(2, -8.5, 4, 2, -0.5, 0, TAU); c.fill();
    c.strokeStyle = OUT; c.lineWidth = 1.2; c.stroke();
    const tw = (t + x * 7) % 150;
    if (tw < 18) { const k = Math.sin(tw / 18 * Math.PI); c.fillStyle = `rgba(255,255,255,${k})`; drawSparkle(c, -3, -3, 4.5 * k); }
    c.restore();
  };

  HL.drawMushroom = function (c, x, y, active, t) {
    c.save(); c.translate(x, y);
    if (active) {
      const r = 46 + Math.sin(t * 0.08) * 4;
      const g = c.createRadialGradient(0, -20, 4, 0, -20, r);
      g.addColorStop(0, 'rgba(222,183,123,0.55)'); g.addColorStop(1, 'rgba(222,183,123,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, -20, r, 0, TAU); c.fill();
    }
    c.strokeStyle = OUT; c.lineWidth = 2.5;
    roundRect(c, -5, -18, 10, 18, 4); c.fillStyle = '#e5dcc7'; c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-17, -16); c.quadraticCurveTo(-16, -36, 0, -36); c.quadraticCurveTo(16, -36, 17, -16); c.closePath();
    c.fillStyle = active ? '#d89b63' : '#725d53'; c.fill(); c.stroke();
    c.fillStyle = active ? '#f3ebd0' : '#aa9b91';
    for (const [sx, sy, r] of [[-8, -24, 3], [5, -29, 2.5], [9, -20, 2]]) { c.beginPath(); c.arc(sx, sy, r, 0, TAU); c.fill(); }
    c.restore();
  };

  HL.drawDoor = function (c, x, y, w, h, kind, glow, t) {
    c.save();
    if (glow) {
      c.shadowColor = 'rgba(228,201,147,0.9)'; c.shadowBlur = 12 + Math.sin(t * 0.1) * 5;
    }
    c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + w / 2); c.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); c.lineTo(x + w, y + h); c.closePath();
    c.fillStyle = kind === 'lock' ? '#5e4a37' : '#76563c'; c.fill();
    c.shadowBlur = 0;
    c.strokeStyle = OUT; c.lineWidth = 3; c.stroke();
    c.strokeStyle = 'rgba(34,22,14,0.5)'; c.lineWidth = 1.5;
    for (let i = 1; i < 3; i++) { c.beginPath(); c.moveTo(x + i * w / 3, y + 6); c.lineTo(x + i * w / 3, y + h); c.stroke(); }
    const cx = x + w / 2, cy = y + h * 0.45;
    c.fillStyle = '#d8caa9'; c.beginPath(); c.arc(cx, cy, 9, 0, TAU); c.fill();
    c.strokeStyle = OUT; c.lineWidth = 2; c.stroke();
    c.strokeStyle = OUT; c.fillStyle = OUT; c.lineWidth = 1.5;
    if (kind === 'maze') {
      c.beginPath(); c.moveTo(cx - 5, cy - 5); c.lineTo(cx + 5, cy - 5); c.lineTo(cx + 5, cy + 2); c.moveTo(cx - 5, cy - 1); c.lineTo(cx + 1, cy - 1); c.lineTo(cx + 1, cy + 5); c.moveTo(cx - 5, cy + 5); c.lineTo(cx - 2, cy + 5); c.stroke();
    } else if (kind === 'link') {
      // two little coloured pairs joined up
      c.lineWidth = 2;
      c.strokeStyle = '#b4584b'; c.beginPath(); c.moveTo(cx - 4, cy - 4); c.lineTo(cx + 4, cy - 4); c.stroke();
      c.strokeStyle = '#4f7aa6'; c.beginPath(); c.moveTo(cx - 4, cy + 4); c.lineTo(cx + 4, cy + 4); c.stroke();
      for (const [dx, dy, col] of [[-4, -4, '#c46a5c'], [4, -4, '#c46a5c'], [-4, 4, '#5f87b0'], [4, 4, '#5f87b0']]) {
        c.fillStyle = col; c.beginPath(); c.arc(cx + dx, cy + dy, 2.4, 0, TAU); c.fill();
      }
    } else if (kind === 'dots') {
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; c.beginPath(); c.arc(cx + Math.cos(a) * 5, cy + Math.sin(a) * 5, 1.2, 0, TAU); c.fill(); }
    } else {
      c.beginPath(); c.arc(cx, cy - 2, 2.5, 0, TAU); c.fill(); c.fillRect(cx - 1.2, cy - 1, 2.4, 6);
    }
    c.fillStyle = '#b09963'; c.beginPath(); c.arc(x + w - 7, y + h * 0.7, 2.5, 0, TAU); c.fill();
    c.restore();
  };

  HL.drawKey = function (c, x, y, t, sc = 1) {
    c.save(); c.translate(x, y + Math.sin(t * 0.08) * 2); c.scale(sc, sc); c.rotate(-0.4);
    c.strokeStyle = OUT; c.lineWidth = 2.2; c.fillStyle = '#d1b466';
    c.beginPath(); c.arc(-7, 0, 6, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#674a2d'; c.beginPath(); c.arc(-7, 0, 2.2, 0, TAU); c.fill();
    c.fillStyle = '#d1b466';
    c.beginPath(); c.rect(-1, -2, 13, 4); c.rect(7, 2, 2.5, 4); c.rect(10.5, 2, 2.5, 3); c.fill(); c.stroke();
    c.restore();
  };

  function drawPuff(c, x, y, t, sc) {
    c.save(); c.translate(x, y); c.scale(sc, sc);
    c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 1.2;
    for (let k = 0; k < 18; k++) {
      const a = k / 18 * TAU + Math.sin(t * 0.05) * 0.05;
      c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 11, Math.sin(a) * 11); c.stroke();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(Math.cos(a) * 11, Math.sin(a) * 11, 1.6, 0, TAU); c.fill();
    }
    c.fillStyle = '#c9c09e'; c.beginPath(); c.arc(0, 0, 3, 0, TAU); c.fill();
    c.restore();
  }

  HL.drawDandelion = function (c, x, y, t, sc = 1) {
    c.save(); c.translate(x, y); c.scale(sc, sc);
    c.strokeStyle = '#466a38'; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, 16); c.quadraticCurveTo(3, 4, 0, -6); c.stroke();
    c.restore();
    drawPuff(c, x, y - 8 * sc + Math.sin(t * 0.06) * 1.5, t, sc);
  };

  HL.drawSign = function (c, x, y, text) {
    c.font = 'bold 12px "Trebuchet MS", "Segoe UI", sans-serif';
    const lines = text.split('\n');
    const w = Math.max(...lines.map(l => c.measureText(l).width)) + 16, h = lines.length * 15 + 10;
    c.fillStyle = '#4d3625'; c.fillRect(x - 3, y - 26, 6, 26);
    c.strokeStyle = OUT; c.lineWidth = 2; c.strokeRect(x - 3, y - 26, 6, 26);
    roundRect(c, x - w / 2, y - 26 - h, w, h, 5);
    c.fillStyle = '#b39772'; c.fill(); c.lineWidth = 2.5; c.stroke();
    c.fillStyle = '#261b13'; c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((l, i) => c.fillText(l, x, y - 26 - h + 12 + i * 15));
  };

  HL.drawExitLight = function (c, x, y, w, h, t) {
    const g = c.createRadialGradient(x + w / 2, y + h / 2, 6, x + w / 2, y + h / 2, 150);
    g.addColorStop(0, 'rgba(247,244,223,0.95)'); g.addColorStop(0.4, 'rgba(214,226,184,0.55)'); g.addColorStop(1, 'rgba(194,212,158,0)');
    c.fillStyle = g; c.fillRect(x - 150, y - 120, w + 300, h + 240);
    c.fillStyle = '#efeed9'; c.fillRect(x, y, w, h);
    // bramble leaves outside
    for (let k = 0; k < 7; k++) {
      const lx = x + 10 + hash(k, 9) * (w - 10), ly = y + hash(k, 8) * h, sw = Math.sin(t * 0.03 + k) * 0.2;
      c.fillStyle = k % 2 ? '#6d9151' : '#53773f';
      c.beginPath(); c.ellipse(lx, ly, 10, 5, -0.6 + sw, 0, TAU); c.fill();
    }
  };

  // ---------------------------------------------------------------- firefly (power-up and companion)
  // ---------------------------------------------------------------- rainbows
  const RAINBOW = ['#c46a5c', '#d08a4f', '#d4b456', '#6d9a57', '#5f87b0', '#8f6fa8'];
  HL.RAINBOW = RAINBOW;
  function cloudPuff(c, x, y, s) {
    c.fillStyle = '#eee8dc'; c.strokeStyle = OUT; c.lineWidth = 2.5;
    c.beginPath();
    c.arc(x - 12 * s, y, 9 * s, 0, TAU); c.arc(x, y - 6 * s, 12 * s, 0, TAU); c.arc(x + 12 * s, y, 9 * s, 0, TAU);
    c.stroke(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(x - 3 * s, y - 10 * s, 4 * s, 0, TAU); c.fill();
  }
  // an arch of soft stripes from a cloud on each foot; bx, by is the middle of its base
  HL.drawRainbow = function (c, bx, by, rIn, rOut, t) {
    const band = (rOut - rIn) / RAINBOW.length;
    c.save();
    c.beginPath(); c.arc(bx, by, rOut + 2, Math.PI, 0); c.arc(bx, by, rIn - 2, 0, Math.PI, true); c.closePath();
    c.fillStyle = OUT; c.fill();
    RAINBOW.forEach((col, i) => {
      const r1 = rOut - i * band, r0 = r1 - band;
      c.beginPath(); c.arc(bx, by, r1, Math.PI, 0); c.arc(bx, by, r0, 0, Math.PI, true); c.closePath();
      c.fillStyle = col; c.fill();
    });
    // a soft shine along the top band
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.arc(bx, by, rOut - band * 0.5, Math.PI * 1.15, Math.PI * 1.45); c.stroke();
    // twinkles
    for (let k = 0; k < 4; k++) {
      const a = Math.PI + Math.PI * ((k * 0.27 + t * 0.002) % 1), r = rIn + (rOut - rIn) * ((k * 0.37) % 1);
      const tw = 0.5 + 0.5 * Math.sin(t * 0.12 + k * 2);
      c.globalAlpha = tw; c.fillStyle = '#fbf7e8'; drawSparkle(c, bx + Math.cos(a) * r, by + Math.sin(a) * r, 3 + tw * 2);
    }
    c.globalAlpha = 1;
    const rm = (rIn + rOut) / 2;
    cloudPuff(c, bx - rm, by - 4, 1.1); cloudPuff(c, bx + rm, by - 4, 1.1);
    c.restore();
  };
  // the prize at the top of a rainbow: a striped heart that makes you invincible for a while
  HL.drawRainbowHeart = function (c, x, y, t, sc = 1) {
    y += Math.sin(t * 0.07) * 3;
    const g = c.createRadialGradient(x, y, 2, x, y, 30 * sc);
    g.addColorStop(0, 'rgba(250,240,210,0.7)'); g.addColorStop(1, 'rgba(250,240,210,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, 30 * sc, 0, TAU); c.fill();
    c.save(); c.translate(x, y); c.scale(sc * 1.25, sc * 1.25); c.rotate(Math.sin(t * 0.05) * 0.12);
    const heart = () => {
      c.beginPath(); c.moveTo(0, 9);
      c.bezierCurveTo(-12, 1, -10, -9, -4.5, -8); c.bezierCurveTo(-2, -7.6, 0, -5, 0, -3.5);
      c.bezierCurveTo(0, -5, 2, -7.6, 4.5, -8); c.bezierCurveTo(10, -9, 12, 1, 0, 9); c.closePath();
    };
    c.save(); heart(); c.clip();
    RAINBOW.forEach((col, i) => { c.fillStyle = col; c.fillRect(-12, -9 + i * 3.2, 24, 3.4); });
    c.restore();
    heart(); c.strokeStyle = OUT; c.lineWidth = 2; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.65)'; c.beginPath(); c.ellipse(-4.5, -4, 2, 1.4, -0.6, 0, TAU); c.fill();
    c.restore();
    for (let k = 0; k < 3; k++) {
      const a = t * 0.04 + k * TAU / 3, tw = 0.5 + 0.5 * Math.sin(t * 0.2 + k);
      c.globalAlpha = tw; c.fillStyle = '#fbf3cf'; drawSparkle(c, x + Math.cos(a) * 18 * sc, y + Math.sin(a) * 14 * sc, 2.5 + tw * 1.5);
    }
    c.globalAlpha = 1;
  };

  HL.drawFirefly = function (c, x, y, t, sc = 1) {
    const glow = 0.6 + Math.sin(t * 0.15) * 0.25;
    const g = c.createRadialGradient(x, y, 1, x, y, 22 * sc);
    g.addColorStop(0, `rgba(231,234,171,${glow})`); g.addColorStop(1, 'rgba(231,234,171,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, 22 * sc, 0, TAU); c.fill();
    c.save(); c.translate(x, y); c.scale(sc, sc);
    c.fillStyle = 'rgba(235,241,250,0.7)';
    const flap = Math.sin(t * 0.8) * 0.5;
    c.beginPath(); c.ellipse(-3, -5, 5, 2.5, -0.6 + flap, 0, TAU); c.ellipse(3, -5, 5, 2.5, 0.6 - flap, 0, TAU); c.fill();
    c.fillStyle = '#e3e8a1'; c.beginPath(); c.ellipse(0, 4, 3.4, 4, 0, 0, TAU); c.fill();
    c.strokeStyle = OUT; c.lineWidth = 1.2; c.stroke();
    c.fillStyle = '#342a20'; c.beginPath(); c.arc(0, -2, 3.6, 0, TAU); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(-1.3, -2.3, 1.1, 0, TAU); c.arc(1.3, -2.3, 1.1, 0, TAU); c.fill();
    c.fillStyle = '#111111'; c.beginPath(); c.arc(-1.1, -2.1, 0.55, 0, TAU); c.arc(1.5, -2.1, 0.55, 0, TAU); c.fill();
    c.strokeStyle = '#342a20'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(-1, -5); c.lineTo(-2.5, -8); c.moveTo(1, -5); c.lineTo(2.5, -8); c.stroke();
    c.restore();
  };

  // ---------------------------------------------------------------- Gnasher the centipede (World 1 boss)
  // segs: body points from neck to tail; head: {x, y}; dir: which way the head faces
  HL.drawCentipede = function (c, head, segs, dir, t, o = {}) {
    c.save();
    c.lineCap = 'round';
    for (let i = segs.length - 1; i >= 0; i--) {
      const s = segs[i], wig = Math.sin(t * 0.6 + i * 1.3) * (o.moving ? 4 : 1);
      c.strokeStyle = OUT; c.lineWidth = 2.5;
      c.beginPath(); c.moveTo(s.x - 6, s.y + 6); c.lineTo(s.x - 9 + wig, s.y + 15); c.moveTo(s.x + 6, s.y + 6); c.lineTo(s.x + 9 - wig, s.y + 15); c.stroke();
      const g = c.createLinearGradient(s.x, s.y - 12, s.x, s.y + 10);
      g.addColorStop(0, o.flash ? '#ffffff' : '#b17455'); g.addColorStop(1, o.flash ? '#e9d4ca' : '#744432');
      c.fillStyle = g; c.beginPath(); c.ellipse(s.x, s.y, 14, 12, 0, 0, TAU); c.fill();
      c.strokeStyle = OUT; c.lineWidth = 2.5; c.stroke();
      c.strokeStyle = 'rgba(33,16,11,0.5)'; c.lineWidth = 2;
      c.beginPath(); c.arc(s.x, s.y + 2, 9, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
    }
    // tail feelers
    const tail = segs[segs.length - 1];
    if (tail) { c.strokeStyle = OUT; c.lineWidth = 2; c.beginPath(); c.moveTo(tail.x, tail.y - 4); c.lineTo(tail.x - dir * 22, tail.y - 14); c.moveTo(tail.x, tail.y); c.lineTo(tail.x - dir * 24, tail.y - 4); c.stroke(); }
    c.translate(head.x, head.y); c.scale(dir, 1);
    if (o.rear) c.rotate(-o.rear);
    // antennae
    c.strokeStyle = OUT; c.lineWidth = 2.5;
    const aw = Math.sin(t * 0.2) * 3;
    c.beginPath(); c.moveTo(6, -10); c.quadraticCurveTo(20, -34, 34, -30 + aw); c.moveTo(10, -8); c.quadraticCurveTo(30, -22, 42, -12 - aw); c.stroke();
    // mandibles
    const snap = o.moving ? Math.abs(Math.sin(t * 0.3)) * 0.4 : 0.15;
    c.fillStyle = '#311e15';
    for (const sgn of [-1, 1]) {
      c.save(); c.translate(16, 4); c.rotate(sgn * snap);
      c.beginPath(); c.moveTo(0, sgn * 2); c.quadraticCurveTo(16, sgn * 4, 18, sgn * -6); c.quadraticCurveTo(10, sgn * 2, 0, sgn * -3); c.closePath();
      c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.5; c.stroke(); c.restore();
    }
    const g = c.createLinearGradient(0, -16, 0, 14);
    g.addColorStop(0, o.flash ? '#ffffff' : '#8f5443'); g.addColorStop(1, o.flash ? '#e9d4ca' : '#4f2c21');
    c.fillStyle = g; c.beginPath(); c.ellipse(4, 0, 18, 15, 0, 0, TAU); c.fill();
    c.strokeStyle = OUT; c.lineWidth = 3; c.stroke();
    // eyes: angry, or dizzy when stunned
    if (o.stunned) {
      c.strokeStyle = '#e4d395'; c.lineWidth = 2;
      for (const ex of [6, 14]) { c.beginPath(); for (let a = 0; a < 9; a += 0.4) { const r = a * 0.5; const px = ex + Math.cos(a + t * 0.2) * r, py = -4 + Math.sin(a + t * 0.2) * r; a ? c.lineTo(px, py) : c.moveTo(px, py); } c.stroke(); }
    } else {
      c.fillStyle = '#dbc36e';
      c.beginPath(); c.ellipse(7, -4, 4, 3.4, 0, 0, TAU); c.ellipse(15, -3, 3.4, 3, 0, 0, TAU); c.fill();
      c.fillStyle = '#111111'; c.beginPath(); c.arc(8, -3.6, 1.6, 0, TAU); c.arc(16, -2.8, 1.4, 0, TAU); c.fill();
      c.strokeStyle = OUT; c.lineWidth = 2.5; c.beginPath(); c.moveTo(2, -10); c.lineTo(11, -7); c.moveTo(12, -8); c.lineTo(19, -5); c.stroke();
    }
    c.restore();
    if (o.stunned) {
      for (let k = 0; k < 3; k++) {
        const a = t * 0.1 + k * TAU / 3;
        drawStar(c, head.x + Math.cos(a) * 22, head.y - 26 + Math.sin(a) * 6, 5, '#e4d395');
      }
    }
  };

  function drawStar(c, x, y, r, col) {
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath(); c.fill(); c.strokeStyle = OUT; c.lineWidth = 1; c.stroke();
  }
  HL.drawStar = drawStar;

  HL.drawCentipedeFace = function (c, cx, cy, s) {
    c.save(); c.translate(cx, cy); c.scale(s, s);
    c.strokeStyle = OUT; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-14, -26); c.quadraticCurveTo(-30, -56, -44, -54); c.moveTo(14, -26); c.quadraticCurveTo(30, -56, 44, -54); c.stroke();
    c.fillStyle = '#311e15';
    for (const sgn of [-1, 1]) {
      c.beginPath(); c.moveTo(sgn * 10, 18); c.quadraticCurveTo(sgn * 30, 30, sgn * 8, 46); c.quadraticCurveTo(sgn * 16, 30, sgn * 2, 24); c.closePath(); c.fill(); c.stroke();
    }
    const g = c.createLinearGradient(0, -34, 0, 30);
    g.addColorStop(0, '#a3644b'); g.addColorStop(1, '#4f2c21');
    c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, 40, 32, 0, 0, TAU); c.fill(); c.lineWidth = 3.5; c.stroke();
    for (const ex of [-15, 15]) {
      c.fillStyle = '#dbc36e'; c.beginPath(); c.ellipse(ex, -2, 9, 7, 0, 0, TAU); c.fill(); c.lineWidth = 2.5; c.stroke();
      c.fillStyle = '#111111'; c.beginPath(); c.ellipse(ex, -1, 2.5, 5, 0, 0, TAU); c.fill();
    }
    c.lineWidth = 4; c.beginPath(); c.moveTo(-26, -18); c.lineTo(-6, -10); c.moveTo(26, -18); c.lineTo(6, -10); c.stroke();
    c.restore();
  };

  HL.drawWater = function (c, L, camX, camY, t) {
    const x0 = Math.max(0, Math.floor(camX / TS)), x1 = Math.min(L.w - 1, Math.floor((camX + HL.VW) / TS));
    for (let y = 0; y < L.h; y++) for (let x = x0; x <= x1; x++) {
      if (L.grid[y][x] !== '~') continue;
      const px = x * TS, py = y * TS;
      const surface = L.grid[y - 1] && L.grid[y - 1][x] !== '~';
      c.fillStyle = 'rgba(73,116,123,0.55)';
      if (surface) {
        const w1 = Math.sin(t * 0.06 + px * 0.08) * 2.5, w2 = Math.sin(t * 0.06 + (px + TS) * 0.08) * 2.5;
        c.beginPath(); c.moveTo(px, py + 4 + w1); c.lineTo(px + TS, py + 4 + w2); c.lineTo(px + TS, py + TS); c.lineTo(px, py + TS); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(217,238,235,0.85)'; c.lineWidth = 2.5;
        c.beginPath(); c.moveTo(px, py + 4 + w1); c.lineTo(px + TS, py + 4 + w2); c.stroke();
      } else c.fillRect(px, py, TS, TS);
      if (hash(x, y) > 0.8) {
        c.strokeStyle = 'rgba(217,238,235,0.5)'; c.lineWidth = 1.2;
        const by = py + TS - ((t * 0.5 + hash(y, x) * TS) % TS);
        c.beginPath(); c.arc(px + 10 + hash(x, y + 1) * 12, by, 2, 0, TAU); c.stroke();
      }
    }
  };
})();
