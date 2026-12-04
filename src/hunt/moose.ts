// Hirvilauma: arka riistaeläin ilman Three.js- tai DOM-riippuvuuksia. Lauma (1–3 lehmää ja 0–1 sarvipää)
// syö vesakosta ja siirtyy kotipaikkansa lähellä. Se huomaa sankarin noin 30 metristä, jos maasto ei
// peitä, jää yleensä hetkeksi ihmettelemään (silloin voi vielä edetä lähemmäs) ja lähtee sitten koko
// laumana pakoon. Liian lähelle tultaessa, äänestä tai osumasta pako alkaa heti. Pako suuntautuu avoimen
// maan kautta kohti aluetta, jossa on tilaa juosta, vaikka uhan ohi; hirvenaisti pitää lauman kaukana
// alueen reunasta. Paniikki talttuu nopeasti. Osuman saanut vuotaa verta (jälki), jää laumasta ja jää
// lepäämään pää alhaalla. Kaatuu 3–5 nuolella (arvotaan; osumakohtaa ei painoteta). Omistajan päätökset
// 2026-12-03 ja pelitesti 2026-12-04.

import type { FoodId, ItemId } from "../map/campaign";
import { nextBloodGap } from "./blood";

export type MooseSex = "cow" | "bull";
/**
 * browse = syö pensaasta, look = katselee rauhassa ympärilleen, walk = siirtyy uudelle pensaalle,
 * wary = lauma on huomannut sankarin ja tuijottaa, flee = pakoravi, settle = pako hiipuu kävelyksi,
 * rest = haavoittunut seisoo pää alhaalla.
 */
export type MooseState = "browse" | "look" | "walk" | "wary" | "flee" | "settle" | "rest" | "dead";
export type HerdMode = "calm" | "wary" | "flee";

export const MOOSE = {
  nameKey: { cow: "hunt.species.mooseCow", bull: "hunt.species.mooseBull" } as const,
  meat: { itemId: "moose_meat" as FoodId, cow: [6, 9] as const, bull: [8, 12] as const },
  /** Liikkeen törmäysympyrä (m). */
  radius: 0.75,
  /** Kaatumiseen tarvittavat osumat (arvotaan väliltä). */
  arrowsToKill: [3, 5] as const,
  /**
   * Näkö (m), jos maasto ei peitä. Jänis huomaa 18 metristä; hirven luo pääsee lähemmäs kuin ennen
   * (50 m oli liikaa, omistajan pelitesti 2026-12-04), mutta ei jäniksen etäisyydelle.
   */
  sight: 32,
  /** Lepäävä haavoittunut huomaa vain lähempää (m). */
  restSight: 18,
  /** Lähempänä (m) lauma ei enää ihmettele vaan pakenee heti. */
  flushDistance: 13,
  /** Kuulo: ääni kuuluu, kun etäisyys <= äänen kantama × tämä. */
  hearing: 1.6,
  /** Todennäköisyys jäädä ihmettelemään; jo kerran paennut lauma on arempi. */
  wonderChance: 0.8,
  spookedWonderChance: 0.5,
  /** Ihmettelyn kesto (s) ja jähmettyminen ilman ihmettelyä (s). */
  wonderTime: [3, 7] as const,
  startleTime: 0.5,
  walkSpeed: { cow: 1.33, bull: 1.45 } as const,
  /** Pakoravi (m/s): lauma kulkee hitaimman tahdissa. */
  trotSpeed: { cow: 5.06, bull: 5.5 } as const,
  /** Kiihtyvyys (m/s²): paikaltaan lähtevä hirvi ei ponnista heti täyteen raviin. */
  accel: 3.5,
  /**
   * Pako kestää vähintään (s), jatkuu kunnes uhka on näin kaukana (m), mutta enintään (s). Paniikki
   * talttuu epärealistisen nopeasti, jottei jahti veny (omistaja 2026-12-04).
   */
  fleeTime: [5, 8] as const,
  safeDistance: 50,
  fleeMaxTime: 14,
  /** Pakokohde: näin pitkä avoin juoksu (m) johonkin suuntaan; kohde valitaan uudelleen perillä. */
  fleeReach: [45, 75] as const,
  /**
   * Uhan ohi juostaan vain, jos muualla ei ole tilaa (nurkassa): ohitus tätä lähempää (m) maksaa
   * pisteitä, joten vapaa lauma pakenee poispäin ja ahdistettu kiertää sankarin kaukaa.
   */
  passDistance: 18,
  /**
   * Hirvenaisti: alueen reunasta (näkymätön raja ja sen reunatiheikkö) pysytään näin kaukana (m), ja
   * suuntaa katsotaan näin pitkälle eteen (m).
   */
  edgeMargin: 14,
  lookAhead: 9,
  /** Kääntymisnopeus (rad/s): iso eläin kääntyy kaarella eikä pyöri paikallaan kuin pahvitaulu. */
  turnRate: { walk: 1.4, trot: 1.6, still: 1.0 } as const,
  /** Siksak pakosuunnassa (rad) ja vaihtoväli (s): loiva. */
  zigAngle: 0.2,
  zigEvery: [1.5, 3.2] as const,
  /** Pakoravin jälkeinen kävely (s) ennen syömistä. */
  settleTime: [3, 5] as const,
  /** Haavoittunut jää laumasta näin monen sekunnin pakoravin jälkeen ja lepää sitten (s). */
  woundedRun: [4, 8] as const,
  restTime: [30, 50] as const,
  browseTime: [6, 14] as const,
  lookTime: [2.5, 5] as const,
  lookChance: 0.3,
  /** Lauma pysyy kotipaikkansa ympärillä tällä säteellä (m). */
  herdRadius: 14,
  /** Pensaan keskeltä näin kauas jäädään seisomaan (m): turpa ylettyy oksiin. */
  browseReach: 1.3,
  /** Verijälki: tippakohtien väli (m, ks. blood.ts) ja seisovan tippa näin monen sekunnin välein. */
  bloodGap: [1.8, 4.2] as const,
  bloodIdleEvery: 5,
  /** Nahan todennäköisyys ruhosta; sarvipäästä saa aina sarvet (omistajan päätös 2026-12-04). */
  hideChance: 0.7,
};

export interface Moose {
  id: string;
  sex: MooseSex;
  x: number;
  z: number;
  /** Suunta, johon hirvi katsoo ja kulkee (0 = +z). Muuttuu kääntymisnopeuden rajoissa. */
  yaw: number;
  /** Paikallaan: suunta, johon hirvi kääntyy hitaasti (pensas, uhka), tai null. */
  face: number | null;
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
  /** Oma poikkeama lauman pakosuunnasta (rad) ja hetkellinen väistökulma esteen takia. */
  fleeBias: number;
  detour: number;
  detourTime: number;
  /** Väistön puoli (±1): pysyy samana, jottei hirvi heilu esteen edessä puolelta toiselle. */
  detourSide: number;
  /** Haavoittunut: pakoravin kesto (s), jonka jälkeen se jää laumasta. */
  runOut: number;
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
  /** Pakokohde avoimen maan päässä ja aika seuraavaan tarkistukseen (s). */
  target: { x: number; z: number } | null;
  retarget: number;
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
  /** Hirvenaisti: kuinka syvällä alueen sisällä piste on (m, negatiivinen = ulkona). Puuttuu = rajaton. */
  depth?(x: number, z: number): number;
}

export interface MooseHero { x: number; z: number; alive: boolean }
export interface MooseSound { x: number; z: number; loudness: number }

export type MooseEvent =
  | { kind: "noticed"; id: string }
  | { kind: "flee"; reason: "wonder" | "near" | "sound" | "hit" | "startle" }
  | { kind: "calm" }
  | { kind: "blood"; x: number; z: number; yaw?: number };

const between = (rng: () => number, [a, b]: readonly [number, number]) => a + (b - a) * rng();
const intIn = (rng: () => number, [a, b]: readonly [number, number]) => a + Math.min(b - a, Math.floor(rng() * (b - a + 1)));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const alive = (m: Moose) => m.state !== "dead";
const depthAt = (env: MooseEnv, x: number, z: number) => (env.depth ? env.depth(x, z) : Infinity);

function setState(m: Moose, state: MooseState, timer = 0) {
  m.state = state;
  m.stateTime = 0;
  m.timer = timer;
}

export function spawnMoose(id: string, sex: MooseSex, x: number, z: number, yaw: number, rng: () => number): Moose {
  return {
    id, sex, x, z, yaw, face: null, state: "browse", stateTime: 0, timer: between(rng, MOOSE.browseTime) * rng(),
    target: null, shrub: null, speed: 0, hits: 0, arrowsToKill: intIn(rng, MOOSE.arrowsToKill), meat: 0, antlers: 0, hide: 0,
    fleeBias: (rng() - 0.5) * 0.3, detour: 0, detourTime: 0, detourSide: rng() < 0.5 ? 1 : -1, runOut: Infinity,
    bloodAcc: 0, bloodGap: MOOSE.bloodGap[0],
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
  return {
    members, mode: "calm", modeTime: 0, timer: 0, home: { ...center }, threat: null, heading: 0, target: null, retarget: 0,
    zig: 0, zigTimer: 0, spooked: 0,
  };
}

function centerOf(list: readonly Moose[]): { x: number; z: number } {
  let x = 0, z = 0;
  for (const m of list) { x += m.x; z += m.z; }
  return { x: x / list.length, z: z / list.length };
}

export function herdCenter(h: MooseHerd): { x: number; z: number } {
  const live = h.members.filter(alive);
  return centerOf(live.length ? live : h.members);
}

/** Haavoittunut ja elossa: jättää verijäljen. */
export function mooseWounded(m: Moose): boolean { return m.hits > 0 && alive(m); }

/** Kääntyykö paikallaan oleva hirvi (moottori soittaa askelleikettä, ettei malli pyöri liukuen). */
export function mooseTurning(m: Moose): boolean {
  return m.speed < 0.3 && m.face !== null && Math.abs(wrap(m.face - m.yaw)) > 0.12;
}

/** Lauma lähtee pakoon (kaikki elävät jäsenet). Pakokohde valitaan seuraavassa päivityksessä. */
function startFlee(h: MooseHerd, threat: { x: number; z: number }, rng: () => number, events: MooseEvent[], reason: Extract<MooseEvent, { kind: "flee" }>["reason"]) {
  h.threat = { ...threat };
  if (h.mode === "flee") {
    // Uusi säikähdys kesken paon: suunta tarkistetaan heti.
    h.retarget = 0;
    for (const m of h.members) if (alive(m) && m.state !== "flee") enterFlee(m, rng);
    return;
  }
  h.mode = "flee";
  h.modeTime = 0;
  h.timer = between(rng, MOOSE.fleeTime);
  const c = herdCenter(h);
  h.heading = Math.atan2(c.x - threat.x, c.z - threat.z);
  h.target = null;
  h.retarget = 0;
  h.zig = (rng() - 0.5) * 2 * MOOSE.zigAngle;
  h.zigTimer = between(rng, MOOSE.zigEvery);
  h.spooked++;
  for (const m of h.members) if (alive(m)) enterFlee(m, rng);
  events.push({ kind: "flee", reason });
}

function enterFlee(m: Moose, rng: () => number) {
  m.target = null;
  m.shrub = null;
  m.face = null;
  m.detour = 0;
  m.runOut = mooseWounded(m) ? between(rng, MOOSE.woundedRun) : Infinity;
  setState(m, "flee");
}

/**
 * Nuoli osui hirveen (ruho tai pää). Palauttaa "dead" tai "hurt". Lauma pakenee ampujasta poispäin.
 * Osumakohtaa ei painoteta: jokainen osuma on yksi kohti arvottua 3–5:tä.
 */
export function hitMoose(h: MooseHerd, m: Moose, from: { x: number; z: number }, rng: () => number = Math.random): { result: "dead" | "hurt" | "none"; events: MooseEvent[] } {
  const events: MooseEvent[] = [];
  if (!alive(m)) return { result: "none", events };
  m.hits++;
  events.push({ kind: "blood", x: m.x, z: m.z, yaw: m.yaw });
  if (m.hits >= m.arrowsToKill) {
    setState(m, "dead");
    m.speed = 0;
    m.target = null;
    m.meat = intIn(rng, MOOSE.meat[m.sex]);
    m.antlers = m.sex === "bull" ? 1 : 0;
    m.hide = rng() < MOOSE.hideChance ? 1 : 0;
  }
  // Uusi osuma kesken paon: haavoittunut juoksee taas täyden matkan ennen kuin hyytyy.
  if (h.mode === "flee" && alive(m)) enterFlee(m, rng);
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
    // Kotipaikan lähellä, mutta ei reunan tuntumassa.
    let best = { x: h.home.x, z: h.home.z }, bestDepth = -Infinity;
    for (let i = 0; i < 4; i++) {
      const a = env.rng() * Math.PI * 2, d = env.rng() * MOOSE.herdRadius;
      const p = { x: h.home.x + Math.sin(a) * d, z: h.home.z + Math.cos(a) * d };
      const dp = Math.min(MOOSE.edgeMargin, depthAt(env, p.x, p.z));
      if (dp > bestDepth) { best = p; bestDepth = dp; }
    }
    m.shrub = null;
    m.target = best;
  }
  m.face = null;
  // Kauas (laumaan palaava haavoittunut) saa kävellä perille asti.
  const d = Math.hypot(m.target.x - m.x, m.target.z - m.z);
  setState(m, "walk", Math.max(30, d / MOOSE.walkSpeed[m.sex] + 10));
}

/** Etäisyys pisteestä p janaan a–b. */
function segDist(p: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }): number {
  const ax = b.x - a.x, az = b.z - a.z;
  const len2 = ax * ax + az * az;
  const t = len2 > 1e-9 ? Math.max(0, Math.min(1, ((p.x - a.x) * ax + (p.z - a.z) * az) / len2)) : 0;
  return Math.hypot(a.x + ax * t - p.x, a.z + az * t - p.z);
}

/**
 * Pakokohde: suunta, jossa on pitkä avoin juoksu ennen alueen reunaa ja joka vie kauemmas uhasta. Uhan
 * ohi saa juosta (tilaa pitäen), joten nurkkaan ajettu lauma kääntyy sankarin ohi harjun toiselle puolelle
 * eikä nuole reunaa.
 */
function pickFleeTarget(h: MooseHerd, from: { x: number; z: number }, threat: { x: number; z: number }, env: MooseEnv): { x: number; z: number } {
  const reach = between(env.rng, MOOSE.fleeReach);
  const d0 = Math.hypot(from.x - threat.x, from.z - threat.z);
  const keep = Math.min(MOOSE.passDistance, d0 * 0.85);
  const N = 24;
  let best: { x: number; z: number } | null = null, bestScore = -Infinity;
  for (let i = 0; i < N; i++) {
    const a = ((i + env.rng() * 0.5) / N) * Math.PI * 2;
    const sx = Math.sin(a), sz = Math.cos(a);
    let open = 0;
    for (let s = 5; s <= reach; s += 5) {
      if (depthAt(env, from.x + sx * s, from.z + sz * s) < MOOSE.edgeMargin) break;
      open = s;
    }
    if (open < 10) continue;
    const p = { x: from.x + sx * open, z: from.z + sz * open };
    const gain = Math.hypot(p.x - threat.x, p.z - threat.z) - d0;
    const pass = Math.max(0, keep - segDist(threat, from, p));
    const turn = h.target ? Math.abs(wrap(a - h.heading)) : 0;
    // Mieluiten syvälle alueen sisään: lauma ei kierrä kehää reunan tuntumassa.
    const inner = Math.min(40, depthAt(env, p.x, p.z));
    const score = gain + open * 0.4 + inner * 0.35 - pass * 6 - turn * 4 + env.rng() * 6;
    if (score > bestScore) { bestScore = score; best = p; }
  }
  if (best) return best;
  // Ei avointa suuntaa (testit, ahdas paikka): suoraan poispäin uhasta.
  const a = Math.atan2(from.x - threat.x, from.z - threat.z);
  return { x: from.x + Math.sin(a) * 30, z: from.z + Math.cos(a) * 30 };
}

/** Hirvenaisti: jos edessä on alueen reuna, suunta kääntyy kohti sisämaata ennen reunatiheikköä. */
function edgeSteer(x: number, z: number, heading: number, env: MooseEnv): number {
  if (!env.depth) return heading;
  const ax = x + Math.sin(heading) * MOOSE.lookAhead, az = z + Math.cos(heading) * MOOSE.lookAhead;
  const ahead = env.depth(ax, az);
  if (ahead >= MOOSE.edgeMargin) return heading;
  const e = 2;
  const gx = env.depth(ax + e, az) - env.depth(ax - e, az), gz = env.depth(ax, az + e) - env.depth(ax, az - e);
  if (Math.hypot(gx, gz) < 1e-6) return heading;
  const inward = Math.atan2(gx, gz);
  const t = Math.min(1, (MOOSE.edgeMargin - ahead) / MOOSE.edgeMargin + 0.2);
  return heading + wrap(inward - heading) * t;
}

function turnToward(m: Moose, goal: number, maxStep: number) {
  m.yaw = wrap(m.yaw + Math.max(-maxStep, Math.min(maxStep, wrap(goal - m.yaw))));
}

/**
 * Liike haluttuun suuntaan: hirvi kääntyy kääntymisnopeuden rajoissa ja kulkee katseensa suuntaan, joten
 * suunnanmuutos piirtyy kaarena. Jyrkässä käännöksessä vauhti hiljenee. Este edessä: väistö samalle
 * puolelle hetken. Palauttaa kuljetun matkan.
 */
function stride(m: Moose, heading: number, want: number, dt: number, env: MooseEnv): number {
  const goal = heading + m.detour;
  const rate = (m.speed > 2.6 ? MOOSE.turnRate.trot : MOOSE.turnRate.walk) * (m.detourTime > 0 ? 1.8 : 1);
  turnToward(m, goal, rate * dt);
  const off = Math.abs(wrap(goal - m.yaw));
  const cap = off > 1.2 ? Math.min(want, Math.max(0.6, want * 0.4)) : want;
  m.speed += Math.max(-MOOSE.accel * 2 * dt, Math.min(MOOSE.accel * dt, cap - m.speed));
  const step = m.speed * dt;
  const moved = env.move(m.x, m.z, Math.sin(m.yaw) * step, Math.cos(m.yaw) * step, MOOSE.radius);
  const d = Math.hypot(moved.x - m.x, moved.z - m.z);
  if (dt > 0 && step > 0.01 && d < step * 0.3 && m.detourTime <= 0.3) {
    // Kumpaan suuntaan pääsee paremmin? Tasapelissä pysytään samalla puolella kuin viimeksi.
    const probe = (side: number) => {
      const a = m.yaw + side * 0.9;
      const p = env.move(m.x, m.z, Math.sin(a) * 0.8, Math.cos(a) * 0.8, MOOSE.radius);
      return Math.hypot(p.x - m.x, p.z - m.z);
    };
    const l = probe(1), r = probe(-1);
    if (Math.abs(l - r) > 0.15) m.detourSide = l > r ? 1 : -1;
    m.detour = m.detourSide * 1.1;
    m.detourTime = 1.2;
  }
  m.x = moved.x;
  m.z = moved.z;
  return d;
}

/** Paikallaan: käänny hitaasti kohti m.face-suuntaa. */
function turnInPlace(m: Moose, dt: number) {
  if (m.face === null) return;
  turnToward(m, m.face, MOOSE.turnRate.still * dt);
  if (Math.abs(wrap(m.face - m.yaw)) < 0.02) m.face = null;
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
  // Näkö: lähin jäsen, joka näkee sankarin. Lepäävä haavoittunut huomaa vain lähempää.
  if (hero && hero.alive && h.mode !== "flee") {
    let nearest = Infinity, seen = false;
    for (const m of live) {
      const d = Math.hypot(hero.x - m.x, hero.z - m.z);
      if (d > (m.state === "rest" ? MOOSE.restSight : MOOSE.sight) || !env.sees(m.x, m.z, hero.x, hero.z)) continue;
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

  // Pakoravissa olevat; laumasta jäänyt haavoittunut ei enää vedä laumaa puoleensa.
  let runners = live.filter((m) => m.state === "flee");
  if (h.mode === "flee") {
    const c = runners.length ? centerOf(runners) : herdCenter(h);
    const threatDist = h.threat ? Math.hypot(c.x - h.threat.x, c.z - h.threat.z) : Infinity;
    if (!runners.length || (h.modeTime >= h.timer && threatDist >= MOOSE.safeDistance) || h.modeTime >= MOOSE.fleeMaxTime) {
      h.mode = "calm";
      h.modeTime = 0;
      h.home = c;
      h.threat = null;
      h.target = null;
      for (const m of runners) setState(m, "settle", between(env.rng, MOOSE.settleTime));
      runners = [];
      events.push({ kind: "calm" });
    } else {
      h.zigTimer -= dt;
      if (h.zigTimer <= 0) {
        h.zig = -Math.sign(h.zig || 1) * MOOSE.zigAngle * (0.4 + 0.6 * env.rng());
        h.zigTimer = between(env.rng, MOOSE.zigEvery);
      }
      // Pakokohde: valitaan alussa ja perillä; uhan siirtyessä reitille tarkistetaan uudelleen.
      h.retarget -= dt;
      const threat = h.threat ?? c;
      const reached = !h.target || Math.hypot(h.target.x - c.x, h.target.z - c.z) < 8;
      const blocked = h.retarget <= 0 && !!h.target && segDist(threat, c, h.target) < MOOSE.passDistance * 0.6
        && Math.hypot(threat.x - c.x, threat.z - c.z) > MOOSE.passDistance * 0.6;
      if (reached || blocked) {
        h.target = pickFleeTarget(h, c, threat, env);
        h.retarget = 2;
      }
      h.heading = Math.atan2(h.target!.x - c.x, h.target!.z - c.z);
    }
  }

  const trot = Math.min(...live.map((m) => MOOSE.trotSpeed[m.sex]));
  const center = runners.length ? centerOf(runners) : herdCenter(h);
  for (const m of live) {
    m.stateTime += dt;
    m.detourTime -= dt;
    if (m.detourTime <= 0) m.detour = 0;
    let moved = 0;
    switch (m.state) {
      case "flee": {
        // Haavoittunut hyytyy ennen muita: jää laumasta, hidastaa kävelyyn ja jää lepäämään.
        if (m.stateTime >= m.runOut) {
          m.runOut = Infinity;
          setState(m, "settle", between(env.rng, [1.5, 3]));
          break;
        }
        // Lauman suunta, oma pieni poikkeama ja koossapysyminen: kaukana keskeltä ohjautuu sitä kohti.
        let heading = h.heading + h.zig + m.fleeBias;
        const dc = Math.hypot(center.x - m.x, center.z - m.z);
        if (dc > 10) heading += wrap(Math.atan2(center.x - m.x, center.z - m.z) - heading) * 0.35;
        moved = stride(m, edgeSteer(m.x, m.z, heading, env), trot, dt, env);
        break;
      }
      case "wary": {
        m.speed = Math.max(0, m.speed - MOOSE.accel * 2 * dt);
        if (h.threat) m.face = Math.atan2(h.threat.x - m.x, h.threat.z - m.z);
        turnInPlace(m, dt);
        break;
      }
      case "settle": {
        moved = stride(m, edgeSteer(m.x, m.z, m.yaw, env), MOOSE.walkSpeed[m.sex] * (mooseWounded(m) ? 0.7 : 1), dt, env);
        if (m.stateTime >= m.timer) {
          m.speed = 0;
          if (mooseWounded(m)) setState(m, "rest", between(env.rng, MOOSE.restTime));
          else goBrowse(h, m, env);
        }
        break;
      }
      case "rest": {
        m.speed = Math.max(0, m.speed - MOOSE.accel * dt);
        turnInPlace(m, dt);
        if (m.stateTime >= m.timer) goBrowse(h, m, env);
        break;
      }
      case "walk": {
        const t = m.target;
        const d = t ? Math.hypot(t.x - m.x, t.z - m.z) : 0;
        if (!t || d < 0.5 || m.stateTime > m.timer) {
          m.speed = 0;
          m.target = null;
          if (m.shrub) m.face = Math.atan2(m.shrub.x - m.x, m.shrub.z - m.z);
          setState(m, "browse", between(env.rng, MOOSE.browseTime));
          break;
        }
        // Lähellä kohdetta hidastetaan, jottei kävely pysähdy töksähtäen eikä kierrä kohdetta.
        const want = MOOSE.walkSpeed[m.sex] * (mooseWounded(m) ? 0.7 : 1);
        moved = stride(m, edgeSteer(m.x, m.z, Math.atan2(t.x - m.x, t.z - m.z), env), Math.min(want, d * 1.2 + 0.25), dt, env);
        break;
      }
      case "browse":
      case "look": {
        m.speed = 0;
        turnInPlace(m, dt);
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
        m.bloodGap = nextBloodGap(env.rng, MOOSE.bloodGap);
        events.push({ kind: "blood", x: m.x, z: m.z, yaw: m.yaw });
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
