import { summerCloudCover, type SummerEnvironment } from "../world/summer";

const SKY_COLORS = {
  morning: ["#7b9ba8", "#f0c991"],
  day: ["#5184a0", "#b9d1c7"],
  evening: ["#5d708c", "#e7a372"],
  night: ["#4c6282", "#a4aac0"],
} as const;

function moon(ctx: CanvasRenderingContext2D, x: number, y: number, phase: number) {
  const radius = 8;
  const waxing = phase <= 4;
  const light = waxing ? phase / 4 : (8 - phase) / 4;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#5e6a80";
  ctx.fill();
  ctx.strokeStyle = "#b8c2c8";
  ctx.stroke();
  if (light === 0) return;
  const direction = waxing ? 1 : -1;
  ctx.beginPath();
  for (let i = 0; i <= 16; i++) {
    const angle = Math.PI * i / 16;
    ctx.lineTo(x + direction * radius * Math.sin(angle), y - radius * Math.cos(angle));
  }
  for (let i = 16; i >= 0; i--) {
    const angle = Math.PI * i / 16;
    ctx.lineTo(x + direction * (1 - 2 * light) * radius * Math.sin(angle), y - radius * Math.cos(angle));
  }
  ctx.fillStyle = "#f4e4b7";
  ctx.fill();
}

function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, 18 * scale, 4 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(x - 6 * scale, y - 2 * scale, 9 * scale, 5 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 4 * scale, y - 4 * scale, 8 * scale, 6 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawJourneySky(canvas: HTMLCanvasElement, air: SummerEnvironment, moonPhase: number) {
  const ctx = canvas.getContext("2d")!;
  const { width, height } = canvas;
  const horizon = height - 11;
  const [sky, rim] = SKY_COLORS[air.phase];
  const gradient = ctx.createLinearGradient(0, 0, 0, horizon);
  gradient.addColorStop(0, sky);
  gradient.addColorStop(1, rim);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  const solarArc = (air.hour - 3.5) / 19.5;
  if (solarArc >= 0 && solarArc <= 1) {
    const x = 10 + (width - 20) * solarArc;
    const y = horizon - Math.sin(Math.PI * solarArc) * (horizon - 10);
    ctx.fillStyle = "#fbe3a2";
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  const lunarArc = ((air.hour + 5.5) % 24) / 13;
  if (lunarArc <= 1) {
    moon(ctx, 10 + (width - 20) * lunarArc, horizon - Math.sin(Math.PI * lunarArc) * (horizon - 13), moonPhase);
  }

  if (air.weather !== "clear") {
    const solid = air.weather !== "partlyCloudy";
    ctx.fillStyle = air.weather === "rain" ? "rgba(54, 68, 87, .78)"
      : solid ? "rgba(113, 123, 130, .72)" : "rgba(239, 234, 215, .72)";
    if (solid) ctx.fillRect(0, 0, width, horizon * 0.32);
    for (let i = 0; i < (solid ? 6 : 3); i++) {
      const x = ((i * 43 + air.hour * 8) % (width + 30)) - 15;
      cloud(ctx, x, 18 + (i % 3) * 9, solid ? 1.4 : 0.9);
    }
    if (air.weather === "rain") {
      ctx.strokeStyle = "rgba(215, 230, 238, .62)";
      ctx.beginPath();
      for (let i = 0; i < 13; i++) {
        const x = ((i * 17 + air.hour * 10) % width);
        const y = 31 + (i % 3) * 5;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 3, y + 7);
      }
      ctx.stroke();
    }
  }
  if (air.mist) {
    const fog = ctx.createLinearGradient(0, horizon - 24, 0, horizon);
    fog.addColorStop(0, "rgba(219, 224, 215, 0)");
    fog.addColorStop(1, "rgba(219, 224, 215, .86)");
    ctx.fillStyle = fog;
    ctx.fillRect(0, horizon - 24, width, 24);
  }
  ctx.fillStyle = "#364840";
  ctx.fillRect(0, horizon, width, height - horizon);
  ctx.fillStyle = "#58644d";
  ctx.fillRect(0, horizon, width, 2);
}

let cloudBrush: HTMLCanvasElement | undefined;

function rainCloudBrush(): HTMLCanvasElement {
  if (cloudBrush) return cloudBrush;
  cloudBrush = document.createElement("canvas");
  cloudBrush.width = 96;
  cloudBrush.height = 52;
  const ctx = cloudBrush.getContext("2d")!;
  ctx.scale(1, 0.54);
  const shade = ctx.createRadialGradient(48, 48, 6, 48, 48, 48);
  shade.addColorStop(0, "rgba(96, 116, 138, .92)");
  shade.addColorStop(0.49, "rgba(104, 120, 139, .67)");
  shade.addColorStop(1, "rgba(124, 142, 162, 0)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 96, 96);
  return cloudBrush;
}

/** Paint passing fronts in world space so dragging the map does not drag the weather with the viewport. */
export function drawMapClouds(
  ctx: CanvasRenderingContext2D, origin: { x: number; y: number }, tile: number, seed: number, hours: number,
) {
  const step = tile * 2;
  const drift = ((hours / 12 * 7 * tile) % step + step) % step;
  const left = Math.floor((origin.x - drift) / step) * step + drift;
  const top = Math.floor(origin.y / step) * step;
  const brush = rainCloudBrush();
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  for (let y = top - step; y < origin.y + ctx.canvas.height + step; y += step) {
    for (let x = left - step; x < origin.x + ctx.canvas.width + step; x += step) {
      const cover = summerCloudCover(seed, x / tile, y / tile, hours);
      if (cover < 0.60) continue;
      ctx.globalAlpha = Math.min(0.25, (cover - 0.60) * 1.1);
      ctx.drawImage(brush, x - origin.x - step * 1.6, y - origin.y - step * 0.7, step * 3.2, step * 1.4);
    }
  }
  ctx.restore();
}
