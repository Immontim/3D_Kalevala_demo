// Verijälki (villisika ja hirvi): tippojen väli ja kunkin kohdan ryväs. Ei Three.js-riippuvuuksia.
// Omistajan pelitestit 2026-12-04: tasainen 1,4 m:n vana oli liian helppo, 3–7 m:n yksittäinen tippa liian
// harva ja kliininen. Nyt väli vaihtelee (välillä pidempi aukko), ja kohdassa on yksi tippa, muutama
// pienempi, roiske tai isompi läikkä. Osumien määrä tai paikka ei vaikuta jälkeen.

export const BLOOD_TRAIL = {
  /** Tavallinen tippojen väli (m). */
  gap: [1.8, 4.2] as const,
  /** Välillä jälki katkeaa pidemmäksi aikaa: todennäköisyys ja kerroin. */
  longGapChance: 0.15,
  longGapScale: 2.1,
};

/** Seuraavan tippakohdan etäisyys (m). */
export function nextBloodGap(rng: () => number, gap: readonly [number, number] = BLOOD_TRAIL.gap): number {
  const g = gap[0] + (gap[1] - gap[0]) * rng();
  return rng() < BLOOD_TRAIL.longGapChance ? g * BLOOD_TRAIL.longGapScale : g;
}

/** Yksi tippa kohdan keskeltä (m) ja koko (kerroin perustipan 0,2 m:n halkaisijaan). */
export interface BloodSpot { dx: number; dz: number; size: number }

/**
 * Tippakohdan ryväs: yksi tippa, 2–3 pienempää kulkusuunnassa, roiske pieniä pisaroita tai isompi läikkä
 * muutamalla pisaralla. `yaw` on kulkusuunta (0 = +z): tipat venyvät jonoksi sen mukaan.
 */
export function bloodSplat(rng: () => number, yaw = rng() * Math.PI * 2): BloodSpot[] {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const at = (along: number, side: number, size: number): BloodSpot => ({ dx: fx * along + fz * side, dz: fz * along - fx * side, size });
  const k = rng();
  if (k < 0.4) return [at(0, 0, 0.9 + rng() * 0.5)];
  const out: BloodSpot[] = [];
  if (k < 0.7) {
    const n = 2 + Math.floor(rng() * 2);
    for (let i = 0; i < n; i++) out.push(at(i * (0.2 + rng() * 0.25), (rng() - 0.5) * 0.2, 0.5 + rng() * 0.4));
  } else if (k < 0.88) {
    const n = 4 + Math.floor(rng() * 4);
    for (let i = 0; i < n; i++) out.push(at((rng() - 0.3) * 0.8, (rng() - 0.5) * 0.6, 0.28 + rng() * 0.32));
  } else {
    out.push(at(0, 0, 1.6 + rng() * 0.6));
    const n = 1 + Math.floor(rng() * 2);
    for (let i = 0; i < n; i++) out.push(at(0.3 + rng() * 0.4, (rng() - 0.5) * 0.4, 0.35 + rng() * 0.3));
  }
  return out;
}
