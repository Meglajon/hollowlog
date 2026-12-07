// Journey Through Hollow Log - World 1: the Hollow Log. 8 levels and a boss.
// Side-scrolling levels are made from tested building blocks ("chunks"), so every gap,
// climb and jump stays within what the woodlouse can do:
//   walking jump: about 3 tiles up and 4 across     rolling jump: about 7 across
//   glide (dandelion): about 20 across from a 9-tall moss wall
// The vertical level (1-4) is drawn as a picture, row by row.
window.HL = window.HL || {};
(() => {
  const HL = window.HL;

  // ------------------------------------------------------------ chunk builder for side-scrolling levels
  function builder() {
    const H = 20, MAXW = 700;
    const grid = [];
    for (let y = 0; y < H; y++) grid.push(new Array(MAXW).fill(' '));
    const ents = [];
    const b = {
      grid, ents, H, fy: 15, x: 2, start: null,
      R(x0, y0, x1, y1, c) {
        for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++)
          for (let x = Math.max(0, x0); x <= Math.min(MAXW - 1, x1); x++) grid[y][x] = c;
      },
      E(type, x, y, extra = {}) { const e = { type, x, y, ...extra }; ents.push(e); return e; },
      floor(x0, x1) { b.R(x0, b.fy, x1, H - 1, '#'); },
      berryRow(x0, w, n, row) { for (let i = 0; i < n; i++) b.E('berry', x0 + Math.floor((i + 0.5) * w / n), row); },

      begin(text) {
        b.floor(b.x, b.x + 5);
        b.start = { x: b.x + 1, y: b.fy - 1 };
        if (text) b.E('sign', b.x + 4, b.fy - 1, { text });
        b.x += 6; return b;
      },
      sign(text) { b.E('sign', b.x + 1, b.fy - 1, { text }); return b; },
      flat(w, n = 0) { b.floor(b.x, b.x + w - 1); if (n) b.berryRow(b.x, w, n, b.fy - 1); b.x += w; return b; },
      arc(w) {
        b.floor(b.x, b.x + w - 1);
        for (let i = 1; i < w - 1; i++) b.E('berry', b.x + i, b.fy - 2 - Math.round(Math.sin(Math.PI * i / (w - 1)) * 2));
        b.x += w; return b;
      },
      // a trench of thorns; up to 3 wide can be walked over, wider needs a roll-jump or a twig
      pit(w, twig = false) {
        b.R(b.x, b.fy, b.x + w - 1, b.fy, '^'); b.R(b.x, b.fy + 1, b.x + w - 1, H - 1, '#');
        if (twig) { const m = b.x + Math.floor(w / 2) - 1; b.R(m, b.fy - 2, m + 1, b.fy - 2, '='); b.berryRow(m, 2, 2, b.fy - 3); }
        else b.berryRow(b.x, w, Math.min(w, 3), b.fy - 4);
        b.x += w; return b;
      },
      // thorns with twig ledges to hop along
      twigPit(w) {
        b.R(b.x, b.fy, b.x + w - 1, b.fy, '^'); b.R(b.x, b.fy + 1, b.x + w - 1, H - 1, '#');
        let up = false;
        for (let k = 1; k + 1 < w - 1; k += 4) {
          const row = b.fy - (up ? 3 : 2);
          b.R(b.x + k, row, b.x + k + 1, row, '=');
          b.E('berry', b.x + k, row - 1);
          up = !up;
        }
        b.x += w; return b;
      },
      step(dy) { b.fy += dy; return b; },
      crumble() {
        b.flat(4);
        b.R(b.x, 2, b.x + 1, b.fy - 5, '#'); b.R(b.x, b.fy - 4, b.x + 1, b.fy - 1, 'x'); b.floor(b.x, b.x + 1);
        b.x += 2; return b.flat(2, 1);
      },
      mossWall(h) {
        b.flat(2);
        b.R(b.x, b.fy - h, b.x + 1, b.fy - 1, 'M'); b.floor(b.x, b.x + 1);
        b.E('berry', b.x, b.fy - h - 1); b.E('berry', b.x + 1, b.fy - h - 1);
        b.x += 2; return b.flat(3);
      },
      ceiling(w) {
        b.flat(2);
        b.R(b.x, 2, b.x + w - 1, b.fy - 5, '#'); b.R(b.x, b.fy - 4, b.x + w - 1, b.fy - 4, 'M');
        b.floor(b.x, b.x + 1); b.floor(b.x + w - 2, b.x + w - 1);
        b.R(b.x + 2, b.fy, b.x + w - 3, b.fy, '^'); b.R(b.x + 2, b.fy + 1, b.x + w - 3, H - 1, '#');
        for (let i = 3; i < w - 2; i += 3) b.E('berry', b.x + i, b.fy - 3);
        b.x += w; return b.flat(2);
      },
      pool(w, d = 4, key = false) {
        b.flat(1);
        b.R(b.x, b.fy, b.x + w - 1, b.fy + d - 1, '~'); b.R(b.x, b.fy + d, b.x + w - 1, H - 1, '#');
        for (let i = 2; i < w - 1; i += 3) b.E('berry', b.x + i, b.fy + 1 + (i % 2) * Math.max(0, d - 2));
        if (key) b.E('key', b.x + Math.floor(w / 2), b.fy + d - 1);
        b.x += w; return b.flat(2);
      },
      door(kind, opts = {}) {
        b.flat(2);
        b.R(b.x, 2, b.x, b.fy - 3, '#'); b.R(b.x, b.fy - 2, b.x, b.fy - 1, kind === 'maze' ? 'D' : 'J'); b.floor(b.x, b.x);
        b.E('door', b.x, b.fy - 2, { kind, h: 2, ...opts });
        b.x += 1; return b.flat(2);
      },
      spiders(n, gap = 5) {
        const w = n * gap + 2;
        b.floor(b.x, b.x + w - 1);
        for (let i = 0; i < n; i++) b.E('spider', b.x + 1 + i * gap + Math.floor(gap / 2), 2);
        b.berryRow(b.x, w, n * 2, b.fy - 1);
        b.x += w; return b;
      },
      checkpoint() { b.flat(1); b.E('checkpoint', b.x, b.fy - 1); return b.flat(2); },
      item(type) { b.flat(1); b.E(type, b.x, b.fy - 1); return b.flat(3); },
      glide(len) {
        b.flat(2);
        b.R(b.x, b.fy - 9, b.x + 1, b.fy - 1, 'M'); b.floor(b.x, b.x + 1);
        b.x += 2;
        b.R(b.x, b.fy, b.x + len - 1, b.fy, '^'); b.R(b.x, b.fy + 1, b.x + len - 1, H - 1, '#');
        for (let i = 2; i < len; i += 3) b.E('berry', b.x + i, b.fy - 7 + Math.floor(i / 3));
        b.x += len; return b.flat(3);
      },
      rollGap(w) {
        b.flat(6);
        b.R(b.x, b.fy, b.x + w - 1, b.fy, '^'); b.R(b.x, b.fy + 1, b.x + w - 1, H - 1, '#');
        b.berryRow(b.x, w, 3, b.fy - 3);
        b.x += w; return b.flat(2);
      },
      // a hidden room behind a locked door; the key must come earlier in the level
      bonus() {
        const s = b.x;
        b.floor(s, s + 10);
        b.R(s, b.fy - 2, s + 1, b.fy - 2, '=');
        b.R(s + 3, b.fy - 4, s + 10, b.fy - 4, '#');
        b.R(s + 3, b.fy - 3, s + 3, b.fy - 1, 'L');
        b.R(s + 10, b.fy - 3, s + 10, b.fy - 1, '#');
        b.E('lock', s + 3, b.fy - 3, { h: 3 });
        for (let i = 4; i <= 8; i++) b.E('berry', s + i, b.fy - 1);
        b.E('goldberry', s + 9, b.fy - 2);
        for (let i = 4; i <= 9; i++) b.E('berry', s + i, b.fy - 5);
        b.x = s + 11; return b.flat(2);
      },
      // boss arena: a long mossy beam to hang from while the boss charges underneath
      arena() {
        const g = b.x, A = g + 1;
        b.R(g, 2, g, b.fy - 4, '#');
        // the beam stops short of both walls, so the stunned head can be jumped on at either end
        b.R(A + 3, b.fy - 4, A + 26, b.fy - 4, 'M');
        b.R(A + 30, 2, A + 30, b.fy - 1, '#');
        b.floor(g, A + 30);
        b.E('boss', A + 20, b.fy - 1, { x0: A, x1: A + 29, gateX: g, exitGateX: A + 30, fy: b.fy });
        b.x = A + 31; return b;
      },
      // a little rainbow to climb, with a rainbow heart (invincibility) floating at the top,
      // too high to reach with a jump. Berries along the arch show the way up.
      rainbow() {
        const rOut = 5, rIn = 3.6, w = 14, mid = b.x + w / 2, rm = (rIn + rOut) / 2;
        b.floor(b.x, b.x + w - 1);
        b.E('rainbow', mid, b.fy, { rIn, rOut });
        for (const a of [0.8, 0.62, 0.38, 0.2]) b.E('berry', mid - 0.5 + Math.cos(a * Math.PI) * rm, b.fy - 0.5 - Math.sin(a * Math.PI) * rm);
        b.E('rainbowheart', mid - 0.5, b.fy - 5.2);
        b.x += w; return b;
      },
      finish() {
        b.flat(3);
        b.R(b.x, 2, b.x + 3, H - 1, '#');
        b.R(b.x, b.fy - 3, b.x + 3, b.fy - 1, ' ');
        const exit = { x: b.x, y: b.fy - 3, w: 4, h: 3 };
        const w = b.x + 4;
        b.R(0, 0, w - 1, 1, '#');
        b.R(0, 0, 1, H - 1, '#');
        return { w, h: H, grid: grid.map(r => r.slice(0, w)), ents, start: b.start, exit };
      },
    };
    return b;
  }

  // ------------------------------------------------------------ picture-based levels (for the vertical climb)
  // Each row is the 20-tile-wide inside of the shaft; walls are added either side.
  // P start  o berry  g golden berry  s spider (hangs from here)  c checkpoint  E exit
  function fromPicture(rows, opts = {}) {
    const side = '#####';
    const grid = [], ents = [];
    let start = null, ex0 = 1e9, ey0 = 1e9, ex1 = -1, ey1 = -1;
    const doors = (opts.doors || []).slice();
    rows.forEach((row, y) => {
      if (row.length > 20) console.warn('picture row too long', y, row);
      const full = (side + row.padEnd(20, ' ') + side).split('');
      full.forEach((ch, x) => {
        let t = ch;
        if (ch === 'P') { start = { x, y }; t = ' '; }
        else if (ch === 'o') { ents.push({ type: 'berry', x, y }); t = ' '; }
        else if (ch === 'g') { ents.push({ type: 'goldberry', x, y }); t = ' '; }
        else if (ch === 's') { ents.push({ type: 'spider', x, y }); t = ' '; }
        else if (ch === 'c') { ents.push({ type: 'checkpoint', x, y }); t = ' '; }
        else if (ch === 'E') { ex0 = Math.min(ex0, x); ey0 = Math.min(ey0, y); ex1 = Math.max(ex1, x); ey1 = Math.max(ey1, y); t = ' '; }
        else if ((ch === 'D' || ch === 'J') && !(grid[y - 1] && grid[y - 1][x] === ch)) {
          let h = 1; while (rows[y + h] && (side + rows[y + h].padEnd(20, ' ') + side)[x] === ch) h++;
          ents.push({ type: 'door', x, y, h, kind: ch === 'D' ? 'maze' : 'dots', ...(doors.shift() || {}) });
        }
        full[x] = t;
      });
      grid.push(full);
    });
    (opts.signs || []).forEach(s => ents.push({ type: 'sign', ...s }));
    return { w: grid[0].length, h: grid.length, grid, ents, start, exit: { x: ex0, y: ey0, w: ex1 - ex0 + 1, h: ey1 - ey0 + 1 } };
  }

  // ------------------------------------------------------------ the levels
  const L12 = () => builder()
    .begin('Mossy walls lead\nup and over')
    .flat(3, 2).mossWall(4).pit(3).flat(2)
    .step(-2).flat(5, 3).mossWall(6).spiders(1).checkpoint()
    .ceiling(12).step(2).flat(3, 2)
    .door('link', { seed: 1201, size: 6 })
    .door('maze', { seed: 2213, size: 17, fog: true })
    .mossWall(7).arc(6).ceiling(16).checkpoint()
    .pit(3).flat(2).pit(3).flat(2, 1).rainbow().spiders(2).mossWall(5).flat(4, 3)
    .finish();

  const L13 = () => builder()
    .begin('Sap pools ahead.\nWoodlice can swim!')
    .flat(2).pool(8, 4).checkpoint()
    .spiders(1).pool(12, 4, true).flat(2, 2)
    .sign('A locked door?\nThe key was in the pool')
    .flat(3).bonus().arc(5)
    .door('dots', { seed: 3301, shape: 'leaf', count: 32, decoys: 16, step: 2 })
    .checkpoint().pool(6, 3).pit(3).mossWall(5).pool(10, 4).spiders(2).flat(4, 3)
    .finish();

  const L14 = () => fromPicture([
    '###########EEEEEE###', //  0  daylight at the top
    '###########EEEEEE###',
    '###########EEEEEE###',
    '          #     s   ',
    '          #     g   ',
    '          #         ', //  5
    '          # MM      ',
    '          # MM      ',
    '          # MM      ',
    '          # MM      ',
    '          # MM      ', // 10
    '          # MM      ',
    '          # MM      ',
    '          # MM      ',
    '          # MM      ',
    '          # MM      ', // 15
    '   o o o  # MM      ',
    '          # MM      ',
    '          J MM      ',
    '      c   J MM  ^^^ ',
    '====################', // 20
    '      s   ##        ',
    '          ##        ',
    '===       ##        ',
    '          ##        ',
    '          ##        ', // 25
    '    ===   ##        ',
    '          ##        ',
    '          ##        ',
    '===       ##        ',
    '          xx        ', // 30
    '          xx        ',
    '    ===   xx        ',
    '          xx        ',
    '  o       xx ooc    ',
    '################====', // 35
    '    ############    ',
    '    ############   M',
    '    ############   M',
    '    ############   M',
    '    ############   M', // 40
    '    ############   M',
    '    ############   M',
    '    ############   M',
    '    ############   M',
    '    ############   M', // 45
    '    MMMMMMMMMMMM   M',
    '       o  o  o     M',
    '                   M',
    '    c ^^^^^^^^^    M',
    '====################', // 50
    '      #   s         ',
    '      #             ',
    'MM    #             ',
    'MM    #             ',
    'MM    #             ', // 55
    'MM    #             ',
    'MM    #             ',
    'MM    #             ',
    'MM    #             ',
    'MM    #             ', // 60
    'MM    #             ',
    'MM    #    oo       ',
    'MM    D             ',
    'MM oo D    ^^ c     ',
    '################====', // 65
    '          s         ',
    '                o   ',
    '               ===  ',
    '                    ',
    '            o       ', // 70
    '           ===      ',
    '                    ',
    '       o            ',
    '      ===           ',
    '                    ', // 75
    '  Poo     ^^^^^^^^^^',
    '####################',
    '####################',
    '####################',
  ], {
    doors: [{ seed: 4401, size: 18, fog: true }, { seed: 4402, shape: 'mushroom', count: 30, decoys: 16, step: 2 }].reverse(),
    signs: [{ x: 9, y: 76, text: 'Daylight is at the top.\nClimb!' }],
  });

  const L15 = () => builder()
    .begin('Bark tunnels.\nRolling is your friend')
    .flat(2).crumble()
    .sign('Roll into a spider\nto knock it flying').flat(2).spiders(1).crumble()
    .sign('Roll and jump\nto leap further').rollGap(5).checkpoint()
    .rainbow().spiders(3, 4).flat(2, 2)
    .door('link', { seed: 1501, size: 7 })
    .door('dots', { seed: 5501, shape: 'mushroom', count: 34, decoys: 18, step: 3 })
    .checkpoint().crumble().rollGap(6).step(-2).crumble().spiders(2, 4).step(2).flat(2)
    .pit(3).flat(2).rollGap(6).flat(3, 3)
    .finish();

  const L16 = () => builder()
    .begin("It's dark in the\nheartwood...")
    .item('firefly').sign('A firefly! It will\nlight your way').flat(2)
    .pit(3).flat(2, 2).spiders(1).mossWall(5).ceiling(10).checkpoint()
    .door('maze', { seed: 6601, size: 20, fog: true })
    .arc(6).pit(5, true).flat(2).pool(6, 3).spiders(2).crumble().checkpoint()
    .door('link', { seed: 1601, size: 7 })
    .mossWall(6).twigPit(9).flat(4, 3)
    .finish();

  const L17 = () => builder()
    .begin('The thorn gauntlet.\nWatch your step')
    .flat(2).twigPit(10).flat(2, 1).checkpoint()
    .item('dandelion').sign('Hold JUMP while\nfalling to glide').glide(13)
    .rainbow().spiders(1).twigPit(12).checkpoint()
    .flat(3).glide(12)
    .door('link', { seed: 1701, size: 8 })
    .door('dots', { seed: 7701, shape: 'acorn', count: 32, decoys: 20, step: 2, down: true })
    .checkpoint().ceiling(14).rollGap(5).twigPit(14).step(-2).spiders(2).flat(4, 3)
    .finish();

  const L18 = () => builder()
    .begin("The spinners' watch.\nThey know you're coming")
    .flat(2).rainbow().spiders(3).crumble().checkpoint()
    .pool(10, 4, true).mossWall(6).ceiling(12)
    .door('maze', { seed: 8801, size: 22, fog: true })
    .checkpoint().flat(3).bonus().item('dandelion').glide(13).spiders(2).twigPit(10).checkpoint()
    .rollGap(6)
    .door('link', { seed: 1801, size: 9 })
    .door('dots', { seed: 8802, shape: 'woodlouse', count: 40, decoys: 22, step: 5 })
    .spiders(3, 4).flat(4, 3)
    .finish();

  const LBoss = () => builder()
    .begin("Something big lives\nat the end of the log")
    .flat(3, 3).checkpoint().flat(3)
    .sign('Hang from the moss\nwhen it charges!')
    .flat(2).arena().flat(2)
    .finish();

  // 1-1 is hand-built in level.js
  HL.levels = [
    { id: '1-1', name: 'Hollow Log', build: () => HL.buildLevel1(), npc: true },
    { id: '1-2', name: 'Mossy Hollows', build: L12 },
    { id: '1-3', name: 'Sap Pools', build: L13 },
    { id: '1-4', name: 'Up the Chimney', build: L14, vertical: true },
    { id: '1-5', name: 'Bark Tunnels', build: L15 },
    { id: '1-6', name: 'Dark Heartwood', build: L16, dark: true },
    { id: '1-7', name: 'Thorn Gauntlet', build: L17 },
    { id: '1-8', name: "Spinners' Watch", build: L18 },
    { id: '1-★', name: "Gnasher's Den", build: LBoss, boss: true },
  ];
})();
