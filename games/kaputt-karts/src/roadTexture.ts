import { RepeatWrapping, type CanvasTexture } from "three";
import { canvasTexture } from "./canvasTexture";
import { seededRandom } from "./seededRandom";
import type { TrackTheme } from "./tracks";

const size = 512;

/** Both kerbs share the asphalt's UVs so the panels and centre dashes meet cleanly at the lap seam. */
export function roadTexture(theme: TrackTheme, halfWidth: number, kerbWidth: number): CanvasTexture {
  const scale = size / (2 * (halfWidth + kerbWidth));
  const kerb = Math.round(kerbWidth * scale);
  const random = seededRandom(3);
  const texture = canvasTexture(size, size, (context) => {
    context.fillStyle = theme.roadColor;
    context.fillRect(0, 0, size, size);

    for (const side of [-1, 1]) {
      context.save();
      if (side === 1) {
        context.translate(size, 0);
        context.scale(-1, 1);
      }

      const shoulder = context.createLinearGradient(kerb, 0, kerb + 60, 0);
      shoulder.addColorStop(0, "rgba(12, 14, 24, 0.48)");
      shoulder.addColorStop(0.35, "rgba(12, 14, 24, 0.15)");
      shoulder.addColorStop(1, "rgba(12, 14, 24, 0)");
      context.fillStyle = shoulder;
      context.fillRect(kerb, 0, 60, size);
      context.fillStyle = theme.roadLineColor;
      context.fillRect(kerb + 10, 0, 8, size);
      context.fillStyle = theme.kerbColors[0];
      context.fillRect(kerb + 4, 0, 4, size);

      paintKerb(context, theme, kerb);
      paintRubber(context, scale, random);
      context.restore();
    }

    context.fillStyle = theme.roadLineColor;
    for (const start of [0, size / 2]) context.fillRect(size / 2 - 4, start, 8, size / 4);
    addGrain(context, random);
  });
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function paintKerb(context: CanvasRenderingContext2D, theme: TrackTheme, width: number): void {
  const panel = size / 4;
  for (let y = 0; y < size; y += panel) {
    context.fillStyle = (y / panel) % 2 === 0 ? theme.kerbColors[0] : theme.kerbColors[1];
    context.fillRect(0, y, width, panel);
    context.fillStyle = "rgba(12, 14, 24, 0.45)";
    context.fillRect(0, y, width, 3);
    context.fillStyle = "rgba(255, 255, 255, 0.3)";
    context.fillRect(0, y + 3, width, 3);
  }

  context.fillStyle = "rgba(12, 14, 24, 0.35)";
  context.fillRect(0, 0, 3, size);
  context.fillRect(width - 5, 0, 5, size);
  context.fillStyle = "rgba(255, 255, 255, 0.32)";
  context.fillRect(width - 7, 0, 2, size);
}

/** Overlapping tyre paths have soft edges, unlike a fresh skid. */
function paintRubber(context: CanvasRenderingContext2D, scale: number, random: () => number): void {
  for (const offset of [2.4, 4.6]) {
    const centre = size / 2 - offset * scale;
    const wear = context.createLinearGradient(centre - scale, 0, centre + scale, 0);
    wear.addColorStop(0, "rgba(11, 12, 20, 0)");
    wear.addColorStop(0.5, "rgba(11, 12, 20, 0.18)");
    wear.addColorStop(1, "rgba(11, 12, 20, 0)");
    context.fillStyle = wear;
    context.fillRect(centre - scale, 0, 2 * scale, size);

    context.fillStyle = "rgba(11, 12, 20, 0.055)";
    for (let i = 0; i < 80; i++) {
      const x = centre + (random() + random() - 1) * scale;
      const y = random() * size;
      const width = 0.5 + random() * 2;
      const length = 8 + random() * 110;
      context.fillRect(x, y, width, length);
      if (y + length > size) context.fillRect(x, y - size, width, length);
    }
  }
}

function addGrain(context: CanvasRenderingContext2D, random: () => number): void {
  const image = context.getImageData(0, 0, size, size);
  const pixels = image.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const grain = (random() + random() - 1) * 10;
    pixels[i] = pixels[i]! + grain;
    pixels[i + 1] = pixels[i + 1]! + grain;
    pixels[i + 2] = pixels[i + 2]! + grain;
  }
  context.putImageData(image, 0, 0);
}
