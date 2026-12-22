// Kohtauksen liittolaiset: itse taistelevat sivulliset, joita Pohjan soturit ahdistavat (kulkukauppias,
// matkalaisparin mies ja nainen). Jokaisella on oma tekoälynsä (`AllyMind`). Sankarin iskut ja nuolet eivät
// osu heihin; soturien iskut ja nuolet osuvat. Kaatunut poistuu listalta ja siirtyy listaan `g.corpses`.
import type { Actor } from "./actor";
import { g } from "./state";

export interface AllyMind {
  /** Nimi tapahtumalokissa (savutestit), esim. "kauppias". */
  tag: string;
  /** Kutsutaan joka ruutu ennen yhteistä taistelijapäivitystä. */
  update(a: Actor, dt: number): void;
  /** Etäisyyden kerroin kohteen valinnassa (oletus 1): suurempi arvo tekee hänestä vähemmän houkuttelevan kohteen. */
  targetWeight?(): number;
  /** Kimppuun käynyt soturi vaihtaa sankariin vasta sankarin osumasta, ei läheisyydestä (allyCombat.ts). */
  holdsFoes?: boolean;
}

export function addAlly(a: Actor, mind: AllyMind) {
  a.allyMind = mind;
  g.allies.push(a);
}

export function isAlly(a: Actor | null | undefined): boolean {
  return !!a?.allyMind && g.allies.includes(a);
}

/** Elossa olevat liittolaiset. */
export function livingAllies(): Actor[] {
  return g.allies.filter((a) => a.state !== "dead");
}

/** Lähin elossa oleva liittolainen (etäisyys kerrottuna `targetWeight`illä) tai null. */
export function nearestAlly(from: Actor): Actor | null {
  let best: Actor | null = null, bestD = Infinity;
  for (const a of livingAllies()) {
    const d = a.pos.distanceTo(from.pos) * (a.allyMind?.targetWeight?.() ?? 1);
    if (d < bestD) { best = a; bestD = d; }
  }
  return best;
}
