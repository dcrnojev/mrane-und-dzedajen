import { DirectionalLight, Vector3 } from "three";
import { createStage } from "#shared/engine/stage";
import { createKeyboard } from "#shared/input/keyboard";
import { addHint, addMenuLink } from "#shared/ui/hud";
import { aiControls, createAiDriver, type AiDriver } from "./ai";
import { createHazards } from "./hazards";
import { createEffects } from "./effects";
import { createHud } from "./hud";
import { createPlayerInput } from "./input";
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
import { createKartWatch } from "./kartWatch";
import { createPauseMenu } from "./pause";
import { qualityLevels } from "./quality";
import { createRendering } from "./rendering";
import { createScenery } from "./scenery";
import { createSky } from "./sky";
import { createSounds } from "./sounds";
import { createSpeedLines } from "./speedLines";
import { buildTrack, createTrackMeshes } from "./track";
import { chooseTrack } from "./trackSelect";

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
stage.camera.far = 1200;
stage.camera.updateProjectionMatrix();

const keyboard = createKeyboard();
const playerInput = createPlayerInput(keyboard);
const pauseMenu = createPauseMenu();
const speedLines = createSpeedLines();
addMenuLink();
addHint(
  "WASD / arrows: drive · Shift: drift, air trick · Space: item · H: honk · M: mute · Esc: pause · Gamepad works too",
);

const sunOffset = new Vector3(40, 70, 25);
const trackDefinition = await chooseTrack();
const { theme } = trackDefinition;
createSky(
  stage.scene,
  stage.renderer,
  {
    top: theme.sky.top,
    horizon: theme.sky.horizon,
    ground: theme.lightGroundColor,
    sunGlow: "#fff2cc",
  },
  theme.fog,
  sunOffset,
);

const sun = new DirectionalLight("#fff4e0", 2.8);
Object.assign(sun.shadow.camera, {
  left: -45,
  right: 45,
  top: 45,
  bottom: -45,
  near: 1,
  far: 200,
});
stage.scene.add(sun, sun.target);
const rendering = createRendering(stage, sun);

const graphicsLabel = () => `Graphics: ${rendering.getQuality()}`;
pauseMenu.addButton(graphicsLabel(), (button) => {
  const next =
    qualityLevels[
      (qualityLevels.indexOf(rendering.getQuality()) + 1) % qualityLevels.length
    ];

  if (next) rendering.setQuality(next);

  button.textContent = graphicsLabel();
});

const track = buildTrack(trackDefinition);
const trackMeshes = createTrackMeshes(track);
const hazards = createHazards(track);
const scenery = await createScenery(track);
stage.scene.add(trackMeshes.root, scenery.root, hazards.root);

const sounds = createSounds();
const items = createItems(stage.scene, track, (event, kart) => {
  sounds.item(event, kart);
  effects.item(event, kart);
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
const kartWatch = createKartWatch(track, karts);
const effects = createEffects(stage.scene, kartWatch);
sounds.follow(kartWatch);

const idle: KartControls = {
  drift: false,
  steer: 0,
  throttle: 0,
  trick: false,
  useItem: false,
};
let elapsedSeconds = 0;
let waitingForStart = true;
let countdownLeft = countdownSeconds;
let lastCountdownNumber = countdownSeconds + 1;
let raceSeconds = 0;
let muted = sounds.isMuted();
let cameraHeading = player.heading;

const cameraAnchor = chasePosition();
stage.camera.position.copy(cameraAnchor);

stage.start((deltaSeconds) => {
  const input = playerInput.read();

  if (input.pausePressed) pauseMenu.toggle();

  if (pauseMenu.isOpen()) {
    pauseMenu.navigate(input.menu);
    sounds.engine(0, false);
    return;
  }

  elapsedSeconds += deltaSeconds;
  const racing = countdownLeft <= 0;

  if (waitingForStart) waitingForStart = input.controls.throttle <= 0;
  else if (racing) raceSeconds += deltaSeconds;
  else runCountdown(deltaSeconds);

  if (keyboard.wasPressed("KeyH")) honk();

  if (keyboard.wasPressed("KeyM")) muted = sounds.toggleMute();

  for (const kart of karts) {
    const controls = !racing
      ? idle
      : kart.isPlayer && kart.finishSeconds === null
        ? input.controls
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
  hazards.update(karts, elapsedSeconds);
  trackMeshes.animate(deltaSeconds);
  scenery.animate(deltaSeconds);

  for (const kart of karts) syncKartModel(kart, deltaSeconds, elapsedSeconds);

  followWithCamera(deltaSeconds);
  kartWatch.update(deltaSeconds);
  effects.update(deltaSeconds);
  sounds.update(stage.camera);
  sun.position.copy(player.position).add(sunOffset);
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
}, rendering.render);

function runCountdown(deltaSeconds: number): void {
  countdownLeft -= deltaSeconds;
  const shownNumber = Math.ceil(countdownLeft);

  if (shownNumber === lastCountdownNumber) return;

  lastCountdownNumber = shownNumber;
  sounds.beep(shownNumber <= 0);
}

/** Everyone nearby jumps in fright. */
function honk(): void {
  sounds.honk(player);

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

  cameraAnchor.lerp(chasePosition(), 1 - Math.exp(-8 * deltaSeconds));
  const shake = player.impactStrength * 0.6;
  stage.camera.position.set(
    cameraAnchor.x + Math.sin(elapsedSeconds * 53) * shake,
    cameraAnchor.y + Math.sin(elapsedSeconds * 61 + 1.3) * shake,
    cameraAnchor.z + Math.sin(elapsedSeconds * 47 + 2.6) * shake,
  );
  stage.camera.lookAt(
    player.position.x + Math.sin(cameraHeading) * 6,
    player.position.y + 1.2,
    player.position.z + Math.cos(cameraHeading) * 6,
  );

  const boosting = player.boostSeconds > 0;
  const speedRatio = Math.min(1, Math.abs(forwardSpeed(player)) / baseTopSpeed);
  const targetFov = 60 + speedRatio * 12 + (boosting ? 8 : 0);

  if (Math.abs(stage.camera.fov - targetFov) > 0.1) {
    stage.camera.fov +=
      (targetFov - stage.camera.fov) * (1 - Math.exp(-6 * deltaSeconds));
    stage.camera.updateProjectionMatrix();
  }

  speedLines.update(boosting, deltaSeconds);
}
