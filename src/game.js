// Journey Through Hollow Log - game loop, states, physics and input.
(() => {
  const HL = window.HL;
  const { TS, VW, VH } = HL;
  const A = HL.audio;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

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
      // let a thumb slide between the left and right arrows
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

  // ------------------------------------------------------------ run and level
  let heroName = localStorage.getItem('hl_name') || '';
  let G = null;
  let T = 0; // global frame counter

  function newRun() {
    G = { lives: 3, berries: 0 };
    loadLevel();
  }

  function loadLevel() {
    const L = HL.buildLevel1();
    HL.renderTiles(L);
    G.level = L;
    G.player = { x: 0, y: 0, w: 26, h: 22, vx: 0, vy: 0, onGround: false, facing: 1, mode: 'normal', wallDir: 1,
      rolling: false, rollAng: 0, coyote: 0, jumpBuf: 0, inWater: false, leap: 0, gliding: false, bounce: false,
      invuln: 0, dead: 0, walkT: 0 };
    G.checkpoint = L.start;
    G.particles = []; G.floaters = [];
    G.hasKey = false; G.hasGlide = false; G.dangerT = 0; G.t = 0; G.lockMsgT = 0;
    G.spiders = []; G.doors = []; G.items = [];
    for (const e of L.ents) {
      if (e.type === 'spider') {
        const s = { ...e, cx: e.x * TS + TS / 2, anchorY: e.y * TS, state: 'wait', timer: 0, vy: 0, dead: false, t: 0 };
        s.restY = s.anchorY + 26;
        let ty = e.y; while (ty < L.h && !HL.isSolid(L.grid[ty][e.x])) ty++;
        s.bottomY = ty * TS - 14;
        s.y = s.restY;
        G.spiders.push(s);
      } else if (e.type === 'door' || e.type === 'lock') {
        G.doors.push({ ...e, solved: false, armed: true, ty1: e.type === 'lock' ? e.y + 2 : e.y + 1 });
      } else if (e.type === 'npc') {
        G.npc = { ...e, talked: false };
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
    p.vx = p.vy = 0; p.mode = 'normal'; p.rolling = false; p.dead = 0; p.onGround = true; p.gliding = false;
  }

  const tile = (tx, ty) => {
    const L = G.level;
    if (tx < 0 || ty < 0 || tx >= L.w || ty >= L.h) return '#';
    return L.grid[ty][tx];
  };
  function setTile(tx, ty, c) { G.level.grid[ty][tx] = c; G.level.dirty = true; }

  function burst(x, y, n, color, speed = 3, life = 40, grav = 0.15, size = 3) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = Math.random() * speed;
      G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * 0.3, life, max: life, color, grav, size: size * (0.6 + Math.random() * 0.6) });
    }
  }
  function floater(x, y, text, color = '#fff3c4') { G.floaters.push({ x, y, text, color, life: 70 }); }

  function crumble(tx, ty) {
    const stack = [[tx, ty]];
    while (stack.length) {
      const [x, y] = stack.pop();
      if (tile(x, y) !== 'x') continue;
      setTile(x, y, ' ');
      burst(x * TS + 16, y * TS + 16, 6, '#a77544', 4, 50, 0.3, 4);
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
    const dir = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
    const jumpHeld = held('jump'), rollHeld = held('roll');
    const jp = pressed.jump, rp = pressed.roll;
    pressed.jump = pressed.roll = false;
    if (jp) p.jumpBuf = 8; else if (p.jumpBuf > 0) p.jumpBuf--;

    const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    const wasInWater = p.inWater;
    p.inWater = tile(Math.floor(cx / TS), Math.floor((p.y + p.h * 0.8) / TS)) === '~';
    if (p.inWater !== wasInWater && (p.vy > 2 || p.leap > 0)) { A.sfx('splash'); burst(cx, cy - 6, 10, 'rgba(200,240,240,0.9)', 3, 30, 0.2, 2.5); }

    if (p.mode === 'wall') updateWall(p, dir, jp, rp);
    else if (p.mode === 'ceil') updateCeil(p, dir, jp, rp);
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
      if (p.leap === 0 && atSurface && (jp || jumpHeld)) { p.vy = -9.5; p.leap = 12; A.sfx('jump'); }
      else if (jp) p.vy = Math.min(p.vy, -3);
      if (jumpHeld) p.vy -= 0.28;
      p.vy += 0.12;
      if (p.leap === 0) p.vy = clamp(p.vy, -3.2, 1.8);
    } else {
      if (p.jumpBuf > 0 && p.coyote > 0) {
        p.vy = -11; p.onGround = false; p.coyote = 0; p.jumpBuf = 0; p.bounce = false; A.sfx('jump');
      }
      if (!jumpHeld && p.vy < -4 && !p.bounce && p.leap === 0) p.vy = -4;
      if (p.vy > 0) p.bounce = false;
      p.vy = Math.min(p.vy + 0.55, 12);
      if (G.hasGlide && jumpHeld && p.vy > 1.8 && !p.rolling && !p.onGround) {
        p.vy = 1.8; p.gliding = true;
        if (Math.abs(p.vx) > 2.6) p.vx = Math.sign(p.vx) * 2.6;
      }
    }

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
        if (!wasGround && fallSpeed > 7) burst(p.x + p.w / 2, p.y + p.h, 6, '#8a6a4a', 2, 25, 0.1, 2.5);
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

  function hurt() {
    const p = G.player;
    if (p.invuln > 0 || p.dead) return;
    p.dead = 55; p.vy = -7; p.mode = 'normal'; p.rolling = false;
    A.sfx('hurt');
    burst(p.x + p.w / 2, p.y + p.h / 2, 14, '#c9d3dd', 4, 40, 0.15, 3);
    G.lives--;
  }

  function afterDeath() {
    if (G.lives <= 0) { setState(S.gameover); return; }
    placePlayer(G.checkpoint);
    G.player.invuln = 90;
    for (const s of G.spiders) if (!s.dead) { s.state = 'wait'; s.y = s.restY; s.vy = 0; s.timer = 0; }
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
      if ((p.rolling && Math.abs(p.vx) > 3.4) || stomp) {
        s.dead = true; s.vy = -6; s.vx = (p.vx >= 0 ? 1 : -1) * 3;
        A.sfx('stomp');
        burst(s.cx, s.y, 10, '#d8d0e8', 3, 30, 0.1, 2);
        if (stomp) { p.vy = -8; p.bounce = true; }
      } else if (p.invuln === 0) { hurt(); return; }
    }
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
          A.sfx('checkpoint'); burst(ix, iy - 10, 16, '#ffcf6a', 3, 45, 0.02, 2.5);
          floater(ix, iy - 46, 'Checkpoint!');
        }
        continue;
      }
      if (it.type === 'sign') continue;
      if (Math.hypot(pc.x - ix, pc.y - iy) > 24) continue;
      it.taken = true;
      if (it.type === 'berry') {
        G.berries++; A.sfx('berry'); burst(ix, iy, 6, '#b05a9a', 2, 25, 0.05, 2);
        if (G.berries % 50 === 0) { G.lives++; A.sfx('life'); floater(ix, iy - 20, '+1 life!'); }
      } else if (it.type === 'goldberry') {
        G.lives++; A.sfx('life'); burst(ix, iy, 16, '#f2c230', 3, 40, 0.05, 2.5); floater(ix, iy - 20, '+1 life!');
      } else if (it.type === 'key') {
        G.hasKey = true; A.sfx('key'); floater(ix, iy - 20, 'A key! It opens a locked door.');
      } else if (it.type === 'dandelion') {
        G.hasGlide = true; A.sfx('key'); floater(ix, iy - 30, 'Dandelion glide!');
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
        S.puzzle.pz = d.kind === 'maze' ? new HL.MazePuzzle(d.seed, 12) : new HL.DotsPuzzle(d.seed);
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
    // daylight at the end of the log
    if (p.x + p.w > G.level.exitX * TS + 10) { A.sfx('win'); setState(S.win); }
  }

  function openDoor(d) {
    d.solved = true;
    for (let ty = d.y; ty <= d.ty1; ty++) setTile(d.x, ty, ' ');
    A.sfx('door');
    burst(d.x * TS + 16, d.y * TS + 32, 20, '#c99a5c', 3, 50, 0.2, 3.5);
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
        const onScreen = s.cx > G.cam.x - 40 && s.cx < G.cam.x + VW + 40;
        if (!p.dead && ((Math.abs(pcx - s.cx) < 80 && pcy > s.y) || (onScreen && s.timer > 150))) { s.state = 'tell'; s.timer = 20; }
      } else if (s.state === 'tell') {
        if (--s.timer <= 0) { s.state = 'drop'; s.vy = 0; }
      } else if (s.state === 'drop') {
        s.vy = Math.min(s.vy + 0.7, 9); s.y += s.vy;
        if (s.y >= s.bottomY) { s.y = s.bottomY; s.state = 'pause'; s.timer = 45; }
      } else if (s.state === 'pause') {
        if (--s.timer <= 0) s.state = 'up';
      } else if (s.state === 'up') {
        s.y -= 1.8;
        if (s.y <= s.restY) { s.y = s.restY; s.state = 'cool'; s.timer = 50; }
      } else if (s.state === 'cool') {
        if (--s.timer <= 0) { s.state = 'wait'; s.timer = 0; }
      }
    }
  }

  function updateCamera(snap) {
    const p = G.player, L = G.level;
    const tx = clamp(p.x + p.w / 2 - VW / 2 + p.facing * 70, 0, L.w * TS - VW);
    const ty = clamp(p.y + p.h / 2 - VH * 0.68, 0, L.h * TS - VH);
    if (snap) { G.cam.x = tx; G.cam.y = ty; }
    else { G.cam.x += (tx - G.cam.x) * 0.1; G.cam.y += (ty - G.cam.y) * 0.1; }
  }

  function updateMood() {
    const p = G.player, pcx = p.x + p.w / 2;
    let danger = G.spiders.some(s => !s.dead && Math.abs(s.cx - pcx) < 230);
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
    if (G.level.dirty) HL.renderTiles(G.level);
  }

  // ------------------------------------------------------------ drawing the world
  function drawWorld() {
    const L = G.level, cam = G.cam, p = G.player, t = T;
    const cx = Math.round(cam.x), cy = Math.round(cam.y);
    HL.drawLogBackground(ctx, cx, cy, t);
    ctx.save();
    ctx.translate(-cx, -cy);
    HL.drawExitLight(ctx, L.exitX * TS, 12 * TS, 4 * TS, 3 * TS, t);
    ctx.drawImage(L.tileCanvas, cx, cy, VW, VH, cx, cy, VW, VH);

    const visible = x => x > cx - 120 && x < cx + VW + 120;
    for (const it of G.items) {
      const ix = it.x * TS + TS / 2, iy = it.y * TS + TS / 2;
      if (!visible(ix)) continue;
      if (it.type === 'sign') HL.drawSign(ctx, ix, (it.y + 1) * TS, it.text);
      else if (it.type === 'checkpoint') HL.drawMushroom(ctx, ix, (it.y + 1) * TS, it.active, t);
      else if (it.taken) continue;
      else if (it.type === 'berry') HL.drawBerry(ctx, ix, iy, t, false);
      else if (it.type === 'goldberry') HL.drawBerry(ctx, ix, iy, t, true);
      else if (it.type === 'key') HL.drawKey(ctx, ix, iy, t, 1.2);
      else if (it.type === 'dandelion') HL.drawDandelion(ctx, ix, iy, t, 1.2);
    }
    for (const d of G.doors) {
      if (d.solved || !visible(d.x * TS)) continue;
      const h = (d.ty1 - d.y + 1) * TS;
      const near = Math.abs(p.x + p.w / 2 - (d.x * TS + 16)) < 120;
      HL.drawDoor(ctx, d.x * TS - 4, d.y * TS, TS + 8, h, d.type === 'lock' ? 'lock' : d.kind, near, t);
    }
    if (G.npc) {
      const n = G.npc;
      HL.drawSnail(ctx, n.x * TS + 16, (n.y + 1) * TS, t, -1);
      if (!n.talked) HL.text(ctx, '!', n.x * TS + 22, n.y * TS - 34 + Math.sin(t * 0.1) * 3, 22, '#ffe08a');
    }
    for (const s of G.spiders) {
      if (!visible(s.cx) || s.y > L.h * TS + 40) continue;
      const shake = s.state === 'tell' ? Math.sin(s.t * 1.7) * 2.5 : 0;
      HL.drawSpider(ctx, s.cx + shake, s.y, s.t, s.anchorY, s.dead);
    }

    // the hero
    if (!(p.invuln > 0 && Math.floor(T / 4) % 2 === 0)) {
      const mode = p.mode === 'wall' ? 'wall' : p.mode === 'ceil' ? 'ceil' : p.rolling ? 'ball' : 'walk';
      let ox = p.x + p.w / 2, oy = p.y + p.h - 11;
      if (mode === 'ball') oy = p.y + p.h - 11;
      if (mode === 'wall') ox = p.wallDir > 0 ? p.x + p.w - 11 : p.x + 11, oy = p.y + p.h / 2;
      if (mode === 'ceil') oy = p.y + 11;
      HL.drawWoodlouse(ctx, {
        x: ox, y: oy, facing: p.facing, mode, wallDir: p.wallDir, t: p.walkT, roll: p.rollAng,
        walking: (mode === 'walk' && Math.abs(p.vx) > 0.3) || (mode !== 'walk' && mode !== 'ball'),
        expr: p.dead ? 'shocked' : G.dangerT > 0 ? 'determined' : 'happy', glide: p.gliding,
      });
    }
    HL.drawWater(ctx, L, cx, cy, t);
    for (const q of G.particles) {
      ctx.globalAlpha = Math.min(1, q.life / q.max * 1.5);
      ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const f of G.floaters) {
      ctx.globalAlpha = Math.min(1, f.life / 20);
      HL.text(ctx, f.text, f.x, f.y, 15, f.color);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    HL.drawVignette(ctx);
  }

  function drawHUD() {
    HL.roundRect(ctx, 12, 12, 248, 44, 12);
    ctx.fillStyle = 'rgba(36,20,11,0.7)'; ctx.fill();
    HL.drawWoodlouse(ctx, { x: 36, y: 34, mode: 'ball', roll: 0, scale: 0.9 });
    HL.text(ctx, '× ' + G.lives, 70, 35, 20, '#fff3d6', 'left');
    HL.drawBerry(ctx, 122, 33, 0, false);
    HL.text(ctx, `${G.berries}/${G.totalBerries}`, 138, 35, 20, '#fff3d6', 'left');
    let ix = 214;
    if (G.hasKey) { HL.drawKey(ctx, ix, 34, 0, 1); ix += 30; }
    if (G.hasGlide) HL.drawDandelion(ctx, ix, 36, T, 0.75);
    HL.text(ctx, G.level.name, VW / 2, 30, 18, '#ffe7b5');
    drawRoundButton(PAUSE, () => { ctx.fillStyle = '#fff3d6'; ctx.fillRect(PAUSE.x - 6, PAUSE.y - 7, 4, 14); ctx.fillRect(PAUSE.x + 2, PAUSE.y - 7, 4, 14); });
  }

  function drawRoundButton(b, icon, active) {
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = active ? 'rgba(255,220,150,0.45)' : 'rgba(36,20,11,0.6)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,210,0.55)'; ctx.lineWidth = 2.5; ctx.stroke();
    icon();
  }

  function drawMute() {
    drawRoundButton(MUTE, () => {
      const x = MUTE.x, y = MUTE.y;
      ctx.fillStyle = '#fff3d6';
      ctx.beginPath(); ctx.moveTo(x - 9, y - 4); ctx.lineTo(x - 4, y - 4); ctx.lineTo(x + 2, y - 9); ctx.lineTo(x + 2, y + 9); ctx.lineTo(x - 4, y + 4); ctx.lineTo(x - 9, y + 4); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 2;
      if (A.muted) { ctx.beginPath(); ctx.moveTo(x + 5, y - 5); ctx.lineTo(x + 11, y + 5); ctx.moveTo(x + 11, y - 5); ctx.lineTo(x + 5, y + 5); ctx.stroke(); }
      else { ctx.beginPath(); ctx.arc(x + 3, y, 7, -0.8, 0.8); ctx.stroke(); }
    });
  }

  function drawTouch() {
    const arrow = (b, d) => () => {
      ctx.fillStyle = '#fff3d6'; ctx.beginPath();
      ctx.moveTo(b.x + d * 14, b.y); ctx.lineTo(b.x - d * 10, b.y - 16); ctx.lineTo(b.x - d * 10, b.y + 16); ctx.closePath(); ctx.fill();
    };
    drawRoundButton(BUTTONS.left, arrow(BUTTONS.left, -1), touchHeld.left);
    drawRoundButton(BUTTONS.right, arrow(BUTTONS.right, 1), touchHeld.right);
    drawRoundButton(BUTTONS.roll, () => {
      HL.drawWoodlouse(ctx, { x: BUTTONS.roll.x, y: BUTTONS.roll.y - 6, mode: 'ball', roll: T * 0.05, scale: 0.9 });
      HL.text(ctx, 'ROLL', BUTTONS.roll.x, BUTTONS.roll.y + 20, 12, '#fff3d6', 'center', null);
    }, touchHeld.roll);
    drawRoundButton(BUTTONS.jump, () => {
      const b = BUTTONS.jump;
      ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.moveTo(b.x, b.y - 22); ctx.lineTo(b.x - 16, b.y - 2); ctx.lineTo(b.x + 16, b.y - 2); ctx.closePath(); ctx.fill();
      HL.text(ctx, 'JUMP', b.x, b.y + 18, 13, '#fff3d6', 'center', null);
    }, touchHeld.jump);
  }

  function panel(lines, sub) {
    ctx.fillStyle = 'rgba(18,9,3,0.72)'; ctx.fillRect(0, 0, VW, VH);
    lines.forEach((l, i) => HL.text(ctx, l, VW / 2, VH / 2 - 40 + i * 44, i === 0 ? 40 : 22, i === 0 ? '#ffe7b5' : '#f3dfb8'));
    if (sub) HL.text(ctx, sub, VW / 2, VH - 60, 18, '#c9f29a', 'center', null, 'normal');
  }

  // ------------------------------------------------------------ talk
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

  // ------------------------------------------------------------ states
  let state;
  function setState(s) { state = s; if (s.enter) s.enter(); }
  const confirmKey = code => code === 'Enter' || KEYMAP[code] === 'jump';

  const S = {};

  S.title = {
    t: 0,
    enter() { this.t = 0; A.setMood('calm'); },
    update() { this.t++; },
    draw() {
      HL.drawLogBackground(ctx, this.t * 0.6, 0, T);
      const g = ctx.createLinearGradient(0, VH - 110, 0, VH);
      g.addColorStop(0, '#6f4224'); g.addColorStop(1, '#4a2a16');
      ctx.fillStyle = g; ctx.fillRect(0, VH - 100, VW, 100);
      ctx.fillStyle = HL.OUT; ctx.fillRect(0, VH - 100, VW, 5);
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = i % 2 ? '#5d9a36' : '#4a8530';
        ctx.beginPath(); ctx.arc((i * 97 + 30) % VW, VH - 98, 9 + (i % 3) * 3, Math.PI, 0); ctx.fill();
      }
      const wx = ((this.t * 1.4) % (VW + 200)) - 100;
      HL.drawWoodlouse(ctx, { x: wx, y: VH - 111, facing: 1, mode: 'walk', t: this.t * 1.4, walking: true, scale: 1.8, expr: 'happy' });
      HL.drawBerry(ctx, 260, VH - 120, T, false); HL.drawBerry(ctx, 700, VH - 124, T, false);
      HL.drawMushroom(ctx, 840, VH - 100, true, T);
      HL.text(ctx, 'Journey Through', VW / 2, 120, 40, '#f3dfb8');
      HL.text(ctx, 'Hollow Log', VW / 2, 185, 84, '#ffcf6a');
      const blink = Math.sin(this.t * 0.08) > -0.3;
      if (blink) HL.text(ctx, 'Tap or press Enter to begin', VW / 2, 290, 24, '#fff3d6');
      HL.text(ctx, 'Keys: ← → move  ·  Space jump  ·  Shift roll  ·  M mute', VW / 2, 340, 16, '#e8cfa0', 'center', null, 'normal');
      HL.text(ctx, 'Prototype: World 1, Level 1', VW / 2, 370, 14, '#b89a70', 'center', null, 'normal');
      HL.drawVignette(ctx);
    },
    go() {
      nameInput.value = heroName;
      nameBox.classList.remove('hidden');
      setTimeout(() => nameInput.focus(), 50);
      setState(S.naming);
    },
    onKey(code) { if (code === 'Enter' || code === 'Space') this.go(); },
    onPointerDown() { this.go(); },
  };

  S.naming = {
    update() { S.title.t++; },
    draw() { S.title.draw(); },
  };
  function submitName() {
    heroName = (nameInput.value || '').trim().slice(0, 12) || 'Pip';
    localStorage.setItem('hl_name', heroName);
    nameBox.classList.add('hidden');
    nameInput.blur();
    keysHeld.clear();
    setState(S.story);
  }
  document.getElementById('nameGo').addEventListener('click', submitName);
  nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submitName(); } });

  S.story = {
    enter() {
      this.i = 0; this.c = 0;
      this.cards = [
        { pic: 'log', text: 'Under the bramble hedge, in a hollow log, lived a big, happy family of woodlice.' },
        { pic: 'spider', text: 'One night the spider queen\'s spinners crept in and carried every one of them away.' },
        { pic: 'hero', text: `Only ${heroName} escaped. Now ${heroName} must cross twenty worlds to bring them home.` },
      ];
    },
    update() { this.c += 1.1; },
    draw() {
      HL.drawLogBackground(ctx, 0, 0, T);
      ctx.fillStyle = 'rgba(18,9,3,0.55)'; ctx.fillRect(0, 0, VW, VH);
      const card = this.cards[this.i];
      if (card.pic === 'log') {
        for (let k = 0; k < 6; k++) HL.drawWoodlouse(ctx, { x: 330 + k * 60, y: 200 + (k % 2) * 14, facing: k % 2 ? -1 : 1, mode: 'walk', t: T + k * 10, walking: true, scale: 1.4 - (k % 3) * 0.15, expr: 'happy' });
      } else if (card.pic === 'spider') {
        ctx.save(); ctx.translate(VW / 2, 190); ctx.scale(3, 3); HL.drawSpider(ctx, 0, 0, T, -60, false); ctx.restore();
      } else HL.drawFace(ctx, VW / 2, 190, 1.4, 'determined');
      wrapText(card.text.slice(0, Math.floor(this.c)), VW / 2, 340, 680, 26);
      if (this.c > card.text.length) HL.text(ctx, 'Tap to continue', VW / 2, VH - 50, 16, '#c9f29a', 'center', null, 'normal');
      HL.drawVignette(ctx);
    },
    advance() {
      const card = this.cards[this.i];
      if (this.c < card.text.length) { this.c = card.text.length; return; }
      this.i++; this.c = 0;
      if (this.i >= this.cards.length) { newRun(); setState(S.play); }
    },
    onKey(code) { if (confirmKey(code)) this.advance(); },
    onPointerDown() { this.advance(); },
  };

  function wrapText(str, x, y, maxW, size, color = '#fff3d6', align = 'center') {
    ctx.font = `bold ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
    const words = str.split(' '); const lines = []; let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
    }
    if (line) lines.push(line);
    lines.forEach((l, i) => HL.text(ctx, l, x, y + i * size * 1.35, size, color, align));
  }

  S.play = {
    enter() { pressed.jump = pressed.roll = false; },
    update() {
      G.t++;
      updatePlayer();
      if (state !== S.play) return;
      updateSpiders();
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

  S.pause = {
    update() {},
    draw() { drawWorld(); drawHUD(); panel(['Paused', 'Tap or press P to carry on']); },
    onKey(code) { if (code === 'Escape' || code === 'KeyP' || code === 'Enter') setState(S.play); },
    onPointerDown() { setState(S.play); },
  };

  S.dialog = {
    start(lines) { this.lines = lines; this.i = 0; this.c = 0; setState(this); },
    enter() { A.setMood('calm'); },
    update() {
      const before = Math.floor(this.c);
      this.c += 0.9;
      if (Math.floor(this.c) !== before && before % 3 === 0 && this.c <= this.lines[this.i].text.length) A.sfx('talk');
      updateEffects();
    },
    draw() {
      drawWorld(); drawHUD();
      const ln = this.lines[this.i];
      const bx = 40, by = VH - 170, bw = VW - 80, bh = 150;
      HL.roundRect(ctx, bx, by, bw, bh, 16);
      ctx.fillStyle = 'rgba(48,27,13,0.94)'; ctx.fill(); ctx.strokeStyle = HL.OUT; ctx.lineWidth = 4; ctx.stroke();
      HL.roundRect(ctx, bx + 14, by + 14, 122, 122, 12);
      ctx.fillStyle = ln.who === 'hero' ? '#3d5560' : '#5e6b3a'; ctx.fill();
      ctx.save(); HL.roundRect(ctx, bx + 14, by + 14, 122, 122, 12); ctx.clip();
      if (ln.who === 'hero') HL.drawFace(ctx, bx + 75, by + 86, 1.15, ln.expr);
      else HL.drawSnailFace(ctx, bx + 80, by + 80, 1.05);
      ctx.restore();
      HL.text(ctx, ln.who === 'hero' ? heroName : 'Old Shellby', bx + 156, by + 30, 20, '#ffcf6a', 'left');
      ctx.save();
      const words = ln.text.slice(0, Math.floor(this.c));
      ctx.font = 'bold 19px "Trebuchet MS", "Segoe UI", sans-serif';
      const maxW = bw - 180; const lines = []; let line = '';
      for (const w of words.split(' ')) { const test = line ? line + ' ' + w : w; if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test; }
      if (line) lines.push(line);
      lines.forEach((l, i) => HL.text(ctx, l, bx + 156, by + 64 + i * 26, 19, '#fff3d6', 'left', null));
      ctx.restore();
      if (this.c >= ln.text.length && Math.sin(T * 0.15) > 0) HL.text(ctx, '▶', bx + bw - 26, by + bh - 22, 18, '#c9f29a', 'center', null);
    },
    advance() {
      const ln = this.lines[this.i];
      if (this.c < ln.text.length) { this.c = ln.text.length; return; }
      this.i++; this.c = 0;
      if (this.i >= this.lines.length) setState(S.play);
    },
    onKey(code) { if (confirmKey(code)) this.advance(); },
    onPointerDown() { this.advance(); },
  };

  S.puzzle = {
    enter() { A.setMood('calm'); this.closeT = 0; },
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
    enter() { A.setMood('calm'); },
    update() { updateEffects(); },
    draw() { drawWorld(); panel(['Game over', 'The log is a tough place, but your family is waiting.'], 'Tap or press Enter to try again'); },
    restart() { newRun(); setState(S.play); },
    onKey(code) { if (confirmKey(code)) this.restart(); },
    onPointerDown() { this.restart(); },
  };

  S.win = {
    enter() { A.setMood('calm'); this.t = 0; },
    update() { this.t++; },
    draw() {
      drawWorld();
      panel([
        'Out of the hollow log!',
        `Berries: ${G.berries} / ${G.totalBerries}`,
        `${heroName} steps into the daylight. The spider queen's trail leads on...`,
      ], this.t > 60 ? 'This prototype ends here. Tap to play again.' : '');
    },
    onKey(code) { if (this.t > 60 && confirmKey(code)) { newRun(); setState(S.play); } },
    onPointerDown() { if (this.t > 60) { newRun(); setState(S.play); } },
  };

  // ------------------------------------------------------------ main loop
  let last = performance.now(), acc = 0;
  const STEP = 1000 / 60;
  function frame(now) {
    acc += Math.min(100, now - last); last = now;
    while (acc >= STEP) { if (!window.HLDebug.frozen) { T++; state.update(); } acc -= STEP; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#120904'; ctx.fillRect(0, 0, canvas.width, canvas.height);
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
    get G() { return G; }, get state() { return Object.keys(S).find(k => S[k] === state); }, S, setState, newRun,
    tp(tx, ty = 14) { placePlayer({ x: tx, y: ty }); updateCamera(true); },
    step(n = 1) { for (let i = 0; i < n; i++) { T++; state.update(); } },
  };

  setState(S.title);
  requestAnimationFrame(frame);
})();
