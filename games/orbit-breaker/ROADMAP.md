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

## Battles

Credits reset to 240 at deployment. The wave panel shows the first enemy fleet during planning and the next
scheduled fleet during combat. Extra ships from wrecks and reinforcements can arrive between waves.

- **Siege.** Defend your core and destroy the enemy core. Start with two sites. Advancing past a neutral site
  secures it for the rest of the battle. The hostile moon also requires its fort to fall.
- **Invasion.** Launch from a mothership. Send ships ahead to secure the first site. The mothership then moves
  forward and launches reinforcements closer to the front. Campaign attacks use this mode from Escort rank.
  At Noctis, destroy both the carrier and its core.
- **Convoy.** Protect your core and deliver two of three gold freighters to the gate. They launch at 6, 24 and
  42 seconds and cannot defend themselves. Send escorts ahead to intercept threats.

Skirmish offers all three modes on Opal Run, Twin Suns and Riftfall. Pick any of the four factions on either side.
In Skirmish and from Escort rank in the campaign, **Boost** speeds warships up by 75% for four battle seconds once
per wave. It leaves freighters at their normal speed. Change the battle speed or pause without spending extra boost time.

Choose a station role when you first build, starting at Escort rank or in Skirmish. The clock stops while you choose.
Outposts use the site's listed income and damage. Refineries earn one more credit per second and deal half damage.
Batteries give up one credit per second for 50% more damage. Gold sites add three base damage before role scaling.
Upgrades repeat the same role and price. An asteroid refinery costs 60, leaving enough for a dreadnought.

## Where to tune the game

| Area                                                          | Source                                                                                        |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Systems, factions, promotions and technology descriptions     | [sector.ts](src/sector.ts)                                                                    |
| Territory, research costs, AI orders and mission difficulty   | [campaign.ts](src/campaign.ts) and [sector.ts](src/sector.ts)                                 |
| Dialogue, rewards and endings                                 | [story.ts](src/story.ts)                                                                      |
| Ship stats, research effects, station control and wave pacing | [battle.ts](src/battle.ts)                                                                    |
| Battle routes, core positions and station sites               | [layouts.ts](src/layouts.ts)                                                                  |
| Local commanders and briefings                                | [dispatch.ts](src/dispatch.ts)                                                                |
| Ship silhouettes, colors and battle effects                   | [art.ts](src/art.ts) and [board.ts](src/board.ts)                                             |
| Chart, title and commander sprites                            | [galaxy.ts](src/galaxy.ts), [display.ts](src/display.ts) and [portraits.ts](src/portraits.ts) |
| Faction themes, battle music and effects                      | [score.ts](src/score.ts) and [audio.ts](src/audio.ts)                                         |

Run the simulation tests from the repository root.

```sh
node --test games/orbit-breaker/tests/*.test.mjs
```

## Playtest notes

The simulation suite covers the guided opening with save and resume, victory with and without diplomacy, defeat,
and at least one winning strategy for each map and faction pairing in each Skirmish mode. Scripted wins establish
reachability. Human balance still needs playtesting.

Run the opening comparison from the repository root. Each run compares a dreadnought with a frigate,
an upgraded asteroid outpost with escorts, and six fighter groups. The argument selects subsequent orders.

```sh
node games/orbit-breaker/tests/openings.mjs Dreadnought
node games/orbit-breaker/tests/openings.mjs Frigate
node games/orbit-breaker/tests/openings.mjs Fighters
```

In the 144 Opal Run trials, switching lanes after ten seconds blocked reduced the longest player wait from
28.1 to 11.6 seconds and the longest enemy wait from 140.1 to 17.6 seconds. One result changed. With dreadnought
reinforcements the asteroid opening won 12 of 16 matchups. The hostile moon fell after 58.6 to 64.4 seconds.
The benchmark uses standard outposts and no boosts to compare with the original balance.

The isolated battle benchmark compared the same 48-ship scene with `a524b19` in desktop Chromium 145 at
844 × 271 CSS pixels and 2× pixel density. Over 240 frames the 95th percentile frame interval was 16.67 ms
for both builds. Estimated peak canvas storage was 5.249 and 5.251 MiB. These estimates exclude the rest of the
interface, GPU copies and browser overhead. The first draw on a fresh and repeat load took 301 and 222 ms before,
218 and 208 ms after. Two samples per build are too few to establish a startup improvement.

## Remaining playtests and proposals

- [ ] **Android.** Keep the navigation bar visible. Play through turn three, rotate during training and combat,
      pause, restart and restore a checkpoint. Check small ship silhouettes, shield links, damage cues and orbital
      strikes in a busy battle. Listen for faction themes, warnings and overlapping impacts at both speeds.
- [ ] **Balance.** Try all four factions. Compare a cheap asteroid refinery with a forward battery on the ringed planet.
      Check whether an early income lead makes defensive stations too hard to justify.
- [ ] **Branching route.** Offer a short path past a hostile station and a longer detour. Preview both before launch.
      Test targeting at the split and spacing where the fleets merge.
- [ ] **Tugboat.** Try pulling a damaged ally behind the front once per trip. Test destruction of either ship during the tow.
- [ ] **Local co-op.** Split building and launches between two players. Check whether a shared credit pool leaves one waiting.
- [ ] **Online matches.** Choose co-op or head-to-head after local playtests. Test duplicate orders, disconnects and
      reconnects before adding matchmaking.
