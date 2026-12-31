import { COMBAT, type AttackDef, type HitResult } from "./combat";

// Lisäys on vakio myös uuvuksissa ja torjunnan suojassa. Tavallisen osuman
// ominaisuuskertoimet käsitellään erikseen gainSongPowerissa.
export function runePower(current: number, kind: AttackDef["kind"], result: HitResult): number {
  if (kind === "bash" || result === "miss" || result === "dodged") return current;
  return Math.min(COMBAT.songMax, current + 5);
}
