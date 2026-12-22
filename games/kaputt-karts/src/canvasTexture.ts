import { CanvasTexture, SRGBColorSpace } from "three";
import type { SurfaceColors } from "./tracks";

export function paintCanvas(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");

  if (context) draw(context);

  return canvas;
}

export function canvasTexture(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void): CanvasTexture {
  const texture = new CanvasTexture(paintCanvas(width, height, draw));
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Fills the canvas with the base colour and scatters short strokes of the speck colours over it. Tiles seamlessly. */
export function paintSpeckledSurface(
  context: CanvasRenderingContext2D,
  colors: SurfaceColors,
  speckCount: number,
  speckLength: number,
  random: () => number,
): void {
  const { width, height } = context.canvas;
  context.fillStyle = colors.base;
  context.fillRect(0, 0, width, height);
  context.lineCap = "round";

  for (let speck = 0; speck < speckCount; speck++) {
    const x = random() * width;
    const y = random() * height;
    const angle = random() * Math.PI * 2;
    const length = speckLength * (0.4 + random() * 0.6);
    context.strokeStyle = colors.specks[Math.floor(random() * colors.specks.length)] ?? colors.base;
    context.lineWidth = 1 + random() * 1.5;

    // Drawn again one canvas over in each direction, so strokes crossing an edge come back on the other side.
    for (const shiftX of [-width, 0, width]) {
      for (const shiftY of [-height, 0, height]) {
        context.beginPath();
        context.moveTo(x + shiftX, y + shiftY);
        context.lineTo(x + shiftX + Math.cos(angle) * length, y + shiftY + Math.sin(angle) * length);
        context.stroke();
      }
    }
  }
}
