import {
  Color,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  PlaneGeometry,
  RepeatWrapping,
  RingGeometry,
} from "three";
import type { Stage } from "#shared/engine/stage";
import { buildKartModel } from "./kartModel";
import { canvasTexture } from "./canvasTexture";
import { disposeTree } from "./resources";
import type { Outfit } from "./progress";

export function showroom(stage: Stage, template: Group, outfit: Outfit) {
  const { scene, camera, renderer } = stage;
  renderer.toneMapping = NeutralToneMapping;
  renderer.setPixelRatio(1);
  scene.background = new Color("#152449");
  scene.fog = new Fog("#19284e", 8, 25);
  const key = new DirectionalLight("#fff5db", 3.9);
  key.position.set(6, 7, 5);
  const rim = new DirectionalLight("#66edff", 4);
  rim.position.set(-2, 3, -4);
  const floorMap = canvasTexture(64, 64, (ctx) => {
    ctx.fillStyle = "#233864";
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = "#1d3157";
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillRect(32, 32, 32, 32);
  });
  floorMap.wrapS = floorMap.wrapT = RepeatWrapping;
  floorMap.repeat.set(28, 28);
  const floor = new Mesh(new PlaneGeometry(100, 100), new MeshStandardMaterial({ map: floorMap }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.46;
  const plinth = new Mesh(new CylinderGeometry(3, 3.2, 0.46, 64), new MeshStandardMaterial({ color: "#364c71", roughness: 0.48 }));
  plinth.position.y = -0.23;
  const band = new Mesh(new RingGeometry(2.84, 2.95, 64), new MeshStandardMaterial({ emissive: "#1fcdec" }));
  band.rotation.x = -Math.PI / 2;
  band.position.y = 0.008;
  const turntable = new Group().add(plinth, band);
  scene.add(turntable, floor, key, rim, new HemisphereLight("#fffaff", "#b6a4ed", 1.7));
  camera.position.set(0, 2.64, 6.6);
  camera.lookAt(0, 1.08, 0);
  camera.fov = 60;
  camera.updateProjectionMatrix();
  let kart: ReturnType<typeof buildKartModel> | undefined;
  function refresh() {
    if (kart) {
      turntable.remove(kart.root);
      disposeTree(kart.root);
    }
    kart = buildKartModel(template, outfit.color, outfit.hat, outfit);
    turntable.add(kart.root);
  }
  refresh();
  let time = 0;
  stage.start(
    (delta) => {
      time += delta;
      if (!kart) return;
      const narrow = camera.aspect < 1;
      const scale = Math.min(1, camera.aspect * (narrow ? 0.98 : 0.52));
      turntable.scale.setScalar(scale);
      turntable.position.set(narrow ? 0 : 1.4 * camera.aspect, narrow ? 2.08 : 1 - scale, 0);
      turntable.rotation.y = -0.7 + Math.sin(time * 0.49) * 0.48;
      kart.frame.position.y = Math.sin(time * 5) * 0.014;
      if (kart.propeller) kart.propeller.rotation.y += delta * 6;
    },
    () => renderer.render(scene, camera),
  );
  return {
    refresh,
    close() {
      disposeTree(scene);
      scene.background = null;
      scene.fog = null;
    },
  };
}
