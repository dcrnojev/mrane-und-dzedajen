import { Color, DirectionalLight, HemisphereLight, MathUtils } from "three";
import { createStage } from "#shared/engine/stage";
import { createKeyboard } from "#shared/input/keyboard";
import { addHint, addMenuLink } from "#shared/ui/hud";
import { NoiseRings, Pebble } from "./effects";
import type { Noise } from "./guards";
import { createHud, type Overlay } from "./hud";
import { initialLanguage, saveLanguage, texts, type Language, type WinStats } from "./i18n";
import { tileRows } from "./level";
import { tileCenter, TileMap } from "./map";
import { createBikeModel, createExitArrow, createKeyModel, createLumpModel } from "./models";
import { Player } from "./player";
import { Security } from "./security";
import { Sound } from "./sound";
import { createTouchControls } from "./touch";
import { buildWorld } from "./world";

/** Lines of pixels the 3D view is drawn at before it is scaled up, for the chunky retro look. */
const renderLines = 360;
const cameraTilt = MathUtils.degToRad(24);
const fieldOfView = 32;
const throwCooldownSeconds = 1.2;
const pickupDistance = 0.8;

const map = new TileMap(tileRows);
const marker = (char: string) => {
  const tile = map.find(char)[0];
  if (!tile) throw new Error(`The map has no "${char}".`);
  return tileCenter(tile);
};
const startPoint = marker("P");
const keyPoint = marker("K");
const lumpPoint = marker("G");
const bikePoint = marker("E");
const doorPoints = map.find("D").map(tileCenter);

const stage = createStage();
const { scene, camera, renderer } = stage;
const keyboard = createKeyboard();
let language: Language = initialLanguage();
let t = texts[language];
document.documentElement.lang = language;
const touch = createTouchControls(t);
const hud = createHud(t);
const sound = new Sound();
const usesTouch = window.matchMedia("(pointer: coarse)").matches;

addMenuLink();
const hint = usesTouch ? null : addHint(t.hint);
touch.setVisible(usesTouch);
window.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "touch") touch.setVisible(true);
});

scene.background = new Color("#0b0e1c");
scene.add(new HemisphereLight("#8195cc", "#2b2535", 1.7));
const moon = new DirectionalLight("#b9c8ff", 1.2);
moon.position.set(-8, 14, -5);
scene.add(moon);

const world = buildWorld(scene, map);
const player = new Player(scene, map);
const rings = new NoiseRings(scene);
const pebble = new Pebble(scene);
const security = new Security(scene, map, {
  alarm() {
    sound.alarm();
    hud.flash("#ff2a1a");
  },
  noticed: () => sound.noticed(),
});

const keyModel = createKeyModel();
keyModel.position.set(keyPoint.x, 0.6, keyPoint.z);
scene.add(keyModel);
const lump = createLumpModel();
lump.root.position.set(lumpPoint.x, 0, lumpPoint.z - 0.25);
scene.add(lump.root);
const bike = createBikeModel();
bike.position.set(bikePoint.x, 0, bikePoint.z);
bike.rotation.y = 0.4;
scene.add(bike);
const exitArrow = createExitArrow();
exitArrow.position.set(bikePoint.x, 1.8, bikePoint.z);
exitArrow.visible = false;
scene.add(exitArrow);

type Phase = "briefing" | "playing" | "caught" | "paused" | "won";
let phase: Phase = "briefing";
let hasKey = false;
let doorOpen = false;
let checkpoint = startPoint;
let timesCaught = 0;
let playSeconds = 0;
let elapsedSeconds = 0;
let caughtTimer = 0;
let throwCooldown = 0;
let lockedNoticeCooldown = 0;

player.placeAt(startPoint.x, startPoint.z);
if (import.meta.env.DEV) applyDevShortcuts();
refreshObjective();

/** Dev server only: `?at=col,row` starts on that tile and `&key` starts with the museum key, to test a spot quickly. */
function applyDevShortcuts(): void {
  const params = new URLSearchParams(window.location.search);
  const [col, row] = (params.get("at") ?? "").split(",").map(Number);
  if (col !== undefined && row !== undefined && Number.isFinite(col) && Number.isFinite(row)) {
    player.placeAt(col + 0.5, row + 0.5);
    checkpoint = { x: col + 0.5, z: row + 0.5 };
  }
  if (params.has("key")) {
    hasKey = true;
    keyModel.visible = false;
  }
}

openOverlay(
  () => ({ title: t.briefingTitle, body: t.briefing(usesTouch), button: t.start }),
  () => {
    sound.unlock();
    phase = "playing";
  },
);

function setLanguage(next: Language): void {
  language = next;
  t = texts[next];
  saveLanguage(next);
  document.documentElement.lang = next;
  if (hint) hint.textContent = t.hint;
  touch.setTexts(t);
  hud.setTexts(t);
  refreshObjective();
}

/** Shows an overlay with the language buttons; switching language redraws it in place. */
function openOverlay(build: () => Overlay, onClose: () => void): void {
  hud.showOverlay(build(), onClose, {
    current: language,
    choose(next) {
      setLanguage(next);
      openOverlay(build, onClose);
    },
  });
}

function refreshObjective(): void {
  if (player.carryingLump) hud.setObjective(t.objectiveEscape);
  else if (hasKey) hud.setObjective(t.objectiveTakeLump);
  else hud.setObjective(t.objectiveFindKey);
  hud.setItems(hasKey, player.carryingLump);
}

function readControls() {
  const touchState = touch.read();
  let moveX = keyboard.axis(["KeyA", "ArrowLeft"], ["KeyD", "ArrowRight"]);
  let moveZ = keyboard.axis(["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]);
  const keyLength = Math.hypot(moveX, moveZ);
  if (keyLength > 0) {
    moveX /= keyLength;
    moveZ /= keyLength;
  } else {
    moveX = touchState.moveX;
    moveZ = touchState.moveZ;
  }
  return {
    move: {
      x: moveX,
      z: moveZ,
      sneaking: keyboard.isDown("ShiftLeft") || keyboard.isDown("ShiftRight") || touchState.sneaking,
    },
    throwPebble: keyboard.wasPressed("Space") || keyboard.wasPressed("KeyE") || touchState.throwPressed,
    pause: keyboard.wasPressed("KeyP") || keyboard.wasPressed("Escape") || touchState.pausePressed,
    mute: keyboard.wasPressed("KeyM"),
  };
}

function pause(): void {
  phase = "paused";
  sound.setSiren(false);
  openOverlay(
    () => ({ title: t.pauseTitle, body: [t.pauseBody], button: t.resume }),
    () => (phase = "playing"),
  );
}

function getCaught(): void {
  phase = "caught";
  timesCaught++;
  caughtTimer = 1.8;
  sound.setSiren(false);
  sound.caught();
  hud.flash("#ff0000");
  hud.showToast(t.caught, 1.8);
}

function respawn(): void {
  player.placeAt(checkpoint.x, checkpoint.z);
  player.shieldSeconds = 2;
  security.reset();
  phase = "playing";
}

function win(): void {
  phase = "won";
  sound.setSiren(false);
  sound.win();
  const minutes = Math.floor(playSeconds / 60);
  const seconds = Math.floor(playSeconds % 60)
    .toString()
    .padStart(2, "0");
  const alarms = security.alarmsRaised;
  const stats: WinStats = {
    time: `${minutes}:${seconds}`,
    alarms,
    timesCaught,
    rank: alarms === 0 && timesCaught === 0 ? "ghost" : alarms <= 2 && timesCaught <= 1 ? "fox" : "tourist",
  };
  openOverlay(
    () => ({ title: t.winTitle, body: t.win(stats), button: t.playAgain, tone: "win" }),
    () => window.location.reload(),
  );
}

const distanceTo = (point: { x: number; z: number }) => Math.hypot(player.x - point.x, player.z - point.z);

function play(dt: number, controls: ReturnType<typeof readControls>): void {
  if (controls.pause) return pause();
  playSeconds += dt;

  const noises: Noise[] = [];
  const footstep = player.update(dt, controls.move, elapsedSeconds);
  if (footstep) {
    sound.footstep(footstep.surface, footstep.loudness);
    if (footstep.noise) {
      noises.push(footstep.noise);
      rings.show(footstep.noise, "#ffffff");
    }
  }

  throwCooldown -= dt;
  if (controls.throwPebble && throwCooldown <= 0 && !pebble.flying) {
    pebble.throw(map, player.x, player.z, player.facing);
    sound.throwPebble();
    throwCooldown = throwCooldownSeconds;
  }
  const landing = pebble.update(dt);
  if (landing) {
    noises.push(landing);
    rings.show(landing, "#9fe8ff");
    sound.pebbleLands();
  }

  const caught = security.update(dt, { x: player.x, z: player.z, sneaking: player.sneaking, visible: player.shieldSeconds <= 0 }, noises);
  sound.setSiren(security.status === "alert");
  if (caught) return getCaught();

  if (!hasKey && distanceTo(keyPoint) < pickupDistance) {
    hasKey = true;
    keyModel.visible = false;
    checkpoint = keyPoint;
    sound.pickup();
    hud.showToast(t.keyFound);
    refreshObjective();
  }

  lockedNoticeCooldown -= dt;
  const nearDoor = doorPoints.some((door) => distanceTo(door) < 1.3);
  if (nearDoor && !doorOpen && hasKey) {
    doorOpen = true;
    world.openDoor();
    sound.door();
    hud.showToast(t.doorOpened);
  } else if (nearDoor && !doorOpen && lockedNoticeCooldown <= 0) {
    lockedNoticeCooldown = 3;
    sound.locked();
    hud.showToast(t.doorLocked);
  }

  if (!player.carryingLump && distanceTo(lumpPoint) < pickupDistance + 0.2) {
    player.setCarrying(true);
    lump.lump.visible = false;
    checkpoint = lumpPoint;
    security.becomeWary();
    exitArrow.visible = true;
    sound.pickup();
    hud.showToast(t.lumpTaken, 3.5);
    refreshObjective();
  }

  if (player.carryingLump && distanceTo(bikePoint) < 1) win();
}

// Camera: a steep, slightly tilted view that keeps about the same number of tiles on screen at any window shape.
let viewDistance = 20;
let visibleWidth = 20;
let visibleHeight = 15;
const focus = { x: player.x, z: player.z };

function fitView(width: number, height: number): void {
  const aspect = width / height;
  visibleHeight = Math.max(14, 12 / aspect);
  visibleWidth = visibleHeight * aspect;
  viewDistance = visibleHeight / (2 * Math.tan(MathUtils.degToRad(fieldOfView / 2)));
  camera.fov = fieldOfView;
  camera.far = viewDistance * 3;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, renderLines / height));
}
fitView(window.innerWidth, window.innerHeight);
stage.onResize(fitView);

function clampFocus(value: number, visible: number, size: number): number {
  const margin = visible / 2 - 1;
  return size - 2 * margin <= 0 ? size / 2 : MathUtils.clamp(value, margin, size - margin);
}

function updateCamera(dt: number): void {
  const follow = 1 - Math.exp(-dt * 6);
  focus.x += (clampFocus(player.x, visibleWidth, map.width) - focus.x) * follow;
  focus.z += (clampFocus(player.z, visibleHeight, map.height) - focus.z) * follow;
  camera.position.set(focus.x, Math.cos(cameraTilt) * viewDistance, focus.z + Math.sin(cameraTilt) * viewDistance);
  camera.lookAt(focus.x, 0, focus.z);
}
updateCamera(1);

stage.start((dt) => {
  elapsedSeconds += dt;
  const controls = readControls();
  if (controls.mute) {
    sound.setMuted(!sound.muted);
    hud.showToast(sound.muted ? t.soundOff : t.soundOn, 1.2);
  }

  world.update(elapsedSeconds);
  keyModel.rotation.y = elapsedSeconds * 2;
  keyModel.position.y = 0.6 + Math.sin(elapsedSeconds * 3) * 0.1;
  lump.lump.rotation.y = elapsedSeconds * 0.8;
  exitArrow.position.y = 1.8 + Math.sin(elapsedSeconds * 4) * 0.15;
  hud.update(dt);

  if (phase === "playing") play(dt, controls);
  else if (phase === "caught") {
    caughtTimer -= dt;
    if (caughtTimer <= 0) respawn();
  }
  rings.update(dt);
  hud.setStatus(security.status, security.alarmSecondsLeft, player.sneaking);
  updateCamera(dt);
});
