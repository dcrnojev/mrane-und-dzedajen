import assert from "node:assert/strict";
import { test } from "node:test";
import { Group, Scene } from "three";
import "./resolve.mjs";

const { aiControls, createAiDriver } = await import("../src/ai.ts");
const { createItems, rollItem, itemLabels } = await import("../src/items.ts");
const { createKart, updateKart, startingSlot } = await import("../src/kart.ts");
const { buildTrack } = await import("../src/track.ts");
const { tracks } = await import("../src/tracks/index.ts");
const { shortcutTarget } = await import("../src/shortcut.ts");
const { pace } = await import("../src/progress.ts");

const track = buildTrack(tracks.find((course) => course.id === "duckpond-park"));
globalThis.document = { createElement: () => ({ getContext: () => null }) };

function setup(...indexes) {
  const events = [];
  const scene = new Scene();
  const karts = indexes.map((index, i) => {
    const kart = createKart({ name: String(i), color: "#ffffff", isPlayer: i === 0 }, track, index, 0, { root: new Group() });
    kart.lapsCompleted = 0;
    return kart;
  });
  const items = createItems(scene, track, (kind, kart) => events.push([kind, kart.name]));
  function use(kind, kart = karts[0]) {
    kart.item = kind;
    items.use(kart, karts);
  }
  return { karts, items, use, events, scene };
}

test("all awards can drop, leaders do not get forward projectiles, and chasers get more turbo", () => {
  const results = [1, 3, 6].map((place) => Array.from({ length: 100 }, (_, i) => rollItem(place, 6, (i + 0.5) / 100)));
  assert.deepEqual(new Set(results.flat()), new Set([...Object.keys(itemLabels), "star"]));
  assert.ok(!results[0].includes("rocket") && !results[0].includes("tornado"));
  const turbos = results.map((row) => row.filter((kind) => kind === "turbo").length);
  assert.ok(turbos[2] > turbos[1] && turbos[1] > turbos[0]);
});

test("shield absorbs one EMP, star does not spend the shield, distant and finished karts are safe", () => {
  const { karts, use, items } = setup(0, 5, 8, 10, 75);
  const [shooter, shielded, invincible, finished, far] = karts;
  use("shield", shielded);
  use("shield", invincible);
  invincible.starSeconds = 2;
  finished.finishSeconds = 1;
  use("emp");
  assert.equal(shielded.shield, false);
  assert.equal(invincible.shield, true);
  assert.ok(karts.every((kart) => kart.empSeconds === 0));
  use("emp");
  assert.ok(shielded.empSeconds > 0);
  assert.ok([shooter, invincible, finished, far].every((kart) => kart.empSeconds === 0));
  items.update(karts, 2);
  assert.equal(shielded.empSeconds, 0);
});

test("rocket crosses the line to the closest rival ahead and retains the item without a target", () => {
  const { karts, use, items, events } = setup(990, 4, 980, 16);
  karts[1].lapsCompleted = karts[3].lapsCompleted = 1;
  use("rocket");
  items.update(karts, 0.07);
  assert.equal(karts[1].spinSeconds, 0);
  items.update(karts, 0.23);
  assert.deepEqual(events, [
    ["rocket", "0"],
    ["blast", "1"],
  ]);
  use("rocket", karts[3]);
  assert.equal(karts[3].item, "rocket");
});

test("tornado hits multiple karts once each, including between frames", () => {
  const { karts, use, items, events } = setup(0, 5, 12, 980);
  karts[3].lapsCompleted = -1;
  use("tornado");
  for (let i = 1; i <= 5; i++) items.update(karts, i / 10);
  assert.deepEqual(events, [
    ["tornado", "0"],
    ["blast", "1"],
    ["blast", "2"],
  ]);
  assert.ok(karts[1].verticalSpeed > 0);
  assert.equal(karts[3].verticalSpeed, 0);
});

test("oil can be jumped and reused after a hit", () => {
  const { karts, use, items, scene } = setup(25, 21);
  const rival = karts[1];
  use("oil");
  const count = scene.children.length;
  rival.position.copy(items.traps[0].mesh.position).setY(2);
  items.update(karts, 0.01);
  assert.equal(rival.oilSeconds, 0);
  rival.position.y = 0;
  items.update(karts, 0.02);
  assert.ok(rival.oilSeconds > 0 && rival.velocity.length() > 0);
  assert.equal(items.traps.length, 0);
  use("oil");
  assert.equal(scene.children.length, count);
});

test("magnet moves an out-of-reach box, pickup hides it, and it respawns at home", () => {
  const { karts, use, items } = setup(track.itemRowIndexes[0] - 12);
  const box = items.boxes[1];
  const before = box.home.distanceTo(karts[0].position);
  assert.ok(before > 5);
  use("magnet");
  items.update(karts, 0.05);
  assert.ok(box.mesh.position.distanceTo(karts[0].position) < before);
  for (let i = 2; i <= 5; i++) items.update(karts, i * 0.05);
  const taken = items.boxes.find((entry) => !entry.mesh.visible);
  assert.ok(taken);
  items.update(karts, 4);
  assert.ok(taken.mesh.visible);
  assert.equal(taken.mesh.position.x, taken.home.x);
});

test("AI chooses a clear lane and saves the EMP until a rival is close", () => {
  const { karts } = setup(0, 100);
  const [bot, other] = karts;
  const driver = createAiDriver(1, 2);
  bot.item = "emp";
  const point = track.samples[9].point;
  const field = { karts, cc: 150, hazards: { obstacles: [{ x: point.x, z: point.z, radius: 2 }] } };
  assert.equal(aiControls(bot, driver, track, other, 1, 1, field).useItem, false);
  assert.ok(Math.abs(driver.lane) > 3);
  assert.ok(bot.topSpeedFactor < 1.13);
  other.position.copy(point);
  other.trackIndex = 9;
  assert.equal(aiControls(bot, driver, track, other, 2, 1, field).useItem, true);
});

test("a 150cc driver can drift, take each shortcut and finish a lap with the real steering physics", () => {
  for (const definition of tracks) {
    const course = buildTrack(definition);
    const { index, lateral } = startingSlot(course, 0);
    const kart = createKart({ name: "Ace", color: "#ff4499", isPlayer: false }, course, index, lateral, { root: new Group() });
    const driver = createAiDriver(0.99, 0);
    let charged = false;
    let tookCut = false;
    for (let frame = 0; frame < 1800 && kart.lapsCompleted < 1; frame++) {
      const field = { cc: 150, karts: [kart], shortcut: shortcutTarget(course, kart) };
      const input = aiControls(kart, driver, course, kart, frame / 30, 1 / 30, field);
      updateKart(kart, input, course, 1 / 30, pace[150]);
      charged ||= kart.driftSeconds >= 0.45;
      const middle = course.cut.distance(kart.position) / course.cut.length;
      tookCut ||= middle > 0.35 && middle < 0.65 && course.cut.contains(kart.position);
    }
    assert.equal(kart.lapsCompleted, 1, definition.name);
    assert.ok(charged, definition.name + " drift");
    assert.ok(tookCut, definition.name + " shortcut");
  }
});
