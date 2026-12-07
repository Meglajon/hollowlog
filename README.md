# Journey Through Hollow Log

A cosy but challenging 2D platformer. The spider queen has captured your entire woodlouse family. You are the only one who escaped, and you must travel through 20 worlds, from a hollow log under a bramble hedge to her lair, to rescue them.

This build has **all of World 1, the Hollow Log**: a world map, 8 levels and a boss. See [MILESTONES.md](MILESTONES.md) for the plan.

## Play it

Open `index.html` in a browser, or serve the folder and visit it:

```
python -m http.server 8123
```

Then go to http://localhost:8123.

## Controls

| Action | Keyboard | Phone |
|---|---|---|
| Move | ← → (or A D) | On-screen arrows |
| Jump / swim up / glide | Space, ↑, W or Z | JUMP |
| Roll into a ball | Shift, ↓, S or X (hold) | ROLL (hold) |
| Let go of a mossy ceiling | Jump or Roll | JUMP or ROLL |
| Climb a rainbow | Jump into it holding Jump, keep holding to climb; Roll climbs down | JUMP / ROLL |
| Pause | P or Esc (Q in the pause menu goes to the map) | ❚❚ button |
| Mute | M | Speaker button |
| Skip a conversation or story | Esc | Skip button |

## World 1: the Hollow Log

| Level | Name | What's new |
|---|---|---|
| 1-1 | Hollow Log | All the basic moves, Old Shellby the snail, a maze and a join-the-dots door |
| 1-2 | Mossy Hollows | Taller moss walls, long ceiling crawls over thorns |
| 1-3 | Sap Pools | Swimming, a key hidden at the bottom of a pool, a leaf picture door |
| 1-4 | Up the Chimney | A vertical climb up inside the log |
| 1-5 | Bark Tunnels | Crumbly bark, rolling jumps, knocking spiders flying |
| 1-6 | Dark Heartwood | A dark level: find the firefly to light your way |
| 1-7 | Thorn Gauntlet | Twig hops and long dandelion glides |
| 1-8 | Spinners' Watch | Everything at once, more spiders, two puzzle doors |
| 1-★ | Gnasher's Den | Boss: Gnasher the centipede. Hang from the moss while it charges, then jump on its head while it's dizzy |

## What's in it

- **Name your woodlouse**, a story intro, a world map with locked, open and finished levels, and a story ending for the world.
- **Progress is saved** on the device: your name, unlocked levels, best berry count per level and lives.
- **Moves:** run, jump, roll (smashes crumbly bark and knocks spiders flying), climb mossy walls, cling to and crawl along mossy ceilings, swim, and glide with a dandelion.
- **Collectibles:** berries (50 = extra life), golden berries (+1 life), keys for hidden bonus rooms, dandelion glide and firefly glow power-ups.
- **Rainbows** (in 1-2, 1-5, 1-7 and 1-8): climb up the arch to the rainbow heart at the top. It makes you invincible for 10 seconds: thorns can't hurt you and spiders go flying when you bump into them.
- **Hazards:** bramble thorns and spiders that drop on silk threads. Spiders shake before they drop and fall on a steady rhythm, so you can time them.
- **Puzzle doors (no hints, no skips):**
  - **Mazes** from 16×16 up to 22×22. From 1-2 on they are dark: you only see the paths near you and the ones you've already been down.
  - **Join the dots** pictures (woodlouse, leaf, toadstool, acorn) where a wrong dot snaps the thread. Later ones count in 2s, 3s or 5s, or backwards, and the fake dots have numbers too.
  - **Join the colours:** draw a line from each coloured dot to its twin. Lines can't cross and every square must be used. Grids grow from 6×6 to 9×9.
- **Lives and checkpoints:** 3 lives, game over at zero. Glowing mushrooms are checkpoints, all on solid ground.
- **Cute on purpose:** big sparkly eyes, rosy cheeks, blinking, a sleepy "z z z" if you leave your woodlouse alone, squash-and-stretch jumps, little hearts when you pick up berries.
- **Music** that changes from calm to tense near danger. All sound is generated in code, so there are no audio files.

All art is drawn in code (rounded cartoon shapes, bold outlines, a soft muted palette), so there are no image files either.

## Project layout

```
index.html        page, name entry box, script tags
src/audio.js      procedural music and sound effects
src/art.js        drawing: tiles, woodlouse, snail, spiders, centipede, items, backgrounds
src/level.js      World 1-1 layout (hand-built)
src/world1.js     World 1-2 to 1-8 and the boss arena, built from tested chunks
src/puzzles.js    maze and join-the-dots puzzle doors
src/game.js       game loop, physics, input, saving, world map, boss, screens
```
