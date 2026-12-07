// Journey Through Hollow Log - World 1, Level 1: inside the hollow log.
// Tiles:  #  log wood    M  moss (climbable walls and ceilings)    x  crumbly bark (roll to smash)
//         ^  bramble thorns    =  twig ledge (jump up through it)    ~  water
//         D  maze door    J  join-the-dots door    L  locked bonus door (needs the key)
// Positions are in tiles; an object at row y stands on the floor at row y + 1.
window.HL = window.HL || {};
(() => {
  const HL = window.HL;

  HL.buildLevel1 = function () {
    const w = 156, h = 20;
    const grid = [];
    for (let y = 0; y < h; y++) grid.push(new Array(w).fill(' '));
    const R = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) grid[y][x] = c; };
    const ents = [];
    const E = (type, x, y, extra = {}) => { const e = { type, x, y, ...extra }; ents.push(e); return e; };
    const berries = (x0, x1, y, step = 1) => { for (let x = x0; x <= x1; x += step) E('berry', x, y); };
    const sign = (x, text) => E('sign', x, 14, { text });

    // the log itself: ceiling, floor and end walls
    R(0, 0, w - 1, 1, '#');
    R(0, 15, w - 1, h - 1, '#');
    R(0, 0, 1, h - 1, '#');
    R(152, 2, w - 1, h - 1, '#');
    R(152, 12, w - 1, 14, ' '); // the way out, into daylight

    const start = { x: 3, y: 14 };
    E('npc', 8, 14, { name: 'Old Shellby' });
    berries(11, 14, 14);
    R(16, 12, 19, 12, '=');
    berries(16, 19, 11);

    // thorn pit 1
    R(21, 15, 23, 15, '^');
    berries(21, 23, 11);

    // crumbly bark: roll to smash through
    sign(27, 'Hold ROLL and charge\nto smash crumbly bark');
    R(30, 2, 31, 10, '#');
    R(30, 11, 31, 14, 'x');
    berries(33, 34, 14);
    E('checkpoint', 35, 14);

    // moss wall: push into it to climb
    sign(38, 'Push into moss\nto climb it');
    R(40, 5, 41, 14, 'M');
    berries(40, 41, 4);
    E('spider', 45, 2);

    // water pool with the key at the bottom
    sign(48, 'Hold JUMP to swim up\nand leap out');
    R(50, 15, 59, 18, '~');
    E('berry', 52, 17); E('berry', 54, 16); E('berry', 57, 17);
    E('key', 55, 18);

    // puzzle door 1: maze
    R(63, 2, 63, 12, '#');
    R(63, 13, 63, 14, 'D');
    E('door', 63, 13, { kind: 'maze', seed: 1107, size: 16 });

    // mossy ceiling over a wide thorn pit
    R(64, 2, 76, 10, '#');
    R(64, 11, 76, 11, 'M');
    R(66, 15, 75, 15, '^');
    sign(65, 'Jump into a mossy\nceiling to cling on');
    E('berry', 68, 12); E('berry', 71, 12); E('berry', 74, 12);
    E('checkpoint', 78, 14);

    // dandelion glide over a long thorn bed
    E('dandelion', 81, 14);
    sign(83, 'Hold JUMP while\nfalling to glide');
    R(85, 6, 86, 14, 'M');
    R(87, 15, 100, 15, '^');
    E('berry', 90, 9); E('berry', 93, 9); E('berry', 96, 10); E('berry', 99, 11);

    // bonus room behind a locked door (needs the key from the pool)
    R(109, 13, 110, 13, '=');
    R(112, 11, 119, 11, '#');
    R(112, 12, 112, 14, 'L');
    R(119, 12, 119, 14, '#');
    E('lock', 112, 12);
    berries(113, 117, 14);
    E('goldberry', 118, 13);
    berries(113, 118, 10);

    // a spider guarding more crumbly bark (a fast roll knocks it flying), then puzzle door 2: join the dots
    E('spider', 121, 2);
    R(124, 2, 125, 10, '#');
    R(124, 11, 125, 14, 'x');
    R(129, 2, 129, 12, '#');
    R(129, 13, 129, 14, 'J');
    E('door', 129, 13, { kind: 'dots', seed: 2024, count: 28, decoys: 16 });
    E('checkpoint', 131, 14);

    // final run
    R(134, 15, 139, 15, '^');
    R(136, 13, 137, 13, '=');
    berries(136, 137, 12);
    E('spider', 141, 2);
    R(144, 15, 146, 15, '^');
    berries(144, 146, 12);
    E('spider', 149, 2);
    berries(149, 150, 14);

    return { w, h, grid, ents, start, exit: { x: 152, y: 12, w: 4, h: 3 } };
  };
})();
