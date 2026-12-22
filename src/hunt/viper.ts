// Kalman kyy: puhdas käyttäytymismalli. Kyy ei liiku pesältään. Se nostaa päänsä ja sihisee, kun sankari tulee lähelle,
// ja iskee vasta aivan vierestä. Yksi osuma (ase tai nuoli) kaataa sen.
export const VIPER = {
  /** Kyy huomaa ja sihisee tätä lähempänä (m) ja rauhoittuu vasta kauempana. */
  warnRange: 5.5,
  calmRange: 7.5,
  /** Isku alkaa tätä lähempänä; miekka ylettyy hieman kauemmas. */
  strikeRange: 1.55,
  /** Isku osuu, jos sankari on yhä näin lähellä ja kyyn edessä. */
  reach: 1.75,
  windup: 0.55,
  strike: 0.2,
  recover: 1.5,
  /** Kääntymisnopeus (rad/s) sihistessä. */
  turn: 3.2,
  damage: 12,
  hitRadius: 0.38,
} as const;

export type ViperState = "rest" | "alert" | "windup" | "strike" | "recover" | "dead";
export type ViperEvent = "hiss" | "windup" | "bite" | "miss";
export interface Viper { x: number; z: number; yaw: number; state: ViperState; time: number }
export interface ViperHero { x: number; z: number; alive: boolean; hittable: boolean }

export function spawnViper(at: { x: number; z: number }, yaw = Math.PI): Viper {
  return { x: at.x, z: at.z, yaw, state: "rest", time: 0 };
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const enter = (v: Viper, state: ViperState) => { v.state = state; v.time = 0; };

export function updateViper(v: Viper, dt: number, hero: ViperHero): ViperEvent[] {
  if (v.state === "dead") return [];
  const events: ViperEvent[] = [];
  const dist = hero.alive ? Math.hypot(hero.x - v.x, hero.z - v.z) : Infinity;
  const toHero = wrap(Math.atan2(hero.x - v.x, hero.z - v.z) - v.yaw);
  v.time += dt;
  if (v.state !== "rest" && v.state !== "strike" && Number.isFinite(dist)) {
    // Iskun suunta lukittuu ladatessa: sivuaskel ehtii alta pois.
    const rate = v.state === "windup" ? VIPER.turn * 0.25 : VIPER.turn;
    v.yaw = wrap(v.yaw + Math.max(-rate * dt, Math.min(rate * dt, toHero)));
  }
  switch (v.state) {
    case "rest":
      if (dist < VIPER.warnRange) { enter(v, "alert"); events.push("hiss"); }
      break;
    case "alert":
      if (dist > VIPER.calmRange) enter(v, "rest");
      else if (dist < VIPER.strikeRange && v.time > 0.35 && Math.abs(toHero) < 0.6) { enter(v, "windup"); events.push("windup"); }
      break;
    case "windup":
      if (v.time >= VIPER.windup) enter(v, "strike");
      break;
    case "strike":
      if (v.time >= VIPER.strike) {
        enter(v, "recover");
        events.push(dist < VIPER.reach && Math.abs(toHero) < 0.7 && hero.hittable ? "bite" : "miss");
      }
      break;
    case "recover":
      if (v.time >= VIPER.recover) enter(v, "alert");
      break;
  }
  return events;
}

/** Kyy pitää sankarin taisteluvalmiina, kun se on valpas: iskunappi lyö eikä puhu. */
export function viperDangerous(v: Viper): boolean { return v.state !== "rest" && v.state !== "dead"; }

export function killViper(v: Viper): boolean {
  if (v.state === "dead") return false;
  enter(v, "dead");
  return true;
}
