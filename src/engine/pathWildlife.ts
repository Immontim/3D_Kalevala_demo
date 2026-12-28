import { walkableDepth } from "../sceneLayout";
import { ARENA, LAYOUT, SPAWN, WIDE_LAND } from "../world";
import { g } from "./state";
import { world } from "./view";

type Point = { x: number; z: number };

export function pathSpot(radius: number, minDistance: number, occupied: Point[]) {
  for (let i = 0; i < 80; i++) {
    const z = Math.round((Math.random() - 0.5) * (WIDE_LAND ? 38 : 10)) * 2;
    const center = WIDE_LAND?.path.find(p => p.z === z)?.x ?? 0;
    const x = center + (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 2);
    if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < minDistance || walkableDepth(LAYOUT, x, z) < radius + 1) continue;
    if (occupied.some(p => Math.hypot(x - p.x, z - p.z) < 4)) continue;
    const free = world.collision.depenetrateDisc(x, z, radius);
    if (Math.hypot(free.x - x, free.z - z) < 0.05) {
      occupied.push({ x, z });
      return { x, z };
    }
  }
  return null;
}

export function battleNear(p: Point) {
  return [g.player, ...g.allies, ...g.enemies].find(a =>
    (a.state === "release" || a.state === "stagger") && Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < 16
  )?.pos;
}

// Vain pakeneva polkuelain saa ylittaa rajan.
export function escapeStep(p: Point, dx: number, dz: number, radius: number) {
  const land = WIDE_LAND;
  if (land && land.shoreDepth(p.x + dx, p.z + dz) < radius + 1) {
    const step = Math.hypot(dx, dz);
    const direction = dz < 0 ? -1 : 1;
    const center = land.path.find(q => q.z === Math.round(p.z / 2) * 2 + direction * 2)?.x ?? 0;
    const yaw = Math.atan2(center - p.x, direction * 2);
    dx = Math.sin(yaw) * step;
    dz = Math.cos(yaw) * step;
  }
  return world.collision.moveDisc(p.x, p.z, dx, dz, radius, "slide");
}

export function escaped(p: Point) {
  return ARENA === "ambush" && walkableDepth(LAYOUT, p.x, p.z) < -5;
}
