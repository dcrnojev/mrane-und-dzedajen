# Orbit Breaker roadmap

## The Noctis Signal

The campaign starts with three Terran systems and the defense of Kestrel. Two movement orders refresh each turn.
Supplies pay for fleets, refineries, labs, bastions and diplomacy. Research unlocks permanent technology.
Battle credits reset to 240 at deployment. Skirmish offers all four factions on either side with the full fleet available.

- Start with fighters and two controlled sites. Frigates arrive after Kestrel even if the colony falls.
  After that, each victory grants one promotion. Claiming empty systems never skips a ship tier.
- Move ships past neutral sites to secure them for the rest of the battle. The hostile moon also requires its fort to fall.
  Gold sites grant +3 damage per station level. Every site still costs credits to build.
- The Hollow arrives on turn six. Take Noctis, eliminate the Hollow and hold seven systems to win.
  Losing the last Union system ends the campaign.
- Autosaves and one manual checkpoint live in this browser. Reloading a battle returns to its deployment briefing.
  The command menu on the map includes saving, audio and campaign instructions.

## Where to tune the game

| Area                                                          | Source                                                                                        |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Systems, factions, promotions and technology descriptions     | [sector.ts](src/sector.ts)                                                                    |
| Territory, research costs, AI orders and mission difficulty   | [campaign.ts](src/campaign.ts) and [sector.ts](src/sector.ts)                                 |
| Dialogue, rewards and endings                                 | [story.ts](src/story.ts)                                                                      |
| Ship stats, research effects, station control and wave pacing | [battle.ts](src/battle.ts)                                                                    |
| Ship silhouettes, colors and battle effects                   | [art.ts](src/art.ts) and [board.ts](src/board.ts)                                             |
| Chart, title and commander sprites                            | [galaxy.ts](src/galaxy.ts), [display.ts](src/display.ts) and [portraits.ts](src/portraits.ts) |
| Faction themes, battle music and effects                      | [score.ts](src/score.ts) and [audio.ts](src/audio.ts)                                         |

Run the simulation tests from the repository root.

```sh
node --test games/orbit-breaker/tests/*.test.mjs
```

## Remaining proposals

### Graphics and audio

- [ ] **Review the pixel art at play size.** Check fleet recognition, shield links, damage cues and orbital strikes in a busy battle.
- [ ] **Listen on a phone.** Check the balance of faction themes, warnings and overlapping impacts at both speeds.

### Levels and campaign

- [ ] **Add different battle layouts.** Move route points, core positions and sites into level data. Replace the fixed
      `sites[5]` reference in `src/battle.ts`. Replay the opening siege to check parity.
- [ ] **Try a convoy mission.** Escort a mining convoy through an asteroid belt. Give the mission its own sky and objective.
- [ ] **Try a branching route.** Offer a short path past a hostile station and a longer detour. Preview the route
      before launch. Test targeting at the split and spacing where the fleets merge.

### Factions

- [ ] **Play both sides.** Compare human openings for all four factions. Check how each signature ability changes
      which ships players buy and which sites they claim first.

### World-building and humor

- [ ] **Name the places players fight over.** Give each system a commander, a short briefing and one memorable
      detail. The mining guild might insist its shattered moon is still under warranty.
- [ ] **Let commanders react.** Write short lines for the first capture, a boss arrival and a narrow win. Keep
      callouts away from the flight path and skip repeat briefings on retry.

### Gameplay depth

- [ ] **Preview the next wave.** Extract the fleet selection from `Battle.nextWave` in `src/battle.ts`. Use the same
      function for spawning and for a small preview beside the timer in `src/main.ts`. Show the first wave during
      planning so players know what their opening credits need to cover.
- [ ] **Compare three openings.** Try a dreadnought, an asteroid station with escorts, and a fighter rush in Skirmish.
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

### Cooperative play and multiplayer

- [ ] **Start with local co-op.** Let one player build stations while the other launches ships. Test whether a
      shared credit pool creates fun arguments or leaves one player waiting.
- [ ] **Explore online matches.** Decide between co-op and head-to-head after local playtests. Prototype sending
      build and launch orders to one host that runs the battle. Check duplicate orders, disconnects and reconnects
      before adding matchmaking.
