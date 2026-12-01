// Jännitys: napin pitäminen pohjassa täyttää voiman 0..1, joka maksaa kestävyyttä täyttyessään ja täynnä
// pidettäessä. Kun täyttä on pidetty tarpeeksi kauan, käsi alkaa täristä ja tähtäys vaeltaa. Jos kestävyys
// loppuu, jännitys raukeaa. Ensin jousi; sama mekaniikka on tarkoitettu myös heittokeihäälle ja kivelle.
// Puhdas laskenta ilman Three.js- tai DOM-riippuvuuksia.

export interface TensionSpec {
  /** Aika tyhjästä täyteen jännitykseen (s). */
  fillTime: number;
  /** Koko täytön hinta kestävyytenä; kuluu tasaisesti täyttymisen mukana. */
  fullCost: number;
  /** Täyden jännityksen ylläpito (kestävyyttä sekunnissa). */
  holdCost: number;
  /** Täyttä on pidetty näin kauan (s), kun käsi alkaa täristä. */
  tremorAfter: number;
  /** Tärinä kasvaa täyteen voimaansa tässä ajassa (s). */
  tremorRamp: number;
  /** Tähtäyksen hidas vaellus täydellä tärinällä (astetta, huipusta huippuun noin kaksinkertainen). */
  wanderDeg: number;
  /** Käsien nopea värinä täydellä tärinällä (astetta); vain näkyvä, ei vaikuta osumaan. */
  shakeDeg: number;
}

export interface TensionState {
  /** 0..1: kuinka täynnä jännitys on. */
  level: number;
  /** Kuinka kauan täyttä jännitystä on pidetty (s). */
  heldFull: number;
  /** Aika jännityksen alusta (s): tärinän vaihe. */
  time: number;
}

export function startTension(): TensionState {
  return { level: 0, heldFull: 0, time: 0 };
}

export interface TensionStep {
  state: TensionState;
  stamina: number;
  /** Kestävyys loppui: jännitys raukesi (laukausta tai heittoa ei tapahdu). */
  spent: boolean;
}

/**
 * Yksi askel, kun nappi on pohjassa. Täyttyminen maksaa `fullCost * lisäys`, täysi `holdCost * dt`.
 * Jos kestävyys ei riitä, jännitys nousee sen verran kuin riittää, kestävyys menee nollaan ja tila raukeaa.
 */
export function stepTension(s: TensionState, spec: TensionSpec, stamina: number, dt: number): TensionStep {
  const time = s.time + dt;
  if (s.level < 1) {
    const want = Math.min(1 - s.level, dt / spec.fillTime);
    // Täyttymiseen kulunut osa askeleesta; loppuosa on jo täyden pitoa.
    const fillDt = spec.fillTime * want;
    const cost = spec.fullCost * want;
    if (cost > stamina) {
      return { state: { level: s.level + (spec.fullCost > 0 ? stamina / spec.fullCost : want), heldFull: 0, time }, stamina: 0, spent: true };
    }
    const level = s.level + want;
    const rest = level >= 1 ? Math.max(0, dt - fillDt) : 0;
    const left = stamina - cost;
    if (rest > 0) return holdFull({ level: 1, heldFull: 0, time }, spec, left, rest);
    return { state: { level, heldFull: 0, time }, stamina: left, spent: false };
  }
  return holdFull({ ...s, time }, spec, stamina, dt);
}

function holdFull(s: TensionState, spec: TensionSpec, stamina: number, dt: number): TensionStep {
  const cost = spec.holdCost * dt;
  if (cost >= stamina && cost > 0) return { state: { ...s, heldFull: s.heldFull + dt }, stamina: 0, spent: true };
  return { state: { ...s, heldFull: s.heldFull + dt }, stamina: stamina - cost, spent: false };
}

/** Tärinän voimakkuus 0..1: alkaa `tremorAfter` sekunnin täyden pidon jälkeen ja kasvaa `tremorRamp`issa. */
export function tremorAmount(s: TensionState, spec: TensionSpec): number {
  const over = s.heldFull - spec.tremorAfter;
  if (over <= 0) return 0;
  if (spec.tremorRamp <= 0) return 1;
  const x = Math.min(1, over / spec.tremorRamp);
  return x * x * (3 - 2 * x);
}

/**
 * Tähtäyksen vaellus (radiaaneina): kahden epäsuhtaisen siniaallon summa, jottei liike toistu
 * silmin havaittavasti. `yaw` sivulle, `pitch` pystyyn (positiivinen = alas, kuten pelin katse).
 */
export function aimWander(time: number, amount: number, spec: TensionSpec): { yaw: number; pitch: number } {
  if (amount <= 0) return { yaw: 0, pitch: 0 };
  const a = amount * spec.wanderDeg * (Math.PI / 180);
  return {
    yaw: a * (0.62 * Math.sin(time * 2.1) + 0.38 * Math.sin(time * 3.7 + 1.3)),
    pitch: a * (0.55 * Math.sin(time * 1.7 + 0.4) + 0.45 * Math.sin(time * 4.3 + 2.2)),
  };
}

/** Käsien nopea värinä (radiaaneina), vain asentoon. */
export function handShake(time: number, amount: number, spec: TensionSpec): number {
  if (amount <= 0) return 0;
  const a = amount * spec.shakeDeg * (Math.PI / 180);
  return a * (0.6 * Math.sin(time * 47) + 0.4 * Math.sin(time * 71 + 0.9));
}

/**
 * Jännitysmittarin täytön väri: alussa hyvin vaalea vihreä, täynnä tumma. Koko täyttö vaihtaa väriä
 * liukuvasti, ei vain uusi osa.
 */
export function tensionColor(level: number): string {
  const x = Math.min(1, Math.max(0, level));
  const hue = 105 + 25 * x;
  const sat = 45 + 25 * x;
  const light = 86 - 58 * x;
  return `hsl(${hue.toFixed(0)} ${sat.toFixed(0)}% ${light.toFixed(0)}%)`;
}
