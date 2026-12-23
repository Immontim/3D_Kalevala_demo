import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import charactersUrl from "../assets/characters.glb?url";
import villagersFUrl from "../assets/villagers_f.glb?url";
import pohjaTanakkaUrl from "../assets/pohja_tanakka.glb?url";
import pohjaHoikkaUrl from "../assets/pohja_hoikka.glb?url";
import pohjaDressUrl from "../assets/pohja_dress.glb?url";
import kirveetUrl from "../assets/kirveet.glb?url";
import tikariUrl from "../assets/tikari.glb?url";
import glovesUrl from "../assets/gloves.glb?url";
import shoesUrl from "../assets/shoes.glb?url";
import heroTunicUrl from "../assets/hero_tunic.glb?url";
import heroWrapsUrl from "../assets/hero_wraps.glb?url";
import heroSwordUrl from "../assets/hero_sword.glb?url";
import heroFaceUrl from "../assets/hero_face.glb?url";
import heroGripUrl from "../assets/hero_grip.glb?url";
import heroGripShieldUrl from "../assets/hero_grip_shield.glb?url";
import heroBeltUrl from "../assets/hero_belt.glb?url";
import heroShieldUrl from "../assets/hero_shield.glb?url";
import { FINGER_OPEN, loadGltf } from "./folk";
import type { Loadout } from "./combat";
import { SIDESTEP, sidestepPose } from "./sidestep";
import { landedFoot, wetFootfall } from "./summerRain";
import { ARCHERY } from "./hunt/archery";
import { SHIELD_HOLES, segmentEllipsoid, shieldNotchAt } from "./projectileTargets";

// Blenderissä mallinnettu luurankohahmo, jota ohjataan koodilla: asennot (Pose) ovat
// nivelkulmia, joita kohti hahmo pehmeästi liukuu. Valmiita animaatioleikkeitä ei ole.

export interface Pose {
  spineYaw: number;
  spinePitch: number;
  rShX: number;
  rShZ: number;
  rEl: number;
  rHandX: number;
  rHandY: number;
  lShX: number;
  lShZ: number;
  lEl: number;
  crouch: number;
  headPitch: number;
  /** Haara-asento: vasen jalka eteen, oikea taakse (rad). Negatiivinen = oikea jalka edessä. */
  stride: number;
}

const KEYS = Object.keys({
  spineYaw: 0, spinePitch: 0, rShX: 0, rShZ: 0, rEl: 0, rHandX: 0, rHandY: 0,
  lShX: 0, lShZ: 0, lEl: 0, crouch: 0, headPitch: 0, stride: 0,
} satisfies Pose) as (keyof Pose)[];

/** Jalan asento kaatuneena: reiden kierto eteen (x), ulkokierto (y) ja loitonnus (z) sekä polven koukistus. */
export interface FallenLeg { x: number; y: number; z: number; knee: number; }

/**
 * Kaatuneen asento. Hahmo makaa selällään tai vatsallaan, ja raajat lepäävät maan tasossa.
 * Kädet ja selkä ovat tavallisia asentokenttiä; lisäksi tulevat jalat, selän sivutaivutus ja
 * pään kääntö, joita taisteluasennot eivät tarvitse.
 */
export interface FallenPose {
  name: string;
  /** true = vatsallaan (kaatuu eteenpäin), false = selällään. */
  prone: boolean;
  /** Vartalon keskilinjan korkeus maasta makuulla (m). */
  lift: number;
  /** Vartalon kierto pystyakselin ympäri kaatuessa (rad), jotta kaikki eivät kaadu samaan suuntaan. */
  bodyYaw: number;
  pose: Pose;
  /** Selän sivutaivutus (rad). */
  spineRoll: number;
  /** Pään kääntö sivulle (rad). */
  headYaw: number;
  legL: FallenLeg;
  legR: FallenLeg;
}

// Käsien loitonnus: oikea käsi negatiivinen, vasen positiivinen. Noin 1,57 = suoraan sivulle,
// yli sen = pään yläpuolelle. shX > 0 vie kättä selän puolelle eli selällään maata kohti.
export const FALLEN: FallenPose[] = [
  {
    name: "selällään, polvi koholla", prone: false, lift: 0.13, bodyYaw: 0.25,
    pose: {
      spineYaw: 0.1, spinePitch: -0.06, rShX: 0.1, rShZ: -1.0, rEl: -0.2, rHandX: 0, rHandY: 0,
      lShX: 0.08, lShZ: 2.2, lEl: -0.25, crouch: 0, headPitch: -0.1, stride: 0,
    },
    spineRoll: 0.1, headYaw: 0.7,
    legL: { x: 0.02, y: 0.35, z: 0.3, knee: 0.08 },
    legR: { x: -0.5, y: -0.1, z: -0.12, knee: 1.0 },
  },
  {
    name: "selällään, suorana", prone: false, lift: 0.13, bodyYaw: -0.3,
    pose: {
      spineYaw: -0.08, spinePitch: -0.04, rShX: 0.12, rShZ: -0.5, rEl: -0.15, rHandX: 0, rHandY: 0,
      lShX: 0.12, lShZ: 0.75, lEl: -0.2, crouch: 0, headPitch: -0.15, stride: 0,
    },
    spineRoll: -0.2, headYaw: -0.8,
    legL: { x: 0.0, y: 0.2, z: 0.16, knee: 0.05 },
    legR: { x: 0.02, y: -0.5, z: -0.34, knee: 0.1 },
  },
  {
    name: "selällään, käsi pään yllä", prone: false, lift: 0.13, bodyYaw: 0.1,
    pose: {
      spineYaw: 0.12, spinePitch: -0.05, rShX: 0.08, rShZ: -2.4, rEl: -0.3, rHandX: 0, rHandY: 0,
      lShX: 0.1, lShZ: 0.9, lEl: -0.15, crouch: 0, headPitch: -0.12, stride: 0,
    },
    spineRoll: 0.18, headYaw: -0.5,
    legL: { x: -0.4, y: 0.15, z: 0.2, knee: 0.8 },
    legR: { x: 0.02, y: -0.3, z: -0.22, knee: 0.06 },
  },
  {
    name: "vatsallaan", prone: true, lift: 0.14, bodyYaw: -0.2,
    pose: {
      spineYaw: 0.1, spinePitch: 0.04, rShX: -0.1, rShZ: -2.1, rEl: -0.2, rHandX: 0, rHandY: 0,
      lShX: -0.1, lShZ: 0.7, lEl: -0.15, crouch: 0, headPitch: 0.05, stride: 0,
    },
    spineRoll: 0.12, headYaw: 1.1,
    legL: { x: -0.02, y: 0.3, z: 0.14, knee: 0.05 },
    legR: { x: -0.02, y: -0.2, z: -0.3, knee: 0.25 },
  },
];

/** Tartunnan ojennus: kuinka kauas pystystä (rad) kädet nousevat eteen. 1,05 rad = 60°. */
const REACH = 1.05;

export const POSES: Record<string, Pose> = {
  // Lepoasento: kädet rennosti sivuilla, ase poissa kädestä.
  rest: {
    spineYaw: 0, spinePitch: 0.02, rShX: 0.05, rShZ: -0.17, rEl: -0.32, rHandX: 0.1, rHandY: 0,
    lShX: 0.05, lShZ: 0.17, lEl: -0.32, crouch: 0, headPitch: 0, stride: 0.04,
  },
  // Keihäsmiehen rauhan asento: keihäs kannetaan oikeassa kädessä (SPEAR_HOLD), vasen käsi on vapaa.
  restSpear: {
    spineYaw: 0.05, spinePitch: 0.02, rShX: 0.05, rShZ: -0.17, rEl: -0.32, rHandX: 0.1, rHandY: 0,
    lShX: 0.05, lShZ: 0.17, lEl: -0.32, crouch: 0, headPitch: 0, stride: 0.04,
  },
  // Rauhan eleet. Puhe (vilkutus): oikea käsi nousee, kämmen hartiatasolle sivulle-eteen, kyynärpää
  // alhaalla. Käytä (tartu): molemmat kädet ojentuvat eteen alaviistoon (REACH_DEG pystystä) ja vedetään vatsalle.
  waveUp: {
    spineYaw: -0.08, spinePitch: 0.0, rShX: -0.3, rShZ: -0.95, rEl: -1.95, rHandX: 0, rHandY: 0,
    lShX: 0.05, lShZ: 0.17, lEl: -0.32, crouch: 0, headPitch: 0.04, stride: 0.04,
  },
  useReach: {
    spineYaw: 0, spinePitch: 0.2, rShX: -REACH, rShZ: -0.14, rEl: -0.28, rHandX: 0.1, rHandY: 0,
    lShX: -REACH, lShZ: 0.14, lEl: -0.28, crouch: 0.05, headPitch: 0.16, stride: 0.04,
  },
  usePull: {
    spineYaw: 0, spinePitch: 0.1, rShX: -0.5, rShZ: -0.12, rEl: -1.45, rHandX: 0.1, rHandY: 0,
    lShX: -0.5, lShZ: 0.12, lEl: -1.45, crouch: 0.05, headPitch: 0.08, stride: 0.04,
  },
  // Aseen vaihto: oikea käsi käy selän/huotran kautta; varustus vaihtuu liikkeen lopussa.
  weaponSwitch: {
    spineYaw: -0.22, spinePitch: 0.08, rShX: -1.8, rShZ: -0.72, rEl: -1.5, rHandX: -0.25, rHandY: 0.3,
    lShX: -0.45, lShZ: 0.34, lEl: -1.0, crouch: 0.05, headPitch: 0.03, stride: 0.08,
  },
  guard: {
    spineYaw: -0.15, spinePitch: 0.08, rShX: -0.55, rShZ: -0.15, rEl: -1.15, rHandX: 0.95, rHandY: 0,
    lShX: -0.5, lShZ: 0.25, lEl: -1.3, crouch: 0.06, headPitch: 0, stride: 0.22,
  },
  windup: {
    spineYaw: -0.75, spinePitch: -0.05, rShX: -2.7, rShZ: -0.55, rEl: -1.0, rHandX: -0.3, rHandY: 0,
    lShX: -0.9, lShZ: 0.4, lEl: -0.6, crouch: 0.12, headPitch: 0, stride: 0.1,
  },
  strike: {
    spineYaw: 0.7, spinePitch: 0.35, rShX: -0.9, rShZ: 0.55, rEl: -0.15, rHandX: 0.35, rHandY: 0,
    lShX: -0.2, lShZ: 0.6, lEl: -0.4, crouch: 0.18, headPitch: 0.1, stride: 0.42,
  },
  block: {
    spineYaw: 0.05, spinePitch: 0.02, rShX: -1.5, rShZ: -0.35, rEl: -1.25, rHandX: 0.2, rHandY: 1.55,
    lShX: -1.4, lShZ: 0.5, lEl: -1.4, crouch: 0.1, headPitch: 0.05, stride: 0.2,
  },
  stagger: {
    spineYaw: -0.4, spinePitch: -0.45, rShX: -0.6, rShZ: -0.9, rEl: -0.3, rHandX: 0.5, rHandY: 0,
    lShX: -0.5, lShZ: 0.9, lEl: -0.3, crouch: 0.15, headPitch: -0.4, stride: -0.12,
  },
  rooted: {
    spineYaw: 0.2, spinePitch: 0.2, rShX: -2.4, rShZ: -0.8, rEl: -0.5, rHandX: 0.4, rHandY: 0,
    lShX: -2.5, lShZ: 0.8, lEl: -0.5, crouch: 0, headPitch: -0.3, stride: 0,
  },
  // Raskas isku: miekka pään yli ja alas.
  heavyWindup: {
    spineYaw: -0.25, spinePitch: -0.22, rShX: -2.95, rShZ: -0.2, rEl: -1.35, rHandX: -0.55, rHandY: 0,
    lShX: -0.9, lShZ: 0.35, lEl: -0.8, crouch: 0.08, headPitch: -0.1, stride: 0.12,
  },
  heavyStrike: {
    spineYaw: 0.35, spinePitch: 0.55, rShX: -0.8, rShZ: 0.2, rEl: -0.1, rHandX: 0.55, rHandY: 0,
    lShX: -0.1, lShZ: 0.55, lEl: -0.5, crouch: 0.26, headPitch: 0.15, stride: 0.5,
  },
  // Kilpityöntö: kilpi vedetään rintaa vasten ja työnnetään eteen.
  bashWindup: {
    spineYaw: 0.4, spinePitch: 0.1, rShX: -0.3, rShZ: -0.35, rEl: -1.1, rHandX: 0.9, rHandY: 0,
    lShX: -0.3, lShZ: 0.35, lEl: -1.7, crouch: 0.16, headPitch: 0, stride: 0.15,
  },
  bashStrike: {
    spineYaw: -0.55, spinePitch: 0.3, rShX: 0.1, rShZ: -0.45, rEl: -0.9, rHandX: 0.9, rHandY: 0,
    lShX: -1.35, lShZ: 0.1, lEl: -0.3, crouch: 0.2, headPitch: 0.05, stride: 0.5,
  },
  // Sivallus: miekka viedään oikealle sivulle ja vedetään vaakaan vartalon poikki.
  // Lataus: vartalo kiertyy reilusti oikealle, käsi viedään taakse ja paino takajalalle.
  // Isku: tukiaskel eteen (stride kasvaa) ja terä vedetään koko vartalon kierrolla poikki.
  slashWindup: {
    spineYaw: -1.2, spinePitch: -0.02, rShX: 0.45, rShZ: -1.4, rEl: -0.55, rHandX: 2.4, rHandY: 0,
    lShX: -0.9, lShZ: 0.2, lEl: -0.8, crouch: 0.18, headPitch: 0, stride: 0,
  },
  slashStrike: {
    spineYaw: 0.95, spinePitch: 0.24, rShX: -1.25, rShZ: 0.75, rEl: -0.25, rHandX: 1.3, rHandY: 0.5,
    lShX: -0.3, lShZ: 0.6, lEl: -0.5, crouch: 0.24, headPitch: 0.05, stride: 0.66,
  },
  // Pisto: kahva vedetään kylkeen terä edellä ja työnnetään suoraan eteen.
  // Lataus: paino takajalalle ja kahva selvästi taakse. Pisto: pitkä tukiaskel eteen.
  thrustWindup: {
    spineYaw: -0.95, spinePitch: 0, rShX: 0.85, rShZ: -0.25, rEl: -2.1, rHandX: 1.45, rHandY: 0,
    lShX: -1.2, lShZ: 0.1, lEl: -0.4, crouch: 0.2, headPitch: 0, stride: 0,
  },
  thrustStrike: {
    spineYaw: 0.6, spinePitch: 0.36, rShX: -1.35, rShZ: 0.1, rEl: -0.1, rHandX: 1.45, rHandY: 0,
    lShX: 0.2, lShZ: 0.5, lEl: -0.6, crouch: 0.27, headPitch: 0.05, stride: 0.74,
  },
  // Torjunnat aseella: block = ylätorjunta (terä vaakasuoraan pään yllä),
  // blockSide = sivutorjunta (terä pystyssä kyljellä), blockThrust = piston ohjaus sivuun (terä alaviistoon).
  blockSide: {
    spineYaw: -0.25, spinePitch: 0.02, rShX: -0.9, rShZ: -0.55, rEl: -1.2, rHandX: 0.5, rHandY: 0.3,
    lShX: -0.6, lShZ: 0.3, lEl: -1.2, crouch: 0.1, headPitch: 0, stride: 0.2,
  },
  blockThrust: {
    spineYaw: 0.25, spinePitch: 0.05, rShX: -1.1, rShZ: 0.2, rEl: -0.9, rHandX: 2.7, rHandY: 0.5,
    lShX: -0.5, lShZ: 0.4, lEl: -1.0, crouch: 0.12, headPitch: 0.05, stride: 0.2,
  },
  // Laulu: kädet levitettyinä sivuille, miekka käden jatkeena, kilpi sivulla, pää hieman takakenossa.
  sing: {
    spineYaw: 0, spinePitch: -0.12, rShX: 0, rShZ: -1.12, rEl: -0.2, rHandX: 1.57, rHandY: 0,
    lShX: 0, lShZ: 1.12, lEl: -0.2, crouch: 0.02, headPitch: -0.32, stride: 0.05,
  },
  // Jousi (metsästys). Kanto: jousi vasemmassa kädessä kyljellä, lavat eteen-taakse.
  bowCarry: {
    spineYaw: 0, spinePitch: 0.02, rShX: 0.05, rShZ: -0.17, rEl: -0.32, rHandX: 0.1, rHandY: 0,
    lShX: -0.15, lShZ: 0.2, lEl: -0.55, crouch: 0, headPitch: 0, stride: 0.04,
  },
  // Tähtäys: vasen käsi suorana eteen (jousi pystyssä), oikea käsi jänteellä nuolen perässä.
  bowAim: {
    spineYaw: 0, spinePitch: 0.02, rShX: -1.35, rShZ: -0.35, rEl: -1.55, rHandX: 0, rHandY: 0,
    lShX: -1.55, lShZ: 0.08, lEl: -0.06, crouch: 0.04, headPitch: 0, stride: 0.16,
  },
  // Täysi jännitys: oikea käsi vedetty poskelle, kyynärpää olkapään korkeudella taakse.
  bowDraw: {
    spineYaw: 0, spinePitch: 0.02, rShX: -1.45, rShZ: -1.0, rEl: -2.5, rHandX: 0, rHandY: 0,
    lShX: -1.58, lShZ: 0.08, lEl: -0.02, crouch: 0.05, headPitch: 0, stride: 0.18,
  },
};

const bowOut: Pose = { ...POSES.bowAim };
/** Jousen asento: aim 0..1 (kanto -> tähtäys), draw 0..1 (jännitys) ja pystykulma elev (rad, + = ylös). */
export function bowPose(aim: number, draw: number, elev: number): Pose {
  const a = POSES.bowCarry, b = POSES.bowAim, c = POSES.bowDraw;
  for (const key of KEYS) {
    const aimed = b[key] + (c[key] - b[key]) * draw;
    bowOut[key] = a[key] + (aimed - a[key]) * aim;
  }
  // Kädet nousevat ja laskevat tähtäyskulman mukana; selkä taipuu vähän.
  bowOut.lShX -= elev * 0.85 * aim;
  bowOut.rShX -= elev * 0.85 * aim;
  bowOut.spinePitch -= elev * 0.15 * aim;
  return bowOut;
}

/** Rauhan eleet. Aika t alkaa eleen alusta (s). Palauttaa asennon, johon hahmo liukuu. */
export type Gesture = "talk" | "use";
export const GESTURE_TIME: Record<Gesture, { total: number; effectAt: number }> = {
  // Nosto 0,28 s, yksi vilkutus 0,6 s, lasku 0,32 s. Puhe kuuluu, kun käsi on ylhäällä.
  talk: { total: 1.2, effectAt: 0.3 },
  // Ojennus 0,3 s, pito 0,1 s, veto 0,35 s, lasku 0,25 s. Tartunta tapahtuu ojennuksen lopussa.
  use: { total: 1.0, effectAt: 0.3 },
};
const blend = (a: Pose, b: Pose, k: number, out: Pose) => {
  for (const key of KEYS) out[key] = a[key] + (b[key] - a[key]) * k;
  return out;
};
const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
const gestureOut: Pose = { ...POSES.rest };
const gestureTmp: Pose = { ...POSES.rest };
export function gesturePose(kind: Gesture, t: number, hand: "R" | "L" = "R"): Pose {
  const rest = POSES.rest;
  if (kind === "talk") {
    const T = GESTURE_TIME.talk;
    const raise = ease(t / 0.28), lower = ease((t - (T.total - 0.32)) / 0.32);
    blend(rest, POSES.waveUp, raise * (1 - lower), gestureOut);
    // Yksi vilkutus: käsi heilahtaa ulos ja takaisin kyynärvarren kääntyessä mukana.
    const wt = (t - 0.28) / 0.6;
    const wave = wt > 0 && wt < 1 ? Math.sin(wt * Math.PI * 2) : 0;
    gestureOut.rShZ -= wave * 0.26;
    gestureOut.rHandY += wave * 0.3;
    gestureOut.rEl += wave * 0.1;
    return hand === "R" ? gestureOut : mirrorArms(gestureOut);
  }
  const reach = ease(t / 0.3), pull = ease((t - 0.4) / 0.35), lower = ease((t - 0.75) / 0.25);
  blend(rest, POSES.useReach, reach, gestureTmp);
  blend(gestureTmp, POSES.usePull, pull, gestureOut);
  return blend(gestureOut, rest, lower, gestureTmp);
}
/** Vasen käsi tekee eleen: oikean ja vasemman käden kentät vaihdetaan (kyynärpään taivutus ja loitonnus peilataan). */
/** Onko asento jokin eleen jatkuvasti uusiutuva asento (gesturePose). */
const isGesturePose = (p: Pose) => p === gestureOut || p === gestureTmp;
const SWORD_GESTURE_ARM: Partial<Pose> = {
  rShX: POSES.guard.rShX, rShZ: POSES.guard.rShZ, rEl: POSES.guard.rEl,
  rHandX: POSES.guard.rHandX, rHandY: POSES.guard.rHandY,
};
const BOW_GESTURE_ARM: Partial<Pose> = {
  lShX: POSES.bowCarry.lShX, lShZ: POSES.bowCarry.lShZ, lEl: POSES.bowCarry.lEl,
};

function mirrorArms(p: Pose): Pose {
  const o = gestureTmp;
  Object.assign(o, p);
  o.lShX = p.rShX; o.lShZ = -p.rShZ; o.lEl = p.rEl;
  o.rShX = p.lShX; o.rShZ = -p.lShZ; o.rEl = p.lEl;
  o.spineYaw = -p.spineYaw;
  return o;
}

export type CharacterId = "hero" | "urho" | "pohja" | "kulkukauppias" | "matkamies" | "matkanainen";
/** Matkaväen hahmo (docs/TRAVELLERS_INTEGRATION.md) taistelijana: oma malli, jonka osat ja värit valitsee `dress`. */
export interface TravellerBody {
  url: string;
  /** Piilottaa pois jäävät osat ja värjää asun. Kutsutaan kerran mallin kloonille. */
  dress(root: THREE.Object3D): { dispose(): void };
}
export type { Loadout };
/** Pohjan soturin vartalo omasta tiedostostaan (docs/POHJA_WARRIORS.md): tanakka 1,58 m, hoikka 1,86 m. */
export type PohjaBuild = "tanakka" | "hoikka";
export const POHJA_BUILDS: readonly PohjaBuild[] = ["tanakka", "hoikka"];
/** Nutun väri uusilla Pohjan vartaloilla. */
export type PohjaTunic = "vaalea" | "tumma";
export const POHJA_TUNICS: readonly PohjaTunic[] = ["vaalea", "tumma"];
/** Kirves (assets/kirveet.glb): parrakas ja karjalainen leviäväterä. */
export type AxeModel = "parta" | "karjala";
export const AXE_MODELS: readonly AxeModel[] = ["parta", "karjala"];
const POHJA_URLS: Record<PohjaBuild, string> = { tanakka: pohjaTanakkaUrl, hoikka: pohjaHoikkaUrl };

export interface FighterLook {
  character: CharacterId;
  loadout: Loadout;
  /** Vain `pohja`: vartalo tiedostosta pohja_<build>.glb; puuttuva = characters.glb:n char_pohja. */
  build?: PohjaBuild;
  /** Uuden Pohjan vartalon nuttu (oletus tumma). Vanhalla char_pohjalla asu on kiinteä. */
  tunic?: PohjaTunic;
  /** Yhden käden ase on kirves miekan sijaan (varustus "sword" tai "sword_shield"); keihään kanssa ei vaikuta. */
  axe?: AxeModel;
  /**
   * Matkaväen vartalo (matkavaki.json). Varustuksella "spear" hän taistelee kävelysauvalla keihään ottein,
   * muuten sauva jätetään pois ja käteen tulee tikari (`dagger`) tai ei mitään (`unarmed`).
   */
  traveller?: TravellerBody;
  /** Pitkä puukko eli tikari (assets/tikari.glb) miekan tilalla; miekan kehys ja liikkeet. */
  dagger?: boolean;
  /** Ei asetta lainkaan (matkalaisparin nainen). */
  unarmed?: boolean;
  /** Naissankari: vartalo on jousineito (assets/villagers_f.glb) ilman jousta; aseet ja kypärä tulevat characters.glb:stä. */
  female?: boolean;
  /** Hero 2.0 -vertailu vain miessankarin pyöreälle kilvelle. */
  heroShield2?: boolean;
  /** Miessankarin varustevertailu. Taivaanrauta säilyttää oman teränsä. */
  heroGear2?: boolean;
  /** Väljä villatunika ja säärikääreet ilman päälle tulevia panssariosia. */
  heroBody2?: boolean;
  /** Miessankarin erillinen pää, joka pysyy samana miekan vedossa. */
  heroFace2?: boolean;
  /** Miekka on taivaanrautamiekka: oma Blender-malli, vanhoilla asseteilla värjätty varamalli. */
  skyIron?: boolean;
  /** Modulaariset varusteet. Rengaspaita ja säärisuojat vaikuttavat myös taistelulaskentaan. */
  helmet?: boolean;
  ringMail?: boolean;
  greaves?: boolean;
  shoes?: boolean;
  /** Nahkaiset taisteluhansikkaat (assets/gloves.glb) ja niiden väri. Vähentää vahinkoa kuten pelaajalla. */
  gloves?: GloveColour | null;
}

export type GloveColour = "brown" | "black";
/**
 * Hansikkaan nahan sävy (baseColorFactor nahkatekstuurin päälle). Ruskea on tiedoston oma sävy; musta on sama
 * luku kuin assets-src/blender/gloves.py:n BLACK, jolla esikatselukuvat tehtiin.
 */
export const GLOVE_TINT: Record<GloveColour, number> = { brown: 0xffffff, black: 0x211f1f };
const GLOVE_LEATHER = "G_Nahka";
const blackGloveMaterials = new WeakMap<THREE.Material, THREE.MeshStandardMaterial>();

// ---------- Blender-hahmot (assets/characters.glb) ----------
// Tiedostossa on yksi luuranko (RIG, 17 luuta), kolme hahmoa (char_hero, char_urho,
// char_pohja) ja varusteet (sword, spear, shield_*). Jokainen taistelija saa oman
// kloonin, josta jätetään näkyviin vain oma hahmo ja varusteet.
const BONE_NAMES = [
  "hips", "spine", "chest", "neck", "head",
  "upper_arm_L", "forearm_L", "hand_L", "upper_arm_R", "forearm_R", "hand_R",
  "thigh_L", "shin_L", "foot_L", "thigh_R", "shin_R", "foot_R",
] as const;
type BoneName = (typeof BONE_NAMES)[number];
const ARM_BONES = new Set<BoneName>(["upper_arm_L", "forearm_L", "hand_L", "upper_arm_R", "forearm_R", "hand_R"]);

const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);

/** Ranteen kierto, joka vie nyrkin otekanavan virtuaalikehyksen Z-akselille ja rystyset ranteen jatkeeksi. */
function gripWrist(grip: { c: THREE.Vector3; d: THREE.Vector3 }) {
  const wrist = new THREE.Quaternion().setFromUnitVectors(grip.d, Z_AXIS);
  const offset = grip.c.clone().applyQuaternion(wrist);
  return wrist.premultiply(new THREE.Quaternion().setFromAxisAngle(Z_AXIS, -Math.atan2(offset.x, -offset.y)));
}

const characterAssets = new GLTFLoader().loadAsync(charactersUrl);
/** Valmistuu, kun hahmomallit on ladattu. */
export const charactersReady: Promise<void> = characterAssets.then(() => undefined);
charactersReady.catch((e) => console.error("Hahmomallien lataus epäonnistui", e));

interface HeroClothing {
  face?: THREE.Object3D;
  grip?: THREE.Object3D;
  gripShield?: THREE.Object3D;
  tunic?: THREE.Object3D;
  wraps?: THREE.Object3D;
}

async function loadHeroClothing(look: FighterLook): Promise<HeroClothing> {
  const part = async (url: string) => {
    try {
      // Yksi uusi yritys ennen kuin sankarille jää vanha pää tai asu.
      return (await loadGltf(url).catch(() => loadGltf(url))).scene;
    } catch (error) {
      console.warn("Hero 2.0 -osa ei latautunut, käytetään alkuperäistä.", url, error);
      return undefined;
    }
  };
  const bareFist = !(look.axe || look.dagger || look.unarmed || look.loadout === "spear" || look.gloves);
  const [tunic, wraps, grip, gripShield, face] = await Promise.all([
    look.ringMail ? undefined : part(heroTunicUrl),
    look.greaves ? undefined : part(heroWrapsUrl),
    bareFist ? part(heroGripUrl) : undefined,
    bareFist && look.loadout === "sword_shield" ? part(heroGripShieldUrl) : undefined,
    look.heroFace2 ? part(heroFaceUrl) : undefined,
  ]);
  return { tunic, wraps, grip, gripShield, face };
}

function dressHero(clone: THREE.Object3D, bodyName: string, clothes: HeroClothing) {
  const parts = clone.getObjectByName(bodyName)?.children ?? [];
  function replace(source: THREE.Object3D | undefined, part: string, names: string[]) {
    if (!source) return;
    const originals = parts.filter(o => o instanceof THREE.Mesh && names.includes(o.material.name));
    if (originals.length !== names.length || !attachPart(clone, source, part, bodyName)) return false;
    for (const mesh of originals) mesh.visible = false;
    return true;
  }
  replace(clothes.wraps, "hero_wraps", ["C_Jersey"]);
  return replace(clothes.tunic, "hero_tunic", ["C_Linen", "C_Trim_diamond"]);
}

// Molemmissa C_Skin-verkoissa käsivarsien ja kaulan välissä on tyhjä väli
// (1,1–1,3 m lepoasennossa). Rajaa pinta kolmioindekseillä, älä muokkaa jaettua GLB:tä.
const limbGeometries = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
function limbsOnly(src: THREE.BufferGeometry) {
  const cached = limbGeometries.get(src);
  if (cached) return cached;
  const pos = src.getAttribute("position");
  const index = src.index;
  if (!index) return;
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    const limb = pos.getY(a) < 1.2;
    if (limb !== (pos.getY(b) < 1.2) || limb !== (pos.getY(c) < 1.2)) return;
    if (limb) kept.push(a, b, c);
  }
  if (!kept.length || kept.length === index.count) return;
  const geometry = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) geometry.setAttribute(name, attr);
  // Vanhan vaalean ihon sävy lähemmäs potretin päivetystä myös miekanvedossa.
  const color = src.getAttribute("color")?.clone();
  if (color) {
    for (let i = 0; i < color.count; i++) {
      color.setXYZ(i, color.getX(i) * 0.63, color.getY(i) * 0.48, color.getZ(i) * 0.42);
    }
    geometry.setAttribute("color", color);
  }
  geometry.setIndex(kept);
  limbGeometries.set(src, geometry);
  return geometry;
}

function attachHeroFace(clone: THREE.Object3D, source: THREE.Object3D, bodyName: string) {
  const body = clone.getObjectByName(bodyName);
  if (!body) return;
  const skin = body.children.filter((o): o is THREE.SkinnedMesh =>
    o instanceof THREE.SkinnedMesh && o.material.name === "C_Skin");
  const hair = body.children.find(o => o instanceof THREE.Mesh && o.material.name === "C_Hair");
  const limbs = skin.map(m => limbsOnly(m.geometry));
  if (!skin.length || !hair || limbs.some(g => !g)) {
    console.warn("Sankarin ihoa ei voitu jakaa, säilytetään alkuperäinen pää.");
    return;
  }
  if (!attachPart(clone, source, ["hero_face", "hero_hair"], bodyName)) return;
  hair.visible = false;
  skin.forEach((m, i) => { m.geometry = limbs[i]!; });
  return body.children.find((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.material.name === "Hero_scalp");
}

// Pohjan soturien vaatteet (pohja_dress.py): sama nuttu tummana ja vaaleana, väri ja nauhan rivi materiaalista.
const POHJA_DRESS = {
  /** Vyön keskikorkeus vartalon lepoasennossa (m): vanha vyö ja solki tunnistetaan siitä. */
  belt: { pohja: 1.0, tanakka: 0.93, hoikka: 1.13 },
  wool: { tumma: 0x645d57, vaalea: 0xb3a68f },
  /** Rengaspaidan sävy pelin valossa: lämmin perusväri kumoaa taivaan sinen, joka muuten värjää teräksen. */
  mail: { color: 0xe8d8c4, env: 0.65, roughness: 0.75, normal: 1.3 },
  /** Kypärän vanha verteksiväri on lähes musta; kerroin nostaa sen raudan harmaaksi. */
  helmet: [2.9, 2.5, 2.0],
};
type PohjaBody = keyof typeof POHJA_DRESS.belt;
const pohjaMaterials = new Map<string, THREE.MeshStandardMaterial>();

function pohjaMaterial(src: THREE.MeshStandardMaterial, tunic: PohjaTunic) {
  const key = `${src.name}/${tunic}`;
  let mat = pohjaMaterials.get(key);
  if (mat) return mat;
  mat = src.clone();
  if (src.name === "Pohja_wool") mat.color.setHex(POHJA_DRESS.wool[tunic]);
  if (src.name === "Pohja_trim" && tunic === "vaalea") {
    // Nauha-atlaksen ylärivi (glTF: v kasvaa alaspäin).
    for (const slot of ["map", "normalMap", "roughnessMap", "metalnessMap"] as const) {
      const tex = mat[slot]?.clone();
      if (!tex) continue;
      tex.offset.y -= 0.5;
      mat[slot] = tex;
    }
  }
  if (src.name === "Pohja_mail") {
    mat.color.setHex(POHJA_DRESS.mail.color);
    mat.roughness = POHJA_DRESS.mail.roughness;
    mat.normalScale.setScalar(POHJA_DRESS.mail.normal);
    for (const tex of [mat.map, mat.normalMap, mat.roughnessMap]) if (tex) tex.anisotropy = 8;
  }
  pohjaMaterials.set(key, mat);
  return mat;
}

const beltless = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** Pinta ilman vyön korkeudella olevia yhtenäisiä kappaleita (vanha vyö ja solki). Kengät ja huotra jäävät. */
function withoutBelt(src: THREE.BufferGeometry, belt: number) {
  const cached = beltless.get(src);
  if (cached) return cached;
  const pos = src.getAttribute("position"), index = src.index;
  if (!index) return src;
  // Särmällä jaetut verteksit ovat eri indeksejä samassa paikassa.
  const ids = new Map<string, number>(), at: number[] = [], up: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => Math.round(v * 1e4)).join();
    if (!ids.has(key)) { ids.set(key, up.length); up.push(up.length); }
    at.push(ids.get(key)!);
  }
  const top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < index.count; i += 3) {
    const a = top(at[index.getX(i)]);
    up[top(at[index.getX(i + 1)])] = a;
    up[top(at[index.getX(i + 2)])] = a;
  }
  const box = new Map<number, THREE.Box3>(), p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const k = top(at[i]);
    if (!box.has(k)) box.set(k, new THREE.Box3());
    box.get(k)!.expandByPoint(p.fromBufferAttribute(pos, i));
  }
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const b = box.get(top(at[index.getX(i)]))!;
    const isBelt = b.min.y > belt - 0.08 && b.max.y < belt + 0.08 && (b.max.x - b.min.x > 0.2 || Math.abs(b.max.x + b.min.x) < 0.1);
    if (!isBelt) kept.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) geometry.setAttribute(name, attr);
  geometry.setIndex(kept);
  beltless.set(src, geometry);
  return geometry;
}

/** Vaihtaa Pohjan soturin vanhat vaatteet uusiin. Jos jokin osa puuttuu, vanha asu jää kokonaan. */
function dressPohja(clone: THREE.Object3D, source: THREE.Object3D, body: PohjaBody, bodyName: string, look: FighterLook) {
  const base = clone.getObjectByName(bodyName);
  const parts = ["tunic", "legs", "belt", body === "pohja" || look.ringMail ? "mail" : "tunic_yla"].map((n) => `${body}_${n}`);
  const tunic = look.tunic ?? "tumma";
  if (!base || !attachPart(clone, source, parts, bodyName, (m) => pohjaMaterial(m, tunic))) return false;
  for (const o of base.children) {
    if (!(o instanceof THREE.Mesh)) continue;
    const name = (o.material as THREE.Material).name;
    if (/^C_(Mail|Wool|Jersey|Trim)/.test(name)) o.visible = false;
    if (name === "C_Leather" || name === "C_Metal") o.geometry = withoutBelt(o.geometry, POHJA_DRESS.belt[body]);
  }
  for (const n of ["mail", "nuttu_tumma", "nuttu_vaalea"]) clone.getObjectByName(`char_${body}_${n}`)?.removeFromParent();
  clone.getObjectByName(`helmet_${body}`)?.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const src = o.material as THREE.MeshStandardMaterial;
    let mat = pohjaMaterials.get("helmet");
    if (!mat) {
      mat = src.clone();
      mat.color.setRGB(...(POHJA_DRESS.helmet as [number, number, number]));
      pohjaMaterials.set("helmet", mat);
    }
    o.material = mat;
  });
  return true;
}

interface HeroGear {
  sword: THREE.Object3D;
  sheath: THREE.Object3D;
  belt: THREE.Object3D;
}

async function loadHeroGear(): Promise<HeroGear | undefined> {
  try {
    const [weapons, waist] = await Promise.all([loadGltf(heroSwordUrl), loadGltf(heroBeltUrl)]);
    const sword = weapons.scene.getObjectByName("hero_sword");
    const sheath = weapons.scene.getObjectByName("hero_sheath");
    const belt = waist.scene.getObjectByName("hero_belt");
    if (sword && sheath && belt) return { sword, sheath, belt };
    throw new Error("Varustesolmu puuttuu");
  } catch (error) {
    console.warn("Hero 2.0 -varusteet eivät latautuneet, käytetään alkuperäisiä.", error);
    return undefined;
  }
}

// char_build.py: char_hero_base sisältää vyön ja huotran omina nahka- ja metallipintoinaan.
// Vaihda koko pari vain, jos kaikki osat ja kiinnityspisteet löytyvät.
function attachHeroGear(rig: THREE.Object3D, body: THREE.Object3D | undefined, gear: HeroGear) {
  const hips = rig.getObjectByName("hips");
  const mount = rig.getObjectByName("mount_huotra");
  const old = body?.children.filter((o): o is THREE.Mesh =>
    o instanceof THREE.Mesh && ["C_Leather", "C_Metal"].includes(o.material.name));
  if (!hips || !mount || old?.length !== 2) {
    console.warn("Hero 2.0 -kiinnitys epäonnistui, käytetään alkuperäisiä varusteita.");
    return false;
  }
  for (const mesh of old) mesh.visible = false;
  hips.add(gear.belt.clone());
  // hero_belt.py:n ripustin. Siirrä myös huotrassa olevaa miekkaa samassa paikalliskehyksessä.
  mount.position.add(new THREE.Vector3(-0.03846, -0.006715, -0.002628).applyQuaternion(mount.quaternion));
  mount.rotateZ(Math.PI / 2);
  mount.add(gear.sheath.clone());
  return true;
}

let envMap: THREE.Texture | null = null;
const envTargets = new Set<THREE.MeshStandardMaterial>();
/** Ympäristökartta metallipinnoille (kypärä, rengaspanssari, terä); ilman sitä metalli näkyy mustana. */
export function setCharacterEnv(tex: THREE.Texture) {
  envMap = tex;
  for (const m of envTargets) { m.envMap = tex; m.needsUpdate = true; }
}

/**
 * Liittää hansikkaat (gloves.glb: `hanskat_<key>`) taistelijan vartaloon. Vartaloa ei muuteta: sormet, kämmen ja ote
 * pysyvät ennallaan, eikä hansikkaalla ole sormiluiden painoja (gloves.py tarkistaa).
 * key: hero, pohja (vanha char_pohja), f, tanakka tai hoikka.
 */
function attachGloves(clone: THREE.Object3D, source: THREE.Object3D, key: string, bodyName: string, colour: GloveColour) {
  attachPart(clone, source, `hanskat_${key}`, bodyName, (material) => {
    if (colour !== "black" || material.name !== GLOVE_LEATHER) return material;
    let black = blackGloveMaterials.get(material);
    if (!black) {
      black = material.clone();
      black.color.setHex(GLOVE_TINT.black);
      blackGloveMaterials.set(material, black);
    }
    return black;
  });
}

/**
 * Liittää erillisestä tiedostosta tulevan skinnatun varusteen (hansikkaat, kengät) taistelijan vartaloon. Kappale
 * sidotaan vartalon omaan luurankoon luiden nimien mukaan ja vartalon omilla käänteisillä sitomismatriiseilla, joten se
 * seuraa vartaloa kuten sen oma pinta. Palauttaa false, jos kappaletta ei voitu liittää.
 */
function attachPart(clone: THREE.Object3D, source: THREE.Object3D, partName: string | string[], bodyName: string,
  material: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial = (m) => m): boolean {
  const templates = [partName].flat().map(name => source.getObjectByName(name));
  let body: THREE.SkinnedMesh | null = null;
  clone.getObjectByName(bodyName)?.traverse((o) => {
    if (!body && (o as THREE.SkinnedMesh).isSkinnedMesh) body = o as THREE.SkinnedMesh;
  });
  const bodyMesh = body as THREE.SkinnedMesh | null;
  if (!bodyMesh?.parent) {
    console.warn(`Varustetta ${partName} ei voitu liittää vartaloon ${bodyName}`);
    return false;
  }
  const skeleton = bodyMesh.skeleton;
  // Varustetiedostossa on useita luurankoja, joten GLTFLoader yksilöi luiden nimet; alkuperäinen nimi on userData.name:ssa.
  const boneName = (b: THREE.Object3D) => (b.userData.name as string | undefined) ?? b.name;
  const index = new Map(skeleton.bones.map((b, i) => [boneName(b), i]));
  const toBody = new THREE.Matrix4();
  // Kiinnitä moniosainen varuste vasta kun kaikki osat sopivat samaan luurankoon.
  const parts: THREE.SkinnedMesh[] = [];
  for (const template of templates) {
    const before = parts.length;
    template?.traverse(o => { if (o instanceof THREE.SkinnedMesh) parts.push(o); });
    if (parts.length === before) {
      console.warn(`Varusteesta ${partName} puuttuu osa`);
      return false;
    }
  }
  const missing = parts.flatMap(part => part.skeleton.bones).find(b => !index.has(boneName(b)));
  if (missing) {
    console.warn(`Varusteen ${partName} luu ${boneName(missing)} puuttuu vartalosta ${bodyName}`);
    return false;
  }
  for (const src of parts) {
    const bones: THREE.Bone[] = [];
    const inverses: THREE.Matrix4[] = [];
    for (const b of src.skeleton.bones) {
      const i = index.get(boneName(b))!;
      bones.push(skeleton.bones[i]);
      inverses.push(skeleton.boneInverses[i].clone());
    }
    // Molemmat tiedostot on viety samassa mallikoordinaatistossa; jos sitomismatriisit eroavat, siirretään verkko.
    toBody.copy(bodyMesh.bindMatrixInverse).multiply(src.bindMatrix);
    const geometry = toBody.equals(IDENTITY) ? src.geometry : src.geometry.clone().applyMatrix4(toBody);
    const mesh = new THREE.SkinnedMesh(geometry, material(src.material as THREE.MeshStandardMaterial));
    mesh.name = src.name;
    mesh.position.copy(bodyMesh.position);
    mesh.quaternion.copy(bodyMesh.quaternion);
    mesh.scale.copy(bodyMesh.scale);
    bodyMesh.parent!.add(mesh);
    mesh.bind(new THREE.Skeleton(bones, inverses), bodyMesh.bindMatrix);
  }
  return true;
}
const IDENTITY = new THREE.Matrix4();

const DOWN = new THREE.Vector3(0, -1, 0);
const ORIGIN = new THREE.Vector3();

/**
 * Kävelyn ja paikallaan seisomisen elävyys. Nämä ovat ulkonäköä, eivät pelisääntöjä:
 * hahmon nopeus tulee pelistä, ja askelpituus ja tahti sovitetaan siihen niin, että
 * maassa oleva jalka pysyy paikallaan (ei liu'u).
 */
export const GAIT = {
  /** Askelsyklin pituus (m) = stepBase + stepPerSpeed · nopeus, enintään stepMax. */
  stepBase: 0.36, stepPerSpeed: 0.2, stepMax: 0.68,
  /** Sivuaskel on lyhyempi kuin askel eteen. */
  sideStep: 0.75,
  /** Osuus syklistä, jonka jalka on maassa: kävellessä yli puolet, juostessa (runSpeed) alle. */
  duty: 0.58, dutyRun: 0.4, walkSpeed: 1.6, runSpeed: 3.4,
  /** Jalan nosto heilahduksessa (m): perusosa ja nopeuden mukaan kasvava osa. liftSkew < 1 siirtää
   *  nousun huipun heilahduksen alkuun (kantapää nousee takana, polvi koukistuu). */
  liftBase: 0.07, liftPerSpeed: 0.03, liftSkew: 0.75,
  /** Jalkojen kapennus keskilinjaa kohti (m jalkaa kohti): kävellessä rauhassa ja taisteluasennossa sekä
   *  rauhan seisonnassa. Ilman tätä nilkat ovat 0,34 m:n päässä toisistaan (luurangon lepoasento). */
  walkNarrow: 0.08, walkNarrowGuard: 0.06, standNarrow: 0.035,
  /** Nopeus, jolla askellus alkaa ja jolla se on täydessä laajuudessa (m/s). */
  startSpeed: 0.2, fullSpeed: 0.9,
  /** Kävellessä: lantion kierto, kallistus ja sivusiirtymä (rad, rad, m) sekä hartioiden vastaliike. */
  hipYaw: 0.11, hipRoll: 0.05, hipShift: 0.022, counter: 0.7, lean: 0.07,
  /** Paikallaan: painon siirto jalalta toiselle, lantion kallistus ja kierto, hengitys. */
  idleShift: 0.03, idleRoll: 0.045, idleYaw: 0.04, breath: 0.016,
  /** Rauhan kävely: käsien heilahdus olalta (rad, kävelynopeudella ja täydellä nopeudella), kyynärpään lisätaivutus
   *  eteen heilahtaessa ja käden vähäinen loitonnus. Käsi heilahtaa vastakkaisen jalan tahtiin. */
  armSwing: 0.3, armSwingRun: 0.5, armElbow: 0.3, armSway: 0.035,
};

const SNEAK_GAIT = {
  crouch: 0.47, lean: 0.34, headCounter: 0.27,
  stepScale: 0.7, liftScale: 0.6, duty: 0.67,
};

/** Vianetsintä: elossa olevat keihäshahmot (selaimessa `await import("/src/fighter.ts")`). */
export const debugSpearFighters = new Set<Fighter>();
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qC = new THREE.Quaternion();
const eul = new THREE.Euler();
const vTmp = new THREE.Vector3();
const IDENT = new THREE.Quaternion();

interface BoneInfo {
  bone: THREE.Bone;
  parent: BoneName | null;
  /** Luun asento hahmon koordinaatistossa, kun virtuaalinen ranka on nolla-asennossa (kädet suorina alas). */
  canon: THREE.Quaternion;
  world: THREE.Quaternion;
}

export interface FighterProjectileHit {
  t: number;
  kind: "body" | "shield";
  host: THREE.Object3D;
}

type ProjectileMount = BoneName | "shield";
interface ProjectileVolume { mount: THREE.Group; toUnit: THREE.Matrix4 }
interface EmbeddedProjectile { mount: ProjectileMount; object: THREE.Object3D }

const projectileInverse = new THREE.Matrix4();
const projectileToUnit = new THREE.Matrix4();
const shieldRay = new THREE.Raycaster();
const shieldRayDir = new THREE.Vector3();
const shieldRayHits: THREE.Intersection[] = [];
const shieldLocal = new THREE.Vector3();
const PROJECTILE_FLINCH_TIME = 0.27;

export class Fighter {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group(); // kaatuu kuollessa
  readonly bladeTip = new THREE.Object3D();
  readonly bladeBase = new THREE.Object3D();
  private weapon = new THREE.Group();
  private rig: THREE.Object3D | null = null;
  private bones = new Map<BoneName, BoneInfo>();
  private hipsRest = new THREE.Vector3();
  private footRestY = 0;
  private bladeMats: THREE.MeshStandardMaterial[] = [];
  private helmet: THREE.Object3D | null = null;
  /** Rauhan varustus: miekka huotrassa, kilpi selässä kantohihnassa, kypärä poissa. */
  private meleeReady = true;
  private shieldReady = true;
  private helmetVisible = true;
  private scalp?: THREE.Mesh;
  private helmetLost = false;
  private weaponModel: THREE.Object3D | null = null;
  /** Kävelysauvan liuku otteessa; null muilla aseilla. */
  private staffHolder: THREE.Group | null = null;
  /** Kirveen ranteenkierto varren ympäri (rad) ja sen ryhmä; null muilla aseilla. */
  private axeRoll: THREE.Group | null = null;
  private axeRollAngle = 0;
  private swordGrip?: { wrist: THREE.Quaternion; mount: THREE.Quaternion };
  private swordRoll = -Math.PI / 2;
  private swordSkin?: { free: THREE.Object3D; closed: THREE.Object3D; both?: THREE.Object3D };
  private mountSheath: THREE.Object3D | null = null;
  private mountBack: THREE.Object3D | null = null;
  /** Kilven kevyt joustava kantoliike; varsinainen Blender-kiinnityspiste säilyy muuttumattomana. */
  private shieldBackCarrier: THREE.Group | null = null;
  private strap: THREE.Object3D | null = null;
  private shieldHolder: THREE.Group | null = null;
  /** 0 = kilpi edessä torjumassa, 1 = kilpi roikkuu kahvastaan kyljellä pinta ulospäin. */
  private shieldHang = 1;
  /** Kilpikäden ranne: vie nyrkin todellisen otekanavan virtuaalikehyksen Z-akselille. */
  private shieldWrist = new THREE.Quaternion();
  /** Torjunnan tuenta (0..1, jousi): lantio laskee ja paino siirtyy takajalalle hieman kilven perässä. */
  private brace = 0;
  private braceVel = 0;
  /** Tuennan osuus: vanhojen vaatteiden helma ei peitä koukistuvaa reittä, joten niillä kyykky on matalampi. */
  private braceK = SHIELD_BRACE.oldClothes;
  /** Aika (s) torjunnan päättymisestä: kilven lasku lähtee pehmeästi. */
  private sinceBlock = 9;
  private shieldModel: THREE.Object3D | null = null;
  private shieldUniforms: ShieldUniforms[] = [];
  private shieldMats: THREE.MeshStandardMaterial[] = [];
  private shieldBasis = { center: new THREE.Vector3(), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 1, 0), radius: 0.4 };
  /** Kilven kulumisvaihe 0–4 (`shieldWearStage`): naarmut, lohkeamat ja lovet. */
  private shieldWear = 0;
  private shieldMeshes: THREE.Mesh[] = [];
  private projectileMounts = new Map<ProjectileMount, THREE.Group>();
  private projectileVolumes: ProjectileVolume[] = [];
  private pendingProjectiles: EmbeddedProjectile[] = [];
  /** Lyhyt ylävartalon reaktio nuoleen. Ei vaikuta askellukseen tai taistelutilaan. */
  private projectileFlinch = { age: PROJECTILE_FLINCH_TIME, side: 0, forward: 0 };
  private armLen: [number, number] = [0.28, 0.26];
  /** Onko kilpi kädessä. Hajonnut kilpi poistuu, ja hahmo taistelee kuin ilman kilpeä. */
  hasShield: boolean;
  private pose: Pose = { ...POSES.guard };
  /** Keihään otekanava kummankin käden virtuaalikehyksessä: keskipiste ranteesta ja suunta. */
  private gripV = { R: { c: new THREE.Vector3(), d: new THREE.Vector3(0, 0, 1) }, L: { c: new THREE.Vector3(), d: new THREE.Vector3(0, 0, 1) } };
  /** Keihään nykyinen ote (liukuu kohti asennon otetta) ja kuinka paljon oikea käsi seuraa sitä. */
  private hold = spearHold(SPEAR_HOLD.get(POSES.guard)!);
  private spearW = 1;
  /** Vasemman käden osuus keihäsotteessa: 0 kun käsi on vapaa (rauha, eleet). */
  private spearLeftW = 1;
  /** Käden edellinen kierto varren ympäri (holdShaft), jotta ratkaisu pysyy jatkuvana. */
  private roll: { L: number | null; R: number | null } = { L: null, R: null };
  private walkPhase = Math.random();
  /** Reiden ja säären pituus sekä vasemman lonkan puoli (+1 tai -1) hahmon x-akselilla. */
  private legLen: [number, number] = [0.42, 0.42];
  private leftX = 1;
  /** Hahmon oma nopeus sen omassa koordinaatistossa (x sivulle, y eteen), tasoitettuna. */
  private vel = new THREE.Vector2();
  private stepDir = new THREE.Vector2(0, 1);
  private stepLen = GAIT.stepBase;
  private duty = GAIT.duty;
  private sneakBlend = 0;
  private lastPos: THREE.Vector3 | null = null;
  /** Haara-asennon muutosnopeus (rad/s): tukiaskeleessa etujalka nousee maasta. */
  private strideVel = 0;
  /** 0..1: kädet ovat vapaat (rauhan lepoasento), jolloin ne heiluvat kävellessä. */
  private relax = 0;
  /** Väistöaskel: vaihe 0..1 ja askel hahmon omassa koordinaatistossa (m), null kun ei väistetä. */
  private sidestep: { u: number; x: number; z: number; leadLeft: boolean } | null = null;
  /** 0..1: kuinka paljon väistöaskel ohittaa kävelyn askelluksen (pehmeä siirtymä). */
  private sideW = 0;
  /** Sormiluut (finger1..3 kummallekin kädelle): lepoasento on nyrkki, avaus 0..1 kiertää luita auki. */
  private fingers: Partial<Record<"L" | "R", { bones: THREE.Bone[]; rest: THREE.Quaternion[] }>> = {};
  private handOpen = { L: 0, R: 0 };
  /** Terän kärjen välähdys, joka näkyy myös toisen hahmon takaa (vihollisen iskuvihje). */
  private glint: THREE.Sprite | null = null;
  /** Oma kello ja vaihe, jotta kaksi hahmoa ei huoju samassa tahdissa. */
  private idleT = Math.random() * 100;
  private disposed = false;
  private travellerDress: { dispose(): void } | null = null;
  /** Metsästysjousi vasemmassa kädessä (koodimalli, hunt/models.ts) ja onko jousi käytössä. */
  private bowObj: THREE.Object3D | null = null;
  private bowHolder: THREE.Group | null = null;
  private bowMode = false;
  /** Jousen tähtäyksen käänteiskinematiikka: paino 0..1, pystykulma (rad, + = ylös) ja jännitys 0..1. */
  private bowIk = { w: 0, elev: 0, draw: 0 };
  sink = 0; // suohon vajoaminen metreinä
  fall = 0; // 0..1 kaatuminen
  /** Asento, johon hahmo kaatuu. Valitaan kuolinhetkellä (setFallen). */
  fallen: FallenPose = FALLEN[0];

  constructor(readonly look: FighterLook) {
    this.hasShield = look.loadout === "sword_shield";
    this.root.add(this.body);
    // Kaatuessa vartalo ensin kallistuu ja kääntyy vasta sitten pystyakselin ympäri.
    this.body.rotation.order = "YXZ";
    // Terän pisteet ovat olemassa heti, vaikka malli latautuu vasta hetken päästä.
    this.weapon.position.set(-0.3, 1.0, 0.2);
    this.body.add(this.weapon);
    const spear = look.loadout === "spear";
    const axe = !spear && !!look.axe;
    const dagger = !spear && !axe && !!look.dagger;
    const staff = spear && !!look.traveller;
    // Iskun vana: miekalla koko terä, kirveellä vain pää (0,6 m otteesta), keihäällä kärki, tikarilla lyhyt terä.
    this.bladeBase.position.z = staff ? 0.85 : spear ? 1.22 + SPEAR_SLIDE : axe ? 0.45 : dagger ? DAGGER_BLADE[0] : 0.12;
    this.bladeTip.position.z = staff ? STAFF_TIP : spear ? 1.52 + SPEAR_SLIDE : axe ? 0.69 : dagger ? DAGGER_BLADE[1] : 0.8;
    this.weapon.add(this.bladeBase, this.bladeTip);
    // Vartalo voi tulla omasta tiedostostaan (naissankari, Pohjan tanakka ja hoikka).
    const bodyUrl = look.traveller?.url ?? (look.female ? villagersFUrl : look.character === "pohja" && look.build ? POHJA_URLS[look.build] : null);
    // Sankarin nahkakengät tulevat omasta tiedostostaan (shoes.glb: kengat_hero / kengat_f).
    const shoes = look.character === "hero" && look.shoes !== false;
    // Kirveet ja tikari tulevat omista tiedostoistaan samaan kohtaan (yhden käden aseen malli).
    const handWeaponUrl = axe ? kirveetUrl : dagger ? tikariUrl : null;
    const maleHero = look.character === "hero" && !look.female && !look.traveller;
    const pilot = look.heroShield2 && maleHero && this.hasShield;
    Promise.all([characterAssets, bodyUrl ? loadGltf(bodyUrl) : null, handWeaponUrl ? loadGltf(handWeaponUrl) : null,
      look.gloves ? loadGltf(glovesUrl) : null, shoes ? loadGltf(shoesUrl).catch(() => null) : null,
      pilot ? loadGltf(heroShieldUrl).catch(() => null) : null,
      look.heroGear2 && maleHero ? loadHeroGear() : undefined,
      (look.heroBody2 || look.heroFace2) && maleHero ? loadHeroClothing(look) : undefined,
      look.character === "pohja" && !look.traveller ? loadGltf(pohjaDressUrl).catch(() => loadGltf(pohjaDressUrl)).catch((e) => {
        console.warn("Pohjan soturien vaatteet eivät latautuneet, käytetään vanhoja.", e);
      }) : undefined])
      .then(([male, body, axes, gloves, shoeFile, shieldFile, heroGear, clothes, dress]) => {
        if (this.disposed) return;
        const shield = shieldFile?.scene.getObjectByName("shield_hero");
        if (pilot && !shield) console.warn("Hero 2.0 -kilpi puuttuu, käytetään alkuperäistä kilpeä.");
        this.build(male.scene, body?.scene, axes?.scene, gloves?.scene, shoeFile?.scene, shield, heroGear, clothes, dress?.scene);
      })
      .catch((e) => console.error("Hahmomallin lataus epäonnistui", e));
    if (spear) debugSpearFighters.add(this);
  }

  /** Vapauttaa taistelijan omat materiaalikopiot ja luurangon tekstuurin. Kutsutaan, kun hahmo poistetaan. */
  dispose() {
    this.disposed = true;
    debugSpearFighters.delete(this);
    for (const m of [...this.bladeMats, ...this.shieldMats]) { envTargets.delete(m); m.dispose(); }
    this.bladeMats = [];
    this.shieldMats = [];
    this.travellerDress?.dispose();
    this.glint?.material.dispose();
    this.body.traverse((o) => {
      const sk = o as THREE.SkinnedMesh;
      if (sk.isSkinnedMesh) sk.skeleton.dispose();
    });
  }

  private build(source: THREE.Object3D, bodySource?: THREE.Object3D, axeSource?: THREE.Object3D, glovesSource?: THREE.Object3D,
    shoesSource?: THREE.Object3D, shieldSource?: THREE.Object3D, heroGear?: HeroGear, clothes?: HeroClothing, pohjaDress?: THREE.Object3D) {
    // Naissankarilla ja Pohjan tanakalla/hoikalla vartalo tulee omasta tiedostostaan, varusteet
    // (aseet, kilvet) miehen tiedostosta. Naisen kypärä tulee miehen tiedostosta, Pohjan vartaloiden omastaan.
    const female = !!(this.look.female && bodySource);
    const build = !female && this.look.character === "pohja" && this.look.build && bodySource ? this.look.build : null;
    const traveller = bodySource ? this.look.traveller : undefined;
    const separate = female || build !== null || !!traveller;
    const clone = SkeletonUtils.clone(separate ? bodySource! : source);
    if (traveller) this.travellerDress = traveller.dress(clone);
    const gear = separate ? SkeletonUtils.clone(source) : clone;
    const rig = clone.getObjectByName("RIG") ?? clone;
    // Kantohihna (char_<hahmo>_hihna) on oma kappaleensa samassa luurangossa; näkyy vain rauhan varustuksessa.
    const bodyPrefix = female ? "char_jousineito" : build ? `char_${build}` : `char_${this.look.character}`;
    const modularBase = `${bodyPrefix}_base`;
    const useModular = (this.look.character === "hero" || build !== null) && !!clone.getObjectByName(modularBase);
    const bodyName = useModular ? modularBase : bodyPrefix;
    const strapName = `${bodyPrefix}_hihna`;
    const helmetName = build ? `helmet_${build}` : `helmet_${this.look.character}`;
    const axe = this.look.loadout !== "spear" && !!this.look.axe;
    const keep = new Set<string>([bodyName, strapName]);
    // Nahkakengät (shoes.glb) korvaavat vanhan kuoren, jos tiedostossa on kappale tälle vartalolle.
    const shoeName = female ? "kengat_f" : "kengat_hero";
    const shoePart = !build && shoesSource?.getObjectByName(shoeName) ? shoeName : null;
    // Naissankarin huotra (char_jousineito_huotra) on oma kappale kuten kantohihna: aina näkyvissä.
    // Pohjan vartaloilla huotra näkyy vain miekkamiehellä (kirves roikkuu vyöllä ilman huotraa).
    if (!build || (this.look.loadout !== "spear" && !axe)) keep.add(`${bodyPrefix}_huotra`);
    if (useModular) {
      if (this.look.ringMail) keep.add(`${bodyPrefix}_mail`);
      if (build) keep.add(`${bodyPrefix}_nuttu_${this.look.tunic ?? "tumma"}`);
      else {
        if (this.look.greaves) keep.add(`${bodyPrefix}_greaves`);
        // Vanha ohut kenkäkuori (char_*_shoes) vain, jos shoes.glb:n kenkiä ei ole saatavilla.
        if (this.look.shoes !== false && !shoePart) keep.add(`${bodyPrefix}_shoes`);
      }
    }
    const equip: Record<string, THREE.Object3D> = {};
    const gearRig = gear.getObjectByName("RIG") ?? gear;
    let gearHelmet: THREE.Object3D | null = null;
    for (const child of [...clone.children, ...rig.children, ...(separate ? [...gear.children, ...gearRig.children] : [])]) {
      const n = child.name;
      if (n === "jousi" || n === "RIG__tmp" || n === "RIG_F") child.removeFromParent();
      if (separate && (child.parent === gear || child.parent === gearRig)) {
        // Miehen tiedostosta otetaan vain varusteet; miehen vartalo jätetään pois.
        if (/^(sword|spear|shield_)/.test(n)) equip[n] = child;
        if (female && n === "helmet_hero") gearHelmet = child;
        // Luut ja kiinnityspisteet jäävät: niiden asennoista lasketaan siirtymä naisen luurankoon.
        if (/^(sword|spear|shield_|helmet_|char_)/.test(n)) child.removeFromParent();
        continue;
      }
      if (n.startsWith("char_") && (traveller ? !child.visible : !keep.has(n))) child.removeFromParent();
      if (/^(sword|spear|shield_)/.test(n)) { equip[n] = child; child.removeFromParent(); }
      if (n.startsWith("helmet_") && n !== helmetName) child.removeFromParent();
    }
    // Naissankarin kypärä tuodaan luurankoon ennen kuin klooni liitetään pelimaailmaan: silloin molemmat
    // kloonit ovat origossa, siirtymä lasketaan puhtaasti mallin koordinaateissa (ei riipu hahmon paikasta),
    // ja kypärä saa saman varjo- ja ympäristökarttakäsittelyn kuin miehen kypärä.
    if (female) this.attachFemaleGear(clone, gear, gearHelmet);
    if (glovesSource && this.look.gloves) {
      // Vanha char_pohja on samassa luurangossa kuin sankari, mutta sen hihat ovat pitkät: oma kappale.
      const key = female ? "f" : build ?? (this.look.character === "pohja" ? "pohja" : "hero");
      attachGloves(clone, glovesSource, key, bodyName, this.look.gloves);
    }
    if (shoePart && useModular && !build && this.look.shoes !== false) attachPart(clone, shoesSource!, shoePart, bodyName);
    // Uuden helman alla reisi mahtuu liikkumaan, joten kilpitorjunnan koko askel on käytössä.
    if (pohjaDress && dressPohja(clone, pohjaDress, build ?? "pohja", bodyName, this.look)) this.braceK = 1;
    const hasTunic = clothes && useModular && dressHero(clone, bodyName, clothes);
    if (hasTunic) this.braceK = 1;
    // Peukalolla ei ole luuta. Miekkakäsi tarvitsee oman, kahvan ympärille veistetyn ihon.
    if (clothes?.grip && useModular) {
      const free = clone.getObjectByName(bodyName)?.children.find(o => o instanceof THREE.Mesh && o.material.name === "C_Skin");
      if (free && attachPart(clone, clothes.grip, "hero_grip", bodyName)) {
        this.swordSkin = { free, closed: clone.getObjectByName("hero_grip")! };
        // Kilven kanssa molemmat kädet ovat nyrkissä. Hajonnut kilpi palauttaa vapaan vasemman käden.
        if (clothes.gripShield && attachPart(clone, clothes.gripShield, "hero_grip_shield", bodyName)) {
          this.swordSkin.both = clone.getObjectByName("hero_grip_shield")!;
        }
        this.syncSwordSkin();
      }
    }
    if (clothes?.face && useModular) this.scalp = attachHeroFace(clone, clothes.face, bodyName);
    if (heroGear && attachHeroGear(rig, clone.getObjectByName(modularBase), heroGear)) {
      equip.sword = heroGear.sword.clone();
    }
    clone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      const mat = m.material as THREE.MeshStandardMaterial;
      // Vanhan rengaspaidan (C_Mail) metallisuus on tasan 0,5.
      if (mat.metalness >= 0.5) {
        envTargets.add(mat);
        mat.envMapIntensity = mat.name === "Pohja_mail" ? POHJA_DRESS.mail.env : 0.45;
        if (envMap) mat.envMap = envMap;
      }
    });
    this.body.add(clone);
    this.rig = rig;
    this.strap = rig.getObjectByName(strapName) ?? null;
    if (hasTunic && clothes.tunic && this.strap instanceof THREE.Mesh) {
      const leather = this.strap.material;
      if (attachPart(clone, clothes.tunic, "hero_strap", bodyName, () => leather)) {
        this.strap.removeFromParent();
        this.strap = clone.getObjectByName("hero_strap") ?? null;
      }
    }
    // Kiinnityspisteet luiden lapsina (Blender: build_mounts): lapsi nolla-asennossa on huotrassa tai selässä.
    // Naisen luurangolla pisteet ovat mount_huotra_f ja mount_kilpi_selka_f (char_folk.py: build_hero_f_gear).
    const sfx = female ? "_f" : "";
    // Kirves roikkuu rauhassa vyöllä (mount_kirves, vain Pohjan uusilla vartaloilla); ilman pistettä se pysyy kädessä.
    this.mountSheath = rig.getObjectByName(axe ? "mount_kirves" : `mount_huotra${sfx}`) ?? null;
    this.mountBack = rig.getObjectByName(`mount_kilpi_selka${sfx}`) ?? null;
    if (this.mountBack) {
      // Laskostettu helma ulottuu selkäkilven alareunaan. Kallista vain kantokiinnitystä.
      if (hasTunic) {
        this.mountBack.translateZ(0.023);
        this.mountBack.rotateX(-0.065);
      }
      this.shieldBackCarrier = new THREE.Group();
      this.shieldBackCarrier.name = "shield-back-carrier";
      this.mountBack.add(this.shieldBackCarrier);
    }
    clone.updateMatrixWorld(true);

    // Lepoasennot hahmon omassa koordinaatistossa (klooni on vielä origossa).
    const inv = qC.copy(this.body.getWorldQuaternion(new THREE.Quaternion())).invert();
    for (const name of BONE_NAMES) {
      const bone = rig.getObjectByName(name) as THREE.Bone;
      const rest = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv);
      const canon = rest.clone();
      if (ARM_BONES.has(name)) {
        // A-asennosta kädet suoriksi alas: sama nolla-asento kuin vanhassa primitiivihahmossa.
        const dir = vTmp.set(0, 1, 0).applyQuaternion(rest).clone();
        canon.premultiply(new THREE.Quaternion().setFromUnitVectors(dir, DOWN));
      }
      const p = bone.parent && (BONE_NAMES as readonly string[]).includes(bone.parent.name) ? (bone.parent.name as BoneName) : null;
      this.bones.set(name, { bone, parent: p, canon, world: new THREE.Quaternion() });
    }
    for (const side of ["L", "R"] as const) {
      const bones = [1, 2, 3].map((i) => rig.getObjectByName(`finger${i}_${side}`) as THREE.Bone | undefined);
      if (bones.every((b) => b)) this.fingers[side] = { bones: bones as THREE.Bone[], rest: bones.map((b) => b!.quaternion.clone()) };
    }
    const hips = this.bones.get("hips")!.bone;
    this.hipsRest.copy(hips.position);
    const pUp = this.bones.get("upper_arm_L")!.bone.getWorldPosition(new THREE.Vector3());
    const pFo = this.bones.get("forearm_L")!.bone.getWorldPosition(new THREE.Vector3());
    const pHa = this.bones.get("hand_L")!.bone.getWorldPosition(new THREE.Vector3());
    this.armLen = [pUp.distanceTo(pFo), pFo.distanceTo(pHa)];
    this.footRestY = Math.min(this.boneY("foot_L"), this.boneY("foot_R"));
    const pTh = this.bones.get("thigh_L")!.bone.getWorldPosition(new THREE.Vector3());
    const pSh = this.bones.get("shin_L")!.bone.getWorldPosition(new THREE.Vector3());
    const pFt = this.bones.get("foot_L")!.bone.getWorldPosition(new THREE.Vector3());
    this.legLen = [pTh.distanceTo(pSh), pSh.distanceTo(pFt)];
    this.leftX = this.body.worldToLocal(pTh.clone()).x >= 0 ? 1 : -1;

    // Ase oikeaan käteen: pidikkeen asento = virtuaalinen käsikehys (terä +z).
    const hand = this.bones.get("hand_R")!;
    this.weapon.removeFromParent();
    hand.bone.add(this.weapon);
    const cInv = hand.canon.clone().invert();
    this.weapon.quaternion.copy(cInv).multiply(qA.setFromEuler(eul.set(0, HAND_TWIST, 0)));
    this.weapon.position.copy(vTmp.set(GRIP.x, GRIP.y, GRIP.z).applyQuaternion(cInv));
    if (this.look.loadout === "spear" || (!axe && !this.look.dagger && !this.look.unarmed && !traveller)) {
      this.prepareGrip(clone, build);
    }
    const weaponName = this.look.loadout === "spear" ? "spear" : this.look.skyIron ? "sword_sky_iron" : "sword";
    // Kirveellä on sama kehys kuin miekalla (ote origossa, varsi +z, terä +x), joten se vaihtuu suoraan
    // miekan tilalle. Ladattu kirvesnäkymä on yhteinen kaikille: kloonataan (geometria ja materiaali jaetaan).
    const axeHead = axe ? axeSource?.getObjectByName(`kirves_${this.look.axe}`)?.clone(true) : undefined;
    let axeModel: THREE.Group | undefined;
    if (axeHead) {
      // Kierto varren ympäri (ks. AXE_ROLL): oma ryhmä, jotta huotra- ja pudotuslogiikka käsittelee yhtä kappaletta.
      axeHead.position.set(0, 0, 0);
      axeModel = new THREE.Group();
      axeModel.name = `kirves_${this.look.axe}`;
      axeModel.add(axeHead);
      this.axeRoll = axeModel;
    }
    const staffModel = traveller && this.look.loadout === "spear" ? this.prepareStaff(clone) : undefined;
    // Muu matkalainen ei kanna sauvaa taistelussa: se jäisi jalkoihin, kun kiinnitystä ei tehdä.
    if (traveller && !staffModel) clone.getObjectByName("kavelysauva")?.removeFromParent();
    // Tikarilla on miekan kehys (ote origossa, terä +z), joten se vaihtuu suoraan miekan tilalle.
    const daggerModel = this.look.dagger && this.look.loadout !== "spear" ? axeSource?.getObjectByName("tikari")?.clone(true) : undefined;
    const weaponModel = this.look.unarmed ? undefined
      : axeModel ?? staffModel ?? daggerModel ?? equip[weaponName] ?? equip[this.look.loadout === "spear" ? "spear" : "sword"];
    const skyIronFallback = this.look.skyIron && weaponName !== weaponModel?.name;
    if (weaponModel) {
      if (!staffModel) weaponModel.position.set(0, 0, this.look.loadout === "spear" ? SPEAR_SLIDE : 0);
      weaponModel.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const mat = m.material as THREE.MeshStandardMaterial;
        if (mat.metalness > 0.5) {
          // Oma kopio, jotta vihollisen terän hehku ei sytytä muiden teriä.
          const own = mat.clone();
          if (skyIronFallback) { own.color.set(0x38425c); own.roughness = Math.min(own.roughness, 0.3); own.metalness = 1; }
          if (envMap) own.envMap = envMap;
          envTargets.add(own);
          m.material = own;
          this.bladeMats.push(own);
        }
      });
      this.weapon.add(weaponModel);
      this.weaponModel = weaponModel;
    }
    if (this.look.loadout === "sword_shield") {
      const shield = shieldSource?.clone() ?? equip[`shield_${this.look.character}`];
      const arm = this.bones.get("forearm_L")!;
      if (shield) {
        const aInv = arm.canon.clone().invert();
        const holder = new THREE.Group();
        // Keskikahvakilpi: pinta osoittaa kyynärvarren suuntaan (rystyset edellä), joten
        // koukistetulla kädellä kilpi on pystyssä vartalon edessä.
        holder.quaternion.copy(aInv).multiply(qA.setFromEuler(eul.set(Math.PI / 2, 0, 0)));
        holder.position.copy(vTmp.set(0.0, -0.36, 0.0).applyQuaternion(aInv));
        shield.position.set(0, 0, 0);
        holder.add(shield);
        arm.bone.add(holder);
        this.shieldHolder = holder;
        this.shieldModel = shield;
        this.prepareShield(shield);
        this.setShieldWear(this.shieldWear);
      }
    }
    // Kypärä on oma kappaleensa: se kiinnitetään pääluuhun lepoasennossa, jolloin se istuu
    // kuten Blenderissä ja voidaan myöhemmin irrottaa lentämään.
    const helmet = clone.getObjectByName(helmetName);
    if (helmet && this.look.helmet !== false && !this.helmetLost) {
      this.root.updateMatrixWorld(true);
      const headBone = this.bones.get("head")!.bone;
      if (helmet.parent !== headBone) headBone.attach(helmet);
      this.helmet = helmet;
    } else helmet?.removeFromParent();
    this.applyEquipmentCarry();
    this.attachBow();
    this.prepareProjectileTargets();
    this.restoreEmbeddedProjectiles(this.pendingProjectiles.splice(0));
    this.apply();
  }

  /** Antaa hahmolle jousen (tai poistaa sen). Jousi kiinnitetään vasempaan käteen, kun malli on ladattu. */
  setBow(obj: THREE.Object3D | null) {
    if (this.bowObj && this.bowObj !== obj) this.bowObj.removeFromParent();
    this.bowObj = obj;
    this.attachBow();
  }

  /** Jousen näkyvyys ja jousikäden asennot. */
  setBowMode(on: boolean) {
    this.bowMode = on;
    this.syncSwordSkin();
    if (this.bowHolder) this.bowHolder.visible = on;
  }

  get bowReady() { return this.bowMode && !!this.bowHolder; }

  /**
   * Tähtäyksen kädet: w 0..1 sulauttaa suoraan ohjatun kantoasennon käänteiskinematiikkaan, jossa
   * vasen nyrkki pitää jousen kahvaa tähtäyslinjalla ja oikea nyrkki on jänteellä (draw 0 = lepo,
   * 1 = poskella). Vartalo kääntyy vasen olka edellä, pää katsoo tähtäyssuuntaan.
   */
  setBowAim(w: number, elev: number, draw: number) {
    this.bowIk.w = THREE.MathUtils.clamp(w, 0, 1);
    this.bowIk.elev = elev;
    this.bowIk.draw = THREE.MathUtils.clamp(draw, 0, 1);
  }

  /** Nyrkin keskikohta maailmassa (oikea käsi vetää jännettä). null, jos malli ei ole vielä ladattu. */
  fistWorld(side: "L" | "R", out: THREE.Vector3): THREE.Vector3 | null {
    const hand = this.bones.get(`hand_${side}`);
    if (!hand) return null;
    const cInv = qB.copy(hand.canon).invert();
    return hand.bone.localToWorld(out.set(GRIP.x, GRIP.y, GRIP.z).applyQuaternion(cInv));
  }

  private attachBow() {
    if (!this.rig || !this.bowObj) return;
    const hand = this.bones.get("hand_L")!;
    const cInv = hand.canon.clone().invert();
    const holder = this.bowHolder ?? new THREE.Group();
    // Käden virtuaalikehys kuten miekalla: kahva nyrkin otekanavaan, lavat kehyksen z-akselille.
    holder.quaternion.copy(cInv).multiply(qA.setFromEuler(eul.set(0, 0, BOW_ROLL)));
    holder.position.copy(vTmp.set(GRIP.x, GRIP.y, GRIP.z).applyQuaternion(cInv));
    holder.add(this.bowObj);
    if (!holder.parent) hand.bone.add(holder);
    holder.visible = this.bowMode;
    this.bowHolder = holder;
  }

  /**
   * Naissankarin kypärä. Kypärä tulee miehen tiedostosta ja siirretään naisen luurankoon luiden
   * lepoasentojen erotuksen verran. Huotra, kantohihna ja kiinnityspisteet ovat naisen omassa
   * tiedostossa (villagers_f.glb).
   */
  private attachFemaleGear(clone: THREE.Object3D, gear: THREE.Object3D, helmet: THREE.Object3D | null) {
    if (!helmet) return;
    clone.updateMatrixWorld(true);
    gear.updateMatrixWorld(true);
    const cHead = clone.getObjectByName("head")!;
    const gHead = gear.getObjectByName("head")!;
    // Kypärä siirretään naisen pään kohdalle (vain siirtymä, suunta pysyy kuten miehellä) ja
    // liitetään suoraan pääluun lapseksi pelkillä paikallisilla matriiseilla.
    helmet.position.add(cHead.getWorldPosition(new THREE.Vector3()).sub(gHead.getWorldPosition(new THREE.Vector3())));
    helmet.updateMatrix();
    const local = cHead.matrixWorld.clone().invert().multiply(helmet.matrix);
    helmet.removeFromParent();
    local.decompose(helmet.position, helmet.quaternion, helmet.scale);
    cHead.add(helmet);
  }

  /** Aseen, kilven ja kypärän kantotavat voidaan päivittää toisistaan riippumatta. */
  setEquipmentCarry(meleeReady: boolean, shieldReady: boolean, helmetVisible: boolean) {
    if (this.meleeReady === meleeReady && this.shieldReady === shieldReady && this.helmetVisible === helmetVisible) return;
    this.meleeReady = meleeReady;
    this.shieldReady = shieldReady;
    this.helmetVisible = helmetVisible;
    this.applyEquipmentCarry();
  }

  get gestureHand() { return this.meleeReady && !this.bowMode ? "L" : "R"; }

  private syncSwordSkin() {
    if (!this.swordSkin) return;
    const { free, closed, both } = this.swordSkin;
    const armed = this.meleeReady && !this.bowMode;
    const shield = armed && !!both && this.hasShield && this.shieldReady;
    if (both) both.visible = shield;
    closed.visible = armed && !shield;
    free.visible = !armed;
  }

  private applyEquipmentCarry() {
    this.syncSwordSkin();
    if (!this.rig) return;
    if (this.weaponModel) {
      const mount = this.meleeReady ? this.weapon : this.look.loadout !== "spear" ? this.mountSheath : null;
      this.weaponModel.visible = mount !== null;
      if (mount && this.weaponModel.parent !== mount) mount.add(this.weaponModel);
    }
    if (this.shieldModel) {
      const mount = this.shieldReady ? this.shieldHolder : this.shieldBackCarrier;
      this.shieldModel.visible = this.hasShield && mount !== null;
      if (mount && this.shieldModel.parent !== mount) mount.add(this.shieldModel);
    }
    if (this.strap) this.strap.visible = !this.shieldReady && this.hasShield && !!this.shieldBackCarrier && !!this.shieldModel;
    if (this.helmet) this.helmet.visible = this.helmetVisible;
    if (this.scalp) this.scalp.visible = !this.helmet?.visible;
  }

  get hasHelmet() { return this.helmet !== null; }
  get hasLostHelmet() { return this.helmetLost; }

  markHelmetLost() {
    this.helmetLost = true;
    if (this.scalp) this.scalp.visible = true;
    this.helmet?.removeFromParent();
    this.helmet = null;
  }

  /** Kypärä lentää päästä suuntaan dir (maailmankoordinaateissa). Pelkkä tehoste. */
/**
   * Kaatuva pudottaa aseensa ja ehjän kilpensä: ne irtoavat käsistä ja jäävät maahan lappeelleen.
   * Ase lähtee hahmon oikealle ja kilpi vasemmalle, jotta kaatuva vartalo ei jää niiden päälle.
   */
  dropGear(): DroppedProp[] {
    if (!this.rig) return [];
    this.root.updateWorldMatrix(true, true);
    const out: DroppedProp[] = [];
    const yaw = this.root.rotation.y;
    const left = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const toSide = (sign: number) => left.clone().multiplyScalar(sign).addScaledVector(fwd, Math.random() * 0.6 - 0.2);
    if (this.meleeReady && this.weaponModel?.parent === this.weapon) {
      // Aseen pituusakseli on sen oma z: maassa se on vaakasuorassa.
      out.push(new DroppedProp(this.weapon, toSide(-1), { long: new THREE.Vector3(0, 0, 1), rest: 0.03 }));
    }
    if (this.shieldReady && this.hasShield && this.shieldHolder && this.shieldModel?.parent === this.shieldHolder) {
      // Kilven pinnan normaali pidikkeen koordinaateissa.
      const normal = new THREE.Vector3().crossVectors(this.shieldBasis.u, this.shieldBasis.v).normalize().applyQuaternion(this.shieldModel.quaternion);
      out.push(new DroppedProp(this.shieldHolder, toSide(1), { normal, rest: 0.06 }));
      this.shieldHolder = null;
    }
    return out;
  }

  knockHelmet(dir: THREE.Vector3): FlyingProp | null {
    const h = this.helmet;
    if (!h) return null;
    this.helmet = null;
    this.helmetLost = true;
    if (this.scalp) this.scalp.visible = true;
    this.root.updateMatrixWorld(true);
    return new FlyingProp(h, dir);
  }

  private createProjectileMount(key: ProjectileMount, parent: THREE.Object3D): THREE.Group {
    const mount = new THREE.Group();
    mount.name = `projectile-${key}`;
    parent.add(mount);
    this.projectileMounts.set(key, mount);
    return mount;
  }

  /** Luissa liikkuvat ellipsoidit mukailevat vartaloa ja raajoja. Varusteiden meshejä ei oteta mukaan. */
  private prepareProjectileTargets() {
    const bodyRotation = this.body.getWorldQuaternion(new THREE.Quaternion());
    const bone = (name: BoneName) => this.bones.get(name)!.bone;
    const pos = (name: BoneName) => bone(name).getWorldPosition(new THREE.Vector3());
    const width = pos("upper_arm_L").distanceTo(pos("upper_arm_R"));
    const torsoScale = pos("head").distanceTo(pos("hips")) / 0.54;
    const stockiness = this.look.build === "tanakka" ? 1.12 : this.look.build === "hoikka" ? 0.9 : 1;
    const add = (name: BoneName, center: THREE.Vector3, rotation: THREE.Quaternion, axes: THREE.Vector3) => {
      const mount = this.createProjectileMount(name, bone(name));
      const toUnit = new THREE.Matrix4().compose(center, rotation, axes).invert();
      this.projectileVolumes.push({ mount, toUnit });
    };
    const torso = (name: BoneName, y: number, xRadius: number, yRadius: number, zRadius: number, z = 0) => {
      const rotation = bone(name).getWorldQuaternion(new THREE.Quaternion()).invert().multiply(bodyRotation);
      const center = new THREE.Vector3(0, y * torsoScale, z).applyQuaternion(rotation);
      add(name, center, rotation, new THREE.Vector3(xRadius, yRadius * torsoScale, zRadius * stockiness));
    };
    torso("hips", -0.035, width * 0.47, 0.15, 0.125);
    torso("spine", 0.015, width * 0.44, 0.15, 0.12);
    torso("chest", 0.065, width * 0.5, 0.16, 0.127, 0.012);
    torso("neck", 0.036, 0.073, 0.083, 0.075);
    torso("head", 0.092, 0.102, 0.132, 0.117, 0.017);
    const limb = (name: BoneName, child: BoneName, radius: number) => {
      const tail = bone(name).worldToLocal(pos(child));
      const length = tail.length();
      const direction = tail.clone().normalize();
      const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
      const r = radius * stockiness;
      add(name, tail.multiplyScalar(0.5), rotation, new THREE.Vector3(r, length * 0.5 + r * 0.64, r));
    };
    for (const side of ["L", "R"] as const) {
      limb(`upper_arm_${side}`, `forearm_${side}`, 0.075);
      limb(`forearm_${side}`, `hand_${side}`, 0.061);
      limb(`thigh_${side}`, `shin_${side}`, 0.105);
      limb(`shin_${side}`, `foot_${side}`, 0.076);
      add(`hand_${side}`, new THREE.Vector3(0, 0.048, 0), new THREE.Quaternion(), new THREE.Vector3(0.059, 0.084, 0.059));
      add(`foot_${side}`, new THREE.Vector3(0, 0.075, 0), new THREE.Quaternion(), new THREE.Vector3(0.067, 0.125, 0.065));
    }
    if (this.shieldModel) this.createProjectileMount("shield", this.shieldModel);
  }

  /** Aseita ei tarkisteta. Kilpi käyttää oman näkyvän mallinsa pintoja, myös kupuraa ja reunaa. */
  traceProjectile(from: THREE.Vector3, to: THREE.Vector3, shieldUp: boolean): FighterProjectileHit | null {
    let best = shieldUp ? this.traceProjectileShield(from, to) : null;
    for (const { mount, toUnit } of this.projectileVolumes) {
      projectileInverse.copy(mount.matrixWorld).invert();
      const t = segmentEllipsoid(from, to, projectileToUnit.multiplyMatrices(toUnit, projectileInverse));
      if (t !== null && (!best || t < best.t)) best = { t, kind: "body", host: mount };
    }
    return best;
  }

  private traceProjectileShield(from: THREE.Vector3, to: THREE.Vector3): FighterProjectileHit | null {
    const host = this.projectileMounts.get("shield");
    const shield = this.shieldModel;
    if (!this.hasShield || !this.shieldReady || !shield?.visible || !host || shield.parent !== this.shieldHolder) return null;
    const length = shieldRayDir.subVectors(to, from).length();
    if (length < 1e-8) return null;
    shieldRay.set(from, shieldRayDir.divideScalar(length));
    shieldRay.far = length;
    shieldRayHits.length = 0;
    shieldRay.intersectObjects(this.shieldMeshes, false, shieldRayHits);
    const basis = this.shieldBasis;
    for (const hit of shieldRayHits) {
      if (this.shieldWear >= 2) {
        const q = hit.object.worldToLocal(shieldLocal.copy(hit.point)).sub(basis.center);
        if (shieldNotchAt(q.dot(basis.u) / basis.radius, q.dot(basis.v) / basis.radius, this.shieldWear)) continue;
      }
      return { t: hit.distance / length, kind: "shield", host };
    }
    return null;
  }

  reactToProjectile(x: number, z: number) {
    const yaw = this.root.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
    const length = Math.hypot(x, z) || 1;
    this.projectileFlinch = { age: 0, side: (c * x - s * z) / length, forward: (s * x + c * z) / length };
  }

  /** Varustevaihto rakentaa hahmomallin uudelleen, mutta luukoordinaatit säilyvät. */
  takeEmbeddedProjectiles(): EmbeddedProjectile[] {
    const projectiles = this.pendingProjectiles.splice(0);
    for (const [mount, group] of this.projectileMounts) {
      for (const object of group.children) projectiles.push({ mount, object });
    }
    for (const { object } of projectiles) object.removeFromParent();
    return projectiles;
  }

  restoreEmbeddedProjectiles(projectiles: EmbeddedProjectile[]) {
    for (const entry of projectiles) {
      if (!this.rig) {
        this.body.add(entry.object);
        entry.object.visible = false;
        this.pendingProjectiles.push(entry);
        continue;
      }
      const mount = this.projectileMounts.get(entry.mount);
      if (mount) { mount.add(entry.object); entry.object.visible = true; }
      else entry.object.removeFromParent();
    }
  }

  /** Kilven materiaalit omiksi kopioiksi, joihin voi leikata loven ja joista saa sirpaleet. */
  private prepareShield(shield: THREE.Object3D) {
    const box = new THREE.Box3();
    shield.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.computeBoundingBox();
      box.union(m.geometry.boundingBox!);
    });
    const size = box.getSize(new THREE.Vector3());
    const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
    const dims = [size.x, size.y, size.z];
    const thin = dims.indexOf(Math.min(...dims));
    const [u, v] = axes.filter((_, i) => i !== thin);
    box.getCenter(this.shieldBasis.center);
    this.shieldBasis.u.copy(u);
    this.shieldBasis.v.copy(v);
    this.shieldBasis.radius = Math.max(...dims) / 2;
    this.shieldUniforms = patchShield(shield, this.shieldBasis);
    shield.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        this.shieldMeshes.push(m);
        this.shieldMats.push(m.material as THREE.MeshStandardMaterial);
      }
    });
  }

  /** Kilven kulumisvaihe näkyviin (0 = ehjä … 4 = romu). Sama kilpi näkyy kädessä ja selässä. */
  setShieldWear(stage: number) {
    this.shieldWear = stage;
    for (const u of this.shieldUniforms) u.uWear.value = stage;
  }

  get shieldWearStage() { return this.shieldWear; }

  /** Kilpi hajoaa: se poistuu kädestä ja palaset lentävät maahan. Palauttaa sirpaleet päivitettäviksi. */
  breakShield(): ShieldDebris | null {
    if (!this.hasShield) return null;
    const shield = this.shieldModel;
    const host = this.projectileMounts.get("shield");
    if (!shield) { this.hideShield(); return null; }
    // Irrota nuolten ryhmä kloonauksen ajaksi: sama nuoli ei monistu kuuteen sirpaleeseen.
    shield.updateWorldMatrix(true, true);
    host?.removeFromParent();
    const debris = new ShieldDebris(shield, this.shieldBasis, this.shieldWear);
    if (host) {
      shield.add(host);
      for (const arrow of [...host.children]) debris.attachProjectile(arrow, shield, this.shieldBasis);
    }
    this.hideShield();
    return debris;
  }

  /** Piilottaa rikkinäisen kilven myös mallin rakentamisen jälkeen. */
  hideShield() {
    this.hasShield = false;
    this.applyEquipmentCarry();
  }

  /** Kilpi takaisin käteen annetussa kulumisvaiheessa. */
  restoreShield(wear = 0) {
    if (this.look.loadout !== "sword_shield") return;
    this.hasShield = true;
    this.setShieldWear(wear);
    this.applyEquipmentCarry();
  }

  /**
   * Vie miekan tai keihään kahva oikean nyrkin otekanavaan. Keihäs tarvitsee myös vasemman käden kanavan.
   */
  private prepareGrip(clone: THREE.Object3D, build: PohjaBuild | null) {
    const bodyInv = new THREE.Quaternion().copy(this.body.getWorldQuaternion(new THREE.Quaternion())).invert();
    for (const side of ["R", "L"] as const) {
      const s = side === "R" ? 1 : -1;
      const b = this.bones.get(`hand_${side}`)!;
      const ch = this.look.traveller && clone.getObjectByName("mount_kavelysauva") ? staffChannel(clone) : this.look.female ? GRIP_CHANNEL_F : build ? GRIP_CHANNEL_POHJA[build] : GRIP_CHANNEL;
      const pW = clone.localToWorld(ch.p.clone().setX(ch.p.x * s));
      const dW = ch.d.clone().setX(ch.d.x * s).transformDirection(clone.matrixWorld);
      const rest = b.bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(bodyInv);
      const wrist = this.body.worldToLocal(b.bone.getWorldPosition(new THREE.Vector3()));
      const pB = this.body.worldToLocal(pW.clone());
      const dB = dW.clone().applyQuaternion(bodyInv);
      // Virtuaalikehykseen: luun asento = v * canon, joten kanava = canon * rest⁻¹ * (lepoasennon kanava).
      const toV = b.canon.clone().multiply(rest.clone().invert());
      this.gripV[side].c.copy(pB.sub(wrist).applyQuaternion(toV));
      this.gripV[side].d.copy(dB.applyQuaternion(toV)).normalize();
      if (side === "R") {
        // Keihään origo (takaote) kanavan keskelle, varsi kanavan suuntaan (kärki peukalon puolelle).
        const pLoc = b.bone.worldToLocal(pW.clone());
        const dLoc = dW.clone().applyQuaternion(b.bone.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
        this.weapon.position.copy(pLoc);
        if (this.look.loadout !== "spear") {
          // Ohjaa nyrkin todellinen otekanava poseerauksen +Z-akselille, rystyset ranteen jatkeeksi.
          // Vastakierto pidikkeessä pitää terän suunnan samana eri vartaloilla.
          const wrist = gripWrist(this.gripV.R);
          const mount = b.canon.clone().invert().multiply(wrist.clone().invert());
          this.swordGrip = { wrist, mount };
          this.weapon.quaternion.copy(mount).multiply(qA.setFromAxisAngle(Z_AXIS, this.swordRoll));
          continue;
        }
        this.weapon.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dLoc);
      } else this.shieldWrist.copy(gripWrist(this.gripV.L));
    }
  }

  /**
   * Kävelysauva keihään kehykseen: varsi +z ja origo takakäden otteessa. Sauva liukuu otteessa: taistelussa
   * tyveä jää käden taakse vähän, rauhassa sauva on pystyssä ja sen kärki maassa.
   */
  private prepareStaff(clone: THREE.Object3D): THREE.Object3D | undefined {
    const staff = clone.getObjectByName("kavelysauva");
    if (!staff) return undefined;
    const holder = new THREE.Group();
    staff.removeFromParent();
    staff.visible = true;
    staff.position.set(0, 0, 0);
    staff.quaternion.setFromAxisAngle(vTmp.set(1, 0, 0), Math.PI / 2);
    holder.add(staff);
    holder.position.z = STAFF_SLIDE;
    this.staffHolder = holder;
    return holder;
  }

  /** Kahden luun käänteiskinematiikka: kyynärpää tasossa, jonka napa määrää; palauttaa olkavarren ja kyynärvarren kehykset. */
  private twoBone(S: THREE.Vector3, W: THREE.Vector3, pole: THREE.Vector3, v1: THREE.Quaternion, v2: THREE.Quaternion) {
    const [l1, l2] = this.armLen;
    const to = W.clone().sub(S);
    const d = Math.min(Math.max(to.length(), 0.05), l1 + l2 - 0.005);
    to.normalize();
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const pp = pole.clone().addScaledVector(to, -pole.dot(to)).normalize();
    const elbow = to.clone().multiplyScalar(a).addScaledVector(pp, h);
    const d1 = elbow.clone().normalize();
    const d2 = to.multiplyScalar(d).sub(elbow).normalize();
    // Kyynärnivel on sarana: olkavarren x-akseli = saranan akseli, jolloin kyynärvarsi
    // kääntyy x:n ympäri kuten suoraan ohjatussa asennossa (el < 0 taivuttaa).
    const X = new THREE.Vector3().crossVectors(d2, d1);
    if (X.lengthSq() < 1e-8) X.crossVectors(pp, d1);
    X.normalize();
    const Y = d1.clone().negate();
    const Z = new THREE.Vector3().crossVectors(X, Y);
    v1.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
    const th = Math.acos(THREE.MathUtils.clamp(d1.dot(d2), -1, 1));
    v2.copy(v1).multiply(qA.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -th));
  }

  /**
   * Käsi varrelle: kämmenen otekanavan keskipiste pisteeseen G ja kanava varren suuntaan dir.
   * Kierto varren ympäri valitaan niin, että ranne kääntyy kyynärvarteen nähden mahdollisimman vähän.
   */
  private holdShaft(side: "L" | "R", G: THREE.Vector3, dir: THREE.Vector3, pole: THREE.Vector3) {
    const S = this.body.worldToLocal(this.bones.get(`upper_arm_${side}`)!.bone.getWorldPosition(new THREE.Vector3()));
    const g = this.gripV[side];
    const q0 = new THREE.Quaternion().setFromUnitVectors(g.d, dir);
    const v = new THREE.Quaternion(), v1 = new THREE.Quaternion(), v2 = new THREE.Quaternion();
    const W = new THREE.Vector3(), rel = new THREE.Quaternion(), axis = new THREE.Vector3();
    // Hinta kierrolle phi: ranteen taivutus + puolet kämmenen kierrosta kyynärvarteen nähden.
    const cost = (phi: number) => {
      v.setFromAxisAngle(dir, phi).multiply(q0);
      W.copy(G).sub(axis.copy(g.c).applyQuaternion(v));
      this.twoBone(S, W, pole, v1, v2);
      rel.copy(v2).invert().multiply(v);
      const bend = DOWN.angleTo(axis.copy(DOWN).applyQuaternion(rel));
      const twist = 2 * Math.acos(Math.min(1, Math.abs(rel.w) / (Math.hypot(rel.y, rel.w) || 1)));
      return bend + 0.5 * twist;
    };
    // Kierto haetaan edellisen ruudun kierron läheltä, jotta käsi ei hyppää ratkaisusta toiseen.
    // Koko kierros tarkistetaan myös, ja siihen vaihdetaan vain selvästi parempaan (yli 25°).
    const local = (from: number, span: number) => {
      let best = from, bestC = cost(from);
      for (let step = span; step > 0.005; step /= 2) {
        for (const phi of [best - step, best + step]) {
          const c = cost(phi);
          if (c < bestC) { bestC = c; best = phi; }
        }
      }
      return [best, bestC] as const;
    };
    let gBest = 0, gC = Infinity;
    for (let i = 0; i < 24; i++) {
      const phi = (i / 24) * Math.PI * 2, c = cost(phi);
      if (c < gC) { gC = c; gBest = phi; }
    }
    const prev = this.roll[side];
    let [best, bestC] = local(gBest, Math.PI / 24);
    if (prev !== null) {
      const [lb, lc] = local(prev, Math.PI / 8);
      if (lc < bestC + 0.45) [best, bestC] = [lb, lc];
    }
    this.roll[side] = best;
    cost(best);
    // Kämmenen kierto (pronaatio) tapahtuu kyynärvarressa, ei ranteessa: siirretään suurin osa
    // käden kierrosta kyynärvarren oman akselin ympäri. Hihan alla kierto ei näy ranteen saumana.
    rel.copy(v2).invert().multiply(v);
    const tw = qC.set(0, rel.y, 0, rel.w);
    if (tw.lengthSq() > 1e-9) v2.multiply(tw.normalize().slerp(IDENT, 1 - FOREARM_TWIST));
    return [v1, v2, v] as const;
  }

  /** Keihään kädet: oikea käsi asennon mukaiseen otteeseen (sulautuen suoraan ohjattuun), vasen varrelle. */
  private spearArms() {
    this.body.updateMatrixWorld(true);
    const rigY = this.rig ? this.rig.position.y : 0;
    if (this.spearW > 0.001) {
      const G = this.hold.grip.clone();
      G.y += rigY;
      const ik = this.holdShaft("R", G, this.hold.dir, this.hold.poleR);
      (["upper_arm_R", "forearm_R", "hand_R"] as const).forEach((n, i) => {
        const b = this.bones.get(n)!;
        const fk = b.world.clone().multiply(qA.copy(b.canon).invert());
        this.setBone(n, fk.slerp(ik[i], this.spearW));
      });
      this.body.updateMatrixWorld(true);
    }
    if (this.spearLeftW < 0.001) return;
    const P0 = this.body.worldToLocal(this.weapon.localToWorld(new THREE.Vector3(0, 0, 0)));
    const dir = this.body.worldToLocal(this.weapon.localToWorld(new THREE.Vector3(0, 0, 1))).sub(P0).normalize();
    const G = P0.addScaledVector(dir, this.hold.front);
    const ik = this.holdShaft("L", G, dir, this.hold.poleL);
    (["upper_arm_L", "forearm_L", "hand_L"] as const).forEach((n, i) => {
      const b = this.bones.get(n)!;
      const fk = b.world.clone().multiply(qA.copy(b.canon).invert());
      this.setBone(n, this.spearLeftW >= 0.999 ? ik[i] : fk.slerp(ik[i], this.spearLeftW));
    });
  }

  /**
   * Nyrkin kehys, jonka kyynärvarsi osoittaa suuntaan A (virtuaalikehyksen −y) ja otekanava (z)
   * pystyakselille U. Kanavan kahdesta suunnasta valitaan se, jossa ranne kiertyy vähemmän.
   */
  private bowFist(side: "L" | "R", fist: THREE.Vector3, A: THREE.Vector3, U: THREE.Vector3, pole: THREE.Vector3) {
    const S = this.body.worldToLocal(this.bones.get(`upper_arm_${side}`)!.bone.getWorldPosition(new THREE.Vector3()));
    const Y = A.clone().negate();
    let best: { c: number; v1: THREE.Quaternion; v2: THREE.Quaternion; v: THREE.Quaternion } | null = null;
    for (const sz of [1, -1]) {
      const Z = U.clone().multiplyScalar(sz);
      const X = new THREE.Vector3().crossVectors(Y, Z);
      const v = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
      const W = fist.clone().sub(vTmp.set(GRIP.x, GRIP.y, GRIP.z).applyQuaternion(v));
      const v1 = new THREE.Quaternion(), v2 = new THREE.Quaternion();
      this.twoBone(S, W, pole, v1, v2);
      const rel = qC.copy(v2).invert().multiply(v);
      const c = 2 * Math.acos(Math.min(1, Math.abs(rel.w)));
      if (!best || c < best.c) best = { c, v1, v2, v };
    }
    const { v1, v2, v } = best!;
    // Kämmenen kierto viedään suurimmaksi osaksi kyynärvarteen kuten keihäsotteessa.
    const rel = qC.copy(v2).invert().multiply(v);
    const tw = qA.set(0, rel.y, 0, rel.w);
    if (tw.lengthSq() > 1e-9) v2.multiply(tw.normalize().slerp(IDENT, 1 - FOREARM_TWIST));
    return [v1, v2, v] as const;
  }

  /** Jousen tähtäys- ja jännitysasento käänteiskinematiikalla (setBowAim). */
  private bowArms() {
    const { w, elev, draw } = this.bowIk;
    const lx = this.leftX;
    // Vartalo kääntyy vasen olka kohti maalia; pää palaa katsomaan tähtäyssuuntaan.
    const chest = this.bones.get("chest")!;
    const S = chest.world.clone().multiply(qA.copy(chest.canon).invert());
    const turn = qB.setFromAxisAngle(vTmp.set(0, 1, 0), -lx * BOW_TORSO_TURN * w);
    const St = new THREE.Quaternion().copy(turn).multiply(S);
    const head = new THREE.Quaternion().setFromEuler(eul.set(-elev * 0.75 + 0.05, 0, 0));
    const headW = new THREE.Quaternion().slerpQuaternions(
      this.bones.get("head")!.world.clone().multiply(qA.copy(this.bones.get("head")!.canon).invert()), head, w);
    this.setBone("spine", qA.slerpQuaternions(IDENT, St, 0.5));
    this.setBone("chest", St);
    this.setBone("neck", qA.slerpQuaternions(St, headW, 0.5));
    this.setBone("head", headW);
    this.body.updateMatrixWorld(true);

    const H = this.body.worldToLocal(this.bones.get("head")!.bone.getWorldPosition(new THREE.Vector3()));
    const SL = this.body.worldToLocal(this.bones.get("upper_arm_L")!.bone.getWorldPosition(new THREE.Vector3()));
    const A = new THREE.Vector3(0, Math.sin(elev), Math.cos(elev));
    const U = new THREE.Vector3(0, 1, 0).addScaledVector(A, -A.y).normalize();
    const right = new THREE.Vector3(-lx, 0, 0);
    // Ankkuri (täysi jännitys): oikea suupieli. Nuolen linja kulkee siitä tähtäyssuuntaan.
    const anchor = H.clone().addScaledVector(right, BOW_ANCHOR.side).addScaledVector(U, -BOW_ANCHOR.down)
      .addScaledVector(A, BOW_ANCHOR.fwd);
    // Kahva linjalle niin kauas kuin vasen käsi ylettää (vedon pituus enintään BOW_DRAW_LEN).
    const reach = (this.armLen[0] + this.armLen[1]) * 0.985 - GRIP.y;
    const f = anchor.clone().sub(SL);
    const b = f.dot(A), c = f.lengthSq() - reach * reach;
    const disc = b * b - c;
    const tMax = disc > 0 ? -b + Math.sqrt(disc) : BOW_DRAW_LEN;
    const len = THREE.MathUtils.clamp(tMax, BOW_BRACE + 0.2, BOW_DRAW_LEN);
    const grip = anchor.clone().addScaledVector(A, len);
    // Jänteen vetokohta: lepoasennossa kahvan takana jännekorkeudella, täydellä jännityksellä ankkurissa.
    const nock = grip.clone().addScaledVector(A, -(BOW_BRACE + (len - BOW_BRACE) * draw));
    const poleL = new THREE.Vector3(lx * 0.6, -1, -0.1);
    const poleR = new THREE.Vector3(-lx * 0.8, 0.35, -1);
    const ikL = this.bowFist("L", grip, A, U, poleL);
    const ikR = this.bowFist("R", nock, A, U, poleR);
    for (const [side, ik] of [["L", ikL], ["R", ikR]] as const) {
      (["upper_arm", "forearm", "hand"] as const).forEach((n, i) => {
        const name = `${n}_${side}` as BoneName;
        const bn = this.bones.get(name)!;
        const fk = bn.world.clone().multiply(qA.copy(bn.canon).invert());
        this.setBone(name, w >= 0.999 ? ik[i] : fk.slerp(ik[i], w));
      });
    }
  }

  /** Mittari: jalkaterien paikka maailmassa (x, y, z) ja askelsyklin vaihe. Savutestiin. */
  /**
   * Väistöaskel: u = vaihe 0..1 (null = ei väistöä), dir = askeleen suunta maailmassa, distance = pituus.
   * Sivuaskeleessa johtava jalka on liikkeen puoleinen (vaihtoaskel, jalat eivät mene ristiin).
   * Taka-askeleessa etummainen jalka astuu ensin toisen taakse ja toinen palaa taakse: kaksi askelta
   * taaksepäin pitävät haara-asennon kapeana (taempi ensin venytti sen 1,3 metriin).
   */
  setSidestep(u: number | null, dir: THREE.Vector3, distance: number) {
    if (u === null) { this.sidestep = null; return; }
    const yaw = this.root.rotation.y, c = Math.cos(yaw), sn = Math.sin(yaw);
    const x = (dir.x * c - dir.z * sn) * distance, z = (dir.x * sn + dir.z * c) * distance;
    // Johtava jalka valitaan askeleen alussa ja pidetään loppuun asti.
    const leadLeft = this.sidestep?.leadLeft
      ?? (Math.abs(x) >= 0.5 * Math.abs(z) ? Math.sign(x) === this.leftX : this.pose.stride > 0);
    this.sidestep = { u, x, z, leadLeft };
  }

  feetDebug() {
    if (!this.rig) return null;
    this.root.updateMatrixWorld(true);
    const at = (n: BoneName) => this.bones.get(n)!.bone.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(3));
    return {
      L: at("foot_L"), R: at("foot_R"), hips: at("hips"), root: this.root.position.toArray().map((v) => +v.toFixed(3)),
      phase: +this.walkPhase.toFixed(3), duty: +this.duty.toFixed(3), speed: +this.vel.length().toFixed(2),
    };
  }

  /**
   * Mittari: kummankin käden otekanavan keskipisteen etäisyys keihään akselista (m),
   * kanavan ja varren välinen kulma (deg) sekä ranteen kääntö kyynärvarteen nähden (deg).
   */
  spearGripDebug() {
    if (this.look.loadout !== "spear" || !this.rig) return null;
    this.root.updateMatrixWorld(true);
    const P0 = this.weapon.localToWorld(new THREE.Vector3(0, 0, 0));
    const dir = this.weapon.localToWorld(new THREE.Vector3(0, 0, 1)).sub(P0).normalize();
    const out: Record<string, number> = {};
    for (const side of ["R", "L"] as const) {
      const h = this.bones.get(`hand_${side}`)!, f = this.bones.get(`forearm_${side}`)!;
      const vH = h.world.clone().multiply(h.canon.clone().invert());
      const vF = f.world.clone().multiply(f.canon.clone().invert());
      const bq = this.body.getWorldQuaternion(new THREE.Quaternion());
      const c = h.bone.getWorldPosition(new THREE.Vector3()).add(this.gripV[side].c.clone().applyQuaternion(vH).applyQuaternion(bq));
      const rel = c.sub(P0);
      out[`grip${side}`] = rel.addScaledVector(dir, -rel.dot(dir)).length();
      const cd = this.gripV[side].d.clone().applyQuaternion(vH).applyQuaternion(bq);
      out[`angle${side}`] = THREE.MathUtils.radToDeg(Math.acos(Math.min(1, Math.abs(cd.dot(dir)))));
      // Ranteen taivutus (kämmenen akselin kulma kyynärvarteen) ja kierto kyynärvarren ympäri.
      const r = vF.invert().multiply(vH);
      out[`wrist${side}`] = THREE.MathUtils.radToDeg(DOWN.angleTo(DOWN.clone().applyQuaternion(r)));
      const tw = new THREE.Quaternion(0, r.y, 0, r.w).normalize();
      out[`twist${side}`] = THREE.MathUtils.radToDeg(2 * Math.acos(Math.min(1, Math.abs(tw.w))));
    }
    return out;
  }

  /**
   * Kilpikäsi: kilpi kääntyy, ja nyrkki seuraa sen vaakasuoraa kahvaa. fo = kyynärvarren virtuaalikehys,
   * joka saa osan kierrosta; palm = käden kehys. Kahvan keskikohta pysyy aina nyrkin otekanavassa.
   */
  private shieldArm(fo: THREE.Quaternion, palm: THREE.Quaternion) {
    const holder = this.shieldHolder!;
    // Levossa ranne antaa periksi ja kilpi roikkuu kahvastaan pystyssä kyljellä, pinta ulospäin
    // ja hieman eteen. Torjunnassa se kääntyy takaisin kyynärvarren eteen.
    const hang = new THREE.Quaternion().setFromEuler(eul.set(0, this.leftX * SHIELD_HANG_YAW, 0));
    const hw = this.shieldHang * this.shieldHang * (3 - 2 * this.shieldHang);
    const shield = fo.clone().multiply(qA.setFromAxisAngle(X_AXIS, Math.PI / 2)).slerp(hang, hw);
    // Peukalon puoli osoittaa roikkuessa eteen ja torjunnassa vartalon keskelle (kämmen alaspäin).
    const bar = new THREE.Vector3(-this.leftX, 0, 0).applyQuaternion(shield);
    const local = bar.clone().applyQuaternion(qA.copy(fo).invert());
    const twist = Math.atan2(local.x, local.z);
    const wrist = new THREE.Vector3(0, -this.armLen[1], 0).applyQuaternion(fo);
    palm.copy(fo).multiply(qA.setFromAxisAngle(Y_AXIS, twist));
    // Loppu kulmasta tulee ranteen taivutuksesta, enintään SHIELD_WRIST_MAX.
    const channel = Z_AXIS.clone().applyQuaternion(palm);
    const bend = channel.angleTo(bar);
    qB.setFromUnitVectors(channel, bar);
    if (bend > SHIELD_WRIST_MAX) qB.slerp(IDENT, 1 - SHIELD_WRIST_MAX / bend);
    palm.premultiply(qB).multiply(this.shieldWrist);
    fo.multiply(qA.setFromAxisAngle(Y_AXIS, twist * FOREARM_TWIST));
    const toBone = qA.copy(fo).multiply(this.bones.get("forearm_L")!.canon).invert();
    holder.position.copy(this.gripV.L.c).applyQuaternion(palm).add(wrist)
      .sub(vTmp.set(0, 0, SHIELD_HANDLE_Z).applyQuaternion(shield)).applyQuaternion(toBone);
    holder.quaternion.copy(toBone).multiply(shield);
  }

  private boneY(name: BoneName) {
    return this.bones.get(name)!.bone.getWorldPosition(vTmp).y - this.body.getWorldPosition(new THREE.Vector3()).y;
  }

  /** Asettaa luun hahmokoordinaatiston kierron v (virtuaalinen nivelkehys) mukaan. */
  private setBone(name: BoneName, v: THREE.Quaternion) {
    const b = this.bones.get(name)!;
    b.world.copy(v).multiply(b.canon);
    const pw = b.parent ? this.bones.get(b.parent)!.world : IDENT;
    b.bone.quaternion.copy(qC.copy(pw).invert()).multiply(b.world);
  }

  private apply() {
    if (!this.rig) return;
    const p = this.pose;
    // Kaatumisen osuus 0..1: jalat, selän sivutaivutus ja pään kääntö sulautuvat makuuasentoon.
    const fw = this.fall * this.fall * (3 - 2 * this.fall);
    const fp = this.fallen;
    // Elävyys: paikallaan paino siirtyy hitaasti jalalta toiselle ja hahmo hengittää; kävellessä
    // lantio kiertyy askeleen mukaan ja hartiat tekevät vastaliikkeen. Kaatuneella ei mitään näistä.
    const G = GAIT, TAU = Math.PI * 2;
    const life = 1 - fw;
    const speed = this.vel.length();
    // Väistöaskel ohittaa kävelyn askelluksen: jalat astuvat askeleen käyrää pitkin (sidestepPose).
    const ss = this.sidestep, sp = ss ? sidestepPose(ss.u) : null;
    const w = THREE.MathUtils.smoothstep(speed, G.startSpeed, G.fullSpeed) * life * (1 - this.sideW);
    const sneak = this.sneakBlend * life * (1 - this.sideW);
    const sideBell = ss ? Math.sin(Math.PI * ss.u) * life : 0;
    const calm = (1 - 0.7 * w) * life;
    const t = this.idleT;
    const idle = Math.sin(t * 1.15) * 0.75 + Math.sin(t * 2.63 + 1.3) * 0.25;
    const breath = Math.sin(t * 1.75) * G.breath * life;
    const dir = this.stepDir, duty = this.duty;
    const onLeft = Math.cos(TAU * (this.walkPhase - duty / 2)); // +1 = paino vasemmalla jalalla
    const leftLead = Math.cos(TAU * this.walkPhase); // +1 = vasen jalka edessä
    const pelvisX = idle * G.idleShift * calm + this.leftX * onLeft * G.hipShift * w
      - this.leftX * SHIELD_BRACE.side * this.brace * this.braceK * life * (1 - w) * (1 - this.sideW);
    // Tuenta: lantio laskee ja siirtyy takajalan päälle, jalkaterät pysyvät paikoillaan.
    const brace = this.brace * this.braceK * life * (1 - 0.6 * w) * (1 - this.sideW);
    const pelvisZ = -SHIELD_BRACE.back * brace;
    const hipRoll = idle * G.idleRoll * calm + this.leftX * onLeft * G.hipRoll * w
      + (ss ? Math.sign(ss.x) * this.leftX * SIDESTEP.roll * sideBell : 0);
    const hipYaw = Math.sin(t * 0.83 + 2) * G.idleYaw * calm - this.leftX * leftLead * G.hipYaw * w * dir.y;
    const lean = G.lean * w * dir.y * Math.min(1, speed / 3.4);
    const { age, side: hitSide, forward: hitForward } = this.projectileFlinch;
    const flinchPhase = age / PROJECTILE_FLINCH_TIME;
    const flinch = Math.sin(Math.PI * flinchPhase) * (1 - flinchPhase) ** 2 * life;
    const hitPitch = hitForward * flinch * 0.42, hitRoll = -hitSide * flinch * 0.38;
    const S = new THREE.Quaternion().setFromEuler(eul.set(
      p.spinePitch + breath + lean + SHIELD_BRACE.lean * brace + SNEAK_GAIT.lean * sneak + hitPitch,
      p.spineYaw - hipYaw * G.counter, fp.spineRoll * fw - hipRoll * G.counter + hitRoll,
    ));
    const H = new THREE.Quaternion().setFromEuler(eul.set(
      p.headPitch - breath * 0.6 - SHIELD_BRACE.lean * 0.8 * brace - lean * 0.7 - SNEAK_GAIT.headCounter * sneak - hitPitch * 0.4,
      -p.spineYaw * 0.5 + hipYaw * G.counter * 0.8 + fp.headYaw * fw, hipRoll * G.counter * 0.8 - hitRoll * 0.35,
    ));
    const half = new THREE.Quaternion().slerpQuaternions(IDENT, S, 0.5);
    this.setBone("hips", new THREE.Quaternion().setFromEuler(eul.set(0, hipYaw, hipRoll)));
    this.setBone("spine", half);
    this.setBone("chest", S);
    this.setBone("neck", qA.copy(S).multiply(qB.slerpQuaternions(IDENT, H, 0.5)));
    this.setBone("head", qA.copy(S).multiply(H));

    const arm = (side: "L" | "R", shX: number, shZ: number, el: number, hand: THREE.Quaternion | null) => {
      const sh = new THREE.Quaternion().copy(S).multiply(qA.setFromEuler(eul.set(shX, 0, shZ)));
      const fo = sh.clone().multiply(qA.setFromEuler(eul.set(el, 0, 0)));
      const palm = hand ? fo.clone().multiply(hand) : fo.clone();
      if (hand && side === "R" && this.swordGrip && this.meleeReady && !this.bowMode) {
        // Pidä miekan liikerata ennallaan. Siirrä rannetta otteen muutoksen verran ja
        // ratkaise kyynärpää alkuperäisessä taivutustasossa, olkapää origona.
        const wrist = DOWN.clone().applyQuaternion(sh).multiplyScalar(this.armLen[0])
          .addScaledVector(vTmp.copy(DOWN).applyQuaternion(fo), this.armLen[1])
          .add(vTmp.set(GRIP.x, GRIP.y, GRIP.z).applyQuaternion(palm));
        // Sivalluksen latauksessa ja pistotorjunnassa vanha poseeraus taittaisi ranteen
        // yli 120°. Kierrä sen sijaan otetta varren ympäri ja jaa kierto käsivarren luille.
        const roll = -2.1 * THREE.MathUtils.smoothstep(p.rHandX, 1.2, 2.4);
        palm.multiply(qA.setFromAxisAngle(Z_AXIS, roll)).multiply(this.swordGrip.wrist);
        this.weapon.quaternion.copy(this.swordGrip.mount).multiply(qA.setFromAxisAngle(Z_AXIS, this.swordRoll - roll));
        wrist.sub(vTmp.copy(this.gripV.R.c).applyQuaternion(palm));
        this.twoBone(ORIGIN, wrist, Z_AXIS.clone().negate().applyQuaternion(sh), sh, fo);
        sh.multiply(qA.setFromAxisAngle(DOWN, roll * 0.35));
        fo.multiply(qA.setFromAxisAngle(DOWN, roll * 0.8));
      }
      if (side === "L" && this.shieldHolder && this.shieldReady && this.hasShield && !this.bowMode) this.shieldArm(fo, palm);
      this.setBone(`upper_arm_${side}`, sh);
      this.setBone(`forearm_${side}`, fo);
      this.setBone(`hand_${side}`, palm);
    };
    // Vapaat kädet kävellessä: vasen käsi taakse, kun vasen jalka on edessä, ja päinvastoin.
    // Eteen heilahtava käsi taipuu kyynärpäästä enemmän; hengitys liikuttaa käsiä hiukan.
    const swingAmp = THREE.MathUtils.lerp(G.armSwing, G.armSwingRun, THREE.MathUtils.smoothstep(speed, G.walkSpeed, G.runSpeed));
    const aw = this.relax * life;
    const swing = leftLead * swingAmp * dir.y * w * aw; // + = vasen käsi taakse, oikea eteen
    const backShield = !this.shieldReady && this.hasShield && this.shieldModel?.parent === this.shieldBackCarrier;
    // Selkäkilven kanssa vain taakse kulkeva puolikas rajoitetaan. Käsi saa yhä heilahtaa
    // eteen, mutta ei leikkaa kilven suuren kiekon läpi kummallakaan puolella.
    const rearLimit = 0.065;
    const swingR = backShield ? Math.max(swing, -rearLimit) : swing;
    const swingL = backShield ? Math.min(swing, rearLimit) : swing;
    const sway = idle * G.armSway * calm * aw;
    const fwdR = Math.max(0, swing) / Math.max(swingAmp, 1e-3), fwdL = Math.max(0, -swing) / Math.max(swingAmp, 1e-3);
    arm("R", p.rShX - swingR + sway, p.rShZ - sway * 0.6, p.rEl - G.armElbow * fwdR * w * aw, qB.setFromEuler(eul.set(p.rHandX, p.rHandY, 0, "YXZ")).clone());
    // Yhden käden miekalla vapaa vasen käsi ei kanna kilpeä: se saa hengityksen ja
    // askelen mukana pienen oman vastaliikkeen sekä rennomman ranteen. Varsinaiset
    // lyöntikohtaiset vastapainoasennot tulevat SWORD_FREE_ARM-taulukosta.
    const freeSword = this.look.loadout === "sword";
    const freeSwing = freeSword
      ? (-this.leftX * leftLead * 0.09 * w * dir.y + idle * 0.045 * calm) * life
      : 0;
    const freeHand = freeSword
      ? qB.slerpQuaternions(
        IDENT,
        qA.setFromEuler(eul.set(-0.14 + idle * 0.035 * calm, this.leftX * 0.2, -this.leftX * 0.08)),
        life,
      ).clone()
      : null;
    const ls = freeSwing * (1 - aw);
    // Kilpi työntyy ensin hieman eteen, ja kyynärpää joustaa kun vartalo asettuu sen taakse.
    const armGive = SHIELD_BRACE.give * (1 - this.shieldHang) * THREE.MathUtils.clamp(this.braceVel / 7, 0, 1);
    arm("L", p.lShX + ls + swingL - sway, p.lShZ - ls * 0.35 + sway * 0.6, p.lEl + armGive - Math.abs(ls) * 0.3 - G.armElbow * fwdL * w * aw, freeHand);
    eul.order = "XYZ";
    if (this.shieldBackCarrier) {
      const step = backShield ? leftLead * w * life : 0;
      this.shieldBackCarrier.position.set(step * 0.028, Math.abs(step) * 0.007, 0);
      this.shieldBackCarrier.quaternion.setFromEuler(eul.set(0, -step * 0.12, step * 0.05));
    }
    if (this.look.loadout === "spear") this.spearArms();
    if (this.bowMode && this.bowHolder && this.bowIk.w > 0.001) this.bowArms();
    this.applyFingers();

    // Jalat: asennon mukainen jalan paikka lasketaan ensin (reisi ja polvi), siihen lisätään
    // askel, ja nivelkulmat ratkaistaan jalan paikasta. Näin maassa oleva jalka liikkuu
    // vartaloon nähden täsmälleen hahmon nopeudella taaksepäin eikä liu'u maata pitkin.
    // Kesken kaatumisen polvet pettävät hetkeksi, jotta hahmo ei kaadu jäykkänä lautana.
    const buckle = Math.sin(this.fall * Math.PI) * 0.35;
    const [l1, l2] = this.legLen;
    const reach = (l1 + l2) * 0.995;
    const stepLen = this.stepLen;
    const lift = (G.liftBase + G.liftPerSpeed * speed) * w * THREE.MathUtils.lerp(1, SNEAK_GAIT.liftScale, sneak);
    // Luurangon lepoasennossa jalat haraavat ulos. Kävellessä jalat astuvat lähemmäs keskilinjaa, rauhan
    // seisonnassa ne ovat hieman koolla ja taisteluasennossa leveämmin. Sivuttain kävellessä kapennus väistyy,
    // jotta jalat eivät mene ristiin.
    const narrow = (w * THREE.MathUtils.lerp(G.walkNarrowGuard, G.walkNarrow, this.relax) * (1 - 0.7 * Math.abs(dir.x))
      + (1 - w) * this.relax * G.standNarrow) * life;
    const foot = (side: "L" | "R", thighRot: number, kneeRot: number) => {
      const a = -thighRot;
      const out = { x: 0, y: -(l1 * Math.cos(a) + l2 * Math.cos(a - kneeRot)), z: l1 * Math.sin(a) + l2 * Math.sin(a - kneeRot), up: 0 };
      const ph = (this.walkPhase + (side === "L" ? 0 : 0.5)) % 1;
      let along: number;
      if (ph < duty) along = 0.5 - ph / duty; // maassa: tasaisesti edestä taakse
      else {
        // Heilahdus takaa eteen. Alku- ja loppunopeus vastaavat maassa oloa, jotta jalka ei nykäise.
        const u = (ph - duty) / (1 - duty), m = Math.max(-1, -(1 - duty) / duty);
        const u2 = u * u, u3 = u2 * u;
        along = (2 * u3 - 3 * u2 + 1) * -0.5 + (u3 - 2 * u2 + u) * m + (-2 * u3 + 3 * u2) * 0.5 + (u3 - u2) * m;
        // Nousu huipentuu heilahduksen alkupuolella: kantapää nousee takana ja polvi koukistuu.
        out.up = Math.sin(Math.PI * Math.pow(u, G.liftSkew));
      }
      // Sivuaskeleessa kumpikin jalka askeltaa enimmäkseen oman puolensa ulkopuolella, jotta jalat eivät mene ristiin.
      const sideSign = side === "L" ? this.leftX : -this.leftX;
      out.x += (dir.x * along + sideSign * 0.25 * Math.abs(dir.x)) * stepLen * w - pelvisX - sideSign * narrow;
      out.z += dir.y * along * stepLen * w - pelvisZ;
      out.y += out.up * lift;
      if (ss && sp) {
        // Väistöaskel: jalka on vartaloon nähden siinä, mihin se on omaa käyräänsä pitkin ehtinyt.
        const lead = (side === "L") === ss.leadLeft;
        const k = (lead ? sp.lead : sp.trail) - sp.body;
        // Haara-asentoa ei voi kaventaa siirtämällä jalkoja: maassa oleva jalka liukuisi. Leveyttä säätää askeleen pituus.
        out.x += ss.x * k * life;
        out.z += ss.z * k * life;
        out.y += (lead ? sp.leadUp : sp.trailUp) * THREE.MathUtils.lerp(SIDESTEP.liftBack, SIDESTEP.lift, lateral) * life;
      }
      return out;
    };
    // Haara-asento sulautuu osin pois kävellessä, jotta askel ei jää toispuoleiseksi. Sivuaskeleessa polvet
    // koukistuvat hieman lisää; taka-askel ja kävelyn tukijalka pysyvät suorempina (ei "istuvaa" ilmettä).
    const st = p.stride * (1 - w * 0.6);
    const sf = Math.max(0, st), sb = Math.max(0, -st);
    const lateral = ss ? Math.abs(ss.x) / Math.max(1e-6, Math.hypot(ss.x, ss.z)) : 0;
    const crouch = THREE.MathUtils.lerp(p.crouch, SNEAK_GAIT.crouch, sneak) + SIDESTEP.crouch * sideBell * lateral;
    const fL = foot("L", -crouch * 1.2 - st, crouch * 2 + sf * 0.35 + sb * 0.6);
    const fR = foot("R", -crouch * 1.2 + st, crouch * 2 + sb * 0.35 + sf * 0.6);
    // Tukiaskel: kun haara-asento aukeaa nopeasti (isku), etujalka nousee ja astuu eikä laahaa maata.
    fL.y += THREE.MathUtils.clamp(this.strideVel * 0.03, 0, 0.13) * life;
    // Jos jalka ei yllä paikkaansa, lantio laskeutuu: tästä syntyy askelluksen pieni pystyliike.
    let drop = 0;
    // Ilmassa oleva jalka ei vedä lantiota alas.
    // Väistöaskeleen leveässä haara-asennossa lantio laskee täyden matkan, jotta maassa oleva jalka ylettyy eikä liu'u.
    const dropK = THREE.MathUtils.lerp(0.55, 1, this.sideW);
    for (const f of [fL, fR]) drop = Math.max(drop, dropK * (1 - f.up * w) * (-f.y - Math.sqrt(Math.max(0.01, reach * reach - f.x * f.x - f.z * f.z))));
    drop += SHIELD_BRACE.drop * brace;
    const leg = (side: "L" | "R", tgt: { x: number; y: number; z: number; up: number }) => {
      const x = tgt.x, y = tgt.y + drop, z = tgt.z;
      const r = Math.min(reach, Math.max(Math.abs(l1 - l2) + 0.01, Math.hypot(x, y, z)));
      const knee = Math.PI - Math.acos(THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - r * r) / (2 * l1 * l2), -1, 1));
      const open = Math.acos(THREE.MathUtils.clamp((l1 * l1 + r * r - l2 * l2) / (2 * l1 * r), -1, 1));
      const thighRot = -(Math.atan2(z, Math.hypot(x, y)) + open);
      const spread = Math.atan2(x, -y);
      const f = side === "L" ? fp.legL : fp.legR;
      const tx = thighRot + (f.x - thighRot) * fw - buckle * 1.1;
      const kn = knee + (f.knee - knee) * fw + buckle * 2;
      const th = new THREE.Quaternion().setFromEuler(eul.set(tx, f.y * fw, spread + (f.z - spread) * fw, "ZXY"));
      eul.order = "XYZ";
      this.setBone(`thigh_${side}`, th);
      const sh = th.clone().multiply(qA.setFromEuler(eul.set(kn, 0, 0)));
      this.setBone(`shin_${side}`, sh);
      // Ilmassa jalkaterä seuraa säärtä enemmän, jolloin varpaat osoittavat alas ponnistuksen jälkeen.
      this.setBone(`foot_${side}`, qA.slerpQuaternions(sh, IDENT, 0.7 - 0.3 * tgt.up * w + 0.3 * THREE.MathUtils.clamp(brace, 0, 1)));
    };
    leg("L", fL);
    leg("R", fR);

    // Lantio seuraa jalkoja: alempi jalka pysyy maassa kyykyssä ja askeleessa.
    const hips = this.bones.get("hips")!.bone;
    hips.position.copy(this.hipsRest);
    this.rig.position.set(pelvisX, 0, pelvisZ);
    this.rig.updateMatrixWorld(true);
    const low = Math.min(this.boneY("foot_L"), this.boneY("foot_R"));
    this.rig.position.y = this.footRestY - low - this.sink;
  }

  /** Sormet auki sen mukaan, kuinka paljon kämmen on auki (0 = nyrkki, 1 = suorat sormet). */
  private applyFingers() {
    for (const side of ["L", "R"] as const) {
      const f = this.fingers[side];
      if (!f) continue;
      const open = this.handOpen[side];
      f.bones.forEach((b, i) => b.quaternion.copy(f.rest[i]).multiply(qA.setFromAxisAngle(Z_AXIS, FINGER_OPEN[i] * open)));
    }
  }

  /** Liu'uttaa asentoa kohti kohdeasentoa. rate = kuinka nopeasti (1/s). */
  animate(target: Pose, rate: number, dt: number, moveSpeed: number, sneaking = false) {
    let k = 1 - Math.exp(-rate * dt);
    if (this.fall > 0) target = this.fallen.pose;
    else if (!this.meleeReady && target === POSES.guard) target = POSES.rest;
    else if (!this.shieldReady && target === POSES.guard && this.look.loadout === "spear") target = POSES.restSpear;
    // Keihäsmiehen eleet tehdään vasemmalla kädellä keihäs oikeassa kädessä kantoasennossa.
    const gesture = isGesturePose(target);
    const spearHeld = this.meleeReady && this.look.loadout === "spear";
    const spearTarget = spearHeld && gesture ? POSES.restSpear : target;
    const gestureArm = !gesture ? null : this.bowMode ? BOW_GESTURE_ARM : this.meleeReady && !spearHeld ? SWORD_GESTURE_ARM : null;
    // Kilpikäsi: kilpi pysyy vartalon edessä ja nousee torjunnassa eteen, ei pään päälle.
    const over = this.hasShield && this.shieldReady
      ? (BLOCK_POSES.has(target) ? SHIELD_BLOCK : SHIELD_ARM.has(target) ? SHIELD_GUARD : null)
      : spearHeld ? SPEAR.get(target) ?? null
        : this.look.loadout === "sword" ? SWORD_FREE_ARM.get(target) ?? null : null;
    // Kilpitorjunta: kilpi nousee BLOCK_RAISE-tahdissa ja vartalo asettuu sen taakse hieman jäljessä.
    const shieldUp = this.hasShield && this.shieldReady && BLOCK_POSES.has(target);
    this.sinceBlock = shieldUp ? 0 : this.sinceBlock + dt;
    // Laskussa kilvellä on massaa: liike kiihtyy alussa. Uusi isku tai torjunta käyttää omaa nopeuttaan.
    const lowering = this.hasShield && target === POSES.guard && this.sinceBlock < SHIELD_LOWER.time;
    if (lowering) k = 1 - Math.exp(-rate * dt * THREE.MathUtils.lerp(SHIELD_LOWER.start, 1, THREE.MathUtils.smoothstep(this.sinceBlock, 0, SHIELD_LOWER.ease)));
    const b = shieldUp ? SHIELD_BRACE.up : SHIELD_BRACE.down;
    for (let left = dt; left > 1e-6; left -= 1 / 60) {
      const h = Math.min(left, 1 / 60);
      this.braceVel += ((shieldUp ? 1 : 0) - this.brace) * b.rate * b.rate * h - 2 * b.damping * b.rate * this.braceVel * h;
      this.brace += this.braceVel * h;
    }
    // Nostossa kilpi kääntyy ensin vartalon eteen, laskussa se painuu ensin alas ja kääntyy vasta sitten kyljelle.
    const kHang = 1 - Math.pow(1 - k, shieldUp ? 1.35 : lowering ? 0.75 : 1);
    this.shieldHang += ((SHIELD_FRONT.has(target) ? 0 : 1) - this.shieldHang) * kHang;
    // Laskeva lantio vie kilpeä alaspäin: käsi nousee sen verran nopeammin, että suoja on valmis entisessä ajassa.
    const kLift = 1 - Math.pow(1 - k, SHIELD_BRACE.lift);
    if (this.swordGrip) {
      // Valmiudessa ja ylälyönnissä särmä on eteenpäin. Sivalluksessa +X on jo lyönnin suunta.
      const goal = target === POSES.slashWindup || target === POSES.slashStrike ? 0 : -Math.PI / 2;
      this.swordRoll += (goal - this.swordRoll) * k;
    }
    if (this.axeRoll) {
      // Ylälyönnissä miekan kehys liikkuu lappeen suuntaan; kirves kääntyy ranteesta neljänneskierroksen,
      // jotta terä (+x) johtaa. Sivalluksessa terä johtaa jo valmiiksi (mitattu pelissä 2026-11-26).
      const goal = this.fall > 0 ? 0 : AXE_ROLL.get(target) ?? 0;
      this.axeRollAngle += (goal - this.axeRollAngle) * (1 - Math.exp(-14 * dt));
      this.axeRoll.rotation.z = this.axeRollAngle;
    }
    const strideWas = this.pose.stride;
    // Rauhan lepoasennossa kädet ovat vapaat ja heiluvat; eleet ja taisteluasennot hallitsevat käsiä itse.
    this.relax += ((target === POSES.rest || target === POSES.restSpear ? 1 : 0) - this.relax) * k;
    this.sideW += ((this.sidestep ? 1 : 0) - this.sideW) * (1 - Math.exp(-25 * dt));
    this.sneakBlend += ((sneaking ? 1 : 0) - this.sneakBlend) * k;
    // Kämmenet: rauhassa ja eleissä sormet ovat rennosti auki, taistelussa ase- ja kilpikäsi puristaa nyrkkiin.
    const freeHands = target === POSES.rest || target === POSES.restSpear || gesture;
    const openAmt = gesture ? 0.9 : 0.7;
    const goalR = this.bowMode ? 0.12 : freeHands && !this.meleeReady ? openAmt : 0;
    const goalL = this.bowMode ? 0 : freeHands ? openAmt : this.look.loadout === "sword" ? 0.35 : 0;
    const kh = 1 - Math.exp(-9 * dt);
    this.handOpen.R += (goalR - this.handOpen.R) * kh;
    this.handOpen.L += (goalL - this.handOpen.L) * kh;
    // Kirveellä on oma valmiusasento (AXE_ARM): käsi koukussa lähempänä vartaloa, ei miekan ojennusta.
    const axeArm = this.axeRoll ? AXE_ARM.get(target) : undefined;
    for (const key of KEYS) {
      const goal = axeArm && key in axeArm ? axeArm[key]!
        : over && key in over ? over[key as keyof typeof over]!
          : gestureArm?.[key] ?? target[key];
      this.pose[key] += (goal - this.pose[key]) * (shieldUp && (key === "lShX" || key === "lEl") ? kLift : k);
    }
    if (dt > 1e-6) this.strideVel += ((this.pose.stride - strideWas) / dt - this.strideVel) * (1 - Math.exp(-30 * dt));
    if (this.look.loadout === "spear") {
      const st = (this.look.traveller && STAFF_HOLD.get(spearTarget)) || SPEAR_HOLD.get(spearTarget);
      this.spearW += ((st && spearHeld ? 1 : 0) - this.spearW) * k;
      // Kun keihäs ei ole kädessä, vasenkaan käsi ei hae otetta näkymättömästä varresta.
      this.spearLeftW += ((!spearHeld || spearTarget === POSES.restSpear || this.bowMode ? 0 : 1) - this.spearLeftW) * k;
      if (this.staffHolder) this.staffHolder.position.z = STAFF_SLIDE * this.spearLeftW;
      if (st) {
        const h = spearHold(st);
        this.hold.grip.lerp(h.grip, k);
        this.hold.dir.lerp(h.dir, k).normalize();
        this.hold.poleR.lerp(h.poleR, k);
        this.hold.poleL.lerp(h.poleL, k);
        this.hold.front += (h.front - this.hold.front) * k;
      }
    }
    // Nopeus mitataan hahmon todellisesta siirtymästä, jolloin askel osoittaa liikkeen suuntaan
    // (eteen, taakse tai sivulle) eikä hahmo kävele paikallaan seinää vasten. moveSpeed kertoo,
    // onko liike kävelyä: syöksyn ja iskun työntö eivät ole askellusta.
    const G = GAIT, pos = this.root.position;
    let vx = 0, vz = 0;
    if (this.lastPos && dt > 1e-6 && moveSpeed > 0) {
      const dx = pos.x - this.lastPos.x, dz = pos.z - this.lastPos.z;
      if (Math.hypot(dx, dz) < 1) {
        const yaw = this.root.rotation.y, c = Math.cos(yaw), sn = Math.sin(yaw);
        vx = (dx * c - dz * sn) / dt;
        vz = (dx * sn + dz * c) / dt;
        const len = Math.hypot(vx, vz);
        if (len > 6) { vx *= 6 / len; vz *= 6 / len; }
      }
    }
    (this.lastPos ??= new THREE.Vector3()).copy(pos);
    const kv = 1 - Math.exp(-10 * dt);
    this.vel.x += (vx - this.vel.x) * kv;
    this.vel.y += (vz - this.vel.y) * kv;
    const speed = this.vel.length();
    if (speed > 0.05) this.stepDir.copy(this.vel).divideScalar(speed);
    const stepLen = Math.min(G.stepMax, G.stepBase + G.stepPerSpeed * speed) * (1 - (1 - G.sideStep) * Math.abs(this.stepDir.x));
    this.stepLen = stepLen * THREE.MathUtils.lerp(1, SNEAK_GAIT.stepScale, this.sneakBlend);
    // Sykli etenee niin, että maassa olon aikana vartalo kulkee täsmälleen askelsyklin pituuden.
    const duty = THREE.MathUtils.lerp(G.duty, G.dutyRun, THREE.MathUtils.smoothstep(speed, G.walkSpeed, G.runSpeed));
    this.duty = THREE.MathUtils.lerp(duty, SNEAK_GAIT.duty, this.sneakBlend);
    const previousWalkPhase = this.walkPhase;
    this.walkPhase = (this.walkPhase + dt * this.duty * speed / this.stepLen) % 1;
    this.idleT += dt;
    this.projectileFlinch.age = Math.min(PROJECTILE_FLINCH_TIME, this.projectileFlinch.age + dt);
    // Kaatuminen: kiihtyy kuin painovoimassa ja päättyy makuulle selälleen tai vatsalleen.
    const tip = this.fall * this.fall;
    this.body.rotation.x = (this.fallen.prone ? 1 : -1) * tip * (Math.PI / 2);
    this.body.rotation.y = this.fallen.bodyYaw * this.fall;
    this.body.position.y = tip * this.fallen.lift;
    this.apply();
    const landed = !this.sidestep && this.fall === 0 && speed > G.startSpeed ? landedFoot(previousWalkPhase, this.walkPhase) : null;
    const foot = landed ? this.bones.get(landed === "L" ? "foot_L" : "foot_R")?.bone : undefined;
    if (foot) wetFootfall(foot, speed);
  }

  setGlow(amount: number) {
    for (const m of this.bladeMats) m.emissive.setRGB(amount * 1.0, amount * 0.6, amount * 0.15);
    if (amount > 0.02 && !this.glint && !this.disposed) {
      this.glint = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glintTexture(), color: 0xffc46a, blending: THREE.AdditiveBlending, transparent: true, depthTest: false, depthWrite: false,
      }));
      this.glint.renderOrder = 50;
      this.bladeTip.add(this.glint);
    }
    if (this.glint) {
      this.glint.visible = amount > 0.02;
      this.glint.material.opacity = Math.min(1, amount);
      this.glint.scale.setScalar(0.22 + 0.4 * amount);
    }
  }
}

// Kilpikäden asennot (vasen käsi). Levossa kilpi roikkuu vasemmalla kyljellä pinta sivulle;
// torjunnassa se nostetaan keskelle vartalon eteen, jolloin liike näkyy selvästi.
let glintTex: THREE.Texture | null = null;
/** Pehmeä välähdys; yksi yhteinen tekstuuri kaikille. */
function glintTexture() {
  if (glintTex) return glintTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.18, "rgba(255,255,255,0.75)");
  grad.addColorStop(0.5, "rgba(255,255,255,0.16)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return (glintTex = new THREE.CanvasTexture(c));
}

const SHIELD_GUARD: Partial<Pose> = { lShX: 0.1, lShZ: 0.34, lEl: -0.3 };
/** Roikkuvan kilven pinnan suunta: 90° = suoraan sivulle, pienempi = hieman eteen. */
const SHIELD_HANG_YAW = 1.3;
const SHIELD_BLOCK: Partial<Pose> = {
  lShX: -1.1, lShZ: -0.1, lEl: -0.8, spineYaw: -0.3,
  // Sama haara-asento kuin valmiudessa, joten jalkaterät eivät liu'u. Lantion laskee SHIELD_BRACE.
  crouch: POSES.guard.crouch, stride: POSES.guard.stride,
  rShX: -0.5, rShZ: -0.35, rEl: -1.2, rHandX: 0.9, rHandY: 0,
};
/** Torjunnan tuenta: lantion lasku, siirto taakse ja takajalan puolelle (m), nojaus ja kyynärpään jousto (rad). */
const SHIELD_BRACE = {
  drop: 0.065, back: 0.06, side: 0.03, lean: 0.09, give: 0.14, lift: 1.3, oldClothes: 0.3,
  up: { rate: 15, damping: 0.62 }, down: { rate: 9, damping: 1 },
};
/** Kilven lasku: alun osuus nopeudesta, kiihdytyksen kesto ja vaikutusaika (s). */
const SHIELD_LOWER = { start: 0.15, ease: 0.22, time: 0.8 };
/** Kahvan keskikohta kilven omassa z-suunnassa (m, etupinta +z): sama kaikissa kilvissä. */
const SHIELD_HANDLE_Z = -0.03;
const SHIELD_WRIST_MAX = 0.6;
const BLOCK_POSES = new Set<Pose>([POSES.block, POSES.blockSide, POSES.blockThrust]);
/** Asennot, joissa kilpi on edessä: torjunnat ja kilpi-isku. Muissa se roikkuu kyljellä. */
const SHIELD_FRONT = new Set<Pose>([...BLOCK_POSES, POSES.bashWindup, POSES.bashStrike]);
const SHIELD_ARM = new Set<Pose>([
  POSES.guard, POSES.windup, POSES.strike, POSES.heavyWindup, POSES.heavyStrike,
  POSES.slashWindup, POSES.slashStrike, POSES.thrustWindup, POSES.thrustStrike,
]);

// Kilvettömän miekkamiehen vapaa käsi. Perusasennossa käsi jää suojaamaan
// keskivartaloa, mutta lyöntien nostoissa ja läpivienneissä se toimii vastapainona
// eikä jää samaan kilpeä varten tehtyyn kulmaan. Vain vasemman käden kentät
// korvataan; vartalo, jalat ja asekäsi käyttävät yhteisiä POSES-arvoja.
const SWORD_FREE_ARM = new Map<Pose, Partial<Pose>>([
  [POSES.guard, { lShX: -0.38, lShZ: 0.42, lEl: -1.05 }],
  [POSES.windup, { lShX: -0.55, lShZ: 0.62, lEl: -1.0 }],
  [POSES.strike, { lShX: 0.12, lShZ: 0.78, lEl: -0.72 }],
  [POSES.heavyWindup, { lShX: -0.52, lShZ: 0.68, lEl: -1.08 }],
  [POSES.heavyStrike, { lShX: 0.2, lShZ: 0.82, lEl: -0.74 }],
  [POSES.slashWindup, { lShX: -0.7, lShZ: 0.58, lEl: -0.96 }],
  [POSES.slashStrike, { lShX: 0.18, lShZ: 0.92, lEl: -0.68 }],
  [POSES.thrustWindup, { lShX: -0.82, lShZ: 0.5, lEl: -0.92 }],
  [POSES.thrustStrike, { lShX: 0.02, lShZ: 0.78, lEl: -0.78 }],
  [POSES.block, { lShX: -0.62, lShZ: 0.62, lEl: -1.0 }],
  [POSES.blockSide, { lShX: -0.48, lShZ: 0.68, lEl: -1.04 }],
  [POSES.blockThrust, { lShX: -0.72, lShZ: 0.55, lEl: -0.92 }],
]);

// Keihäs: vartalon asento (kierto, kyyry, haara-asento) tulee näistä; kädet vie otteeseen
// SPEAR_HOLD + käänteiskinematiikka. Käsien kulmia käytetään vain siirtymissä asentoihin,
// joille ei ole keihäsotetta (horjahdus, juuttuminen, laulu). Keihäällä vain pistetään.
const SPEAR_BLOCK: Partial<Pose> = { spineYaw: -0.2, rShX: -0.3, rShZ: -0.3, rEl: -1.5, rHandX: 0.6, rHandY: 1.2, lShX: -1.3, lShZ: 0.2, lEl: -0.9 };
export const SPEAR = new Map<Pose, Partial<Pose>>([
  [POSES.guard, { spineYaw: -0.45, rShX: 0.35, rShZ: -0.15, rEl: -1.3, rHandX: 0.95, rHandY: 0, lShX: -0.85, lShZ: -0.3, lEl: -0.55 }],
  [POSES.thrustWindup, { spineYaw: -1.05, spinePitch: -0.06, stride: -0.04, crouch: 0.22, rShX: 0.85, rShZ: -0.2, rEl: -1.7, rHandX: 0.85, rHandY: 0, lShX: -0.6, lShZ: -0.35, lEl: -0.9 }],
  [POSES.thrustStrike, { stride: 0.78, crouch: 0.28, spineYaw: -0.5, spinePitch: 0.44, rShX: -1.15, rShZ: 0.1, rEl: -0.2, rHandX: 1.35, rHandY: 0, lShX: -1.2, lShZ: -0.2, lEl: -0.25 }],
  [POSES.block, SPEAR_BLOCK], [POSES.blockSide, SPEAR_BLOCK], [POSES.blockThrust, SPEAR_BLOCK],
]);

/**
 * Keihään ote asennoittain hahmon koordinaatistossa (+z eteen, +y ylös, oikea käsi −x):
 * grip = takakäden otteen paikka (m), yaw/pitch = varren suunta (rad, yaw > 0 kääntää kärjen
 * vartalon keskilinjaa kohti), front = etukäden etäisyys takakädestä varrella (m),
 * poleR/poleL = suunta, johon kyynärpää osoittaa. Kädet viedään otteeseen käänteiskinematiikalla.
 */
interface SpearHoldDef {
  grip: [number, number, number];
  yaw: number;
  pitch: number;
  front: number;
  poleR: [number, number, number];
  poleL: [number, number, number];
}
// Perusasento: takakäsi oikean lonkan vieressä, kärki vastustajan rinnan korkeudella.
const SPEAR_HOLD_GUARD: SpearHoldDef = { grip: [-0.2, 1.0, 0.04], yaw: 0.1, pitch: 0.24, front: 0.53, poleR: [-0.3, -1, -0.6], poleL: [-0.3, -1, 0] };
// Torjunta: varsi vinosti ylös vartalon eteen.
const SPEAR_HOLD_BLOCK: SpearHoldDef = { grip: [-0.16, 1.02, 0.22], yaw: 0.3, pitch: 0.95, front: 0.55, poleR: [-0.3, -1, -0.6], poleL: [0.6, -1, -0.2] };
export const SPEAR_HOLD = new Map<Pose, SpearHoldDef>([
  [POSES.guard, SPEAR_HOLD_GUARD],
  // Rauha: keihäs nojaa vinosti ylös oikealla kyljellä, kärki ylhäällä ja hieman eteen.
  [POSES.restSpear, { grip: [-0.24, 0.92, 0.1], yaw: 0.12, pitch: 1.2, front: 0.55, poleR: [-0.3, -1, -0.6], poleL: [-0.3, -1, 0] }],
  // Pisto: varsi vedetään kauas taakse lonkan ohi, kärki nousee, ja työnnetään molemmin käsin eteen
  // (tyviote liikkuu noin 0,8 m).
  [POSES.thrustWindup, { grip: [-0.3, 1.08, -0.44], yaw: 0.12, pitch: 0.32, front: 0.5, poleR: [-0.3, -1, -0.6], poleL: [-0.3, -1, 0] }],
  [POSES.thrustStrike, { grip: [-0.12, 1.15, 0.34], yaw: 0.05, pitch: 0.1, front: 0.45, poleR: [-0.8, -0.5, -0.6], poleL: [-0.3, -1, 0] }],
  [POSES.block, SPEAR_HOLD_BLOCK], [POSES.blockSide, SPEAR_HOLD_BLOCK], [POSES.blockThrust, SPEAR_HOLD_BLOCK],
  // Horjahdus (myös kaatuminen) ja suohon juuttuminen: keihäs pysyy molemmissa käsissä.
  [POSES.stagger, { grip: [-0.22, 1.05, -0.08], yaw: 0.15, pitch: 0.55, front: 0.5, poleR: [-0.3, -1, -0.6], poleL: [0.6, -1, -0.2] }],
  [POSES.rooted, { grip: [-0.2, 1.15, 0.05], yaw: 0.2, pitch: 0.45, front: 0.55, poleR: [-0.3, -1, -0.6], poleL: [0.6, -1, -0.2] }],
]);
/**
 * Kävelysauvan omat otteet. Torjunta: sauva poikittain vartalon edessä rinnan korkeudella, kädet sen päiden
 * puolella. Rauha: sauva pystyssä oikealla kyljellä kuin kävelykeppi.
 */
const STAFF_BLOCK: SpearHoldDef = { grip: [-0.27, 1.12, 0.36], yaw: 1.5, pitch: 0.22, front: 0.52, poleR: [-0.7, -1, -0.3], poleL: [0.7, -1, -0.3] };
export const STAFF_HOLD = new Map<Pose, SpearHoldDef>([
  [POSES.guard, { grip: [-0.2, 0.94, 0.08], yaw: 0.25, pitch: 0.5, front: 0.45, poleR: [-0.3, -1, -0.6], poleL: [-0.1, -1, 0] }],
  [POSES.restSpear, { grip: [-0.34, 0.95, 0.2], yaw: 0, pitch: 1.5, front: 0.45, poleR: [-0.3, -1, -0.6], poleL: [-0.3, -1, 0] }],
  [POSES.thrustWindup, { grip: [-0.3, 0.98, -0.08], yaw: 0.12, pitch: 0.12, front: 0.42, poleR: [-0.5, -0.6, -1], poleL: [-0.3, -1, 0] }],
  [POSES.thrustStrike, { grip: [-0.12, 1.1, 0.3], yaw: 0.05, pitch: 0.12, front: 0.4, poleR: [-0.8, -0.5, -0.6], poleL: [-0.3, -1, 0] }],
  [POSES.block, STAFF_BLOCK], [POSES.blockSide, STAFF_BLOCK], [POSES.blockThrust, STAFF_BLOCK],
]);
function spearHold(d: SpearHoldDef) {
  return {
    grip: new THREE.Vector3(...d.grip),
    dir: new THREE.Vector3(Math.sin(d.yaw) * Math.cos(d.pitch), Math.sin(d.pitch), Math.cos(d.yaw) * Math.cos(d.pitch)),
    front: d.front,
    poleR: new THREE.Vector3(...d.poleR),
    poleL: new THREE.Vector3(...d.poleL),
  };
}

/** Kuinka suuri osa kämmenen kierrosta viedään kyynärvarteen (loput näkyy ranteessa). */
const FOREARM_TWIST = 0.85;

// Nyrkin otekanava glTF-koordinaateissa (oikea käsi lepoasennossa; vasen = peilikuva x:n suhteen).
// Sama suora kuin GRIP_P/GRIP_D tiedostossa assets-src/blender/char_build.py, jonka mukaan
// sormet on muotoiltu varren ympärille. d osoittaa peukalon puolelle eli keihään kärkeen päin.
/** Kuinka paljon keihästä on työnnetty otteessa eteenpäin (m): takakäden taakse jää noin 0,3 m vartta. */
const SPEAR_SLIDE = 0.3;
/** Tikarin terä otteesta (m): alku ja kärki iskun vanaa varten (assets/tikari.glb: terä 0,064–0,300). */
const DAGGER_BLADE = [0.07, 0.3] as const;
/** Kävelysauvan liuku taistelussa (m): malli ulottuu otteesta 0,97 m alas ja 0,51 m ylös. */
const STAFF_SLIDE = 0.57;
const STAFF_TIP = 0.51 + STAFF_SLIDE;
/** Matkaväen nyrkin otekanava mallin omasta kiinnityspisteestä (sauva kulkee pisteen +y-akselilla). */
function staffChannel(clone: THREE.Object3D) {
  const mount = clone.getObjectByName("mount_kavelysauva")!;
  const p = clone.worldToLocal(mount.getWorldPosition(new THREE.Vector3()));
  const d = new THREE.Vector3(0, 1, 0).applyQuaternion(mount.getWorldQuaternion(new THREE.Quaternion()))
    .applyQuaternion(clone.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
  return { p, d };
}
/** Naisen otekanava (oikea käsi): arvio, ks. BLENDER_HANDOFF "Otekanavat"; nyrkkiä ei ole koverrettu. */
const GRIP_CHANNEL_F = { p: new THREE.Vector3(-0.385, 0.769, 0.058), d: new THREE.Vector3(0.283, -0.537, 0.795).normalize() };
const GRIP_CHANNEL = { p: new THREE.Vector3(-0.383, 0.795, 0.112), d: new THREE.Vector3(0.31, -0.06, 0.95).normalize() };
/**
 * Kirveen kierto varren ympäri asennoittain (rad; puuttuva = 0). Ylälyönnissä miekan kehys liikkuu lappeen
 * suuntaan, joten kirves kääntyy neljänneskierroksen (terä +x kehyksen −y:hen); sivalluksessa terä johtaa jo.
 * Valmiusasennossa terä käännetään osoittamaan eteen vastustajaa kohti.
 */
export const AXE_ROLL = new Map<Pose, number>([
  [POSES.windup, -Math.PI / 2], [POSES.strike, -Math.PI / 2], [POSES.heavyWindup, -Math.PI / 2], [POSES.heavyStrike, -Math.PI / 2],
  // Mitattu pelissä 2026-11-28 molemmilla vartaloilla: terä 0,89 eteen, kun varsi on 27° eteen kallellaan.
  [POSES.guard, -1.35],
]);
/** Kirveen oikean käden asennot (korvaavat miekan arvot): valmiusasennossa olkavarsi lähellä kylkeä ja
 *  kyynärpää koukussa, nyrkki rinnan korkeudella noin 0,3 m vartalon edessä ja varsi 27° eteen kallellaan,
 *  eikä käsi sojota eteen kuten miekalla (omistajan palaute 2026-11-28). */
export const AXE_ARM = new Map<Pose, Partial<Pose>>([
  [POSES.guard, { rShX: -0.4, rShZ: -0.15, rEl: -1.95, rHandX: 1.15, rHandY: 0 }],
]);
/** Pohjan uusien vartaloiden otekanavat (docs/POHJA_WARRIORS.md, mitattu Blenderissä, pelin koordinaatit). */
const GRIP_CHANNEL_POHJA: Record<PohjaBuild, { p: THREE.Vector3; d: THREE.Vector3 }> = {
  tanakka: { p: new THREE.Vector3(-0.4026, 0.7364, 0.0981), d: new THREE.Vector3(0.3324, -0.0135, 0.9431).normalize() },
  hoikka: { p: new THREE.Vector3(-0.3855, 0.884, 0.1277), d: new THREE.Vector3(0.2781, -0.1217, 0.9528).normalize() },
};

// Aseen paikka kädessä virtuaalisessa käsikehyksessä (käsi suorana alas: y alas rannetta pitkin).
const GRIP = { x: 0, y: -0.085, z: 0.0 };
const HAND_TWIST = 0;
/** Jousen kierto lapojen akselin ympäri vasemmassa kädessä: jänne ampujaan päin (tarkistettu kuvista). */
const BOW_ROLL = Math.PI;
/** Tähtäyksen vartalokierto (rad): vasen olka eteen, jotta jousikäsi ylettää linjalle. */
const BOW_TORSO_TURN = 0.75;
/** Vedon ankkuri pään luusta (m): oikealle, alas ja eteen. */
const BOW_ANCHOR = { side: 0.055, down: 0.09, fwd: 0.07 };
/** Täysi vedon pituus ankkurista kahvaan ja jänteen lepoetäisyys kahvasta (m). */
const BOW_DRAW_LEN = 0.68;
const BOW_BRACE = 0.1;

interface ShieldUniforms {
  uWear: { value: number };
  uSector: { value: THREE.Vector2 };
}

/**
 * Kulumisen naarmut ja halkeamat kilven yksikkökoordinaateissa: suora viiva suuntaan `dir`,
 * etäisyydellä `offset` keskustasta, keskikohta `mid` viivan suunnassa, puolipituus `half`.
 * Vaihe 4:n pitkä halkeama jatkaa ison loven linjaa kilven poikki.
 */
const SHIELD_GOUGES: readonly { stage: number; dir: number; offset: number; mid: number; half: number; width: number; dark: number }[] = [
  { stage: 1, dir: 0.4, offset: 0.35, mid: 0.1, half: 0.26, width: 0.035, dark: 0.6 },
  { stage: 1, dir: 2.0, offset: -0.42, mid: -0.15, half: 0.22, width: 0.03, dark: 0.6 },
  { stage: 1, dir: -0.9, offset: 0.12, mid: 0.45, half: 0.2, width: 0.03, dark: 0.55 },
  { stage: 1, dir: 1.5, offset: -0.2, mid: -0.55, half: 0.16, width: 0.03, dark: 0.55 },
  { stage: 2, dir: 1.2, offset: 0.55, mid: 0.0, half: 0.24, width: 0.035, dark: 0.65 },
  { stage: 2, dir: 2.7, offset: 0.2, mid: -0.5, half: 0.18, width: 0.032, dark: 0.65 },
  { stage: 2, dir: -2.0, offset: -0.05, mid: 0.3, half: 0.16, width: 0.03, dark: 0.6 },
  { stage: 2, dir: 0.0, offset: 0.7, mid: 0.2, half: 0.15, width: 0.03, dark: 0.6 },
  { stage: 3, dir: -0.3, offset: -0.6, mid: 0.2, half: 0.24, width: 0.038, dark: 0.7 },
  { stage: 3, dir: 0.9, offset: -0.25, mid: -0.35, half: 0.28, width: 0.035, dark: 0.7 },
  { stage: 4, dir: 2.2, offset: 0.0, mid: -0.3, half: 0.62, width: 0.03, dark: 0.85 },
  { stage: 4, dir: 0.1, offset: 0.62, mid: -0.1, half: 0.24, width: 0.038, dark: 0.7 },
  { stage: 4, dir: -1.3, offset: 0.45, mid: 0.15, half: 0.26, width: 0.035, dark: 0.7 },
];

const glslNumber = (n: number) => n.toFixed(4);

/** Kulumisvaiheiden lohkeamat (sama taulukko kuin nuolten osumatestissä) ja naarmut GLSL:ksi. */
const SHIELD_WEAR_GLSL = [
  ...SHIELD_HOLES.map((h) => `if (uWear > ${glslNumber(h.stage - 0.5)}) {
              float d = shAngDiff(ang, ${glslNumber(h.angle)}), w = ${glslNumber(h.width)} * smoothstep(${glslNumber(h.rMin)}, 1.0, r);
              if (r > ${glslNumber(h.rMin)} && d < w) discard;
              crack = min(crack, smoothstep(0.0, 0.03, d - w));
            }`),
  ...SHIELD_GOUGES.map((s) => `if (uWear > ${glslNumber(s.stage - 0.5)}) {
              vec2 gt = vec2(${glslNumber(Math.cos(s.dir))}, ${glslNumber(Math.sin(s.dir))});
              float along = abs(dot(uv, gt) - ${glslNumber(s.mid)});
              float across = abs(dot(uv, vec2(-gt.y, gt.x)) - ${glslNumber(s.offset)});
              float g = (1.0 - smoothstep(0.0, ${glslNumber(s.width)}, across)) * (1.0 - smoothstep(${glslNumber(s.half * 0.6)}, ${glslNumber(s.half)}, along));
              gouge = max(gouge, g * ${glslNumber(s.dark)});
            }`),
].join("\n            ");
interface ShieldBasis { center: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; radius: number }

/**
 * Antaa kilven materiaaleille omat kopiot, joiden shader piirtää kulumisvaiheen (uWear)
 * ja rajata näkyviin yhden sektorin (uSector, sirpaleita varten).
 */
function patchShield(shield: THREE.Object3D, basis: ShieldBasis): ShieldUniforms[] {
  const out: ShieldUniforms[] = [];
  shield.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = (m.material as THREE.MeshStandardMaterial).clone();
    const uniforms = {
      uWear: { value: 0 },
      uSector: { value: new THREE.Vector2(0, 0) },
      uShC: { value: basis.center },
      uShU: { value: basis.u },
      uShV: { value: basis.v },
      uShR: { value: basis.radius },
    };
    mat.side = THREE.DoubleSide;
    if (mat.metalness > 0.5) { mat.envMapIntensity = 0.45; if (envMap) mat.envMap = envMap; envTargets.add(mat); }
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vShP;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvShP = position;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", `#include <common>
          varying vec3 vShP;
          uniform float uWear; uniform vec2 uSector; uniform vec3 uShC; uniform vec3 uShU; uniform vec3 uShV; uniform float uShR;
          float shAngDiff(float a, float b){ float d = a - b; return abs(atan(sin(d), cos(d))); }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          {
            vec3 q = vShP - uShC;
            vec2 uv = vec2(dot(q, uShU), dot(q, uShV)) / uShR;
            float r = length(uv);
            float ang = atan(uv.y, uv.x) + 0.07 * sin(r * 21.0);
            ang = atan(sin(ang), cos(ang)); // takaisin välille -PI..PI, ettei sauman kohdalle jää rakoa
            if (uSector.y > uSector.x && (ang < uSector.x || ang > uSector.y)) discard;
            if (uWear > 0.5) {
              // Lohkeamat reunasta kohti keskustaa, tummat halkeamat niiden reunoilla ja jatkeena,
              // naarmut ja kulumisen tummentama pinta.
              float crack = 1.0, gouge = 0.0;
            ${SHIELD_WEAR_GLSL}
              diffuseColor.rgb *= mix(0.25, 1.0, crack) * (1.0 - gouge) * (1.0 - 0.07 * uWear);
            }
          }`);
    };
    mat.customProgramCacheKey = () => "shield-damage";
    m.material = mat;
    out.push(uniforms);
  });
  return out;
}

/** Maahan putoava irtokappale (kilven sirpaleet, päästä lentänyt kypärä). */
export interface Debris {
  readonly group: THREE.Group;
  /** Palauttaa false, kun kappale on aika poistaa. */
  update(dt: number, groundAt: (x: number, z: number) => number): boolean;
  dispose(): void;
}

/** Yksi jäykkä kappale, joka irtoaa hahmosta, lentää kaaressa, pomppaa kerran ja jää maahan. */
export class FlyingProp implements Debris {
  readonly group = new THREE.Group();
  private vel: THREE.Vector3;
  private spin: THREE.Vector3;
  private bounces = 0;
  private rest = false;
  private age = 0;

  constructor(obj: THREE.Object3D, dir: THREE.Vector3) {
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
    obj.matrixWorld.decompose(pos, quat, scl);
    obj.removeFromParent();
    // Kappale ensin maailman koordinaatteihin: vasta sitten sen keskipiste on oikea.
    // (Aiemmin keskipiste laskettiin pääluun koordinaateissa, jolloin kypärä saattoi
    // "laskeutua" heti ja jäädä leijumaan.)
    obj.position.copy(pos);
    obj.quaternion.copy(quat);
    obj.scale.copy(scl);
    obj.updateMatrixWorld(true);
    // Kääntöpiste kappaleen keskelle, jotta se pyörii luontevasti eikä kierrä hahmon jalkoja.
    const center = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
    obj.position.sub(center);
    this.group.position.copy(center);
    this.group.add(obj);
    this.vel = dir.clone().setY(0).normalize().multiplyScalar(2.2 + Math.random() * 1.2).add(new THREE.Vector3(0, 2.6 + Math.random(), 0));
    this.spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(12);
  }

  update(dt: number, groundAt: (x: number, z: number) => number): boolean {
    this.age += dt;
    if (this.rest) return this.age < 25;
    const g = this.group;
    this.vel.y -= 9.8 * dt;
    g.position.addScaledVector(this.vel, dt);
    qA.setFromEuler(eul.set(this.spin.x * dt, this.spin.y * dt, this.spin.z * dt));
    g.quaternion.premultiply(qA);
    const floor = groundAt(g.position.x, g.position.z) + 0.09;
    if (g.position.y <= floor && this.vel.y < 0) {
      g.position.y = floor;
      if (this.bounces++ < 1) {
        this.vel.set(this.vel.x * 0.45, -this.vel.y * 0.35, this.vel.z * 0.45);
        this.spin.multiplyScalar(0.5);
      } else this.rest = true;
    }
    return true;
  }

  dispose() { this.group.removeFromParent(); }
}

/**
 * Kädestä pudonnut ase tai kilpi: putoaa lähelle ja asettuu maahan lappeelleen.
 * long = kappaleen pituusakseli (ase), normal = pinnan normaali (kilpi), kappaleen omissa koordinaateissa.
 */
export class DroppedProp implements Debris {
  readonly group = new THREE.Group();
  private vel: THREE.Vector3;
  private rest = false;
  private age = 0;
  private yawSpin: number;

  constructor(private obj: THREE.Object3D, dir: THREE.Vector3, private shape: { long?: THREE.Vector3; normal?: THREE.Vector3; rest: number }) {
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
    obj.matrixWorld.decompose(pos, quat, scl);
    obj.removeFromParent();
    obj.position.copy(pos);
    obj.quaternion.copy(quat);
    obj.scale.copy(scl);
    obj.updateMatrixWorld(true);
    const center = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
    obj.position.sub(center);
    this.group.position.copy(center);
    this.group.add(obj);
    this.vel = dir.clone().setY(0).normalize().multiplyScalar(0.8 + Math.random() * 0.6).setY(0.6);
    this.yawSpin = (Math.random() - 0.5) * 3;
  }

  /** Kierto, joka vie kappaleen nykyisestä asennosta lappeelleen. */
  private toFlat(out: THREE.Quaternion) {
    const q = this.group.quaternion.clone().multiply(this.obj.quaternion);
    const up = new THREE.Vector3(0, 1, 0);
    let n: THREE.Vector3;
    if (this.shape.normal) {
      n = this.shape.normal.clone().applyQuaternion(q);
      if (n.y < 0) n.negate();
    } else {
      // Aseelle: pituusakselia vastaan kohtisuora suunta, joka on lähinnä ylöspäin.
      const d = this.shape.long!.clone().applyQuaternion(q);
      n = up.clone().addScaledVector(d, -d.y);
      if (n.lengthSq() < 1e-6) n.set(1, 0, 0);
      n.normalize();
    }
    return out.setFromUnitVectors(n, up);
  }

  update(dt: number, groundAt: (x: number, z: number) => number): boolean {
    this.age += dt;
    if (this.rest) return this.age < 40;
    const g = this.group;
    this.vel.y -= 9.8 * dt;
    g.position.addScaledVector(this.vel, dt);
    // Kääntyy pudotessaan kohti lappeellaan olevaa asentoa ja pyörähtää hieman.
    g.quaternion.premultiply(this.toFlat(qB).slerp(IDENT, Math.exp(-9 * dt)));
    g.quaternion.premultiply(qA.setFromEuler(eul.set(0, this.yawSpin * dt, 0)));
    const floor = groundAt(g.position.x, g.position.z) + this.shape.rest;
    if (g.position.y <= floor && this.vel.y < 0) {
      g.position.y = floor;
      g.quaternion.premultiply(this.toFlat(qB));
      this.rest = true;
    }
    return true;
  }

  dispose() { this.group.removeFromParent(); }
}

const PIECES = 6;
/** Hajonneen kilven palaset: kuusi sektoria, jotka lentävät erilleen ja jäävät maahan. */
export class ShieldDebris implements Debris {
  readonly group = new THREE.Group();
  private pieces: { obj: THREE.Object3D; vel: THREE.Vector3; spin: THREE.Vector3; landed: boolean; flat: THREE.Quaternion; normal: THREE.Vector3 }[] = [];
  private age = 0;
  private projectiles: THREE.Object3D[] = [];

  constructor(shield: THREE.Object3D, basis: ShieldBasis, wear = 0) {
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
    shield.matrixWorld.decompose(pos, quat, scl);
    const normal = new THREE.Vector3().crossVectors(basis.u, basis.v);
    for (let i = 0; i < PIECES; i++) {
      const a0 = -Math.PI + (i / PIECES) * Math.PI * 2, a1 = a0 + (Math.PI * 2) / PIECES;
      const obj = shield.clone(true);
      for (const u of patchShield(obj, basis)) { u.uSector.value.set(a0, a1); u.uWear.value = wear; }
      obj.position.copy(pos);
      obj.quaternion.copy(quat);
      obj.scale.copy(scl);
      const mid = (a0 + a1) / 2;
      const out = basis.u.clone().multiplyScalar(Math.cos(mid)).addScaledVector(basis.v, Math.sin(mid)).applyQuaternion(quat);
      const vel = out.multiplyScalar(1.2 + Math.random() * 1.3).add(new THREE.Vector3(0, 1.2 + Math.random() * 1.5, 0));
      const spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(9);
      this.pieces.push({ obj, vel, spin, landed: false, flat: new THREE.Quaternion(), normal: normal.clone() });
      this.group.add(obj);
    }
  }

  attachProjectile(arrow: THREE.Object3D, shield: THREE.Object3D, basis: ShieldBasis) {
    const tip = arrow.localToWorld(new THREE.Vector3(0, 0, ARCHERY.arrowLength));
    const point = shield.worldToLocal(tip).sub(basis.center);
    const u = point.dot(basis.u), v = point.dot(basis.v);
    const a = Math.atan2(v, u) + 0.07 * Math.sin(Math.hypot(u, v) / basis.radius * 21);
    const folded = Math.atan2(Math.sin(a), Math.cos(a));
    const sector = Math.min(PIECES - 1, Math.floor((folded + Math.PI) / (Math.PI * 2) * PIECES));
    this.pieces[sector].obj.attach(arrow);
    this.projectiles.push(arrow);
  }

  /** Palauttaa false, kun palaset on aika poistaa. */
  update(dt: number, groundAt: (x: number, z: number) => number): boolean {
    this.age += dt;
    for (const p of this.pieces) {
      if (p.landed) {
        p.obj.quaternion.slerp(p.flat, 1 - Math.exp(-10 * dt));
        continue;
      }
      p.vel.y -= 9.8 * dt;
      p.obj.position.addScaledVector(p.vel, dt);
      qA.setFromEuler(eul.set(p.spin.x * dt, p.spin.y * dt, p.spin.z * dt));
      p.obj.quaternion.premultiply(qA);
      const g = groundAt(p.obj.position.x, p.obj.position.z) + 0.03;
      if (p.obj.position.y <= g && p.vel.y < 0) {
        p.obj.position.y = g;
        p.landed = true;
        // Lappeelleen maahan: kilven pinnan normaali ylös tai alas sen mukaan, kumpi on lähempänä.
        const n = p.normal.clone().applyQuaternion(p.obj.quaternion);
        const up = new THREE.Vector3(0, n.y >= 0 ? 1 : -1, 0);
        p.flat.setFromUnitVectors(n, up).multiply(p.obj.quaternion);
      }
    }
    return this.age < 20;
  }

  dispose() {
    this.group.removeFromParent();
    for (const arrow of this.projectiles) arrow.removeFromParent();
    this.projectiles.length = 0;
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      envTargets.delete(m.material as THREE.MeshStandardMaterial);
      (m.material as THREE.Material).dispose();
    });
  }
}

/** Miekan jälkivana: nauha terän tyven ja kärjen viimeisistä sijainneista. */
export class SwordTrail {
  readonly mesh: THREE.Mesh;
  private pts: THREE.Vector3[] = [];
  private readonly max = 14;
  private geo = new THREE.BufferGeometry();
  private positions: Float32Array;
  private alphas: Float32Array;

  constructor(color: number) {
    this.positions = new Float32Array(this.max * 2 * 3);
    this.alphas = new Float32Array(this.max * 2);
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    this.geo.setAttribute("alpha", new THREE.BufferAttribute(this.alphas, 1));
    const idx: number[] = [];
    for (let i = 0; i < this.max - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    this.geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { color: { value: new THREE.Color(color) } },
      vertexShader: `attribute float alpha; varying float vA;
        void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 color; varying float vA;
        void main(){ gl_FragColor = vec4(color * vA, vA); }`,
    });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
  }

  update(base: THREE.Vector3, tip: THREE.Vector3, active: boolean) {
    if (active) {
      this.pts.unshift(base.clone(), tip.clone());
      if (this.pts.length > this.max * 2) this.pts.length = this.max * 2;
    } else if (this.pts.length > 0) {
      this.pts.length = Math.max(0, this.pts.length - 4);
    }
    const n = this.pts.length;
    for (let i = 0; i < this.max * 2; i++) {
      const p = this.pts[Math.min(i, n - 1)];
      if (p) this.positions.set([p.x, p.y, p.z], i * 3);
      const seg = Math.floor(i / 2);
      this.alphas[i] = i < n ? (1 - seg / this.max) * (i % 2 === 1 ? 0.7 : 0.15) : 0;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.alpha.needsUpdate = true;
  }
}
