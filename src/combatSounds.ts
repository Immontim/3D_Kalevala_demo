import type { StrikeStyle, WeaponId } from "./combat";

export type AttackKind = StrikeStyle | "bash";

/** Osuman ääni vartaloon: viilto, pisto tai tylppä isku. */
export type HitSound = "cut" | "stab" | "blunt";
/** Torjunta aseella: terä terään, terä puuvarteen tai pelkkä puu. */
export type BlockSound = "metal" | "metalOnWood" | "wood";
export type SwingSound = "blade" | "thrust" | "axe";

const isSpear = (weapon: WeaponId | null) => weapon === "spear" || weapon === "leaf_spear";
// Keihäällä ja sauvalla torjutaan puuvarrella.
const isShaft = (weapon: WeaponId) => isSpear(weapon) || weapon === "staff";

export function hitSound(weapon: WeaponId, kind: AttackKind): HitSound {
  if (kind === "bash" || weapon === "staff") return "blunt";
  return kind === "thrust" ? "stab" : "cut";
}

/** Hyökkääjä null = eläimen käpälä, jossa ei ole metallia. */
export function blockSound(attacker: WeaponId | null, defender: WeaponId): BlockSound {
  if (!isShaft(defender)) return attacker === "staff" ? "wood" : isSpear(attacker) ? "metalOnWood" : "metal";
  return attacker === null || attacker === "staff" ? "wood" : "metalOnWood";
}

export function swingSound(weapon: WeaponId, kind: AttackKind): SwingSound {
  if (kind === "bash" || weapon === "axe") return "axe";
  return isShaft(weapon) ? "thrust" : "blade";
}
