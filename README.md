# Journey Through Hollow Log

A cosy but challenging 2D platformer. The spider queen has captured your entire woodlouse family. You are the only one who escaped, and you must travel through 20 worlds, from a hollow log under a bramble hedge to her lair, to rescue them.

This is an early prototype: **World 1, Level 1 (the Hollow Log)**.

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
| Pause | P or Esc | ❚❚ button |
| Mute | M | Speaker button |

## What's in the prototype

- **Name your woodlouse** and a short story intro, then a conversation with Old Shellby the snail (the woodlouse's face changes with its mood).
- **Moves:** run, jump, roll (smashes crumbly bark and knocks spiders flying), climb mossy walls, cling to and crawl along mossy ceilings, and swim.
- **Collectibles:** berries (50 = extra life), a golden berry (+1 life), a key that opens a hidden bonus room, and a dandelion glide power-up.
- **Hazards:** bramble thorns and spiders that drop on silk threads. Spiders shake before they drop and fall on a steady rhythm, so you can time them. Land on one or roll into it to knock it away.
- **Puzzle doors (no hints, no skips):** a 12×12 maze and a join-the-dots door where a wrong dot snaps the thread.
- **Lives and checkpoints:** 3 lives, game over at zero. Glowing mushrooms are checkpoints, all on solid ground.
- **Music** that changes from calm to tense near danger. All sound is generated in code, so there are no audio files.

All art is drawn in code (smooth cartoon shapes, bold outlines, bramble greens), so there are no image files either.

## Project layout

```
index.html        page, name entry box, script tags
src/audio.js      procedural music and sound effects
src/art.js        drawing: tiles, woodlouse, snail, spiders, items, backgrounds
src/level.js      World 1-1 layout
src/puzzles.js    maze and join-the-dots puzzle doors
src/game.js       game loop, physics, input, screens
```
