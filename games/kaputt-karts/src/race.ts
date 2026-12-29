import { DirectionalLight, MathUtils, Vector3 } from "three";
import type { Stage } from "#shared/engine/stage";
import type { Keyboard } from "#shared/input/keyboard";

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
  keepInsideWalls,
  raceProgress,
  resolveKartCollisions,
  startingSlot,
  syncKartModel,
  updateKart,
  type Kart,
  type KartControls,
  type KartSetup,
} from "./kart";
import { buildKartModel } from "./kartModel";
import { createKartWatch } from "./kartWatch";
import type { MusicPhase } from "./music";
import { createPauseMenu } from "./pause";
import { loadQuality, qualityLevels, qualitySettings } from "./quality";
import { createRendering } from "./rendering";
import { createScenery } from "./scenery";
import { createSky } from "./sky";
import { createSounds } from "./sounds";
import type { SpeedLines } from "./speedLines";
import { createTouchControls } from "./touch";
import { buildTrack, coastWall, createTrackMeshes, findNearestIndex, lateralOffset } from "./track";
import type { Group } from "three";
import { solo, courseKey, pace, type Profile, type Round } from "./progress";
import type { TrackDefinition } from "./tracks";
import { ghostDriver, loadReplay, recordFrame } from "./ghost";
import { results, type Choice } from "./results";
import { drivingAids } from "./driving";
import { shortcutTarget } from "./shortcut";
import { disposeTree } from "./resources";

const lapCount = 3;
const countdownSeconds = 3;
const honkStartleDistance = 18;

const racers: (KartSetup & { skill: number })[] = [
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
  { name: "You", color: "#ff7306", hat: "helmet", isPlayer: true, skill: 1 },
  {
    name: "Kapitän Kaputt",
    color: "#ff6bcb",
    hat: "propeller",
    isPlayer: false,
    skill: 0.92,
  },
];

export async function race(
  stage: Stage,
  keyboard: Keyboard,
  roadster: Group,
  speedLines: SpeedLines,
  trackDefinition: TrackDefinition,
  profile: Profile,
  rounds: Round[],
  tour: boolean,
) {
  const { mode, cc, mirror, outfit } = profile;
  const alone = solo(mode);
  const roster = racers.filter((k) => !alone || k.isPlayer).map((k) => (k.isPlayer ? { ...k, ...outfit } : k));
  const initialQuality = loadQuality();
  const initialSettings = qualitySettings[initialQuality];
  const lifecycle = new AbortController();
  const signal = lifecycle.signal;
  let finish!: (choice: Choice) => void;
  const done = new Promise<Choice>((resolve) => {
    finish = resolve;
  });
  const sounds = createSounds(signal);
  const pauseMenu = createPauseMenu(
    () => finish("restart"),
    () => finish("menu"),
    signal,
  );
  const hasTouch = matchMedia("(any-pointer: coarse)").matches;
  const { theme } = trackDefinition;
  const riviera = theme.props === "coast";
  const sunOffset = riviera ? new Vector3(-45, 65, -46) : new Vector3(40, 70, 25);
  const environment = createSky(
    stage.scene,
    stage.renderer,
    {
      top: theme.sky.top,
      horizon: theme.sky.horizon,
      ground: theme.lightGroundColor,
      sunGlow: "#fff2cc",
      cloudScale: initialSettings.cloudScale,
    },
    theme.fog,
    sunOffset,
  );

  const sun = riviera ? new DirectionalLight("#ffe0b3", 3.35) : new DirectionalLight("#fff4e0", 2.8);
  if (riviera) {
    sun.shadow.normalBias = 0.035;
    sun.shadow.bias = -0.00015;
  }
  Object.assign(sun.shadow.camera, {
    left: -45,
    right: 45,
    top: 45,
    bottom: -45,
    near: 1,
    far: 200,
  });
  stage.scene.add(sun, sun.target);
  const rendering = createRendering(stage, sun, initialQuality, riviera ? 0.23 : undefined);

  const graphicsLabel = () => `Graphics: ${rendering.getQuality()}`;
  pauseMenu.addButton(graphicsLabel(), (button) => {
    const next = qualityLevels[(qualityLevels.indexOf(rendering.getQuality()) + 1) % qualityLevels.length];

    if (next) rendering.setQuality(next);

    button.textContent = graphicsLabel();
  });

  const engineLabel = () => `Engine: ${sounds.engineLevel()}`;
  pauseMenu.addButton(engineLabel(), (button) => {
    sounds.toggleEngineLevel();
    button.textContent = engineLabel();
  });
  const musicLabel = () => `Music: ${sounds.musicLevel()}`;
  pauseMenu.addButton(musicLabel(), (button) => {
    sounds.cycleMusicLevel();
    button.textContent = musicLabel();
  });

  const track = buildTrack(trackDefinition, mirror);
  const grid = roster.map((_, slot) => startingSlot(track, slot));
  const trackMeshes = createTrackMeshes(track, grid);
  const hazards = alone ? null : createHazards(track);
  const scenery = await createScenery(track);
  stage.scene.add(trackMeshes.root, scenery.root);
  if (hazards) stage.scene.add(hazards.root);

  const items = alone
    ? null
    : createItems(stage.scene, track, (event, kart) => {
        sounds.item(event, kart);
        effects.item(event, kart);
      });

  const drivers = new Map<Kart, AiDriver>();
  const karts = roster.map((setup, slot) => {
    const { index, lateral } = grid[slot]!;
    const kart = createKart(
      setup,
      track,
      index,
      lateral,
      buildKartModel(roadster, setup.color, setup.hat, setup.isPlayer ? outfit : undefined),
    );
    drivers.set(kart, createAiDriver(setup.skill, slot));
    syncKartModel(kart, 0, 0);
    stage.scene.add(kart.model.root);
    return kart;
  });

  const player = karts.find((kart) => kart.isPlayer)!;
  const frames: number[] = [];
  const replay = mode === "ghost" ? loadReplay(courseKey(trackDefinition.id, profile)) : null;
  let ghost: ((s: number) => void) | undefined;
  if (replay) {
    const model = buildKartModel(roadster, "#50dfff", "helmet").root;
    stage.scene.add(model);
    ghost = ghostDriver(model, replay);
    model.visible = false;
  }
  const aids = drivingAids(track, karts, player);
  const laps: number[] = [];
  let lastLap = 0,
    metres = 0;
  let resultScreen: HTMLElement | undefined;
  const hud = createHud(track, karts.length);
  const touch = hasTouch ? createTouchControls(signal) : undefined;
  const playerInput = createPlayerInput(keyboard, touch);
  const kartWatch = createKartWatch(track, karts);
  const effects = createEffects(stage.scene, kartWatch);
  sounds.follow(kartWatch, theme.props);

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

  const soundLabel = () => (muted ? "Unmute" : "Mute");
  const soundButton = touch && pauseMenu.addButton(soundLabel(), toggleMute);
  function toggleMute() {
    muted = sounds.toggleMute();
    if (soundButton) soundButton.textContent = soundLabel();
  }

  if (touch) {
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden && !pauseMenu.isOpen() && player.finishSeconds === null) pauseMenu.toggle();
      },
      { signal },
    );
  }

  const cameraDistance = riviera ? 7.7 : 6.6;
  const cameraAnchor = chasePosition();
  stage.camera.position.copy(cameraAnchor);

  let intro = tour ? 4.8 : 0;
  const skip = document.createElement("button");
  skip.className = "kk-skip";
  skip.textContent = trackDefinition.name + "  ·  Skip tour  ›";
  skip.onclick = () => {
    intro = 0;
  };
  if (tour) document.body.appendChild(skip);
  function tick(deltaSeconds: number) {
    if (resultScreen) {
      const { menu } = playerInput.read();
      if (menu.back) finish("menu");
      if (menu.confirm) resultScreen.querySelector("button")?.click();
      sounds.update(stage.camera, musicPhase(resultScreen.dataset.won === "true"));
      return;
    }
    const input = playerInput.read();

    if (mirror) input.controls.steer *= -1;
    if (intro > 0) {
      if (input.controls.throttle > 0 || input.menu.confirm || input.pausePressed || keyboard.wasPressed("Enter")) intro = 0;
      else intro = Math.max(0, intro - deltaSeconds);
    }
    if (intro > 0) {
      hud.root.hidden = true;
      touch?.setVisible(false);
      const shot = (4.8 - intro) / 1.6;
      const segment = Math.min(2, Math.floor(shot));
      const fraction = shot - segment;
      const index = { meadow: [50, 445, 810], coast: [950, 432, 707], snow: [3, 440, 612] }[theme.props][segment]!;
      const sample = track.samples[index]!;
      const tunnel = theme.props === "snow" && segment === 1;
      stage.camera.position
        .copy(sample.point)
        .addScaledVector(sample.forward, 18 * fraction)
        .addScaledVector(sample.right, tunnel ? 0 : -6 + fraction * 4)
        .setY(tunnel ? 4 : 11 - fraction * 5);
      stage.camera.lookAt(track.samples[index + 36]!.point.clone().setY(1.7));
      hazards?.update([], 4.8 - intro);
      sun.position.copy(sample.point).add(sunOffset);
      sun.target.position.copy(sample.point);
      trackMeshes.animate(deltaSeconds);
      scenery.animate(deltaSeconds);
      return;
    }
    if (skip.isConnected) skip.remove();
    hud.root.hidden = false;
    if (input.pausePressed) pauseMenu.toggle();
    if (keyboard.wasPressed("KeyM") && !pauseMenu.isOpen()) toggleMute();
    sounds.setPaused(pauseMenu.isOpen());
    touch?.setVisible(!pauseMenu.isOpen() && player.finishSeconds === null);

    if (pauseMenu.isOpen()) {
      pauseMenu.navigate(input.menu);
      return;
    }

    elapsedSeconds += deltaSeconds;
    const racing = countdownLeft <= 0;

    if (waitingForStart) waitingForStart = input.controls.throttle <= 0;
    else if (racing) raceSeconds += deltaSeconds;
    else runCountdown(deltaSeconds);

    if (!racing) aids.countdown(input.controls.throttle > 0.2, countdownLeft);
    else aids.update(deltaSeconds);
    if (input.honkPressed) honk();

    for (const kart of karts) {
      const controls = !racing
        ? idle
        : kart.isPlayer && kart.finishSeconds === null
          ? input.controls
          : aiControls(kart, drivers.get(kart)!, track, player, elapsedSeconds, deltaSeconds, {
              karts,
              cc,
              items,
              hazards,
              shortcut: cc >= 100 && drivers.get(kart)!.skill >= 0.96 ? shortcutTarget(track, kart) : null,
            });

      if (controls.useItem && kart.item) items?.use(kart, karts);

      updateKart(kart, controls, track, deltaSeconds, pace[cc]);
      if (kart === player && racing && player.finishSeconds === null) {
        metres += player.velocity.length() * deltaSeconds;
        if (player.lapsCompleted > laps.length) {
          const split = raceSeconds - lastLap;
          lastLap = raceSeconds;
          laps.push(split);
          aids.lap(laps.length, split);
        }
      }
      // Let the player rev on the grid while the countdown still holds the kart.
      sounds.engine(kart, !racing && kart.isPlayer ? input.controls.throttle : controls.throttle);

      if (kart.lapsCompleted >= lapCount && kart.finishSeconds === null) {
        kart.finishSeconds = raceSeconds;
        kart.starSeconds = 0;
      }
    }

    resolveKartCollisions(karts);
    items?.update(karts, elapsedSeconds);
    const before = player.impactStrength,
      shield = player.shield;
    hazards?.update(karts, elapsedSeconds);
    if (shield && !player.shield) sounds.item("shield-break", player);
    if (before < 0.85 && player.impactStrength === 1) {
      sounds.item("boing", player);
      effects.item("boing", player);
    }
    trackMeshes.animate(deltaSeconds);
    scenery.animate(deltaSeconds);

    for (const kart of karts) {
      // A hit from a beach ball or a rival can push a kart through the narrow parapet after its own move.
      keepInsideWalls(kart, track);
      syncKartModel(kart, deltaSeconds, elapsedSeconds);
    }

    if (alone && (player.finishSeconds === null || player.finishSeconds === raceSeconds)) recordFrame(frames, raceSeconds, player);
    if (racing) ghost?.(raceSeconds);
    followWithCamera(deltaSeconds);
    kartWatch.update(deltaSeconds);
    effects.update(deltaSeconds);
    sun.position.copy(player.position).add(sunOffset);
    sun.target.position.copy(player.position);

    const standings = [...karts].sort(compareStandings);
    sounds.update(stage.camera, musicPhase(standings[0] === player));
    hud.update({
      player,
      status: waitingForStart
        ? replay
          ? "Ghost · " + replay.time.toFixed(2) + "s"
          : ""
        : !racing
          ? "Release, then gas just before GO"
          : player.finishSeconds !== null
            ? "Finished!"
            : aids.status(),
      countdown: waitingForStart ? null : !racing ? String(Math.ceil(countdownLeft)) : raceSeconds < 1 ? "GO!" : null,
      item: player.item,
      starSeconds: player.starSeconds,
      lap: Math.max(1, Math.min(lapCount, player.lapsCompleted + 1)),
      lapCount,
      muted,
      position: standings.indexOf(player) + 1,
      prompt: waitingForStart ? (touch ? "Push ↑ or tap Gas" : "Hold W or ↑ to start") : null,
      raceSeconds: player.finishSeconds ?? raceSeconds,
    });
    hud.drawMinimap(karts);
    touch?.setItem(player.item);

    if (player.finishSeconds !== null && (standings.every((k) => k.finishSeconds !== null) || raceSeconds - player.finishSeconds >= 4)) {
      const round = { order: standings.map((k) => k.name), seconds: standings.map((k) => k.finishSeconds), laps };
      hud.root.hidden = true;
      touch?.setVisible(false);
      resultScreen = results(profile, trackDefinition, rounds, round, metres, frames, replay?.time, finish);
      resultScreen.dataset.won = String(standings[0] === player);
    }
  }
  stage.start(tick, rendering.render);
  const choice = await done;
  lifecycle.abort();
  skip.remove();
  resultScreen?.remove();
  hud.root.remove();
  rendering.dispose();
  environment.dispose();
  stage.scene.environment = null;
  stage.scene.fog = null;
  disposeTree(stage.scene);
  stage.renderer.renderLists.dispose();
  speedLines.update(false, 1);
  return choice;

  function musicPhase(leading: boolean): MusicPhase {
    if (waitingForStart) return "grid";
    if (countdownLeft > 0) return "countdown";
    if (player.finishSeconds !== null) return (replay ? player.finishSeconds < replay.time : leading) ? "win" : "finish";
    return player.lapsCompleted === lapCount - 1 ? "final" : "race";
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
    sounds.honk(player);

    for (const kart of karts) {
      if (kart === player || kart.starSeconds > 0 || isAirborne(kart) || kart.position.distanceTo(player.position) > honkStartleDistance)
        continue;

      kart.verticalSpeed = 6;
      kart.squashVelocity += 3;
    }
  }

  function compareStandings(a: Kart, b: Kart): number {
    if (a.finishSeconds !== null && b.finishSeconds !== null) return a.finishSeconds - b.finishSeconds;

    if (a.finishSeconds !== null) return -1;

    if (b.finishSeconds !== null) return 1;

    return raceProgress(b, track) - raceProgress(a, track);
  }

  function chasePosition(): Vector3 {
    return new Vector3(
      player.position.x - Math.sin(cameraHeading) * cameraDistance,
      player.position.y + (riviera ? 3.32 : 3.04),
      player.position.z - Math.cos(cameraHeading) * cameraDistance,
    );
  }

  /** Slide along the stonework when a drift would swing the camera through it. */
  function clearCoastWalls(chase: Vector3): void {
    const limit = coastWall - 1;
    const index = findNearestIndex(track, chase, player.trackIndex);
    const lateral = lateralOffset(track, chase, index);
    if (Math.abs(lateral) <= limit) return;
    const { right, forward } = track.samples[index]!;
    chase.addScaledVector(right, Math.sign(lateral) * limit - lateral);

    // Recover the trailing distance along the road, even with the kart pointing across it.
    const across = lateralOffset(track, player.position, index) - Math.sign(lateral) * limit;
    const behind = (player.position.x - chase.x) * forward.x + (player.position.z - chase.z) * forward.z;
    const reach = Math.sqrt(Math.max(0, cameraDistance ** 2 - across ** 2));
    chase.addScaledVector(forward, behind - reach * MathUtils.clamp(behind / 2, -1, 1));
    const adjusted = findNearestIndex(track, chase, index);
    const offset = lateralOffset(track, chase, adjusted);
    chase.addScaledVector(track.samples[adjusted]!.right, MathUtils.clamp(offset, -limit, limit) - offset);
  }

  function followWithCamera(deltaSeconds: number): void {
    // The camera ignores spin-outs, so a jelly hit spins the kart on screen instead of whipping the view around.
    if (player.spinSeconds === 0) {
      const turn = Math.atan2(Math.sin(player.heading - cameraHeading), Math.cos(player.heading - cameraHeading));
      cameraHeading += turn * (1 - Math.exp(-5 * deltaSeconds));
    }

    const chase = chasePosition();
    if (riviera) {
      if (track.cut.contains(player.position, 1) && lateralOffset(track, player.position, player.trackIndex) > 9) {
        const lateral = track.cut.side(chase);
        chase.addScaledVector(track.cut.right, MathUtils.clamp(lateral, -3.6, 3.6) - lateral);
      } else clearCoastWalls(chase);
    }
    // Smooth the height over ramps without letting speed push the kart into the distance.
    cameraAnchor.x = chase.x;
    cameraAnchor.z = chase.z;
    cameraAnchor.y += (chase.y - cameraAnchor.y) * (1 - Math.exp(-8 * deltaSeconds));
    const forwardX = (player.position.x - chase.x) / cameraDistance;
    const forwardZ = (player.position.z - chase.z) / cameraDistance;
    // When pinned sideways against a wall, trade lost trailing distance for a view from above.
    const reach = riviera ? Math.min(1, forwardX ** 2 + forwardZ ** 2) : 1;
    const shake = player.impactStrength * 0.6;
    stage.camera.position.set(
      cameraAnchor.x + Math.sin(elapsedSeconds * 53) * shake,
      cameraAnchor.y + (1 - reach) * 5 + Math.sin(elapsedSeconds * 61 + 1.3) * shake,
      cameraAnchor.z + Math.sin(elapsedSeconds * 47 + 2.6) * shake,
    );
    stage.camera.lookAt(
      player.position.x + forwardX * 6 * reach,
      player.position.y + (riviera ? 2.16 : 1.59),
      player.position.z + forwardZ * 6 * reach,
    );

    // A trailing kart can otherwise fill the chase camera and completely obscure the player.
    for (const kart of karts) {
      if (kart === player) continue;
      const dx = player.position.x - kart.position.x;
      const dz = player.position.z - kart.position.z;
      const behind = dx * forwardX + dz * forwardZ;
      const sideways = Math.abs(dx * forwardZ - dz * forwardX);
      kart.model.root.visible = behind < 2 || behind > cameraDistance + 2 || sideways > 1.8;
    }

    const boosting = player.boostSeconds > 0;
    const speedRatio = Math.min(1, Math.abs(forwardSpeed(player)) / baseTopSpeed);
    // Keep the road visible on both sides of the kart in portrait.
    const portraitFov = 2 * Math.atan(Math.tan(MathUtils.degToRad(22)) / stage.camera.aspect);
    const baseFov = touch ? MathUtils.clamp(MathUtils.radToDeg(portraitFov), 56, 85) : 56;
    const targetFov = baseFov + speedRatio * 10 + (boosting ? 7 : 0);

    if (Math.abs(stage.camera.fov - targetFov) > 0.1) {
      stage.camera.fov += (targetFov - stage.camera.fov) * (1 - Math.exp(-6 * deltaSeconds));
      stage.camera.updateProjectionMatrix();
    }

    speedLines.update(boosting, deltaSeconds);
  }
}
