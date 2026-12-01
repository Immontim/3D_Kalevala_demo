// Tavaroiden näyttäminen (seppä myyntipaikalla). Puhdas moduuli: `folk.ts` ratkaisee käden
// kahden nivelen käänteiskinematiikalla tästä saatuun ranteen pisteeseen ja asettaa kämmenen.
//
// Koordinaatit ovat hahmon juuren kehyksessä: +x = hahmon vasen, +y = ylös, +z = eteen.
// Ele tehdään sillä kädellä, jonka puolella tavarat ovat, eikä käsi koskaan ylitä vartalon
// keskilinjaa enempää kuin `acrossMax` sallii. Takana oleviin tavaroihin käsi osoittaa sivulta
// ja hieman taaksepäin (raja `backMax`), jolloin ele ei käänny vartalon läpi.

export type ArmSide = "L" | "R";
export interface Vec3 { x: number; y: number; z: number }

export const PRESENT = {
  /** Kuinka paljon ojennus saa kääntyä keskilinjan yli vartalon eteen (rad, eteenpäin-suunnasta). */
  acrossMax: 0.2,
  /** Kauimmillaan käsi osoittaa sivulle ja hieman taakse (rad, eteenpäin-suunnasta). */
  backMax: 1.85,
  /** Käsivarsi laskee olalta alaspäin vähintään ja enintään näin paljon (rad vaakatasosta). */
  dropMin: 0.62, dropMax: 1.0,
  /** Lisälasku, kun kohde on rajan takana: rento "tuolla takana" -ele. */
  dropBehind: 0.18,
  /** Ranteen etäisyys olalta käsivarren mitasta: kyynärpää jää hieman koukkuun. */
  extend: 0.84,
  /** Sormet nousevat käsivarren linjasta kohti kohdetta (rad), kämmen auki ylöspäin. */
  wristLift: 0.4,
  /** Käsi vaihtuu vasta, kun kohde on näin paljon keskilinjan toisella puolella (m). */
  switchX: 0.25,
} as const;

/** Kumpi käsi näyttää: kohteen puoleinen, ja keskilinjan lähellä edellinen pysyy (ei vipatusta). */
export function presentSide(aim: Vec3, prev: ArmSide | null, preferred: ArmSide = "L"): ArmSide {
  const start = prev ?? preferred;
  if (start === "L" && aim.x < -PRESENT.switchX) return "R";
  if (start === "R" && aim.x > PRESENT.switchX) return "L";
  return start;
}

export interface PresentPose {
  /** Ranteen tavoitepiste. */
  wrist: Vec3;
  /** Sormien suunta (yksikkövektori). */
  fingers: Vec3;
  /** Kämmenen normaali (yksikkövektori, kohtisuorassa sormiin): kämmen auki ylös. */
  palm: Vec3;
  /** Rajattiinko suunta (kohde oli vartalon toisella puolella tai takana). */
  limited: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Näyttävän käden asento. `shoulder` on kyseisen käden olkapää ja `armLength` olka- ja
 * kyynärvarren yhteispituus (samassa mittakaavassa kuin pisteet).
 */
export function presentPose(aim: Vec3, shoulder: Vec3, armLength: number, side: ArmSide): PresentPose {
  const sign = side === "L" ? 1 : -1;
  const dx = aim.x - shoulder.x, dy = aim.y - shoulder.y, dz = aim.z - shoulder.z;
  // Atsimuutti käden omalle puolelle: 0 = suoraan eteen, π/2 = suoraan sivulle, π = taakse.
  const want = Math.atan2(sign * dx, dz);
  const az = clamp(want, -PRESENT.acrossMax, PRESENT.backMax);
  const limited = az !== want;
  const elevation = Math.atan2(dy, Math.hypot(dx, dz));
  const drop = clamp(-elevation, PRESENT.dropMin, PRESENT.dropMax) + (want > PRESENT.backMax ? PRESENT.dropBehind : 0);
  const dir = (down: number): Vec3 => ({
    x: sign * Math.sin(az) * Math.cos(down), y: -Math.sin(down), z: Math.cos(az) * Math.cos(down),
  });
  const arm = dir(drop);
  const reach = armLength * PRESENT.extend;
  const wrist = { x: shoulder.x + arm.x * reach, y: shoulder.y + arm.y * reach, z: shoulder.z + arm.z * reach };
  const fingers = dir(drop - PRESENT.wristLift);
  // Kämmen ylöspäin, kohtisuoraan sormiin nähden.
  const up = fingers.y;
  const px = -up * fingers.x, py = 1 - up * fingers.y, pz = -up * fingers.z;
  const pl = Math.hypot(px, py, pz) || 1;
  return { wrist, fingers, palm: { x: px / pl, y: py / pl, z: pz / pl }, limited };
}
