import "./speedLines.css";

export interface SpeedLines {
  /** Fades the streaks in while `active` and out after; call once per frame. */
  update(active: boolean, deltaSeconds: number): void;
}

const streakCount = 36;
const redrawSeconds = 1 / 30;
const fadeInRate = 4;
const fadeOutRate = 2.5;

/** Streaks rushing out from the middle of the screen, drawn on a 2D canvas over the game. */
export function createSpeedLines(): SpeedLines {
  const canvas = document.createElement("canvas");
  canvas.className = "kk-speed-lines";
  document.body.appendChild(canvas);
  const context = canvas.getContext("2d");
  let pixelRatio = 1;

  const resize = () => {
    pixelRatio = Math.min(window.devicePixelRatio, 2);
    canvas.width = window.innerWidth * pixelRatio;
    canvas.height = window.innerHeight * pixelRatio;
  };

  resize();
  window.addEventListener("resize", resize);

  let strength = 0;
  let secondsSinceDraw = redrawSeconds;

  return {
    update(active, deltaSeconds) {
      const previousStrength = strength;
      strength = active
        ? Math.min(1, strength + fadeInRate * deltaSeconds)
        : Math.max(0, strength - fadeOutRate * deltaSeconds);

      if (!context) return;

      if (strength === 0) {
        if (previousStrength > 0)
          context.clearRect(0, 0, canvas.width, canvas.height);

        return;
      }

      secondsSinceDraw += deltaSeconds;

      if (secondsSinceDraw < redrawSeconds) return;

      secondsSinceDraw = 0;
      drawStreaks(context, canvas.width, canvas.height, pixelRatio, strength);
    },
  };
}

function drawStreaks(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  pixelRatio: number,
  strength: number,
): void {
  context.clearRect(0, 0, width, height);
  context.strokeStyle = "#ffffff";
  context.lineCap = "round";

  // The chase camera looks just ahead of the kart, a little above the middle of the screen.
  const centreX = width / 2;
  const centreY = height * 0.45;
  const reach = Math.hypot(width, height) / 2;

  for (let streak = 0; streak < streakCount; streak++) {
    const angle = Math.random() * Math.PI * 2;
    const inner = reach * (0.45 + Math.random() * 0.3);
    const outer = inner + reach * (0.2 + Math.random() * 0.35);
    context.globalAlpha = strength * (0.2 + Math.random() * 0.4);
    context.lineWidth = (1 + Math.random() * 3) * pixelRatio;
    context.beginPath();
    context.moveTo(
      centreX + Math.cos(angle) * inner,
      centreY + Math.sin(angle) * inner,
    );
    context.lineTo(
      centreX + Math.cos(angle) * outer,
      centreY + Math.sin(angle) * outer,
    );
    context.stroke();
  }

  context.globalAlpha = 1;
}
