// Väijytys polulla: kartan kohtaamisrytmi sekä Pohjan soturien joukko, tulopaikat ja saalis.
import type { FighterLook, PohjaBuild, AxeModel } from "./fighter";
import { POHJA_ARCHER, withPohjaGloves, type EnemyRosterMember } from "./enemyRoster";
import type { TextKey } from "./i18n";
import type { SalvageItemId, TreasureItemId } from "./map/campaign";
import type { MapDir } from "./sceneLayout";
import { COUNTERS } from "./world/registry";
import { counterValue, withCounterSet, type EngineState } from "./world/state";

/** Joukon koko 1, 2, 3: 45 / 35 / 20 %. */
export const AMBUSH_SIZE_WEIGHTS: readonly number[] = [0.45, 0.35, 0.2];
/** Kilven todennäköisyys miekka- tai kirvesmiehellä, kunnes ryhmän ainoa kilpi on jaettu. */
export const AMBUSH_SHIELD_CHANCE = 0.4;
/** Vain kahden tai kolmen soturin ryhmä voi saada jousimiehen. */
export const AMBUSH_ARCHER_CHANCE = 0.25;
/** Matkalaisparin ja kulkukauppiaan ahdistajia on aina kaksi (omistaja 2026-12-16). */
export const RESCUE_WARRIORS = 2;

export const AMBUSH_COOLDOWN_COUNTER = "ambush.cooldown";
const AMBUSH_CHANCE_STEPS_COUNTER = "ambush.chanceSteps";
const AMBUSH_COOLDOWN_STEPS = COUNTERS[AMBUSH_COOLDOWN_COUNTER].max;
const AMBUSH_CHANCE_STEPS_MAX = COUNTERS[AMBUSH_CHANCE_STEPS_COUNTER].max;

/** 1 % ja 0,5 prosenttiyksikköä kutakin tauon ulkopuolista rauhallista askelta kohti. */
export function ambushChance(engine: EngineState): number {
  return (2 + counterValue(engine, AMBUSH_CHANCE_STEPS_COUNTER)) / 200;
}

/** Päivittää väijytyksen tilan onnistuneesta karttasiirrosta. Suojatulla askeleella tai 3D-paikassa ei arvota. */
export function ambushMapStep(
  engine: EngineState,
  targetSiteId: string | undefined,
  returnStep: boolean,
  roll: () => number,
  chanceOverride?: number,
): { engine: EngineState; encounter: boolean } {
  if (returnStep) return { engine, encounter: false };
  const cooldown = counterValue(engine, AMBUSH_COOLDOWN_COUNTER);
  if (cooldown > 0) {
    return {
      engine: withCounterSet(engine, AMBUSH_COOLDOWN_COUNTER, cooldown - 1, AMBUSH_COOLDOWN_STEPS),
      encounter: false,
    };
  }
  if (targetSiteId === undefined && roll() < (chanceOverride ?? ambushChance(engine))) {
    engine = withCounterSet(engine, AMBUSH_CHANCE_STEPS_COUNTER, 0, AMBUSH_CHANCE_STEPS_MAX);
    return {
      engine: withCounterSet(engine, AMBUSH_COOLDOWN_COUNTER, AMBUSH_COOLDOWN_STEPS, AMBUSH_COOLDOWN_STEPS),
      encounter: true,
    };
  }
  const chanceSteps = counterValue(engine, AMBUSH_CHANCE_STEPS_COUNTER);
  return {
    engine: withCounterSet(engine, AMBUSH_CHANCE_STEPS_COUNTER, chanceSteps + 1, AMBUSH_CHANCE_STEPS_MAX),
    encounter: false,
  };
}

export function oppositeDir(dir: MapDir): MapDir {
  return dir === "n" ? "s" : dir === "s" ? "n" : dir === "e" ? "w" : "e";
}

/** Polunsuut: "back" vie takaisin lähtöruutuun, "forward" jättää sankarin kohderuutuun (ei askelta). */
export const AMBUSH_EXIT_BACK = "back";
export const AMBUSH_EXIT_FORWARD = "forward";
export function ambushExitDir(exitId: string, travel: MapDir): MapDir | null {
  return exitId === AMBUSH_EXIT_BACK ? oppositeDir(travel) : null;
}

/** Siemenellinen satunnaisluku 0..1 (mulberry32). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Kaatuneen soturin aseen laji saalista varten (kirveen kaksi mallia ovat sama esine). */
export type AmbushWeaponKind = "sword" | "axe" | "spear";

export function ambushWeaponKind(look: Pick<FighterLook, "loadout" | "axe">): AmbushWeaponKind {
  if (look.loadout === "spear") return "spear";
  return look.axe ? "axe" : "sword";
}

/** Ehjä ase: miekka ja keihäs ovat sankarin tavallisia aseita, kirves vielä pelkkä esine (omistaja 2026-11-29). */
const INTACT_WEAPON: Record<AmbushWeaponKind, AmbushLoot["itemId"]> = { sword: "sword", axe: "axe", spear: "spear" };
const BROKEN_WEAPON: Record<AmbushWeaponKind, SalvageItemId> = {
  sword: "broken_sword",
  axe: "broken_axe",
  spear: "broken_spear",
};
/** Osuus nostetuista aseista, jotka ovat rikki. */
export const AMBUSH_BROKEN_WEAPON_CHANCE = 1 / 3;
/** Kaatuneen kilpi on aina selvästi käytetty (omistaja 2026-12-12). */
export const LOOTED_SHIELD_CONDITION = 0.75;

export interface AmbushLoot {
  itemId: TreasureItemId | SalvageItemId | "dried_fish" | "sword" | "spear" | "round_shield";
  quantity: 1 | 2;
  /** Kuluvan esineen kunto 0–1 (kilpi). */
  condition?: number;
}

/**
 * Väijytyksen yhden ruumiin saalis kahdesta yksikkövälille 0..1 kuuluvasta arvosta.
 * Ensimmäinen arvo valitsee täsmälleen 10/10/10/20/10/40-prosenttisen pääluokan (kokonainen pronssiesine,
 * puolikas, neljännes, kala, soturin oma ase, tyhjä). Toinen jakaa kokonaisen pronssiesineen rengas/solki-
 * ja kalan 1/2-kappaleen vaihtoehdot tasan, ja aseesta kolmannes on rikki. Kilpimiehen tyhjästä osuudesta
 * 10 % (sama kuin aseella) on hänen kilpensä 75 %:n kunnossa; muiden saaliiden osuudet eivät muutu.
 */
export function ambushLootFromRolls(primaryRoll: number, detailRoll: number, weapon: AmbushWeaponKind, shield = false): AmbushLoot | null {
  if (primaryRoll < 0.1) {
    return {
      itemId: detailRoll < 0.5 ? "bronze_ring" : "bronze_spiral_clasp",
      quantity: 1,
    };
  }
  if (primaryRoll < 0.2) return { itemId: "broken_bronze_ring_half", quantity: 1 };
  if (primaryRoll < 0.3) return { itemId: "broken_bronze_ring_quarter", quantity: 1 };
  if (primaryRoll < 0.5) return { itemId: "dried_fish", quantity: detailRoll < 0.5 ? 1 : 2 };
  if (primaryRoll < 0.6) {
    const broken = detailRoll < AMBUSH_BROKEN_WEAPON_CHANCE;
    return { itemId: (broken ? BROKEN_WEAPON : INTACT_WEAPON)[weapon], quantity: 1 };
  }
  if (shield && primaryRoll < 0.7) return { itemId: "round_shield", quantity: 1, condition: LOOTED_SHIELD_CONDITION };
  return null;
}

/** Erottaa saaliin arvontakanavan joukon ja syntypaikkojen arvonnasta. */
function ambushLootSeed(seed: number, spawnIndex: number): number {
  let value = (seed ^ Math.imul(spawnIndex + 1, 0x9e3779b9) ^ 0xa511e9b3) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d) >>> 0;
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b) >>> 0;
  return (value ^ (value >>> 16)) >>> 0;
}

/**
 * Deterministinen saalis syntyjärjestyksen indeksille. Sama väijytyssiemen ja indeksi antavat aina
 * saman tuloksen riippumatta kaatojärjestyksestä tai rosteriarvonnan kuluttamien lukujen määrästä.
 */
export function ambushLoot(seed: number, spawnIndex: number, weapon: AmbushWeaponKind, shield = false): AmbushLoot | null {
  if (!Number.isSafeInteger(spawnIndex) || spawnIndex < 0) throw new RangeError("spawnIndex must be a non-negative integer");
  const random = seededRandom(ambushLootSeed(seed >>> 0, spawnIndex));
  return ambushLootFromRolls(random(), random(), weapon, shield);
}

/** Kaatuneen kulkukauppiaan kontista löytyy jotain kolmasosassa kohtaamisista (omistaja 2026-12-18). */
export const FALLEN_TRADER_LOOT_CHANCE = 1 / 3;
/** Kauppiaan saaliin oma arvontakanava: väijyjien syntyindeksit ovat pieniä, joten tämä ei törmää niihin. */
export const FALLEN_TRADER_LOOT_INDEX = 100;

/** Kontin tavarat ovat samat, joista pelastettu kauppias antaa lahjansa (`world/traderDialogue.ts`). */
const FALLEN_TRADER_GOODS = [
  { itemId: "arrow", quantity: 5 },
  { itemId: "barley_flatbread", quantity: 1 },
  { itemId: "birch_bark_pack", quantity: 1 },
] as const;

export type FallenTraderLoot = (typeof FALLEN_TRADER_GOODS)[number];

/** Kaatuneen kauppiaan saalis kahdesta arvosta: ensimmäinen ratkaisee, onko kontissa mitään, toinen jakaa tavarat tasan. */
export function fallenTraderLootFromRolls(primaryRoll: number, detailRoll: number): FallenTraderLoot | null {
  if (primaryRoll >= FALLEN_TRADER_LOOT_CHANCE) return null;
  return FALLEN_TRADER_GOODS[Math.min(FALLEN_TRADER_GOODS.length - 1, Math.floor(detailRoll * FALLEN_TRADER_GOODS.length))];
}

/** Pelastuskohtauksen kaatuneen liittolaisen saalisarvo 0..1 omalta arvontakanavaltaan (indeksi 100 tai yli). */
export function rescueLootRoll(seed: number, index: number): number {
  return seededRandom(ambushLootSeed(seed >>> 0, index))();
}

/** Väijytyssiemenestä, joten uusi yritys samassa kohtaamisessa ei arvo saalista uudelleen. */
export function fallenTraderLoot(seed: number): FallenTraderLoot | null {
  const random = seededRandom(ambushLootSeed(seed >>> 0, FALLEN_TRADER_LOOT_INDEX));
  return fallenTraderLootFromRolls(random(), random());
}

/** Taistelussa hajonnutta kilpeä ei voi ryöstää: saaliiksi arvottu kilpi muuttuu tyhjäksi. */
export function lootAfterFall<T extends { itemId: string }>(loot: T | null, shieldIntact: boolean): T | null {
  return loot?.itemId === "round_shield" && !shieldIntact ? null : loot;
}

export function ambushSize(roll: number): number {
  let acc = 0;
  for (let i = 0; i < AMBUSH_SIZE_WEIGHTS.length; i++) {
    acc += AMBUSH_SIZE_WEIGHTS[i];
    if (roll < acc) return i + 1;
  }
  return AMBUSH_SIZE_WEIGHTS.length;
}

type Weapon = "sword" | AxeModel | "spear";

/**
 * Väijyjät siemenestä: 1–3 Pohjan soturia koko valikoimasta (vanha char_pohja, tanakka, hoikka) ja aseista
 * (miekka, parrakas kirves, karjalainen kirves, keihäs). Ryhmässä on enintään yksi kilpi ja enintään yksi
 * keihäs, eikä keihäsmiehellä ole kilpeä. Monen soturin joukossa viimeinen voi olla panssaripaidaton jousimies.
 * Vanhan soturin asu on kiinteä (rengaspaita, säärisuojat, kypärä).
 * `size` pakottaa joukon koon (pelastuskohtaukset), ja `archers` = false jättää jousimiehen pois.
 */
export function ambushRoster(seed: number, options: { size?: number; archers?: boolean } = {}): EnemyRosterMember[] {
  const rnd = seededRandom(seed);
  const rolledSize = ambushSize(rnd());
  const size = options.size ?? rolledSize;
  const out: EnemyRosterMember[] = [];
  let spearTaken = false, shieldTaken = false;
  for (let i = 0; i < size; i++) {
    const b = rnd();
    const build: PohjaBuild | undefined = b < 1 / 3 ? undefined : b < 2 / 3 ? "tanakka" : "hoikka";
    const weapons: Weapon[] = spearTaken ? ["sword", "parta", "karjala"] : ["sword", "parta", "karjala", "spear"];
    const weapon = weapons[Math.min(weapons.length - 1, Math.floor(rnd() * weapons.length))];
    const spear = weapon === "spear";
    if (spear) spearTaken = true;
    const shieldRoll = rnd();
    const shield = !spear && !shieldTaken && shieldRoll < AMBUSH_SHIELD_CHANCE;
    if (shield) shieldTaken = true;
    const tunicRoll = rnd(), helmetRoll = rnd(), mailRoll = rnd();
    const look: FighterLook = {
      character: "pohja",
      loadout: spear ? "spear" : shield ? "sword_shield" : "sword",
    };
    if (weapon === "parta" || weapon === "karjala") look.axe = weapon;
    if (build) {
      look.build = build;
      look.tunic = tunicRoll < 0.5 ? "vaalea" : "tumma";
      look.helmet = helmetRoll < 0.7;
      look.ringMail = mailRoll < 0.5;
    } else {
      look.helmet = true;
      look.ringMail = true;
      look.greaves = true;
    }
    out.push(look);
  }
  if (size > 1 && rnd() < AMBUSH_ARCHER_CHANCE && options.archers !== false) {
    // Ensimmäinen soturi jää polulle ottamaan pelaajan vastaan. Säilytä muun joukon arvonta.
    const last = out[size - 1];
    out[size - 1] = {
      ...POHJA_ARCHER, build: last.build ?? POHJA_ARCHER.build, tunic: last.tunic ?? "tumma", helmet: last.helmet,
    };
  }
  // Hansikkaat omasta virrastaan, jotta aiempi aseiden ja varusteiden arvonta pysyy samana kuin ennen.
  const gloveRoll = seededRandom(seed ^ 0x51ab7e3d);
  return out.map((look) => withPohjaGloves(look, gloveRoll));
}

/** Soturin nimi aseen ja kilven mukaan. */
export function warriorNameKey(look: EnemyRosterMember): TextKey {
  if (look.bowArrows) return "enemy.pohjaBow";
  const shield = look.loadout === "sword_shield";
  if (look.loadout === "spear") return "enemy.pohjaSpear";
  if (look.axe) return shield ? "enemy.pohjaAxeShield" : "enemy.pohjaAxe";
  return shield ? "enemy.pohjaShield" : "enemy.pohja";
}

/**
 * Väijyjien tulopaikat kohtauksen koordinaateissa (sankari saapuu +z-päästä ja katsoo −z:aan). Ensimmäinen
 * seisoo polulla edessä, muut tulevat metsän reunasta sivuilta tai polulta kauempaa.
 */
export function ambushSpawns(count: number, seed: number, layoutSpots?: readonly { x: number; z: number }[]): { x: number; z: number }[] {
  const rnd = seededRandom(seed ^ 0x9e3779b9);
  // Laajoilla maastoilla (ambushWide.ts) paikat ovat kohtaamispisteen ympärillä samassa järjestyksessä.
  const spots = [layoutSpots?.[0] ?? { x: 0.4, z: -8 }];
  const others = layoutSpots?.slice(1) ?? [{ x: -8.0, z: -3.0 }, { x: 8.0, z: -5.0 }, { x: -0.4, z: -12.0 }];
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  return [...spots, ...others].slice(0, Math.max(0, count));
}
