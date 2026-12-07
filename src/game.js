// Journey Through Hollow Log - game loop, screens, world map, saving, physics, input and the boss.
(() => {
  const HL = window.HL;
  const { TS, VW, VH } = HL;
  const A = HL.audio;
  const TAU = Math.PI * 2;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

  // ------------------------------------------------------------ screen
  let dpr = 1, scale = 1, offX = 0, offY = 0;
  function resize() {
    dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth, h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    scale = Math.min(w / VW, h / VH);
    offX = (w - VW * scale) / 2; offY = (h - VH * scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  // ------------------------------------------------------------ input
  const KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', KeyZ: 'jump',
    ShiftLeft: 'roll', ShiftRight: 'roll', KeyX: 'roll', ArrowDown: 'roll', KeyS: 'roll',
  };
  const keysHeld = new Set();
  const touchHeld = { left: false, right: false, jump: false, roll: false };
  const pressed = { jump: false, roll: false };
  let showTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  const nameBox = document.getElementById('nameBox');
  const nameInput = document.getElementById('nameInput');

  function held(action) {
    for (const k of keysHeld) if (KEYMAP[k] === action) return true;
    return touchHeld[action];
  }

  window.addEventListener('keydown', e => {
    if (!nameBox.classList.contains('hidden')) return;
    A.init();
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keysHeld.add(e.code);
    const a = KEYMAP[e.code];
    if (a === 'jump' || a === 'roll') pressed[a] = true;
    if (e.code === 'KeyM') A.toggleMute();
    if (state.onKey) state.onKey(e.code);
  });
  window.addEventListener('keyup', e => keysHeld.delete(e.code));
  window.addEventListener('blur', () => { keysHeld.clear(); for (const k in touchHeld) touchHeld[k] = false; });

  const BUTTONS = {
    left: { x: 82, y: 468, r: 46 }, right: { x: 196, y: 468, r: 46 },
    roll: { x: 772, y: 476, r: 42 }, jump: { x: 880, y: 436, r: 54 },
  };
  const MUTE = { x: VW - 34, y: 34, r: 20 }, PAUSE = { x: VW - 82, y: 34, r: 20 };
  const inCircle = (p, b, k = 1) => Math.hypot(p.x - b.x, p.y - b.y) < b.r * k;
  function buttonAt(p) {
    let best = null, bd = 1e9;
    for (const [name, b] of Object.entries(BUTTONS)) {
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      if (d < b.r * 1.35 && d < bd) { bd = d; best = name; }
    }
    return best;
  }
  const pointers = new Map();
  function updateTouchHeld() {
    for (const k in touchHeld) touchHeld[k] = false;
    for (const ptr of pointers.values()) if (ptr.btn) touchHeld[ptr.btn] = true;
  }
  const toLogical = e => ({ x: (e.clientX - offX) / scale, y: (e.clientY - offY) / scale });

  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    A.init();
    if (e.pointerType === 'touch') showTouch = true;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    const p = toLogical(e);
    const ptr = { btn: null };
    pointers.set(e.pointerId, ptr);
    if (inCircle(p, MUTE, 1.3)) { A.toggleMute(); return; }
    if (state === S.play && inCircle(p, PAUSE, 1.3)) { setState(S.pause); return; }
    if (state === S.play && showTouch) {
      const b = buttonAt(p);
      if (b) { ptr.btn = b; if (b === 'jump' || b === 'roll') pressed[b] = true; updateTouchHeld(); return; }
    }
    if (state.onPointerDown) state.onPointerDown(p);
  });
  canvas.addEventListener('pointermove', e => {
    const ptr = pointers.get(e.pointerId);
    const p = toLogical(e);
    if (ptr && ptr.btn) {
      const b = buttonAt(p);
      if ((ptr.btn === 'left' || ptr.btn === 'right') && (b === 'left' || b === 'right')) ptr.btn = b;
      updateTouchHeld();
      return;
    }
    if (state.onPointerMove) state.onPointerMove(p);
  });
  const endPointer = e => {
    const ptr = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    updateTouchHeld();
    if (ptr && !ptr.btn && state.onPointerUp) state.onPointerUp(toLogical(e));
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  // ------------------------------------------------------------ saved progress
  const SAVE_KEY = 'hl_save_v1';
  function readSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (_) { return null; } }
  let save = readSave();
  function writeSave() { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); }
  function freshSave(name) { return { name, unlocked: 0, best: {}, done: {}, lives: 3, worldDone: false }; }
  let heroName = save ? save.name : (localStorage.getItem('hl_name') || '');

  // ------------------------------------------------------------ run and level
  let G = null;
  let T = 0; // global frame counter

  function startLevel(i) {
    G = { idx: i, def: HL.levels[i], lives: save ? save.lives : 3, berries: 0 };
    loadLevel();
    setState(S.play);
  }

  function loadLevel() {
    const def = G.def;
    const L = def.build();
    L.name = `${def.id}  ${def.name}`;
    L.dark = !!def.dark;
    L.camY = def.vertical ? 0.5 : 0.68;
    HL.renderTiles(L);
    G.level = L;
    G.player = { x: 0, y: 0, w: 26, h: 22, vx: 0, vy: 0, onGround: false, facing: 1, mode: 'normal', wallDir: 1,
      rolling: false, rollAng: 0, coyote: 0, jumpBuf: 0, inWater: false, leap: 0, gliding: false, bounce: false,
      invuln: 0, dead: 0, walkT: 0, sq: 1, idleT: 0 };
    G.checkpoint = L.start;
    G.particles = []; G.floaters = [];
    G.hasKey = false; G.hasGlide = false; G.hasFirefly = false; G.dangerT = 0; G.t = 0; G.shake = 0;
    G.spiders = []; G.doors = []; G.items = []; G.npc = null; G.boss = null; G.rainbows = []; G.rainbowT = 0;
    for (const e of L.ents) {
      if (e.type === 'spider') {
        const s = { ...e, cx: e.x * TS + TS / 2, anchorY: e.y * TS, state: 'wait', timer: 0, vy: 0, dead: false, t: 0 };
        s.restY = s.anchorY + 26;
        let ty = e.y; while (ty < L.h && !HL.isSolid(L.grid[ty][e.x])) ty++;
        s.bottomY = ty * TS - 14;
        s.y = s.restY;
        G.spiders.push(s);
      } else if (e.type === 'door' || e.type === 'lock') {
        const h = e.h || (e.type === 'lock' ? 3 : 2);
        G.doors.push({ ...e, solved: false, armed: true, ty1: e.y + h - 1 });
      } else if (e.type === 'npc') {
        G.npc = { ...e, talked: !!(save && save.done[0]) };
      } else if (e.type === 'rainbow') {
        G.rainbows.push({ bx: e.x * TS, by: e.y * TS, rIn: e.rIn * TS, rOut: e.rOut * TS });
      } else if (e.type === 'boss') {
        G.boss = makeBoss(e);
      } else {
        G.items.push({ ...e, taken: false, active: false });
      }
    }
    G.totalBerries = G.items.filter(i => i.type === 'berry').length;
    placePlayer(L.start);
    G.cam = { x: 0, y: 0 };
    updateCamera(true);
  }

  function placePlayer(pt) {
    const p = G.player;
    p.x = pt.x * TS + (TS - p.w) / 2; p.y = (pt.y + 1) * TS - p.h;
    p.vx = p.vy = 0; p.mode = 'normal'; p.rolling = false; p.dead = 0; p.onGround = true; p.gliding = false; p.sq = 1; p.idleT = 0;
  }

  const tile = (tx, ty) => {
    const L = G.level;
    if (tx < 0 || ty < 0 || tx >= L.w || ty >= L.h) return '#';
    return L.grid[ty][tx];
  };
  function setTile(tx, ty, c) { G.level.grid[ty][tx] = c; G.level.dirty = true; }

  function burst(x, y, n, color, speed = 3, life = 40, grav = 0.15, size = 3) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = Math.random() * speed;
      G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * 0.3, life, max: life, color, grav, size: size * (0.6 + Math.random() * 0.6) });
    }
  }
  // cute bits: little hearts or sparkles that float up and fade
  function cuteBurst(x, y, n, shape, color, size = 4) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.8, s = 1 + Math.random() * 1.6;
      G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 45, max: 45, color, grav: -0.01, size: size * (0.7 + Math.random() * 0.6), shape });
    }
  }
  function floater(x, y, text, color = '#f3ecd0') { G.floaters.push({ x, y, text, color, life: 80 }); }

  function crumble(tx, ty) {
    const stack = [[tx, ty]];
    while (stack.length) {
      const [x, y] = stack.pop();
      if (tile(x, y) !== 'x') continue;
      setTile(x, y, ' ');
      burst(x * TS + 16, y * TS + 16, 6, '#937558', 4, 50, 0.3, 4);
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    A.sfx('crumble');
  }

  // ------------------------------------------------------------ collisions
  function moveX(p, dx) {
    if (!dx) return null;
    p.x += dx;
    const y0 = Math.floor(p.y / TS), y1 = Math.floor((p.y + p.h - 0.01) / TS);
    const tx = dx > 0 ? Math.floor((p.x + p.w - 0.01) / TS) : Math.floor(p.x / TS);
    let hit = null;
    for (let ty = y0; ty <= y1; ty++) {
      const c = tile(tx, ty);
      if (!HL.isSolid(c)) continue;
      if (c === 'x' && p.rolling && Math.abs(p.vx) > 3.8) { crumble(tx, ty); continue; }
      if (!hit || c === 'M') hit = { c, tx, ty };
    }
    if (hit) p.x = dx > 0 ? hit.tx * TS - p.w : (hit.tx + 1) * TS;
    return hit;
  }

  function moveY(p, dy) {
    if (!dy) return null;
    const prevBottom = p.y + p.h;
    p.y += dy;
    const x0 = Math.floor(p.x / TS), x1 = Math.floor((p.x + p.w - 0.01) / TS);
    const ty = dy > 0 ? Math.floor((p.y + p.h - 0.01) / TS) : Math.floor(p.y / TS);
    let hit = null;
    for (let tx = x0; tx <= x1; tx++) {
      const c = tile(tx, ty);
      const oneWay = c === '=' && dy > 0 && prevBottom <= ty * TS + 0.5;
      if (HL.isSolid(c) || oneWay) { if (!hit || c === 'M') hit = { c, tx, ty }; }
    }
    if (hit) p.y = dy > 0 ? hit.ty * TS - p.h : (hit.ty + 1) * TS;
    return hit;
  }

  // ------------------------------------------------------------ player
  function updatePlayer() {
    const p = G.player;
    if (p.dead > 0) {
      p.dead--; p.vy += 0.4; p.y += p.vy;
      if (p.dead === 0) afterDeath();
      return;
    }
    if (p.invuln > 0) p.invuln--;
    if (G.rainbowT > 0) {
      G.rainbowT--;
      if (T % 5 === 0) cuteBurst(p.x + p.w / 2 + (Math.random() - 0.5) * 24, p.y + p.h / 2, 1, 'sparkle', HL.RAINBOW[(T / 5) % 6 | 0], 4);
      if (G.rainbowT === 0) floater(p.x + p.w / 2, p.y - 20, 'The rainbow fades...');
    }
    const dir = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
    const jumpHeld = held('jump'), rollHeld = held('roll');
    const jp = pressed.jump, rp = pressed.roll;
    pressed.jump = pressed.roll = false;
    if (jp) p.jumpBuf = 8; else if (p.jumpBuf > 0) p.jumpBuf--;

    const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    const wasInWater = p.inWater;
    p.inWater = tile(Math.floor(cx / TS), Math.floor((p.y + p.h * 0.8) / TS)) === '~';
    if (p.inWater !== wasInWater && (p.vy > 2 || p.leap > 0)) { A.sfx('splash'); burst(cx, cy - 6, 10, 'rgba(208,232,232,0.9)', 3, 30, 0.2, 2.5); }

    p.sq += (1 - p.sq) * 0.2;
    if (p.onGround && p.mode === 'normal' && !p.rolling && !dir && !jumpHeld && !rollHeld && Math.abs(p.vx) < 0.2) {
      p.idleT++;
      if (p.idleT > 420 && p.idleT % 70 === 0) G.floaters.push({ x: p.x + p.w / 2 + 12, y: p.y - 6, text: p.idleT % 140 ? 'z' : 'Z', color: '#d9e5f5', life: 70 });
    } else p.idleT = 0;
    if (p.mode === 'wall') updateWall(p, dir, jp, rp);
    else if (p.mode === 'ceil') updateCeil(p, dir, jp, rp);
    else if (p.mode === 'climb') updateClimb(p, dir, jumpHeld, rollHeld);
    else updateNormal(p, dir, jp, rp, jumpHeld, rollHeld);
    if (p.dead) return;
    interact(p);
  }

  function updateNormal(p, dir, jp, rp, jumpHeld, rollHeld) {
    p.rolling = rollHeld && !p.inWater;
    if (dir) p.facing = dir;
    let maxV = p.rolling ? 6.4 : 3.7, acc = p.rolling ? 0.32 : 0.6;
    if (p.inWater) { maxV = 2.4; acc = 0.3; }
    if (dir) {
      const prevAbs = Math.abs(p.vx);
      p.vx += dir * acc * (p.vx && Math.sign(p.vx) !== dir ? 1.6 : 1);
      // cap at top speed, but let extra speed (from a roll) bleed off gently
      if (Math.abs(p.vx) > maxV) p.vx = Math.sign(p.vx) * Math.max(maxV, Math.min(Math.abs(p.vx), prevAbs - 0.25));
    } else {
      if (p.onGround) p.vx *= p.rolling ? 0.985 : 0.72; else p.vx *= 0.96;
      if (Math.abs(p.vx) > maxV) p.vx *= 0.95;
      if (Math.abs(p.vx) < 0.05) p.vx = 0;
    }

    if (p.onGround) p.coyote = 7; else if (p.coyote > 0) p.coyote--;
    p.gliding = false;
    if (p.leap > 0) p.leap--;
    if (p.inWater) {
      const head = tile(Math.floor((p.x + p.w / 2) / TS), Math.floor((p.y - 4) / TS));
      const atSurface = head !== '~' && !HL.isSolid(head);
      if (p.leap === 0 && atSurface && (jp || jumpHeld)) { p.vy = -9.5; p.leap = 12; p.sq = 1.2; A.sfx('jump'); }
      else if (jp) p.vy = Math.min(p.vy, -3);
      if (jumpHeld) p.vy -= 0.28;
      p.vy += 0.12;
      if (p.leap === 0) p.vy = clamp(p.vy, -3.2, 1.8);
    } else {
      if (p.jumpBuf > 0 && p.coyote > 0) {
        p.vy = -11; p.onGround = false; p.coyote = 0; p.jumpBuf = 0; p.bounce = false; p.sq = 1.25; A.sfx('jump');
      }
      if (!jumpHeld && p.vy < -4 && !p.bounce && p.leap === 0) p.vy = -4;
      if (p.vy > 0) p.bounce = false;
      p.vy = Math.min(p.vy + 0.55, 12);
      if (G.hasGlide && jumpHeld && p.vy > 1.8 && !p.rolling && !p.onGround) {
        p.vy = 1.8; p.gliding = true;
        if (Math.abs(p.vx) > 2.6) p.vx = Math.sign(p.vx) * 2.6;
      }
    }

    if (jumpHeld && !p.onGround && !p.rolling && !p.inWater && grabRainbow(p)) return;
    const hx = moveX(p, p.vx);
    if (hx) {
      if (hx.c === 'M' && dir && dir === Math.sign(p.vx || dir) && !p.rolling && !p.inWater) {
        p.mode = 'wall'; p.wallDir = dir; p.vx = 0; p.vy = 0; return;
      }
      p.vx = 0;
    }
    const wasGround = p.onGround;
    p.onGround = false;
    const fallSpeed = p.vy;
    const hy = moveY(p, p.vy);
    if (hy) {
      if (fallSpeed > 0) {
        p.onGround = true;
        if (!wasGround && fallSpeed > 3) p.sq = Math.max(0.68, 1 - fallSpeed * 0.035);
        if (!wasGround && fallSpeed > 7) burst(p.x + p.w / 2, p.y + p.h, 6, '#7d6a57', 2, 25, 0.1, 2.5);
      } else if (hy.c === 'M' && !p.rolling && !p.inWater) {
        p.mode = 'ceil'; p.vy = 0; p.vx = 0; return;
      }
      p.vy = 0;
    }
    p.rollAng += p.vx / 11;
    p.walkT += Math.abs(p.vx) * 0.6;
  }

  function updateWall(p, dir, jp, rp) {
    p.facing = p.wallDir; p.rolling = false;
    if (jp) { p.mode = 'normal'; p.vx = -p.wallDir * 4.5; p.vy = -9.5; p.facing = -p.wallDir; p.bounce = true; A.sfx('jump'); return; }
    if (rp || dir === -p.wallDir) { p.mode = 'normal'; p.vx = -p.wallDir; return; }
    p.vy = dir === p.wallDir ? -2.4 : 0;
    const probeX = p.wallDir > 0 ? p.x + p.w + 1 : p.x - 1;
    const ptx = Math.floor(probeX / TS);
    if (tile(ptx, Math.floor((p.y + p.h * 0.5) / TS)) !== 'M') {
      const footTy = Math.floor((p.y + p.h + 2) / TS);
      if (tile(ptx, footTy) === 'M' && !HL.isSolid(tile(ptx, footTy - 1))) {
        // pull up over the top of the wall
        p.y = footTy * TS - p.h;
        p.x = p.wallDir > 0 ? ptx * TS + 2 : (ptx + 1) * TS - p.w - 2;
        p.vx = p.wallDir; p.vy = 0;
      }
      p.mode = 'normal';
      return;
    }
    const hy = moveY(p, p.vy);
    if (hy && p.vy < 0) { if (hy.c === 'M') p.mode = 'ceil'; p.vy = 0; }
    p.walkT += Math.abs(p.vy) * 0.6;
  }

  function updateCeil(p, dir, jp, rp) {
    p.rolling = false;
    if (jp || rp) { p.mode = 'normal'; p.vy = 0.5; return; }
    if (dir) p.facing = dir;
    p.vx = dir * 2.4;
    if (moveX(p, p.vx)) p.vx = 0;
    const ty = Math.floor((p.y - 1) / TS);
    if (tile(Math.floor((p.x + 5) / TS), ty) !== 'M' && tile(Math.floor((p.x + p.w - 5) / TS), ty) !== 'M') {
      p.mode = 'normal'; p.vy = 0;
    }
    p.walkT += Math.abs(p.vx) * 0.6;
  }

  // ------------------------------------------------------------ rainbows: jump into one holding JUMP to grab it,
  // then JUMP climbs towards the top, ROLL climbs back down, left and right go along it
  function rainbowAt(p) {
    const x = p.x + p.w / 2, y = p.y + p.h / 2;
    for (const rb of G.rainbows) {
      if (y > rb.by) continue;
      const d = Math.hypot(x - rb.bx, y - rb.by);
      if (d >= rb.rIn - 6 && d <= rb.rOut + 6) return rb;
    }
    return null;
  }
  const climbLimit = (p, rb) => Math.asin(Math.min(1, (p.h / 2 + 1) / ((rb.rIn + rb.rOut) / 2)));
  function grabRainbow(p) {
    const rb = rainbowAt(p);
    if (!rb) return false;
    const lim = climbLimit(p, rb);
    p.rb = rb; p.th = clamp(Math.atan2(rb.by - (p.y + p.h / 2), p.x + p.w / 2 - rb.bx), lim, Math.PI - lim);
    p.mode = 'climb'; p.vx = p.vy = 0; p.gliding = false; p.rolling = false;
    placeOnRainbow(p);
    return true;
  }
  function placeOnRainbow(p) {
    const rb = p.rb, r = (rb.rIn + rb.rOut) / 2;
    p.x = rb.bx + Math.cos(p.th) * r - p.w / 2; p.y = rb.by - Math.sin(p.th) * r - p.h / 2;
  }
  function updateClimb(p, dir, jumpHeld, rollHeld) {
    const rb = p.rb, r = (rb.rIn + rb.rOut) / 2, sp = 2.4 / r, top = Math.PI / 2;
    const left = p.th > top; // angle runs from PI at the left foot to 0 at the right foot
    let d = 0;
    if (dir) d = -dir * sp;
    else if (jumpHeld) d = left ? -sp : sp;
    else if (rollHeld) d = left ? sp : -sp;
    // climbing up stops at the very top; carry on with left or right
    if (!dir && jumpHeld && (p.th - top) * (p.th + d - top) < 0) d = top - p.th;
    p.th += d;
    if (d) { p.facing = d < 0 ? 1 : -1; p.walkT += Math.abs(d) * r * 0.6; }
    p.onGround = false; p.vx = p.vy = 0;
    const lim = climbLimit(p, rb);
    if (p.th < lim || p.th > Math.PI - lim) { p.th = clamp(p.th, lim, Math.PI - lim); placeOnRainbow(p); p.mode = 'normal'; return; }
    placeOnRainbow(p);
  }

  function hurt() {
    const p = G.player;
    if (p.invuln > 0 || p.dead || G.rainbowT > 0) return;
    p.dead = 55; p.vy = -7; p.mode = 'normal'; p.rolling = false;
    A.sfx('hurt');
    burst(p.x + p.w / 2, p.y + p.h / 2, 14, '#cdd3d9', 4, 40, 0.15, 3);
    G.lives--;
  }

  function afterDeath() {
    if (G.lives <= 0) { setState(S.gameover); return; }
    placePlayer(G.checkpoint);
    G.player.invuln = 90; G.rainbowT = 0;
    for (const s of G.spiders) if (!s.dead) { s.state = 'wait'; s.y = s.restY; s.vy = 0; s.timer = 0; }
    if (G.boss && !G.boss.dead) resetBoss();
    updateCamera(true);
  }

  function interact(p) {
    const box = { x: p.x + 3, y: p.y + 3, w: p.w - 6, h: p.h - 4 };
    // thorns
    if (p.invuln === 0) {
      const x0 = Math.floor(box.x / TS), x1 = Math.floor((box.x + box.w) / TS);
      const y0 = Math.floor(box.y / TS), y1 = Math.floor((box.y + box.h) / TS);
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        if (tile(tx, ty) === '^' && overlap(box, { x: tx * TS + 3, y: ty * TS + 12, w: TS - 6, h: TS - 12 })) { hurt(); return; }
      }
    }
    // spiders: roll into them fast or land on them from above, otherwise they hurt
    for (const s of G.spiders) {
      if (s.dead) continue;
      const sb = { x: s.cx - 11, y: s.y - 14, w: 22, h: 26 };
      if (!overlap(box, sb)) continue;
      const stomp = p.vy > 1 && p.y + p.h - p.vy <= s.y - 6;
      if ((p.rolling && Math.abs(p.vx) > 3.4) || stomp || G.rainbowT > 0) {
        s.dead = true; s.vy = -6; s.vx = (p.vx >= 0 ? 1 : -1) * 3;
        A.sfx('stomp');
        burst(s.cx, s.y, 10, '#dad5e3', 3, 30, 0.1, 2); cuteBurst(s.cx, s.y - 10, 3, 'sparkle', '#eee6b9', 5);
        if (stomp) { p.vy = -8; p.bounce = true; }
      } else if (p.invuln === 0) { hurt(); return; }
    }
    if (G.boss && bossTouch(p, box)) return;
    // pick-ups
    const pc = { x: p.x + p.w / 2, y: p.y + p.h / 2 };
    for (const it of G.items) {
      if (it.taken && it.type !== 'checkpoint') continue;
      const ix = it.x * TS + TS / 2, iy = it.y * TS + TS / 2;
      if (it.type === 'checkpoint') {
        if (G.checkpoint !== it && Math.abs(pc.x - ix) < 20 && Math.abs(pc.y - iy) < 30) {
          G.checkpoint = it;
          for (const o of G.items) if (o.type === 'checkpoint') o.active = false;
          it.active = true;
          A.sfx('checkpoint'); burst(ix, iy - 10, 16, '#e1c488', 3, 45, 0.02, 2.5); cuteBurst(ix, iy - 20, 4, 'sparkle', '#f3edce', 5);
          floater(ix, iy - 46, 'Checkpoint!');
        }
        continue;
      }
      if (it.type === 'sign') continue;
      if (Math.hypot(pc.x - ix, pc.y - iy) > 24) continue;
      it.taken = true;
      if (it.type === 'berry') {
        G.berries++; A.sfx('berry'); burst(ix, iy, 6, '#9f6b92', 2, 25, 0.05, 2); cuteBurst(ix, iy - 4, 1, 'heart', '#e9a5ba', 4);
        if (G.berries % 50 === 0) { G.lives++; A.sfx('life'); floater(ix, iy - 20, '+1 life!'); }
      } else if (it.type === 'goldberry') {
        G.lives++; A.sfx('life'); burst(ix, iy, 16, '#cbae57', 3, 40, 0.05, 2.5); cuteBurst(ix, iy, 5, 'heart', '#e495ad', 5); floater(ix, iy - 20, '+1 life!');
      } else if (it.type === 'key') {
        G.hasKey = true; A.sfx('key'); floater(ix, iy - 20, 'A key! It opens a locked door.');
      } else if (it.type === 'dandelion') {
        G.hasGlide = true; A.sfx('key'); floater(ix, iy - 30, 'Dandelion glide!');
      } else if (it.type === 'rainbowheart') {
        G.rainbowT = 600; A.sfx('life'); cuteBurst(ix, iy, 8, 'heart', '#e495ad', 5);
        floater(ix, iy - 30, 'Rainbow power! Nothing can hurt you for a bit');
      } else if (it.type === 'firefly') {
        G.hasFirefly = true; A.sfx('key'); floater(ix, iy - 30, 'Firefly glow!');
      }
    }
    // doors
    for (const d of G.doors) {
      if (d.solved) continue;
      const r = { x: d.x * TS - 8, y: d.y * TS, w: TS + 16, h: (d.ty1 - d.y + 1) * TS };
      const touching = overlap(box, r);
      if (!touching) {
        if (!d.armed && Math.abs(pc.x - (d.x * TS + TS / 2)) > 70) d.armed = true;
        continue;
      }
      if (!d.armed) continue;
      d.armed = false;
      if (d.type === 'lock') {
        if (G.hasKey) openDoor(d);
        else { A.sfx('locked'); floater(d.x * TS + 16, d.y * TS - 14, 'Locked. There must be a key somewhere...'); }
      } else {
        S.puzzle.door = d;
        S.puzzle.pz = d.kind === 'maze' ? new HL.MazePuzzle(d.seed, d.size || 12, d)
          : d.kind === 'link' ? new HL.LinkPuzzle(d.seed, d.size || 6)
          : new HL.DotsPuzzle(d.seed, d.shape, d.count, d.decoys, d);
        setState(S.puzzle);
        return;
      }
    }
    // the neighbour
    const n = G.npc;
    if (n && !n.talked && Math.abs(pc.x - (n.x * TS + 16)) < 80) {
      n.talked = true;
      S.dialog.start(openingTalk());
      return;
    }
    // daylight: the way out
    const ex = G.level.exit;
    if (overlap(box, { x: ex.x * TS + 10, y: ex.y * TS, w: ex.w * TS - 10, h: ex.h * TS })) completeLevel();
  }

  function openDoor(d) {
    d.solved = true;
    for (let ty = d.y; ty <= d.ty1; ty++) setTile(d.x, ty, ' ');
    A.sfx('door');
    burst(d.x * TS + 16, d.y * TS + 32, 20, '#b39772', 3, 50, 0.2, 3.5);
  }

  function updateSpiders() {
    const p = G.player, pcx = p.x + p.w / 2, pcy = p.y + p.h / 2;
    for (const s of G.spiders) {
      s.t++;
      if (s.dead) { s.vy += 0.4; s.y += s.vy; s.cx += s.vx; continue; }
      if (s.state === 'wait') {
        // drops when you come close, and on a steady rhythm while on screen, so it can be watched and timed
        s.y += (s.restY - s.y) * 0.1;
        s.timer++;
        const onScreen = s.cx > G.cam.x - 40 && s.cx < G.cam.x + VW + 40 && s.y > G.cam.y - 60 && s.y < G.cam.y + VH + 60;
        if (!p.dead && ((Math.abs(pcx - s.cx) < 80 && pcy > s.y) || (onScreen && s.timer > 150))) { s.state = 'tell'; s.timer = 20; }
      } else if (s.state === 'tell') {
        if (--s.timer <= 0) { s.state = 'drop'; s.vy = 0; }
      } else if (s.state === 'drop') {
        s.vy = Math.min(s.vy + 0.7, 9); s.y += s.vy;
        if (s.y >= s.bottomY) { s.y = s.bottomY; s.state = 'pause'; s.timer = 45; }
      } else if (s.state === 'pause') {
        if (--s.timer <= 0) s.state = 'up';
      } else if (s.state === 'up') {
        s.y -= 1.8 + Math.max(0, (s.y - s.restY) / 200);
        if (s.y <= s.restY) { s.y = s.restY; s.state = 'cool'; s.timer = 50; }
      } else if (s.state === 'cool') {
        if (--s.timer <= 0) { s.state = 'wait'; s.timer = 0; }
      }
    }
  }

  // ------------------------------------------------------------ Gnasher the centipede (World 1 boss)
  const SEGS = 9, SEG_GAP = 10; // trail points between body segments (a point every 2px)
  function makeBoss(e) {
    const b = { x0: e.x0 * TS, x1: (e.x1 + 1) * TS, gateX: e.gateX, exitGateX: e.exitGateX, fy: e.fy,
      startX: e.x * TS, floorY: e.fy * TS, hp: 3, dead: false, deadT: 0 };
    resetBossState(b);
    return b;
  }
  function resetBossState(b) {
    b.hx = b.startX; b.hy = b.floorY - 15; b.dir = -1; b.state = 'idle'; b.timer = 0; b.hp = 3; b.flash = 0; b.t = 0; b.active = false;
    b.trail = [];
    for (let i = 0; i < 120; i++) b.trail.push({ x: b.hx - b.dir * (119 - i) * 2, y: b.hy });
  }
  function resetBoss() {
    const b = G.boss;
    resetBossState(b);
    for (let ty = b.fy - 3; ty <= b.fy - 1; ty++) setTile(b.gateX, ty, ' ');
  }
  function moveHead(b, dx, dy) {
    b.hx += dx; b.hy += dy;
    let last = b.trail[b.trail.length - 1];
    let d = Math.hypot(b.hx - last.x, b.hy - last.y);
    while (d >= 2) {
      const nx = last.x + (b.hx - last.x) * 2 / d, ny = last.y + (b.hy - last.y) * 2 / d;
      last = { x: nx, y: ny }; b.trail.push(last);
      d = Math.hypot(b.hx - last.x, b.hy - last.y);
    }
    if (b.trail.length > 200) b.trail.splice(0, b.trail.length - 200);
  }
  function bossSegments(b) {
    const out = [];
    for (let k = 1; k <= SEGS; k++) {
      const q = b.trail[Math.max(0, b.trail.length - 1 - k * SEG_GAP)];
      out.push({ x: q.x, y: b.floorY - 13 + (q.y - (b.floorY - 15)) * 0.6 });
    }
    return out;
  }
  function updateBoss() {
    const b = G.boss;
    if (!b) return;
    b.t++;
    if (b.flash > 0) b.flash--;
    if (b.dead) { b.deadT++; return; }
    const p = G.player;
    switch (b.state) {
      case 'idle':
        if (!p.dead && p.x > b.x0 + 3 * TS) {
          for (let ty = b.fy - 3; ty <= b.fy - 1; ty++) setTile(b.gateX, ty, '#');
          b.active = true; b.state = 'roar'; b.timer = 70;
          G.shake = 10; A.sfx('door');
          S.dialog.start(bossIntro());
        }
        break;
      case 'roar':
        if (--b.timer <= 0) b.state = 'charge';
        break;
      case 'charge': {
        const sp = 3.4 + (3 - b.hp) * 1.1;
        moveHead(b, b.dir * sp, (b.floorY - 15 - b.hy) * 0.3);
        if (b.dir < 0 && b.hx - 20 <= b.x0) { b.hx = b.x0 + 20; stunBoss(b); }
        else if (b.dir > 0 && b.hx + 20 >= b.x1) { b.hx = b.x1 - 20; stunBoss(b); }
        break;
      }
      case 'stunned':
        if (--b.timer <= 0) { b.state = 'recover'; b.timer = 40; }
        break;
      case 'recover': {
        b.timer--;
        const k = 1 - b.timer / 40;
        moveHead(b, -b.dir * 1.2, (b.floorY - 15 - Math.sin(k * Math.PI) * 28) - b.hy);
        if (b.timer <= 0) { b.dir *= -1; b.state = 'roar'; b.timer = 55 - (3 - b.hp) * 12; A.sfx('locked'); }
        break;
      }
    }
  }
  function stunBoss(b) {
    b.state = 'stunned'; b.timer = [150, 120, 100][3 - b.hp] || 100;
    G.shake = 14; A.sfx('crumble');
    burst(b.hx + b.dir * 18, b.floorY - 10, 16, '#937558', 4, 45, 0.25, 4);
    cuteBurst(b.hx, b.hy - 26, 3, 'sparkle', '#eee6b9', 5);
    if (!b.hinted) { b.hinted = true; G.floaters.push({ x: b.hx - b.dir * 60, y: b.floorY - 90, text: "It's dizzy! Jump on its head!", color: '#c8e0ac', life: 150 }); }
  }
  function hitBoss(b) {
    b.hp--; b.flash = 40; G.shake = 10;
    A.sfx('stomp'); burst(b.hx, b.hy, 14, '#dbc36e', 4, 40, 0.1, 3);
    if (b.hp <= 0) {
      b.dead = true; b.state = 'dead';
      for (let ty = b.fy - 3; ty <= b.fy - 1; ty++) setTile(b.exitGateX, ty, ' ');
      A.sfx('win');
      for (const s of bossSegments(b)) burst(s.x, s.y, 6, '#b17455', 3, 50, 0.2, 3);
      S.dialog.start(bossOutro());
    } else { b.state = 'recover'; b.timer = 40; }
  }
  // returns true if the player was hurt (so the rest of interact can stop)
  function bossTouch(p, box) {
    const b = G.boss;
    if (b.dead || !b.active) return false;
    const head = { x: b.hx - 18, y: b.hy - 14, w: 36, h: 28 };
    if (overlap(box, head)) {
      if (b.state === 'stunned') {
        const stomp = p.vy > 1 && p.y + p.h - p.vy <= b.hy - 6;
        if (stomp || (p.rolling && Math.abs(p.vx) > 3)) {
          hitBoss(b);
          p.vy = -8; p.bounce = true; p.vx = -b.dir * 4;
          return false;
        }
      } else if (p.invuln === 0) { hurt(); return true; }
    }
    if ((b.state === 'charge' || b.state === 'roar') && p.invuln === 0) {
      for (const s of bossSegments(b)) {
        if (overlap(box, { x: s.x - 12, y: s.y - 11, w: 24, h: 22 })) { hurt(); return true; }
      }
    }
    return false;
  }
  function drawBoss() {
    const b = G.boss;
    if (!b) return;
    if (b.dead) {
      if (b.deadT > 70) return;
      ctx.globalAlpha = 1 - b.deadT / 70;
    }
    const segs = bossSegments(b);
    HL.drawCentipede(ctx, { x: b.hx, y: b.hy }, segs, b.dir, b.t, {
      moving: b.state === 'charge', stunned: b.state === 'stunned', flash: b.flash > 0 && Math.floor(b.flash / 4) % 2 === 0,
      rear: b.state === 'roar' ? 0.25 + Math.sin(b.t * 0.5) * 0.08 : 0,
    });
    ctx.globalAlpha = 1;
  }

  function updateCamera(snap) {
    const p = G.player, L = G.level;
    const tx = clamp(p.x + p.w / 2 - VW / 2 + p.facing * 70, 0, Math.max(0, L.w * TS - VW));
    const ty = clamp(p.y + p.h / 2 - VH * L.camY, 0, Math.max(0, L.h * TS - VH));
    if (snap) { G.cam.x = tx; G.cam.y = ty; }
    else { G.cam.x += (tx - G.cam.x) * 0.1; G.cam.y += (ty - G.cam.y) * 0.12; }
  }

  function updateMood() {
    const p = G.player, pcx = p.x + p.w / 2, pcy = p.y + p.h / 2;
    let danger = (G.boss && G.boss.active && !G.boss.dead) ||
      G.spiders.some(s => !s.dead && Math.abs(s.cx - pcx) < 230 && Math.abs(s.y - pcy) < 300);
    if (!danger) {
      const tx = Math.floor(pcx / TS), ty = Math.floor((p.y + p.h) / TS);
      for (let x = tx - 3; x <= tx + 3 && !danger; x++) for (let y = ty - 1; y <= ty + 2; y++) if (tile(x, y) === '^') { danger = true; break; }
    }
    if (danger) G.dangerT = 100; else if (G.dangerT > 0) G.dangerT--;
    A.setMood(G.dangerT > 0 ? 'tense' : 'calm');
  }

  function updateEffects() {
    for (const q of G.particles) { q.x += q.vx; q.y += q.vy; q.vy += q.grav; q.life--; }
    G.particles = G.particles.filter(q => q.life > 0);
    for (const f of G.floaters) { f.y -= 0.5; f.life--; }
    G.floaters = G.floaters.filter(f => f.life > 0);
    if (G.shake > 0) G.shake--;
    if (G.level.dirty) HL.renderTiles(G.level);
  }

  // ------------------------------------------------------------ drawing the world
  const darkCv = document.createElement('canvas');
  darkCv.width = VW; darkCv.height = VH;
  const dctx = darkCv.getContext('2d');
  function drawDarkness(cx, cy) {
    dctx.globalCompositeOperation = 'source-over';
    dctx.clearRect(0, 0, VW, VH);
    dctx.fillStyle = 'rgba(5,3,2,0.95)'; dctx.fillRect(0, 0, VW, VH);
    dctx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r) => {
      x -= cx; y -= cy;
      if (x < -r || x > VW + r || y < -r || y > VH + r) return;
      const g = dctx.createRadialGradient(x, y, r * 0.2, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = g; dctx.beginPath(); dctx.arc(x, y, r, 0, TAU); dctx.fill();
    };
    const p = G.player;
    hole(p.x + p.w / 2, p.y + p.h / 2, G.hasFirefly ? 210 + Math.sin(T * 0.1) * 6 : 80);
    for (const it of G.items) {
      if (it.type === 'checkpoint') hole(it.x * TS + 16, it.y * TS + 6, it.active ? 110 : 60);
      if (it.type === 'firefly' && !it.taken) hole(it.x * TS + 16, it.y * TS + 16, 80);
    }
    const ex = G.level.exit;
    hole((ex.x + ex.w / 2) * TS, (ex.y + ex.h / 2) * TS, 220);
    ctx.drawImage(darkCv, 0, 0);
  }

  function drawWorld() {
    const L = G.level, cam = G.cam, p = G.player, t = T;
    const sh = G.shake > 0 ? (Math.random() - 0.5) * G.shake : 0;
    const cx = Math.round(cam.x + sh), cy = Math.round(cam.y + sh * 0.6);
    HL.drawLogBackground(ctx, cx, cy, t);
    ctx.save();
    ctx.translate(-cx, -cy);
    const ex = L.exit;
    HL.drawExitLight(ctx, ex.x * TS, ex.y * TS, ex.w * TS, ex.h * TS, t);
    ctx.drawImage(L.tileCanvas, cx, cy, VW, VH, cx, cy, VW, VH);

    const visible = (x, y) => x > cx - 120 && x < cx + VW + 120 && (y === undefined || (y > cy - 120 && y < cy + VH + 120));
    for (const rb of G.rainbows) if (rb.bx + rb.rOut > cx - 40 && rb.bx - rb.rOut < cx + VW + 40) HL.drawRainbow(ctx, rb.bx, rb.by, rb.rIn, rb.rOut, t);
    for (const it of G.items) {
      const ix = it.x * TS + TS / 2, iy = it.y * TS + TS / 2;
      if (!visible(ix, iy)) continue;
      if (it.type === 'sign') HL.drawSign(ctx, ix, (it.y + 1) * TS, it.text);
      else if (it.type === 'checkpoint') HL.drawMushroom(ctx, ix, (it.y + 1) * TS, it.active, t);
      else if (it.taken) continue;
      else if (it.type === 'berry') HL.drawBerry(ctx, ix, iy, t, false);
      else if (it.type === 'goldberry') HL.drawBerry(ctx, ix, iy, t, true);
      else if (it.type === 'key') HL.drawKey(ctx, ix, iy, t, 1.2);
      else if (it.type === 'dandelion') HL.drawDandelion(ctx, ix, iy, t, 1.2);
      else if (it.type === 'firefly') HL.drawFirefly(ctx, ix, iy + Math.sin(t * 0.05) * 4, t, 1.2);
      else if (it.type === 'rainbowheart') HL.drawRainbowHeart(ctx, ix, iy, t, 1);
    }
    for (const d of G.doors) {
      if (d.solved || !visible(d.x * TS, d.y * TS)) continue;
      const h = (d.ty1 - d.y + 1) * TS;
      const near = Math.abs(p.x + p.w / 2 - (d.x * TS + 16)) < 120 && Math.abs(p.y - d.y * TS) < 120;
      HL.drawDoor(ctx, d.x * TS - 4, d.y * TS, TS + 8, h, d.type === 'lock' ? 'lock' : d.kind, near, t);
    }
    if (G.npc) {
      const n = G.npc;
      HL.drawSnail(ctx, n.x * TS + 16, (n.y + 1) * TS, t, -1);
      if (!n.talked) HL.text(ctx, '!', n.x * TS + 22, n.y * TS - 34 + Math.sin(t * 0.1) * 3, 22, '#e8d5a1');
    }
    for (const s of G.spiders) {
      if (!visible(s.cx, s.y) || s.y > L.h * TS + 40) continue;
      const shake = s.state === 'tell' ? Math.sin(s.t * 1.7) * 2.5 : 0;
      HL.drawSpider(ctx, s.cx + shake, s.y, s.t, s.anchorY, s.dead);
    }
    drawBoss();

    // the hero
    if (G.rainbowT > 0 && !(G.rainbowT < 120 && Math.floor(T / 6) % 2 === 0)) {
      const hx = p.x + p.w / 2, hy = p.y + p.h / 2;
      HL.RAINBOW.forEach((col, i) => {
        ctx.strokeStyle = col; ctx.globalAlpha = 0.55; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(hx, hy, 22 + i * 3 + Math.sin(T * 0.2 + i) * 1.5, 0, TAU); ctx.stroke();
      });
      ctx.globalAlpha = 1;
    }
    if (!(p.invuln > 0 && Math.floor(T / 4) % 2 === 0)) {
      const mode = p.mode === 'wall' ? 'wall' : p.mode === 'ceil' ? 'ceil' : p.rolling ? 'ball' : 'walk';
      let ox = p.x + p.w / 2, oy = p.y + p.h - 11;
      if (mode === 'wall') { ox = p.wallDir > 0 ? p.x + p.w - 11 : p.x + 11; oy = p.y + p.h / 2; }
      if (mode === 'ceil') oy = p.y + 11;
      HL.drawWoodlouse(ctx, {
        x: ox, y: oy, facing: p.facing, mode, wallDir: p.wallDir, t: p.walkT, roll: p.rollAng,
        walking: (mode === 'walk' && Math.abs(p.vx) > 0.3) || (mode !== 'walk' && mode !== 'ball'),
        expr: p.dead ? 'shocked' : G.dangerT > 0 ? 'determined' : p.idleT > 420 ? 'sleepy' : 'happy', glide: p.gliding,
        sq: mode === 'walk' ? p.sq : 1, blink: T % 230 < 7,
      });
      if (G.hasFirefly) HL.drawFirefly(ctx, p.x + p.w / 2 + Math.cos(T * 0.05) * 20, p.y - 14 + Math.sin(T * 0.1) * 6, T, 0.8);
    }
    HL.drawWater(ctx, L, cx, cy, t);
    for (const q of G.particles) {
      ctx.globalAlpha = Math.min(1, q.life / q.max * 1.5);
      if (q.shape === 'heart') HL.drawHeart(ctx, q.x, q.y, q.size * 1.6, q.color, false);
      else if (q.shape === 'sparkle') { ctx.fillStyle = q.color; HL.drawSparkle(ctx, q.x, q.y, q.size * 1.4); }
      else { ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, TAU); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    if (L.dark) drawDarkness(cx, cy);
    ctx.save(); ctx.translate(-cx, -cy);
    for (const f of G.floaters) {
      ctx.globalAlpha = Math.min(1, f.life / 20);
      HL.text(ctx, f.text, f.x, f.y, 15, f.color);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    HL.drawVignette(ctx);
  }

  function drawHUD() {
    HL.roundRect(ctx, 12, 12, 276, 44, 12);
    ctx.fillStyle = 'rgba(31,21,16,0.7)'; ctx.fill();
    HL.drawWoodlouse(ctx, { x: 36, y: 34, mode: 'ball', roll: 0, scale: 0.9 });
    HL.text(ctx, '× ' + G.lives, 58, 35, 20, '#f7f0de', 'left');
    // keep the berry count clear of the lives, however many lives there are
    ctx.font = 'bold 20px "Trebuchet MS", "Segoe UI", sans-serif';
    const bx = Math.max(122, 58 + ctx.measureText('× ' + G.lives).width + 18);
    HL.drawBerry(ctx, bx, 33, 0, false);
    HL.text(ctx, `${G.berries}/${G.totalBerries}`, bx + 16, 35, 20, '#f7f0de', 'left');
    let ix = bx + 92;
    if (G.hasKey) { HL.drawKey(ctx, ix, 34, 0, 1); ix += 26; }
    if (G.hasGlide) { HL.drawDandelion(ctx, ix, 36, T, 0.75); ix += 26; }
    if (G.hasFirefly) HL.drawFirefly(ctx, ix, 34, T, 0.7);
    if (G.rainbowT > 0) {
      HL.drawRainbowHeart(ctx, 30, 76, T, 0.7);
      const w = 150 * G.rainbowT / 600;
      HL.roundRect(ctx, 48, 70, 154, 12, 6); ctx.fillStyle = 'rgba(31,21,16,0.7)'; ctx.fill();
      HL.RAINBOW.forEach((col, i) => { ctx.fillStyle = col; ctx.fillRect(50, 72 + i * 1.34, w, 1.5); });
    }
    HL.text(ctx, G.level.name, VW / 2, 30, 18, '#f0e2c4');
    const b = G.boss;
    if (b && b.active && !b.dead) {
      HL.text(ctx, 'Gnasher', VW / 2 - 60, 58, 15, '#e8b8a1', 'right');
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i < b.hp ? '#b17455' : 'rgba(52,34,28,0.7)';
        ctx.beginPath(); ctx.ellipse(VW / 2 - 40 + i * 30, 58, 12, 9, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = HL.OUT; ctx.lineWidth = 2; ctx.stroke();
      }
    }
    drawRoundButton(PAUSE, () => { ctx.fillStyle = '#f7f0de'; ctx.fillRect(PAUSE.x - 6, PAUSE.y - 7, 4, 14); ctx.fillRect(PAUSE.x + 2, PAUSE.y - 7, 4, 14); });
  }

  function drawRoundButton(b, icon, active) {
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fillStyle = active ? 'rgba(234,213,171,0.45)' : 'rgba(31,21,16,0.6)'; ctx.fill();
    ctx.strokeStyle = 'rgba(246,237,219,0.55)'; ctx.lineWidth = 2.5; ctx.stroke();
    icon();
  }

  function drawMute() {
    drawRoundButton(MUTE, () => {
      const x = MUTE.x, y = MUTE.y;
      ctx.fillStyle = '#f7f0de';
      ctx.beginPath(); ctx.moveTo(x - 9, y - 4); ctx.lineTo(x - 4, y - 4); ctx.lineTo(x + 2, y - 9); ctx.lineTo(x + 2, y + 9); ctx.lineTo(x - 4, y + 4); ctx.lineTo(x - 9, y + 4); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#f7f0de'; ctx.lineWidth = 2;
      if (A.muted) { ctx.beginPath(); ctx.moveTo(x + 5, y - 5); ctx.lineTo(x + 11, y + 5); ctx.moveTo(x + 11, y - 5); ctx.lineTo(x + 5, y + 5); ctx.stroke(); }
      else { ctx.beginPath(); ctx.arc(x + 3, y, 7, -0.8, 0.8); ctx.stroke(); }
    });
  }

  function drawTouch() {
    const arrow = (b, d) => () => {
      ctx.fillStyle = '#f7f0de'; ctx.beginPath();
      ctx.moveTo(b.x + d * 14, b.y); ctx.lineTo(b.x - d * 10, b.y - 16); ctx.lineTo(b.x - d * 10, b.y + 16); ctx.closePath(); ctx.fill();
    };
    drawRoundButton(BUTTONS.left, arrow(BUTTONS.left, -1), touchHeld.left);
    drawRoundButton(BUTTONS.right, arrow(BUTTONS.right, 1), touchHeld.right);
    drawRoundButton(BUTTONS.roll, () => {
      HL.drawWoodlouse(ctx, { x: BUTTONS.roll.x, y: BUTTONS.roll.y - 6, mode: 'ball', roll: T * 0.05, scale: 0.9 });
      HL.text(ctx, 'ROLL', BUTTONS.roll.x, BUTTONS.roll.y + 20, 12, '#f7f0de', 'center', null);
    }, touchHeld.roll);
    drawRoundButton(BUTTONS.jump, () => {
      const b = BUTTONS.jump;
      ctx.fillStyle = '#f7f0de'; ctx.beginPath(); ctx.moveTo(b.x, b.y - 22); ctx.lineTo(b.x - 16, b.y - 2); ctx.lineTo(b.x + 16, b.y - 2); ctx.closePath(); ctx.fill();
      HL.text(ctx, 'JUMP', b.x, b.y + 18, 13, '#f7f0de', 'center', null);
    }, touchHeld.jump);
  }

  function panel(lines, sub) {
    ctx.fillStyle = 'rgba(15,10,6,0.72)'; ctx.fillRect(0, 0, VW, VH);
    lines.forEach((l, i) => HL.text(ctx, l, VW / 2, VH / 2 - 60 + i * 44, i === 0 ? 40 : 22, i === 0 ? '#f0e2c4' : '#e7dbc4'));
    if (sub) HL.text(ctx, sub, VW / 2, VH - 60, 18, '#c8e0ac', 'center', null, 'normal');
  }

  function uiButton(r, label, hot) {
    HL.roundRect(ctx, r.x, r.y, r.w, r.h, 12);
    ctx.fillStyle = hot ? '#61864a' : '#694c35'; ctx.fill();
    ctx.strokeStyle = HL.OUT; ctx.lineWidth = 3; ctx.stroke();
    HL.text(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 1, 20, '#f7f0de', 'center', null);
  }

  // a small, quiet "Skip" button for conversations and story cards
  function skipButton(r) {
    HL.roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2);
    ctx.fillStyle = 'rgba(31,21,16,0.7)'; ctx.fill();
    ctx.strokeStyle = 'rgba(246,237,219,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    HL.text(ctx, 'Skip  ▸▸', r.x + r.w / 2, r.y + r.h / 2 + 1, 15, '#f7f0de', 'center', null);
  }

  function wrapText(str, x, y, maxW, size, color = '#f7f0de', align = 'center') {
    ctx.font = `bold ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
    const words = str.split(' '); const lines = []; let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
    }
    if (line) lines.push(line);
    lines.forEach((l, i) => HL.text(ctx, l, x, y + i * size * 1.35, size, color, align));
  }

  // ------------------------------------------------------------ conversations
  const say = (who, expr, text) => ({ who, expr, text });
  function openingTalk() {
    const n = heroName;
    return [
      say('snail', 'happy', `${n}! Thank the moss you're safe. I saw the whole thing from my shell.`),
      say('hero', 'worried', 'Old Shellby... where is everyone? Mum? Dad? Grandma? The little ones?'),
      say('snail', 'worried', "Taken. All of them. The spider queen's spinners wrapped them in silk and carried them off."),
      say('hero', 'shocked', 'The spider queen? But her lair is beyond the twenty lands!'),
      say('snail', 'worried', "Aye. A long, long road. Nobody's ever come back from it."),
      say('hero', 'determined', "Then I'll be the first. I'm going to bring them home."),
      say('snail', 'happy', "Brave little louse. Start with the log itself. Its old doors are sealed with puzzles: no tricks, no short cuts."),
      say('snail', 'happy', 'Roll hard, climb the moss, and watch out for anything hanging from the ceiling.'),
    ];
  }
  function bossIntro() {
    return [
      say('boss', '', 'Hsssss... a little louse, all on its own. The queen pays well for woodlice, you know.'),
      say('hero', 'shocked', 'You! You helped her spinners take my family!'),
      say('boss', '', 'I showed them the way in. And now I will be paid twice. Hold still...'),
      say('hero', 'determined', "Not a chance, Gnasher. Let me through!"),
    ];
  }
  function bossOutro() {
    return [
      say('boss', '', 'Ugh... enough! The queen... her silk went up... into the great trees...'),
      say('hero', 'determined', 'Then that is where I am going. Hold on, everyone. I am coming.'),
    ];
  }

  // ------------------------------------------------------------ level flow
  function completeLevel() {
    if (state !== S.play) return;
    const i = G.idx;
    const firstTime = !save.done[i];
    save.done[i] = true;
    save.best[i] = Math.max(save.best[i] || 0, G.berries);
    save.unlocked = Math.max(save.unlocked, Math.min(i + 1, HL.levels.length - 1));
    save.lives = G.lives;
    if (G.def.boss) save.worldDone = true;
    writeSave();
    A.sfx('win');
    S.levelDone.firstTime = firstTime;
    setState(S.levelDone);
  }
  function backToMap(walkFrom) {
    if (G) { save.lives = Math.max(1, G.lives); writeSave(); }
    S.map.enterFrom(walkFrom);
    setState(S.map);
  }

  // ------------------------------------------------------------ states
  let state;
  function setState(s) { state = s; if (s.enter) s.enter(); }
  const confirmKey = code => code === 'Enter' || KEYMAP[code] === 'jump';

  const S = {};

  const TITLE_BTNS = { cont: { x: VW / 2 - 170, y: 262, w: 160, h: 50 }, fresh: { x: VW / 2 + 10, y: 262, w: 160, h: 50 } };
  S.title = {
    t: 0, confirmNew: false,
    enter() { this.t = 0; this.confirmNew = false; A.setMood('calm'); },
    update() { this.t++; },
    draw() {
      HL.drawLogBackground(ctx, this.t * 0.6, 0, T);
      const g = ctx.createLinearGradient(0, VH - 110, 0, VH);
      g.addColorStop(0, '#604533'); g.addColorStop(1, '#402c20');
      ctx.fillStyle = g; ctx.fillRect(0, VH - 100, VW, 100);
      ctx.fillStyle = HL.OUT; ctx.fillRect(0, VH - 100, VW, 5);
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = i % 2 ? '#61864a' : '#517441';
        ctx.beginPath(); ctx.arc((i * 97 + 30) % VW, VH - 98, 9 + (i % 3) * 3, Math.PI, 0); ctx.fill();
      }
      const wx = ((this.t * 1.4) % (VW + 200)) - 100;
      HL.drawWoodlouse(ctx, { x: wx, y: VH - 111, facing: 1, mode: 'walk', t: this.t * 1.4, walking: true, scale: 1.8, expr: 'happy' });
      HL.drawBerry(ctx, 260, VH - 120, T, false); HL.drawBerry(ctx, 700, VH - 124, T, false);
      HL.drawMushroom(ctx, 840, VH - 100, true, T);
      HL.text(ctx, 'Journey Through', VW / 2, 110, 40, '#e7dbc4');
      HL.text(ctx, 'Hollow Log', VW / 2, 175, 84, '#e1c488');
      if (save) {
        uiButton(TITLE_BTNS.cont, 'Continue', true);
        uiButton(TITLE_BTNS.fresh, this.confirmNew ? 'Erase save?' : 'New game', false);
        HL.text(ctx, this.confirmNew ? 'Tap "Erase save?" again to start over' : `Welcome back, ${save.name}`, VW / 2, 334, 16, '#dacbae', 'center', null, 'normal');
      } else if (Math.sin(this.t * 0.08) > -0.3) {
        HL.text(ctx, 'Tap or press Enter to begin', VW / 2, 290, 24, '#f7f0de');
      }
      HL.text(ctx, 'Keys: ← → move  ·  Space jump  ·  Shift roll  ·  P pause  ·  M mute', VW / 2, 366, 15, '#dacbae', 'center', null, 'normal');
      HL.drawVignette(ctx);
    },
    newGame() {
      nameInput.value = heroName;
      nameBox.classList.remove('hidden');
      setTimeout(() => nameInput.focus(), 50);
      setState(S.naming);
    },
    cont() { backToMap(); },
    onKey(code) {
      if (code === 'Enter' || code === 'Space') { if (save) this.cont(); else this.newGame(); }
      else if (code === 'KeyN' && save) { if (this.confirmNew) this.newGame(); else this.confirmNew = true; }
    },
    onPointerDown(p) {
      if (!save) { this.newGame(); return; }
      if (inRect(p, TITLE_BTNS.cont)) this.cont();
      else if (inRect(p, TITLE_BTNS.fresh)) { if (this.confirmNew) this.newGame(); else this.confirmNew = true; }
    },
  };

  S.naming = {
    update() { S.title.t++; },
    draw() { S.title.draw(); },
  };
  function submitName() {
    heroName = (nameInput.value || '').trim().slice(0, 12) || 'Pip';
    localStorage.setItem('hl_name', heroName);
    save = freshSave(heroName);
    writeSave();
    nameBox.classList.add('hidden');
    nameInput.blur();
    keysHeld.clear();
    S.story.play(introCards(), () => backToMap());
  }
  document.getElementById('nameGo').addEventListener('click', submitName);
  nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submitName(); } });

  function introCards() {
    return [
      { pic: 'log', text: 'Under the bramble hedge, in a hollow log, lived a big, happy family of woodlice.' },
      { pic: 'spider', text: 'One night the spider queen\'s spinners crept in and carried every one of them away.' },
      { pic: 'hero', text: `Only ${heroName} escaped. Now ${heroName} must cross twenty worlds to bring them home.` },
    ];
  }
  function worldDoneCards() {
    return [
      { pic: 'boss', text: 'Gnasher is beaten! Caught on his mandibles is a thread of silver silk: the spider queen\'s silk.' },
      { pic: 'trees', text: `${heroName} follows the thread out of the log and up towards the great trees...` },
      { pic: 'hero', text: 'World 1 complete! The Trees, World 2, are coming in the next update.' },
    ];
  }

  const STORY_SKIP = { x: VW - 150, y: VH - 62, w: 110, h: 38 };
  S.story = {
    play(cards, done) { this.cards = cards; this.done = done; this.i = 0; this.c = 0; setState(this); },
    update() { this.c += 1.1; },
    draw() {
      HL.drawLogBackground(ctx, 0, 0, T);
      ctx.fillStyle = 'rgba(15,10,6,0.55)'; ctx.fillRect(0, 0, VW, VH);
      const card = this.cards[this.i];
      if (card.pic === 'log') {
        for (let k = 0; k < 6; k++) HL.drawWoodlouse(ctx, { x: 330 + k * 60, y: 200 + (k % 2) * 14, facing: k % 2 ? -1 : 1, mode: 'walk', t: T + k * 10, walking: true, scale: 1.4 - (k % 3) * 0.15, expr: 'happy' });
      } else if (card.pic === 'spider') {
        ctx.save(); ctx.translate(VW / 2, 190); ctx.scale(3, 3); HL.drawSpider(ctx, 0, 0, T, -60, false); ctx.restore();
      } else if (card.pic === 'boss') {
        ctx.strokeStyle = 'rgba(233,233,242,0.9)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(VW / 2 + 40, 230); ctx.quadraticCurveTo(VW / 2 + 140, 160, VW / 2 + 260, 60); ctx.stroke();
        HL.drawCentipedeFace(ctx, VW / 2, 190, 1.3);
      } else if (card.pic === 'trees') {
        for (let k = 0; k < 3; k++) {
          const tx = 330 + k * 150;
          ctx.fillStyle = '#4d3625'; ctx.fillRect(tx - 14, 120, 28, 150);
          ctx.fillStyle = k % 2 ? '#517441' : '#61864a';
          ctx.beginPath(); ctx.arc(tx, 110, 70, 0, TAU); ctx.fill();
          ctx.strokeStyle = HL.OUT; ctx.lineWidth = 3; ctx.stroke();
        }
        HL.drawWoodlouse(ctx, { x: VW / 2, y: 255, facing: 1, mode: 'walk', t: T, walking: true, scale: 1.6, expr: 'determined' });
      } else HL.drawFace(ctx, VW / 2, 190, 1.4, 'determined');
      wrapText(card.text.slice(0, Math.floor(this.c)), VW / 2, 340, 700, 26);
      if (this.c > card.text.length) HL.text(ctx, 'Tap to continue', VW / 2, VH - 50, 16, '#c8e0ac', 'center', null, 'normal');
      HL.drawVignette(ctx);
      skipButton(STORY_SKIP);
    },
    skip() { this.i = this.cards.length; this.done(); },
    advance() {
      const card = this.cards[this.i];
      if (this.c < card.text.length) { this.c = card.text.length; return; }
      this.i++; this.c = 0;
      if (this.i >= this.cards.length) this.done();
    },
    onKey(code) { if (code === 'Escape') this.skip(); else if (confirmKey(code)) this.advance(); },
    onPointerDown(p) { if (inRect(p, STORY_SKIP)) this.skip(); else this.advance(); },
  };

  // ------------------------------------------------------------ world map
  const NODES = [[110, 420], [215, 335], [330, 405], [440, 300], [545, 385], [650, 290], [745, 370], [840, 285], [860, 150]];
  const PLAY_BTN = { x: VW / 2 + 150, y: VH - 82, w: 120, h: 50 };
  S.map = {
    sel: 0, pos: 0,
    enterFrom(from) {
      const last = save.unlocked;
      if (from !== undefined && from < last) { this.pos = from; this.sel = last; }
      else { this.sel = Math.min(this.sel, last); this.pos = this.sel; }
    },
    enter() { A.setMood('calm'); },
    update() {
      const d = this.sel - this.pos;
      if (Math.abs(d) < 0.04) this.pos = this.sel; else this.pos += Math.sign(d) * 0.04;
    },
    nodePos(f) {
      const i = Math.floor(f), k = f - i;
      const a = NODES[clamp(i, 0, NODES.length - 1)], b = NODES[clamp(i + 1, 0, NODES.length - 1)];
      return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k - Math.sin(k * Math.PI) * 18 };
    },
    draw() {
      HL.drawLogBackground(ctx, 200, 0, T);
      // the log seen from outside, cut open
      HL.roundRect(ctx, 40, 110, VW - 80, 370, 60);
      ctx.fillStyle = 'rgba(60,42,30,0.55)'; ctx.fill();
      ctx.strokeStyle = HL.OUT; ctx.lineWidth = 4; ctx.stroke();
      for (let i = 0; i < 9; i++) {
        ctx.strokeStyle = 'rgba(130,97,70,0.25)'; ctx.lineWidth = 3; ctx.beginPath();
        for (let x = 60; x <= VW - 60; x += 20) { const y = 140 + i * 38 + Math.sin(x / 60 + i) * 6; x === 60 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
        ctx.stroke();
      }
      for (let k = 0; k < 14; k++) {
        ctx.fillStyle = k % 2 ? '#61864a' : '#517441';
        ctx.beginPath(); ctx.arc(60 + k * 64, 112, 14 + (k % 3) * 4, Math.PI, 0); ctx.fill();
      }
      HL.text(ctx, 'World 1  ·  The Hollow Log', VW / 2, 62, 30, '#e1c488');
      // path
      for (let i = 0; i < NODES.length - 1; i++) {
        const open = i + 1 <= save.unlocked;
        for (let k = 1; k < 8; k++) {
          const q = this.nodePos(i + k / 8);
          ctx.fillStyle = open ? '#e7dbc4' : 'rgba(108,90,72,0.6)';
          ctx.beginPath(); ctx.arc(q.x, q.y, 3.5, 0, TAU); ctx.fill();
        }
      }
      // nodes
      HL.levels.forEach((lv, i) => {
        const [x, y] = NODES[i];
        const open = i <= save.unlocked, done = !!save.done[i], selected = i === this.sel;
        if (selected) {
          const g = ctx.createRadialGradient(x, y, 10, x, y, 46);
          g.addColorStop(0, 'rgba(232,211,163,0.6)'); g.addColorStop(1, 'rgba(232,211,163,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 46, 0, TAU); ctx.fill();
        }
        ctx.beginPath(); ctx.arc(x, y, lv.boss ? 28 : 22, 0, TAU);
        ctx.fillStyle = !open ? '#453b35' : done ? '#61864a' : '#bf9b5b'; ctx.fill();
        ctx.strokeStyle = HL.OUT; ctx.lineWidth = 3.5; ctx.stroke();
        if (lv.boss) {
          ctx.save(); ctx.translate(x, y); ctx.scale(0.42, 0.42); HL.drawCentipedeFace(ctx, 0, 4, 1); ctx.restore();
          if (!open) { ctx.fillStyle = 'rgba(37,31,28,0.6)'; ctx.beginPath(); ctx.arc(x, y, 28, 0, TAU); ctx.fill(); }
        } else HL.text(ctx, String(i + 1), x, y + 1, 20, open ? '#f7f0de' : '#847a70', 'center', HL.OUT);
        if (done && save.best[i] !== undefined) HL.text(ctx, `${save.best[i]}`, x + 22, y + 20, 12, '#ebd1e6', 'center', HL.OUT);
      });
      if (save.worldDone) HL.drawSign(ctx, 762, 205, 'World 2:\nTrees\n(coming soon)');
      // the woodlouse on the map
      const q = this.nodePos(this.pos);
      const moving = this.pos !== this.sel;
      HL.drawWoodlouse(ctx, { x: q.x, y: q.y - 34, facing: this.sel >= this.pos ? 1 : -1, mode: 'walk', t: T * 1.5, walking: moving, scale: 1.1, expr: 'happy' });
      // info panel
      const lv = HL.levels[this.sel];
      HL.roundRect(ctx, VW / 2 - 290, VH - 92, 580, 70, 14);
      ctx.fillStyle = 'rgba(31,21,16,0.85)'; ctx.fill(); ctx.strokeStyle = HL.OUT; ctx.lineWidth = 3; ctx.stroke();
      HL.text(ctx, `${lv.id}  ${lv.name}`, VW / 2 - 270, VH - 68, 22, '#f0e2c4', 'left');
      const tag = lv.boss ? 'Boss!' : lv.vertical ? 'A long climb' : lv.dark ? 'Very dark' : '';
      const best = save.done[this.sel] ? `Best: ${save.best[this.sel]} berries` : 'Not finished yet';
      HL.text(ctx, `${best}${tag ? '  ·  ' + tag : ''}  ·  Lives: ${save.lives}`, VW / 2 - 270, VH - 40, 15, '#dacbae', 'left', null, 'normal');
      uiButton(PLAY_BTN, 'Play ▶', true);
    },
    go() { if (this.pos === this.sel) startLevel(this.sel); },
    onKey(code) {
      if (code === 'ArrowRight' || code === 'KeyD') this.sel = Math.min(this.sel + 1, save.unlocked);
      else if (code === 'ArrowLeft' || code === 'KeyA') this.sel = Math.max(this.sel - 1, 0);
      else if (code === 'Escape') setState(S.title);
      else if (confirmKey(code)) this.go();
    },
    onPointerDown(p) {
      if (inRect(p, PLAY_BTN)) { this.go(); return; }
      NODES.forEach(([x, y], i) => {
        if (Math.hypot(p.x - x, p.y - y) < 32 && i <= save.unlocked) {
          if (i === this.sel) this.go(); else this.sel = i;
        }
      });
    },
  };

  S.play = {
    enter() { pressed.jump = pressed.roll = false; },
    update() {
      G.t++;
      updatePlayer();
      if (state !== S.play) return;
      updateSpiders();
      updateBoss();
      updateCamera(false);
      updateMood();
      updateEffects();
    },
    draw() {
      drawWorld();
      drawHUD();
      if (showTouch) drawTouch();
    },
    onKey(code) { if (code === 'Escape' || code === 'KeyP') setState(S.pause); },
  };

  const PAUSE_BTNS = { resume: { x: VW / 2 - 170, y: 300, w: 160, h: 52 }, map: { x: VW / 2 + 10, y: 300, w: 160, h: 52 } };
  S.pause = {
    update() {},
    draw() {
      drawWorld(); drawHUD();
      ctx.fillStyle = 'rgba(15,10,6,0.72)'; ctx.fillRect(0, 0, VW, VH);
      HL.text(ctx, 'Paused', VW / 2, 220, 44, '#f0e2c4');
      uiButton(PAUSE_BTNS.resume, 'Carry on', true);
      uiButton(PAUSE_BTNS.map, 'World map', false);
      HL.text(ctx, 'P to carry on  ·  Q for the map', VW / 2, 380, 15, '#dacbae', 'center', null, 'normal');
    },
    onKey(code) {
      if (code === 'Escape' || code === 'KeyP' || code === 'Enter') setState(S.play);
      else if (code === 'KeyQ') backToMap();
    },
    onPointerDown(p) {
      if (inRect(p, PAUSE_BTNS.map)) backToMap();
      else if (inRect(p, PAUSE_BTNS.resume)) setState(S.play);
    },
  };

  const DIALOG_SKIP = { x: VW - 40 - 124, y: VH - 170 + 12, w: 110, h: 34 };
  S.dialog = {
    start(lines) { this.lines = lines; this.i = 0; this.c = 0; setState(this); },
    update() {
      const before = Math.floor(this.c);
      this.c += 0.9;
      if (Math.floor(this.c) !== before && before % 3 === 0 && this.c <= this.lines[this.i].text.length) A.sfx('talk');
      updateEffects();
      if (G.boss) G.boss.t++;
    },
    draw() {
      drawWorld(); drawHUD();
      const ln = this.lines[this.i];
      const bx = 40, by = VH - 170, bw = VW - 80, bh = 150;
      HL.roundRect(ctx, bx, by, bw, bh, 16);
      ctx.fillStyle = 'rgba(41,28,20,0.94)'; ctx.fill(); ctx.strokeStyle = HL.OUT; ctx.lineWidth = 4; ctx.stroke();
      HL.roundRect(ctx, bx + 14, by + 14, 122, 122, 12);
      ctx.fillStyle = ln.who === 'hero' ? '#445259' : ln.who === 'boss' ? '#4d3027' : '#596144'; ctx.fill();
      ctx.save(); HL.roundRect(ctx, bx + 14, by + 14, 122, 122, 12); ctx.clip();
      if (ln.who === 'hero') HL.drawFace(ctx, bx + 75, by + 86, 1.15, ln.expr);
      else if (ln.who === 'boss') HL.drawCentipedeFace(ctx, bx + 75, by + 80, 1.05);
      else HL.drawSnailFace(ctx, bx + 80, by + 80, 1.05);
      ctx.restore();
      const who = ln.who === 'hero' ? heroName : ln.who === 'boss' ? 'Gnasher the centipede' : 'Old Shellby';
      HL.text(ctx, who, bx + 156, by + 30, 20, ln.who === 'boss' ? '#e8b8a1' : '#e1c488', 'left');
      const words = ln.text.slice(0, Math.floor(this.c));
      ctx.font = 'bold 19px "Trebuchet MS", "Segoe UI", sans-serif';
      const maxW = bw - 180; const lines = []; let line = '';
      for (const w of words.split(' ')) { const test = line ? line + ' ' + w : w; if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test; }
      if (line) lines.push(line);
      lines.forEach((l, i) => HL.text(ctx, l, bx + 156, by + 64 + i * 26, 19, '#f7f0de', 'left', null));
      skipButton(DIALOG_SKIP);
      if (this.c >= ln.text.length && Math.sin(T * 0.15) > 0) HL.text(ctx, '▶', bx + bw - 26, by + bh - 22, 18, '#c8e0ac', 'center', null);
    },
    advance() {
      const ln = this.lines[this.i];
      if (this.c < ln.text.length) { this.c = ln.text.length; return; }
      this.i++; this.c = 0;
      if (this.i >= this.lines.length) setState(S.play);
    },
    skip() { this.i = this.lines.length; setState(S.play); },
    onKey(code) { if (code === 'Escape') this.skip(); else if (confirmKey(code)) this.advance(); },
    onPointerDown(p) { if (inRect(p, DIALOG_SKIP)) this.skip(); else this.advance(); },
  };

  S.puzzle = {
    enter() { A.setMood('calm'); },
    update() {
      this.pz.update();
      if (this.pz.solved && this.pz.doneT > 80) {
        openDoor(this.door);
        setState(S.play);
      }
    },
    draw() { drawWorld(); drawHUD(); this.pz.draw(ctx, T); },
    leave() { this.door.armed = false; setState(S.play); },
    onKey(code) { if (code === 'Escape') this.leave(); else this.pz.onKey(code); },
    onPointerDown(p) { if (HL.hitLeave(p)) this.leave(); else this.pz.pointerDown(p); },
    onPointerMove(p) { this.pz.pointerMove(p); },
    onPointerUp(p) { this.pz.pointerUp(p); },
  };

  S.gameover = {
    // refill the level's own count too, or backToMap would save it back as 1
    enter() { A.setMood('calm'); G.lives = 3; save.lives = 3; writeSave(); },
    update() { updateEffects(); },
    draw() { drawWorld(); panel(['Game over', 'The log is a tough place, but your family is waiting.', 'You get 3 fresh lives.'], 'Tap or press Enter to go back to the map'); },
    onKey(code) { if (confirmKey(code)) backToMap(); },
    onPointerDown() { backToMap(); },
  };

  S.levelDone = {
    enter() { A.setMood('calm'); this.t = 0; },
    update() { this.t++; updateEffects(); },
    draw() {
      drawWorld();
      const lines = [
        G.def.boss ? 'Gnasher is beaten!' : `${G.def.id} complete!`,
        `Berries: ${G.berries} / ${G.totalBerries}` + (save.best[G.idx] > G.berries ? `   (best ${save.best[G.idx]})` : ''),
        `Lives: ${G.lives}`,
      ];
      panel(lines, this.t > 50 ? 'Tap or press Enter to carry on' : '');
    },
    next() {
      if (this.t <= 50) return;
      if (G.def.boss && this.firstTime) S.story.play(worldDoneCards(), () => backToMap(G.idx));
      else backToMap(G.idx);
    },
    onKey(code) { if (confirmKey(code)) this.next(); },
    onPointerDown() { this.next(); },
  };

  // ------------------------------------------------------------ main loop
  let last = performance.now(), acc = 0;
  const STEP = 1000 / 60;
  function frame(now) {
    acc += Math.min(100, now - last); last = now;
    while (acc >= STEP) { if (!window.HLDebug.frozen) { T++; state.update(); } acc -= STEP; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0f0a07'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, VW, VH); ctx.clip();
    state.draw();
    drawMute();
    ctx.restore();
    requestAnimationFrame(frame);
  }

  // handy for testing from the console
  window.HLDebug = {
    get G() { return G; }, set G(v) { G = v; }, get save() { return save; }, get state() { return Object.keys(S).find(k => S[k] === state); }, S, setState,
    keys: keysHeld, pressed,
    tp(tx, ty = 14) { placePlayer({ x: tx, y: ty }); updateCamera(true); },
    step(n = 1) { for (let i = 0; i < n; i++) { T++; state.update(); } },
    play(i) { if (!save) { save = freshSave(heroName || 'Pip'); writeSave(); } startLevel(i); },
    unlockAll() { if (!save) save = freshSave('Pip'); save.unlocked = HL.levels.length - 1; writeSave(); },
  };

  setState(S.title);
  requestAnimationFrame(frame);
})();
