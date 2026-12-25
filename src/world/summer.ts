import { LOUHI_CAIRN_ID } from "../map/sites";
import { WORLD_MINUTES_PER_DAY } from "../map/uiState";

export type SummerPhase = "morning" | "day" | "evening" | "night";
export type SummerWeather = "clear" | "partlyCloudy" | "overcast" | "rain";

export interface SummerEnvironment {
  hour: number;
  phase: SummerPhase;
  weather: SummerWeather;
  mist: boolean;
  /** 0–1, including water left behind by a passing shower. */
  wetness: number;
  /** 0–1, how much direct sunlight the passing cloud bank blocks. */
  cloudShade: number;
  seed: number;
}

interface SummerLocation {
  worldMinutes: number;
  worldSeed: number;
  x: number;
  y: number;
}

const START_HOUR = 6;

export function summerPhase(hour: number): SummerPhase {
  if (hour < 4 || hour >= 23) return "night";
  if (hour < 10) return "morning";
  if (hour < 19) return "day";
  return "evening";
}

export function summerHours(worldMinutes: number): number {
  return START_HOUR + Math.max(0, worldMinutes) * 24 / WORLD_MINUTES_PER_DAY;
}

function randomAt(seed: number, x: number, y: number): number {
  let value = seed ^ Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77);
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function sampleFront(seed: number, x: number, y: number): number {
  const left = Math.floor(x), top = Math.floor(y);
  const u = smooth(x - left), v = smooth(y - top);
  return mix(
    mix(randomAt(seed, left, top), randomAt(seed, left + 1, top), u),
    mix(randomAt(seed, left, top + 1), randomAt(seed, left + 1, top + 1), u),
    v,
  );
}

/** Broad cloud fronts travel east as journey time advances. Coordinates are map tiles. */
export function summerCloudCover(seed: number, x: number, y: number, hours: number): number {
  return sampleFront(seed ^ 0x72a9c837, x / 7 - hours / 12, y / 7 + hours / 55);
}

const RAIN_COVER = 0.72;

export function summerEnvironment(world: SummerLocation): SummerEnvironment {
  const hours = summerHours(world.worldMinutes);
  const hour = hours % 24;
  const { worldSeed, x, y } = world;
  const phase = summerPhase(hour);
  const cover = summerCloudCover(worldSeed, x, y, hours);
  const weather = cover >= RAIN_COVER ? "rain"
    : cover >= 0.59 ? "overcast"
      : cover >= 0.34 ? "partlyCloudy" : "clear";
  const cloudShade = smooth(Math.min(1, Math.max(0, (cover - 0.34) / 0.34)));
  let wetness = weather === "rain" ? 1 : 0;
  for (let ago = 1; wetness === 0 && ago <= 6 && hours - ago >= START_HOUR; ago++) {
    if (summerCloudCover(worldSeed, x, y, hours - ago) >= RAIN_COVER) wetness = 1 - ago / 7;
  }
  const fogFront = sampleFront(worldSeed ^ 0xb10250ab, x / 5 + hours / 27, y / 5 - hours / 41);
  const mist = weather !== "rain" && fogFront >= (phase === "morning" || phase === "night" ? 0.67 : 0.79);
  return { hour, phase, weather, mist, wetness, cloudShade, seed: worldSeed };
}

/** Louhi's burial ground is always misty, whatever the weather around it (owner 2026-12-25). */
export function siteEnvironment(environment: SummerEnvironment, siteId: string | null | undefined): SummerEnvironment {
  return siteId === LOUHI_CAIRN_ID ? { ...environment, mist: true } : environment;
}
