// Hirvilauma: arka riistaeläin ilman Three.js- tai DOM-riippuvuuksia. Lauma (1–3 lehmää ja 0–1 sarvipää)
// syö vesakosta ja siirtyy kotipaikkansa lähellä. Se huomaa sankarin noin 30 metristä, jos maasto ei
// peitä, jää yleensä hetkeksi ihmettelemään (silloin voi vielä edetä lähemmäs) ja lähtee sitten koko
// laumana pakoon. Liian lähelle tultaessa, äänestä tai osumasta pako alkaa heti. Pako suuntautuu avoimen
// maan kautta kohti aluetta, jossa on tilaa juosta, vaikka uhan ohi; hirvenaisti pitää lauman kaukana
// alueen reunasta. Paniikki talttuu nopeasti. Lauma on yksilöitä: kukin reagoi omalla viiveellään ja
// ravaa omaan tahtiinsa. Osuman saanut vuotaa verta (jälki), jää laumasta omille teilleen ja lepää pää
// alhaalla. Kaatuu 3–5 nuolella (arvotaan; osumakohtaa ei painoteta). Omistajan päätökset 2026-12-03 ja
// pelitestit 2026-12-04.

import type { FoodId, ItemId } from "../map/campaign";
import { nextBloodGap } from "./blood";
import { sneakSightScale, type Sneaking } from "./senses";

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
  /** Lepäävä haavoittunut huomaa vain lähempää (m); laumasta erillään liikkuva haavoittunut näin kaukaa. */
  restSight: 18,
  aloneSight: 24,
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
  /**
   * Yksilöt (omistajan pelitesti 2026-12-04: lauma toimi täsmälleen tahdissa). Ensin huomannut reagoi heti,
   * muut omalla viiveellään (s): pää nousee yksi kerrallaan, ja pakoon lähdetään peräkkäin. Tuijottava
   * lähtee nopeammin kuin syövä.
   */
  noticeDelay: [0.25, 1.4] as const,
  fleeDelay: [0.15, 0.8] as const,
  /** Oma ravitahti (± osuus) ja sen hidas aaltoilu; oma katseen ja pakosuunnan poikkeama (rad). */
  gaitSpread: 0.05,
  gaitWobble: 0.04,
  lookSpread: 0.25,
  walkSpeed: { cow: 1.33, bull: 1.45 } as const,
  /** Pakoravi (m/s): lauma kulkee hitaimman tahdissa. */
  trotSpeed: { cow: 5.06, bull: 5.5 } as const,
  /** Haavoittunut ravaa tällä osuudella lauman tahdista: jää jälkeen jo ennen kuin erkanee. */
  woundedTrot: 0.86,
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
  /** Yksilön kääntymisnopeuden kerroin arvotaan väliltä. */
  turnSpread: [0.85, 1.1] as const,
  /** Siksak pakosuunnassa (rad) ja vaihtoväli (s): loiva. */
  zigAngle: 0.2,
  zigEvery: [1.5, 3.2] as const,
  /** Pakoravin jälkeinen kävely (s) ennen syömistä. */
  settleTime: [3, 5] as const,
  /**
   * Haavoittunut jää laumasta näin monen sekunnin pakoravin jälkeen: kääntyy lauman suunnasta sivuun (rad),
   * kävelee erilleen (s) ja lepää (s). Se ei palaa laumaan, vaan pysyy omillaan (omistaja 2026-12-04).
   */
  woundedRun: [3, 6] as const,
  splitTurn: [0.9, 1.5] as const,
  splitWalk: [4, 6] as const,
  /** Erkaneva haavoittunut kulkee kiireistä käyntiä (m/s); lauma jatkaa pakoa vielä vähintään (s). */
  splitSpeed: 2.2,
  herdRunOn: 4,
  /** Lauma asettuu ja syö vähintään näin kaukana (m) laumasta jääneestä haavoittuneesta. */
  splitDistance: 40,
  shunDistance: 25,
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

type Point = { x: number; z: number };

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
  target: Point | null;
  /** Pensas, jota kohti hirvi on menossa tai josta se syö. */
  shrub: Point | null;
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
  /** Haavoittunut: pakoravin kesto (s), jonka jälkeen se jää laumasta tai pysähtyy. */
  runOut: number;
  /** Yksilö: ravitahdin kerroin, aaltoilun vaihe, katseen poikkeama (rad) ja kääntymisen kerroin. */
  gait: number;
  phase: number;
  look: number;
  turnMul: number;
  /** Tuleva reaktio (lauman huomio tai pako) ja sen viive (s). */
  pending: "wary" | "flee" | null;
  delay: number;
  /** Laumasta jäänyt haavoittunut: oma kotipaikka, uhka ja pakokohde. */
  alone: boolean;
  ownHome: Point | null;
  soloThreat: Point | null;
  soloTarget: Point | null;
  bloodAcc: number;
  /** Seuraavan veritipan etäisyys (m) tai seisovan aika (s) suhteessa bloodAcc-kertymään. */
  bloodGap: number;
}

export interface MooseHerd {
  members: Moose[];
  mode: HerdMode;
  modeTime: number;
  timer: number;
  home: Point;
  /** Mistä lauma pakenee tai mitä se tuijottaa. */
  threat: Point | null;
  heading: number;
  /** Pakokohde avoimen maan päässä ja aika seuraavaan tarkistukseen (s). */
  target: Point | null;
  retarget: number;
  zig: number;
  zigTimer: number;
  /** Kuinka monesti lauma on paennut (arkuus). */
  spooked: number;
}

export interface MooseEnv {
  rng(): number;
  move(x: number, z: number, dx: number, dz: number, radius: number): Point;
  /** Näkyykö sankari hirven silmistä: maasto (harju) voi peittää. */
  sees(x: number, z: number, hx: number, hz: number): boolean;
  /** Syötävät pensaat (vesakko) säteellä pisteestä. */
  browse(x: number, z: number, radius: number): readonly Point[];
  /** Hirvenaisti: kuinka syvällä alueen sisällä piste on (m, negatiivinen = ulkona). Puuttuu = rajaton. */
  depth?(x: number, z: number): number;
}

export interface MooseHero { x: number; z: number; alive: boolean; sneaking?: Sneaking }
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
const inHerd = (m: Moose) => alive(m) && !m.alone;
const depthAt = (env: MooseEnv, x: number, z: number) => (env.depth ? env.depth(x, z) : Infinity);
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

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
    gait: 1 + (rng() - 0.5) * 2 * MOOSE.gaitSpread, phase: rng() * Math.PI * 2, look: (rng() - 0.5) * 2 * MOOSE.lookSpread,
    turnMul: between(rng, MOOSE.turnSpread), pending: null, delay: 0,
    alone: false, ownHome: null, soloThreat: null, soloTarget: null,
    bloodAcc: 0, bloodGap: MOOSE.bloodGap[0],
  };
}

/** Lauman koko: 1–3 lehmää ja 0–1 sarvipää (omistajan päätös 2026-12-03). */
export function herdMakeup(rng: () => number, guaranteedBull = false): MooseSex[] {
  const cows = 1 + Math.floor(rng() * 3);
  const bull = rng() < 0.5 || guaranteedBull;
  return [...Array<MooseSex>(cows).fill("cow"), ...(bull ? ["bull" as const] : [])];
}

export function spawnHerd(prefix: string, center: Point, rng: () => number, sexes = herdMakeup(rng)): MooseHerd {
  const members = sexes.map((sex, i) => {
    // Keskipisteessä on pensas: ensimmäinen aloittaa sen vierestä turpa pensaaseen päin, ei sen sisältä.
    const a = rng() * Math.PI * 2, d = i === 0 ? MOOSE.browseReach + 0.45 : 4 + rng() * 6, yaw = rng() * Math.PI * 2;
    return spawnMoose(`${prefix}-${i + 1}`, sex, center.x + Math.sin(a) * d, center.z + Math.cos(a) * d, i === 0 ? a + Math.PI : yaw, rng);
  });
  return {
    members, mode: "calm", modeTime: 0, timer: 0, home: { ...center }, threat: null, heading: 0, target: null, retarget: 0,
    zig: 0, zigTimer: 0, spooked: 0,
  };
}

function centerOf(list: readonly Moose[]): Point {
  let x = 0, z = 0;
  for (const m of list) { x += m.x; z += m.z; }
  return { x: x / list.length, z: z / list.length };
}

/** Lauman keskipiste (laumasta jäänyt haavoittunut ei kuulu siihen, ellei muita ole). */
export function herdCenter(h: MooseHerd): Point {
  const herd = h.members.filter(inHerd);
  if (herd.length) return centerOf(herd);
  const live = h.members.filter(alive);
  return centerOf(live.length ? live : h.members);
}

/** Haavoittunut ja elossa: jättää verijäljen. */
export function mooseWounded(m: Moose): boolean { return m.hits > 0 && alive(m); }

/** Kääntyykö paikallaan oleva hirvi (moottori soittaa askelleikettä, ettei malli pyöri liukuen). */
export function mooseTurning(m: Moose): boolean {
  return m.speed < 0.3 && m.face !== null && Math.abs(wrap(m.face - m.yaw)) > 0.12;
}

function nearestTo(list: readonly Moose[], p: Point): Moose | null {
  let best: Moose | null = null, bd = Infinity;
  for (const m of list) { const d = dist(m, p); if (d < bd) { bd = d; best = m; } }
  return best;
}

/**
 * Lauma lähtee pakoon. Ensimmäinen (osuman saanut tai uhkaa lähin) lähtee heti, muut omalla viiveellään;
 * tuijottava reagoi nopeammin kuin syövä. Pakokohde valitaan seuraavassa päivityksessä.
 */
function startFlee(h: MooseHerd, threat: Point, rng: () => number, events: MooseEvent[], reason: Extract<MooseEvent, { kind: "flee" }>["reason"], first?: Moose) {
  h.threat = { ...threat };
  const herd = h.members.filter(inHerd);
  const lead = first && inHerd(first) ? first : nearestTo(herd, threat);
  const queue = (m: Moose) => {
    if (m.state === "flee" || m.pending === "flee") return;
    if (m === lead) { enterFlee(m, rng); return; }
    m.pending = "flee";
    m.delay = between(rng, MOOSE.fleeDelay) * (m.state === "wary" ? 0.6 : 1);
  };
  if (h.mode === "flee") {
    // Uusi säikähdys kesken paon: suunta tarkistetaan heti.
    h.retarget = 0;
    for (const m of herd) queue(m);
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
  for (const m of herd) queue(m);
  events.push({ kind: "flee", reason });
}

function enterFlee(m: Moose, rng: () => number) {
  m.target = null;
  m.shrub = null;
  m.face = null;
  m.detour = 0;
  m.pending = null;
  m.runOut = mooseWounded(m) ? between(rng, MOOSE.woundedRun) : Infinity;
  setState(m, "flee");
}

/** Laumasta jäänyt haavoittunut pakenee omin päin. */
function soloFlee(m: Moose, threat: Point, rng: () => number) {
  m.soloThreat = { ...threat };
  m.soloTarget = null;
  enterFlee(m, rng);
}

/**
 * Nuoli osui hirveen (ruho tai pää). Palauttaa "dead" tai "hurt". Lauma pakenee ampujasta poispäin;
 * laumasta jo jäänyt haavoittunut pakenee yksin (lauma kuulee iskun äänenä, ks. updateHerd).
 * Osumakohtaa ei painoteta: jokainen osuma on yksi kohti arvottua 3–5:tä.
 */
export function hitMoose(h: MooseHerd, m: Moose, from: Point, rng: () => number = Math.random): { result: "dead" | "hurt" | "none"; events: MooseEvent[] } {
  const events: MooseEvent[] = [];
  if (!alive(m)) return { result: "none", events };
  m.hits++;
  events.push({ kind: "blood", x: m.x, z: m.z, yaw: m.yaw });
  if (m.hits >= m.arrowsToKill) {
    setState(m, "dead");
    m.speed = 0;
    m.target = null;
    m.pending = null;
    m.meat = intIn(rng, MOOSE.meat[m.sex]);
    m.antlers = m.sex === "bull" ? 1 : 0;
    m.hide = rng() < MOOSE.hideChance ? 1 : 0;
    if (!m.alone) startFlee(h, from, rng, events, "hit");
  } else if (m.alone) {
    soloFlee(m, from, rng);
    events.push({ kind: "flee", reason: "hit" });
  } else {
    // Uusi osuma kesken paon: haavoittunut juoksee taas täyden matkan ennen kuin hyytyy.
    enterFlee(m, rng);
    startFlee(h, from, rng, events, "hit", m);
  }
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
function pickShrub(h: MooseHerd, m: Moose, home: Point, env: MooseEnv): Point | null {
  const spots = env.browse(home.x, home.z, MOOSE.herdRadius)
    .filter((s) => Math.hypot(s.x - home.x, s.z - home.z) <= MOOSE.herdRadius);
  const taken = h.members.filter((o) => o !== m && o.shrub).map((o) => o.shrub!);
  // Lauma ei hakeudu syömään laumasta jääneen haavoittuneen viereen.
  const loners = m.alone ? [] : h.members.filter((o) => o.alone && alive(o));
  const apart = spots.filter((s) => loners.every((o) => dist(o, s) >= MOOSE.shunDistance));
  const pool = apart.length ? apart : spots;
  const free = pool.filter((s) => !taken.some((t) => Math.hypot(t.x - s.x, t.z - s.z) < 2));
  const list = free.length ? free : pool;
  if (!list.length) return null;
  return list[Math.floor(env.rng() * list.length)];
}

function goBrowse(h: MooseHerd, m: Moose, env: MooseEnv) {
  // Laumasta jäänyt syö oman lepopaikkansa lähellä eikä palaa laumaan.
  const home = m.alone ? (m.ownHome ?? { x: m.x, z: m.z }) : h.home;
  const shrub = pickShrub(h, m, home, env);
  if (shrub) {
    const a = Math.atan2(m.x - shrub.x, m.z - shrub.z) + (env.rng() - 0.5) * 1.2;
    m.shrub = shrub;
    m.target = { x: shrub.x + Math.sin(a) * MOOSE.browseReach, z: shrub.z + Math.cos(a) * MOOSE.browseReach };
  } else {
    // Kotipaikan lähellä, mutta ei reunan tuntumassa.
    let best = { x: home.x, z: home.z }, bestDepth = -Infinity;
    const r = m.alone ? MOOSE.herdRadius * 0.6 : MOOSE.herdRadius;
    for (let i = 0; i < 4; i++) {
      const a = env.rng() * Math.PI * 2, d = env.rng() * r;
      const p = { x: home.x + Math.sin(a) * d, z: home.z + Math.cos(a) * d };
      const dp = Math.min(MOOSE.edgeMargin, depthAt(env, p.x, p.z));
      if (dp > bestDepth) { best = p; bestDepth = dp; }
    }
    m.shrub = null;
    m.target = best;
  }
  m.face = null;
  const d = Math.hypot(m.target.x - m.x, m.target.z - m.z);
  setState(m, "walk", Math.max(30, d / MOOSE.walkSpeed[m.sex] + 10));
}

/** Etäisyys pisteestä p janaan a–b. */
function segDist(p: Point, a: Point, b: Point): number {
  const ax = b.x - a.x, az = b.z - a.z;
  const len2 = ax * ax + az * az;
  const t = len2 > 1e-9 ? Math.max(0, Math.min(1, ((p.x - a.x) * ax + (p.z - a.z) * az) / len2)) : 0;
  return Math.hypot(a.x + ax * t - p.x, a.z + az * t - p.z);
}

/**
 * Pakokohde: suunta, jossa on pitkä avoin juoksu ennen alueen reunaa ja joka vie kauemmas uhasta. Uhan
 * ohi saa juosta (tilaa pitäen), joten nurkkaan ajettu lauma kääntyy sankarin ohi harjun toiselle puolelle
 * eikä nuole reunaa. `prev` on nykyinen pakosuunta (pysytään mieluiten siinä) tai null.
 */
function pickFleeTarget(from: Point, threat: Point, env: MooseEnv, prev: number | null): Point {
  const reach = between(env.rng, MOOSE.fleeReach);
  const d0 = dist(from, threat);
  const keep = Math.min(MOOSE.passDistance, d0 * 0.85);
  const N = 24;
  let best: Point | null = null, bestScore = -Infinity;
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
    const gain = dist(p, threat) - d0;
    const pass = Math.max(0, keep - segDist(threat, from, p));
    const turn = prev === null ? 0 : Math.abs(wrap(a - prev));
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

/**
 * Lauman uusi kotipaikka: pakon päätepiste, mutta vähintään splitDistance päässä laumasta jääneestä
 * haavoittuneesta (siitä poispäin, mieluiten avoimeen maastoon). Näin haavoittunut jää selvästi omilleen.
 */
function awayFromLoners(c: Point, loners: readonly Moose[], heading: number, env: MooseEnv): Point {
  const near = loners.filter((o) => dist(o, c) < MOOSE.splitDistance);
  if (!near.length) return c;
  const o = nearestTo(near, c)!;
  const base = dist(o, c) > 0.5 ? Math.atan2(c.x - o.x, c.z - o.z) : heading;
  for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) {
    const a = base + turn;
    const p = { x: o.x + Math.sin(a) * MOOSE.splitDistance, z: o.z + Math.cos(a) * MOOSE.splitDistance };
    if (depthAt(env, p.x, p.z) >= MOOSE.edgeMargin) return p;
  }
  return c;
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
  const rate = (m.speed > 2.6 ? MOOSE.turnRate.trot : MOOSE.turnRate.walk) * m.turnMul * (m.detourTime > 0 ? 1.8 : 1);
  turnToward(m, goal, rate * dt);
  const off = Math.abs(wrap(goal - m.yaw));
  const cap = off > 1.2 ? Math.min(want, Math.max(0.6, want * 0.4)) : want;
  m.speed += Math.max(-MOOSE.accel * 2 * dt, Math.min(MOOSE.accel * m.gait * dt, cap - m.speed));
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
  turnToward(m, m.face, MOOSE.turnRate.still * m.turnMul * dt);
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
  const herd = live.filter((m) => !m.alone);
  h.modeTime += dt;
  const heroOk = !!hero && hero.alive;

  if (herd.length) {
    // Äänet: kuultu isku lähellä säikäyttää koko lauman pakoon.
    if (h.mode !== "flee") {
      for (const s of sounds) {
        if (herd.some((m) => dist(s, m) <= s.loudness * MOOSE.hearing)) {
          startFlee(h, heroOk ? hero! : s, env.rng, events, "sound");
          break;
        }
      }
    }
    // Näkö: lähin jäsen, joka näkee sankarin. Se huomaa ensin, muut nostavat päänsä omalla viiveellään.
    if (heroOk && h.mode !== "flee") {
      let nearest = Infinity, first: Moose | null = null;
      const scale = h.mode === "calm" ? sneakSightScale(hero!.sneaking) : 1;
      for (const m of herd) {
        const d = dist(hero!, m);
        const range = Math.max(MOOSE.flushDistance, (m.state === "rest" ? MOOSE.restSight : MOOSE.sight) * scale);
        if (d > range || !env.sees(m.x, m.z, hero!.x, hero!.z)) continue;
        if (d < nearest) { nearest = d; first = m; }
      }
      if (first && nearest < MOOSE.flushDistance) startFlee(h, hero!, env.rng, events, "near", first);
      else if (first && h.mode === "calm") {
        h.mode = "wary";
        h.modeTime = 0;
        h.threat = { x: hero!.x, z: hero!.z };
        const chance = h.spooked > 0 ? MOOSE.spookedWonderChance : MOOSE.wonderChance;
        h.timer = env.rng() < chance ? between(env.rng, MOOSE.wonderTime) : MOOSE.startleTime;
        for (const m of herd) {
          if (m === first) { m.target = null; m.pending = null; setState(m, "wary"); }
          else { m.pending = "wary"; m.delay = between(env.rng, MOOSE.noticeDelay); }
        }
        events.push({ kind: "noticed", id: first.id });
      }
      if (h.mode === "wary" && first) h.threat = { x: hero!.x, z: hero!.z };
    }
    if (h.mode === "wary" && h.modeTime >= h.timer) startFlee(h, h.threat ?? herdCenter(h), env.rng, events, h.timer > MOOSE.startleTime ? "wonder" : "startle");
  } else if (h.mode !== "calm") {
    h.mode = "calm";
    h.threat = null;
    h.target = null;
  }

  // Pakoravissa olevat; laumasta jäänyt ei kuulu laumaan.
  let runners = herd.filter((m) => m.state === "flee");
  if (h.mode === "flee" && herd.length) {
    const c = runners.length ? centerOf(runners) : herdCenter(h);
    const threatDist = h.threat ? dist(c, h.threat) : Infinity;
    const waiting = herd.some((m) => m.pending === "flee");
    if ((!runners.length && !waiting) || (h.modeTime >= h.timer && threatDist >= MOOSE.safeDistance) || h.modeTime >= MOOSE.fleeMaxTime) {
      h.mode = "calm";
      h.modeTime = 0;
      h.home = awayFromLoners(c, live.filter((m) => m.alone), h.heading, env);
      h.threat = null;
      h.target = null;
      for (const m of herd) {
        if (m.pending === "flee") m.pending = null;
        if (m.state === "flee") setState(m, "settle", between(env.rng, MOOSE.settleTime));
      }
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
      const reached = !h.target || dist(h.target, c) < 8;
      const blocked = h.retarget <= 0 && !!h.target && segDist(threat, c, h.target) < MOOSE.passDistance * 0.6
        && dist(threat, c) > MOOSE.passDistance * 0.6;
      if (reached || blocked) {
        h.target = pickFleeTarget(c, threat, env, h.target ? h.heading : null);
        h.retarget = 2;
      }
      h.heading = Math.atan2(h.target!.x - c.x, h.target!.z - c.z);
    }
  }

  const trot = Math.min(...(herd.length ? herd : live).map((m) => MOOSE.trotSpeed[m.sex]));
  const center = runners.length ? centerOf(runners) : herdCenter(h);
  for (const m of live) {
    m.stateTime += dt;
    m.detourTime -= dt;
    if (m.detourTime <= 0) m.detour = 0;

    // Yksilön viivästetty reaktio laumaan.
    if (m.pending && !m.alone) {
      m.delay -= dt;
      if (m.pending === "wary" && h.mode !== "wary") m.pending = null;
      else if (m.delay <= 0) {
        if (m.pending === "flee") enterFlee(m, env.rng);
        else { m.target = null; m.pending = null; setState(m, "wary"); }
      }
    }
    // Laumasta jäänyt haavoittunut vahtii itse: lepäävä huomaa vain läheltä.
    if (m.alone && m.state !== "flee") {
      const range = (m.state === "rest" ? MOOSE.restSight : MOOSE.aloneSight) * sneakSightScale(hero?.sneaking);
      const seen = heroOk && dist(hero!, m) <= range && env.sees(m.x, m.z, hero!.x, hero!.z);
      const heard = sounds.find((s) => dist(s, m) <= s.loudness * MOOSE.hearing);
      if (seen || heard) {
        soloFlee(m, seen ? hero! : heard!, env.rng);
        events.push({ kind: "flee", reason: seen ? "near" : "sound" });
      }
    }

    let moved = 0;
    const wounded = mooseWounded(m);
    switch (m.state) {
      case "flee": {
        if (m.stateTime >= m.runOut) {
          m.runOut = Infinity;
          if (!m.alone) {
            // Haavoittunut hyytyy ja jää laumasta: kääntyy sivuun ja kävelee erilleen omille teilleen.
            m.alone = true;
            // Sivuun lauman suunnasta: sille puolelle, joka vie kauemmas uhasta (muuten omalle puolelleen).
            const turn = between(env.rng, MOOSE.splitTurn);
            const own = Math.sign(Math.sin(Math.atan2(m.x - center.x, m.z - center.z) - h.heading)) || (env.rng() < 0.5 ? 1 : -1);
            const end = (side: number) => ({ x: m.x + Math.sin(h.heading + side * turn) * 30, z: m.z + Math.cos(h.heading + side * turn) * 30 });
            const side = h.threat ? (dist(end(1), h.threat) >= dist(end(-1), h.threat) ? 1 : -1) : own;
            m.target = end(side);
            setState(m, "settle", between(env.rng, MOOSE.splitWalk));
            h.timer = Math.max(h.timer, h.modeTime + MOOSE.herdRunOn);
          } else {
            m.target = null;
            setState(m, "settle", between(env.rng, [1.5, 3]));
          }
          break;
        }
        const wobble = 1 + MOOSE.gaitWobble * Math.sin(m.stateTime * 1.7 + m.phase);
        if (m.alone) {
          const threat = m.soloThreat ?? { x: m.x - Math.sin(m.yaw), z: m.z - Math.cos(m.yaw) };
          if (!m.soloTarget || dist(m.soloTarget, m) < 6) m.soloTarget = pickFleeTarget(m, threat, env, m.soloTarget ? m.yaw : null);
          const heading = Math.atan2(m.soloTarget.x - m.x, m.soloTarget.z - m.z);
          moved = stride(m, edgeSteer(m.x, m.z, heading, env), MOOSE.trotSpeed[m.sex] * MOOSE.woundedTrot * wobble, dt, env);
          break;
        }
        // Lauman suunta, oma poikkeama ja hidas huojunta sekä koossapysyminen.
        let heading = h.heading + h.zig + m.fleeBias + 0.08 * Math.sin(m.stateTime * 0.9 + m.phase);
        const dc = dist(center, m);
        if (dc > 10) heading += wrap(Math.atan2(center.x - m.x, center.z - m.z) - heading) * 0.35;
        const want = trot * m.gait * wobble * (wounded ? MOOSE.woundedTrot : 1);
        moved = stride(m, edgeSteer(m.x, m.z, heading, env), want, dt, env);
        break;
      }
      case "wary": {
        m.speed = Math.max(0, m.speed - MOOSE.accel * 2 * dt);
        if (h.threat) m.face = Math.atan2(h.threat.x - m.x, h.threat.z - m.z) + m.look;
        turnInPlace(m, dt);
        break;
      }
      case "settle": {
        const toward = m.target ? Math.atan2(m.target.x - m.x, m.target.z - m.z) : m.yaw;
        // Laumasta erkaneva (kohde asetettu) kulkee kiireistä käyntiä, muut hiljentävät kävelyyn.
        const pace = m.target ? MOOSE.splitSpeed : MOOSE.walkSpeed[m.sex] * (wounded ? 0.7 : 1);
        moved = stride(m, edgeSteer(m.x, m.z, toward, env), pace * m.gait, dt, env);
        if (m.stateTime >= m.timer) {
          m.speed = 0;
          m.target = null;
          if (wounded) {
            m.ownHome = { x: m.x, z: m.z };
            setState(m, "rest", between(env.rng, MOOSE.restTime));
          } else goBrowse(h, m, env);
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
        const d = t ? dist(t, m) : 0;
        if (!t || d < 0.5 || m.stateTime > m.timer) {
          m.speed = 0;
          m.target = null;
          if (m.shrub) m.face = Math.atan2(m.shrub.x - m.x, m.shrub.z - m.z);
          setState(m, "browse", between(env.rng, MOOSE.browseTime));
          break;
        }
        // Lähellä kohdetta hidastetaan, jottei kävely pysähdy töksähtäen eikä kierrä kohdetta.
        const want = MOOSE.walkSpeed[m.sex] * m.gait * (wounded ? 0.7 : 1);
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
    if (wounded) {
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
