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

export interface SkyColors {
  top: ColorRepresentation;
  horizon: ColorRepresentation;
  /** Bounce light from below, and what glossy paint reflects under the horizon. */
  ground: ColorRepresentation;
  sunGlow?: ColorRepresentation;
}

export interface SkyFog {
  color: ColorRepresentation;
  far: number;
  near: number;
}

const hemisphereIntensity = 1;
const environmentIntensity = 0.6;

/** Fills the scene's background, fog, ambient light and reflections from one set of sky colours. */
export function createSky(
  scene: Scene,
  renderer: WebGLRenderer,
  colors: SkyColors,
  fog: SkyFog,
  sunPosition: Vector3,
): void {
  const sunDirection = sunPosition.clone().normalize();
  const domeGeometry = new SphereGeometry(1, 32, 16);

  const dome = new Mesh(
    domeGeometry,
    skyMaterial(colors, colors.horizon, sunDirection),
  );
  dome.frustumCulled = false;
  scene.add(dome);
  scene.fog = new Fog(fog.color, fog.near, fog.far);
  scene.add(new HemisphereLight("#ffffff", colors.ground, hemisphereIntensity));

  const reflectedSkyMaterial = skyMaterial(colors, colors.ground, sunDirection);
  const reflectedSky = new Scene().add(
    new Mesh(domeGeometry, reflectedSkyMaterial),
  );
  const environmentGenerator = new PMREMGenerator(renderer);
  scene.environment = environmentGenerator.fromScene(reflectedSky).texture;
  scene.environmentIntensity = environmentIntensity;
  reflectedSkyMaterial.dispose();
  environmentGenerator.dispose();
}

function skyMaterial(
  colors: SkyColors,
  belowHorizon: ColorRepresentation,
  sunDirection: Vector3,
): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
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
      varying vec3 vDirection;

      void main() {
        vec3 direction = normalize(vDirection);
        vec3 color = direction.y < 0.0
          ? belowHorizonColor
          : mix(horizonColor, topColor, pow(direction.y, 0.6));
        color += sunGlowColor * 0.5 * pow(max(dot(direction, sunDirection), 0.0), 8.0);
        gl_FragColor = vec4(color, 1.0);

        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}
