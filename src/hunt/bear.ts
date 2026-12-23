// Karhu rotkolaakson lipan alla: puhdas käyttäytymismalli ilman Three.js- tai DOM-riippuvuuksia (kytkentä
// 3D-maailmaan engine/bear.ts). Karhu nukkuu pesässään, herää sankarin lähestyessä tai osumasta, ja taistelee
// kahdella tavalla: ryntää kuten villisika (varoitus, lähes suora rynnäkkö, osuma horjuttaa) tai nousee
// puolipystyyn ja lyö käpälällä. Lähellä se lyö nopean matalan iskun, joten kyljessä seisominen ei ole turvallista.
// Sankari voi paeta: karhu luovuttaa, kun sankari on pitkään kaukana tai polunsuulla, ja palaa pesälleen.
// Omistajan linjaus 2026-12-19 (docs/ROTKO_INTEGRATION.md).

import type { Sneaking } from "./senses";
export type BearState =
  | "sleep" | "wake" | "idle" | "approach" | "threat" | "charge" | "recover" | "swipe" | "swipeLow" | "flinch"
  | "return" | "dead";

export type PawKind = "high" | "low";

export const BEAR = {
  /** Elämä sankarin lähitaisteluiskuina: kevyt miekanisku 1, raskas 1,5, keihäs 1,25 (meleeBoarDamage). */
  maxHp: 12,
  /** Nuoli tekee vähemmän kuin miekanisku: täysi jännitys 0,6. */
  arrowFactor: 0.6,
  /** Törmäysympyrä ja osumapallot rungon suuntaisesti (along = eteenpäin päästä, m). */
  radius: 0.7,
  hitSpheres: [{ along: 0.78, y: 0.82, r: 0.42 }, { along: 0.25, y: 0.8, r: 0.52 }, { along: -0.4, y: 0.72, r: 0.5 }] as const,
  /** Herääminen: sankari näin lähellä pesää (m), hiipien puolet. */
  wakeRange: 12,
  wakeRangeSneak: 6,
  /** Kuulo: nuolen tai muun äänen osuma näin monen äänekkyysyksikön päässä herättää (villisika 1,2). */
  hearing: 1.2,
  /** Nousu makuulta (s). */
  wakeTime: 2.4,
  /** Rynnäkkö sankarin etäisyydellä (m) ja rynnäköiden väli (s). */
  chargeMin: 5,
  chargeMax: 24,
  chargeCooldown: [3.5, 6.5] as const,
  /** Varoitus: pää alas ja murina (s); suuttuneena lyhyempi. */
  threatTime: 0.85,
  threatTimeAngry: 0.6,
  chargeSpeed: 9.5,
  /** Kääntyminen rynnäkössä (rad/s): viime hetken sivuaskel vie ohi. */
  chargeTurn: 1.3,
  chargeMaxTime: 2.6,
  overshoot: 3,
  /** Rynnäkön osuma: etäisyys (m) ja kulma rungon suunnasta (rad). Vahinko ennen panssaria. */
  contactRange: 1.6,
  contactArc: 0.85,
  chargeDamage: 30,
  /** Keihään vastaanotto (omistaja 2026-12-20: keihäs on karhuase): torjunta-asennossa karhuun päin pidetty
   *  keihäs ottaa rynnäkön vastaan kärjellään tällä etäisyydellä (m). Karhu keihästää itsensä: iso vahinko
   *  ja pitkä pökerrys, sankari vain työntyy taaksepäin. */
  braceRange: 2.8,
  braceDamage: 5,
  recoverTime: 1.4,
  /** Kiveen tai seinään päättynyt rynnäkkö: karhu on pökerryksissä pidempään. */
  rammedTime: 2.2,
  /** Lähestyminen ja kävely (m/s), kääntyminen (rad/s). */
  approachSpeed: 3.4,
  walkSpeed: 0.9,
  turnRate: 3.2,
  /** Puolipysty käpälälyönti: ulottuvuus, kulma, valmistelu ennen osumaa ja koko liikkeen kesto (s). */
  swipeRange: 2.6,
  swipeArc: 1.0,
  swipeWindup: 0.5,
  swipeTime: 1.5,
  swipeDamage: 24,
  /** Nopea matala lyönti lähelle ja sivuun. */
  lowRange: 2.15,
  lowArc: 1.35,
  lowWindup: 0.38,
  lowTime: 1.1,
  lowDamage: 14,
  /** Tauko iskujen välissä (s). */
  pause: [0.6, 1.3] as const,
  /** Raskas isku tai keihäs horjuttaa hetkeksi (ei rynnäkössä eikä lyönnin aikana). */
  flinchTime: 0.55,
  /** Luovutus: sankari yli näin kaukana (m) näin kauan (s), tai polunsuun eteläpuolella. */
  leash: 30,
  giveUpTime: 4,
  /** Pesä: paluun päätepiste ja makuulle asettuminen. */
  homeRadius: 1.2,
};

export interface Bear {
  x: number;
  z: number;
  yaw: number;
  state: BearState;
  stateTime: number;
  hp: number;
  speed: number;
  home: { x: number; z: number; yaw: number };
  /** Rynnäkön suunta ja tila. */
  chargeHit: boolean;
  passed: boolean;
  chargeReadyAt: number;
  /** Seuraavan toiminnan aika idle-tilassa. */
  pauseLeft: number;
  /** Lyönnin laji ja onko osuma jo ratkaistu. */
  paw: PawKind;
  pawResolved: boolean;
  angry: boolean;
  /** Kauanko sankari on ollut kaukana (s). */
  farTime: number;
  /** Kulunut aika (s) rynnäkköjen ajoitukseen. */
  clock: number;
}

export interface BearEnv {
  rng: () => number;
  move(x: number, z: number, dx: number, dz: number, radius: number): { x: number; z: number };
  /** Sankari tämän z:n eteläpuolella (polunsuulla) = pako onnistui. */
  escapeZ: number;
}

export interface BearHero {
  x: number; z: number; alive: boolean; hittable: boolean; sneaking?: Sneaking;
  /** Keihäs torjunta-asennossa karhuun päin (engine/bear.ts). */
  braced?: boolean;
}
/** Ääni kohtauksessa, esim. ohi mennyt nuoli (archery.impactLoudness). */
export interface BearSound { x: number; z: number; loudness: number }

export type BearEvent =
  | { kind: "woke" }
  | { kind: "threat" }
  | { kind: "charge" }
  | { kind: "contact"; dirX: number; dirZ: number }
  | { kind: "rammed" }
  | { kind: "impaled"; dead: boolean; dirX: number; dirZ: number }
  | { kind: "pawStart"; paw: PawKind }
  | { kind: "paw"; paw: PawKind; dirX: number; dirZ: number }
  | { kind: "whiff"; paw: PawKind }
  | { kind: "giveUp" }
  | { kind: "home" };

export function spawnBear(home: { x: number; z: number; yaw: number }): Bear {
  return {
    x: home.x, z: home.z, yaw: home.yaw, state: "sleep", stateTime: 0, hp: BEAR.maxHp, speed: 0, home,
    chargeHit: false, passed: false, chargeReadyAt: 0, pauseLeft: 0, paw: "high", pawResolved: false, angry: false,
    farTime: 0, clock: 0,
  };
}

function enter(b: Bear, state: BearState) {
  b.state = state;
  b.stateTime = 0;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function turnToward(b: Bear, x: number, z: number, rate: number, dt: number) {
  const want = Math.atan2(x - b.x, z - b.z);
  const d = wrap(want - b.yaw);
  b.yaw = wrap(b.yaw + Math.max(-rate * dt, Math.min(rate * dt, d)));
  return Math.abs(wrap(want - b.yaw));
}

function step(b: Bear, env: BearEnv, speed: number, dt: number): number {
  const dx = Math.sin(b.yaw) * speed * dt, dz = Math.cos(b.yaw) * speed * dt;
  const m = env.move(b.x, b.z, dx, dz, BEAR.radius);
  const moved = Math.hypot(m.x - b.x, m.z - b.z);
  b.x = m.x;
  b.z = m.z;
  b.speed = dt > 0 ? moved / dt : 0;
  return moved;
}

/** Onko karhu vaarallinen (hereillä ja taistelemassa): sankarin ase pysyy esillä. */
export function bearDangerous(b: Bear): boolean {
  return b.state !== "sleep" && b.state !== "dead" && b.state !== "return";
}

/** Osumapallot maailmassa (nuolet ja sankarin isku). */
export function bearHitSpheres(b: Bear, ground: number): { x: number; y: number; z: number; r: number }[] {
  const sx = Math.sin(b.yaw), sz = Math.cos(b.yaw);
  // Makaava karhu on matala ja leveä (kyljellään): pallot alempana ja vähän isompina, jotta kaukaa ja
  // ylhäältä tähdätty nuoli ei mene maahan karhun eteen.
  const lying = b.state === "sleep" || b.state === "dead";
  const low = lying ? 0.5 : 1, grow = lying ? 1.25 : 1;
  return BEAR.hitSpheres.map((s) => ({ x: b.x + sx * s.along, y: ground + s.y * low, z: b.z + sz * s.along, r: s.r * grow }));
}

/**
 * Vahinko karhulle. Palauttaa "dead", "hurt" tai "none". `heavy` (raskas isku, keihäs, täysi nuoli) voi horjuttaa
 * levossa tai lähestyessä olevaa karhua; kevyt isku ei horjuta. Osuma herättää ja suututtaa.
 */
export function damageBear(b: Bear, amount: number, heavy: boolean): "dead" | "hurt" | "none" {
  if (b.state === "dead" || amount <= 0) return "none";
  b.hp -= amount;
  b.angry = true;
  if (b.hp <= 0) {
    b.hp = 0;
    enter(b, "dead");
    b.speed = 0;
    return "dead";
  }
  if (b.state === "sleep") enter(b, "wake");
  else if (b.state === "return") { enter(b, "idle"); b.pauseLeft = 0.2; }
  // Pökerryksessä (keihäs, törmäys) karhu ei horjahda: horjahdus lyhentäisi pökerrystä, ja ohje käskee pistämään.
  else if (heavy && (b.state === "idle" || b.state === "approach"
    || (b.state === "recover" && b.pauseLeft - b.stateTime <= BEAR.flinchTime))) enter(b, "flinch");
  return "hurt";
}

function startCharge(b: Bear, hero: BearHero, events: BearEvent[]) {
  b.yaw = Math.atan2(hero.x - b.x, hero.z - b.z);
  b.chargeHit = false;
  b.passed = false;
  enter(b, "charge");
  events.push({ kind: "charge" });
}

function readyCharge(b: Bear, env: BearEnv) {
  const [a, c] = BEAR.chargeCooldown;
  b.chargeReadyAt = b.clock + a + env.rng() * (c - a);
}

/** Yksi päivitysaskel. Palauttaa tapahtumat, jotka 3D-kerros näyttää ja joiden vahingon se laskee. */
export function updateBear(b: Bear, dt: number, hero: BearHero, env: BearEnv, sounds: readonly BearSound[] = []): BearEvent[] {
  const events: BearEvent[] = [];
  if (b.state === "dead") return events;
  b.clock += dt;
  b.stateTime += dt;
  const dx = hero.x - b.x, dz = hero.z - b.z;
  const dist = Math.hypot(dx, dz);
  const facing = Math.abs(wrap(Math.atan2(dx, dz) - b.yaw));
  b.speed = 0;

  // Pako: sankari polunsuulla tai pitkään kaukana. Karhu palaa pesälle.
  if (bearDangerous(b) && b.state !== "charge") {
    b.farTime = dist > BEAR.leash || !hero.alive ? b.farTime + dt : 0;
    if (b.farTime > BEAR.giveUpTime || hero.z > env.escapeZ) {
      b.farTime = 0;
      enter(b, "return");
      events.push({ kind: "giveUp" });
      return events;
    }
  }

  switch (b.state) {
    case "sleep": {
      const range = hero.sneaking ? BEAR.wakeRangeSneak : BEAR.wakeRange;
      const heard = sounds.some((n) => Math.hypot(n.x - b.x, n.z - b.z) <= n.loudness * BEAR.hearing);
      if (heard || (hero.alive && dist < range && hero.z < env.escapeZ)) { enter(b, "wake"); events.push({ kind: "woke" }); }
      break;
    }
    case "wake":
      turnToward(b, hero.x, hero.z, 0.8, dt);
      if (b.stateTime >= BEAR.wakeTime) {
        readyCharge(b, env);
        b.chargeReadyAt = b.clock;            // ensimmäinen rynnäkkö heti, jos sankari on kaukana
        enter(b, "idle");
        b.pauseLeft = 0;
      }
      break;
    case "idle":
    case "approach": {
      if (!hero.alive) { turnToward(b, hero.x, hero.z, BEAR.turnRate * 0.5, dt); break; }
      b.pauseLeft -= dt;
      const off = turnToward(b, hero.x, hero.z, BEAR.turnRate, dt);
      if (b.pauseLeft > 0) break;
      if (dist >= BEAR.chargeMin && dist <= BEAR.chargeMax && b.clock >= b.chargeReadyAt && off < 0.6) {
        enter(b, "threat");
        events.push({ kind: "threat" });
        break;
      }
      // Edessä oleva saa yleensä puolipystyn käpälälyönnin; sivulle ja kylkeen karhu lyö nopean matalan iskun.
      if (dist < BEAR.swipeRange - 0.25 && off < 0.45) {
        b.paw = env.rng() < 0.4 ? "low" : "high";
      } else if (dist < BEAR.lowRange - 0.2 && off < BEAR.lowArc) {
        b.paw = "low";
      } else {
        if (b.state !== "approach") enter(b, "approach");
        if (off < 1.2) step(b, env, dist > 8 ? BEAR.approachSpeed : BEAR.approachSpeed * 0.7, dt);
        break;
      }
      b.pawResolved = false;
      enter(b, b.paw === "low" ? "swipeLow" : "swipe");
      events.push({ kind: "pawStart", paw: b.paw });
      break;
    }
    case "threat":
      turnToward(b, hero.x, hero.z, BEAR.turnRate, dt);
      if (b.stateTime >= (b.angry ? BEAR.threatTimeAngry : BEAR.threatTime)) startCharge(b, hero, events);
      break;
    case "charge": {
      if (!b.passed) {
        turnToward(b, hero.x, hero.z, BEAR.chargeTurn, dt);
        // Ohitettu: sankari jäi karhun taakse (sivuaskel).
        if (facing > Math.PI / 2 && dist < 4) b.passed = true;
      }
      // Keihään kärki on sankarin edessä: vastaanotto ratkeaa ennen rynnäkön osumaa.
      if (!b.chargeHit && hero.braced && hero.alive && dist < BEAR.braceRange && facing < BEAR.contactArc) {
        b.chargeHit = true;
        b.hp = Math.max(0, b.hp - BEAR.braceDamage);
        b.angry = true;
        const dead = b.hp <= 0;
        events.push({ kind: "impaled", dead, dirX: Math.sin(b.yaw), dirZ: Math.cos(b.yaw) });
        if (dead) { enter(b, "dead"); b.speed = 0; return events; }
        enter(b, "recover");
        b.pauseLeft = BEAR.rammedTime;
        readyCharge(b, env);
        break;
      }
      const want = BEAR.chargeSpeed * dt;
      const moved = step(b, env, BEAR.chargeSpeed, dt);
      if (!b.chargeHit && hero.hittable && dist < BEAR.contactRange && facing < BEAR.contactArc) {
        b.chargeHit = true;
        events.push({ kind: "contact", dirX: Math.sin(b.yaw), dirZ: Math.cos(b.yaw) });
      }
      // Kiveen tai seinään päättynyt rynnäkkö (sankarin kohdalla pysähtyminen ei ole törmäys).
      if (moved < want * 0.3 && b.stateTime > 0.25 && dist > 2.2) {
        enter(b, "recover");
        b.pauseLeft = BEAR.rammedTime;
        events.push({ kind: "rammed" });
        readyCharge(b, env);
        break;
      }
      const done = b.chargeHit || (b.passed && dist > BEAR.overshoot) || b.stateTime > BEAR.chargeMaxTime;
      if (done) {
        enter(b, "recover");
        b.pauseLeft = BEAR.recoverTime;
        b.angry = true;
        readyCharge(b, env);
      }
      break;
    }
    case "recover":
      if (b.stateTime < 0.35) step(b, env, BEAR.chargeSpeed * (1 - b.stateTime / 0.35) * 0.5, dt);
      if (b.stateTime >= b.pauseLeft) { enter(b, "idle"); b.pauseLeft = 0.2; }
      break;
    case "swipe":
    case "swipeLow": {
      const low = b.state === "swipeLow";
      const windup = low ? BEAR.lowWindup : BEAR.swipeWindup;
      if (b.stateTime < windup) turnToward(b, hero.x, hero.z, BEAR.turnRate * (low ? 1.4 : 0.9), dt);
      if (!b.pawResolved && b.stateTime >= windup) {
        b.pawResolved = true;
        const reach = low ? BEAR.lowRange : BEAR.swipeRange, arc = low ? BEAR.lowArc : BEAR.swipeArc;
        const paw: PawKind = low ? "low" : "high";
        if (hero.hittable && dist < reach && facing < arc) events.push({ kind: "paw", paw, dirX: Math.sin(b.yaw), dirZ: Math.cos(b.yaw) });
        else events.push({ kind: "whiff", paw });
      }
      if (b.stateTime >= (low ? BEAR.lowTime : BEAR.swipeTime)) {
        enter(b, "idle");
        const [a, c] = BEAR.pause;
        b.pauseLeft = a + env.rng() * (c - a);
      }
      break;
    }
    case "flinch":
      if (b.stateTime >= BEAR.flinchTime) { enter(b, "idle"); b.pauseLeft = 0.25; }
      break;
    case "return": {
      const hd = Math.hypot(b.home.x - b.x, b.home.z - b.z);
      if (hero.alive && dist < BEAR.wakeRange * 0.6 && hero.z < env.escapeZ) { enter(b, "idle"); b.pauseLeft = 0.3; break; }
      if (hd < BEAR.homeRadius) {
        b.yaw = wrap(b.yaw + wrap(b.home.yaw - b.yaw) * Math.min(1, dt * 2));
        if (Math.abs(wrap(b.home.yaw - b.yaw)) < 0.1) { enter(b, "sleep"); events.push({ kind: "home" }); }
        break;
      }
      const off = turnToward(b, b.home.x, b.home.z, BEAR.turnRate * 0.6, dt);
      if (off < 0.8) step(b, env, hd > 10 ? BEAR.approachSpeed * 0.6 : BEAR.walkSpeed, dt);
      break;
    }
  }
  return events;
}
