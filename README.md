# DISC WILD

[Play on GitHub Pages](https://tbenitz.github.io/Frolf-Game/)

The first round starts at the **FOX RUN** woodland tee. Drag to aim. Hold and release to throw, or tap for suggested power in Arcade. The dotted line shows an estimate from the flight simulator. Gusts keep moving as you set up your shot.

Choose the course name or **Pause → New round** to change environments, enter a seed, choose 9, 18, 27 or any other length from 1 to 72 holes, try endless play, or pass the controls between two to four local players. Each local player finishes the current hole before the next player takes the tee. In Practice, select the hole to repeat. The putting challenge starts at four metres and moves farther back on each hole.

**Pause → Shot showcase** plays six real throws. The second and fourth use the same starting position. Compare the curved drive with the trunk deflection. Use the camera button during a replay to study the flight or the chain catch. Select **Return to round** to continue.

## Controls

| Input | Action |
| --- | --- |
| Drag or arrow keys | Aim horizontally and vertically |
| Hold and release left mouse or Enter | Set power and throw |
| Right drag | Look up or down |
| Wheel | Change the release elevation |
| Q / E | Bank the disc |
| R / Tab | Cycle technique / open disc bag |
| X | Reset the line to the current target |
| WASD / Shift | Walk / run |
| F after a throw | Walk to the disc or next tee |
| Space | Skip flight, advance from the result or return from exploring |
| V / M | Cycle camera / open course map |
| P / C | Replay / scorecard |
| H / Escape | Hide or show interface / pause |

The pause menu includes keyboard remapping, hand selection, units, weather and camera controls. Gamepad sticks move and aim. A charges, B advances, X cycles throws and Y changes camera. In Standard and Simulation the power meter cycles after full power. Simulation adds nose angle and spin in the throw panel.

## Scoring and assistance

Each throw costs one stroke. Water, crossing the line of red boundary stakes or missing a required gate costs one more. Tree hits have no stroke penalty. Red gates must be crossed between the posts. A hole ends when the disc settles in the tray.

The seeded generator builds fairways, connecting trails, water, elevation and obstacle fields. On entering a hole the route checker looks for a sequence of playable landings with the flight simulator. It checks alternative angles and layups. If it exhausts its search, the pause menu offers relief near the target for one penalty stroke.

IndexedDB keeps settings, stats, best scores by course and environment, and an optional recent highlight in this browser profile. Local rounds use player one for personal records. Practice and exploration do not add to round records. Replay uses recorded positions and impact times and never adds strokes. Clearing site data removes saved records.

## Rendering and performance

Start with **Balanced**. Switch to **Low** on a slower device. Graphics presets change resolution, nearby foliage, shadow maps and scenery distances while retaining the same collision shapes. High, Ultra and Photography request a WebGPU post-processing pass for edge smoothing, sharpening and highlight bloom. WebGL 2 renders the scene and works independently if WebGPU is unavailable.

The environments combine scanned ground and bark textures, HDR sky lighting, procedural vegetation, animated grass and a custom skinned athlete with procedural joint motion and foot placement. Trees use detailed near meshes and baked distant views. A worker samples distant terrain. All runtime dependencies are hosted here.

This is a stylized simulation. The athletes are original generated meshes, the sky and water use approximate lighting, and the chains use an animated curtain with an impact model. The game does not implement a complete WebGPU scene renderer, independent rigid-body physics for every link, full volumetric transport, cascaded shadows, velocity-buffer motion blur, or every regulation of tournament play. Performance on an 8 GB Chromebook has not been benchmarked.

## Development

The repository root is the site. No build step is required for play. Serve the root through HTTP for development. Install the pinned Node dependency with `npm ci` for the tests.

- `npm test` runs the standard checks.
- `DISC_WILD_STRESS=1 npm test` includes two 90-hole simulation matrices with seeded terrain, trees, equipment and collisions.
- GitHub Pages serves the root of `gh-pages`. Fast-forward that branch to the tested `main` commit for a release. Both branches use the same files.

The fixed-step flight model in `src/physics.js` uses metres, seconds and radians. `src/discs.js` defines 30 molds. `src/course.js` owns terrain and route geometry, `src/routes.js` tests possible flights, and `src/render.js` displays the resulting frames. The course, player, scoring and input state live in `src/game.js`.

## Assets and credits

- The basket was built with [BOB 1.3.3](https://github.com/Bndrwe/bob). To rebuild its compact geometry, run `bob eval models/target.pipe --scene --out target.obj`, then `node models/pack.mjs target.obj`. The game adds animated chain links, numbered plates and flags at runtime.
- [Three.js r180](https://threejs.org/) and HDRLoader are in `vendor/` with their MIT license.
- [Poly Haven](https://polyhaven.com/license) CC0 materials include [Grass Ground](https://polyhaven.com/a/grass_ground), [Forest Floor](https://polyhaven.com/a/forest_floor), [Bark Brown 02](https://polyhaven.com/a/bark_brown_02) and [Kloofendal 48d Partly Cloudy Pure Sky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky). Texture data was compressed or downsampled for the browser.
- [ModernGL grass example](https://moderngl.readthedocs.io/en/latest/examples/grass.html) informed the instanced blade geometry.
- Barlow Condensed and DM Sans are included with their OFL notices under `assets/fonts/`. Nature ambience, flight and impacts are synthesized with Web Audio.
