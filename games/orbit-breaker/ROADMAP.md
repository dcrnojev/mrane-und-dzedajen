# Orbit Breaker roadmap

Orbit Breaker currently has one route, six sites and three ship classes. Keep the top-down board, bold silhouettes
and bright faction colors of the pixel art as the visual reference. The items below are proposals in priority order.

### First milestone

Make the first dreadnought launch on the existing map feel like an event. Give it a
distinct hull, a slow engine flare, a deep launch sound and a musical accent. Play through the assault on the hostile
moon at 1× and 2×. Can players follow that ship through a crowd and tell when the moon changes hands?

## 1. Graphics and small details

- [ ] **Detail the fleet.** Start with the dreadnought in `src/art.ts`. Add glowing engine banks, running lights and
      armor seams. Give upgraded stations a second ring or a larger silhouette visible at phone size.
- [ ] **Bring the system to life.** Animate clouds over the ocean planet, cast the ringed planet's shadow across its
      rings and let asteroid fragments tumble. Keep the route and build markers clear in `src/board.ts`.
- [ ] **Try one 3D ship.** Export a Blender dreadnought from `assets-src/` to `assets/` as a GLB. Compare a top-down
      orthographic render with the sprite at actual play size before modeling the rest of the fleet. Keep movement,
      targeting and damage in `src/battle.ts`.

## 2. Visual effects

- [ ] **Give ships different wakes.** Try short flickering trails for fighters and a broad, slow flare for the
      dreadnought. Match the launch button art to the ship players see leaving the core.
- [ ] **Show what a hit did.** Extend the effects drawn in `src/board.ts` with shield ripples, hull sparks and
      drifting debris. Give the hostile station a distinct collapse that reveals the moon's build button.
- [ ] **Show construction in stages.** Unfold panels and light up the station when claimed. Check that the animation
      never hides prices or delays a follow-up order.

## 3. Sound effects and music

- [ ] **Make actions distinguishable by ear.** Expand the current `ping` sounds in `src/main.ts` into separate cues
      for launches, station upgrades, impacts and core warnings. Limit overlapping hits so a fighter swarm stays
      comfortable to listen to at 2×.
- [ ] **Score the first battle.** Start with a quiet planning loop and add percussion when fleets meet. Give the
      dreadnought a short motif and write separate victory and defeat endings.
- [ ] **Mix and test.** Give music and effects separate volume controls. Check pause, restart and tab switching for
      overlapping loops. Keep music at its original tempo when battle speed changes.

## 4. Levels and campaign

- [ ] **Make the current board level one.** Move route points, core positions, sites and hostile ownership into
      level data. Replace the fixed `sites[5]` reference in `src/battle.ts`. Replay the original siege to check parity.
- [ ] **Build a three-level campaign.** Follow the opening siege with an asteroid belt where a convoy needs an
      escort, then a boss encounter against a moving carrier. Give each system its own sky, music and objective.
- [ ] **Add a star map.** Show the next objective, remember completed levels locally and let players replay a
      favorite battle. Test a retry after defeat and a return visit after closing the tab.
- [ ] **Try a branching route.** Offer a short path past a hostile station and a longer detour. Preview the route
      before launch. Test targeting at the split and spacing where the fleets merge.

## 5. Factions

- [ ] **Introduce one rival fleet.** Try asteroid salvagers with patchwork hulls, mismatched engines and a rattling
      launch sound. Let them reclaim wreckage for credits. Make their ships recognizable even without team colors.
- [ ] **Give the next rival a different rhythm.** Try a convoy of crescent-shaped ships that share shields when
      close together. Introduce the ability in a small encounter before the player faces a full formation.
- [ ] **Play both sides.** Test each faction on the opening map before adding more. Check that its signature ability
      changes which ships players buy and which sites they claim first.

## 6. World-building and humor

- [ ] **Name the places players fight over.** Give each system a commander, a short briefing and one memorable
      detail. The mining guild might insist its shattered moon is still under warranty.
- [ ] **Let commanders react.** Write short lines for the first capture, a boss arrival and a narrow win. Keep
      callouts away from the flight path and skip repeat briefings on retry.

## 7. Gameplay depth

- [ ] **Preview the next wave.** Extract the fleet selection from `Battle.nextWave` in `src/battle.ts`. Use the same
      function for spawning and for a small preview beside the timer in `src/main.ts`. Show the first wave during
      planning so players know what their opening credits need to cover.
- [ ] **Compare three openings.** Try an early dreadnought, two asteroid stations with escorts, and a fighter rush.
      Record the time the hostile moon falls, remaining core health and the final wave. Check for fleets stuck out
      of range before changing prices or damage.
- [ ] **Give the second level a choice.** Try a refinery for extra income or a battery for stronger defense. Keep
      credits as the only currency. Show the cost and resulting income or damage before the player spends.
- [ ] **Make placement matter.** Compare an early refinery on a cheap asteroid with a battery on the ringed planet.
      Check that both openings leave enough credits to send a fleet. Start with `Battle.build`, `Battle.income` and
      station targeting in `src/battle.ts`.
- [ ] **Prototype a tugboat.** Let it pull a damaged ally behind the front line once per trip. Show a short tow
      beam in `src/board.ts` and test what happens if either ship is destroyed mid-tow.
- [ ] **Try a fleet boost.** Give the player one short burst of speed per wave to help escorts catch a dreadnought.
      Measure duration in battle time so pause and 2× speed work consistently.

## 8. Cooperative play and multiplayer

- [ ] **Start with local co-op.** Let one player build stations while the other launches ships. Test whether a
      shared credit pool creates fun arguments or leaves one player waiting.
- [ ] **Explore online matches.** Decide between co-op and head-to-head after local playtests. Prototype sending
      build and launch orders to one host that runs the battle. Check duplicate orders, disconnects and reconnects
      before adding matchmaking.
