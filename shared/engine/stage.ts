import { PerspectiveCamera, Scene, Timer, WebGLRenderer } from "three";

export interface Stage {
  camera: PerspectiveCamera;
  renderer: WebGLRenderer;
  scene: Scene;
  onResize(listener: (width: number, height: number) => void): void;
  /** Calls `onFrame` before every render. `deltaSeconds` is never negative and is capped so a backgrounded tab does not jump on return. */
  start(onFrame: (deltaSeconds: number) => void, render?: () => void): void;
}

const maxDeltaSeconds = 0.1;

/** A full-window three.js renderer, scene and camera that follow the container's size. */
export function createStage(container: HTMLElement = document.body, maxPixelRatio = 2): Stage {
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxPixelRatio));
  container.appendChild(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(60, 1, 0.1, 1000);
  const resizeListeners: ((width: number, height: number) => void)[] = [];

  const resize = () => {
    const { clientWidth, clientHeight } = container;
    renderer.setSize(clientWidth, clientHeight);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();

    for (const listener of resizeListeners) listener(clientWidth, clientHeight);
  };

  resize();
  new ResizeObserver(resize).observe(container);

  return {
    camera,
    renderer,
    scene,
    onResize(listener) {
      resizeListeners.push(listener);
    },
    start(onFrame, render = () => renderer.render(scene, camera)) {
      const timer = new Timer();
      timer.connect(document);

      renderer.setAnimationLoop((timestamp) => {
        timer.update(timestamp);
        // The first frame's timestamp can predate the timer's creation, which makes its delta negative.
        onFrame(Math.min(Math.max(timer.getDelta(), 0), maxDeltaSeconds));
        render();
      });
    },
  };
}
