// Seuraava-askel taisteluvalmiudessa: etujalka (oikea) astuu ensin ja takajalka seuraa, jalat eivät ohita
// toisiaan. Kumpikin jalka on lukittu maailmaan, kunnes se nousee uuteen askeleeseen, joten maassa oleva
// jalka ei liu'u lähdössä, pysähdyksessä, käännöksessä eikä iskun syöksyssä. Puhdas moduuli, ei pelitilaa.
// Koordinaatit: x sivulle (+ = hahmon paikallinen +x), z eteen; yaw kääntää +z:n kohti +x:ää.

export const COMBAT_STEP = {
  /** Askelsyklejä sekunnissa = freqBase + freqPerSpeed · nopeus, enintään freqMax. */
  freqBase: 0.75, freqPerSpeed: 0.85, freqMax: 2.8,
  /** Osuus syklistä, jonka jalka on maassa: hitaasti lyhyt kaksoistuki, vauhdissa lyhyt lentovaihe. */
  duty: 0.58, dutyFast: 0.35, slowSpeed: 1.2, fastSpeed: 3.4,
  /** Tukimatkan suurin osuus jalkojen välistä. */
  travelMax: 0.52,
  /** Nopeudet (m/s), joilla askellus alkaa ja loppuu. */
  start: 0.25, stop: 0.12,
  /** Paikallaan: jalka astuu paikalleen, jos se on näin kaukana (m) tai kiertynyt näin paljon (rad). */
  settleDist: 0.07,
  /** Pysähdyksessä laskeutuva jalka saa jäädä näin kauas (m) paikastaan ilman uutta askelta. */
  landDist: 0.13, landGlide: 0.06, landTime: 0.07,
  settleYaw: 0.5, settleTime: 0.26, stopTime: 0.16,
  /** Vauhdissa jalka nousee ennen vuoroaan, jos se jää näin paljon askeltaan kauemmas kotipaikastaan (m). */
  overreach: 0.15, hardOverreach: 0.24, reach: 0.46,
  /** Vauhdissa haara kapenee tämän verran, jotta lantio ei pumppaa pystysuunnassa. */
  fastShorten: 0.08,
  /** Etujalka pysyy aina vähintään tämän verran takajalan edellä (m). */
  minGap: 0.08,
  /** Pitkässä syöksyssä takajalka vetäytyy perään: askeleen kesto (s) ja osuus ponnistuksen ulottuvuudesta. */
  dragTime: 0.075, dragTo: 0.86,
  /** Sivuaskelessa haara levenee ja lyhenee syvyyssuunnassa, jotta jalat eivät mene ristiin. */
  sideWiden: 0.15, sideShorten: 0.3,
};

export interface StepHome { x: number; z: number; yaw: number }

/**
 * Askelluksen tahti, tukivaiheen osuus ja matka (m), jonka vartalo kulkee tukivaiheen aikana. gap = jalkojen
 * kotipaikkojen väli (m): tukimatka jää sitä lyhyemmäksi, joten takajalka ei ehdi etujalan ohi.
 */
export function stepGait(speed: number, gap = 0.6) {
  const C = COMBAT_STEP;
  const freq = Math.min(C.freqMax, C.freqBase + C.freqPerSpeed * speed);
  const t = smooth((speed - C.slowSpeed) / (C.fastSpeed - C.slowSpeed));
  const duty = Math.min(C.duty + (C.dutyFast - C.duty) * t, C.travelMax * gap * freq / Math.max(1e-6, speed));
  return { freq, duty, travel: speed * duty / freq };
}

export class StepFoot {
  /** Paikka ja suunta maailmassa. */
  x = 0; z = 0; yaw = 0;
  /** Heilahduksen vaihe 0..1 tai null maassa; `up` = nousu 0..1. */
  swing: number | null = null;
  up = 0;
  /** Aika laskeutumisesta (s). */
  grounded = 9;
  landed = false;
  /** Heilahduksen lähtöpaikka, kesto (s) ja onko tämän syklin askel jo otettu. */
  private from = { x: 0, z: 0, yaw: 0 };
  /** Heilahduksen vaihe, josta matka lasketaan (yli 0, jos laskeutumispaikka vaihtui kesken askeleen). */
  private base = 0;
  /** Nilkan korkeus (m) askellukseen siirryttäessä: juoksun ilmassa ollut jalka laskeutuu siitä. */
  height = 0;
  /** Jalan nosto heilahduksen huipulla (m). */
  rise = 0.08;
  /** Laskeutumispaikka vartalon koordinaatistossa: lantio ennakoi sen. */
  land = { x: 0, z: 0 };
  duration = 0.25;
  taken = false;
  /** Väistön askel on otettu tai kesken. */
  dodging = false;
  /** Väistön vaihe, jossa jalka irtosi (alle 0 = ennen vuoroaan). */
  dodgeFrom = 0;
  /** Askel korjaa vain haaraa (ei kulje), tai takajalka vetäytyy syöksyn perään kantapää ylhäällä. */
  settling = false;
  drag = false;
  /** Laskeutumispaikka maailmassa; lukittuna se ei enää muutu, vaikka vartalon liike alkaa tai loppuu. */
  private aim = { x: 0, z: 0, yaw: 0 };
  private locked = false;
  /** Laskeutuvan jalan hidastuvuus (0 = tavallinen askel) ja jalan nopeus maailmassa (m/s). */
  private coast = 0;
  private vel = { x: 0, z: 0 };
  /** Jalka jäi pysähdyksessä hieman sivuun: haaraa ei korjata heti uudella askeleella. */
  loose = false;

  plant(x: number, z: number, yaw: number) {
    this.x = x; this.z = z; this.yaw = yaw;
    this.swing = null; this.up = 0; this.landed = false; this.taken = false; this.grounded = 9; this.base = 0; this.height = 0;
    this.locked = this.drag = this.settling = this.loose = false; this.coast = 0; this.vel.x = this.vel.z = 0;
  }
  lift(duration: number) {
    this.coast = 0;
    this.from.x = this.x; this.from.z = this.z; this.from.yaw = this.yaw;
    this.swing = 0; this.base = 0; this.duration = Math.max(0.05, duration); this.taken = true;
    this.settling = this.drag = this.locked = this.loose = false;
  }
  /** Liike alkaa kesken askeleen: melkein maassa oleva jalka laskeutuu paikkaansa, muuten matka jatkuu tästä. */
  carryOn() {
    if (this.swing === null || this.swing <= 0) return;
    if (this.swing > 0.6) { this.locked = true; return; }
    const left = (1 - this.swing) * this.duration;
    this.redirect(left);
  }
  /** Vartalo pysähtyi: loppuaskeleessa oleva jalka laskeutuu siihen, missä se on, jos se on riittävän lähellä kotipaikkaa. */
  landHere(x: number, z: number, reach: number, from = 0.5, coast = false) {
    const off = Math.hypot(this.x - x, this.z - z);
    if (this.swing === null || this.swing <= from || off > reach) return false;
    // Vauhti hiipuu muutamassa ruudussa: jalka liukuu ilmassa enintään landGlide metriä ja laskeutuu.
    const speed = Math.hypot(this.vel.x, this.vel.z), left = Math.max((1 - this.swing) * this.duration, COMBAT_STEP.landTime);
    const glide = coast ? Math.min(COMBAT_STEP.landGlide, speed * left / 2) : 0;
    this.from.x = this.x; this.from.z = this.z; this.from.yaw = this.yaw; this.base = this.swing;
    if (coast) this.duration = left / Math.max(0.02, 1 - this.swing);
    this.aim.x = this.x + (speed > 1e-6 ? this.vel.x / speed * glide : 0); this.aim.z = this.z + (speed > 1e-6 ? this.vel.z / speed * glide : 0);
    this.coast = glide > 1e-4 ? speed * left / glide : 0;
    this.loose = off < COMBAT_STEP.landDist;
    return this.locked = true;
  }
  /** Laskeutumispaikka ei enää muutu. */
  lock() { this.locked = true; }
  /** Laskeutumispaikka vaihtuu kesken heilahduksen: loppumatka lasketaan nykyisestä paikasta ilman hyppyä. */
  redirect(left: number) {
    if (this.swing === null) return;
    if (this.swing > 0.6) {
      // Lähellä maata oleva jalka nousee uudelleen, jottei se laahaa uuteen paikkaan.
      this.height = this.up * this.rise;
      this.lift(Math.max(left, COMBAT_STEP.stopTime));
      return;
    }
    this.from.x = this.x; this.from.z = this.z; this.from.yaw = this.yaw;
    this.base = this.swing;
    this.duration = left / Math.max(0.02, 1 - this.swing);
  }
  /** Vie heilahdusta eteenpäin kohti laskeutumispaikkaa. */
  advance(dt: number, tx: number, tz: number, tyaw: number) {
    this.landed = false;
    if (this.swing === null) { this.grounded += dt; this.vel.x = this.vel.z = 0; return; }
    const { x, z } = this;
    this.swingTo(Math.min(1, this.swing + dt / this.duration), tx, tz, tyaw);
    if (dt > 0) { this.vel.x = (this.x - x) / dt; this.vel.z = (this.z - z) / dt; }
  }
  /** Heilahduksen vaihe k suoraan (väistön käyrä). */
  swingTo(k: number, tx: number, tz: number, tyaw: number) {
    if (this.locked) { tx = this.aim.x; tz = this.aim.z; tyaw = this.aim.yaw; } else { this.aim.x = tx; this.aim.z = tz; this.aim.yaw = tyaw; }
    // Jalka on paikkansa yllä hieman ennen kosketusta, joten se laskeutuu eikä laahaa.
    const t = (k - this.base) / Math.max(0.01, 1 - this.base), e = this.coast ? 1 - Math.pow(1 - Math.min(1, t), this.coast) : smooth(t / 0.94);
    this.swing = k;
    this.x = this.from.x + (tx - this.from.x) * e;
    this.z = this.from.z + (tz - this.from.z) * e;
    this.yaw = this.from.yaw + wrap(tyaw - this.from.yaw) * e;
    this.up = Math.sin(Math.PI * Math.pow(k, 0.85));
    if (k >= 1) { this.swing = null; this.up = 0; this.height = 0; this.landed = true; this.grounded = 0; this.locked = this.drag = this.settling = false; }
  }
}

export class CombatStep {
  readonly front = new StepFoot();
  readonly rear = new StepFoot();
  phase = 0;
  moving = false;
  /** Liikkeelle lähtevä jalka: ensimmäinen askel on lyhyempi, jotta haara ei repeä. */
  private opening: StepFoot | null = null;
  private openReach = 1;
  /** Aika syöksystä (s): iskun jälkeinen pitkä askel laskeutuu eikä käänny ilmassa takaisin. */
  private sinceLunge = 9;
  private lunged = false;
  /** Aika radan iskun (pisto, sivallus) syöksystä (s); vain sen jälkeen jalka laskeutuu hiipuen. */
  private sinceTrack = 9;

  /** Jalat suoraan paikoilleen (hahmo syntyy tai siirtyy hypäten). */
  reset(px: number, pz: number, yaw: number, front: StepHome, rear: StepHome) {
    for (const [f, h] of [[this.front, front], [this.rear, rear]] as const) {
      const w = toWorld(h.x, h.z, px, pz, yaw);
      f.plant(w.x, w.z, yaw + h.yaw);
    }
    this.moving = false;
  }

  /**
   * Yksi päivitys. p = vartalon paikka, v = nopeus hahmon omassa koordinaatistossa, front ja rear = jalkojen
   * kotipaikat vartaloon nähden. lunge = etujalan syöksyaskeleen kesto (s) iskun alkaessa, muuten 0;
   * v on silloin syöksyn nopeus, ei askellusta. brace = takajalka ponnistaa paikallaan,
   * kunnes se jää näin kauas vartalosta (m), ja vetäytyy sitten lyhyesti perään; 0 = ei ponnistusta.
   */
  update(dt: number, px: number, pz: number, yaw: number, vx: number, vz: number, front: StepHome, rear: StepHome, lunge = 0, brace = 0) {
    const C = COMBAT_STEP;
    const speed = lunge > 0 ? 0 : Math.hypot(vx, vz);
    // Väistö voi päättyä ruudun ennen viimeistä askelta: jalka laskeutuu heti.
    for (const f of [this.front, this.rear]) if (f.dodging) { f.dodging = false; f.duration = 0.1; }
    const wasMoving = this.moving;
    this.sinceLunge = lunge > 0 ? 0 : this.sinceLunge + dt;
    // Syöksy katkesi kesken etujalan askeleen (torjunta, horjahdus): jalka laskeutuu siihen, mihin se ehti.
    const cutShort = this.lunged && lunge <= 0;
    this.lunged = lunge > 0 && brace > 0;
    this.sinceTrack = this.lunged ? 0 : this.sinceTrack + dt;
    this.moving = speed > (wasMoving ? C.stop : C.start);
    const narrow = this.moving ? 1 - C.fastShorten * smooth((speed - 0.5) / 1.3) : 1;
    const g = stepGait(speed, (front.z - rear.z) * narrow);
    const dx = speed > 1e-4 ? vx / speed : 0, dz = speed > 1e-4 ? vz / speed : 0;
    const side = this.moving ? dx * dx : 0;
    const F = this.front, R = this.rear;
    const homes: [StepFoot, StepHome, StepFoot, number][] = [[F, front, R, 0.5], [R, rear, F, 0]];

    if (this.moving && !wasMoving) {
      // Liikkeen puoleinen jalka lähtee ensin: eteen etujalka, taakse takajalka, sivulle ulompi jalka.
      const ahead = (front.x - rear.x) * dx + (front.z - rear.z) * dz;
      const first = ahead >= 0 ? 0.5 : 0;
      const jump = 0.35 * smooth(speed / 2.5);
      this.phase = mod1(g.duty + jump * (1 - g.duty) - first);
      F.taken = R.taken = false;
      this.opening = first ? F : R;
      this.openReach = 0.2 + 0.8 * smooth((speed - 1) / 2);
      // Juoksusta tultaessa jo ilmassa oleva jalka vie askeleensa loppuun, ja takimmainen niistä määrää vaiheen.
      const along = (f: StepFoot) => (f.x - px) * Math.sin(yaw) + (f.z - pz) * Math.cos(yaw);
      const flying = [F, R].filter((f) => f.swing !== null).sort((p, q) => (along(p) - along(q)) * (dz < 0 ? -1 : 1))[0];
      if (flying) {
        this.phase = mod1(g.duty - (flying === F ? 0.5 : 0));
        flying.taken = true;
        // Iskun jälkeen haaraansa palaava jalka ottaa vain lyhyen askeleen, jottei se harppaa vartalon alle.
        this.opening = flying.settling ? flying : F;
        this.openReach = 0.2;
      }
      F.carryOn(); R.carryOn();
    } else if ((wasMoving || cutShort) && !this.moving) {
      // Vartalo pysähtyi: ilmassa oleva jalka laskeutuu suoraan perusasentoonsa.
      for (const [f, h] of [[F, front], [R, rear]] as const) {
        const at = toWorld(h.x, h.z, px, pz, yaw);
        if (f.swing !== null && !f.landHere(at.x, at.z, C.landDist * (this.sinceLunge < 1 ? 2 : 1), cutShort ? 0.15 : 0.5, this.sinceTrack < 1)) f.redirect(Math.min(C.stopTime, Math.max(0.08, (1 - f.swing) * f.duration)));
      }
    } else if (this.moving) this.phase = mod1(this.phase + dt * g.freq);

    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    for (const [f, home, other, offset] of homes) {
      const ph = mod1(this.phase + offset);
      if (f.drag && brace <= 0) f.lock();
      const hx = home.x + Math.sign(home.x) * C.sideWiden * g.travel * side;
      const hz = home.z * (narrow - C.sideShorten * side);
      // Poikkeama kotipaikasta vartalon koordinaatistossa.
      const wx = f.x - px, wz = f.z - pz;
      const ex = wx * cos - wz * sin - hx, ez = wx * sin + wz * cos - hz;
      const off = Math.hypot(ex, ez);
      if (this.moving) {
        const left = (1 - ph) / g.freq;
        if (ph < g.duty) f.taken = false;
        if (f.swing === null) {
          const behind = -(ex * dx + ez * dz) - g.travel / 2;
          // Jalka nousee aina ennen kuin se jää ulottumattomiin.
          const late = -((ex + hx) * dx + (ez + hz) * dz) > C.reach || behind > C.hardOverreach || (behind > C.overreach && (other.swing === null || other.swing > 0.35));
          if (ph >= g.duty && !f.taken && f.grounded > 0.08 && ph < g.duty + (1 - g.duty) * 0.6) f.lift(left);
          else if (late) f.lift(Math.min(0.2, (1 - g.duty) / g.freq));
        } else if (ph >= g.duty) {
          // Aikaistettu askel venyy takaisin tahtiin vain vähitellen, tai laskeutumispaikka hyppäisi eteenpäin.
          f.duration = Math.max(0.14, Math.min(f.duration + (f.swing < 0.6 ? dt * 0.7 : 0), left / Math.max(0.02, 1 - f.swing)));
          f.taken = true;
        }
      } else if (f.swing === null && lunge <= 0) {
        // Paikallaan kauemmas jäänyt jalka astuu ensin, yksi kerrallaan.
        const turned = Math.abs(wrap(yaw + home.yaw - f.yaw)) / C.settleYaw;
        const need = Math.max(off / (f.loose ? C.landDist : C.settleDist), turned);
        if (need > 1 && (other.swing === null || other.swing > 0.7) && need >= this.need(other, other === F ? front : rear, px, pz, yaw)) { f.lift(C.settleTime); f.settling = true; }
      }
      if (lunge > 0 && f === F && f.swing !== null) f.duration = Math.min(f.duration, lunge / Math.max(0.05, 1 - f.swing));
      if (lunge > 0 && f.swing === null) {
        if (f === F && off > 0.05 && f.grounded > lunge) f.lift(lunge);
        // Syöksyssä takajalka jää ponnistamaan ja astuu perään vasta, kun se ei enää yllä.
        else if (f === R && brace > 0) {
          if (Math.hypot(wx, wz) > brace) { f.lift(C.dragTime); f.drag = true; }
        } else if (f === R && off > C.hardOverreach && (F.swing === null || F.swing > 0.7)) f.lift(0.16);
      }
      // Laskeutumispaikka: vartalo ehtii vielä edetä, ja jalka astuu puoli tukimatkaa kotipaikan edelle.
      const rest = f.swing === null ? 0 : (1 - f.swing) * f.duration;
      const reach = this.moving ? g.travel / 2 * (this.opening === f ? this.openReach : 1) : 0;
      const glide = this.moving || lunge > 0 ? rest : 0;
      const lx = hx + dx * reach + vx * glide;
      let lz = hz + dz * reach + vz * glide;
      if (this.moving && f.swing !== null) {
        // Laskeutumispaikka väistää toista jalkaa: takajalka ei ehdi etujalan ohi edes täydessä vauhdissa.
        const oz = (other.x - px) * sin + (other.z - pz) * cos;
        lz = f === R ? Math.min(lz, oz - C.minGap) : Math.max(lz, oz + C.minGap);
      }
      if (f.drag && brace > 0) lz = -brace * C.dragTo + vz * glide;
      f.land.x = hx + dx * reach; f.land.z = f.drag && brace > 0 ? -brace * C.dragTo : hz + dz * reach;
      f.advance(dt, px + lx * cos + lz * sin, pz - lx * sin + lz * cos, yaw + home.yaw);
      if (f.landed && this.opening === f) this.opening = null;
    }
  }

  /**
   * Väistö: johtava jalka astuu käyrän alkuosassa ja toinen loppuosassa suoraan loppupaikalleen. rest = vartalon
   * jäljellä oleva matka hahmon koordinaatistossa, lead ja trail = jalkojen vaiheet (alle 0 = ei vielä, 1 = maassa).
   * hold = kuinka kauas lonkastaan (hipX sivulla, m) maassa oleva jalka ylettyy: kauempana se irtoaa ennen vuoroaan.
   */
  dodge(dt: number, px: number, pz: number, yaw: number, restX: number, restZ: number, front: StepHome, rear: StepHome, frontLeads: boolean, lead: number, trail: number, hold = Infinity, hipX = 0) {
    this.moving = false;
    for (const [f, h, k] of [[this.front, front, frontLeads ? lead : trail], [this.rear, rear, frontLeads ? trail : lead]] as const) {
      const at0 = toLocal(f.x, f.z, px, pz, yaw);
      const far = Math.hypot(at0.x - Math.sign(h.x) * hipX, at0.z) > hold;
      if (k <= 0 && !f.dodging && !far) {
        // Kesken askeleen ollut jalka laskeutuu alleen, jottei se laahaa vartalon perässä.
        const { x, z } = f;
        f.advance(dt, x, z, yaw + h.yaw);
        f.x = x; f.z = z;
        continue;
      }
      if (!f.dodging) {
        // Kesken askeleen oleva jalka jatkaa korkeudeltaan, jottei se käy maassa välissä.
        if (f.swing !== null) f.height = f.up * f.rise;
        f.lift(1); f.dodging = true; f.dodgeFrom = Math.min(0, k);
      }
      const at = toWorld(h.x + restX, h.z + restZ, px, pz, yaw);
      if (f.swing !== null) f.swingTo(Math.min(1, (k - f.dodgeFrom) / (1 - f.dodgeFrom)), at.x, at.z, yaw + h.yaw);
    }
  }

  private need(f: StepFoot, home: StepHome, px: number, pz: number, yaw: number) {
    const w = toWorld(home.x, home.z, px, pz, yaw);
    return Math.max(Math.hypot(f.x - w.x, f.z - w.z) / (f.loose ? COMBAT_STEP.landDist : COMBAT_STEP.settleDist), Math.abs(wrap(yaw + home.yaw - f.yaw)) / COMBAT_STEP.settleYaw);
  }
}

/** Jalkaterän kallistus maassa: kantapään (< 0) tai päkiän (> 0) varassa. Nilkan siirtymä eteen ja ylös (m). */
export function footRoll(pitch: number, ankle: number, ball = 0.13, heel = 0.05) {
  const a = Math.abs(pitch), c = Math.cos(a), s = Math.sin(a);
  return pitch >= 0
    ? { z: ball * (1 - c) + ankle * s, y: ankle * (c - 1) + ball * s }
    : { z: heel * (c - 1) - ankle * s, y: ankle * (c - 1) + heel * s };
}

export function toLocal(x: number, z: number, px: number, pz: number, yaw: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw), wx = x - px, wz = z - pz;
  return { x: wx * c - wz * s, z: wx * s + wz * c };
}
export function toWorld(x: number, z: number, px: number, pz: number, yaw: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: px + x * c + z * s, z: pz - x * s + z * c };
}
const mod1 = (x: number) => ((x % 1) + 1) % 1;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
