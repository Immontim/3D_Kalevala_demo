// Väijytys polulla: kartan kohtaamisrytmi sekä Pohjan soturien joukko, tulopaikat ja saalis.
import type { FighterLook } from "./fighter";
import { POHJA_ARCHER, withPohjaGloves, type EnemyRosterMember } from "./enemyRoster";
import type { TextKey } from "./i18n";
import type { SalvageItemId, TreasureItemId } from "./map/campaign";
import type { MapDir } from "./sceneLayout";
import { COUNTERS } from "./world/registry";
import { counterValue, withCounterSet, type EngineState } from "./world/state";

/** Soturiluokan arvot eivät riipu sankarista. Taso muuttaa vain luokkien ja varusteiden arvontaa. */
export const WARRIOR_CLASSES = [
  { hp: 55, stamina: 55, power: 12, aiLevel: 0, xp: 30 },
  { hp: 65, stamina: 65, power: 13, aiLevel: 0, xp: 30 },
  { hp: 80, stamina: 80, power: 14, aiLevel: 0, xp: 35 },
  { hp: 85, stamina: 85, power: 15, aiLevel: 1, xp: 40 },
  { hp: 100, stamina: 95, power: 16, aiLevel: 2, xp: 55 },
  { hp: 110, stamina: 105, power: 17, aiLevel: 3, xp: 65 },
];

/** Kahden soturin ryhmien osuus prosentteina (loput ovat kolmen), varusteiden osuudet, painotettu luokkavalikoima
 * ja pelastusparin luokat. Sankaria väijyy aina vähintään kaksi (omistaja 2026-12-22). */
const DIFFICULTY = [
  { duo: 100, shield: 0, spear: 0, bow: 0, mail: 0, helmet: 0, classes: [0, 0, 1], rescue: [0, 0] },
  { duo: 100, shield: 15, spear: 10, bow: 0, mail: 0, helmet: 15, classes: [0, 1, 1], rescue: [0, 1] },
  { duo: 100, shield: 25, spear: 20, bow: 10, mail: 0, helmet: 25, classes: [0, 1, 1, 2], rescue: [1, 2] },
  { duo: 100, shield: 35, spear: 25, bow: 15, mail: 10, helmet: 40, classes: [1, 1, 2, 2, 3], rescue: [1, 3] },
  { duo: 90, shield: 40, spear: 30, bow: 20, mail: 15, helmet: 50, classes: [1, 2, 2, 3, 3, 4], rescue: [2, 3] },
  { duo: 85, shield: 45, spear: 35, bow: 25, mail: 20, helmet: 60, classes: [1, 2, 3, 3, 4, 4], rescue: [2, 4] },
  { duo: 80, shield: 50, spear: 40, bow: 30, mail: 30, helmet: 70, classes: [1, 2, 3, 3, 4, 4, 4, 5], rescue: [3, 4] },
  { duo: 80, shield: 55, spear: 45, bow: 35, mail: 35, helmet: 75, classes: [1, 2, 3, 4, 4, 4, 5, 5], rescue: [3, 4] },
];

function difficulty(level: number) {
  return DIFFICULTY[Math.max(1, Math.min(DIFFICULTY.length, level)) - 1];
}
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
export type AmbushWeaponKind = "sword" | "axe" | "spear" | "leaf_spear";

export function ambushWeaponKind(look: Pick<FighterLook, "loadout" | "axe" | "leafSpear">): AmbushWeaponKind {
  if (look.loadout === "spear") return "spear";
  if (look.leafSpear) return "leaf_spear";
  return look.axe ? "axe" : "sword";
}

/** Ehjä ase: miekka ja keihäs ovat sankarin tavallisia aseita, kirves vielä pelkkä esine (omistaja 2026-11-29). */
const INTACT_WEAPON: Record<AmbushWeaponKind, AmbushLoot["itemId"]> = { sword: "sword", axe: "axe", spear: "spear", leaf_spear: "leaf_spear" };
const BROKEN_WEAPON: Record<AmbushWeaponKind, SalvageItemId> = {
  sword: "broken_sword",
  axe: "broken_axe",
  spear: "broken_spear",
  leaf_spear: "broken_spear",
};
/** Osuus nostetuista aseista, jotka ovat rikki. */
export const AMBUSH_BROKEN_WEAPON_CHANCE = 1 / 3;
/** Kaatuneen kilpi on aina selvästi käytetty (omistaja 2026-12-12). */
export const LOOTED_SHIELD_CONDITION = 0.75;

export interface AmbushLoot {
  itemId: TreasureItemId | SalvageItemId | "dried_fish" | "sword" | "spear" | "leaf_spear" | "round_shield"
    | "iron_helmet" | "leather_gloves" | "leather_gloves_black" | "iron_greaves" | "ring_mail";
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
export function ambushLootFromRolls(primaryRoll: number, detailRoll: number, weapon: AmbushWeaponKind, shield = false, look?: FighterLook): AmbushLoot | null {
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
  if (!look) return null;
  // Suojat otetaan tyhjästä osuudesta. Täydessä varustuksessa osuudet sovitetaan kilven jättämään tilaan.
  const armour: [AmbushLoot["itemId"], number][] = [];
  if (look.helmet) armour.push(["iron_helmet", 12]);
  if (look.gloves) armour.push([look.gloves === "black" ? "leather_gloves_black" : "leather_gloves", 12]);
  if (look.greaves) armour.push(["iron_greaves", 8]);
  if (look.ringMail) armour.push(["ring_mail", 5]);
  const total = armour.reduce((sum, [, chance]) => sum + chance, 0);
  let roll = detailRoll * Math.max(shield ? 30 : 40, total);
  for (const [itemId, chance] of armour) {
    if (roll < chance) return { itemId, quantity: 1 };
    roll -= chance;
  }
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
export function ambushLoot(seed: number, spawnIndex: number, weapon: AmbushWeaponKind, shield = false, look?: FighterLook): AmbushLoot | null {
  if (!Number.isSafeInteger(spawnIndex) || spawnIndex < 0) throw new RangeError("spawnIndex must be a non-negative integer");
  const random = seededRandom(ambushLootSeed(seed >>> 0, spawnIndex));
  return ambushLootFromRolls(random(), random(), weapon, shield, look);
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

export function ambushSize(roll: number, level: number): number {
  return roll < difficulty(level).duo / 100 ? 2 : 3;
}

export interface AmbushWarrior extends EnemyRosterMember {
  rank: number;
}

export function warriorXp(member: AmbushWarrior): number {
  const special = member.bowArrows || member.loadout === "sword_shield" || member.loadout === "spear" || member.leafSpear;
  return Math.max(WARRIOR_CLASSES[member.rank].xp, member.ringMail ? 50 : special ? 40 : 0);
}

export function rescueXp(traderAlive: boolean, coupleSurvivors: number): number {
  return traderAlive ? 40 : 20 * coupleSurvivors;
}

type RescueKind = "couple" | "trader";

function rollRanks(level: number, size: number, rescue: RescueKind | undefined, rnd: () => number) {
  const row = difficulty(level);
  if (rescue) {
    if (level >= 3 && rnd() < 0.2) return difficulty(level - 1).rescue;
    if (level >= 8 && rnd() < 0.5) return [3, 5];
    return row.rescue;
  }
  const ranks: number[] = [];
  let heavy = false;
  for (let i = 0; i < size; i++) {
    let rank = row.classes[Math.floor(rnd() * row.classes.length)];
    // Aloittelijaa vastassa olevista kahdesta toinen on aina heikointa luokkaa.
    if (level <= 2 && size === 2 && i === 0) rank = 0;
    if (rank === 5 && ranks.includes(5)) rank = 4;
    if (size === 3 && i === 0) rank = Math.min(2, rank);
    if (heavy && level < 7) rank = Math.min(3, rank);
    if (rank >= 4) heavy = true;
    ranks.push(rank);
  }
  return ranks;
}

/** Näin moni miekkamies kantaa miekan sijaan lehtikeihästä (tasosta 2 alkaen). Se on hänellä joko kilven kanssa tai ilman. */
export const LEAF_SPEAR_CHANCE = 0.25;

/** Kullakin ryhmällä on oma kilpi-, keihäs-, jousi- ja rengaspaita-arpa. Jousimiehen ainoalla
 * lähitaistelijalla kilpi ja keihäs jakavat arvonnan, jotta molemmat osuudet toteutuvat. */
export function ambushRoster(seed: number, level: number, rescue?: RescueKind): AmbushWarrior[] {
  const rnd = seededRandom(seed);
  const row = difficulty(rescue && level <= 2 ? 1 : level);
  const size = rescue ? RESCUE_WARRIORS : ambushSize(rnd(), level);
  const ranks = rollRanks(level, size, rescue, rnd);
  const allowBow = !rescue || (rescue === "couple" && level >= 5);
  const archer = allowBow && rnd() * 100 < row.bow ? size - 1 : -1;
  const meleeCount = archer < 0 ? size : size - 1;
  const front = Math.floor(rnd() * meleeCount);
  const weaponRoll = rnd() * 100;
  const shield = weaponRoll < row.shield ? front : -1;
  const spearRoll = meleeCount === 1 ? 100 - weaponRoll : rnd() * 100;
  const allowSpear = !rescue || (level >= 4 && (level > 4 || shield < 0));
  const spear = allowSpear && spearRoll < row.spear ? (front + 1) % meleeCount : -1;
  const mail = (!rescue || level >= 6) && rnd() * 100 < row.mail ? Math.floor(rnd() * meleeCount) : -1;
  const gloveRoll = seededRandom(seed ^ 0x51ab7e3d);
  // Oma arvontakanava, joten lehtikeihäs ei muuta muita arpoja.
  const leafRoll = seededRandom(seed ^ 0x2c9f1e57);
  return ranks.map((rank, i) => {
    // Alkuperäisen Pohjan soturin suojat ovat kiinteät. Muilla on vaihdettava nuttu.
    const allowHelmet = !rescue || level > 3 || (i === 1 && shield < 0);
    const helmet = allowHelmet && rnd() * 100 < row.helmet;
    const fixed = i === mail && helmet && rnd() < 0.5;
    const member: AmbushWarrior = {
      rank,
      character: "pohja",
      loadout: i === spear ? "spear" : i === shield ? "sword_shield" : "sword",
      helmet, ringMail: i === mail, greaves: fixed,
    };
    if (!fixed) {
      member.build = rnd() < 0.5 ? "tanakka" : "hoikka";
      member.tunic = rnd() < 0.5 ? "vaalea" : "tumma";
    }
    if (i === archer) member.bowArrows = POHJA_ARCHER.bowArrows;
    else if (i !== spear && (!rescue || level > 2 || (level === 2 && i === 1)) && rnd() < 0.5) {
      member.axe = rnd() < 0.5 ? "parta" : "karjala";
    }
    if (leafRoll() < LEAF_SPEAR_CHANCE && level > 1 && i !== spear && i !== archer && !member.axe) member.leafSpear = true;
    if (level === 1 || (rescue && level <= 3)) member.gloves = null;
    return withPohjaGloves(member, gloveRoll);
  });
}

/** Soturin nimi aseen ja kilven mukaan. */
export function warriorNameKey(look: EnemyRosterMember): TextKey {
  if (look.bowArrows) return "enemy.pohjaBow";
  const shield = look.loadout === "sword_shield";
  if (look.loadout === "spear") return "enemy.pohjaSpear";
  if (look.leafSpear) return shield ? "enemy.pohjaLeafShield" : "enemy.pohjaLeaf";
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
