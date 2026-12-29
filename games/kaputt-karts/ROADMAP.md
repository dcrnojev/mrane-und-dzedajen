# Kaputt Karts roadmap

Where the game goes next. Each idea names the file it starts in. Delete items as they land; this file describes
what's next, not what's done.

## Suggested order

1. **Playtest all three tracks.** Check drift feedback, sound balance and bloom during a full race.
2. **Art style** decided before any Blender work, so models aren't made twice.
3. **Custom karts**, then **levels**, both built on the Blender pipeline.
4. **Music** last, once tracks have a theme to match.

## Tuning

- **Check drift feedback** in tight corners and counter-steered drifts. Tune the shared skid strength in `kartWatch.ts`.
- **Bloom strength** and the flame brightness: boost flames only bloom where many overlap (`rendering.ts`,
  `effects.ts`).
- **Check the sound mix** by listening for the player's engine and drift charge cues among horns, tyre noise and nearby AI engines.

## Graphics

- **Pick the look first.** The current lighting (neutral tone mapping, bloom, sky reflections) suits a polished,
  stylized look; toon shading with outlines would be a different direction.
- **Time of day per track**: a night variant with neon strips and emissive buildings gets the most out of bloom.

## Custom karts

- **Modular Blender parts**: bodies, wheels, drivers and hats as separate `.glb` files that snap together at named
  attachment points (empties such as `hat_socket` and `wheel_front_left`). The first glTF loader belongs in `shared/`,
  since every 3D game will need it.
- Add driver selection to the existing garage (`trackSelect.ts`).
- **Optional part stats** (speed, acceleration, handling) feeding `topSpeedFactor` and grip, once the parts exist.

## Levels

- **Tracks drawn in Blender**: export the centre line as a curve or a row of empties, so level design happens in
  Blender instead of the coordinates in `tracks/`.
- **More themes**, each with one signature hazard: a candy factory with conveyor belts, for example.
- **Hills**: the physics assumes flat ground apart from the ramps. Hills need a ground height lookup in `track.ts`
  that `updateKart` follows, like `groundHeightAt` does for ramps.
- **Sunburn Bay neon sunset** could light the village windows, swap the sky
  for a sunset gradient and darken the sea in `props/rivieraSea.ts`.

## Sound effects

- **Recorded or CC0 samples** (engine, horn, item, crash and landing sounds) replacing the synthesized ones in
  `sounds.ts`; every source goes in `CREDITS.md`.

## Music

- **One loop per track theme**, plus a countdown sting and a finish jingle. Stored as `.ogg` in `assets/`, from CC0 or
  CC BY sources or made by a friend, credited in `CREDITS.md`.
- **Separate music and effects volume**, with the music getting quieter during the countdown and results.

## Later

- Local split-screen for two players, then online multiplayer.

## Known shortcuts in the current build

- Shadows only cover about 45 units around the player.
- Retest a full Grand Prix on the affected Android phone at Low and its saved quality. Compare loading, memory and frame times over repeated cups.
