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

function cloudOutline(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(20, 33);
  ctx.bezierCurveTo(3, 33, 5, 18, 19, 18);
  ctx.bezierCurveTo(21, 10, 32, 8, 39, 13);
  ctx.bezierCurveTo(43, 2, 60, 2, 65, 15);
  ctx.bezierCurveTo(75, 12, 81, 18, 81, 22);
  ctx.bezierCurveTo(96, 22, 97, 33, 84, 34);
  ctx.bezierCurveTo(60, 37, 39, 31, 20, 33);
  ctx.closePath();
}

function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  ctx.save();
  ctx.translate(x - 19 * scale, y - 12 * scale);
  ctx.scale(0.42 * scale, 0.42 * scale);
  cloudOutline(ctx);
  ctx.fill();
  ctx.restore();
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

let cloudBrushes: { overcast: HTMLCanvasElement; rain: HTMLCanvasElement } | undefined;

function mapCloudBrush(rain: boolean): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 52;
  const ctx = canvas.getContext("2d")!;
  const ink = ctx.createLinearGradient(0, 6, 0, 35);
  ink.addColorStop(0, rain ? "#becad0" : "#dfded0");
  ink.addColorStop(1, rain ? "#65758b" : "#9ca7a9");
  cloudOutline(ctx);
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.strokeStyle = rain ? "#acbfc8" : "#e4e6d9";
  ctx.lineWidth = 1.1;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(20, 26);
  ctx.bezierCurveTo(27, 21, 35, 29, 43, 25);
  ctx.bezierCurveTo(54, 19, 61, 28, 73, 26);
  ctx.stroke();
  if (rain) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const x = 25 + i * 10, y = 38 + (i % 2) * 4;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4, y + 6);
    }
    ctx.stroke();
  }
  return canvas;
}

/** Paint passing fronts in world space so dragging the map does not drag the weather with the viewport. */
export function drawMapClouds(
  ctx: CanvasRenderingContext2D, origin: { x: number; y: number }, tile: number, seed: number, hours: number,
) {
  const step = tile * 2.7;
  const drift = hours / 12 * 7 * tile;
  const top = Math.floor(origin.y / step) - 1;
  const bottom = Math.ceil((origin.y + ctx.canvas.height) / step) + 1;
  const brushes = cloudBrushes ??= { overcast: mapCloudBrush(false), rain: mapCloudBrush(true) };
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  for (let row = top; row < bottom; row++) {
    const offset = drift + (row % 2) * step * 0.48;
    const left = Math.floor((origin.x - offset) / step) - 1;
    const right = Math.ceil((origin.x + ctx.canvas.width - offset) / step) + 1;
    for (let col = left; col < right; col++) {
      const variation = summerCloudCover(seed ^ 0x4f2a33e1, col * 7, row * 7, 0) - 0.5;
      const x = col * step + offset + variation * step * 0.25;
      const y = row * step + variation * step * 0.67;
      const cover = summerCloudCover(seed, x / tile, y / tile, hours);
      if (cover < 0.59) continue;
      ctx.globalAlpha = Math.min(0.5, (cover - 0.59) * 2.4);
      const width = step * (1.23 + variation * 0.44);
      ctx.drawImage(cover >= 0.72 ? brushes.rain : brushes.overcast,
        x - origin.x - width * 0.5, y - origin.y - width * 0.26, width, width * 0.52);
    }
  }
  ctx.restore();
}
