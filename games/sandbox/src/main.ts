import {
  BoxGeometry,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
} from "three";
import { createStage } from "#shared/engine/stage";
import { createKeyboard } from "#shared/input/keyboard";
import { addHint, addMenuLink } from "#shared/ui/hud";

const moveSpeed = 5;

const stage = createStage();
const keyboard = createKeyboard();

addMenuLink();
addHint("WASD or arrow keys to move");

stage.scene.background = new Color("#87b5d9");
stage.scene.add(new HemisphereLight("#ffffff", "#4a5d3a", 1.5));

const sun = new DirectionalLight("#ffffff", 2);
sun.position.set(5, 10, 5);
stage.scene.add(sun);

const ground = new Mesh(
  new PlaneGeometry(40, 40),
  new MeshStandardMaterial({ color: "#6b8f4e" }),
);
ground.rotation.x = -Math.PI / 2;
stage.scene.add(ground);

const player = new Mesh(
  new BoxGeometry(1, 1, 1),
  new MeshStandardMaterial({ color: "#e07a3f" }),
);
player.position.y = 0.5;
stage.scene.add(player);

stage.start((deltaSeconds) => {
  player.position.x +=
    keyboard.axis(["KeyA", "ArrowLeft"], ["KeyD", "ArrowRight"]) *
    moveSpeed *
    deltaSeconds;
  player.position.z +=
    keyboard.axis(["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]) *
    moveSpeed *
    deltaSeconds;

  stage.camera.position.set(player.position.x, 6, player.position.z + 8);
  stage.camera.lookAt(player.position);
});
