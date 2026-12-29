import {
  BackSide,
  Color,
  Fog,
  HemisphereLight,
  Mesh,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type ColorRepresentation,
  type WebGLRenderer,
} from "three";
import { canvasTexture, paintCanvas } from "./canvasTexture";
import { seededRandom } from "./seededRandom";

export interface SkyColors {
  top: ColorRepresentation;
  horizon: ColorRepresentation;
  /** Bounce light from below, and what glossy paint reflects under the horizon. */
  ground: ColorRepresentation;
  sunGlow?: ColorRepresentation;
  cloudScale?: number;
}

export interface SkyFog {
  color: ColorRepresentation;
  far: number;
  near: number;
}

const hemisphereIntensity = 1;
const environmentIntensity = 0.6;

/** Fills the scene's background, fog, ambient light and reflections from one set of sky colours. */
export function createSky(scene: Scene, renderer: WebGLRenderer, colors: SkyColors, fog: SkyFog, sunPosition: Vector3) {
  const sunDirection = sunPosition.clone().normalize();
  const domeGeometry = new SphereGeometry(1, 32, 16);

  const dome = new Mesh(domeGeometry, skyMaterial(colors, colors.horizon, sunDirection));
  dome.frustumCulled = false;
  dome.renderOrder = 100;
  scene.add(dome);
  scene.fog = new Fog(fog.color, fog.near, fog.far);
  scene.add(new HemisphereLight("#ffffff", colors.ground, hemisphereIntensity));

  const reflectedSkyMaterial = skyMaterial({ ...colors, cloudScale: 0 }, colors.ground, sunDirection);
  const reflectedSky = new Scene().add(new Mesh(domeGeometry, reflectedSkyMaterial));
  const environmentGenerator = new PMREMGenerator(renderer);
  const target = environmentGenerator.fromScene(reflectedSky);
  scene.environment = target.texture;
  scene.environmentIntensity = environmentIntensity;
  reflectedSkyMaterial.dispose();
  environmentGenerator.dispose();
  return target;
}

function skyMaterial(colors: SkyColors, belowHorizon: ColorRepresentation, sunDirection: Vector3): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    defines: colors.cloudScale ? { COAST: 1 } : {},
    uniforms: {
      cloudLayer: { value: colors.cloudScale ? cloudLayer(colors.cloudScale) : null },
      topColor: { value: new Color(colors.top) },
      horizonColor: { value: new Color(colors.horizon) },
      belowHorizonColor: { value: new Color(belowHorizon) },
      sunGlowColor: { value: new Color(colors.sunGlow ?? "#000000") },
      sunDirection: { value: sunDirection },
    },
    // Ignores the camera position and pins the dome to the far plane, so the sky is infinitely far away.
    vertexShader: /* glsl */ `
      varying vec3 vDirection;

      void main() {
        vDirection = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 belowHorizonColor;
      uniform vec3 sunGlowColor;
      uniform vec3 sunDirection;
      #ifdef COAST
        uniform sampler2D cloudLayer;
      #endif
      varying vec3 vDirection;

      void main() {
        vec3 direction = normalize(vDirection);
        vec3 color = direction.y < 0.0
          ? belowHorizonColor
          : mix(horizonColor, topColor, pow(direction.y, 0.6));
        color += sunGlowColor * 0.5 * pow(max(dot(direction, sunDirection), 0.0), 8.0);
        #ifdef COAST
          color = mix(color, vec3(0.003, 0.265, 1.0), smoothstep(0.0, 0.5, direction.y) * 0.85);
          vec2 uv = vec2(0.5 + atan(direction.z, direction.x) / 6.2831853, direction.y * 1.8);
          vec4 clouds = texture2D(cloudLayer, uv);
          color = mix(color, clouds.rgb * 1.18, clouds.a * smoothstep(0.0, 0.065, direction.y));
        #endif
        gl_FragColor = vec4(color, 1.0);

        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/** Paint soft sunlit edges once, then sample the panorama by viewing direction. */
function cloudLayer(resolution: number) {
  const random = seededRandom(407);
  const width = 4096 * resolution;
  const height = 384 * resolution;
  const panorama = paintCanvas(width, height, (ctx) => {
    ctx.scale(resolution, resolution);
    for (let i = 0; i < 36; i++) {
      const x = ((i + 0.5) * 4096) / 36;
      const y = 357 - random() ** 2 * 240;
      const scale = 0.34 + random() * 0.72;
      const puffs = Array.from({ length: 22 }, () => {
        const dx = (random() - 0.5) * 128;
        const r = (6 + 20 * random()) * (1 - Math.abs(dx) / 100);
        return { dx, dy: -r * 0.95 + random() * 10, r };
      });
      for (const shift of [-4096, 0, 4096]) {
        if (x + shift < -120 || x + shift > 4216) continue;
        ctx.save();
        ctx.translate(x + shift, y);
        ctx.scale(scale, scale);
        for (const { dx, dy, r } of puffs) {
          const light = ctx.createLinearGradient(0, dy - r, 0, dy + r);
          light.addColorStop(0, "#ffffff");
          light.addColorStop(0.56, "#e1efff");
          light.addColorStop(1, "#9cc5f1");
          ctx.fillStyle = light;
          ctx.beginPath();
          ctx.ellipse(dx, dy, r * 1.42, r, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  });
  // Filtering each puff can require a full-size temporary surface for every fill.
  const texture = canvasTexture(width, height, (ctx) => {
    ctx.filter = `blur(${resolution}px)`;
    ctx.drawImage(panorama, 0, 0);
  });
  panorama.width = 0;
  return texture;
}
