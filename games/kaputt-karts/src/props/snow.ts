import { BufferGeometry, Float32BufferAttribute, Group, Points, ShaderMaterial } from "three";
import { loadQuality } from "../quality";
import type { Scenery } from "../scenery";
import { seededRandom } from "../seededRandom";
import type { Track } from "../track";
import { snowRoad } from "./snowRoad";
import { SnowShapes } from "./snowShapes";
import { snowTerrain } from "./snowTerrain";
import { resort } from "./snowVillage";

export function createAlps(track: Track): Scenery {
  const root = new Group();
  const detailed = loadQuality() !== "low";
  const shapes = new SnowShapes();
  snowTerrain(root, shapes, track);
  snowRoad(root, shapes, track);
  const lift = resort(root, shapes, track, detailed);
  shapes.build(root);
  const time = snowfall(root, detailed);
  return {
    root,
    animate(deltaSeconds) {
      time.value += deltaSeconds;
      lift(time.value);
    },
  };
}

function snowfall(root: Group, detailed: boolean) {
  const time = { value: 0 };
  const random = seededRandom(42);
  const points = new Float32Array((detailed ? 1600 : 700) * 3).map(() => random());
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time },
    vertexShader: `
    uniform float time;
    varying float opacity;
    void main() {
      vec3 drift=vec3(time*0.85+sin(time+position.y*6.28),-time*(0.9+position.x*1.7), time*0.27);
      vec3 range=vec3(57.,20.,57.);
      vec3 p=mod(position*range+drift-cameraPosition+range*0.5,range)-range*0.5+cameraPosition;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0);
      float distanceToEye=length(cameraPosition-p);
      gl_PointSize=clamp(44.0/distanceToEye,1.0,5.0);
      opacity=(1.0-smoothstep(14.0,28.0,distanceToEye))*smoothstep(0.5,3.8,distanceToEye);
      if (p.y<0.0 || (p.x>30.0 && p.x<108. && p.z>16. && p.z<110.))opacity=0.0;
    }
   `,
    fragmentShader: `
    varying float opacity;
    void main(){
      gl_FragColor=vec4(1.,1.,1.,opacity*(1.0-smoothstep(0.22,0.5,length(gl_PointCoord-0.5))));
    }
   `,
  });
  const flakes = new Points(geometry, material);
  flakes.frustumCulled = false;
  root.add(flakes);
  return time;
}
