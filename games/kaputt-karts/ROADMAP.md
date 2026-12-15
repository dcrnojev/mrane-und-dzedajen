# Kaputt Karts roadmap

Where the game goes next. Each idea names the file it starts in. Delete items as they land; this file describes
what's next, not what's done.

## Suggested order

1. **Tune what just landed** by playing it: drift, effects, sounds, bloom and the new tracks were built in parallel
   and have only had scripted test drives.
2. **Art style** decided before any Blender work, so models aren't made twice.
3. **Custom karts**, then **levels**, both built on the Blender pipeline.
4. **Music** last, once tracks have a theme to match.

## Tuning

- **Slip thresholds** for skid marks, tyre smoke and screech (`skidSlip`, `smokeSlip` in `effects.ts`, `screechSlip`
  in `sounds.ts`) were set before drifting existed; check they fire in drifts and hard corners, not on every bend.
- **Asphalt texture** reads as coarse gravel close to the camera (`canvasTexture.ts` and the road surface in
  `track.ts`).
- **Bloom strength** and the flame brightness: boost flames only bloom where many overlap (`rendering.ts`,
  `effects.ts`).
- **Top speed** is really about 43 because acceleration outpulls the speed limiter (`kart.ts`); fine as a feel, but
  `baseTopSpeed` should say what the kart actually does.
- **Sound mix**: horns, screech and the positional AI engines have never been heard by a person.

## Feel and controls

- **Bigger cartoon reactions**: squash, stretch and googly eyes pushed further on bumps and honks (`syncKartModel` in
  `kart.ts`).
- **A drift-charge cue in the HUD** as well as the coloured sparks (`driftTier` in `kart.ts`).
- H and M pressed while paused only act after resuming (`main.ts`).

## Graphics

- **Pick the look first.** The current lighting (neutral tone mapping, bloom, sky reflections) suits a polished,
  stylized look; toon shading with outlines would be a different direction.
- **Time of day per track**: a night variant with neon strips and emissive buildings gets the most out of bloom.
- **Clouds read cream rather than white** in daylight; the cloud material's emissive and the bloom both push them warm
  (`scenery.ts`, `rendering.ts`).

## Custom karts

- **Modular Blender parts**: bodies, wheels, drivers and hats as separate `.glb` files that snap together at named
  attachment points (empties such as `hat_socket` and `wheel_front_left`). The first glTF loader belongs in `shared/`,
  since every 3D game will need it.
- **Kart builder screen** before the race: pick body, wheels, driver, hat and colour; saved in `localStorage`. Replaces
  the fixed `roster` entry for "You" in `main.ts`.
- **Optional part stats** (speed, acceleration, handling) feeding `topSpeedFactor` and grip, once the parts exist.

## Levels

- **Tracks drawn in Blender**: export the centre line as a curve or a row of empties, so level design happens in
  Blender instead of the coordinates in `tracks/`.
- **More themes**, each with one signature hazard: a candy factory with conveyor belts, for example.
- **Hills**: the physics assumes flat ground apart from the ramps. Hills need a ground height lookup in `track.ts`
  that `updateKart` follows, like `groundHeightAt` does for ramps.
- **Grand Prix**: the three tracks in a row with points, and best times per track in `localStorage`.
- **Hazard sounds and effects**: beach balls and penguins hit silently (`hazards/` has no event callback yet).
- **Sunburn Bay neon sunset**: the Blender props already carry `window`, `lamp` and `trim` materials with their glow
  colour set and its strength at 0 (`assets-src/sunburn_bay_props.py`). The night variant turns those up, swaps the sky
  for a sunset gradient, darkens the sea in `props/coastTerrain.ts` and adds a turning lighthouse beam.
- **More Sunburn Bay architecture**: arched viaducts and a small harbour below the cliffs, plus animated surf where
  the water meets the rocks.

## Sound effects

- **Recorded or CC0 samples** (engine, horn, item, crash and landing sounds) replacing the synthesized ones in
  `sounds.ts`; every source goes in `CREDITS.md`.

## Music

- **One loop per track theme**, plus a countdown sting and a finish jingle. Stored as `.ogg` in `assets/`, from CC0 or
  CC BY sources or made by a friend, credited in `CREDITS.md`.
- **Separate music and effects volume**, with the music getting quieter during the countdown and results.

## Later

- Touch controls for phones, as `shared/input/touch.ts`.
- Local split-screen for two players, then online multiplayer.
- AI drivers that aim for item boxes and steer around Jelly blobs and hazards (`ai.ts`).

## Known shortcuts in the current build

- The walls are an invisible line at the tyre stacks; single tyres don't collide.
- Shadows only cover about 45 units around the player.
- Nothing has been measured on a weak laptop or phone yet.
- `trackSelect.ts` repeats the small `element()` helper from `hud.ts`, and `items.ts` builds its canvas texture by
  hand instead of using `canvasTexture()`.
