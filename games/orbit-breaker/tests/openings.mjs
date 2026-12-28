import assert from "node:assert/strict";
import "./resolve.mjs";
import { factions } from "../src/sector.ts";

const { Battle, fleet } = await import("../src/battle.ts");
const [fighters, frigate, dreadnought] = fleet;
const openings = {
  dreadnought: [dreadnought, frigate],
  asteroid: [frigate, fighters],
  rush: Array(6).fill(fighters),
};
const reinforcement = fleet.find((hull) => hull.name === (process.argv[2] ?? "Dreadnought"));
assert.ok(reinforcement, "Choose Dreadnought, Frigate or Fighters");

function simulate(player, enemy, opening) {
  const classic = player === "terran" && enemy === "terran";
  const mission = classic ? undefined : { enemy, tech: [], strength: 3, defense: 0, boss: false, terrain: -1 };
  const battle = new Battle(mission, player);
  const asteroids = battle.stations.filter((station) => station.site.kind === "Asteroid");
  if (opening === "asteroid") {
    assert.ok(battle.build(asteroids[0]));
    assert.ok(battle.build(asteroids[0]));
  }
  for (const hull of openings[opening]) assert.ok(battle.buy(hull));

  const movement = new WeakMap();
  const longestIdle = { 1: 0, "-1": 0 };
  let longestLeadIdle = 0;
  let fortSeconds;
  for (let frame = 0; frame < 60 * 600 && !battle.result; frame++) {
    if (frame && frame % 30 === 0) {
      for (const station of asteroids) battle.build(station);
      battle.buy(reinforcement);
    }
    battle.tick(1 / 60);
    if (!battle.fort.hp) fortSeconds ??= battle.elapsed.toFixed(1);

    // Separate queues behind a firing ally from a lane leader stuck out of range.
    for (const ship of battle.ships) {
      const last = movement.get(ship);
      if (!last) {
        movement.set(ship, { path: ship.path, idle: 0, leadIdle: 0 });
        continue;
      }
      if (last.path !== ship.path || ship.reload > 0) {
        last.path = ship.path;
        last.idle = last.leadIdle = 0;
        continue;
      }
      const queued = battle.ships.some(
        (other) => other.side === ship.side && other.lane === ship.lane && (other.path - ship.path) * ship.side > 0,
      );
      last.leadIdle = queued ? 0 : last.leadIdle + 1;
      longestLeadIdle = Math.max(longestLeadIdle, last.leadIdle);
      longestIdle[ship.side] = Math.max(longestIdle[ship.side], ++last.idle);
    }
  }
  return [
    player,
    enemy,
    opening,
    reinforcement.name,
    fortSeconds,
    battle.home.hp,
    battle.wave,
    battle.result ?? "Timeout",
    battle.elapsed.toFixed(1),
    (longestIdle[1] / 60).toFixed(1),
    (longestIdle[-1] / 60).toFixed(1),
    (longestLeadIdle / 60).toFixed(2),
  ];
}

console.log(
  "player,enemy,opening,reinforcement,fortSeconds,homeHP,wave,result,seconds,maxPlayerIdleSeconds,maxEnemyIdleSeconds,maxLeadIdleSeconds",
);
for (const player of Object.keys(factions))
  for (const enemy of Object.keys(factions))
    for (const opening of Object.keys(openings)) console.log(simulate(player, enemy, opening).join(","));
