import { DirectionalLight, Fog, HemisphereLight, Color, Vector3 } from "three";
import { createStage } from "#shared/engine/stage";
import { createKeyboard } from "#shared/input/keyboard";
import { addHint, addMenuLink } from "#shared/ui/hud";
import { aiControls, createAiDriver, type AiDriver } from "./ai";
import { createHud } from "./hud";
import { createItems } from "./items";
import {
  baseTopSpeed,
  createKart,
  forwardSpeed,
  isAirborne,
  raceProgress,
  resolveKartCollisions,
  startingSlot,
  syncKartModel,
  updateKart,
  type Kart,
  type KartControls,
  type KartSetup,
} from "./kart";
import { createScenery } from "./scenery";
import { createSounds } from "./sounds";
import { buildTrack, createTrackMeshes } from "./track";

const lapCount = 3;
const countdownSeconds = 3;
const honkStartleDistance = 18;

const roster: (KartSetup & { skill: number })[] = [
  {
    name: "Turbo Oma",
    color: "#a55eea",
    hat: "crown",
    isPlayer: false,
    skill: 0.99,
  },
  {
    name: "Professor Wobble",
    color: "#1e90ff",
    hat: "propeller",
    isPlayer: false,
    skill: 0.96,
  },
  {
    name: "Baron von Bump",
    color: "#2ed573",
    hat: "top",
    isPlayer: false,
    skill: 0.97,
  },
  {
    name: "Lady Honk",
    color: "#ffa502",
    hat: "party",
    isPlayer: false,
    skill: 0.94,
  },
  { name: "You", color: "#ff4757", hat: "party", isPlayer: true, skill: 1 },
  {
    name: "Kapitän Kaputt",
    color: "#ff6bcb",
    hat: "propeller",
    isPlayer: false,
    skill: 0.92,
  },
];

const stage = createStage();
stage.renderer.shadowMap.enabled = true;
stage.camera.far = 1200;
stage.camera.updateProjectionMatrix();

const keyboard = createKeyboard();
addMenuLink();
addHint("WASD / arrows: drive · Space: use item · H: honk · M: mute");

const sky = new Color("#8fd3ff");
stage.scene.background = sky;
stage.scene.fog = new Fog(sky, 160, 520);
stage.scene.add(new HemisphereLight("#ffffff", "#5a7d3a", 1.6));

const sun = new DirectionalLight("#fff4e0", 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, {
  left: -45,
  right: 45,
  top: 45,
  bottom: -45,
  near: 1,
  far: 200,
});
stage.scene.add(sun, sun.target);

const track = buildTrack();
const trackMeshes = createTrackMeshes(track);
stage.scene.add(trackMeshes.root, createScenery(track));

const sounds = createSounds();
const items = createItems(stage.scene, track, (event, kart) => {
  if (kart.isPlayer) sounds.item(event);
});

const drivers = new Map<Kart, AiDriver>();
const karts = roster.map((setup, slot) => {
  const { index, lateral } = startingSlot(track, slot);
  const kart = createKart(setup, track, index, lateral);
  drivers.set(kart, createAiDriver(setup.skill));
  stage.scene.add(kart.model.root);
  return kart;
});

const player = karts.find((kart) => kart.isPlayer)!;
const hud = createHud(track, karts.length);

const idle: KartControls = { steer: 0, throttle: 0, useItem: false };
let elapsedSeconds = 0;
let waitingForStart = true;
let countdownLeft = countdownSeconds;
let lastCountdownNumber = countdownSeconds + 1;
let raceSeconds = 0;
let muted = false;
let cameraHeading = player.heading;

stage.camera.position.copy(chasePosition());

stage.start((deltaSeconds) => {
  elapsedSeconds += deltaSeconds;
  const racing = countdownLeft <= 0;

  if (waitingForStart)
    waitingForStart = !keyboard.isDown("KeyW") && !keyboard.isDown("ArrowUp");
  else if (racing) raceSeconds += deltaSeconds;
  else runCountdown(deltaSeconds);

  const playerUsesItem = keyboard.wasPressed("Space");

  if (keyboard.wasPressed("KeyH")) honk();

  if (keyboard.wasPressed("KeyM")) muted = sounds.toggleMute();

  for (const kart of karts) {
    const controls = !racing
      ? idle
      : kart.isPlayer && kart.finishSeconds === null
        ? playerControls(playerUsesItem)
        : aiControls(
            kart,
            drivers.get(kart)!,
            track,
            player,
            elapsedSeconds,
            deltaSeconds,
          );

    if (controls.useItem && kart.item) items.use(kart);

    updateKart(kart, controls, track, deltaSeconds);

    if (kart.lapsCompleted >= lapCount && kart.finishSeconds === null)
      kart.finishSeconds = raceSeconds;
  }

  resolveKartCollisions(karts);
  items.update(karts, elapsedSeconds);
  trackMeshes.animate(deltaSeconds);

  for (const kart of karts) syncKartModel(kart, deltaSeconds, elapsedSeconds);

  followWithCamera(deltaSeconds);
  sun.position.copy(player.position).add(new Vector3(40, 70, 25));
  sun.target.position.copy(player.position);

  const standings = [...karts].sort(compareStandings);
  hud.update({
    countdown: waitingForStart
      ? null
      : !racing
        ? String(Math.ceil(countdownLeft))
        : raceSeconds < 1
          ? "GO!"
          : null,
    item: player.item,
    lap: Math.max(1, Math.min(lapCount, player.lapsCompleted + 1)),
    lapCount,
    muted,
    position: standings.indexOf(player) + 1,
    prompt: waitingForStart ? "Hold W or ↑ to start" : null,
    raceSeconds: player.finishSeconds ?? raceSeconds,
  });
  hud.drawMinimap(karts);

  if (player.finishSeconds !== null) hud.showResults(standings);

  sounds.engine(
    Math.min(1, Math.abs(forwardSpeed(player)) / baseTopSpeed),
    player.boostSeconds > 0,
  );
});

function playerControls(useItem: boolean): KartControls {
  return {
    steer: keyboard.axis(["KeyA", "ArrowLeft"], ["KeyD", "ArrowRight"]),
    throttle: keyboard.axis(["KeyS", "ArrowDown"], ["KeyW", "ArrowUp"]),
    useItem,
  };
}

function runCountdown(deltaSeconds: number): void {
  countdownLeft -= deltaSeconds;
  const shownNumber = Math.ceil(countdownLeft);

  if (shownNumber === lastCountdownNumber) return;

  lastCountdownNumber = shownNumber;
  sounds.beep(shownNumber <= 0);
}

/** Everyone nearby jumps in fright. */
function honk(): void {
  sounds.honk();

  for (const kart of karts) {
    if (
      kart === player ||
      isAirborne(kart) ||
      kart.position.distanceTo(player.position) > honkStartleDistance
    )
      continue;

    kart.verticalSpeed = 6;
    kart.squashVelocity += 3;
  }
}

function compareStandings(a: Kart, b: Kart): number {
  if (a.finishSeconds !== null && b.finishSeconds !== null)
    return a.finishSeconds - b.finishSeconds;

  if (a.finishSeconds !== null) return -1;

  if (b.finishSeconds !== null) return 1;

  return raceProgress(b, track) - raceProgress(a, track);
}

function chasePosition(): Vector3 {
  return new Vector3(
    player.position.x - Math.sin(cameraHeading) * 9,
    player.position.y + 4.2,
    player.position.z - Math.cos(cameraHeading) * 9,
  );
}

function followWithCamera(deltaSeconds: number): void {
  // The camera ignores spin-outs, so a jelly hit spins the kart on screen instead of whipping the view around.
  if (player.spinSeconds === 0) {
    const turn = Math.atan2(
      Math.sin(player.heading - cameraHeading),
      Math.cos(player.heading - cameraHeading),
    );
    cameraHeading += turn * (1 - Math.exp(-5 * deltaSeconds));
  }

  stage.camera.position.lerp(chasePosition(), 1 - Math.exp(-8 * deltaSeconds));
  stage.camera.lookAt(
    player.position.x + Math.sin(cameraHeading) * 6,
    player.position.y + 1.2,
    player.position.z + Math.cos(cameraHeading) * 6,
  );

  const targetFov = player.boostSeconds > 0 ? 80 : 65;

  if (Math.abs(stage.camera.fov - targetFov) > 0.1) {
    stage.camera.fov +=
      (targetFov - stage.camera.fov) * (1 - Math.exp(-6 * deltaSeconds));
    stage.camera.updateProjectionMatrix();
  }
}
