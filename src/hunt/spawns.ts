// Riistan määrät ja jänisten paikat ilman Three.js- tai DOM-riippuvuuksia.

import { ESKER_BROWSE, ridgeOffset } from "../esker";
import { boarCount } from "./boar";
import { herdMakeup, type MooseSex } from "./moose";

/** Alue ellipsinä (säteet x- ja z-suunnassa, m). */
export interface SpawnZone { x: number; z: number; rx: number; rz: number }

interface HarePlacement {
  rng: () => number;
  /** Kelpaako paikka eläimelle (kuljettava alue, ei puun tai kiven sisällä). */
  valid(x: number, z: number): boolean;
  /** Sankarin aloituspaikka: sen lähelle ei arvota, ettei jänis pakene heti. */
  avoid: { x: number; z: number; radius: number };
}

export interface HareSpawnOptions extends HarePlacement {
  bog: SpawnZone;
  burn: SpawnZone;
  anywhere: SpawnZone;
}

/** Omistajan päätös 2026-11-21: 7–9 jänistä, joista 1–3 suolla ja 1–3 paloaukealla. */
export const HARE_SPAWN = {
  total: [7, 9] as const,
  bog: [1, 3] as const,
  burn: [1, 3] as const,
  /** Kahden jäniksen väli vähintään (m), jotta yksi pako ei säikäytä koko joukkoa. */
  minGap: 7,
  /** Paikkayrityksiä yhtä eläintä kohti ennen kuin vaatimusta väljennetään. */
  tries: 60,
};

const intIn = (rng: () => number, [lo, hi]: readonly [number, number]) => lo + Math.floor(rng() * (hi - lo + 1));

/** Määrät arvotaan ennen paikkahakua, joka voi käyttää vaihtelevan määrän arpoja. */
export function rollHuntRoster(esker: boolean, healing: boolean, rng: () => number) {
  if (esker) {
    const moose = herdMakeup(rng, healing);
    return { moose, boars: rng() < 0.2 ? 1 : 0, eskerHares: intIn(rng, [1, 3]) };
  }
  const count = boarCount(rng());
  const boars = boarCount(rng());
  const moose = Array.from({ length: count }, (): MooseSex => rng() < 0.5 ? "bull" : "cow");
  return { moose, boars, eskerHares: 0 };
}

/** Kuusikko alkaa harjun jyrkemmän länsirinteen juurelta. */
export function eskerSpruceSide(x: number, z: number): boolean {
  return ridgeOffset(x, z) <= -28;
}

/** Keskipiste on syötävän vesakon luona ja koko laumalle on tilaa itärinteen juurella. */
export function eskerHerdCenters(valid: HarePlacement["valid"]) {
  return ESKER_BROWSE.filter((c) => ridgeOffset(c.x, c.z) >= 46 && valid(c.x, c.z));
}

function pointIn(rng: () => number, zone: SpawnZone) {
  // Tasainen jakauma ellipsin sisällä.
  const a = rng() * Math.PI * 2, r = Math.sqrt(rng());
  return { x: zone.x + Math.sin(a) * zone.rx * r, z: zone.z + Math.cos(a) * zone.rz * r };
}

export interface HareSpot { x: number; z: number; zone: "bog" | "burn" | "anywhere" | "spruce" }

/** Arpoo jänisten paikat. Palauttaa aina vähintään alueiden minimimäärät, jos alueilla on tilaa. */
export function pickHareSpots(o: HareSpawnOptions): HareSpot[] {
  const total = intIn(o.rng, HARE_SPAWN.total);
  const bog = intIn(o.rng, HARE_SPAWN.bog);
  const burn = intIn(o.rng, HARE_SPAWN.burn);
  const plan: HareSpot["zone"][] = [
    ...Array<"bog">(bog).fill("bog"),
    ...Array<"burn">(burn).fill("burn"),
    ...Array<"anywhere">(Math.max(0, total - bog - burn)).fill("anywhere"),
  ];
  return placeHares(o, plan.map((zone) => ({ zone, area: zone === "bog" ? o.bog : zone === "burn" ? o.burn : o.anywhere })));
}

export function pickEskerHareSpots(count: number, o: HarePlacement): HareSpot[] {
  const area = { x: -49, z: 0, rx: 46, rz: 91 };
  return placeHares(
    { ...o, valid: (x, z) => eskerSpruceSide(x, z) && o.valid(x, z) },
    Array.from({ length: count }, () => ({ zone: "spruce", area })),
  );
}

function placeHares(o: HarePlacement, plan: { zone: HareSpot["zone"]; area: SpawnZone }[]): HareSpot[] {
  const out: HareSpot[] = [];
  for (const { zone, area } of plan) {
    // Ensin täysi väli muihin, sitten puolikas: tiheä alue ei jätä eläintä pois.
    for (const gap of [HARE_SPAWN.minGap, HARE_SPAWN.minGap / 2]) {
      let placed = false;
      for (let i = 0; i < HARE_SPAWN.tries; i++) {
        const p = pointIn(o.rng, area);
        if (Math.hypot(p.x - o.avoid.x, p.z - o.avoid.z) < o.avoid.radius) continue;
        if (!o.valid(p.x, p.z)) continue;
        if (out.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < gap)) continue;
        out.push({ ...p, zone });
        placed = true;
        break;
      }
      if (placed) break;
    }
  }
  return out;
}
