import assert from "node:assert/strict";
import { test } from "node:test";
import { Group } from "three";
import "./resolve.mjs";
const { standings, defaultProfile, recordFinish, courseKey, unlocked, formatTime } = await import("../src/progress.ts");
const { drivingAids } = await import("../src/driving.ts");
const { createKart, updateKart } = await import("../src/kart.ts");
const { tracks } = await import("../src/tracks/index.ts");
const { buildTrack } = await import("../src/track.ts");
const { ghostDriver, recordFrame } = await import("../src/ghost.ts");
const { pushKartOut } = await import("../src/hazards/crossing.ts");
test("a cup tie is broken by the most recent race, including a tie for first", () => {
  const a = { order: ["You", "Oma", "Honk"] };
  const b = { order: ["Oma", "You", "Honk"] };
  assert.deepEqual(standings([a, b]), [
    { name: "Oma", total: 27, last: 0 },
    { name: "You", total: 27, last: 1 },
    { name: "Honk", total: 20, last: 2 },
  ]);
  assert.equal(standings([a, b, a])[0].total, 42);
});
test("lap, place and race records improve independently, cup unlocks persist", () => {
  const profile = defaultProfile();
  const key = courseKey("test", profile);
  const win = { order: ["You", "Oma"], laps: [20, 20, 20], seconds: [60, 64] };
  const second = { order: ["Oma", "You"], laps: [19, 23, 23], seconds: [60, 65] };
  assert.equal(unlocked(profile, "Monster"), false);
  assert.equal(recordFinish(profile, key, win, 701, 3), true);
  assert.equal(unlocked(profile, "Monster"), true);
  assert.equal(unlocked(profile, "crown"), false);
  assert.equal(recordFinish(profile, key, second, 700, 1), false);
  assert.equal(unlocked(profile, "crown"), true);
  recordFinish(profile, key, second, 845, 4);
  assert.equal(profile.cups[100], 1);
  assert.deepEqual(profile.times[key], { best: 60, lap: 19, place: 1 });
  assert.equal(profile.wins, 1);
  assert.equal(profile.metres, 2246);
  assert.equal(formatTime(59.997), "1:00.00");
});
test("ghost and time trial share a record, independent of races, class, map and mirror", () => {
  const profile = defaultProfile();
  const key = courseKey("park", profile);
  for (const other of [{ mirror: true }, { cc: 50 }, { mode: "trial" }]) assert.notEqual(courseKey("park", { ...profile, ...other }), key);
  assert.notEqual(courseKey("bay", profile), key);
  profile.mode = "trial";
  const solo = courseKey("park", profile);
  profile.mode = "ghost";
  assert.equal(courseKey("park", profile), solo);
  recordFinish(profile, solo, { order: ["You"], seconds: [60], laps: [20, 20, 20] }, 1000);
  assert.equal(profile.wins, 0);
});
test("replay interpolation uses race time, independent of the display frame rate", () => {
  const model = new Group();
  const frames = [];
  for (let frame = 0; frame <= 60; frame++) {
    model.position.set(frame, frame / 2, 1);
    recordFrame(frames, frame / 60, { model: { root: model } });
  }
  assert.equal(frames.length, 66);
  const play = ghostDriver(model, { time: 1, frames });
  play(0.25);
  assert.equal(model.visible, true);
  assert.equal(model.position.x, 15);
  play(1);
  assert.equal(model.visible, false);
});
const track = buildTrack(tracks[0]);
function kartAt(index, lateral = 0, course = track) {
  const kart = createKart({ name: "You", isPlayer: true, color: "red" }, course, index, lateral, { root: new Group() });
  kart.velocity.copy(course.samples[index].forward).multiplyScalar(23);
  return kart;
}
test("a held throttle cannot trigger the timed boost, and a late re-press can", () => {
  const kart = kartAt(0);
  const aids = drivingAids(track, [kart], kart);
  aids.countdown(true, 3);
  aids.countdown(true, 0);
  assert.equal(kart.boostSeconds, 0);
  aids.countdown(false, 0.46);
  aids.countdown(true, 0.2);
  aids.countdown(true, 0);
  assert.ok(kart.boostSeconds > 0);
});
test("drafting requires a nearby leader in the same lane and cancels after separating", () => {
  const kart = kartAt(0),
    leader = kartAt(10);
  const aids = drivingAids(track, [kart, leader], kart);
  aids.update(0.45);
  leader.position.addScaledVector(track.samples[0].right, 6);
  aids.update(0.35);
  assert.equal(kart.boostSeconds, 0);
  leader.position.copy(track.samples[10].point);
  aids.update(0.45);
  aids.update(0.45);
  assert.ok(kart.boostSeconds > 0);
});
test("wrong-way warning, recovery and shield work without advancing laps", () => {
  const kart = kartAt(227, 14);
  const aids = drivingAids(track, [kart], kart);
  kart.velocity.negate();
  aids.update(0.65);
  assert.match(aids.status(), /Wrong way/);
  aids.update(0.8);
  assert.ok(kart.position.equals(track.samples[227].point));
  assert.equal(kart.lapsCompleted, -1);
  kart.starSeconds = 0;
  kart.shield = true;
  assert.equal(pushKartOut(kart, kart.position.x + 1, kart.position.z, 1), null);
  assert.equal(kart.shield, false);
  assert.equal(pushKartOut(kart, kart.position.x + 1, kart.position.z, 1), null);
});
test("the snow shortcut requires enough height to clear its barrier", () => {
  const snow = buildTrack(tracks[2]);
  for (const height of [0, 2]) {
    const kart = kartAt(642, 0, snow);
    const { start, forward } = snow.cut;
    kart.position.copy(start).addScaledVector(forward, 16.75).setY(height);
    kart.velocity.copy(forward).multiplyScalar(34);
    kart.heading = Math.atan2(forward.x, forward.z);
    updateKart(kart, { steer: 0, throttle: 1 }, snow, 0.025);
    assert.equal(snow.cut.contains(kart.position), height > 0);
  }
});
test("saved rounds only resume for the same Grand Prix class and mirror setting", async () => {
  const { pendingRounds } = await import("../src/progress.ts");
  const profile = defaultProfile();
  profile.pending = { cc: 100, mirror: false, rounds: [{ order: ["A", "B", "C", "D", "E", "You"] }] };
  assert.equal(pendingRounds(profile).length, 0);
  profile.mode = "cup";
  assert.equal(pendingRounds(profile).length, 1);
  assert.equal(pendingRounds({ ...profile, cc: 50 }).length, 0);
  assert.equal(pendingRounds({ ...profile, mirror: true }).length, 0);
});
test("blocked storage is non-fatal and a failed replay write can be retried", async (t) => {
  const { loadReplay, saveBestReplay } = await import("../src/ghost.ts");
  const { loadProfile, saveProfile } = await import("../src/progress.ts");
  const { writeSetting, readSetting } = await import("../src/storage.ts");
  const stored = new Map();
  let full = false,
    blocked = false;
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      if (blocked) throw new Error("blocked");
      return {
        getItem: (k) => stored.get(k) ?? null,
        setItem: (key, value) => {
          if (full) throw new Error("full");
          stored.set(key, value);
        },
      };
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  const frames = Array(1206).fill(0);
  assert.equal(saveBestReplay("one", { time: 20, frames }), true);
  full = true;
  assert.equal(saveBestReplay("one", { time: 18, frames: frames.slice(0, 1086) }), false);
  assert.equal(loadReplay("one").time, 20);
  full = false;
  assert.equal(saveBestReplay("one", { time: 19, frames: frames.slice(0, 1146) }), true);
  assert.equal(loadReplay("one").time, 19);
  assert.equal(saveBestReplay("one", { time: 20, frames }), true);
  assert.equal(loadReplay("one").time, 19);
  blocked = true;
  assert.equal(writeSetting("key", "1"), false);
  assert.equal(readSetting("key"), null);
  assert.deepEqual(loadProfile(), defaultProfile());
  assert.equal(saveProfile(defaultProfile()), false);
  assert.equal(loadReplay("one"), null);
});
