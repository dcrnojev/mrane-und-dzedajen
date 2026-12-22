# Orbit Breaker roadmap

## The Noctis Signal

Start a new campaign at Kestrel. Open **Comms** to read radio transcripts, play recordings or respond to messages in any order.
The flight log and manual checkpoint are in the command menu. The game also autosaves on the sector map and at battle resolution.
The original campaign slots stay intact. Their territory and fleet progress carry into the new slots, with the old story choices retired.

- **Prologue.** One planet, one station site and fighters. Build the station, queue two fighter groups and start the drone drill.
  Leaving the drill or losing it keeps Kestrel safe.
- **Border disputes.** Send fighters to Opal and choose **Begin battle**. Mara guides the first turns through a refinery, settlement, research and a lab. **Skip guidance** hands over command early. The first live victory unlocks frigates, research and diplomacy.
  Each further victory earns one promotion. Claiming an empty system never skips a ship tier.
- **Frontier war.** Spend two movement orders each turn. Supplies buy fleets, refineries, labs, bastions and aid.
  Tap a resource in the header to see how to use it. Reach five known systems with allies and win a second battle
  or secure a pact. The signal can arrive at the end of turn four or later.
- **The signal.** Noctis falls and Echo evacuates. Experimental research opens. Use the first turn before the Hollow
  advance to plan a response. Rook and Iri can send reinforcements based on your earlier choices.
- **Old enemies.** Destroy the carrier at Noctis, eliminate the Hollow and hold seven systems including allies.
  Losing the last Union world ends the campaign.

Battle credits reset to 240 at deployment. Advance past neutral sites to secure them for the rest of the battle.
The hostile moon also requires its fort to fall. Gold sites grant +3 damage per station level.
Skirmish offers all four factions on either side with the full fleet available.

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

- [ ] **Try a mobile command ship for invasions.** Launch the commander’s fighters from a mothership when attacking without a station. Keep the station for home defense. Test how an invading fleet secures its first construction site.

- [ ] **Add different battle layouts.** Move route points, core positions and sites into level data. Replace the fixed
      `sites[5]` reference in `src/battle.ts`. Replay the opening drill to check parity.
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
