// Pensaat ja taimet kohtauksittain (assets/bushes.glb + pienennetyt nuoret puut). Puhdas moduuli ilman
// Three.js-riippuvuutta: world.ts antaa kohtauksen esteet ja piirtää tuloksen. Harjun omat vesakot ja laen
// katajat ovat esker.ts:ssä ja placeEskerissä, koska hirvet syövät niistä.
//
// Periaate (omistaja 2026-12-08): maltillisesti. Pihoilla lehtipensaita aidan takana ja lähimaastossa,
// taistelujen kangasmetsässä katajaa, metsästysmailla molempia. Pensas ei ole este: sen läpi pääsee ja nuoli
// lentää, mutta hahmo katoaa sen sisään näkyvistä. Siksi pienissä kohtauksissa (myös kaikissa taisteluissa) pensaat
// jäävät kuljettavan alueen ulkopuolelle; metsästysmailla niitä on myös kulkualueella.
import type { SceneId } from "./app/route";
import { rand } from "./noise";

export type Plant = "leaf" | "juniper" | "birch" | "spruce";

export interface PlantSpot { type: string; plant: Plant; x: number; z: number; scale: number; yaw: number }

/** Pensasmallit: säde (m) mittakaavassa 1 (bushes.py). */
export const BUSH_RADIUS: Record<string, number> = { pensas_a: 1.5, pensas_b: 1.2, kataja_a: 1.1, kataja_b: 1.0 };

/** Malli ja koko lajille. Taimet ovat samoja pienennettyjä puita kuin harjun vesakoissa. */
export function pickPlant(plant: Plant, r: () => number): { type: string; scale: number } {
  const k = r(), s = r();
  if (plant === "leaf") return { type: k < 0.5 ? "pensas_a" : "pensas_b", scale: 0.75 + s * 0.35 };
  if (plant === "juniper") return { type: k < 0.45 ? "kataja_a" : "kataja_b", scale: 0.7 + s * 0.4 };
  if (plant === "birch") return { type: k < 0.5 ? "birch_a" : "birch_b", scale: 0.15 + s * 0.13 };
  return { type: "spruce_young", scale: 0.2 + s * 0.2 };
}

const isBush = (p: Plant) => p === "leaf" || p === "juniper";
export const plantRadius = (type: string, scale: number) => (BUSH_RADIUS[type] ?? 0) * scale || 0.5;

export interface UndergrowthEnv {
  /** Mahtuuko kasvi tähän: ei vettä, polkua, rakennusta eikä puunrunkoa säteellä (m). */
  free(x: number, z: number, radius: number): boolean;
  /** Kuljettavan alueen syvyys (positiivinen = sisällä). */
  depth(x: number, z: number): number;
  /** Suon osuus 0..1 (erämaa ja suoväijytys), muualla 0. */
  bog(x: number, z: number): number;
  /** Paloaukean osuus 0..1 (erämaa), muualla 0. */
  burn(x: number, z: number): number;
  /** Kosteus 0..1: kuivalla kankaalla katajaa, kosteassa lehtipensasta. */
  moisture(x: number, z: number): number;
  /** Harjun osa (hirviapaja ja harjuväijytys): itäinen koivikko, laki rinteineen tai läntinen kuusikko. Muualla null. */
  eskerPart(x: number, z: number): "birch" | "ridge" | "spruce" | null;
}

interface Zone {
  plant: Plant;
  count: number;
  /** Arvonta-alueen puolileveydet origosta (m). */
  half: readonly [number, number];
  /** Pienin väli muihin kasveihin (m); pensaan pari saa olla lähempänä. */
  gap: number;
  /** Todennäköisyys, että pensas saa pienemmän parin viereensä. */
  pair?: number;
  where(x: number, z: number, env: UndergrowthEnv): boolean;
}

/** Kehä pihan ympärillä; portin käytävä jää vapaaksi. */
const ring = (from: number, to: number) => (x: number, z: number, env: UndergrowthEnv) => {
  const d = Math.hypot(x, z);
  return d >= from && d <= to && env.depth(x, z) <= -0.9;
};
const edge = (inside: number, outside: number) => (x: number, z: number, env: UndergrowthEnv) => {
  const d = env.depth(x, z);
  return d <= inside && d >= -outside;
};

/** Aidatut pihat: aita on säteellä 12,9 m ja metsä alkaa 25 metristä. */
const YARD: readonly Zone[] = [
  { plant: "leaf", count: 8, half: [15.2, 15.2], gap: 5, pair: 0.5, where: ring(14, 15.2) },
  { plant: "leaf", count: 7, half: [30, 30], gap: 5, pair: 0.35, where: ring(18, 30) },
  { plant: "juniper", count: 2, half: [32, 32], gap: 6, where: ring(21, 32) },
  { plant: "birch", count: 6, half: [30, 30], gap: 2.5, where: ring(16.5, 30) },
  { plant: "spruce", count: 4, half: [32, 32], gap: 2.5, where: ring(20, 32) },
];

/** Järven ranta: näkymä tulelta ja laiturilta järvelle pysyy auki. */
const lakeView = (x: number, z: number) => z > 0 && Math.abs(x) < 12;
const LAKESHORE: readonly Zone[] = [
  { plant: "leaf", count: 8, half: [24, 24], gap: 4.5, pair: 0.4, where: (x, z, env) => edge(-1.2, 13)(x, z, env) && !lakeView(x, z) },
  { plant: "juniper", count: 3, half: [22, 22], gap: 5, where: (x, z, env) => edge(-0.9, 11)(x, z, env) && z < 0 },
  { plant: "birch", count: 5, half: [24, 24], gap: 2.5, where: (x, z, env) => edge(0, 13)(x, z, env) && !lakeView(x, z) },
  { plant: "spruce", count: 4, half: [24, 24], gap: 2.5, where: (x, z, env) => edge(0, 13)(x, z, env) && z < 0 },
];

const ZONES: Partial<Record<SceneId, readonly Zone[]>> = {
  yard: YARD,
  homestead: YARD,
  smithy: YARD,
  clearing: [
    { plant: "juniper", count: 10, half: [16, 16], gap: 3.8, pair: 0.45, where: edge(-0.9, 5) },
    { plant: "juniper", count: 7, half: [32, 32], gap: 5, pair: 0.3, where: edge(-5, 21) },
    { plant: "spruce", count: 7, half: [28, 28], gap: 2.5, where: edge(-1, 17) },
    { plant: "birch", count: 4, half: [28, 28], gap: 2.5, where: edge(-1, 17) },
  ],
  ambush: [
    // Metsän reunassa heti kuljettavan alueen takana.
    { plant: "juniper", count: 11, half: [16, 22], gap: 3.8, pair: 0.45, where: (x, z, env) => edge(-0.9, 4.5)(x, z, env) && env.bog(x, z) < 0.12 && env.eskerPart(x, z) !== "birch" },
    { plant: "juniper", count: 7, half: [27, 33], gap: 5, pair: 0.3, where: (x, z, env) => edge(-4.5, 16)(x, z, env) && env.bog(x, z) < 0.12 && env.eskerPart(x, z) !== "birch" },
    // Lehtipensaita vain suon laidassa ja harjun koivikon puolella; kangasmetsän väijytykseen niitä ei tule.
    { plant: "leaf", count: 6, half: [27, 30], gap: 4.5, pair: 0.4, where: (x, z, env) => edge(-1.2, 16)(x, z, env) && ((env.bog(x, z) > 0.1 && env.bog(x, z) < 0.7) || env.eskerPart(x, z) === "birch") },
    { plant: "spruce", count: 6, half: [24, 30], gap: 2.5, where: (x, z, env) => edge(0.5, 13)(x, z, env) && env.bog(x, z) < 0.12 && env.eskerPart(x, z) !== "birch" },
    { plant: "birch", count: 5, half: [24, 30], gap: 2.5, where: edge(0.5, 13) },
  ],
  lakeside: LAKESHORE,
  lakeruin: LAKESHORE,
  home: LAKESHORE,
  herbbog: [
    { plant: "juniper", count: 9, half: [33, 31], gap: 4.5, pair: 0.35, where: (x, z, env) => edge(-0.9, 9)(x, z, env) && env.bog(x, z) < 0.15 },
    { plant: "leaf", count: 9, half: [31, 29], gap: 4.5, pair: 0.4, where: (x, z, env) => edge(-1.0, 6)(x, z, env) },
    { plant: "birch", count: 7, half: [33, 31], gap: 2.5, where: edge(0, 8) },
  ],
  // Muorin asumus: katajaa ja kuusentaimia aukion laidoilla.
  muori: [
    { plant: "juniper", count: 7, half: [26, 26], gap: 4.5, pair: 0.35, where: edge(-0.9, 10) },
    { plant: "leaf", count: 5, half: [25, 25], gap: 5, pair: 0.3, where: edge(-1.2, 9) },
    { plant: "spruce", count: 6, half: [26, 26], gap: 2.5, where: edge(0, 11) },
  ],
  // Pääleiri: tiheä reuna, jotta kodat näkyvät metsää vasten eikä tulokujasta näe sivuille.
  raidercamp: [
    { plant: "juniper", count: 12, half: [32, 38], gap: 4, pair: 0.4, where: edge(-0.9, 7) },
    { plant: "spruce", count: 14, half: [33, 38], gap: 2.5, where: edge(-0.8, 10) },
    { plant: "birch", count: 6, half: [33, 38], gap: 2.5, where: edge(-0.8, 10) },
  ],
  // Kalmiston kalliokankaalla kataja on luonteva; järvi näkyy yhä kumpareen takaa.
  cairnfield: [
    { plant: "juniper", count: 8, half: [24, 24], gap: 4.5, pair: 0.4, where: (x, z, env) => edge(-0.9, 12)(x, z, env) && !(z > 5 && Math.abs(x) < 14) },
    { plant: "leaf", count: 2, half: [24, 24], gap: 5, where: (x, z, env) => edge(-2, 13)(x, z, env) && z < 4 },
    { plant: "birch", count: 5, half: [24, 24], gap: 2.5, where: (x, z, env) => edge(0, 13)(x, z, env) && !(z > 5 && Math.abs(x) < 14) },
  ],
  market: [
    { plant: "leaf", count: 10, half: [34, 30], gap: 5, pair: 0.4, where: (x, z, env) => edge(-1.2, 11)(x, z, env) && z < 6 },
    { plant: "juniper", count: 3, half: [32, 30], gap: 6, where: (x, z, env) => edge(-2, 11)(x, z, env) && z < -6 },
    { plant: "birch", count: 6, half: [32, 30], gap: 2.5, where: (x, z, env) => edge(-1, 11)(x, z, env) && z < 4 },
    { plant: "spruce", count: 4, half: [32, 30], gap: 2.5, where: (x, z, env) => edge(-1, 11)(x, z, env) && z < -4 },
  ],
  // Koivuranta: koivikon vesakkoa ja lehtipensaita metsän puolella; ranta ja järvinäkymä pysyvät auki.
  lakefarm: [
    { plant: "leaf", count: 9, half: [32, 30], gap: 5, pair: 0.4, where: (x, z, env) => edge(-1.2, 11)(x, z, env) && z < 7 },
    { plant: "birch", count: 16, half: [32, 30], gap: 2.5, where: (x, z, env) => edge(-0.6, 12)(x, z, env) && z < 7 },
    { plant: "juniper", count: 4, half: [30, 30], gap: 6, where: (x, z, env) => edge(-2, 12)(x, z, env) && z < -8 },
  ],
  // Tietäjän koju metsässä: kosteaa kuusikon reunaa kojun takana, katajaa mäen puolella.
  sagehome: [
    { plant: "leaf", count: 6, half: [25, 23], gap: 5, pair: 0.35, where: edge(-1.2, 9) },
    { plant: "juniper", count: 5, half: [25, 23], gap: 5, pair: 0.3, where: (x, z, env) => edge(-0.9, 9)(x, z, env) && x > 0 },
    { plant: "spruce", count: 7, half: [25, 23], gap: 2.5, where: edge(0, 10) },
    { plant: "birch", count: 4, half: [25, 23], gap: 2.5, where: edge(0, 10) },
  ],
  wilds: [
    // Kataja kuivalla kankaalla, lehtipensas suon laidassa, paloaukealla ja kosteissa painanteissa.
    { plant: "juniper", count: 60, half: [98, 98], gap: 6, pair: 0.35, where: (x, z, env) => edge(Infinity, 3)(x, z, env) && env.bog(x, z) < 0.05 && env.moisture(x, z) < 0.5 },
    { plant: "leaf", count: 22, half: [40, 34], gap: 5, pair: 0.4, where: (x, z, env) => env.bog(x, z) > 0.05 && env.bog(x, z) < 0.6 },
    { plant: "leaf", count: 8, half: [80, 70], gap: 6, pair: 0.3, where: (x, z, env) => env.burn(x, z) > 0.1 },
    { plant: "leaf", count: 30, half: [98, 98], gap: 7, pair: 0.3, where: (x, z, env) => edge(Infinity, 3)(x, z, env) && env.bog(x, z) < 0.05 && env.moisture(x, z) > 0.5 },
    { plant: "spruce", count: 60, half: [96, 96], gap: 2.5, where: (x, z, env) => edge(Infinity, 0)(x, z, env) && env.bog(x, z) < 0.05 && env.burn(x, z) < 0.1 },
    { plant: "birch", count: 40, half: [96, 96], gap: 2.5, where: (x, z, env) => edge(Infinity, 0)(x, z, env) && env.bog(x, z) < 0.5 },
  ],
  // Rotko: kuusentaimia seinien juurella ja lehtipensaita polunsuun laidoilla; kulkuväylä pysyy auki.
  rotko: [
    { plant: "leaf", count: 10, half: [22, 72], gap: 5, pair: 0.35, where: (x, z, env) => edge(-0.9, 7)(x, z, env) && z > 52 },
    { plant: "spruce", count: 8, half: [16, 58], gap: 3, where: (x, z, env) => edge(0.45, 0.6)(x, z, env) && z > -40 },
  ],
  // Harju korvaa osan omista taimistaan pensailla (esker.ts). Tästä tulee vain lisäkatajia tiheään kuusikkoon.
  esker: [
    { plant: "juniper", count: 18, half: [94, 94], gap: 7, pair: 0.35, where: (x, z, env) => edge(Infinity, 0)(x, z, env) && env.eskerPart(x, z) === "spruce" },
  ],
};

/** Kohtauksen pensaat ja taimet. Sama siemen antaa aina saman tuloksen, joten paikka näyttää samalta joka käynnillä. */
export function planUndergrowth(scene: SceneId, env: UndergrowthEnv): PlantSpot[] {
  const r = rand(6173);
  const out: PlantSpot[] = [];
  for (const zone of ZONES[scene] ?? []) {
    let left = zone.count;
    const clear = (x: number, z: number, gap: number, except?: PlantSpot) =>
      out.every((o) => o === except || Math.hypot(o.x - x, o.z - z) >= gap);
    for (let i = 0; i < zone.count * 160 && left > 0; i++) {
      const x = (r() * 2 - 1) * zone.half[0], z = (r() * 2 - 1) * zone.half[1];
      const { type, scale } = pickPlant(zone.plant, r);
      const yaw = r() * Math.PI * 2, pair = r(), pa = r() * Math.PI * 2, ps = r();
      const radius = plantRadius(type, scale);
      if (!zone.where(x, z, env) || !clear(x, z, zone.gap) || !env.free(x, z, radius)) continue;
      const spot: PlantSpot = { type, plant: zone.plant, x, z, scale, yaw };
      out.push(spot);
      left--;
      if (!isBush(zone.plant) || pair >= (zone.pair ?? 0)) continue;
      // Pari: saman lajin pienempi pensas kyljessä, jolloin ryhmä ei näytä yksittäin istutetulta.
      const small = zone.plant === "leaf" ? "pensas_b" : "kataja_b";
      const s2 = 0.55 + ps * 0.25, d = radius * 0.75 + plantRadius(small, s2) * 0.75;
      const px = x + Math.sin(pa) * d, pz = z + Math.cos(pa) * d;
      if (zone.where(px, pz, env) && clear(px, pz, 2.5, spot) && env.free(px, pz, plantRadius(small, s2))) {
        out.push({ type: small, plant: zone.plant, x: px, z: pz, scale: s2, yaw: yaw + 2.1 });
      }
    }
  }
  return out;
}
