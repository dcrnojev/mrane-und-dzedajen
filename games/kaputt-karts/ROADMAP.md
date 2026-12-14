# Kaputt Karts roadmap

Where the game goes next. Each idea names the file it starts in. Tick items off or delete them as they land; this file
describes what's next, not what's done.

## Suggested order

1. **Feel and controls** first: cheap, and it decides whether everything else is fun.
2. **Visual and sound effects** together: they share the same moments (landings, hits, boosts, items).
3. **Art style** decided before any Blender work, so models aren't made twice.
4. **Custom karts**, then **levels**, both built on the Blender pipeline.
5. **Music** last, once tracks have a theme to match.

## Feel and controls

- **Drift with a mini-turbo** on Shift: lower `grip` while held and charge a short boost on release (`kart.ts`,
  `updateKart`). The single biggest upgrade to how racing feels.
- **Steering curve**: less turn at top speed, a touch more at low speed, and quicker counter-steer (`turnRate` and
  `steerStrength` in `kart.ts`).
- **Sense of speed**: camera shake on landings and hits, a wider view at speed, speed lines while boosting
  (`followWithCamera` in `main.ts`).
- **Real ramps**: karts drive up the wedge instead of launching at an invisible line; add a trick button in the air
  that pays out a small boost on landing.
- **Gamepad support** in `shared/input/`, so every game can use it.
- **Pause menu** on Esc with Resume, Restart and Menu.

## Visual effects

- **A small particle system** in this game (dust, sparks, smoke): wheel dust off-track, sparks on wall hits, flames
  while boosting, a green splat on Jelly hits, item boxes bursting into confetti, confetti at the finish. It moves to
  `shared/` once a second game wants it.
- **Skid marks** that fade while drifting.
- **Squash, stretch and googly eyes**, pushed further: bigger reactions to bumps and honks (`syncKartModel` in
  `kart.ts`).

## Graphics

- **Pick the look first**: cartoon (toon shading with outlines) suits the googly eyes and ducks better than realism.
  Try `MeshToonMaterial` with a gradient map on one kart before converting everything.
- **Post-processing**: bloom on boost pads, items and boost flames, plus tone mapping, with the `EffectComposer` from
  `three/addons`.
- **Sky and lighting**: a gradient sky dome and an environment map, so kart paint gets highlights.
- **Ground detail**: textured grass and asphalt, painted lines, trackside props (grandstands, banners, flags).
- **A quality setting** (shadows, bloom, pixel ratio) so weaker laptops stay smooth.

## Custom karts

- **Modular Blender parts**: bodies, wheels, drivers and hats as separate `.glb` files that snap together at named
  attachment points (empties such as `hat_socket` and `wheel_front_left`). The first glTF loader belongs in `shared/`,
  since every 3D game will need it.
- **Kart builder screen** before the race: pick body, wheels, driver, hat and colour; saved in `localStorage`. Replaces
  the fixed `roster` entry for "You" in `main.ts`.
- **Optional part stats** (speed, acceleration, handling) feeding `topSpeedFactor` and grip, once the parts exist.

## Levels

- **Tracks as data**: move the control points and feature spots out of `track.ts` into a `tracks/` folder, one file
  per track, plus a track select screen.
- **Tracks drawn in Blender**: export the centre line as a curve or a row of empties, so level design happens in
  Blender instead of in coordinates.
- **Themes**: each track gets its own palette, props and one signature hazard, all original. Ideas: a beach with
  rolling beach balls, a snowy hill with sliding penguins, a candy factory with conveyor belts.
- **Hills**: the physics assumes flat ground at height 0. Hills need a ground height lookup in `track.ts` that
  `updateKart` follows.
- **Grand Prix**: three tracks in a row with points, and best times per track in `localStorage`.

## Sound effects

- **Recorded or CC0 samples** (engine, horn, item, crash and landing sounds) replacing the synthesized ones in
  `sounds.ts`; every source goes in `CREDITS.md`.
- **3D positional sound** for AI engines and impacts, with three's `PositionalAudio`.
- **A different horn for each driver.**
- Remember the mute setting between visits.

## Music

- **One loop per track theme**, plus a countdown sting and a finish jingle. Stored as `.ogg` in `assets/`, from CC0 or
  CC BY sources or made by a friend, credited in `CREDITS.md`.
- **Separate music and effects volume**, with the music getting quieter during the countdown and results.

## Later

- Touch controls for phones, as `shared/input/touch.ts`.
- Local split-screen for two players, then online multiplayer.
- AI drivers that aim for item boxes and steer around Jelly blobs (`ai.ts`).

## Known shortcuts in the current build

- The walls are an invisible line at the tyre stacks; single tyres don't collide.
- Shadows only cover about 45 units around the player.
- Nothing has been measured on a weak laptop or phone yet.
