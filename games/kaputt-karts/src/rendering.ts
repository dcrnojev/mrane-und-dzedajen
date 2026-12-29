import { HalfFloatType, NeutralToneMapping, Vector2, WebGLRenderTarget, type DirectionalLight } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import type { Stage } from "#shared/engine/stage";
import { qualitySettings, saveQuality, type Quality, type QualitySettings } from "./quality";

export interface Rendering {
  dispose(): void;
  getQuality(): Quality;
  render(): void;
  setQuality(quality: Quality): void;
}

const exposure = 1.05;
const antialiasSamples = 4;
const bloomStrength = 0.6;
const bloomRadius = 0.4;
/** Linear colour a channel must pass to glow: above sunlit white, below boost pads. */
const bloomThreshold = 1.95;

// The stock pass thresholds luminance, which weighs green so heavily that an orange boost pad
// counts as darker than a sunlit white tyre. The brightest channel tells glowing colours apart.
const brightestChannelHighPassShader = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform float luminosityThreshold;
  varying vec2 vUv;

  void main() {
    vec4 texel = texture2D(tDiffuse, vUv);
    float brightestChannel = max(texel.r, max(texel.g, texel.b));
    gl_FragColor = texel * smoothstep(luminosityThreshold, luminosityThreshold + 0.35, brightestChannel);
  }
`;

function createComposer({ camera, renderer, scene }: Stage, strength: number): EffectComposer {
  const size = renderer.getSize(new Vector2());
  const composer = new EffectComposer(
    renderer,
    new WebGLRenderTarget(size.x, size.y, {
      type: HalfFloatType,
      samples: antialiasSamples,
    }),
  );
  const bloom = new UnrealBloomPass(size, strength, bloomRadius, bloomThreshold);
  bloom.materialHighPassFilter.fragmentShader = brightestChannelHighPassShader;
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  return composer;
}

/** Tone mapping, bloom and the quality level that decides how much of it runs. */
export function createRendering(stage: Stage, sun: DirectionalLight, initialQuality: Quality, strength = bloomStrength): Rendering {
  const { camera, renderer, scene } = stage;
  // Keeps hues and saturation where ACES and AgX turn the sky grey-blue and paint pastel.
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.shadowMap.enabled = true;

  let composer: EffectComposer | undefined;
  stage.onResize((width, height) => composer?.setSize(width, height));
  let quality = initialQuality;
  applyQuality(qualitySettings[quality]);

  function applyQuality(settings: QualitySettings): void {
    const pixelRatio = Math.min(window.devicePixelRatio, settings.maxPixelRatio);
    if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio);
    if (settings.bloom) {
      composer ??= createComposer(stage, strength);
      composer.setPixelRatio(pixelRatio);
    } else if (composer) {
      for (const pass of composer.passes) {
        // UnrealBloomPass.dispose leaves its high-pass shader allocated.
        if (pass instanceof UnrealBloomPass) pass.materialHighPassFilter.dispose();
        pass.dispose();
      }
      composer.dispose();
      composer = undefined;
    }

    sun.castShadow = settings.shadowMapSize !== null;

    if (sun.shadow.mapSize.x === settings.shadowMapSize) return;

    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    if (settings.shadowMapSize !== null) sun.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);
  }

  return {
    dispose: () => applyQuality(qualitySettings.low),
    getQuality: () => quality,
    render() {
      if (composer) composer.render();
      else renderer.render(scene, camera);
    },
    setQuality(next) {
      quality = next;
      saveQuality(next);
      applyQuality(qualitySettings[next]);
    },
  };
}
