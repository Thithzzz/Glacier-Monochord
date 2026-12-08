# G1591: Glacier Monochord

A self-contained HTML5 canvas platform-puzzle game. Open `index.html` in a modern browser; there is no build step or external dependency. The browser enables synthesized audio on the first keypress.

## Controls

- **A / D** or **Left / Right** — move
- **Space**, **W**, or **Up** — jump; release early for a shorter jump
- **E** or **Shift** — pick up / drop a polarity rune
- **Q / E** — slide the bridge while near the cliff lever or bridge
- **P** or **Escape** — pause / resume
- **R** — restart the current harmonic site

## Campaign

Five sites introduce the octave (1:2), perfect fifth (2:3), perfect fourth (3:4) with separated runes, a faster cornice shear, and a compound 1:2:1 string. Pair opposite-polarity runes in the bridge slots and tune the bridge before the cornice falls; the harmonic string safely slices it. Reach the beacon to continue.

## Implementation

The page markup is in `index.html`, styles are in `style.css`, and rendering, input, physics, Web Audio synthesis, and campaign data are in `script.js`. The game uses a fixed 60 Hz simulation step and an AABB collision resolver, with canvas dimensions of 960 × 600 scaled to the viewport.

## Phase commits

- Phase 01 — Project setup, canvas, and fixed-timestep game loop.
- Phase 02 - Define and render crisp glacier cliff platforms with icy highlights.
- Phase 03 - Add accelerated horizontal movement and gravity-driven player physics.
- Phase 04 - Clamp the player to the canvas after platform-side collision resolution.
- Phase 05 - Support jump release to cut upward velocity for a shorter jump.
- Phase 06 - Render layered mountain silhouettes and 80 drifting snow particles.
- Phase 07 - Span the crevasse with a pinned monochord string.
- Phase 08 - Animate the string with phase-driven harmonic sine waves.
- Phase 09 - Draw the metal bridge track beneath the monochord.
- Phase 10 - Let the player adjust the bridge from the lever or track.
- Phase 11 - Track left and right string lengths against the target ratio.
- Phase 12 - Render independent waves on each side of the bridge node.
- Phase 13 - Make the tuned string walkable and the untuned string repel the player.
- Phase 14 - Add rune blocks with gravity, platform collisions, and polarity colors.
- Phase 15 - Allow nearby rune blocks to be picked up and carried.
- Phase 16 - Apply polarity-dependent forces between nearby rune blocks.
- Phase 17 - Snap dropped blocks into the bridge slots when they are close.
- Phase 18 - Require opposite rune polarities and a balanced bridge to lock.
- Phase 19 - Turn the tuned bridge golden and show its harmonic aura.
- Phase 20 - Place a jagged cornice above the crevasse with a stress meter.
- Phase 21 - Vibrate and fracture the cornice as its stress approaches failure.
- Phase 22 - Give the detached cornice accelerating fall physics.
- Phase 23 - Shatter the unlocked setup or slice the cornice in harmony.
- Phase 24 - Complete a site when the player reaches the far-cliff beacon.
- Phase 25 - Start two string oscillators on the first keypress.
- Phase 26 - Synthesize block, crack, bounce, and harmonic-lock sound effects.
- Phase 27 - Show the target interval and live bridge position at the top of the canvas.
- Phase 28 - Display rune pairing and a circular cornice shear gauge.
- Phase 29 - Configure octave, fifth, fourth, fast-shear, and compound stages.
- Phase 30 - Add the title screen, keyboard guide, pause/restart, and screen shake.
