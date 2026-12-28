import { test } from "node:test";
import assert from "node:assert/strict";
import "./resolve.mjs";
import { factions } from "../src/sector.ts";
import { layouts } from "../src/layouts.ts";

const { Battle, fleet } = await import("../src/battle.ts");
const [fighters, , dreadnought] = fleet;

function invade(battle) {
  const asteroids = battle.stations.filter((station) => station.site.kind === "Asteroid");
  assert.ok(battle.buy(fighters));
  assert.ok(battle.buy(dreadnought));
  for (let seconds = 0; seconds < 120 && !battle.result; seconds += 2) {
    for (let frame = 0; frame < 120 && !battle.result; frame++) battle.tick(1 / 60);
    if (battle.result) break;
    if (battle.canBoost) assert.ok(battle.boost());
    for (const station of asteroids) {
      if (battle.controls(station) && station.level < battle.levelLimit(station) && battle.credits >= station.site.price)
        assert.ok(battle.build(station, "Refinery"));
    }
    if (battle.credits >= dreadnought.price) assert.ok(battle.buy(dreadnought));
  }
  return battle.result;
}

for (const layout of layouts) {
  test(layout.name + " supports an invasion from a mothership in every faction matchup", () => {
    for (const player of Object.keys(factions)) {
      for (const enemy of Object.keys(factions)) {
        const mission = { invasion: true, enemy, tech: [], strength: 3, defense: 0, terrain: -1, boss: false };
        assert.equal(invade(new Battle(mission, player, layout)), "Victory", player + " vs " + enemy);
      }
    }
  });
}
