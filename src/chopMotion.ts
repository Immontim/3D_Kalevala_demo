// Halonhakkuun liike (urho pihalla). Puhdas moduuli: `folk.ts` lukee tästä kirveen paikan, vartalon
// kumarruksen ja käsien otteet ja ratkaisee kädet käänteiskinematiikalla, `yardChores.ts` halkaisee
// halon iskun hetkellä, nostaa uuden pölkylle kumarruksessa ja jättää kirveen pölkkyyn samaan asentoon.
//
// Vaiheet ja ajat on mitattu halonhakkuuvideosta: oikea käsi pitää varren päästä koko ajan, vasen
// nostaa läheltä terää ja liukuu noston aikana oikean viereen. Iskussa kädet vetävät ensin alas ja
// terä jää jälkeen; se napsahtaa vasta lopussa halon läpi pölkkyyn.
//
// Koordinaatit hahmon juuren kehyksessä (m): x vasemmalle, y ylös, z eteen. `haft` on varren kulma
// pystysuorasta (rad): 0 = terä suoraan ylhäällä, + = eteen ja alas, − = taakse. `swing` kääntää
// varren vaakatasossa vasemmalle (nosto vartalon edestä).

export interface ChopPose {
  /** Oikean käden ote varrella (kirveen origo). */
  x: number; y: number; z: number;
  haft: number;
  swing: number;
  /** Vasemman käden paikka varrella oikeasta terään päin (m). */
  slide: number;
  /** Vasen käsi varrella 1, irti 0. */
  left: number;
  /** Ylävartalon kallistus eteen (rad, negatiivinen = taakse). */
  lean: number;
  /** Lantion lasku polvista (m). */
  crouch: number;
  /** Kumarrus uutta haloa varten 0..1: vasen käsi laskee halon pölkylle. */
  bend: number;
}

/** Halottavan halon mitat (m). */
export const LOG = { r: 0.11, h: 0.3 } as const;

/** Halkaistava halo hahmon juuren kehyksessä: yläpinnan korkeus, halon pituus ja etäisyys. */
export interface ChopTarget { x: number; top: number; log: number; z: number }

/** Kirveen terän keskikohta otteesta: varren suuntaan ja terän suuntaan (`kirves_parta`). */
export const AXE_EDGE = { along: 0.54, out: 0.162 } as const;

export const CHOP = {
  /** Varren kulma ylhäällä: yli 45° takaviistoon, jolloin ranteet pysyvät suorina. */
  top: -0.9,
  /** Varren kulma, kun terä osuu halon päähän ja kun se on pölkyssä. */
  contact: 1.5, strike: 1.85,
  /** Vaiheiden kestot (s). */
  stuck: 0.4, lower: 0.6, bend: 1.1, raise: 1.1, hold: 0.12, swing: 0.25, follow: 0.04,
  /** Uusi halo ilmestyy pölkylle tässä kohdassa kumarrusta (osuus 0..1). */
  placeAt: 0.5,
  /** Terä uppoaa pölkkyyn (m). */
  bite: 0.025,
  /** Terä vetäytyy halon läpi mennessään kohti hakkaajaa (m). */
  draw: 0.08,
  /** Vasemman käden paikka varrella, kun kädet ovat vierekkäin (m). */
  handGap: 0.1,
} as const;

// Kierros alkaa siitä, että kirves on pölkyssä: sama asento kuin odottavalla kirveellä.
const T_BEND = CHOP.stuck + CHOP.lower;
const T_RAISE = T_BEND + CHOP.bend;
const T_TOP = T_RAISE + CHOP.raise;
const T_SWING = T_TOP + CHOP.hold;
/** Iskun hetki (terä osuu halon päähän) kierroksen alusta (s). */
export const CHOP_STRIKE_AT = T_SWING + CHOP.swing;
/** Yhden halon kierroksen kesto (s). */
export const CHOP_PERIOD = CHOP_STRIKE_AT + CHOP.follow;
/** Uuden halon hetki kierroksen alusta (s). */
export const CHOP_PLACE_AT = T_BEND + CHOP.bend * CHOP.placeAt;
/** Ylhäällä pysähtymisen alku (s). */
export const CHOP_TOP_AT = T_TOP;
/** Kohta, josta kesken jäänyt työ jatkuu: kirves kädessä sivulla, kumarrus alkaa. */
export const CHOP_RESUME_AT = T_BEND;

/** Onko kirves tällä hetkellä pölkyssä, niin että siitä voi irrottaa otteen ja lähteä. */
export function axeLodged(time: number): boolean {
  return phase(time) < CHOP.stuck * 0.6;
}

function phase(time: number) { return ((time % CHOP_PERIOD) + CHOP_PERIOD) % CHOP_PERIOD; }

/** Otteen paikka, kun terän keskikohta on korkeudella `y` etäisyydellä `z` ja varsi kulmassa `haft`. */
function gripFor(haft: number, y: number, z: number) {
  const c = Math.cos(haft), s = Math.sin(haft);
  return { y: y - (c * AXE_EDGE.along - s * AXE_EDGE.out), z: z - (s * AXE_EDGE.along + c * AXE_EDGE.out) };
}

type Key = [t: number, pose: ChopPose];
const CHANNELS = ["x", "y", "z", "haft", "swing", "slide", "left", "lean", "crouch", "bend"] as const;

function keys(target: ChopTarget): Key[] {
  // Terä tulee kaaressa halon läpi ja uppoaa pölkkyyn hieman hakkaajan puolelle.
  const hit = gripFor(CHOP.contact, target.top, target.z);
  const low = gripFor(CHOP.strike, target.top - target.log - CHOP.bite, target.z - CHOP.draw);
  const gap = CHOP.handGap, x = target.x;
  const side = { x: -0.34, y: 0.92, z: 0.1, haft: 2, swing: 0, slide: 0.3, left: 0 };
  const stuck: ChopPose = { x, ...low, haft: CHOP.strike, swing: 0, slide: gap, left: 1, lean: 0.7, crouch: 0.05, bend: 0 };
  const top: ChopPose = { x, y: 1.86, z: 0.1, haft: CHOP.top, swing: 0, slide: gap, left: 1, lean: -0.14, crouch: 0, bend: 0 };
  // Asennot on haettu niin, että ranteet pysyvät lähes suorina (nyrkin otekanava on 79° kyynärvarteen).
  return [
    [0, stuck],
    [CHOP.stuck * 0.7, stuck],
    // Irrotus ylös ja kohti vartaloa, sitten kirves oikealle sivulle.
    [CHOP.stuck, { ...stuck, y: low.y + 0.07, z: low.z - 0.02, haft: CHOP.strike - 0.08, lean: 0.5, crouch: 0.035 }],
    [T_BEND, { ...side, lean: 0.14, crouch: 0.01, bend: 0 }],
    [CHOP_PLACE_AT, { ...side, lean: 0.8, crouch: 0.06, bend: 1 }],
    [T_RAISE, { ...side, lean: 0.14, crouch: 0.01, bend: 0 }],
    // Vasen käsi tarttuu varteen terän läheltä, ja kirves nousee vartalon edestä.
    [T_RAISE + 0.36, { x: x - 0.14, y: 0.95, z: 0.26, haft: 1.2, swing: 0.6, slide: 0.3, left: 1, lean: 0.08, crouch: 0, bend: 0 }],
    [T_RAISE + 0.62, { x: x - 0.04, y: 1.18, z: 0.4, haft: 0.6, swing: 0.3, slide: 0.22, left: 1, lean: 0.02, crouch: 0, bend: 0 }],
    [T_RAISE + 0.86, { x, y: 1.58, z: 0.38, haft: -0.3, swing: 0, slide: 0.14, left: 1, lean: -0.05, crouch: 0, bend: 0 }],
    [T_TOP, top],
    [T_SWING, top],
    // Kädet johtavat, terä jää jälkeen.
    [T_SWING + 0.11, { x, y: 1.66, z: 0.38, haft: -0.7, swing: 0, slide: gap, left: 1, lean: 0.06, crouch: 0, bend: 0 }],
    [T_SWING + 0.18, { x, y: 1.3, z: 0.47, haft: 0.25, swing: 0, slide: gap, left: 1, lean: 0.28, crouch: 0.015, bend: 0 }],
    [CHOP_STRIKE_AT, { x, ...hit, haft: CHOP.contact, swing: 0, slide: gap, left: 1, lean: 0.5, crouch: 0.035, bend: 0 }],
    [CHOP_PERIOD, stuck],
  ];
}

/** Avaimen kulmakerroin: ei ylitä naapuriavaimia (monotoninen kuutiokäyrä, Fritsch–Carlson). */
function slope(k: readonly Key[], i: number, c: typeof CHANNELS[number]) {
  if (i === 0) return 0;
  const sec = (a: number) => (k[a + 1][1][c] - k[a][1][c]) / (k[a + 1][0] - k[a][0]);
  if (i === k.length - 1) return sec(i - 1);         // isku pysähtyy pölkkyyn kerralla, ei hidastuen
  const a = sec(i - 1), b = sec(i);
  return a * b <= 0 ? 0 : 2 * a * b / (a + b);
}

/** Kirveen ja vartalon asento hetkellä `time` (s kierroksen alusta, jatkuu kierroksesta toiseen). */
export function chopPose(time: number, target: ChopTarget): ChopPose {
  const t = phase(time), k = keys(target);
  let i = 0;
  while (i < k.length - 2 && t >= k[i + 1][0]) i++;
  const [t0, a] = k[i], [t1, b] = k[i + 1];
  const h = t1 - t0, u = (t - t0) / h, u2 = u * u, u3 = u2 * u;
  const out = { ...a };
  for (const c of CHANNELS) {
    out[c] = (2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * h * slope(k, i, c)
      + (3 * u2 - 2 * u3) * b[c] + (u3 - u2) * h * slope(k, i + 1, c);
  }
  return out;
}

/** Varren suunta otteesta terään ja terän suunta hahmon juuren kehyksessä. */
export function axeAxes(pose: Pick<ChopPose, "haft" | "swing">) {
  const c = Math.cos(pose.haft), s = Math.sin(pose.haft), sx = Math.sin(pose.swing), cz = Math.cos(pose.swing);
  return { haft: { x: s * sx, y: c, z: s * cz }, blade: { x: c * sx, y: -s, z: c * cz } };
}
