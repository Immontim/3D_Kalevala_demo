import * as THREE from "three";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import charactersUrl from "../assets/characters.glb?url";
import villagersFUrl from "../assets/villagers_f.glb?url";
import pohjaTanakkaUrl from "../assets/pohja_tanakka.glb?url";
import kouranenUrl from "../assets/kouranen.glb?url";
import pohjaHoikkaUrl from "../assets/pohja_hoikka.glb?url";
import isantaUrl from "../assets/isanta.glb?url";
import keihassoturiUrl from "../assets/keihassoturi.glb?url";
import pohjaDressUrl from "../assets/pohja_dress.glb?url";
import kirveetUrl from "../assets/kirveet.glb?url";
import tikariUrl from "../assets/tikari.glb?url";
import lehtikeihasUrl from "../assets/lehtikeihas.glb?url";
import glovesUrl from "../assets/gloves.glb?url";
import shoesUrl from "../assets/shoes.glb?url";
import heroTunicUrl from "../assets/hero_tunic.glb?url";
import heroMailUrl from "../assets/hero_mail.glb?url";
import heroineMailUrl from "../assets/hero_f_mail.glb?url";
import heroWrapsUrl from "../assets/hero_wraps.glb?url";
import heroSwordUrl from "../assets/hero_sword.glb?url";
import heroFaceUrl from "../assets/hero_face.glb?url";
import heroGripUrl from "../assets/hero_grip.glb?url";
import heroineDressUrl from "../assets/hero_f_dress.glb?url";
import heroineFaceUrl from "../assets/hero_f_face.glb?url";
import heroineGripUrl from "../assets/hero_f_grip.glb?url";
import heroineGripShieldUrl from "../assets/hero_f_grip_shield.glb?url";
import heroGripShieldUrl from "../assets/hero_grip_shield.glb?url";
import heroBeltUrl from "../assets/hero_belt.glb?url";
import heroShieldUrl from "../assets/hero_shield.glb?url";
import { weatherBlood } from "./bloodLook";
import { FINGER_OPEN, loadGltf } from "./folk";
import { attachPart, withoutPieces } from "./dressParts";
import { dressFolk, loadFolkDress, type FolkDress } from "./folkDress";
import { COMBAT, type AttackTiming, type Loadout, type StrikeStyle } from "./combat";
import { SIDESTEP, sidestepPose } from "./sidestep";
import { MERCY_MOTION, kneelingLeg, mercyPhase } from "./mercyMotion";
import { woundCloth } from "./woundCloth";
import { CombatStep, footRoll, toLocal, type StepFoot, type StepHome } from "./combatStep";
import { LEAF_TRACK, SLASH_TRACK, StrikeClock, THRUST_TRACK, swingThrough, windowEase, type StrikeGroup, type StrikeKey, type StrikeStage } from "./strikeMotion";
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

export type CharacterId = "hero" | "urho" | "pohja" | "isanta" | "kulkukauppias" | "matkamies" | "matkanainen" | "keihassoturi";
/** Keihässoturin (keihassoturi.glb) vaihdettavat osat ja värit. Hansikkaat ja säärisuojat tulevat kentistä `gloves` ja `greaves`. */
export interface SpearmanDress {
  outfit?: "tunika" | "panssari";
  hair?: "pitka" | "sidottu" | "lyhyt";
  beard?: boolean;
  /** Sävyt kertovat harmaan tekstuurin; puuttuva = mallin oma väri. */
  tint?: Partial<Record<"hair" | "wool" | "linen" | "armour", number>>;
}
/** Matkaväen hahmo (docs/TRAVELLERS_INTEGRATION.md) taistelijana: oma malli, jonka osat ja värit valitsee `dress`. */
export interface TravellerBody {
  url: string;
  /** Piilottaa pois jäävät osat ja värjää asun. Kutsutaan kerran mallin kloonille. */
  dress(root: THREE.Object3D): { dispose(): void };
}
export type { Loadout };
/** Pohjan soturin vartalo omasta tiedostostaan (docs/POHJA_WARRIORS.md): tanakka 1,58 m, hoikka 1,86 m. */
export type PohjaWarriorBuild = "tanakka" | "hoikka";
/** Kouranen on oma hahmonsa (kouranen.glb): asu on mallissa, eikä häntä arvota sotureihin. */
export type PohjaBuild = PohjaWarriorBuild | "kouranen";
export const POHJA_BUILDS: readonly PohjaWarriorBuild[] = ["tanakka", "hoikka"];
/** Nutun väri uusilla Pohjan vartaloilla. */
export type PohjaTunic = "vaalea" | "tumma";
export const POHJA_TUNICS: readonly PohjaTunic[] = ["vaalea", "tumma"];
/** Kirves (assets/kirveet.glb): parrakas ja karjalainen leviäväterä. */
export type AxeModel = "parta" | "karjala";
export const AXE_MODELS: readonly AxeModel[] = ["parta", "karjala"];
const POHJA_URLS: Record<PohjaBuild, string> = { tanakka: pohjaTanakkaUrl, hoikka: pohjaHoikkaUrl, kouranen: kouranenUrl };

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
   * Yhden käden ase on lehtikeihäs (assets/lehtikeihas.glb) miekan sijaan, varustus "sword" tai "sword_shield".
   * Ote on yläote: pikkusormi kärjen puolella. Vasen jalka on edessä (LEAF_STANCE, strikeMotion.ts LEAF_TRACK).
   */
  leafSpear?: boolean;
  /**
   * Matkaväen vartalo (matkavaki.json). Varustuksella "spear" hän taistelee kävelysauvalla keihään ottein,
   * muuten sauva jätetään pois ja käteen tulee tikari (`dagger`) tai ei mitään (`unarmed`).
   */
  traveller?: TravellerBody;
  /** Pitkä puukko eli tikari (assets/tikari.glb) miekan tilalla; miekan kehys ja liikkeet. */
  dagger?: boolean;
  /** Vain `keihassoturi`: asu, tukka, parta ja värit. */
  spearman?: SpearmanDress;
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
  /** Taaton neula: miekan malli kapeana ja vaaleana. */
  needle?: boolean;
  /** Modulaariset varusteet. Rengaspaita ja säärisuojat vaikuttavat myös taistelulaskentaan. */
  helmet?: boolean;
  ringMail?: boolean;
  /** Rotkon kätkön hieno rengaspaita: hartiakaulus ja pronssireunat (`ringMail` on silloinkin tosi). */
  fineMail?: boolean;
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

const characterAssets = loadGltf(charactersUrl);
/** Valmistuu, kun hahmomallit on ladattu. */
export const charactersReady: Promise<void> = characterAssets.then(() => undefined);
charactersReady.catch((e) => console.error("Hahmomallien lataus epäonnistui", e));

let elderSkin: THREE.MeshStandardMaterial | null = null;
/** Vanhan isännän nyrkkien iho: sama päivetys kuin käsillä isanta.glb:ssä (isanta.py, tint(hands)). Jaettu, ei vapauteta. */
function weathered(skin: THREE.MeshStandardMaterial) {
  if (!elderSkin) {
    elderSkin = skin.clone();
    elderSkin.color.setRGB(0.6, 0.43, 0.365);
  }
  return elderSkin;
}

interface HeroClothing {
  face?: THREE.Object3D;
  grip?: THREE.Object3D;
  gripShield?: THREE.Object3D;
  tunic?: THREE.Object3D;
  /** Rengaspaita tunikan päällä (hero_mail.py). Ladataan vain tunikan kanssa. */
  mail?: THREE.Object3D;
  wraps?: THREE.Object3D;
}

async function heroPart(url: string) {
  try {
    // Yksi uusi yritys ennen kuin sankarille jää vanha pää tai asu.
    return (await loadGltf(url).catch(() => loadGltf(url))).scene;
  } catch (error) {
    console.warn("Hero 2.0 -osa ei latautunut, käytetään alkuperäistä.", url, error);
    return undefined;
  }
}

/** Veistetty nyrkki sopii vain miekan kahvaan paljain käsin. */
const bareSwordFist = (look: FighterLook) => !(look.axe || look.dagger || look.unarmed || look.loadout === "spear" || look.gloves);

async function loadHeroClothing(look: FighterLook): Promise<HeroClothing> {
  const part = heroPart;
  const bareFist = bareSwordFist(look);
  const [tunic, mail, wraps, grip, gripShield, face] = await Promise.all([
    part(heroTunicUrl),
    look.ringMail ? part(heroMailUrl) : undefined,
    look.greaves ? undefined : part(heroWrapsUrl),
    bareFist ? part(heroGripUrl) : undefined,
    bareFist && look.loadout === "sword_shield" ? part(heroGripShieldUrl) : undefined,
    look.heroFace2 ? part(heroFaceUrl) : undefined,
  ]);
  // Ilman uutta paitaa vanha paita jää vanhojen vaatteiden päälle, joiden mukaan se on muotoiltu.
  return { tunic: look.ringMail && !mail ? undefined : tunic, mail, wraps, grip, gripShield, face };
}

/**
 * Sankarien rengaspaidan sävyt. Teräs on tarkoituksella tummempi kuin vihollisilla (POHJA_DRESS.mail). Hienossa paidassa
 * on vaaleampi teräs ja pronssirenkaiset reunat.
 */
const HERO_MAIL = {
  steel: { color: 0xbaad9d, env: 0.57 },
  fine: { color: 0xd2c8bb, env: 0.63 },
  bronze: { color: 0xcf9558, env: 0.85 },
  roughness: 0.75, normal: 1.3,
};
const heroMailMaterials = new Map<string, THREE.MeshStandardMaterial>();

/** Paidan osien nimet: `hero_mail_*` tai `hero_f_mail_*`. */
const heroMailParts = (prefix: string, look: FighterLook) =>
  ["shirt", "low", ...(look.fineMail ? ["mantle"] : [])].map((n) => `${prefix}_mail_${n}`);
const heroMailStrap = (prefix: string, look: FighterLook) => `${prefix}_mail_strap${look.fineMail ? "_fine" : ""}`;

/** Renkaille pelin sävyt; paidan alta näkyvä vaate saa materiaalinsa alkuperäisestä vaatetiedostosta (sama nimi). */
function heroMailMaterial(garment: THREE.Object3D, look: FighterLook) {
  const cloth = new Map<string, THREE.MeshStandardMaterial>();
  garment.traverse((o) => { if (o instanceof THREE.Mesh) cloth.set(o.material.name, o.material); });
  return (src: THREE.MeshStandardMaterial) => {
    if (!/^Hero_mail(_edge)?$/.test(src.name)) return cloth.get(src.name) ?? src;
    const key = `${src.name}/${!!look.fineMail}`;
    let mat = heroMailMaterials.get(key);
    if (mat) return mat;
    const tone = !look.fineMail ? HERO_MAIL.steel : src.name === "Hero_mail" ? HERO_MAIL.fine : HERO_MAIL.bronze;
    mat = src.clone();
    mat.color.setHex(tone.color);
    mat.userData.env = tone.env;
    mat.roughness = HERO_MAIL.roughness;
    mat.normalScale.setScalar(HERO_MAIL.normal);
    for (const tex of [mat.map, mat.normalMap, mat.roughnessMap]) if (tex) tex.anisotropy = 8;
    heroMailMaterials.set(key, mat);
    return mat;
  };
}

function dressHero(clone: THREE.Object3D, bodyName: string, clothes: HeroClothing, look: FighterLook) {
  const parts = clone.getObjectByName(bodyName)?.children ?? [];
  function replace(source: THREE.Object3D | undefined, part: string | string[], names: string[], material?: Parameters<typeof attachPart>[4]) {
    if (!source) return;
    const originals = parts.filter(o => o instanceof THREE.Mesh && names.includes(o.material.name));
    if (originals.length !== names.length || !attachPart(clone, source, part, bodyName, material)) return false;
    for (const mesh of originals) mesh.visible = false;
    return true;
  }
  replace(clothes.wraps, "hero_wraps", ["C_Jersey"]);
  const covered = ["C_Linen", "C_Trim_diamond"];
  if (clothes.mail && clothes.tunic) {
    return replace(clothes.mail, heroMailParts("hero", look), covered, heroMailMaterial(clothes.tunic, look));
  }
  return replace(clothes.tunic, "hero_tunic", covered);
}

// Molemmissa C_Skin-verkoissa käsivarsien ja kaulan välissä on tyhjä väli
// (1,1–1,3 m lepoasennossa). Rajaa pinta kolmioindekseillä, älä muokkaa jaettua GLB:tä.
const limbGeometries = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
const HERO_SKIN = [0.63, 0.48, 0.42] as const;
/** Naissankarin kasvot (hero_f_face) ovat vaaleammat kuin miehen. */
const HEROINE_SKIN = [0.73, 0.57, 0.48] as const;
/** Vanhat pussihousut säärisuojien alla uuden asun tummaan sävyyn. */
const HEROINE_BREECHES = new THREE.Color(0.5, 0.38, 0.31);
function limbsOnly(src: THREE.BufferGeometry, tint: readonly [number, number, number] = HERO_SKIN) {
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
  if (!kept.length) return;
  const geometry = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) geometry.setAttribute(name, attr);
  // Vanhan vaalean ihon sävy lähemmäs potretin päivetystä myös miekanvedossa.
  const color = src.getAttribute("color")?.clone();
  if (color) {
    for (let i = 0; i < color.count; i++) {
      color.setXYZ(i, color.getX(i) * tint[0], color.getY(i) * tint[1], color.getZ(i) * tint[2]);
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

interface HeroineClothing {
  dress: THREE.Object3D;
  /** Rengaspaita mekon päällä (hero_mail.py). */
  mail?: THREE.Object3D;
  face: THREE.Object3D;
  grip?: THREE.Object3D;
  gripShield?: THREE.Object3D;
}

/** Naissankari 2.0 (hero_f_*.py). Asu ja pää kuuluvat yhteen: jos toinen puuttuu, vanha hahmo jää kokonaan. */
async function loadHeroineClothing(look: FighterLook): Promise<HeroineClothing | undefined> {
  const bareFist = bareSwordFist(look);
  const [dress, mail, face, grip, gripShield] = await Promise.all([
    heroPart(heroineDressUrl), look.ringMail ? heroPart(heroineMailUrl) : undefined, heroPart(heroineFaceUrl),
    bareFist ? heroPart(heroineGripUrl) : undefined,
    bareFist && look.loadout === "sword_shield" ? heroPart(heroineGripShieldUrl) : undefined,
  ]);
  return dress && face ? { dress, mail, face, grip, gripShield } : undefined;
}

/** Vaihtaa naissankarin vanhat pinnat uusiin. Vanhasta vartalosta jäävät vain kädet. */
function dressHeroine(clone: THREE.Object3D, bodyName: string, clothes: HeroineClothing, look: FighterLook) {
  const body = clone.getObjectByName(bodyName);
  const old = body?.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh) ?? [];
  const skin = old.filter((m) => (m.material as THREE.Material).name === "C_Skin");
  const limbs = skin.map((m) => limbsOnly(m.geometry, HEROINE_SKIN));
  if (!skin.length || limbs.some((g) => !g)) {
    console.warn("Naissankarin ihoa ei voitu jakaa, säilytetään alkuperäinen hahmo.");
    return false;
  }
  // Säärisuojat on muotoiltu vanhojen housujen mukaan. Jos uusi rengaspaita ei lataudu, vanha paita jää vanhan asun päälle.
  const oldMail = !!look.ringMail && !clothes.mail;
  const parts = oldMail ? [] : ["hero_f_belt", "hero_f_wraps", ...(look.ringMail ? [] : ["hero_f_dress", "hero_f_cape", "hero_f_strap"])];
  if (!oldMail && !look.greaves) parts.push("hero_f_trousers");
  const parent = skin[0].parent!, before = new Set(parent.children);
  const undo = () => { for (const o of [...parent.children]) if (!before.has(o)) o.removeFromParent(); };
  if (parts.length && !attachPart(clone, clothes.dress, parts, bodyName)) return false;
  if (look.ringMail && clothes.mail && !attachPart(clone, clothes.mail, [...heroMailParts("hero_f", look), heroMailStrap("hero_f", look)],
    bodyName, heroMailMaterial(clothes.dress, look))) {
    undo();
    return false;
  }
  if (!attachPart(clone, clothes.face, ["hero_f_face", "hero_f_hair", "hero_f_cap"], bodyName)) {
    undo();
    return false;
  }
  // Kengät ja hansikkaat on liitetty jo aiemmin samaan vartaloon: vain vanhat vaatteet, hiukset ja varusteet piiloon.
  const gone = oldMail ? /^C_(Hair|Hessian)$/ : look.greaves ? /^C_(Hair|Hessian|Leather|Trim_zigzag|Metal|Wood|Plain|Jersey)$/
    : /^C_(Hair|Hessian|Leather|Trim_zigzag|Metal|Wood|Plain|Wool|Jersey)$/;
  for (const m of old) {
    const name = (m.material as THREE.Material).name;
    if (gone.test(name)) m.visible = false;
    // Säärisuojien kanssa vanhasta villasta jäävät vain housut uuden helman alle.
    else if (name === "C_Wool" && !oldMail) {
      m.material = (m.material as THREE.MeshStandardMaterial).clone();
      (m.material as THREE.MeshStandardMaterial).color.multiply(HEROINE_BREECHES);
      m.geometry = withoutPieces(m.geometry, (b) => b.max.y > 0.75 || (b.min.x < -0.12 && b.max.x > 0.12));
    }
  }
  skin.forEach((m, i) => { m.geometry = limbs[i]!; });
  return true;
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

/** Pinta ilman vyön korkeudella olevia yhtenäisiä kappaleita (vanha vyö ja solki). Kengät ja huotra jäävät. */
const withoutBelt = (src: THREE.BufferGeometry, belt: number) => withoutPieces(src, (b) =>
  b.min.y > belt - 0.08 && b.max.y < belt + 0.08 && (b.max.x - b.min.x > 0.2 || Math.abs(b.max.x + b.min.x) < 0.1));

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

/** Naissankarin huotra samaan kiinnityspisteeseen kuin miehellä; vyö on osa uutta asua. */
function attachHeroineGear(clone: THREE.Object3D, rig: THREE.Object3D, gear: HeroGear) {
  const mount = rig.getObjectByName("mount_huotra_f");
  if (!mount) return false;
  clone.getObjectByName("char_jousineito_huotra")?.removeFromParent();
  // Uusi vyötärö on vanhaa kapeampi: huotra 26 mm lähemmäs lonkkaa.
  clone.updateMatrixWorld(true);
  const bone = mount.parent!;
  const inward = bone.worldToLocal(bone.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(-0.026, 0, 0)));
  mount.position.add(new THREE.Vector3(-0.03846, -0.006715, -0.002628).applyQuaternion(mount.quaternion)).add(inward);
  mount.rotateZ(Math.PI / 2);
  mount.add(gear.sheath.clone());
  return true;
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
/** Keihässoturin kirkas rauta heijastaa vähemmän taivasta, tai se näyttää ulkona siniseltä. */
const IRON_ENV = 0.2;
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

/** Askelsyklin pituus (m) eteen ja maassa olon osuus nopeudella (m/s). */
function gaitAt(speed: number) {
  return {
    stepLen: Math.min(GAIT.stepMax, GAIT.stepBase + GAIT.stepPerSpeed * speed),
    duty: THREE.MathUtils.lerp(GAIT.duty, GAIT.dutyRun, THREE.MathUtils.smoothstep(speed, GAIT.walkSpeed, GAIT.runSpeed)),
  };
}

const SNEAK_GAIT = {
  crouch: 0.47, lean: 0.34, headCounter: 0.27,
  stepScale: 0.7, liftScale: 0.6, duty: 0.67,
};

// Aseeton ja jousi. Pidempi tukivaiheen matka hidastaa askelrytmiä samalla kulkunopeudella.
const LOW_SNEAK = {
  crouch: 0.81, lean: 0.68, headCounter: 0.61,
  stepScale: 1.09, liftScale: 0.36, duty: 0.69,
};

/** Vianetsintä: elossa olevat keihäshahmot (selaimessa `await import("/src/fighter.ts")`). */
export const debugSpearFighters = new Set<Fighter>();
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qC = new THREE.Quaternion();
const eul = new THREE.Euler();
const vTmp = new THREE.Vector3();
const vTmp2 = new THREE.Vector2();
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
  private scalp?: THREE.Object3D;
  private helmetLost = false;
  private weaponModel: THREE.Object3D | null = null;
  /** Kävelysauvan liuku otteessa; null muilla aseilla. */
  private staffHolder: THREE.Group | null = null;
  /** Kourasen sauva vasemmassa kädessä; putoaa kaatuessa. */
  private sageStaff: THREE.Group | null = null;
  /** Kirveen ranteenkierto varren ympäri (rad) ja sen ryhmä; null muilla aseilla. */
  private axeRoll: THREE.Group | null = null;
  private axeRollAngle = 0;
  private swordGrip?: { wrist: THREE.Quaternion; mount: THREE.Quaternion };
  private swordRoll = -Math.PI / 2;
  private swordSkin?: { free: THREE.Object3D; closed: THREE.Object3D; both?: THREE.Object3D };
  private mountSheath: THREE.Object3D | null = null;
  private sheathRest?: THREE.Quaternion;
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
  /** Lehtikeihäs yläotteessa: otteen paikka olkapäästä (käsivarren pituuksina), kärjen suunta ja kyynärpään napa. */
  private leaf = false;
  private leafHold = leafHold(LEAF_GUARD);
  private leafFrom = leafHold(LEAF_GUARD);
  private leafW = 1;
  /** Vartiossa: lehtikeihäs seisoo pystyssä maassa, kilpi kyljellä (setPost). */
  private atPost = false;
  /** Taisteluasennossa edessä ja takana oleva jalka. */
  private frontSide: "L" | "R" = "R";
  private rearSide: "L" | "R" = "L";
  /** Keihässoturin avoimet kädet ja nyrkit ovat eri kappaleina kummallakin puolella. */
  private spearHands?: Record<"free" | "fist", Record<"L" | "R", THREE.Object3D>>;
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
  private lowSneak = 0;
  private lastPos: THREE.Vector3 | null = null;
  /** Haara-asennon muutosnopeus (rad/s): tukiaskeleessa etujalka nousee maasta. */
  private strideVel = 0;
  /** 0..1: kädet ovat vapaat (rauhan lepoasento), jolloin ne heiluvat kävellessä. */
  private relax = 0;
  /** Taisteluaskellus (combatStep.ts): oikea jalka johtaa ja vasen seuraa; jalat lukittuvat maahan. */
  private combatStep = new CombatStep();
  private stepping = false;
  /** Askelluksen osuus asennosta ja jalkateristä (pehmeä). */
  private lead = 0;
  private foeNear = false;
  private slowPace = true;
  /** Paluu tavalliseen askeleeseen: jalka pysyy maassa, kunnes se nousee ja laskeutuu juoksun tahtiin (1 = vielä askelluksen). */
  private own = { L: 0, R: 0 };
  /** Jalka oli ilmassa vaihdon alkaessa: se sulautuu juoksuun muutamassa ruudussa koholla eikä hyppää. */
  private fading = { L: false, R: false };
  /** Askelluksen nopeus (m/s): seuraa vartaloa tiiviimmin kuin vel ja pysähtyy heti. */
  private stepVel = new THREE.Vector2();
  private hipVel = 0;
  /** Jousen osuus lantion korkeudesta: heti 1 askelluksen alkaessa, pois liukuen. hipLevel = viimeisin korkeus. */
  private hipLead = 0;
  private hipLevel: number | null = null;
  private legDir = [new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, -1, 0)];
  private stepDt = 0;
  private lunging = false;
  /** Iskun rata (strikeMotion.ts) ja asento, josta sen nykyinen vaihe lähti. */
  private strike = new StrikeClock();
  private strikeFrom = { pose: { ...POSES.guard }, turn: 0, hips: 0, wrist: new THREE.Vector3(), q: new THREE.Quaternion(), pole: new THREE.Vector3(), roll: 0, edge: 0 };
  /** Radan osuus miekkakädestä: isku päättyy tai keskeytyy, ja käsi palaa asennon omaan paikkaan. */
  private strikeHold = 0;
  /** Pitkässä syöksyssä lantio jää tämän verran (m) jälkeen, jotta takajalan päkiä ylettyy maahan; ylävartalo nojaa eteen saman verran. */
  private strikeTrail = 0;
  /** 0..1: pitkän syöksyn katse on nostettu vaakaan. */
  private strikeGaze = 0;
  private trailHold = 0;
  /** Edellinen päivitys kulki radalla: sen loppuessa asento otetaan talteen myös pysäytetyssä ruudussa. */
  private onTrack = false;
  /** Asekäden viimeisin tila olkapäästä: ranne, terän kehys, kyynärpään napa, otteen kierto ja siitä se osuus
   *  (edge), jossa ase kääntyy käden mukana: sivalluksessa kämmen kääntyy ylös ja särmä johtaa. */
  private swordArm = { wrist: new THREE.Vector3(), q: new THREE.Quaternion(), pole: new THREE.Vector3(0, 0, -1), roll: 0, edge: 0 };
  /** Lantion siirto eteen (m), takajalan kantapään nousu (rad) ja katseen pysyminen maalissa (0..1). */
  private strikeBody = { shift: 0, heel: 0, gaze: 0 };
  private strikeBodyFrom = { shift: 0, heel: 0, gaze: 0 };
  /** Rintakehän ja lantion kierto miekkakäsi edellä (rad). Kädet, terä ja katse eivät kierry mukana. */
  private leadTurn = 0;
  private leadHips = 0;
  /** Vapaan käden lepo vyön edessä (0..1) kilvettömässä valmiudessa. */
  private freeTuck = 0;
  /** Roikkuvan kilven käsi irti takajalan reidestä (rad): taakse (x) ja ulos (z). */
  private shieldClear = { x: 0, z: 0 };
  /** Jalkaterien kallistus: + = kantapää ylhäällä, - = varpaat ylhäällä. */
  private solePitch = { L: 0, R: 0 };
  /** Edellisen ruudun kallistus: jalkaterä kääntyy enintään COMBAT_STANCE.soleSpeed-nopeudella. */
  private soleWas = { L: 0, R: 0 };
  /** Nilkkojen viimeisin paikka maailmassa: taisteluaskel jatkaa siitä, mihin edellinen liike ne jätti. */
  private ankles = { L: { x: 0, z: 0, up: 0 }, R: { x: 0, z: 0, up: 0 } };
  private hipDrop = 0;
  /** Lantion luu ja vasen lonkkanivel siitä mitattuna, hahmon koordinaatistossa. */
  private hipsBase = new THREE.Vector3();
  private hipJoint = new THREE.Vector3(0.1, 0, 0);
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
  mercy: { time: number; release: number | null; captured: boolean } | null = null;
  private castArms: Map<BoneName, THREE.Quaternion> | null = null;
  private castProps: DroppedProp[] | null = null;
  private looseSheath?: { mesh: THREE.SkinnedMesh; mount: THREE.Matrix4; inverse: THREE.Matrix4 }[];
  /** Asento, johon hahmo kaatuu. Valitaan kuolinhetkellä (setFallen). */
  fallen: FallenPose = FALLEN[0];
  private wound: "sit" | "lie" | "dead" | null = null;
  private woundTime = 0;
  private collapse = 0;
  private woundGear: THREE.Object3D[] = [];
  private hem?: ReturnType<typeof woundCloth>;
  private bloodPatch?: THREE.Object3D;

  get tendingWound() { return this.woundTime > 0; }
  get woundPoseTime() { return this.woundTime; }

  setWoundPose(pose: "sit" | "lie" | "dead" | null) {
    this.wound = pose;
  }

  /** Valmistuu, kun malli on ladattu ja koottu (tai lataus epäonnistui). */
  readonly ready: Promise<void>;

  constructor(readonly look: FighterLook) {
    this.hasShield = look.loadout === "sword_shield";
    this.root.add(this.body);
    // Kaatuessa vartalo ensin kallistuu ja kääntyy vasta sitten pystyakselin ympäri.
    this.body.rotation.order = "YXZ";
    // Terän pisteet ovat olemassa heti, vaikka malli latautuu vasta hetken päästä.
    this.weapon.position.set(-0.3, 1.0, 0.2);
    this.body.add(this.weapon);
    const spear = look.loadout === "spear";
    const leaf = this.leaf = !spear && !!look.leafSpear && !look.traveller;
    const axe = !spear && !leaf && !!look.axe;
    const dagger = !spear && !axe && !leaf && !!look.dagger;
    const staff = spear && !!look.traveller;
    if (leaf) { this.frontSide = "L"; this.rearSide = "R"; }
    // Iskun vana: miekalla koko terä, kirveellä vain pää (0,6 m otteesta), keihäällä kärki, tikarilla lyhyt terä.
    this.bladeBase.position.z = staff ? 0.85 : leaf ? -LEAF_BLADE[0] : spear ? 1.22 + SPEAR_SLIDE : axe ? 0.45 : dagger ? DAGGER_BLADE[0] : 0.12;
    this.bladeTip.position.z = staff ? STAFF_TIP : leaf ? -LEAF_BLADE[1] : spear ? 1.52 + SPEAR_SLIDE : axe ? 0.69 : dagger ? DAGGER_BLADE[1] : 0.8;
    this.weapon.add(this.bladeBase, this.bladeTip);
    // Vartalo voi tulla omasta tiedostostaan (naissankari, Pohjan tanakka ja hoikka).
    const bodyUrl = look.traveller?.url ?? (look.female ? villagersFUrl : look.character === "pohja" && look.build ? POHJA_URLS[look.build] : look.character === "isanta" ? isantaUrl : look.character === "keihassoturi" ? keihassoturiUrl : null);
    // Sankarin nahkakengät tulevat omasta tiedostostaan (shoes.glb: kengat_hero / kengat_f).
    const shoes = look.character === "hero" && look.shoes !== false;
    // Kirveet, tikari ja lehtikeihäs tulevat omista tiedostoistaan samaan kohtaan.
    const handWeaponUrl = axe ? kirveetUrl : dagger ? tikariUrl : leaf ? lehtikeihasUrl : null;
    const maleHero = look.character === "hero" && !look.female && !look.traveller;
    const heroine = look.character === "hero" && !!look.female && !look.traveller && !!look.heroBody2;
    const pilot = look.heroShield2 && (maleHero || heroine) && this.hasShield;
    this.ready = Promise.all([characterAssets, bodyUrl ? loadGltf(bodyUrl) : null, handWeaponUrl ? loadGltf(handWeaponUrl) : null,
      look.gloves && look.character !== "keihassoturi" ? loadGltf(glovesUrl) : null, shoes ? loadGltf(shoesUrl).catch(() => null) : null,
      pilot ? loadGltf(heroShieldUrl).catch(() => null) : null,
      look.heroGear2 && (maleHero || heroine) ? loadHeroGear() : undefined,
      (look.heroBody2 || look.heroFace2) && maleHero ? loadHeroClothing(look)
        : look.character === "isanta" ? loadGltf(heroGripShieldUrl).then(({ scene }): HeroClothing => ({ gripShield: scene })).catch(() => undefined) : undefined,
      look.character === "pohja" && !look.traveller && look.build !== "kouranen" ? loadGltf(pohjaDressUrl).catch(() => loadGltf(pohjaDressUrl)).catch((e) => {
        console.warn("Pohjan soturien vaatteet eivät latautuneet, käytetään vanhoja.", e);
      }) : undefined,
      look.character === "urho" ? loadFolkDress("urho", loadGltf) : null,
      heroine ? loadHeroineClothing(look) : undefined])
      .then(([male, body, axes, gloves, shoeFile, shieldFile, heroGear, clothes, dress, folkDress, heroineClothes]) => {
        if (this.disposed) return;
        const shield = shieldFile?.scene.getObjectByName("shield_hero");
        if (pilot && !shield) console.warn("Hero 2.0 -kilpi puuttuu, käytetään alkuperäistä kilpeä.");
        this.build(male.scene, body?.scene, axes?.scene, gloves?.scene, shoeFile?.scene, shield, heroGear, clothes, dress?.scene, folkDress, heroineClothes);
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
    this.hem?.dispose();
    this.glint?.material.dispose();
    this.body.traverse((o) => {
      const sk = o as THREE.SkinnedMesh;
      if (sk.isSkinnedMesh) sk.skeleton.dispose();
    });
  }

  private build(source: THREE.Object3D, bodySource?: THREE.Object3D, axeSource?: THREE.Object3D, glovesSource?: THREE.Object3D,
    shoesSource?: THREE.Object3D, shieldSource?: THREE.Object3D, heroGear?: HeroGear, clothes?: HeroClothing, pohjaDress?: THREE.Object3D, folkDress?: FolkDress | null, heroineClothes?: HeroineClothing) {
    // Naissankarilla ja Pohjan tanakalla/hoikalla vartalo tulee omasta tiedostostaan, varusteet
    // (aseet, kilvet) miehen tiedostosta. Naisen kypärä tulee miehen tiedostosta, Pohjan vartaloiden omastaan.
    const female = !!(this.look.female && bodySource);
    const build = !female && this.look.character === "pohja" && this.look.build && bodySource ? this.look.build : null;
    const traveller = bodySource ? this.look.traveller : undefined;
    // Vanhan isännän vartalo on samassa luurangossa kuin sankarin (isanta.glb), keihäs tulee miehen tiedostosta.
    const elder = this.look.character === "isanta" && !!bodySource;
    const spearman = this.look.character === "keihassoturi" && !!bodySource;
    const separate = female || build !== null || !!traveller || elder || spearman;
    const clone = SkeletonUtils.clone(separate ? bodySource! : source);
    if (traveller) this.travellerDress = traveller.dress(clone);
    const gear = separate ? SkeletonUtils.clone(source) : clone;
    const rig = clone.getObjectByName("RIG") ?? clone;
    // Kantohihna (char_<hahmo>_hihna) on oma kappaleensa samassa luurangossa; näkyy vain rauhan varustuksessa.
    const bodyPrefix = spearman ? "char_keihas" : female ? "char_jousineito" : build ? `char_${build}` : `char_${this.look.character}`;
    const modularBase = `${bodyPrefix}_base`;
    const useModular = (this.look.character === "hero" || build !== null || spearman) && !!clone.getObjectByName(modularBase);
    const bodyName = useModular ? modularBase : bodyPrefix;
    const strapName = `${bodyPrefix}_hihna`;
    const helmetName = build ? `helmet_${build}` : `helmet_${this.look.character}`;
    const axe = this.look.loadout !== "spear" && !this.leaf && !!this.look.axe;
    const keep = new Set<string>([bodyName, strapName]);
    // Nahkakengät (shoes.glb) korvaavat vanhan kuoren, jos tiedostossa on kappale tälle vartalolle.
    const shoeName = female ? "kengat_f" : "kengat_hero";
    const shoePart = !build && shoesSource?.getObjectByName(shoeName) ? shoeName : null;
    // Naissankarin huotra (char_jousineito_huotra) on oma kappale kuten kantohihna: aina näkyvissä.
    // Pohjan vartaloilla huotra näkyy vain miekkamiehellä (kirves roikkuu vyöllä ilman huotraa).
    if (spearman) for (const part of spearmanParts(this.look)) keep.add(`${bodyPrefix}_${part}`);
    else if (!build || (this.look.loadout !== "spear" && !axe && !this.leaf)) keep.add(`${bodyPrefix}_huotra`);
    if (useModular && !spearman) {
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
      if (traveller && n === `${bodyPrefix}_veri`) {
        this.bloodPatch = child;
        if (child instanceof THREE.Mesh) weatherBlood(child.material);
      }
      else if (n.startsWith("char_") && (traveller ? !child.visible : !keep.has(n))) child.removeFromParent();
      if (/^(sword|spear|shield_)/.test(n)) { equip[n] = child; child.removeFromParent(); }
      if (n.startsWith("helmet_") && n !== helmetName) child.removeFromParent();
    }
    // Naissankarin kypärä tuodaan luurankoon ennen kuin klooni liitetään pelimaailmaan: silloin molemmat
    // kloonit ovat origossa, siirtymä lasketaan puhtaasti mallin koordinaateissa (ei riipu hahmon paikasta),
    // ja kypärä saa saman varjo- ja ympäristökarttakäsittelyn kuin miehen kypärä.
    if (female) this.attachFemaleGear(clone, gear, gearHelmet);
    if (spearman) {
      dressSpearman(clone, this.look.spearman?.tint);
      const hand = (n: string) => clone.getObjectByName(`${bodyPrefix}_${n}`);
      this.spearHands = { free: { L: hand("kasi_L")!, R: hand("kasi_R")! }, fist: { L: hand("nyrkki_L")!, R: hand("nyrkki_R")! } };
      this.braceK = 1;
    }
    if (glovesSource && this.look.gloves && !spearman) {
      // Vanha char_pohja on samassa luurangossa kuin sankari, mutta sen hihat ovat pitkät: oma kappale.
      const key = female ? "f" : build ?? (this.look.character === "pohja" ? "pohja" : "hero");
      attachGloves(clone, glovesSource, key, bodyName, this.look.gloves);
    }
    if (shoePart && useModular && !build && this.look.shoes !== false) attachPart(clone, shoesSource!, shoePart, bodyName);
    // Uuden helman alla reisi mahtuu liikkumaan, joten kilpitorjunnan koko askel on käytössä.
    if (pohjaDress && build !== "kouranen" && dressPohja(clone, pohjaDress, build ?? "pohja", bodyName, this.look)) this.braceK = 1;
    if (folkDress && dressFolk(clone, folkDress, bodyName)) this.braceK = 1;
    if (elder) this.braceK = 1;
    const hasTunic = clothes && useModular && dressHero(clone, bodyName, clothes, this.look);
    if (hasTunic) this.braceK = 1;
    const oldMail = `${bodyPrefix}_mail`;
    if (hasTunic && clothes.mail) clone.getObjectByName(oldMail)?.removeFromParent();
    if (female && heroineClothes && useModular && dressHeroine(clone, bodyName, heroineClothes, this.look)) {
      this.braceK = 1;
      if (heroineClothes.mail) clone.getObjectByName(oldMail)?.removeFromParent();
      this.scalp = clone.getObjectByName("hero_f_cap");
      const free = clone.getObjectByName(bodyName)!.children.find((o) => o instanceof THREE.Mesh && o.material.name === "C_Skin")!;
      // Nyrkit ovat samaa ihoa kuin kädet: sävytys kuten vapailla käsillä.
      const fist = (source: THREE.Object3D, name: string) => {
        if (!attachPart(clone, source, name, bodyName)) return undefined;
        const o = clone.getObjectByName(name)!;
        o.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry = limbsOnly(m.geometry, HEROINE_SKIN) ?? m.geometry; });
        return o;
      };
      const closed = heroineClothes.grip && fist(heroineClothes.grip, "hero_f_grip");
      if (closed) {
        this.swordSkin = { free, closed, both: heroineClothes.gripShield && fist(heroineClothes.gripShield, "hero_f_grip_shield") };
        this.syncSwordSkin();
      }
      if (heroGear && attachHeroineGear(clone, rig, heroGear)) equip.sword = heroGear.sword.clone();
    }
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
    // Vanhan isännän keihäsote: molemmat nyrkit ovat sankarin suljetut nyrkit samassa luurangossa.
    if (elder && clothes?.gripShield) {
      const free = clone.getObjectByName(bodyName)?.children.find(o => o instanceof THREE.Mesh && o.material.name.startsWith("C_Skin"));
      if (free && attachPart(clone, clothes.gripShield, "hero_grip_shield", bodyName, weathered)) {
        this.swordSkin = { free, closed: clone.getObjectByName("hero_grip_shield")! };
        this.syncSwordSkin();
      }
    }
    if (clothes?.face && useModular) this.scalp = attachHeroFace(clone, clothes.face, bodyName);
    if (heroGear && !female && attachHeroGear(rig, clone.getObjectByName(modularBase), heroGear)) {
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
        mat.envMapIntensity = mat.name === "Pohja_mail" ? POHJA_DRESS.mail.env : spearman ? IRON_ENV : (mat.userData.env as number | undefined) ?? 0.45;
        if (envMap) mat.envMap = envMap;
      }
    });
    this.body.add(clone);
    this.rig = rig;
    if (traveller) {
      clone.traverseVisible((o) => {
        if (o.name === "kasikori" || o.name === `${bodyPrefix}_kontti` || o.name === `${bodyPrefix}_nyytti`) this.woundGear.push(o);
      });
    }
    this.strap = rig.getObjectByName(strapName) ?? null;
    if (hasTunic && clothes.tunic && this.strap instanceof THREE.Mesh) {
      const leather = this.strap.material;
      const name = clothes.mail ? heroMailStrap("hero", this.look) : "hero_strap";
      if (attachPart(clone, clothes.mail ?? clothes.tunic, name, bodyName, () => leather)) {
        this.strap.removeFromParent();
        this.strap = clone.getObjectByName(name) ?? null;
      }
    }
    const heroineStrap = clone.getObjectByName("hero_f_strap") ?? clone.getObjectByName(heroMailStrap("hero_f", this.look));
    if (heroineStrap) {
      this.strap?.removeFromParent();
      this.strap = heroineStrap;
    }
    // Kiinnityspisteet luiden lapsina (Blender: build_mounts): lapsi nolla-asennossa on huotrassa tai selässä.
    // Naisen luurangolla pisteet ovat mount_huotra_f ja mount_kilpi_selka_f (char_folk.py: build_hero_f_gear).
    const sfx = female ? "_f" : "";
    // Kirves roikkuu rauhassa vyöllä (mount_kirves, vain Pohjan uusilla vartaloilla); ilman pistettä se pysyy kädessä.
    this.mountSheath = rig.getObjectByName(axe ? "mount_kirves" : `mount_huotra${sfx}`) ?? null;
    if (this.mountSheath?.getObjectByName("hero_sheath")) this.sheathRest = this.mountSheath.quaternion.clone();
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
    // Luurangon jalat haraavat lepoasennossa ulospäin: reiden ja säären todelliset suunnat (vasen).
    this.legDir[0].copy(this.body.worldToLocal(pSh.clone())).sub(this.body.worldToLocal(pTh.clone())).normalize();
    this.legDir[1].copy(this.body.worldToLocal(pFt.clone())).sub(this.body.worldToLocal(pSh.clone())).normalize();
    this.hipsBase.copy(this.body.worldToLocal(hips.getWorldPosition(new THREE.Vector3())));
    this.hipJoint.copy(this.body.worldToLocal(pTh.clone())).sub(this.hipsBase);

    // Ase oikeaan käteen: pidikkeen asento = virtuaalinen käsikehys (terä +z).
    const hand = this.bones.get("hand_R")!;
    this.weapon.removeFromParent();
    hand.bone.add(this.weapon);
    const cInv = hand.canon.clone().invert();
    this.weapon.quaternion.copy(cInv).multiply(qA.setFromEuler(eul.set(0, HAND_TWIST, 0)));
    this.weapon.position.copy(vTmp.set(GRIP.x, GRIP.y, GRIP.z).applyQuaternion(cInv));
    if (this.look.loadout === "spear" || (!axe && !this.look.dagger && !this.look.unarmed && !traveller)) {
      this.prepareGrip(clone, build);
      if (spearman) this.syncSwordSkin();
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
    const daggerModel = this.look.dagger && !this.leaf && this.look.loadout !== "spear" ? axeSource?.getObjectByName("tikari")?.clone(true) : undefined;
    const leafModel = this.leaf ? axeSource?.getObjectByName("lehtikeihas")?.clone(true) : undefined;
    const weaponModel = this.look.unarmed ? undefined
      : axeModel ?? staffModel ?? daggerModel ?? leafModel ?? equip[weaponName] ?? equip[this.look.loadout === "spear" ? "spear" : "sword"];
    const skyIronFallback = this.look.skyIron && weaponName !== weaponModel?.name;
    if (weaponModel) {
      if (!staffModel) weaponModel.position.set(0, 0, this.look.loadout === "spear" ? SPEAR_SLIDE : 0);
      // Yläote: keihäs on nyrkissä kärki pikkusormen puolella. Kiinnitys ei muutu missään liikkeessä.
      if (leafModel) weaponModel.quaternion.setFromAxisAngle(X_AXIS, Math.PI);
      weaponModel.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const mat = m.material as THREE.MeshStandardMaterial;
        if (mat.metalness > 0.5) {
          // Oma kopio, jotta vihollisen terän hehku ei sytytä muiden teriä.
          const own = mat.clone();
          if (skyIronFallback) { own.color.set(0x38425c); own.roughness = Math.min(own.roughness, 0.3); own.metalness = 1; }
          else if (this.look.needle) { own.color.set(0xdfe6ea); own.roughness = Math.min(own.roughness, 0.22); }
          else if (leafModel) own.envMapIntensity = IRON_ENV;
          if (envMap) own.envMap = envMap;
          envTargets.add(own);
          m.material = own;
          this.bladeMats.push(own);
        }
      });
      // Neula on sama miekka kapeana (terän leveys on x-akselilla).
      if (this.look.needle && weaponName === "sword") weaponModel.scale.x *= 0.6;
      this.weapon.add(weaponModel);
      this.weaponModel = weaponModel;
    }
    const sageStaff = build === "kouranen" ? clone.getObjectByName("kourasen_sauva") : undefined;
    if (sageStaff) {
      // Tietäjän sauva vasempaan nyrkkiin samassa kehyksessä kuin ase oikeassa (ote origossa, varsi +z).
      const left = this.bones.get("hand_L")!, inv = left.canon.clone().invert();
      this.sageStaff = new THREE.Group();
      this.sageStaff.quaternion.copy(inv);
      this.sageStaff.position.copy(vTmp.set(-GRIP.x, GRIP.y, GRIP.z).applyQuaternion(inv));
      sageStaff.removeFromParent();
      sageStaff.position.set(0, 0, 0);
      this.sageStaff.add(sageStaff);
      left.bone.add(this.sageStaff);
    }
    if (this.look.loadout === "sword_shield") {
      const shield = shieldSource?.clone() ?? equip[`shield_${spearman ? "urho" : this.look.character}`];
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

  /** Vartiomies rauhassa: keihään perä on maassa ja kärki ylhäällä. Ote vaihdetaan vain tässä, ei koskaan iskussa. */
  setPost(on: boolean) { this.atPost = on && this.leaf; }

  private weaponHidden = false;
  /** Aseeton hetki heräämisen jälkeen: neula näkyy vasta, kun se ojennetaan. */
  hideWeapon(hidden: boolean) {
    this.weaponHidden = hidden;
    this.applyEquipmentCarry();
  }

  get gestureHand() { return this.meleeReady && !this.bowMode ? "L" : "R"; }

  private syncSwordSkin() {
    const armed = this.meleeReady && !this.bowMode && this.woundTime < 0.2;
    if (this.spearHands) {
      const { free, fist } = this.spearHands;
      const grips = { R: armed && !this.look.unarmed, L: this.bowMode || this.hasShield && this.shieldReady || armed && this.look.loadout === "spear" };
      for (const side of ["L", "R"] as const) { fist[side].visible = grips[side]; free[side].visible = !grips[side]; }
      return;
    }
    if (!this.swordSkin) return;
    const { free, closed, both } = this.swordSkin;
    const shield = armed && !!both && this.hasShield && this.shieldReady;
    if (both) both.visible = shield;
    closed.visible = armed && !shield;
    free.visible = !armed;
  }

  private applyEquipmentCarry() {
    this.syncSwordSkin();
    if (!this.rig) return;
    if (this.weaponModel) {
      const mount = this.meleeReady ? this.weapon : this.look.loadout !== "spear" && !this.leaf ? this.mountSheath : null;
      this.weaponModel.visible = mount !== null && !this.weaponHidden && this.woundTime < 0.2;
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
    if (!this.rig || this.castProps) return [];
    this.root.updateWorldMatrix(true, true);
    const out: DroppedProp[] = [];
    const yaw = this.root.rotation.y;
    const left = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const toSide = (sign: number) => left.clone().multiplyScalar(sign).addScaledVector(fwd, Math.random() * 0.6 - 0.2);
    if (this.mercy && this.bowMode && this.bowHolder) {
      out.push(new DroppedProp(this.bowHolder, toSide(1), { normal: X_AXIS, rest: 0.024 }));
      this.bowHolder = null;
      this.bowMode = false;
    }
    if (this.meleeReady && this.weaponModel?.parent === this.weapon) {
      // Aseen pituusakseli on sen oma z: maassa se on vaakasuorassa.
      const shape = this.axeRoll
        ? { normal: Y_AXIS.clone().applyQuaternion(this.axeRoll.quaternion), rest: 0.026 }
        : { long: Z_AXIS, rest: 0.03 };
      out.push(new DroppedProp(this.weapon, toSide(-1), shape));
      this.axeRoll = null;
    }
    if (this.sageStaff) {
      out.push(new DroppedProp(this.sageStaff, toSide(1), { long: new THREE.Vector3(0, 0, 1), rest: 0.04 }));
      this.sageStaff = null;
    }
    if (this.shieldReady && this.hasShield && this.shieldHolder && this.shieldModel?.parent === this.shieldHolder) {
      // Kilven pinnan normaali pidikkeen koordinaateissa.
      const normal = new THREE.Vector3().crossVectors(this.shieldBasis.u, this.shieldBasis.v).normalize().applyQuaternion(this.shieldModel.quaternion);
      out.push(new DroppedProp(this.shieldHolder, toSide(1), { normal, rest: 0.06, shield: true }));
      this.shieldHolder = null;
    }
    return out;
  }

  /** Antautujan maahan heittämät varusteet (saaliin poiminta, engine/mercyLoot.ts). */
  get thrownGear(): readonly DroppedProp[] { return this.castProps ?? []; }

  /** Irrota samat esineet kuin kaatuessa, mutta kerran ja viimeisen otteen kohdalla. */
  castGear(): DroppedProp[] {
    if (!this.rig || !this.mercy || this.castProps || this.fall || this.mercy.time < MERCY_MOTION.toss) return [];
    this.castArms = new Map();
    for (const name of ARM_BONES) {
      const b = this.bones.get(name)!;
      this.castArms.set(name, b.world.clone().multiply(b.canon.clone().invert()));
    }
    this.castProps = this.dropGear();
    for (const prop of this.castProps) prop.toss();
    // Pohjan huotra seuraa vain lantioluuta. Laske suun paikka kerran lepoasennossa,
    // jotta huotra voi kiertyä vyöllä taakse ilman että koko vyötärö kääntyy mukana.
    const socket = this.mountSheath;
    if (socket && this.look.build && !this.look.axe) {
      this.looseSheath = [];
      this.sheathRest = socket.quaternion.clone();
      this.root.getObjectByName(`char_${this.look.build}_huotra`)?.traverse((mesh) => {
        if (!(mesh instanceof THREE.SkinnedMesh)) return;
        const index = mesh.skeleton.bones.indexOf(this.bones.get("hips")!.bone);
        if (index < 0) return;
        const mount = mesh.skeleton.boneInverses[index].clone().invert().multiply(socket.matrix);
        const inverse = mount.clone().invert().multiply(mesh.bindMatrix);
        this.looseSheath!.push({ mesh, mount, inverse });
      });
    }
    this.meleeReady = this.shieldReady = false;
    this.spearLeftW = this.spearW = 0;
    this.syncSwordSkin();
    return this.castProps;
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
    this.shieldUniforms = patchShield(shield, this.shieldBasis, this.look.character === "keihassoturi" ? IRON_ENV : undefined);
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
      const ch = this.look.character === "keihassoturi" ? staffChannel(clone, "mount_ote_R") : this.look.traveller && clone.getObjectByName("mount_kavelysauva") ? staffChannel(clone) : this.look.female ? GRIP_CHANNEL_F : build && build !== "kouranen" ? GRIP_CHANNEL_POHJA[build] : GRIP_CHANNEL;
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

  /** Terän suunta ja kyynärpään taso määräävät nyrkin kehyksen: ranne taipuu vain kyynärpään tasossa. */
  private strikeFrame(wrist: THREE.Vector3, pole: THREE.Vector3, blade: { yaw: number; pitch: number }, out: THREE.Quaternion) {
    const c = Math.cos(blade.pitch), Z = new THREE.Vector3(Math.sin(blade.yaw) * c, Math.sin(blade.pitch), Math.cos(blade.yaw) * c);
    const X = new THREE.Vector3().crossVectors(wrist, pole);
    X.addScaledVector(Z, -X.dot(Z)).normalize();
    return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, new THREE.Vector3().crossVectors(Z, X), Z));
  }

  /** Käden kierto (rad) terän ympäri, jolla särmä johtaa vaakasivallusta: nyrkin x-akseli kääntyy ylös. */
  private edgeTurn(q: THREE.Quaternion) {
    const x = Y_AXIS.dot(vTmp.copy(X_AXIS).applyQuaternion(q)), y = Y_AXIS.dot(vTmp.copy(Y_AXIS).applyQuaternion(q));
    return Math.atan2(y, x);
  }

  /** Sivalluksen käsi: ranne kiertää kaarta olkapään ympäri, ja terä seuraa sitä hieman jäljessä. Palauttaa käden kierron. */
  private sweepArm(w: THREE.Vector3, q: THREE.Quaternion, pole: THREE.Vector3): number {
    const s = this.strike, hit = s.track!.hit, { at, through } = s.track!.swing!, u = s.sweep, L = this.armLen[0] + this.armLen[1];
    const angle = (y: number) => Math.asin(THREE.MathUtils.clamp(y, -1, 1));
    // Lataus on aina oikealla takana: suoraan taakse osoittava terä ei saa kiertää väärää kautta.
    const back = (a: number) => a > 2.2 ? a - 2 * Math.PI : a;
    const polar = ([x, y, z]: readonly number[]) => { const r = Math.hypot(x, y, z); return [Math.atan2(x, z), angle(y / r), r]; };
    const [a0, e0, r0] = polar(w.toArray()), [a1, e1, r1] = polar(hit.wrist), [a2, e2, r2] = polar(through.wrist);
    const a = swingThrough(u, at.hand, back(a0), a1, a2), e = swingThrough(u, at.hand, e0, e1, e2), r = swingThrough(u, at.reach, r0, r1 * L, r2 * L);
    const Z = new THREE.Vector3(0, 0, 1).applyQuaternion(q), short = this.hasShield && this.shieldReady ? SHIELD_SWEEP : 0;
    const blade = {
      yaw: swingThrough(u, at.blade, back(Math.atan2(Z.x, Z.z)), hit.blade.yaw, through.blade.yaw - short),
      pitch: swingThrough(u, at.blade, angle(Z.y), hit.blade.pitch, through.blade.pitch),
    };
    const was = this.strikeFrom.edge - this.edgeTurn(q);
    w.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(r);
    const [px, py, pz] = [0, 1, 2].map((i) => swingThrough(u, at.hand, pole.getComponent(i), hit.pole[i], through.pole[i]));
    this.strikeFrame(w, pole.set(px, py, pz).normalize(), blade, q);
    // Keskeytyneestä nostosta jäänyt käden kierron ero sulaa iskun alkumatkalla.
    return this.edgeTurn(q) + Math.atan2(Math.sin(was), Math.cos(was)) * (1 - windowEase(u, [0, 0.7]));
  }

  /**
   * Asekäsi iskun radalle: ranne, terän kehys ja kyynärpään napa olkapäästä mitattuna. Sisään tulevat asennon
   * omat arvot (ranteen tilalla otteen keskipiste), joihin palautus ja keskeytys sulautuvat. Palauttaa otteen kierron.
   */
  private strikeArm(wrist: THREE.Vector3, q: THREE.Quaternion, pole: THREE.Vector3, roll: number): number {
    const s = this.strike, track = s.track, from = this.strikeFrom, L = this.armLen[0] + this.armLen[1];
    const grip = qB.copy(q).multiply(qA.setFromAxisAngle(Z_AXIS, roll));
    if (this.swordGrip) grip.multiply(this.swordGrip.wrist);
    wrist.sub(vTmp.copy(this.swordGrip ? this.gripV.R.c : AXE_GRIP).applyQuaternion(grip));
    let mix = this.strikeHold * this.strikeHold * (3 - 2 * this.strikeHold), edge = from.edge * mix;
    const w = from.wrist.clone(), fq = from.q.clone(), fp = from.pole.clone();
    if (track) {
      const back = s.stage === "recovery";
      const key = back ? track.back : s.stage === "windup" ? track.windup : track.hit;
      let fromRoll = from.roll, fromEdge = from.edge, eb = 0;
      if (s.swinging) fromRoll = fromEdge = this.sweepArm(w, fq, fp);
      if (back || !s.swinging) {
        const eh = back ? windowEase(s.u, track.toBack) : s.ease("hand");
        eb = back ? eh : s.ease("blade");
        const goal = new THREE.Vector3(...key.wrist).multiplyScalar(L), to = new THREE.Vector3(...key.pole).normalize();
        fq.slerp(this.strikeFrame(goal, to, key.blade, qB), eb);
        w.lerp(goal, eh); fp.lerp(to, eh);
        if (s.stage !== "recovery") w.addScaledVector(vTmp.set(...track.bow[s.stage]), Math.sin(Math.PI * eh) * L);
      }
      mix = back ? 1 - windowEase(s.u, track.toGuard) : 1;
      // Sivalluksen nostossa käsi kääntyy valmiiksi särmä edellä.
      const turned = track.swing && s.stage === "windup" ? this.edgeTurn(fq) * eb : 0;
      edge = (fromEdge * (1 - eb) + turned) * mix;
      roll += (fromRoll * (1 - eb) + turned - roll) * mix;
    } else roll += (from.roll - roll) * mix;
    wrist.lerp(w, mix); q.slerp(fq, mix); pole.lerp(fp, mix).normalize();
    this.swordArm.q.copy(q); this.swordArm.edge = edge;
    return roll;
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
      if (this.mercy) {
        const cast = mercyPhase(this.mercy.time, null).cast;
        G.x -= 0.15 * cast;
        G.y += 0.21 * cast;
      }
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

  /** Lehtikeihään käsi: ote olkapäästä mitattuun paikkaan, varsi kärjen suuntaan. Keihäs on kiinteä osa nyrkkiä. */
  private leafArm() {
    this.body.updateMatrixWorld(true);
    const S = this.body.worldToLocal(this.bones.get("upper_arm_R")!.bone.getWorldPosition(new THREE.Vector3()));
    const { grip, tip, pole } = this.atPost ? LEAF_POST : this.leafHold, L = this.armLen[0] + this.armLen[1];
    const G = S.addScaledVector(grip, L);
    if (this.weaponModel) {
      // Vartiossa varsi on nyrkissä kärki peukalon puolella ja perä maassa, muuten yläotteessa.
      this.weaponModel.quaternion.setFromAxisAngle(X_AXIS, this.atPost ? 0 : Math.PI);
      this.weaponModel.position.z = this.atPost ? LEAF_BUTT - G.y : 0;
    }
    const ik = this.holdShaft("R", G, this.atPost ? tip : tip.clone().negate(), pole);
    (["upper_arm_R", "forearm_R", "hand_R"] as const).forEach((n, i) => {
      const b = this.bones.get(n)!, fk = b.world.clone().multiply(qA.copy(b.canon).invert());
      this.setBone(n, fk.slerp(ik[i], this.leafW));
    });
  }

  /** Lehtikeihään ote liukuu asennosta toiseen; pistossa se seuraa radan avainasentoja iskun kellosta. */
  private updateLeaf(target: Pose, k: number) {
    // Kilpimies torjuu kilvellä, joten keihäs pysyy valmiina eikä kulje kilven läpi.
    const shielded = this.hasShield && this.shieldReady && BLOCK_POSES.has(target);
    const hold = this.leafHold, goal = shielded ? LEAF_OVER_SHIELD : LEAF_HOLD.get(target), strike = this.strike, track = strike.track;
    this.leafW += (((goal || this.atPost) && this.meleeReady ? 1 : 0) - this.leafW) * k;
    if (track) {
      const back = strike.stage === "recovery", from = this.leafFrom;
      const key = leafHold(back ? track.back : strike.stage === "windup" ? track.windup : track.hit);
      const eh = back ? windowEase(strike.u, track.toBack) : strike.ease("hand"), eb = back ? eh : strike.ease("blade");
      copyHold(hold, from);
      mixHold(hold, key, eh, eb);
      if (strike.stage !== "recovery") hold.grip.addScaledVector(vTmp.set(...track.bow[strike.stage]), Math.sin(Math.PI * eh));
      else { const e = windowEase(strike.u, track.toGuard); mixHold(hold, leafHold(LEAF_GUARD), e, e); }
    } else if (goal) { const h = leafHold(goal); mixHold(hold, h, k, k); }
  }

  /**
   * Nyrkin kehys, jonka kyynärvarsi osoittaa suuntaan A (virtuaalikehyksen −y) ja otekanava (z)
   * jousen lapojen suuntaan U. Sama ote säilyy kyykkyyn mentäessä ja noustessa.
   */
  private bowFist(side: "L" | "R", fist: THREE.Vector3, A: THREE.Vector3, U: THREE.Vector3, pole: THREE.Vector3) {
    const S = this.body.worldToLocal(this.bones.get(`upper_arm_${side}`)!.bone.getWorldPosition(new THREE.Vector3()));
    const Y = A.clone().negate();
    const Z = U.clone().multiplyScalar(side === "L" ? 1 : -1);
    const X = new THREE.Vector3().crossVectors(Y, Z);
    const v = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
    const W = fist.clone().sub(vTmp.set(GRIP.x, GRIP.y, GRIP.z).applyQuaternion(v));
    const v1 = new THREE.Quaternion(), v2 = new THREE.Quaternion();
    this.twoBone(S, W, pole, v1, v2);
    // Kämmenen kierto viedään suurimmaksi osaksi kyynärvarteen kuten keihäsotteessa.
    const rel = qC.copy(v2).invert().multiply(v);
    const tw = qA.set(0, rel.y, 0, rel.w);
    if (tw.lengthSq() > 1e-9) v2.multiply(tw.normalize().slerp(IDENT, 1 - FOREARM_TWIST));
    return [v1, v2, v] as const;
  }

  /** Jousen tähtäys- ja jännitysasento käänteiskinematiikalla (setBowAim). */
  private bowArms(sneak: number) {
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
    // Ankkuri on seisten suupielessä, hiipiessä leuan alla.
    const anchor = H.clone().addScaledVector(right, BOW_ANCHOR.side).addScaledVector(U, -BOW_ANCHOR.down - 0.075 * sneak)
      .addScaledVector(A, BOW_ANCHOR.fwd);
    // Kahva linjalle niin kauas kuin vasen käsi ylettää (vedon pituus enintään BOW_DRAW_LEN).
    const reach = (this.armLen[0] + this.armLen[1]) * 0.985 - GRIP.y;
    const f = anchor.clone().sub(SL);
    const b = f.dot(A), c = f.lengthSq() - reach * reach;
    const disc = b * b - c;
    const tMax = disc > 0 ? -b + Math.sqrt(disc) : BOW_DRAW_LEN;
    const len = THREE.MathUtils.clamp(tMax, BOW_BRACE + 0.2, BOW_DRAW_LEN);
    const grip = anchor.clone().addScaledVector(A, len);
    const poleL = new THREE.Vector3(lx * 0.6, -1, -0.1);
    const poleR = new THREE.Vector3(-lx * 0.8, 0.35, -1);
    // Hiipiessä jousi kulkee viistossa polvien edessä myös tähtäyksen ulkopuolella.
    // Oikea käsi siirtyy jänteelle vasta tähtäyksessä.
    const rightW = THREE.MathUtils.lerp(w, Math.min(1, w / 0.6), sneak);
    const leftW = w + (1 - w) * sneak;
    const carry = 1 - rightW / leftW;
    if (carry > 0) {
      grip.lerp(SL.add(vTmp.set(lx * 0.04, -0.39, 0.4)), carry);
      A.lerp(vTmp.set(0, -0.3, 0.954), carry).normalize();
      U.set(0, A.z, -A.y);
    }
    // Kierrä lapoja nuolen ympäri, jolloin tähtäyssuunta ja jänteen vetolinja säilyvät.
    const limbs = U.applyAxisAngle(A, lx * (1.33 - 0.28 * carry) * sneak);
    const ikL = this.bowFist("L", grip, A, limbs, poleL);
    // Jänteen vetokohta: lepoasennossa kahvan takana jännekorkeudella, täydellä jännityksellä ankkurissa.
    const nock = grip.clone().addScaledVector(A, -(BOW_BRACE + (len - BOW_BRACE) * draw));
    for (const side of ["L", "R"] as const) {
      const weight = side === "L" ? leftW : rightW;
      if (weight === 0) continue;
      const ik = side === "L" ? ikL : this.bowFist("R", nock, A, limbs, poleR);
      (["upper_arm", "forearm", "hand"] as const).forEach((n, i) => {
        const name = `${n}_${side}` as BoneName;
        const bn = this.bones.get(name)!;
        const fk = bn.world.clone().multiply(qA.copy(bn.canon).invert());
        this.setBone(name, weight >= 0.999 ? ik[i] : fk.slerp(ik[i], weight));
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
      ?? (Math.abs(x) >= 0.5 * Math.abs(z) ? Math.sign(x) === this.leftX : !this.stepping && this.pose.stride > 0);
    this.sidestep = { u, x, z, leadLeft };
  }

  /** Mittari: jalkaterän kallistus asteina (+ = varpaat alaspäin). */
  private footPitch(side: "L" | "R") {
    const f = this.bones.get(`foot_${side}`)!;
    const y = new THREE.Vector3(0, 0, 1).applyQuaternion(f.world.clone().multiply(f.canon.clone().invert())).y;
    return +THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(-y, -1, 1))).toFixed(1);
  }

  feetDebug() {
    if (!this.rig) return null;
    this.root.updateMatrixWorld(true);
    const at = (n: BoneName) => this.bones.get(n)!.bone.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(3));
    return {
      L: at("foot_L"), R: at("foot_R"), hips: at("hips"), root: this.root.position.toArray().map((v) => +v.toFixed(3)),
      pitch: { L: this.footPitch("L"), R: this.footPitch("R") },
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
    const lowWeight = this.lowSneak * life * (1 - this.sideW);
    const sneakLean = SNEAK_GAIT.lean * (sneak - lowWeight) + LOW_SNEAK.lean * lowWeight;
    const sneakCounter = SNEAK_GAIT.headCounter * (sneak - lowWeight) + LOW_SNEAK.headCounter * lowWeight;
    const sideBell = ss ? Math.sin(Math.PI * ss.u) * life : 0;
    const calm = (1 - 0.7 * w) * life;
    const t = this.idleT;
    const idle = Math.sin(t * 1.15) * 0.75 + Math.sin(t * 2.63 + 1.3) * 0.25;
    const breath = Math.sin(t * 1.75) * G.breath * life;
    const dir = this.stepDir, duty = this.duty;
    const onLeft = Math.cos(TAU * (this.walkPhase - duty / 2)); // +1 = paino vasemmalla jalalla
    const leftLead = Math.cos(TAU * this.walkPhase); // +1 = vasen jalka edessä
    // Taisteluaskeleessa ei ole kävelyn kiertoa eikä heiluntaa: vartalo ja terä pysyvät vakaina.
    const lead = this.lead * life, wb = w * (1 - lead);
    const pelvisX = idle * G.idleShift * calm + this.leftX * onLeft * G.hipShift * wb
      - this.leftX * (1 - (this.leaf ? 1 : 2) * lead) * SHIELD_BRACE.side * this.brace * this.braceK * life * (1 - w) * (1 - this.sideW);
    // Tuenta: lantio laskee ja siirtyy takajalan päälle, jalkaterät pysyvät paikoillaan.
    const brace = this.brace * this.braceK * life * (1 - 0.6 * w) * (1 - this.sideW);
    this.trackTrail(p.crouch);
    const trail = this.strikeTrail * life, far = THREE.MathUtils.smoothstep(this.strikeTrail, STRIKE_FAR, STRIKE_FAR + 0.03);
    // Lyhyessä jäämisessä nojaus korvaa koko matkan, pitkässä vain osan, jottei selkä painu kumaraan.
    const trailLean = Math.asin(Math.min(0.5, trail / (this.legLen[0] + this.legLen[1]) / (STRIKE_TORSO + 0.4 * far)));
    const pelvisZ = -SHIELD_BRACE.back * brace + this.strikeBody.shift * life - trail;
    const hipRoll = (idle * G.idleRoll * calm + this.leftX * onLeft * G.hipRoll * wb) * (1 - 0.65 * lowWeight)
      + (ss ? Math.sign(ss.x) * this.leftX * SIDESTEP.roll * sideBell : 0);
    const hipYaw = Math.sin(t * 0.83 + 2) * G.idleYaw * calm - this.leftX * leftLead * G.hipYaw * wb * dir.y;
    const lean = G.lean * (w + wb) * 0.5 * dir.y * Math.min(1, speed / 3.4);
    const { age, side: hitSide, forward: hitForward } = this.projectileFlinch;
    const flinchPhase = age / PROJECTILE_FLINCH_TIME;
    const flinch = Math.sin(Math.PI * flinchPhase) * (1 - flinchPhase) ** 2 * life;
    const hitPitch = hitForward * flinch * 0.42, hitRoll = -hitSide * flinch * 0.38;
    const S = new THREE.Quaternion().setFromEuler(eul.set(
      p.spinePitch + breath + lean + SHIELD_BRACE.lean * brace + sneakLean + hitPitch + trailLean,
      p.spineYaw - hipYaw * G.counter, fp.spineRoll * fw - hipRoll * G.counter + hitRoll,
    ));
    const H = new THREE.Quaternion().setFromEuler(eul.set(
      p.headPitch - breath * 0.6 - SHIELD_BRACE.lean * 0.8 * brace - lean * 0.7 - sneakCounter - hitPitch * 0.4 - trailLean * 1.15,
      -p.spineYaw * (0.5 + 0.35 * (this.leaf ? Math.max(this.strikeBody.gaze, this.lead) : this.strikeBody.gaze)) + hipYaw * G.counter * 0.8 + fp.headYaw * fw, hipRoll * G.counter * 0.8 - hitRoll * 0.35,
    ));
    // Rintakehä kiertyy miekkakäsi edellä, mutta kädet (S) ja pää pitävät suuntansa.
    const turn = this.leadTurn * life;
    const chest = new THREE.Quaternion().setFromEuler(eul.set(
      p.spinePitch + breath + lean + SHIELD_BRACE.lean * brace + sneakLean + hitPitch + trailLean,
      p.spineYaw - hipYaw * G.counter + turn, fp.spineRoll * fw - hipRoll * G.counter + hitRoll,
    ));
    const hipsQ = new THREE.Quaternion().setFromEuler(eul.set(0, hipYaw + this.leadHips * life, hipRoll));
    const head = S.clone().multiply(H);
    // Pitkän syöksyn lisänojauksessa niska ojentuu ja katse pysyy vaakatasossa vastustajassa.
    const upright = this.strikeGaze * this.strikeGaze * (3 - 2 * this.strikeGaze) * life;
    if (upright > 0) {
      const gaze = vTmp.copy(Z_AXIS).applyQuaternion(head), across = Math.hypot(gaze.x, gaze.z), down = -Math.atan2(gaze.y, across);
      head.premultiply(qA.setFromAxisAngle(vTmp.set(-gaze.z, 0, gaze.x).divideScalar(Math.max(1e-3, across)), down * upright));
    }
    this.setBone("hips", hipsQ);
    // Ripustin joustaa taaksepäin syvässä kyykyssä. Terä ja huotra kulkevat samassa pisteessä.
    if (this.mountSheath && this.sheathRest) {
      const axis = vTmp.copy(X_AXIS).applyQuaternion(qA.copy(this.bones.get("hips")!.canon).invert());
      this.mountSheath.quaternion.setFromAxisAngle(axis, 0.39 * lowWeight).multiply(this.sheathRest);
    }
    this.setBone("spine", new THREE.Quaternion().slerpQuaternions(qA.setFromAxisAngle(Y_AXIS, this.leadHips * life * 0.5), chest, 0.5));
    this.setBone("chest", chest);
    this.setBone("neck", new THREE.Quaternion().slerpQuaternions(chest, head, 0.5 + 0.25 * upright));
    this.setBone("head", head);

    const arm = (side: "L" | "R", shX: number, shZ: number, el: number, hand: THREE.Quaternion | null) => {
      const sh = new THREE.Quaternion().copy(S);
      // Kädet sivuun polvien tieltä, kyynärvarret eteen tasapainoksi.
      const balance = lowWeight * this.relax;
      shX -= 0.42 * balance;
      shZ += (side === "L" ? 1 : -1) * 0.24 * balance;
      el -= 0.34 * balance;
      // Vapaa käsi lepää vyön edessä: kyynärpää taakse ja kyynärvarsi vartalon poikki.
      const tuck = side === "L" ? this.freeTuck * life : 0;
      if (tuck > 0.001) {
        const free = FREE_ARM_WIDE[this.look.build ?? this.look.character ?? ""] ?? COMBAT_STANCE.freeArm;
        shX += (free.shX - shX) * tuck; shZ += (free.shZ - shZ) * tuck; el += (free.el - el) * tuck;
        sh.multiply(qA.setFromAxisAngle(Y_AXIS, -this.leftX * free.turn * tuck));
      }
      sh.multiply(qA.setFromEuler(eul.set(shX, 0, shZ)));
      const fo = sh.clone().multiply(qA.setFromEuler(eul.set(el, 0, 0)));
      const palm = hand ? fo.clone().multiply(hand) : fo.clone();
      if (hand && side === "R" && !this.leaf && (this.swordGrip || this.axeRoll) && this.meleeReady && !this.bowMode) {
        // Pidä miekan liikerata ennallaan. Siirrä rannetta otteen muutoksen verran ja
        // ratkaise kyynärpää alkuperäisessä taivutustasossa, olkapää origona.
        const wrist = DOWN.clone().applyQuaternion(sh).multiplyScalar(this.armLen[0])
          .addScaledVector(vTmp.copy(DOWN).applyQuaternion(fo), this.armLen[1])
          .add(vTmp.set(GRIP.x, GRIP.y, GRIP.z).applyQuaternion(palm));
        // Sivalluksen latauksessa ja pistotorjunnassa vanha poseeraus taittaisi ranteen
        // yli 120°. Kierrä sen sijaan otetta varren ympäri ja jaa kierto käsivarren luille.
        let roll = -2.1 * THREE.MathUtils.smoothstep(p.rHandX, 1.2, 2.4);
        const pole = Z_AXIS.clone().negate().applyQuaternion(sh), striking = this.strike.track || this.strikeHold > 0;
        // Kirveellä ei ole erillistä otekanavaa: nyrkin kehys on varren kehys sellaisenaan.
        if (!this.swordGrip) roll = 0;
        if (striking) roll = this.strikeArm(wrist, palm, pole, roll);
        else { this.swordArm.q.copy(palm); this.swordArm.edge = 0; }
        palm.multiply(qA.setFromAxisAngle(Z_AXIS, roll));
        if (this.swordGrip) {
          palm.multiply(this.swordGrip.wrist);
          this.weapon.quaternion.copy(this.swordGrip.mount).multiply(qA.setFromAxisAngle(Z_AXIS, this.swordRoll - (roll - this.swordArm.edge)));
        }
        if (!striking) wrist.sub(vTmp.copy(this.swordGrip ? this.gripV.R.c : AXE_GRIP).applyQuaternion(palm));
        this.swordArm.wrist.copy(wrist); this.swordArm.pole.copy(pole); this.swordArm.roll = roll;
        // Pitkän syöksyn lisänojaus laskee olkapäätä: käsi nousee saman verran, joten kärjen korkeus säilyy.
        if (striking && trail > 1e-4) {
          const length = wrist.length();
          wrist.y += 0.5 * (this.legLen[0] + this.legLen[1]) * (Math.cos(p.spinePitch) - Math.cos(p.spinePitch + trailLean));
          wrist.setLength(length);
        }
        // Kirveen muut asennot kulkevat suoraan POSES-kulmista.
        if (this.swordGrip || striking) {
          this.twoBone(ORIGIN, wrist, pole, sh, fo);
          sh.multiply(qA.setFromAxisAngle(DOWN, roll * 0.35));
          fo.multiply(qA.setFromAxisAngle(DOWN, roll * 0.8));
        }
      }
      if (side === "L" && this.shieldHolder && this.shieldReady && this.hasShield && !this.bowMode) this.shieldArm(fo, palm);
      this.setBone(`upper_arm_${side}`, sh);
      this.setBone(`forearm_${side}`, fo);
      this.setBone(`hand_${side}`, palm);
    };
    // Vapaat kädet kävellessä: vasen käsi taakse, kun vasen jalka on edessä, ja päinvastoin.
    // Eteen heilahtava käsi taipuu kyynärpäästä enemmän; hengitys liikuttaa käsiä hiukan.
    const swingAmp = THREE.MathUtils.lerp(G.armSwing, G.armSwingRun, THREE.MathUtils.smoothstep(speed, G.walkSpeed, G.runSpeed));
    const aw = this.relax * life * (1 - 0.52 * lowWeight);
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
      ? (-this.leftX * leftLead * 0.09 * wb * dir.y + idle * 0.045 * calm) * life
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
    arm("L", p.lShX + ls + swingL - sway + this.shieldClear.x * life, p.lShZ + this.shieldClear.z * life - ls * 0.35 + sway * 0.6, p.lEl + armGive - Math.abs(ls) * 0.3 - G.armElbow * fwdL * w * aw, freeHand);
    eul.order = "XYZ";
    if (this.shieldBackCarrier) {
      const step = backShield ? leftLead * w * life : 0;
      this.shieldBackCarrier.position.set(step * 0.028, Math.abs(step) * 0.007, 0);
      this.shieldBackCarrier.quaternion.setFromEuler(eul.set(0, -step * 0.12, step * 0.05));
    }
    if (this.look.loadout === "spear") this.spearArms();
    if (this.leaf && this.leafW > 0.001 && this.meleeReady) this.leafArm();
    if (this.bowMode && this.bowHolder && (this.bowIk.w > 0.001 || sneak > 0.001)) this.bowArms(sneak);
    this.applyFingers();

    // Jalat: asennon mukainen jalan paikka lasketaan ensin (reisi ja polvi), siihen lisätään
    // askel, ja nivelkulmat ratkaistaan jalan paikasta. Näin maassa oleva jalka liikkuu
    // vartaloon nähden täsmälleen hahmon nopeudella taaksepäin eikä liu'u maata pitkin.
    // Kesken kaatumisen polvet pettävät hetkeksi, jotta hahmo ei kaadu jäykkänä lautana.
    const buckle = Math.sin(this.fall * Math.PI) * 0.35;
    const [l1, l2] = this.legLen;
    const reach = (l1 + l2) * 0.995;
    const stepLen = this.stepLen;
    const lift = (G.liftBase + G.liftPerSpeed * speed) * w * (1 + (SNEAK_GAIT.liftScale - 1) * sneak
      + (LOW_SNEAK.liftScale - SNEAK_GAIT.liftScale) * lowWeight);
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
      // Pysähdy porrastettuun asentoon. Molemmat jalkapohjat jäävät maahan.
      out.z += (side === "L" ? 0.19 : -0.19) * (1 - w) * lowWeight;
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
    // Taisteluaskel: jalka on maailmassa siinä, mihin se on astunut; lonkan liike ei siirrä sitä.
    const joint = { L: new THREE.Vector3(), R: new THREE.Vector3() };
    const flat = -(l1 * Math.cos(p.crouch * 1.2) + l2 * Math.cos(p.crouch * 0.8)) + COMBAT_STANCE.flex;
    const yaw = this.root.rotation.y, stepLift = COMBAT_STANCE.lift + COMBAT_STANCE.liftPerSpeed * speed;
    const place = (side: "L" | "R", tgt: { x: number; y: number; z: number; up: number }, hipDrop: number | null) => {
      const j = joint[side].copy(this.hipJoint);
      if (side === "R") j.x *= -1;
      const restY = j.y;
      j.applyQuaternion(hipsQ);
      const jy = j.y - restY;
      j.x += pelvisX + this.hipsBase.x; j.z += pelvisZ + this.hipsBase.z;
      const oldUp = tgt.up * lift, f = side === this.frontSide ? this.combatStep.front : this.combatStep.rear;
      const out = { ...tgt, turn: 0, knee: 0, raise: 0, pitch: 0 };
      // Askelväli saa muuttua pysähdyksessä ilman että lantio putoaa tai toinen nilkka jää ilmaan.
      if (lowWeight > 0) {
        const height = l1 * Math.cos(LOW_SNEAK.crouch * 1.2) + l2 * Math.cos(LOW_SNEAK.crouch * 0.8);
        out.y = THREE.MathUtils.lerp(out.y, -height - jy + oldUp, lowWeight);
      }
      const own = this.own[side] * life;
      if (own > 0.001) {
        const at = toLocal(f.x, f.z, this.root.position.x, this.root.position.z, yaw), turnY = f.yaw - yaw;
        f.rise = f.drag ? stepLift * 0.35 : stepLift;
        const height = f.up * stepLift + f.height * (1 - THREE.MathUtils.smoothstep(f.swing ?? 1, 0, 0.6));
        const ground = groundY + (flat - jy - groundY) * this.hipLead;
        const put = (pitch: number) => {
          const roll = footRoll(pitch, this.footRestY);
          return { x: at.x + roll.z * Math.sin(turnY) - j.x, z: at.z + roll.z * Math.cos(turnY) - j.z, raise: roll.y + height };
        };
        let pitch = this.solePitch[side], to = put(pitch);
        // Jälkeen jäävä maassa oleva jalka ylettyy nousemalla päkiälle, peruuttaessa eteen jäävä kantapään varaan.
        // Näin lantion ei tarvitse pudota.
        const heel = at.z > 0.05 && this.stepVel.y < -0.1 && !ss;
        if (hipDrop !== null && f.swing === null && (ss || heel || at.z < 0.05))
          while ((heel ? pitch > -COMBAT_STANCE.heelRoll : pitch < (ss ? COMBAT_STANCE.dodgeTiptoe : this.lunging && this.strike.track ? STRIKE_TIPTOE : COMBAT_STANCE.tiptoe))
            && Math.hypot(to.x, ground + to.raise + hipDrop, to.z) > reach) to = put(pitch += heel ? -0.04 : 0.04);
        if (hipDrop !== null) {
          const turn = (this.lunging && this.strike.track ? STRIKE_SOLE : COMBAT_STANCE.soleSpeed) * this.stepDt, was = this.soleWas[side];
          const eased = THREE.MathUtils.clamp(pitch, was - turn, was + turn);
          if (eased !== pitch) to = put(pitch = eased);
          this.soleWas[side] = pitch;
        }
        this.solePitch[side] = pitch;
        out.x += (to.x - out.x) * own;
        out.z += (to.z - out.z) * own;
        out.raise = to.raise * own + oldUp * (1 - own);
        out.y += (ground + to.raise - out.y) * own;
        out.up += (f.up - out.up) * own;
        out.pitch = pitch;
        out.turn = Math.atan2(Math.sin(turnY), Math.cos(turnY)) * lead;
        out.knee = out.turn * (this.hasShield && this.shieldReady && !this.leaf ? COMBAT_STANCE.shieldKnee : COMBAT_STANCE.knee);
      }
      if (this.fading[side] && !this.stepping) {
        const hop = COMBAT_STANCE.fadeLift * 4 * own * (1 - own);
        out.raise += hop; out.y += hop;
      }
      const a = this.ankles[side];
      a.up = own > 0.001 ? out.raise : oldUp;
      return out;
    };
    // Haara-asento sulautuu osin pois kävellessä, jotta askel ei jää toispuoleiseksi. Sivuaskeleessa polvet
    // koukistuvat hieman lisää; taka-askel ja kävelyn tukijalka pysyvät suorempina (ei "istuvaa" ilmettä).
    const st = p.stride * (1 - w * 0.6) * (1 - lowWeight);
    const sf = Math.max(0, st), sb = Math.max(0, -st);
    const lateral = ss ? Math.abs(ss.x) / Math.max(1e-6, Math.hypot(ss.x, ss.z)) : 0;
    const crouch = THREE.MathUtils.lerp(p.crouch, SNEAK_GAIT.crouch, sneak)
      + (LOW_SNEAK.crouch - SNEAK_GAIT.crouch) * lowWeight + SIDESTEP.crouch * sideBell * lateral;
    const baseL = foot("L", -crouch * 1.2 - st, crouch * 2 + sf * 0.35 + sb * 0.6);
    const baseR = foot("R", -crouch * 1.2 + st, crouch * 2 + sb * 0.35 + sf * 0.6);
    // Tukiaskel: kun haara-asento aukeaa nopeasti (isku), etujalka nousee ja astuu eikä laahaa maata.
    baseL.y += THREE.MathUtils.clamp(this.strideVel * 0.03, 0, 0.13) * life;
    const groundY = Math.min(baseL.y - baseL.up * lift, baseR.y - baseR.up * lift);
    let fL = place("L", baseL, null), fR = place("R", baseR, null);
    // Jos jalka ei yllä paikkaansa, lantio laskeutuu: tästä syntyy askelluksen pieni pystyliike.
    let drop = 0;
    // Ilmassa oleva jalka ei vedä lantiota alas.
    // Väistöaskeleen leveässä haara-asennossa lantio laskee täyden matkan, jotta maassa oleva jalka ylettyy eikä liu'u.
    const dropK = THREE.MathUtils.lerp(0.55, 1, Math.max(this.sideW, lead));
    const short = (x: number, y: number, z: number) => -y - Math.sqrt(Math.max(0.01, reach * reach - x * x - z * z));
    for (const f of [fL, fR]) drop = Math.max(drop, dropK * (1 - f.up * Math.max(w, lead)) * short(f.x, f.y, f.z));
    const hipBase = this.hipsBase.y + this.hipJoint.y + flat;
    if (this.hipLead > 0.01) {
      // Taisteluaskeleessa lantio ennakoi laskeutuvan jalan ja kulkee vauhdissa tasaisesti hieman alempana. Jousi
      // pitää liikkeen pehmeänä: jalka, joka ei hetkeen ylety, nousee päkiälle.
      const C = COMBAT_STANCE, cs = this.combatStep;
      let goal = 0, deep = 0;
      for (const [f, foot, side] of [[cs.front, this.frontSide === "R" ? fR : fL, this.frontSide], [cs.rear, this.rearSide === "L" ? fL : fR, this.rearSide]] as const) {
        if (this.own[side] < 0.5) { goal = Math.max(goal, dropK * (1 - foot.up) * short(foot.x, foot.y, foot.z)); continue; }
        const y = flat, landing = short(f.land.x - joint[side].x, y, f.land.z - joint[side].z);
        // Takana oleva jalka saa apua kantapään noususta. Radan iskussa kantapää on jo ylhäällä, joten lantio
        // laskeutuu loput ja päkiä pysyy maassa. Lantio jää jälkeen vasta, kun laskeutuminen ei riitä.
        const now = short(foot.x, foot.y, foot.z - (side === this.rearSide ? trail : 0)) - (foot.z < 0 && !(this.lunging && this.strike.track) ? C.heelHelp * THREE.MathUtils.smoothstep(-foot.z, 0.15, 0.4) : 0);
        if (side === this.rearSide && f.swing === null) deep = THREE.MathUtils.smoothstep(now, 0.34, 0.42);
        const k = f.swing ?? 1;
        goal = Math.max(goal, f.swing === null ? now : Math.max(landing * THREE.MathUtils.smoothstep(k, 0.1, this.lunging || ss ? 0.4 : 0.8), now * (1 - THREE.MathUtils.smoothstep(k, 0, 0.3))));
        if (this.stepping && cs.moving) goal = Math.max(goal, landing * C.cruise);
      }
      goal = Math.min(goal, ss ? C.dodgeDrop : this.lunging && this.strike.track ? STRIKE_DROP + STRIKE_DEEP * deep : C.maxDrop);
      // Radan iskussa lantio vain laskeutuu: etujalan irtoaminen ei ponnauta sitä ylös.
      if (this.lunging && this.strike.track) goal = Math.max(goal, this.hipDrop);
      if (this.hipLevel !== null) { this.hipDrop = this.hipLevel - hipBase; this.hipVel = 0; this.hipLevel = null; }
      const quick = ss || this.lunging;
      const load = !quick && !!this.strike.track && this.strike.stage === "windup";
      const rate = quick || load ? 60 : C.hipRate, limit = this.lunging && this.strike.track ? 2.35 : quick ? 2.5 : C.hipSpeed;
      for (let left = this.stepDt; left > 1e-6; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120);
        this.hipVel += ((goal - this.hipDrop) * rate * rate - 2 * rate * this.hipVel) * h;
        this.hipVel = THREE.MathUtils.clamp(this.hipVel, -(ss && this.strikeHold > 0 ? STRIKE_RISE : limit), ss ? C.dodgeSink : load ? STRIKE_SINK : limit);
        this.hipDrop += this.hipVel * h;
      }
      drop += (this.hipDrop - drop) * this.hipLead;
      fL = place("L", baseL, drop); fR = place("R", baseR, drop);
    }
    this.stepDt = 0;
    drop += SHIELD_BRACE.drop * brace;
    const leg = (side: "L" | "R", tgt: ReturnType<typeof place>) => {
      const own = this.own[side] * life;
      const goal = new THREE.Vector3(tgt.x, tgt.y + drop, tgt.z), at = goal.clone();
      const th = new THREE.Quaternion(), sh = new THREE.Quaternion();
      const solve = () => {
        const { x, y, z } = at;
        const r = Math.min(reach, Math.max(Math.abs(l1 - l2) + 0.01, Math.hypot(x, y, z)));
        const knee = Math.PI - Math.acos(THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - r * r) / (2 * l1 * l2), -1, 1));
        const open = Math.acos(THREE.MathUtils.clamp((l1 * l1 + r * r - l2 * l2) / (2 * l1 * r), -1, 1));
        const thighRot = -(Math.atan2(z, Math.hypot(x, y)) + open);
        const spread = Math.atan2(x, -y);
        const f = side === "L" ? fp.legL : fp.legR;
        const tx = thighRot + (f.x - thighRot) * fw - buckle * 1.1;
        const kn = knee + (f.knee - knee) * fw + buckle * 2;
        th.setFromEuler(eul.set(tx, f.y * fw, spread + (f.z - spread) * fw, "ZXY"));
        eul.order = "XYZ";
        sh.copy(th).multiply(qA.setFromEuler(eul.set(kn, 0, 0)));
      };
      solve();
      const contact = Math.max(own, lowWeight);
      if (contact > 0.001) {
        // Askelluksen jalka osuu tarkasti paikkaansa: korjaa luurangon haarauman virheen.
        const flip = side === "L" ? 1 : -1, ankle = new THREE.Vector3();
        const reached = () => {
          ankle.copy(this.legDir[0]).setX(this.legDir[0].x * flip).applyQuaternion(th).multiplyScalar(l1);
          return ankle.add(vTmp.copy(this.legDir[1]).setX(this.legDir[1].x * flip).applyQuaternion(sh).multiplyScalar(l2));
        };
        for (let i = 0; i < 3; i++) { at.addScaledVector(goal.clone().sub(reached()), contact); solve(); }
        // Polvi kääntyy jalkaterän suuntaan: kierto lonkasta nilkkaan kulkevan akselin ympäri ei siirrä nilkkaa.
        qB.setFromAxisAngle(reached().normalize().negate(), tgt.knee);
        th.premultiply(qB); sh.premultiply(qB);
      }
      this.setBone(`thigh_${side}`, th);
      this.setBone(`shin_${side}`, sh);
      // Ilmassa jalkaterä seuraa säärtä enemmän, jolloin varpaat osoittavat alas ponnistuksen jälkeen.
      const sole = new THREE.Quaternion().slerpQuaternions(sh, IDENT, 0.7 - 0.3 * tgt.up * w + 0.3 * THREE.MathUtils.clamp(brace, 0, 1));
      if (lowWeight > 0) sole.slerp(IDENT, lowWeight * (1 - 0.12 * tgt.up));
      if (lead > 0) sole.slerp(qA.setFromAxisAngle(Y_AXIS, tgt.turn).multiply(qB.setFromAxisAngle(X_AXIS, tgt.pitch)), lead);
      this.setBone(`foot_${side}`, sole);
    };
    leg("L", fL);
    leg("R", fR);

    // Lantio seuraa jalkoja: alempi jalka pysyy maassa kyykyssä ja askeleessa.
    const hips = this.bones.get("hips")!.bone;
    hips.position.copy(this.hipsRest);
    this.rig.position.set(pelvisX, 0, pelvisZ);
    this.rig.updateMatrixWorld(true);
    const low = Math.min(this.boneY("foot_L") - fL.raise, this.boneY("foot_R") - fR.raise);
    const origin = this.body.getWorldPosition(new THREE.Vector3());
    for (const side of ["L", "R"] as const) {
      const at = this.bones.get(`foot_${side}`)!.bone.getWorldPosition(vTmp).sub(origin), a = this.ankles[side];
      a.x = this.root.position.x + at.x; a.z = this.root.position.z + at.z;
    }
    // Taisteluaskeleessa lantion korkeus tulee suoraan jousesta: jalka, joka ei ylety, ei nykäise vartaloa alas.
    const level = low + (hipBase + drop - low) * this.hipLead;
    if (this.hipLead <= 0.01) this.hipLevel = level;
    this.rig.position.y = this.footRestY - level - this.sink;
  }

  /** Sormet auki sen mukaan, kuinka paljon kämmen on auki (0 = nyrkki, 1 = suorat sormet). */
  private applyFingers(wound = 0) {
    for (const side of ["L", "R"] as const) {
      const f = this.fingers[side];
      if (!f) continue;
      const open = THREE.MathUtils.lerp(this.handOpen[side], side === "R" ? 0.55 : 0.72, wound);
      f.bones.forEach((b, i) => b.quaternion.copy(f.rest[i]).multiply(qA.setFromAxisAngle(Z_AXIS, FINGER_OPEN[i] * open)));
    }
  }

  /** Heilahdus jatkuu irrotuksesta. Laske paino ensin oikean polven varaan.
   * Kuollessa vartalon oma kaatuminen ottaa vallan vasta matkalla maahan. */
  private applyMercy(m: NonNullable<Fighter["mercy"]>) {
    if (!this.rig) return;
    const { smoothstep, lerp } = THREE.MathUtils;
    const phase = mercyPhase(m.time, m.release);
    const life = 1 - smoothstep(this.fall, 0.04, 0.97);
    if (this.looseSheath && this.mountSheath && this.sheathRest) {
      const axis = vTmp.copy(X_AXIS).applyQuaternion(qA.copy(this.bones.get("hips")!.canon).invert());
      const turn = qA.setFromAxisAngle(axis, phase.fold * (0.76 - this.body.rotation.x * (this.fallen.prone ? 0.5 : 1.35)));
      this.mountSheath.quaternion.copy(turn).multiply(this.sheathRest);
      const local = qB.copy(this.sheathRest).invert().multiply(this.mountSheath.quaternion);
      const swing = new THREE.Matrix4().makeRotationFromQuaternion(local);
      for (const { mesh, mount, inverse } of this.looseSheath) mesh.bindMatrix.copy(mount).multiply(swing).multiply(inverse);
    }
    if (this.fall >= 1 || (m.release ?? 0) >= MERCY_MOTION.run) return;
    const rot = (x: number, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, "YXZ"));
    const current = (name: BoneName) => {
      const b = this.bones.get(name)!;
      return b.world.clone().multiply(qB.copy(b.canon).invert());
    };
    const put = (name: BoneName, q: THREE.Quaternion, weight: number) => {
      this.setBone(name, current(name).slerp(q, weight * life));
    };
    const { fold, weight, plead, hands } = phase;
    const breath = Math.sin(m.time * 3.8) * 0.025;
    if (weight > 0) {
      const lean = 0.38 * Math.sin(Math.PI * fold) + (0.13 + breath) * fold;
      const bow = 0.26 * Math.sin(Math.PI * fold) - 0.19 * plead;
      const pitch = 0.14 * fold;
      put("hips", rot(pitch), weight);
      put("spine", rot(lean * 0.6), weight);
      put("chest", rot(lean), weight);
      put("neck", rot((lean + bow) / 2), weight);
      put("head", rot(bow - breath), weight);
      const [u, l] = this.legDir;
      const a = this.legLen[0] * Math.hypot(u.y, u.z);
      const b = this.legLen[1] * Math.hypot(l.y, l.z);
      for (const side of ["R", "L"] as const) {
        const step = side === "R" ? phase.right : phase.left;
        const leg = kneelingLeg(a, b, this.footRestY, fold, step);
        const turn = (side === "L" ? 1 : -1) * 0.1 * step;
        const relax = smoothstep(this.fall, 0.47, 0.94);
        const seat = this.fallen.prone ? 0 : smoothstep(this.fall, 0.03, 0.38) * (1 - smoothstep(this.fall, 0.49, 0.81));
        put(`thigh_${side}`, rot(leg.thigh * (1 - relax) + Math.atan2(u.z, -u.y) - seat * 0.56, turn), weight);
        put(`shin_${side}`, rot(leg.shin * (1 - relax) + Math.atan2(l.z, -l.y) + seat * 0.27, turn), weight);
        put(`foot_${side}`, rot(leg.foot * (1 - relax), turn), weight);
        if (side === "R") {
          const height = leg.hip - this.hipJoint.y * Math.cos(pitch) - this.hipsBase.y;
          this.rig.position.lerp(vTmp.set(-0.063 * (phase.right - phase.left), height, 0), weight * life);
        }
      }
    }
    if (!this.castArms) {
      if (this.look.loadout !== "spear" && phase.cast !== 0) {
        for (const name of ARM_BONES) {
          const side = name.endsWith("_L") ? 1 : -1;
          const swing = rot(-0.35 * phase.cast, side * 0.32 * phase.cast, side * 0.86 * phase.cast);
          put(name, current(name).premultiply(swing), 1);
        }
      }
      return;
    }
    const reach = 1 - smoothstep(m.release ?? 0, 0.14, 0.96);
    const lift = Math.sin(Math.PI * smoothstep(m.time, MERCY_MOTION.toss, 1.24));
    for (const side of ["R", "L"] as const) {
      const sign = side === "L" ? 1 : -1;
      const up = new THREE.Quaternion(), fore = new THREE.Quaternion();
      const wrist = new THREE.Vector3(sign * lerp(0.13, -0.035, plead), lerp(-0.29, 0.025 + breath, plead), 0.39 + 0.025 * plead);
      this.twoBone(ORIGIN, wrist, new THREE.Vector3(sign * 0.62, -1, -0.4), up, fore);
      const palm = fore.clone().multiply(rot(0.24 * plead, sign * 0.72 * plead));
      const hand = (name: BoneName, q: THREE.Quaternion) => {
        const from = this.castArms!.get(name)!.clone().premultiply(rot(-0.16 * lift, 0, sign * 0.2 * lift));
        put(name, from.slerp(q, hands), reach);
      };
      hand(`upper_arm_${side}`, up);
      hand(`forearm_${side}`, fore);
      hand(`hand_${side}`, palm);
    }
    if (this.fall > 0 && fold > 0) {
      // Tavallinen kaatuminen kääntyy jalkapohjien ympäri. Polvilta kaatuessa
      // tukipiste vaihtuu polvilta jalkoihin tai lantioon ilman välissä nousemista.
      this.body.updateWorldMatrix(true, true);
      const h = (name: BoneName) => this.bones.get(name)!.bone.getWorldPosition(vTmp).y - this.root.position.y;
      const toe = this.footRestY + 0.11 * smoothstep(this.fall, 0.02, 0.2) * (1 - smoothstep(this.fall, 0.36, 0.52));
      const floor = Math.min(
        h("hips") - 0.135, h("chest") - 0.13,
        Math.min(h("shin_L"), h("shin_R")) - 0.079,
        Math.min(h("foot_L"), h("foot_R")) - toe,
      );
      this.body.position.y -= floor * fold * (1 - smoothstep(this.fall, 0.9, 1));
    }
  }

  /** Polvet joustavat, vasen käsi ottaa painon vastaan, oikea jää painamaan haavaa.
   * Sama rata takaisin noustessa. Kuoleva lysähtää siitä asennosta, jossa oli. */
  private applyWound(dt: number) {
    if (!this.rig) return;
    const { lerp, smoothstep, clamp } = THREE.MathUtils;
    const target = !this.wound ? 0 : this.wound === "sit" ? 1.3 : 2.2;
    const dying = this.wound === "dead";
    this.woundTime += clamp(target - this.woundTime, -dt, dt * (dying ? 1.9 : 1));
    if (dying) this.collapse = Math.min(1, this.collapse + dt / 0.62);
    const t = this.woundTime;
    // Kontti tai nyytti ei mahdu selän alle, eikä kori voi jäädä tukikäteen.
    for (const o of this.woundGear) o.visible = t < 0.2;
    if (this.bloodPatch) this.bloodPatch.visible = t >= 0.2;
    if (this.weaponModel) {
      if (t >= 0.2) this.weaponModel.visible = false;
      else this.applyEquipmentCarry();
    }
    if (!t) {
      this.hem?.dispose();
      this.hem = undefined;
      this.collapse = 0;
      return;
    }
    this.body.rotation.set(0, 0, 0);
    this.body.position.y = 0;
    const sit = smoothstep(t, 0.18, 1.3);
    this.hem ??= woundCloth(this.body);
    this.hem.set(smoothstep(sit, 0.25, 0.93));
    const lie = smoothstep(t, 1.3, 2.2);
    const limp = smoothstep(this.collapse, 0, 1);
    const breath = (1 - limp) * Math.sin(this.idleT * 3.8);
    const weight = smoothstep(t, 0, 0.45);
    // Sekoitus taisteluasennosta hahmon omassa koordinaatistossa.
    const rot = (x: number, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(eul.set(x, y, z, "YXZ"));
    const put = (name: BoneName, q: THREE.Quaternion) => {
      const b = this.bones.get(name)!;
      if (weight < 1) q.slerp(qB.copy(b.world).multiply(qC.copy(b.canon).invert()), 1 - weight);
      this.setBone(name, q);
    };
    const hips = lerp(-1.04 * sit, -Math.PI / 2, lie);
    const lean = 0.4 * Math.sin(sit * Math.PI) - 0.48 * sit;
    const thickBuild = this.look.character === "kulkukauppias" || this.look.character === "isanta";
    const pitch = lerp(lean, -1.32 - (thickBuild ? 0.31 : 0.35) * limp, lie) + breath * 0.022;
    const chest = rot(pitch, 0.06 * (1 - lie), -0.07 * (1 - lie));
    const head = chest.clone().multiply(rot(0.52 - 0.27 * lie - limp * 0.32 + breath * 0.04, -0.26 - limp * 0.78, 0.08));
    put("hips", rot(hips));
    put("spine", rot(lerp(hips, pitch, 0.7)));
    put("chest", chest.clone());
    put("neck", chest.clone().slerp(head, 0.5));
    put("head", head);

    this.syncSwordSkin();
    this.applyFingers(weight);
    const skirt = this.look.character === "matkanainen";
    const shoulder = new THREE.Quaternion(), elbow = new THREE.Quaternion();
    const { character } = this.look;
    // Ranteen syvyys olkapäästä (m) ja kämmenen kääntö rintaa vasten (rad).
    // Mitattu puetuilta hahmoilta. Paksu turkisliivi vaatii lisätilaa kädelle.
    const [depth, turnPalm] = character === "kulkukauppias" ? [0.252, 0.743]
      : character === "isanta" ? [0.243, 0.66]
      : character === "urho" ? [0.214, 0.58]
      : skirt ? [0.219, 0.71] : [0.198, 0.565];
    this.twoBone(ORIGIN, new THREE.Vector3(0.09, -0.184, depth), new THREE.Vector3(-0.65, -1, -0.42), shoulder, elbow);
    const palm = rot(0, turnPalm).multiply(elbow).premultiply(chest);
    shoulder.premultiply(chest).slerp(rot(-1.41, 0.1, -0.66), limp);
    elbow.premultiply(chest).slerp(rot(-1.78, 0.1, -0.66), limp);
    put("upper_arm_R", shoulder);
    put("forearm_R", elbow);
    put("hand_R", palm.slerp(rot(-1.78, 0.1, -0.66), limp));
    const support = lerp((skirt ? 0.95 : 0.86) * sit, -1.2 - 0.19 * limp, lie);
    // Tukikäsi liukuu sivulle ennen kuin selkä laskeutuu maahan.
    const sweep = Math.sin(Math.PI * lie);
    const reach = 0.33 + 0.42 * lie + sweep * (1.46 - 0.73 * sweep - 0.31 * lie);
    put("upper_arm_L", rot(support, 0, reach));
    put("forearm_L", rot(support - 0.18, 0, reach));
    put("hand_L", rot(support - 0.18 + 0.72 * sit * (1 - lie), 0, reach));

    // Nilkat pysyvät alustalla. Kantapäät liukuvat eteen vasta viimeisessä vaiheessa.
    const [upper, lower] = this.legDir;
    const a = this.legLen[0] * Math.hypot(upper.y, upper.z);
    const b = this.legLen[1] * Math.hypot(lower.y, lower.z);
    const height = lerp(this.hipsBase.y, 0.151, sit);
    const back = 0.35 * sit;
    this.rig.position.lerp(vTmp.set(0, height - this.hipsBase.y, -back), weight);
    for (const side of ["L", "R"] as const) {
      const left = side === "L";
      const stretch = lerp(left || skirt ? 0.97 : 0.90, 0.99, lie);
      const z = lerp(back, (a + b) * stretch, smoothstep(sit, 0.45, 1));
      // Kantapää tarvitsee enemmän tilaa juuri ennen kuin jalkaterä nousee pystyyn.
      const heel = skirt ? 0 : (left ? 0.006 : 0.011) * (1 - lie) * smoothstep(sit, 0.61, 0.84);
      const y = height + this.hipJoint.y * Math.cos(hips) - this.footRestY + 0.012 * smoothstep(sit, 0.75, 1) - heel;
      const d = clamp(Math.hypot(y, z), 0.1, a + b - 0.001);
      const thigh = -Math.atan2(z, y) - Math.acos((a * a + d * d - b * b) / (2 * a * d));
      const shin = thigh + Math.PI - Math.acos((a * a + b * b - d * d) / (2 * a * b));
      const turn = (left ? 1 : -1) * (skirt ? 0.03 : 0.13) * sit;
      put(`thigh_${side}`, rot(thigh + Math.atan2(upper.z, -upper.y), turn));
      put(`shin_${side}`, rot(shin + Math.atan2(lower.z, -lower.y), turn));
      put(`foot_${side}`, rot(Math.min(0, shin * 0.92), turn * 2, turn * (1 + limp)));
    }
    eul.order = "XYZ";
  }

  /** Liu'uttaa asentoa kohti kohdeasentoa. rate = kuinka nopeasti (1/s). */
  animate(target: Pose, rate: number, dt: number, moveSpeed: number, sneaking = false) {
    let k = 1 - Math.exp(-rate * dt);
    if (this.fall > 0) target = this.fallen.pose;
    else if ((!this.meleeReady || this.atPost) && target === POSES.guard) target = POSES.rest;
    else if (!this.shieldReady && target === POSES.guard && this.look.loadout === "spear") target = POSES.restSpear;
    // Keihäsmiehen eleet tehdään vasemmalla kädellä keihäs oikeassa kädessä kantoasennossa.
    const gesture = isGesturePose(target);
    const spearHeld = this.meleeReady && this.look.loadout === "spear";
    const spearTarget = spearHeld && gesture ? POSES.restSpear : target;
    const gestureArm = !gesture ? null : this.bowMode ? BOW_GESTURE_ARM : this.meleeReady && !spearHeld ? SWORD_GESTURE_ARM : null;
    // Kilpikäsi: kilpi pysyy vartalon edessä ja nousee torjunnassa eteen, ei pään päälle.
    const over = this.hasShield && this.shieldReady
      ? (BLOCK_POSES.has(target) ? (this.leaf ? LEAF_SHIELD_BLOCK : SHIELD_BLOCK) : this.leaf ? LEAF_SHIELD.get(target) ?? null : SHIELD_ARM.has(target) ? SHIELD_GUARD : null)
      : spearHeld ? SPEAR.get(target) ?? null
        : this.leaf ? LEAF_BODY.get(target) ?? null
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
    this.shieldHang += ((SHIELD_FRONT.has(target) ? 0 : this.leaf && SHIELD_ARM.has(target) ? LEAF_HANG : 1) - this.shieldHang) * kHang;
    // Laskeva lantio vie kilpeä alaspäin: käsi nousee sen verran nopeammin, että suoja on valmis entisessä ajassa.
    const kLift = 1 - Math.pow(1 - k, SHIELD_BRACE.lift);
    if (this.swordGrip) {
      // Valmiudessa ja ylälyönnissä särmä on eteenpäin. Sivalluksessa +X on jo lyönnin suunta.
      // Radalla kulkeva sivallus kääntää särmän kädestä (strikeArm), joten ote pysyy samana.
      const goal = (target === POSES.slashWindup || target === POSES.slashStrike) && !this.strike.track ? 0 : -Math.PI / 2;
      this.swordRoll += (goal - this.swordRoll) * k;
    }
    if (this.axeRoll) {
      // Ylälyönnissä miekan kehys liikkuu lappeen suuntaan; kirves kääntyy ranteesta neljänneskierroksen,
      // jotta terä (+x) johtaa. Sivalluksessa terä johtaa jo valmiiksi (mitattu pelissä 2026-11-26).
      const goal = this.fall > 0 ? 0 : this.strike.track ? -Math.PI / 2 : AXE_ROLL.get(target) ?? 0;
      this.axeRollAngle += (goal - this.axeRollAngle) * (1 - Math.exp(-14 * dt));
      this.axeRoll.rotation.z = this.axeRollAngle;
    }
    const strideWas = this.pose.stride;
    const strike = this.strike, key = strike.track && strike.stage !== "recovery" ? strike.track[strike.stage === "windup" ? "windup" : "hit"] : null;
    this.beginStrikeStage(dt);
    // Rauhan lepoasennossa kädet ovat vapaat ja heiluvat; eleet ja taisteluasennot hallitsevat käsiä itse.
    this.relax += ((target === POSES.rest || target === POSES.restSpear ? 1 : 0) - this.relax) * k;
    this.sideW += ((this.sidestep ? 1 : 0) - this.sideW) * (1 - Math.exp(-25 * dt));
    this.sneakBlend += ((sneaking ? 1 : 0) - this.sneakBlend) * k;
    this.lowSneak += ((sneaking && (this.bowMode || (!this.meleeReady && target !== POSES.restSpear)) ? 1 : 0) - this.lowSneak) * k;
    // Kämmenet: rauhassa ja eleissä sormet ovat rennosti auki, taistelussa ase- ja kilpikäsi puristaa nyrkkiin.
    const freeHands = target === POSES.rest || target === POSES.restSpear || gesture;
    const openAmt = gesture ? 0.9 : 0.7;
    const goalR = this.bowMode ? 0.12 : freeHands && !this.meleeReady ? openAmt : 0;
    const goalL = this.bowMode ? 0 : freeHands ? openAmt : this.look.loadout === "sword" ? 0.35 : 0;
    const kh = 1 - Math.exp(-9 * dt);
    this.handOpen.R += (goalR - this.handOpen.R) * kh;
    this.handOpen.L += (goalL - this.handOpen.L) * kh;
    // Kirveellä on oma valmiusasento (AXE_ARM): käsi koukussa lähempänä vartaloa, ei miekan ojennusta.
    const shielded = this.hasShield && this.shieldReady, swing = strike.swinging ? strike.track!.swing! : null;
    const aimAt = (key: StrikeKey) => ({ spineYaw: key.yaw * (shielded && key !== strike.track!.windup ? strike.track!.shieldTurn : 1), spinePitch: key.pitch, crouch: key.crouch, ...key.free });
    const aim = key && aimAt(key), swept = swing && { hit: aimAt(strike.track!.hit), end: aimAt(swing.through) };
    const axeArm = this.axeRoll ? AXE_ARM.get(target) : undefined;
    for (const key of KEYS) {
      let goal = axeArm && key in axeArm ? axeArm[key]!
        : over && key in over ? over[key as keyof typeof over]!
          : gestureArm?.[key] ?? target[key];
      if (strike.track) {
        // Iskussa asento seuraa rataa iskun kellosta. Miekkakäsi kulkee radalla itse (strikeArm), ja sen
        // kulmat odottavat jo valmiusasennossa palautusta varten.
        const part = STRIKE_GROUP[key];
        if (part === "hand") goal = (this.axeRoll && AXE_ARM.get(POSES.guard)?.[key]) ?? POSES.guard[key];
        else if (aim && key in aim && !(part === "free" && shielded)) goal = aim[key as keyof typeof aim]!;
        let from = this.strikeFrom.pose[key], e = strike.ease(part);
        if (swept && key in swept.hit && !(part === "free" && shielded)) {
          // Pyyhkäisy vie nivelen osuman läpi saattoon; palautus lähtee siitä, missä pyyhkäisy on.
          const name = key as keyof typeof swept.hit;
          from = swingThrough(strike.sweep, swing!.at[part], from, swept.hit[name], swept.end[name]);
          if (strike.stage === "release") e = 0;
        }
        this.pose[key] = from + (goal - from) * e;
        continue;
      }
      // Keskeytyneestä iskusta vapaa käsi palaa muutaman ruudun aikana eikä heti täydellä vauhdilla.
      const free = this.strikeHold > 0 && !shielded && STRIKE_GROUP[key] === "free" ? THREE.MathUtils.lerp(1, 0.12, THREE.MathUtils.smoothstep(this.strikeHold, 0.35, 0.9)) : 1;
      this.pose[key] += (goal - this.pose[key]) * (shieldUp && (key === "lShX" || key === "lEl") ? kLift : k) * free;
    }
    if (dt > 1e-6) this.strideVel += ((this.pose.stride - strideWas) / dt - this.strideVel) * (1 - Math.exp(-30 * dt));
    if (this.leaf) this.updateLeaf(target, k);
    if (this.look.loadout === "spear") {
      const st = (this.look.traveller && STAFF_HOLD.get(spearTarget)) || (this.look.character === "isanta" && ELDER_HOLD.get(spearTarget)) || SPEAR_HOLD.get(spearTarget);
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
    const moved = new THREE.Vector2(pos.x - (this.lastPos?.x ?? pos.x), pos.z - (this.lastPos?.z ?? pos.z));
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
    // Askelluksesta juoksuun lähdettäessä askel seuraa vartaloa tiiviisti, jotta maassa oleva jalka ei liu'u.
    const kv = 1 - Math.exp(-(!this.stepping && this.own.L + this.own.R > 0 && this.fall === 0 ? 40 : 10) * dt);
    this.vel.x += (vx - this.vel.x) * kv;
    this.vel.y += (vz - this.vel.y) * kv;
    const speed = this.vel.length();
    if (speed > 0.05) this.stepDir.copy(this.vel).divideScalar(speed);
    const stepLen = Math.min(G.stepMax, G.stepBase + G.stepPerSpeed * speed) * (1 - (1 - G.sideStep) * Math.abs(this.stepDir.x));
    this.stepLen = stepLen * (THREE.MathUtils.lerp(1, SNEAK_GAIT.stepScale, this.sneakBlend)
      + (LOW_SNEAK.stepScale - SNEAK_GAIT.stepScale) * this.lowSneak);
    // Sykli etenee niin, että maassa olon aikana vartalo kulkee täsmälleen askelsyklin pituuden.
    const duty = THREE.MathUtils.lerp(G.duty, G.dutyRun, THREE.MathUtils.smoothstep(speed, G.walkSpeed, G.runSpeed));
    this.duty = THREE.MathUtils.lerp(duty, SNEAK_GAIT.duty, this.sneakBlend)
      + (LOW_SNEAK.duty - SNEAK_GAIT.duty) * this.lowSneak;
    this.updateCombatStep(target, rate, k, dt, moveSpeed, sneaking, moved, vx, vz);
    const previousWalkPhase = this.walkPhase;
    this.walkPhase = (this.walkPhase + dt * this.duty * speed / this.stepLen) % 1;
    this.idleT += dt;
    this.projectileFlinch.age = Math.min(PROJECTILE_FLINCH_TIME, this.projectileFlinch.age + dt);
    // Kaatuminen: kiihtyy kuin painovoimassa ja päättyy makuulle selälleen tai vatsalleen.
    const tip = this.mercy && this.fall > 0
      ? THREE.MathUtils.lerp(this.fall ** 2, THREE.MathUtils.smoothstep(this.fall, 0, 1),
        mercyPhase(this.mercy.time, this.mercy.release).fold)
      : this.fall * this.fall;
    this.body.rotation.x = (this.fallen.prone ? 1 : -1) * tip * (Math.PI / 2);
    this.body.rotation.y = this.fallen.bodyYaw * this.fall;
    this.body.position.y = tip * this.fallen.lift;
    this.apply();
    if (this.mercy) this.applyMercy(this.mercy);
    if (this.wound || this.woundTime > 0) this.applyWound(dt);
    const cs = this.combatStep;
    const landed = this.sidestep || this.fall > 0 || speed <= G.startSpeed ? null
      : this.stepping ? (cs.front.landed ? this.frontSide : cs.rear.landed ? this.rearSide : null)
        : landedFoot(previousWalkPhase, this.walkPhase);
    const foot = landed ? this.bones.get(landed === "L" ? "foot_L" : "foot_R")?.bone : undefined;
    if (foot) wetFootfall(foot, speed);
  }

  /** Iskun vaihe pelin kellosta joka ruutu; null = ei rataa (muut iskut ja aseet käyttävät POSES-asentoja). */
  setStrike(kind: StrikeStyle | "bash" | null, stage: StrikeStage = "windup", time = 0, timing?: AttackTiming, extraRecovery = 0) {
    const sword = !!this.swordGrip && this.look.loadout !== "spear" && !this.look.axe && !this.look.dagger && !this.look.traveller
      && this.meleeReady && !this.bowMode;
    // Kirves sivaltaa samaa rataa, muttei pistä.
    const axe = !!this.axeRoll && !this.look.traveller && this.meleeReady && !this.bowMode;
    this.strike.set(this.leaf ? (kind === "thrust" && this.meleeReady && !this.bowMode ? LEAF_TRACK : null) : sword && kind === "thrust" ? THRUST_TRACK : (sword || axe) && kind === "slash" ? SLASH_TRACK : null, stage, time, timing, COMBAT.strikePoint, extraRecovery);
  }

  /** Pitkän syöksyn takajalka: kuinka paljon lantion pitää jäädä jälkeen, jotta paikallaan pysyvä päkiä ylettyy maahan. */
  private trackTrail(crouch: number) {
    const dt = this.stepDt;
    if (dt <= 0) return;
    let goal = 0;
    if (this.trailHold > 0.001 && this.stepping) {
      const [l1, l2] = this.legLen, f = this.combatStep.rear, root = this.root, yaw = root.rotation.y, turn = f.yaw - yaw;
      const at = toLocal(f.x, f.z, root.position.x, root.position.z, yaw);
      const roll = footRoll(Math.min(STRIKE_TIPTOE, this.solePitch[this.rearSide] + STRIKE_SOLE * dt), this.footRestY);
      const flat = l1 * Math.cos(crouch * 1.2) + l2 * Math.cos(crouch * 0.8) - COMBAT_STANCE.flex;
      const up = flat - roll.y - this.hipDrop - Math.max(0, this.hipVel) * dt;
      const j = vTmp.copy(this.hipJoint).setX(this.hipJoint.x * (this.rearSide === "L" ? 1 : -1)).applyAxisAngle(Y_AXIS, this.leadHips);
      const x = at.x + roll.z * Math.sin(turn) - j.x - this.hipsBase.x, z = j.z + this.hipsBase.z + this.strikeBody.shift - at.z - roll.z * Math.cos(turn);
      const reach = (l1 + l2) * 0.985;
      const beyond = Math.max(0, z - Math.sqrt(Math.max(0.01, reach * reach - up * up - x * x)) - STRIKE_SLACK);
      // Pieni vajaus kuuluu kantapään nousuun; suurempi korjataan lähes kokonaan.
      goal = this.trailHold * beyond * (1 + STRIKE_SLACK / (beyond + 0.02));
    }
    this.strikeTrail += (goal - this.strikeTrail) * (1 - Math.exp(-90 * dt));
    // Katse nousee vaakaan parissa ruudussa ja palaa valmiuteen vasta iskun palautuksen mukana.
    const up = THREE.MathUtils.clamp((this.strikeTrail - STRIKE_FAR) / 0.02, 0, 1);
    this.strikeGaze = up > this.strikeGaze ? Math.min(up, this.strikeGaze + dt / 0.06) : Math.max(up, this.strikeGaze - dt / 0.45);
  }

  /** Vaihe vaihtui: rata lähtee nykyisestä asennosta. Radan loputtua lantio ja käsi palaavat pehmeästi. */
  private beginStrikeStage(dt: number) {
    const s = this.strike, from = this.strikeFrom, arm = this.swordArm, body = this.strikeBody;
    // Lähtöasento talteen myös pysäytetyssä ruudussa: isku voi alkaa osumapysäytyksen aikana.
    if (s.track ? s.entered : this.onTrack) {
      Object.assign(from.pose, this.pose);
      from.turn = this.leadTurn; from.hips = this.leadHips;
      copyHold(this.leafFrom, this.leafHold);
      from.wrist.copy(arm.wrist); from.q.copy(arm.q); from.pole.copy(arm.pole); from.roll = arm.roll; from.edge = arm.edge;
      Object.assign(this.strikeBodyFrom, body);
      s.entered = false;
    }
    this.onTrack = !!s.track;
    if (s.track) {
      this.strikeHold = 1;
      const e = s.ease("legs"), was = this.strikeBodyFrom, key = s.stage === "windup" ? s.track.windup : s.stage === "release" ? s.track.hit : null;
      const size = (this.legLen[0] + this.legLen[1]) / 0.84;
      let { shift, heel } = was, el = e;
      if (s.swinging) {
        const { at, through } = s.track.swing!, hit = s.track.hit;
        shift = swingThrough(s.sweep, at.legs, shift, hit.shift * size, through.shift * size);
        heel = swingThrough(s.sweep, at.legs, heel, hit.heel, through.heel);
        if (key) el = 0;
      }
      body.shift = shift + ((key?.shift ?? 0) * size - shift) * el;
      body.heel = heel + ((key?.heel ?? 0) - heel) * el;
      body.gaze = was.gaze + ((key ? 1 : 0) - was.gaze) * s.ease("torso");
    } else {
      this.strikeHold = Math.max(0, this.strikeHold - dt / STRIKE_FADE);
      const k = Math.exp(-14 * dt);
      body.shift *= k; body.heel *= k; body.gaze *= k;
    }
  }

  /** Etäisyys lähimpään vastustajaan (m): lähellä myös täysi vauhti kuljetaan taisteluaskelin. */
  setFoeDistance(distance: number) {
    this.foeNear = distance < (this.foeNear ? COMBAT_STANCE.foeOut : COMBAT_STANCE.foeIn);
  }

  /** Taisteluaskellus päälle tai pois ja jalat eteenpäin. Vain miekka- ja kirvesvalmiudessa ja sen iskuissa. */
  private updateCombatStep(target: Pose, rate: number, k: number, dt: number, moveSpeed: number, sneaking: boolean, moved: THREE.Vector2, vx: number, vz: number) {
    // Pysäytetty aika (tauko) piirtää saman ruudun uudelleen: jalkojen tila ei saa muuttua.
    if (dt < 1e-6) return;
    const C = COMBAT_STANCE, step = this.combatStep;
    this.slowPace = moveSpeed < (this.slowPace ? C.slowOut : C.slowIn);
    const stance = this.look.loadout !== "spear" && !this.look.traveller && !this.look.unarmed && this.meleeReady && !this.bowMode
      && this.fall === 0 && !sneaking && (this.sidestep ? this.stepping : this.foeNear || this.slowPace) ? (this.leaf ? LEAF_STANCE : LEAD_STANCE).get(target) : undefined;
    const shield = this.hasShield && this.shieldReady;
    const ks = 1 - Math.exp(-11 * dt);
    this.lead += ((stance ? 1 : 0) - this.lead) * ks;
    // Iskussa rintakehä ehtii alkuperäiseen kiertoonsa samassa tahdissa kuin muu asento, joten ulottuvuus säilyy.
    this.leadTurn += ((stance ? stance.turn * (shield ? C.shieldTurn : 1) : 0) - this.leadTurn) * (stance ? k : ks);
    this.leadHips += ((stance ? stance.hips * (shield ? C.shieldTurn : 1) : 0) - this.leadHips) * (stance ? k : ks);
    const strike = this.strike, strikeKey = strike.track && strike.stage !== "recovery" ? strike.track[strike.stage === "windup" ? "windup" : "hit"] : null;
    if (strike.track) {
      const from = this.strikeFrom, e = strike.ease("torso"), turnGoal = strikeKey ? 0 : stance ? stance.turn * (shield ? C.shieldTurn : 1) : 0;
      const hipsGoal = strikeKey ? strikeKey.hips * (shield ? C.shieldTurn : 1) : stance ? stance.hips * (shield ? C.shieldTurn : 1) : 0;
      let turn = from.turn, hips = from.hips, et = e, eh = strike.ease("legs");
      if (strike.swinging) {
        const { at, through } = strike.track.swing!, part = shield ? C.shieldTurn : 1;
        turn = swingThrough(strike.sweep, at.torso, turn, 0, 0);
        hips = swingThrough(strike.sweep, at.legs, hips, strike.track.hit.hips * part, through.hips * part);
        if (strikeKey) et = eh = 0;
      }
      this.leadTurn = turn + (turnGoal - turn) * et;
      this.leadHips = hips + (hipsGoal - hips) * eh;
    }
    this.freeTuck += ((stance === LEAD_GUARD && this.look.loadout === "sword" && !this.leaf ? 1 : 0) - this.freeTuck) * k;
    const clear = stance && shield && !this.leaf && !SHIELD_FRONT.has(target) ? STRIKE_POSES.has(target) ? C.shieldClear.strike : C.shieldClear.guard : null;
    this.shieldClear.x += ((clear?.x ?? 0) - this.shieldClear.x) * k;
    this.shieldClear.z += ((clear?.z ?? 0) - this.shieldClear.z) * k;
    this.stepDt = dt;
    this.hipLead = stance ? 1 : this.hipLead * (1 - ks);
    this.lunging = STRIKE_POSES.has(target);
    const jumped = moved.length() > 1;
    if (!stance) {
      if (this.stepping && this.fall === 0 && !jumped) this.startHandoff(moveSpeed);
      this.stepping = false;
      if (jumped || this.fall > 0) for (const side of ["L", "R"] as const) this.own[side] = jumped ? 0 : this.own[side] * (1 - ks);
      else this.handoff(dt, moveSpeed);
      return;
    }
    const pos = this.root.position, yaw = this.root.rotation.y;
    const size = (this.legLen[0] + this.legLen[1]) / 0.84 * (this.braceK < 1 ? C.oldClothes : this.look.character === "pohja" ? C.pohjaClothes : 1);
    const feet = strikeKey ? strike.track!.feet[strike.stage === "windup" ? "windup" : "hit"] : stance;
    const rearX = this.rearSide === "L" ? this.leftX : -this.leftX;
    const front: StepHome = { x: -rearX * C.width, z: feet.front * size, yaw: -rearX * C.frontToe };
    const rear: StepHome = { x: rearX * C.width, z: feet.rear * size, yaw: rearX * (shield && !this.leaf ? C.shieldToe : C.rearToe) };
    if (!this.stepping || jumped) {
      // Malli voi vielä latautua, jolloin nilkkojen paikkaa ei tiedetä.
      if (!this.rig || jumped || !this.ankles.L.x && !this.ankles.L.z) step.reset(pos.x, pos.z, yaw, front, rear);
      else for (const [f, a] of [[step.front, this.ankles[this.frontSide]], [step.rear, this.ankles[this.rearSide]]] as const) {
        f.plant(a.x, a.z, yaw);
        f.height = a.up;
        if (a.up > 0.03) f.lift(0.2);
      }
      step.moving = false;
      this.solePitch.L = this.solePitch.R = this.soleWas.L = this.soleWas.R = 0;
      this.stepping = !!this.rig;
      this.own.L = this.own.R = 1;
      this.stepVel.copy(this.vel);
    }
    const lunge = STRIKE_POSES.has(target) ? THREE.MathUtils.clamp(3.2 / rate, 0.1, 0.18) : 0;
    const v = this.stepVel;
    if (moveSpeed > 0) v.lerp(vTmp2.set(vx, vz), 1 - Math.exp(-25 * dt));
    else v.set(0, 0);
    // Syöksyssä vartalo liikkuu ilman askellusta (moveSpeed 0): etujalka ennakoi matkan suoraan siirtymästä.
    const push = lunge && dt > 1e-6 ? toLocal(pos.x + moved.x / dt, pos.z + moved.y / dt, pos.x, pos.z, yaw) : null;
    if (this.sidestep) {
      // Väistö alkaa samoilta jaloilta: johtava jalka astuu ensin, toinen perässä, ja vartalo kulkee välissä.
      const ss = this.sidestep, left = 1 - sidestepPose(ss.u).body;
      step.dodge(dt, pos.x, pos.z, yaw, ss.x * left, ss.z * left, front, rear, ss.leadLeft === (this.frontSide === "L"), ss.u / SIDESTEP.leadEnd, (ss.u - SIDESTEP.trailStart) / (1 - SIDESTEP.trailStart),
        (this.legLen[0] + this.legLen[1]) * C.dodgeHold, Math.abs(this.hipJoint.x));
    } else step.update(dt, pos.x, pos.z, yaw, push?.x ?? v.x, push?.z ?? v.y, front, rear, strikeKey && lunge ? lunge * STRIKE_LAND : lunge,
      strikeKey ? strike.track!.rearReach * (this.legLen[0] + this.legLen[1]) : 0);
    this.trailHold = strikeKey && lunge ? 1 : strike.track ? this.trailHold : this.trailHold * Math.exp(-10 * dt);
    // Etujalka laskeutuu kantapää edellä ja takajalka irtoaa ja laskeutuu päkiän kautta; peruuttaessa päinvastoin.
    const ahead = step.moving ? v.y / Math.max(0.3, v.length()) : lunge ? 0.6 : 0.25;
    const sole = (side: "L" | "R", f: StepFoot, land: number) => {
      let goal: number;
      if (f.swing === null) {
        const behind = -toLocal(f.x, f.z, pos.x, pos.z, yaw).z;
        goal = C.heelRaise * THREE.MathUtils.smoothstep(behind, C.heelFrom, C.heelTo);
        if (side === this.rearSide) goal = Math.max(goal, this.strikeBody.heel);
        // Peruuttaessa eteen jäävä jalka irtoaa varpaat edellä kantapään varassa.
        if (step.moving && ahead < 0) goal += C.heelStrike * ahead * THREE.MathUtils.smoothstep(-behind, C.heelFrom, C.heelTo);
      } else if (f.drag) goal = this.strikeBody.heel;
      else goal = f.swing < 0.35 ? 0.3 * Math.abs(ahead) : land;
      this.solePitch[side] += (goal - this.solePitch[side]) * (1 - Math.exp(-(f.swing === null ? 16 : 20) * dt));
    };
    sole(this.frontSide, step.front, ahead > 0 ? -C.heelStrike * ahead : -0.2 * ahead);
    sole(this.rearSide, step.rear, ahead > 0 ? 0.14 * ahead : -0.3 * ahead);
  }

  /** Askellus vaihtuu juoksuun: maassa oleva jalka määrää juoksun vaiheen, ja toinen jalka lähtee heti askeleeseen. */
  private startHandoff(moveSpeed: number) {
    const { front, rear } = this.combatStep, pos = this.root.position, yaw = this.root.rotation.y;
    const along = (f: StepFoot) => { const at = toLocal(f.x, f.z, pos.x, pos.z, yaw); return at.x * this.stepDir.x + at.z * this.stepDir.y; };
    const down = [front, rear].filter((f) => f.swing === null);
    this.fading[this.rearSide] = rear.swing !== null; this.fading[this.frontSide] = front.swing !== null;
    const hold = down.length === 1 ? down[0] : along(front) >= along(rear) ? front : rear;
    const next = hold === front ? rear : front;
    const t = gaitAt(Math.max(moveSpeed, 0.5));
    const ph = t.duty * THREE.MathUtils.clamp(0.5 - along(hold) / t.stepLen, 0, 1);
    this.walkPhase = (ph + ((hold === rear) === (this.rearSide === "L") ? 0 : 0.5)) % 1;
    const left = THREE.MathUtils.clamp((0.5 - ph) * t.stepLen / (t.duty * Math.max(moveSpeed, 0.5)), 0.12, 0.26);
    if (next.swing === null) next.lift(left); else next.redirect(Math.min(left, 0.2));
  }

  /** Jalat siirtyvät yksi kerrallaan askellukselta tavalliselle askeleelle. Maassa oleva jalka ei liu'u. */
  private handoff(dt: number, moveSpeed: number) {
    const step = this.combatStep, pos = this.root.position, yaw = this.root.rotation.y;
    step.moving = false;
    for (const side of ["L", "R"] as const) {
      const f = side === this.frontSide ? step.front : step.rear, other = side === "R" ? "L" : "R";
      if (this.own[side] <= 0) continue;
      if (this.fading[side]) {
        if (f.swing !== null) {
          // Vain korkeus etenee: swingTo vetäisi jalan takaisin askeleen lähtöpaikkaan.
          const { x, z } = f;
          f.swingTo(Math.min(1, f.swing + dt / f.duration), x, z, f.yaw);
          f.x = x; f.z = z;
        }
        this.own[side] = Math.max(0, this.own[side] - COMBAT_STANCE.ownFade * dt);
        continue;
      }
      if (f.swing === null) {
        const ph = (this.walkPhase + (side === "L" ? 0 : 0.5)) % 1, at = toLocal(f.x, f.z, pos.x, pos.z, yaw);
        if (moveSpeed > 0.2 ? ph >= this.duty || Math.hypot(at.x, at.z) > 0.55 : this.own[other] <= 0) f.lift(0.2);
        else continue;
      }
      // Paikka sulautuu juoksun jalkaan (own); maailmassa jalka pysyy lähtöpaikassaan.
      f.swingTo(Math.min(1, f.swing! + dt / f.duration), f.x, f.z, f.yaw);
      this.own[side] = f.swing === null ? 0 : Math.min(this.own[side], 1 - THREE.MathUtils.smoothstep(f.swing, 0, 0.8));
    }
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
/**
 * Taisteluasennon jalat ja kierto (viite: "sword at ready forwards", 2026-12-24). Oikea jalka edessä, vasen takana
 * varpaat ulospäin. Mitat metreinä ja radiaaneina jalan pituudelle 0,84 m.
 */
export const COMBAT_STANCE = {
  width: 0.18, frontToe: 0.06, rearToe: 0.75, knee: 0.75,
  /** Vapaa vasen käsi vyön edessä kilvettömässä valmiudessa (rad). */
  freeArm: { shX: 0.05, shZ: 0.42, el: -1.2, turn: 0.55 },
  /** Polvien pysyvä jousto, jalan nosto ja lantion suurin lasku leveässä haarassa. */
  flex: 0.035, lift: 0.055, liftPerSpeed: 0.01, maxDrop: 0.2, dodgeDrop: 0.09,
  /** Lantion jousi (1/s) ja suurin pystynopeus (m/s), vauhdin tasaisen laskun osuus leveimmän haaran tarpeesta,
   *  kantapään nousun apu (m) sekä suurin nousu päkiälle ja kantapään varaan (rad). */
  hipRate: 16, hipSpeed: 0.5, cruise: 0.8, heelHelp: 0.05, tiptoe: 0.95, heelRoll: 0.6,
  /** Väistössä lantion suurin laskunopeus (m/s), pienempi nousu päkiälle, ja jalka irtoaa, kun se on näin kaukana lonkastaan (osuus jalan pituudesta). */
  dodgeSink: 0.74, dodgeTiptoe: 0.42, dodgeHold: 0.56,
  /** Jalkaterän suurin kääntymisnopeus (rad/s). */
  soleSpeed: 7,
  /** Etujalan kantapääaskel ja takajalan kantapään nousu, kun jalka jää vartalosta näin kauas taakse. */
  heelStrike: 0.4, heelRaise: 0.75, heelFrom: 0.3, heelTo: 0.56,
  /** Vanhojen vaatteiden ja Pohjan nutun lyhyt helma ei peitä leveää haaraa: haara on kapeampi. */
  oldClothes: 0.92, pohjaClothes: 0.88,
  /** Kilven kanssa kierto on pienempi, ja takajalka ja kilpikäsi väistävät toisiaan (jalkaterä ja polvi, rad). */
  shieldTurn: 0.6, shieldToe: 0.45, shieldKnee: 0.1,
  shieldClear: { guard: { x: 0.08, z: 0.12 }, strike: { x: 0, z: 0.25 } },
  /** Täydessä vauhdissa taisteluaskel vain vastustajan lähellä (m), hitaammin (m/s) aina. */
  foeIn: 5, foeOut: 6, slowIn: 1.8, slowOut: 2.1,
  /** Ilmassa olleen jalan luovutus juoksulle (1/s) ja sen kohoama (m). */
  ownFade: 5.8, fadeLift: 0.05,
};
/** Leveän vartalon vapaa käsi: kyynärpää ulompana, jotta kämmen jää vatsan eteen eikä uppoa siihen. */
const FREE_ARM_WIDE: Record<string, typeof COMBAT_STANCE.freeArm | undefined> = {
  tanakka: { shX: -0.15, shZ: 0.66, el: -1.35, turn: 0.2 }, urho: { shX: 0.05, shZ: 0.66, el: -1.35, turn: 0.3 }, pohja: { shX: 0.05, shZ: 0.58, el: -1.3, turn: 0.35 },
};
interface LeadStance { front: number; rear: number; turn: number; hips: number }
const LEAD_GUARD: LeadStance = { front: 0.31, rear: -0.29, turn: 0.85, hips: 0.6 };
const LEAD_BLOCK: LeadStance = { ...LEAD_GUARD, turn: 0, hips: 0.25 };
const LEAD_WINDUP: LeadStance = { ...LEAD_GUARD, turn: 0, hips: 0 };
/** Nostossa jalat pysyvät, iskussa oikea jalka astuu syöksyyn ja vasen seuraa. Ylävartalo on POSES-asento sellaisenaan. */
const LEAD_STANCE = new Map<Pose, LeadStance>([
  [POSES.guard, LEAD_GUARD],
  [POSES.windup, LEAD_WINDUP], [POSES.heavyWindup, LEAD_WINDUP], [POSES.slashWindup, LEAD_WINDUP],
  [POSES.thrustWindup, LEAD_WINDUP], [POSES.bashWindup, LEAD_WINDUP],
  [POSES.strike, { front: 0.42, rear: -0.3, turn: 0, hips: 0.35 }],
  [POSES.heavyStrike, { front: 0.46, rear: -0.32, turn: 0, hips: 0.3 }],
  [POSES.slashStrike, { front: 0.48, rear: -0.34, turn: 0, hips: 0.45 }],
  [POSES.thrustStrike, { front: 0.52, rear: -0.34, turn: 0, hips: 0.4 }],
  [POSES.bashStrike, { front: 0.44, rear: -0.32, turn: 0, hips: 0 }],
  [POSES.block, LEAD_BLOCK], [POSES.blockSide, LEAD_BLOCK], [POSES.blockThrust, LEAD_BLOCK],
  [POSES.stagger, { ...LEAD_GUARD, turn: 0, hips: 0.1 }],
]);
/** Radalla kulkevan iskun (strikeMotion.ts) nivelryhmät, käden paluu keskeytyksestä (s), etujalan laskeutuminen
 *  osuutena syöksystä ja ponnistavan jalkaterän kääntymisnopeus (rad/s). */
const STRIKE_GROUP: Record<keyof Pose, StrikeGroup> = {
  spineYaw: "torso", spinePitch: "torso", headPitch: "torso", crouch: "legs", stride: "legs",
  rShX: "hand", rShZ: "hand", rEl: "hand", rHandX: "hand", rHandY: "hand", lShX: "free", lShZ: "free", lEl: "free",
};
const STRIKE_FADE = 0.18, STRIKE_LAND = 0.8, STRIKE_SOLE = 18;
/** Syvässä syöksyssä lantio laskee enintään näin paljon (m) ja takajalka nousee päkiälle näin pystyyn (rad), jotta päkiä pysyy maassa. */
const STRIKE_DROP = 0.24, STRIKE_TIPTOE = 1.12;
/** Nostossa lantion suurin laskunopeus (m/s): paino siirtyy taakse ilman, että etujalka irtoaa. */
const STRIKE_SINK = 0.9;
/** Matka (m), jonka takajalka saa jäädä vajaaksi ennen kuin lantio jää jälkeen, ja olkapäiden korkeus lantiosta (osuus jalan pituudesta). */
/** Lisälasku (m) syöksyyn, jossa takajalka jäisi kauas vajaaksi. */
const STRIKE_DEEP = 0.04;
const STRIKE_SLACK = 0.032, STRIKE_TORSO = 0.5, STRIKE_FAR = 0.02;
/** Suurin nousunopeus (m/s), kun väistö alkaa kesken syvän syöksyn. */
const STRIKE_RISE = 2;
/** Kilven kanssa saatto jää tämän verran (rad) lyhyemmäksi, jotta terä ei käy kilven reunassa. */
const SHIELD_SWEEP = 0.2;
const STRIKE_POSES = new Set<Pose>([POSES.strike, POSES.heavyStrike, POSES.slashStrike, POSES.thrustStrike, POSES.bashStrike]);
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
/** Vanhan isännän turkisliivi on paksu: kädet kulkevat ulompana ja kyynärpäät ulkona, eivät liivin sisällä. */
const ELDER_HOLD = new Map<Pose, SpearHoldDef>([
  [POSES.guard, { ...SPEAR_HOLD_GUARD, grip: [-0.29, 1.0, 0.1], yaw: 0.2, poleR: [-0.6, -1, -0.6], poleL: [0.7, -1, 0.1] }],
  [POSES.thrustWindup, { grip: [-0.33, 1.06, -0.2], yaw: 0.22, pitch: 0.3, front: 0.58, poleR: [-0.5, -1, -0.6], poleL: [0.9, -1, 0.1] }],
  [POSES.thrustStrike, { grip: [-0.21, 1.15, 0.36], yaw: 0.12, pitch: 0.1, front: 0.34, poleR: [-0.9, -0.5, -0.4], poleL: [0.5, -1, 0] }],
]);
/**
 * Lehtikeihään yläote. Valmiudessa vasen jalka ja hartia ovat edessä, ja keihäs on koholla pään vieressä kuten verrokissa
 * ("Kalevala 1h spear strike", 2027-01-02). `wrist` = otteen paikka oikeasta olkapäästä käsivarren pituuksina, `blade` = kärjen suunta.
 */
type LeafKey = Pick<StrikeKey, "wrist" | "blade" | "pole">;
const LEAF_GUARD: LeafKey = { wrist: [-0.34, 0.53, -0.04], blade: { yaw: 0.14, pitch: -0.16 }, pole: [-1, -0.45, -0.35] };
/** Kilven noustessa kärki nousee reunan yläpuolelle. */
const LEAF_OVER_SHIELD: LeafKey = { ...LEAF_GUARD, wrist: [-0.38, 0.56, -0.08], blade: { yaw: 0.1, pitch: 0.06 } };
const LEAF_HOLD = new Map<Pose, LeafKey>([
  [POSES.guard, LEAF_GUARD], [POSES.thrustWindup, LEAF_TRACK.windup], [POSES.thrustStrike, LEAF_TRACK.hit],
  [POSES.bashWindup, { ...LEAF_GUARD, blade: { yaw: 0.14, pitch: 0 } }], [POSES.bashStrike, LEAF_OVER_SHIELD],
  // Aseella torjunta: varsi pään yllä poikittain, tai kärki alaviistoon vartalon edessä.
  [POSES.block, { wrist: [0, 0.62, 0.5], blade: { yaw: 1.35, pitch: -0.12 }, pole: [-1, -0.5, 0.1] }],
  [POSES.blockSide, { wrist: [0.1, 0.4, 0.62], blade: { yaw: 1.0, pitch: -0.95 }, pole: [-1, -0.3, 0] }],
  [POSES.blockThrust, { wrist: [0.15, 0.25, 0.66], blade: { yaw: 0.9, pitch: -0.8 }, pole: [-1, -0.3, 0] }],
  [POSES.stagger, { wrist: [-0.55, 0.3, 0], blade: { yaw: 0.1, pitch: 0.1 }, pole: [-1, -0.6, -0.4] }],
  [POSES.rooted, { wrist: [-0.35, 0.6, 0.1], blade: { yaw: 0.1, pitch: -0.25 }, pole: [-1, -0.5, -0.2] }],
]);
function leafHold({ wrist, blade, pole }: LeafKey) {
  const c = Math.cos(blade.pitch);
  return {
    grip: new THREE.Vector3(...wrist), pole: new THREE.Vector3(...pole).normalize(),
    tip: new THREE.Vector3(Math.sin(blade.yaw) * c, Math.sin(blade.pitch), Math.cos(blade.yaw) * c),
  };
}
type LeafHold = ReturnType<typeof leafHold>;
/** Vartioasento: käsi vyötärön yläpuolella sivulla edessä. Perä on näin kaukana (m) mallin otteesta. */
const LEAF_POST = leafHold({ wrist: [-0.22, -0.42, 0.4], blade: { yaw: 0, pitch: Math.PI / 2 - 0.02 }, pole: [-0.6, -1, -0.5] });
const LEAF_BUTT = 0.705;
function copyHold(out: LeafHold, from: LeafHold) { out.grip.copy(from.grip); out.tip.copy(from.tip); out.pole.copy(from.pole); }
function mixHold(out: LeafHold, to: LeafHold, hand: number, blade: number) {
  out.grip.lerp(to.grip, hand); out.pole.lerp(to.pole, hand).normalize(); out.tip.lerp(to.tip, blade).normalize();
}
const LEAF_LEAD: LeadStance = { front: 0.3, rear: -0.3, turn: 0, hips: -0.55 };
const LEAF_STANCE = new Map<Pose, LeadStance>([
  [POSES.guard, LEAF_LEAD], [POSES.thrustWindup, LEAF_LEAD], [POSES.bashWindup, LEAF_LEAD],
  [POSES.thrustStrike, { front: 0.36, rear: -0.34, turn: 0, hips: 0.15 }],
  [POSES.bashStrike, { front: 0.44, rear: -0.32, turn: 0, hips: -0.6 }],
  [POSES.block, { ...LEAF_LEAD, hips: -0.4 }], [POSES.blockSide, { ...LEAF_LEAD, hips: -0.4 }], [POSES.blockThrust, { ...LEAF_LEAD, hips: -0.4 }],
  [POSES.stagger, { ...LEAF_LEAD, hips: -0.3 }],
]);
/** Kilpi on lehtikeihään kanssa aina vartalon edessä: osuus roikkuvasta asennosta (0 = suoraan edessä). */
const LEAF_HANG = 0.3;
const LEAF_TORSO: Partial<Pose> = { spineYaw: -0.6, spinePitch: 0.05 };
const LEAF_SHIELD = new Map<Pose, Partial<Pose>>([
  [POSES.guard, { ...LEAF_TORSO, lShX: -0.55, lShZ: 0.2, lEl: -0.95 }],
  [POSES.thrustWindup, { lShX: -0.58, lShZ: 0.25, lEl: -0.9 }],
  [POSES.thrustStrike, { lShX: -0.9, lShZ: -0.42, lEl: -1.05 }],
]);
const LEAF_SHIELD_BLOCK: Partial<Pose> = { ...SHIELD_BLOCK, spineYaw: -0.45, lShX: -0.95, lShZ: 0.12, lEl: -0.85 };
/** Ilman kilpeä vasen käsi suojaa edessä ja vastapainottaa piston. */
const LEAF_BODY = new Map<Pose, Partial<Pose>>([
  [POSES.guard, { ...LEAF_TORSO, lShX: -0.75, lShZ: 0.2, lEl: -1.0 }],
  [POSES.block, { ...LEAF_TORSO, lShX: 0.1, lShZ: 0.4, lEl: -1.5 }], [POSES.blockSide, { ...LEAF_TORSO, lShX: 0.1, lShZ: 0.4, lEl: -1.5 }],
  [POSES.blockThrust, { ...LEAF_TORSO, lShX: 0.1, lShZ: 0.4, lEl: -1.5 }],
]);

/** Keihässoturin näkyvät osat varustuksen mukaan. */
function spearmanParts(look: FighterLook): string[] {
  const { outfit = "tunika", hair = "pitka", beard = true } = look.spearman ?? {};
  return [`hius_${hair}`, ...(beard ? ["parta"] : []), ...(outfit === "panssari" ? ["pellava", "panssari"] : ["tunika"]),
    ...(look.gloves ? ["hanskat"] : []), ...(look.greaves ? ["saarisuojat"] : []), "kasi_L", "kasi_R", "nyrkki_L", "nyrkki_R"];
}
const SPEARMAN_TINT: Record<string, keyof NonNullable<SpearmanDress["tint"]>> = { K_hair: "hair", K_scalp: "hair", K_wool: "wool", K_linen: "linen", K_armour: "armour" };
const spearmanMaterials = new Map<string, THREE.MeshStandardMaterial>();
function dressSpearman(clone: THREE.Object3D, tint: SpearmanDress["tint"]) {
  if (!tint) return;
  clone.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const src = o.material as THREE.MeshStandardMaterial, colour = tint[SPEARMAN_TINT[src.name]];
    if (colour === undefined) return;
    const key = `${src.name}/${colour}`;
    let mat = spearmanMaterials.get(key);
    if (!mat) { mat = src.clone(); mat.color.setHex(colour); spearmanMaterials.set(key, mat); }
    o.material = mat;
  });
}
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
/** Lehtikeihään terä otteesta (m): alku ja kärki (assets/lehtikeihas.glb, ote painopisteessä). */
const LEAF_BLADE = [0.773, 1.035] as const;
/** Kävelysauvan liuku taistelussa (m): malli ulottuu otteesta 0,97 m alas ja 0,51 m ylös. */
const STAFF_SLIDE = 0.57;
const STAFF_TIP = 0.51 + STAFF_SLIDE;
/** Matkaväen nyrkin otekanava mallin omasta kiinnityspisteestä (sauva kulkee pisteen +y-akselilla). */
function staffChannel(clone: THREE.Object3D, name = "mount_kavelysauva") {
  const mount = clone.getObjectByName(name)!;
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
const GRIP_CHANNEL_POHJA: Record<PohjaWarriorBuild, { p: THREE.Vector3; d: THREE.Vector3 }> = {
  tanakka: { p: new THREE.Vector3(-0.4026, 0.7364, 0.0981), d: new THREE.Vector3(0.3324, -0.0135, 0.9431).normalize() },
  hoikka: { p: new THREE.Vector3(-0.3855, 0.884, 0.1277), d: new THREE.Vector3(0.2781, -0.1217, 0.9528).normalize() },
};

// Aseen paikka kädessä virtuaalisessa käsikehyksessä (käsi suorana alas: y alas rannetta pitkin).
const GRIP = { x: 0, y: -0.085, z: 0.0 };
const AXE_GRIP = new THREE.Vector3(GRIP.x, GRIP.y, GRIP.z);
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
function patchShield(shield: THREE.Object3D, basis: ShieldBasis, env = 0.45): ShieldUniforms[] {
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
    if (mat.metalness > 0.5) { mat.envMapIntensity = env; if (envMap) mat.envMap = envMap; envTargets.add(mat); }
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
  private collected = false;
  /** Poimittava esine odottaa ottajaa; muut katoavat ajan kuluttua. */
  keep = false;

  constructor(private obj: THREE.Object3D, dir: THREE.Vector3, private shape: { long?: THREE.Vector3; normal?: THREE.Vector3; rest: number; shield?: boolean }) {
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

  get isShield() { return !!this.shape.shield; }

  /** Poimittu: häviää maasta heti, ja silmukka siivoaa sen listalta. */
  collect() {
    this.collected = true;
    this.group.removeFromParent();
  }

  toss() {
    this.vel.multiplyScalar(1.65).setY(1.48);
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
    if (this.collected) return false;
    this.age += dt;
    if (this.rest) return this.keep || this.age < 40;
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
