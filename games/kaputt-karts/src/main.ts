import { createStage, type Stage } from "#shared/engine/stage";
import { createKeyboard } from "#shared/input/keyboard";
import { addHint, addMenuLink } from "#shared/ui/hud";
import { loadRoadster } from "./kartModel";

import { createSpeedLines } from "./speedLines";
import { pendingRounds, loadProfile, saveProfile, classes, modes, type Round, type Mode } from "./progress";
import { tracks, findTrack } from "./tracks";
import { chooseTrack } from "./trackSelect";
import { race } from "./race";

const surface = createStage(document.body, 1);
const { camera, renderer } = surface;
camera.far = 1200;
camera.updateProjectionMatrix();
const keyboard = createKeyboard();
const speedLines = createSpeedLines(renderer);
addMenuLink();
if (!matchMedia("(any-pointer: coarse)").matches) addHint("WASD / arrows · Shift drift & trick · Space item · H horn · M mute · Esc pause");
const profile = loadProfile();
const query = new URLSearchParams(location.search);
let track = findTrack(query.get("track"));
if (track) {
  profile.cc = classes.find((cc) => String(cc) === query.get("cc")) ?? 100;
  const mode = query.get("mode") as Mode;
  profile.mode = Object.hasOwn(modes, mode) ? mode : "quick";
  profile.mirror = query.get("mirror") === "1";
  if (profile.mode === "cup") track = tracks[pendingRounds(profile).length];
}
let updateFrame: ((delta: number) => void) | undefined;
let resize: ((width: number, height: number) => void) | undefined;
const stage: Stage = {
  ...surface,
  onResize(fn) {
    resize = fn;
  },
  start(tick, draw) {
    updateFrame = (delta) => {
      tick(delta);
      draw?.();
    };
  },
};
surface.onResize((w, h) => resize?.(w, h));
surface.start(
  (delta) => updateFrame?.(delta),
  () => {},
);
const roadster = await loadRoadster();
const rounds: Round[] = track ? pendingRounds(profile).slice() : [];
let tour = false;
for (;;) {
  const url = new URL(location.href);
  if (!track) {
    document.body.classList.add("kk-lobby");
    url.search = "";
    history.replaceState(null, "", url);
    track = await chooseTrack(stage, roadster, profile);
    rounds.push(...pendingRounds(profile));
    updateFrame = undefined;
    document.body.classList.remove("kk-lobby");
    tour = true;
  }
  profile.track = track.id;
  saveProfile(profile);
  url.searchParams.set("track", track.id);
  url.searchParams.set("mode", profile.mode);
  url.searchParams.set("cc", String(profile.cc));
  url.searchParams.set("mirror", profile.mirror ? "1" : "0");
  history.replaceState(null, "", url);
  renderer.domElement.style.transform = profile.mirror ? "scaleX(-1)" : "";
  camera.fov = 56;
  camera.updateProjectionMatrix();
  const choice = await race(stage, keyboard, roadster, speedLines, track, profile, rounds, tour);
  updateFrame = undefined;
  resize = undefined;
  renderer.domElement.style.transform = "";
  tour = choice === "next";
  if (choice === "next") track = tracks[rounds.length];
  else if (choice !== "restart") {
    rounds.length = 0;
    if (choice === "menu") track = undefined;
    else if (profile.mode === "cup") track = tracks[0];
  }
}
