// Hirvilauma: arka riistaeläin ilman Three.js- tai DOM-riippuvuuksia. Lauma (1–3 lehmää ja 0–1 sarvipää)
// syö vesakosta ja siirtyy kotipaikkansa lähellä. Se huomaa sankarin kaukaa, jos maasto ei peitä,
// jää yleensä hetkeksi ihmettelemään (silloin voi vielä edetä lähemmäs) ja lähtee sitten koko laumana
// pakoon. Liian lähelle tultaessa, äänestä tai osumasta pako alkaa heti. Pako rauhoittuu ravista
// kävelyksi, ja lauma asettuu syömään uuteen paikkaan. Osuman saanut vuotaa verta (jälki). Kaatuu 3–5
// nuolella (arvotaan hirvikohtaisesti; osumakohtaa ei vielä painoteta). Omistajan päätökset 2026-12-03.

import type { FoodId, ItemId } from "../map/campaign";

export type MooseSex = "cow" | "bull";
/**
 * browse = syö pensaasta, look = katselee rauhassa ympärilleen, walk = siirtyy uudelle pensaalle,
 * wary = lauma on huomannut sankarin ja tuijottaa, flee = pakoravi, settle = pako hiipuu kävelyksi.
 */
export type MooseState = "browse" | "look" | "walk" | "wary" | "flee" | "settle" | "dead";
export type HerdMode = "calm" | "wary" | "flee";

export const MOOSE = {
  nameKey: { cow: "hunt.species.mooseCow", bull: "hunt.species.mooseBull" } as const,
  meat: { itemId: "moose_meat" as FoodId, cow: [6, 9] as const, bull: [8, 12] as const },
  /** Liikkeen törmäysympyrä (m). */
  radius: 0.75,
  /** Kaatumiseen tarvittavat osumat (arvotaan väliltä). */
  arrowsToKill: [3, 5] as const,
  /** Näkö (m): huomaa sankarin kaukaa, jos maasto ei peitä. */
  sight: 50,
  /** Lähempänä (m) lauma ei enää ihmettele vaan pakenee heti. */
  flushDistance: 22,
  /** Kuulo: ääni kuuluu, kun etäisyys <= äänen kantama × tämä. */
  hearing: 1.6,
  /** Todennäköisyys jäädä ihmettelemään; jo kerran paennut lauma on arempi. */
  wonderChance: 0.8,
  spookedWonderChance: 0.35,
  /** Ihmettelyn kesto (s) ja jähmettyminen ilman ihmettelyä (s). */
  wonderTime: [3, 7] as const,
  startleTime: 0.5,
  walkSpeed: { cow: 1.33, bull: 1.45 } as const,
  /** Pakoravi (m/s): lauma kulkee hitaimman tahdissa. */
  trotSpeed: { cow: 5.06, bull: 5.5 } as const,
  /** Kiihtyvyys (m/s²): paikaltaan lähtevä hirvi ei ponnista heti täyteen raviin. */
  accel: 3.5,
  /** Pako kestää vähintään (s), jatkuu kunnes uhka on näin kaukana (m), mutta enintään (s). */
  fleeTime: [10, 16] as const,
  safeDistance: 70,
  fleeMaxTime: 26,
  /** Siksak pakosuunnassa (rad) ja vaihtoväli (s): iso eläin kääntyy loivasti. */
  zigAngle: 0.25,
  zigEvery: [1.5, 3.2] as const,
  /** Pakoravin jälkeinen kävely (s) ennen syömistä. */
  settleTime: [4, 7] as const,
  browseTime: [6, 14] as const,
  lookTime: [2.5, 5] as const,
  lookChance: 0.3,
  /** Lauma pysyy kotipaikkansa ympärillä tällä säteellä (m). */
  herdRadius: 14,
  /** Pensaan keskeltä näin kauas jäädään seisomaan (m): turpa ylettyy oksiin. */
  browseReach: 1.3,
  /**
   * Verijälki: tippojen väli (m) arvotaan väliltä, seisova tiputtaa näin monen sekunnin välein. Harva ja
   * epätasainen jälki (omistajan pelitesti 2026-12-04): seuraavaa tippaa saa etsiä.
   */
  bloodGap: [3.5, 7.5] as const,
  bloodIdleEvery: 6,
  /** Nahan todennäköisyys ruhosta; sarvipäästä saa aina sarvet (omistajan päätös 2026-12-04). */
  hideChance: 0.7,
};

export interface Moose {
  id: string;
  sex: MooseSex;
  x: number;
  z: number;
  /** Suunta, johon hirvi katsoo (0 = +z). */
  yaw: number;
  state: MooseState;
  stateTime: number;
  timer: number;
  target: { x: number; z: number } | null;
  /** Pensas, jota kohti hirvi on menossa tai josta se syö. */
  shrub: { x: number; z: number } | null;
  speed: number;
  /** Saadut osumat ja kaatumiseen tarvittavat. */
  hits: number;
  arrowsToKill: number;
  /** Ruhossa jäljellä olevat lihapalat, sarvet (sarvipää) ja nahka; arvotaan kaadossa. */
  meat: number;
  antlers: number;
  hide: number;
  /** Oma poikkeama laumen pakosuunnasta (rad) ja hetkellinen väistökulma esteen takia. */
  fleeBias: number;
  detour: number;
  detourTime: number;
  bloodAcc: number;
  /** Seuraavan veritipan etäisyys (m) tai seisovan aika (s) suhteessa bloodAcc-kertymään. */
  bloodGap: number;
}

export interface MooseHerd {
  members: Moose[];
  mode: HerdMode;
  modeTime: number;
  timer: number;
  home: { x: number; z: number };
  /** Mistä lauma pakenee tai mitä se tuijottaa. */
  threat: { x: number; z: number } | null;
  heading: number;
  zig: number;
  zigTimer: number;
  /** Kuinka monesti lauma on paennut (arkuus). */
  spooked: number;
}

export interface MooseEnv {
  rng(): number;
  move(x: number, z: number, dx: number, dz: number, radius: number): { x: number; z: number };
  /** Näkyykö sankari hirven silmistä: maasto (harju) voi peittää. */
  sees(x: number, z: number, hx: number, hz: number): boolean;
  /** Syötävät pensaat (vesakko) säteellä pisteestä. */
  browse(x: number, z: number, radius: number): readonly { x: number; z: number }[];
}

export interface MooseHero { x: number; z: number; alive: boolean }
export interface MooseSound { x: number; z: number; loudness: number }

export type MooseEvent =
  | { kind: "noticed"; id: string }
  | { kind: "flee"; reason: "wonder" | "near" | "sound" | "hit" | "startle" }
  | { kind: "calm" }
  | { kind: "blood"; x: number; z: number };

const between = (rng: () => number, [a, b]: readonly [number, number]) => a + (b - a) * rng();
const intIn = (rng: () => number, [a, b]: readonly [number, number]) => a + Math.min(b - a, Math.floor(rng() * (b - a + 1)));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const alive = (m: Moose) => m.state !== "dead";

function setState(m: Moose, state: MooseState, timer = 0) {
  m.state = state;
  m.stateTime = 0;
  m.timer = timer;
}

export function spawnMoose(id: string, sex: MooseSex, x: number, z: number, yaw: number, rng: () => number): Moose {
  return {
    id, sex, x, z, yaw, state: "browse", stateTime: 0, timer: between(rng, MOOSE.browseTime) * rng(),
    target: null, shrub: null, speed: 0, hits: 0, arrowsToKill: intIn(rng, MOOSE.arrowsToKill), meat: 0, antlers: 0, hide: 0,
    fleeBias: (rng() - 0.5) * 0.3, detour: 0, detourTime: 0, bloodAcc: 0, bloodGap: MOOSE.bloodGap[0],
  };
}

/** Lauman koko: 1–3 lehmää ja 0–1 sarvipää (omistajan päätös 2026-12-03). */
export function herdMakeup(rng: () => number): MooseSex[] {
  const cows = 1 + Math.floor(rng() * 3);
  const bull = rng() < 0.5;
  return [...Array<MooseSex>(cows).fill("cow"), ...(bull ? ["bull" as const] : [])];
}

export function spawnHerd(prefix: string, center: { x: number; z: number }, rng: () => number, sexes = herdMakeup(rng)): MooseHerd {
  const members = sexes.map((sex, i) => {
    const a = rng() * Math.PI * 2, d = i === 0 ? 0 : 4 + rng() * 6;
    return spawnMoose(`${prefix}-${i + 1}`, sex, center.x + Math.sin(a) * d, center.z + Math.cos(a) * d, rng() * Math.PI * 2, rng);
  });
  return { members, mode: "calm", modeTime: 0, timer: 0, home: { ...center }, threat: null, heading: 0, zig: 0, zigTimer: 0, spooked: 0 };
}

export function herdCenter(h: MooseHerd): { x: number; z: number } {
  const live = h.members.filter(alive);
  const list = live.length ? live : h.members;
  let x = 0, z = 0;
  for (const m of list) { x += m.x; z += m.z; }
  return { x: x / list.length, z: z / list.length };
}

/** Haavoittunut ja elossa: jättää verijäljen. */
export function mooseWounded(m: Moose): boolean { return m.hits > 0 && alive(m); }

/** Lauma lähtee pakoon (kaikki elävät jäsenet). */
function startFlee(h: MooseHerd, threat: { x: number; z: number }, rng: () => number, events: MooseEvent[], reason: Extract<MooseEvent, { kind: "flee" }>["reason"]) {
  h.threat = { ...threat };
  if (h.mode === "flee") return;
  h.mode = "flee";
  h.modeTime = 0;
  h.timer = between(rng, MOOSE.fleeTime);
  const c = herdCenter(h);
  h.heading = Math.atan2(c.x - threat.x, c.z - threat.z);
  h.zig = (rng() - 0.5) * 2 * MOOSE.zigAngle;
  h.zigTimer = between(rng, MOOSE.zigEvery);
  h.spooked++;
  for (const m of h.members) if (alive(m)) { m.target = null; m.shrub = null; m.detour = 0; setState(m, "flee"); }
  events.push({ kind: "flee", reason });
}

/**
 * Nuoli osui hirveen (ruho tai pää). Palauttaa "dead" tai "hurt". Lauma pakenee ampujasta poispäin.
 * Osumakohtaa ei painoteta: jokainen osuma on yksi kohti arvottua 3–5:tä.
 */
export function hitMoose(h: MooseHerd, m: Moose, from: { x: number; z: number }, rng: () => number = Math.random): { result: "dead" | "hurt" | "none"; events: MooseEvent[] } {
  const events: MooseEvent[] = [];
  if (!alive(m)) return { result: "none", events };
  m.hits++;
  events.push({ kind: "blood", x: m.x, z: m.z });
  if (m.hits >= m.arrowsToKill) {
    setState(m, "dead");
    m.speed = 0;
    m.target = null;
    m.meat = intIn(rng, MOOSE.meat[m.sex]);
    m.antlers = m.sex === "bull" ? 1 : 0;
    m.hide = rng() < MOOSE.hideChance ? 1 : 0;
  }
  startFlee(h, from, rng, events, "hit");
  return { result: m.state === "dead" ? "dead" : "hurt", events };
}

/** Kuinka monta lihapalaa ruhosta otetaan, kun inventaarioon mahtuu `fits(n)`: suurin mahtuva. */
export function mooseMeatToTake(m: Moose, fits: (n: number) => boolean): number {
  for (let n = m.meat; n > 0; n--) if (fits(n)) return n;
  return 0;
}

/** Onko ruhossa vielä jotain otettavaa (liha, sarvet tai nahka). */
export function mooseCarcassEmpty(m: Moose): boolean { return m.meat <= 0 && m.antlers <= 0 && m.hide <= 0; }

/**
 * Ruhon otto yhdellä eleellä: lihaa niin monta kuin mahtuu, sitten sarvet ja nahka, jos ne mahtuvat.
 * Mahtumaton jää ruhoon seuraavaa kertaa varten. Palauttaa uuden inventaarion ja otetut, tai null, jos
 * mitään ei mahdu. Ei muuta hirveä: kutsuja vähentää otetut vasta onnistuneen tallennuksen jälkeen.
 */
export function takeMooseCarcass<I>(
  m: Moose, inventory: I, add: (inventory: I, itemId: ItemId, n: number) => I | null,
): { inventory: I; taken: { itemId: ItemId; count: number }[] } | null {
  let inv = inventory;
  const taken: { itemId: ItemId; count: number }[] = [];
  for (let n = m.meat; n > 0; n--) {
    const next = add(inv, MOOSE.meat.itemId, n);
    if (next) { inv = next; taken.push({ itemId: MOOSE.meat.itemId, count: n }); break; }
  }
  for (const [itemId, count] of [["moose_antlers", m.antlers], ["moose_hide", m.hide]] as const) {
    if (count <= 0) continue;
    const next = add(inv, itemId, count);
    if (next) { inv = next; taken.push({ itemId, count }); }
  }
  return taken.length ? { inventory: inv, taken } : null;
}

/** Uusi pensas syötäväksi kotipaikan läheltä, mieluiten sellainen, jota toinen jäsen ei jo syö. */
function pickShrub(h: MooseHerd, m: Moose, env: MooseEnv): { x: number; z: number } | null {
  const spots = env.browse(h.home.x, h.home.z, MOOSE.herdRadius)
    .filter((s) => Math.hypot(s.x - h.home.x, s.z - h.home.z) <= MOOSE.herdRadius);
  const taken = h.members.filter((o) => o !== m && o.shrub).map((o) => o.shrub!);
  const free = spots.filter((s) => !taken.some((t) => Math.hypot(t.x - s.x, t.z - s.z) < 2));
  const list = free.length ? free : spots;
  if (!list.length) return null;
  return list[Math.floor(env.rng() * list.length)];
}

function goBrowse(h: MooseHerd, m: Moose, env: MooseEnv) {
  const shrub = pickShrub(h, m, env);
  if (shrub) {
    const a = Math.atan2(m.x - shrub.x, m.z - shrub.z) + (env.rng() - 0.5) * 1.2;
    m.shrub = shrub;
    m.target = { x: shrub.x + Math.sin(a) * MOOSE.browseReach, z: shrub.z + Math.cos(a) * MOOSE.browseReach };
  } else {
    const a = env.rng() * Math.PI * 2, d = env.rng() * MOOSE.herdRadius;
    m.shrub = null;
    m.target = { x: h.home.x + Math.sin(a) * d, z: h.home.z + Math.cos(a) * d };
  }
  setState(m, "walk", 30);
}

/** Liike kohti suuntaa kiihtyvyydellä; palauttaa kuljetun matkan. Este edessä: väistökulma hetkeksi. */
function stride(m: Moose, heading: number, want: number, dt: number, env: MooseEnv): number {
  m.speed += Math.max(-MOOSE.accel * 2 * dt, Math.min(MOOSE.accel * dt, want - m.speed));
  const dir = heading + m.detour;
  const step = m.speed * dt;
  const moved = env.move(m.x, m.z, Math.sin(dir) * step, Math.cos(dir) * step, MOOSE.radius);
  const d = Math.hypot(moved.x - m.x, moved.z - m.z);
  if (dt > 0 && step > 0.01 && d < step * 0.3) {
    m.detour = (Math.PI / 2) * (env.rng() < 0.5 ? 1 : -1);
    m.detourTime = 0.8;
  }
  m.x = moved.x;
  m.z = moved.z;
  m.yaw = dir;
  return d;
}

/**
 * Yksi päivitysaskel koko laumalle. Sankari on null, jos häntä ei ole (testit). Äänet ovat tämän
 * ruudun äänet (nuolen isku).
 */
export function updateHerd(h: MooseHerd, dt: number, hero: MooseHero | null, sounds: readonly MooseSound[], env: MooseEnv): MooseEvent[] {
  const events: MooseEvent[] = [];
  const live = h.members.filter(alive);
  if (!live.length) return events;
  h.modeTime += dt;

  // Äänet: kuultu isku lähellä säikäyttää koko lauman pakoon.
  if (h.mode !== "flee") {
    for (const s of sounds) {
      if (live.some((m) => Math.hypot(s.x - m.x, s.z - m.z) <= s.loudness * MOOSE.hearing)) {
        startFlee(h, hero && hero.alive ? hero : s, env.rng, events, "sound");
        break;
      }
    }
  }
  // Näkö: lähin jäsen, joka näkee sankarin.
  if (hero && hero.alive && h.mode !== "flee") {
    let nearest = Infinity, seen = false;
    for (const m of live) {
      const d = Math.hypot(hero.x - m.x, hero.z - m.z);
      if (d > MOOSE.sight || !env.sees(m.x, m.z, hero.x, hero.z)) continue;
      seen = true;
      nearest = Math.min(nearest, d);
    }
    if (seen && nearest < MOOSE.flushDistance) startFlee(h, hero, env.rng, events, "near");
    else if (seen && h.mode === "calm") {
      h.mode = "wary";
      h.modeTime = 0;
      h.threat = { x: hero.x, z: hero.z };
      const chance = h.spooked > 0 ? MOOSE.spookedWonderChance : MOOSE.wonderChance;
      h.timer = env.rng() < chance ? between(env.rng, MOOSE.wonderTime) : MOOSE.startleTime;
      for (const m of live) { m.target = null; setState(m, "wary"); }
      events.push({ kind: "noticed", id: live[0].id });
    }
    if (h.mode === "wary" && seen) h.threat = { x: hero.x, z: hero.z };
  }
  if (h.mode === "wary" && h.modeTime >= h.timer) startFlee(h, h.threat ?? herdCenter(h), env.rng, events, h.timer > MOOSE.startleTime ? "wonder" : "startle");

  if (h.mode === "flee") {
    h.zigTimer -= dt;
    if (h.zigTimer <= 0) {
      h.zig = -Math.sign(h.zig || 1) * MOOSE.zigAngle * (0.4 + 0.6 * env.rng());
      h.zigTimer = between(env.rng, MOOSE.zigEvery);
    }
    // Pakosuunta seuraa uhkaa: kauempana olevan uhan suunta ei enää käänny paljon.
    const c = herdCenter(h);
    if (h.threat) {
      const away = Math.atan2(c.x - h.threat.x, c.z - h.threat.z);
      h.heading += wrap(away - h.heading) * Math.min(1, dt * 0.8);
    }
    const threatDist = h.threat ? Math.hypot(c.x - h.threat.x, c.z - h.threat.z) : Infinity;
    if ((h.modeTime >= h.timer && threatDist >= MOOSE.safeDistance) || h.modeTime >= MOOSE.fleeMaxTime) {
      h.mode = "calm";
      h.modeTime = 0;
      h.home = c;
      h.threat = null;
      for (const m of live) setState(m, "settle", between(env.rng, MOOSE.settleTime));
      events.push({ kind: "calm" });
    }
  }

  const trot = Math.min(...live.map((m) => MOOSE.trotSpeed[m.sex]));
  const center = herdCenter(h);
  for (const m of live) {
    m.stateTime += dt;
    m.detourTime -= dt;
    if (m.detourTime <= 0) m.detour = 0;
    let moved = 0;
    switch (m.state) {
      case "flee": {
        // Lauman suunta, oma pieni poikkeama ja koossapysyminen: kaukana keskeltä ohjautuu sitä kohti.
        let heading = h.heading + h.zig + m.fleeBias;
        const dc = Math.hypot(center.x - m.x, center.z - m.z);
        if (dc > 10) heading += wrap(Math.atan2(center.x - m.x, center.z - m.z) - heading) * 0.35;
        moved = stride(m, heading, trot, dt, env);
        break;
      }
      case "wary": {
        m.speed = Math.max(0, m.speed - MOOSE.accel * 2 * dt);
        if (h.threat) m.yaw = Math.atan2(h.threat.x - m.x, h.threat.z - m.z);
        break;
      }
      case "settle": {
        moved = stride(m, m.yaw - m.detour, MOOSE.walkSpeed[m.sex], dt, env);
        if (m.stateTime >= m.timer) { m.speed = 0; goBrowse(h, m, env); }
        break;
      }
      case "walk": {
        const t = m.target;
        const d = t ? Math.hypot(t.x - m.x, t.z - m.z) : 0;
        if (!t || d < 0.3 || m.stateTime > m.timer) {
          m.speed = 0;
          m.target = null;
          if (m.shrub) m.yaw = Math.atan2(m.shrub.x - m.x, m.shrub.z - m.z);
          setState(m, "browse", between(env.rng, MOOSE.browseTime));
          break;
        }
        // Lähellä kohdetta hidastetaan, jottei kävely pysähdy töksähtäen.
        moved = stride(m, Math.atan2(t.x - m.x, t.z - m.z), Math.min(MOOSE.walkSpeed[m.sex], d * 1.5 + 0.3), dt, env);
        break;
      }
      case "browse":
      case "look": {
        m.speed = 0;
        if (m.stateTime < m.timer) break;
        if (m.state === "browse" && env.rng() < MOOSE.lookChance) setState(m, "look", between(env.rng, MOOSE.lookTime));
        else if (m.state === "look" && m.shrub) setState(m, "browse", between(env.rng, MOOSE.browseTime));
        else goBrowse(h, m, env);
        break;
      }
    }
    // Verijälki: haavoittunut tiputtaa kuljetun matkan mukaan, seisova harvakseltaan.
    if (mooseWounded(m)) {
      // Kertymä metreinä; seisova kerryttää ajan mukaan niin, että tippa tulee bloodIdleEvery-välein.
      m.bloodAcc += moved > 0.001 ? moved : (dt / MOOSE.bloodIdleEvery) * m.bloodGap;
      if (m.bloodAcc >= m.bloodGap) {
        m.bloodAcc = 0;
        m.bloodGap = between(env.rng, MOOSE.bloodGap);
        events.push({ kind: "blood", x: m.x, z: m.z });
      }
    }
  }
  return events;
}

/**
 * Osumapallot ilman mallin luita (malli ei vielä ladattu): runko kolmena pallona ja pää. Jalat eivät ole
 * osuma-aluetta. Mitat BLENDER_HANDOFFista (lehmä 0,92 × sarvipää).
 */
export function mooseFallbackSpheres(m: Moose, groundY: number): { x: number; y: number; z: number; r: number; part: "body" | "head" }[] {
  const k = m.sex === "bull" ? 1 : 0.92;
  const sx = Math.sin(m.yaw), sz = Math.cos(m.yaw);
  const at = (along: number, y: number, r: number, part: "body" | "head") =>
    ({ x: m.x + sx * along * k, y: groundY + y * k, z: m.z + sz * along * k, r: r * k, part });
  return [at(0.75, 1.4, 0.42, "body"), at(0, 1.38, 0.42, "body"), at(-0.75, 1.32, 0.4, "body"), at(1.5, 1.6, 0.28, "head")];
}
