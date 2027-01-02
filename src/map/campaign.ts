import { validProgression, type Progression } from "../progression";
// Pysyvä kampanjatila: maailmankartta, kylläisyys, inventaario ja varusteet.
// Moduuli on selaimesta ja Three.js:stä riippumaton, jotta tallennus voidaan validoida testeissä.
import type { Loadout } from "../combat";
import type { TextKey } from "../i18n";
import { createEngineState, parseEngineState, type EngineState } from "../world/state";
import { parseLongEffects, type ActiveLongEffect, type LongEffectId } from "./longEffects";
import { parseWake, type WakeState } from "./wake";
import { parseMarketStock, type MarketStockSave } from "../marketTradeStock";

export const CAMPAIGN_SCHEMA_VERSION = 12 as const;
/** Nuolia mahtuu yhteen pinoon näin monta, ja uusi matka alkaa täydellä pinolla (omistaja 2026-11-29). */
export const ARROW_STACK = 15;
export const BASE_INVENTORY_CAPACITY = 6;
export const MAX_BACKPACK_CAPACITY = 12;
export const MAX_INVENTORY_CAPACITY = BASE_INVENTORY_CAPACITY + MAX_BACKPACK_CAPACITY;
/** Vanha nimi pidetään toistaiseksi enimmäiskapasiteetin aliasena kutsujien migraatiota varten. */
export const INVENTORY_CAPACITY = MAX_INVENTORY_CAPACITY;
const FOOD_STACK = 10;
/** Viedyistä varusteista muistetaan näin monta; vanhin jää ryöstäjille. */
export const STOLEN_GEAR_MAX = 8;
export const SATIETY_MAX = 100;

export type PlayerGender = "male" | "female";
export type FoodId = "barley_flatbread" | "dried_fish" | "hare_meat" | "boar_meat" | "moose_meat";
export type TreasureItemId =
  | "bronze_ring"
  | "bronze_spiral_clasp"
  | "broken_bronze_ring_half"
  | "broken_bronze_ring_quarter";
/** Kaatuneilta nostetut aseet, joita sankari ei (vielä) voi käyttää: ehjä kirves, matkamiehen tikari ja rikkinäiset aseet. */
export type SalvageItemId = "axe" | "dagger" | "broken_sword" | "broken_axe" | "broken_spear";
/** Riistan muut saaliit kuin liha. */
export type TrophyItemId = "moose_antlers" | "moose_hide" | "boar_tusk" | "large_boar_tusk";
export type EquipmentSlot = "head" | "torso" | "hands" | "legs" | "feet" | "mainHand" | "offHand";
export type EquipmentItemId =
  | "iron_helmet"
  | "ring_mail"
  | "fine_ring_mail"
  | "leather_gloves"
  | "leather_gloves_black"
  | "iron_greaves"
  | "leather_shoes"
  | "hunter_shoes"
  | "sword"
  | "sky_iron_sword"
  | "taatto_needle"
  | "spear"
  | "leaf_spear"
  | "round_shield";
/** Metsästysjousi ja sen nuolet: jousi on pikavalinnan 5 ase, nuolet kuluvat ammuttaessa. */
export type HuntingItemId = "bow" | "arrow";
export type ItemId = FoodId | TreasureItemId | SalvageItemId | TrophyItemId | HuntingItemId | EquipmentItemId
  | "birch_bark_pack" | "large_birch_bark_pack" | "pohja_charm" | "salt_pouch" | "heart_broth";
/**
 * Esineen tyyppi tehtäviä varten: esim. uhriksi kelpaa mikä tahansa liha. Uudet lihalajit (hirvi,
 * vasa) saavat saman tyypin, jolloin uhri ja muut tyyppiä kysyvät ehdot toimivat niillä suoraan.
 */
export type ItemTag = "meat";

export interface ItemDefinition {
  id: ItemId;
  nameKey: TextKey;
  stackMax: number;
  satietyGain?: number;
  /** Juotava: antaa juodessa tämän siunauksen (`drink.ts`). Ei ole ruokaa. */
  blessing?: LongEffectId;
  equipmentSlot?: EquipmentSlot;
  /** Tavallisten tavarapaikkojen lisäksi avautuvat paikat, kun esine on ainoassa reppupaikassa. */
  storageCapacity?: number;
  tags?: readonly ItemTag[];
  /** Korvaamaton esine: sitä ei voi tuhota inventaariosta (jousta ei saa muualta). */
  essential?: boolean;
  /** Perintökalu: sitä ei viedä häviössä eikä sitä voi jättää kätköön, joten se on aina mukana. */
  heirloom?: boolean;
  /** Kuluva esine: jokaisella kappaleella on oma kuntonsa (`ItemStack.condition`), eikä se pinoudu. */
  wears?: boolean;
}

export const ITEMS: Record<ItemId, ItemDefinition> = {
  salt_pouch: { id: "salt_pouch", nameKey: "map.item.saltPouch", stackMax: 5 },
  heart_broth: { id: "heart_broth", nameKey: "map.item.heartBroth", stackMax: 5, blessing: "heart_broth" },
  pohja_charm: { id: "pohja_charm", nameKey: "map.item.pohjaCharm", stackMax: 1, essential: true },
  barley_flatbread: {
    id: "barley_flatbread",
    nameKey: "map.item.barleyFlatbread",
    stackMax: 6,
    satietyGain: 24,
  },
  // Kaikki kalalähteet käyttävät tätä samaa esine-ID:tä. Vanha tunniste säilyy tallennusten takia.
  dried_fish: {
    id: "dried_fish",
    nameKey: "map.item.driedFish",
    stackMax: FOOD_STACK,
    satietyGain: 38,
  },
  // Metsästyssaalis (jänis). Syötävä sellaisenaan, kunnes ruoanlaittoa on.
  hare_meat: {
    id: "hare_meat",
    nameKey: "map.item.hareMeat",
    stackMax: FOOD_STACK,
    satietyGain: 30,
    tags: ["meat"],
  },
  // Villisian liha: täyttävämpää kuin jänis, kelpaa uhriksi kuten muukin liha.
  boar_meat: {
    id: "boar_meat",
    nameKey: "map.item.boarMeat",
    stackMax: FOOD_STACK,
    satietyGain: 36,
    tags: ["meat"],
  },
  // Hirvenliha (v08.20): hirviapajan saalis, täyttävin liha; kelpaa uhriksi kuten muukin liha.
  moose_meat: {
    id: "moose_meat",
    nameKey: "map.item.mooseMeat",
    stackMax: FOOD_STACK,
    satietyGain: 38,
    tags: ["meat"],
  },
  // Hirven sarvet ja nahka (v08.21): kookkaita, eivät pinoudu; kelpaavat vaihtokauppaan.
  moose_antlers: { id: "moose_antlers", nameKey: "map.item.mooseAntlers", stackMax: 1 },
  moose_hide: { id: "moose_hide", nameKey: "map.item.mooseHide", stackMax: 1 },
  boar_tusk: { id: "boar_tusk", nameKey: "map.item.boarTusk", stackMax: 10 },
  large_boar_tusk: { id: "large_boar_tusk", nameKey: "map.item.largeBoarTusk", stackMax: 10 },
  birch_bark_pack: {
    id: "birch_bark_pack",
    nameKey: "map.item.birchBarkPack",
    stackMax: 1,
    storageCapacity: 6,
  },
  large_birch_bark_pack: {
    id: "large_birch_bark_pack",
    nameKey: "map.item.largeBirchBarkPack",
    stackMax: 1,
    storageCapacity: 12,
  },
  bronze_ring: {
    id: "bronze_ring",
    nameKey: "map.item.bronzeRing",
    stackMax: 1,
  },
  bronze_spiral_clasp: {
    id: "bronze_spiral_clasp",
    nameKey: "map.item.bronzeSpiralClasp",
    stackMax: 1,
  },
  broken_bronze_ring_half: {
    id: "broken_bronze_ring_half",
    nameKey: "map.item.brokenBronzeRingHalf",
    stackMax: 1,
  },
  broken_bronze_ring_quarter: {
    id: "broken_bronze_ring_quarter",
    nameKey: "map.item.brokenBronzeRingQuarter",
    stackMax: 1,
  },
  bow: { id: "bow", nameKey: "map.item.bow", stackMax: 1, essential: true },
  arrow: { id: "arrow", nameKey: "map.item.arrow", stackMax: ARROW_STACK },
  // Väijyjien aseet: pinoutumattomia, eikä niitä voi ottaa käteen (pelaajan kirves on myöhempi työ).
  axe: { id: "axe", nameKey: "map.item.axe", stackMax: 1 },
  dagger: { id: "dagger", nameKey: "map.item.dagger", stackMax: 1 },
  broken_sword: { id: "broken_sword", nameKey: "map.item.brokenSword", stackMax: 1 },
  broken_axe: { id: "broken_axe", nameKey: "map.item.brokenAxe", stackMax: 1 },
  broken_spear: { id: "broken_spear", nameKey: "map.item.brokenSpear", stackMax: 1 },
  iron_helmet: { id: "iron_helmet", nameKey: "map.item.ironHelmet", stackMax: 1, equipmentSlot: "head" },
  ring_mail: { id: "ring_mail", nameKey: "map.item.ringMail", stackMax: 1, equipmentSlot: "torso" },
  // Rotkon kätkön hienompi paita (omistaja 2026-12-19): 20 % enemmän vahinkosuojaa kuin tavallisessa (combat.ts ARMOUR).
  fine_ring_mail: { id: "fine_ring_mail", nameKey: "map.item.fineRingMail", stackMax: 1, equipmentSlot: "torso" },
  leather_gloves: { id: "leather_gloves", nameKey: "map.item.leatherGloves", stackMax: 1, equipmentSlot: "hands" },
  leather_gloves_black: { id: "leather_gloves_black", nameKey: "map.item.leatherGlovesBlack", stackMax: 1, equipmentSlot: "hands" },
  iron_greaves: { id: "iron_greaves", nameKey: "map.item.ironGreaves", stackMax: 1, equipmentSlot: "legs" },
  leather_shoes: { id: "leather_shoes", nameKey: "map.item.leatherShoes", stackMax: 1, equipmentSlot: "feet" },
  // Metsästäjän taustan tossut: hiipivä sankari näkyy riistalle vasta lähempää (hunt/senses.ts).
  hunter_shoes: { id: "hunter_shoes", nameKey: "map.item.hunterShoes", stackMax: 1, equipmentSlot: "feet" },
  sword: { id: "sword", nameKey: "map.item.sword", stackMax: 1, equipmentSlot: "mainHand" },
  sky_iron_sword: { id: "sky_iron_sword", nameKey: "map.item.skyIronSword", stackMax: 1, equipmentSlot: "mainHand" },
  // Muorin isän ase, jonka hän antaa kerran aseettomalle (`defeat.ts`). Kukaan ei osta sitä.
  taatto_needle: { id: "taatto_needle", nameKey: "map.item.taattoNeedle", stackMax: 1, equipmentSlot: "mainHand", essential: true, heirloom: true },
  spear: { id: "spear", nameKey: "map.item.spear", stackMax: 1, equipmentSlot: "mainHand" },
  // Yhden käden lehtikeihäs: käy kilven kanssa kuten miekka (`combatLoadout`). Saadaan Pohjan sotureilta (`ambush.ts`).
  leaf_spear: { id: "leaf_spear", nameKey: "map.item.leafSpear", stackMax: 1, equipmentSlot: "mainHand" },
  round_shield: { id: "round_shield", nameKey: "map.item.roundShield", stackMax: 1, equipmentSlot: "offHand", wears: true },
};

export type WeaponRune = "power";

export interface ItemStack {
  rune?: WeaponRune;
  itemId: ItemId;
  quantity: number;
  /** Kuluvan esineen kunto: kestosta jäljellä oleva osuus 0–1. Puuttuva kenttä = ehjä. */
  condition?: number;
}

/**
 * Kuluvaa esinettä ei oteta vaihtokaupassa, kun sen kunto on tämän alle. Kilpeen tulee samasta
 * rajasta iso lovi (`SHIELD_WEAR_STAGES`).
 */
export const TRADE_MIN_CONDITION = 0.5;

/** Kuluvan esineen kunto 0–1; ehjä tai kulumaton esine on 1. */
export function itemCondition(stack: Pick<ItemStack, "condition">): number {
  return stack.condition ?? 1;
}

/** Tallennettava kuntokenttä: ehjälle ei kirjoiteta mitään, jotta vanhat ja uudet tallennukset ovat samaa muotoa. */
function conditionField(condition: number | undefined): { condition?: number } {
  if (condition === undefined || !Number.isFinite(condition)) return {};
  const rounded = Math.max(condition > 0 ? 0.0001 : 0, Math.round(condition * 10_000) / 10_000);
  return rounded >= 1 ? {} : { condition: rounded };
}

export interface Inventory {
  /** Säilytysesine on erillään tavarapinoista. Vain yksi reppupaikka on käytössä. */
  backpack: StorageItemId | null;
  stacks: ItemStack[];
}

/** Reppupaikan kelpoisuus ratkaistaan datan `storageCapacity`-kentästä, ei kovakoodatusta esinelistasta. */
export type StorageItemId = ItemId;

export function inventoryCapacity(inventory: Pick<Inventory, "backpack">): number {
  const extra = inventory.backpack ? ITEMS[inventory.backpack].storageCapacity ?? 0 : 0;
  return Math.min(MAX_INVENTORY_CAPACITY, BASE_INVENTORY_CAPACITY + extra);
}

/** Sankarin lähitaisteluaseet parhausjärjestyksessä: menetetyn tilalle otetaan ensimmäinen mukana oleva. */
export const MAIN_HANDS = ["sky_iron_sword", "taatto_needle", "sword", "spear", "leaf_spear"] as const satisfies readonly EquipmentItemId[];
export type MainHandId = typeof MAIN_HANDS[number];
export function isMainHand(item: unknown): item is MainHandId {
  return (MAIN_HANDS as readonly unknown[]).includes(item);
}

export interface Equipment {
  head: Extract<EquipmentItemId, "iron_helmet"> | null;
  torso: Extract<EquipmentItemId, "ring_mail" | "fine_ring_mail"> | null;
  hands: Extract<EquipmentItemId, "leather_gloves" | "leather_gloves_black"> | null;
  legs: Extract<EquipmentItemId, "iron_greaves"> | null;
  feet: Extract<EquipmentItemId, "leather_shoes" | "hunter_shoes"> | null;
  mainHand: MainHandId | null;
  offHand: Extract<EquipmentItemId, "round_shield"> | null;
}

export type QuickWeaponId = NonNullable<Equipment["mainHand"]> | "bow";
export type WeaponQuickSlots = [QuickWeaponId | null, QuickWeaponId | null, QuickWeaponId | null, QuickWeaponId | null, "bow"];

export function defaultWeaponQuickSlots(mainHand: Equipment["mainHand"] = "sword"): WeaponQuickSlots {
  return [mainHand, null, null, null, "bow"];
}

export type TakeMode = "allowed" | "theft";

/** Koodissa määritelty, pysyvällä tunnisteella varustettu maailmanesine. */
export interface SceneItemDefinition {
  rune?: WeaponRune;
  instanceId: string;
  siteId: string;
  itemId: ItemId;
  quantity: number;
  takeMode: TakeMode;
  ownerId?: string;
  /** Kuluvan esineen kunto 0–1 (esim. kaatuneen kilpi). Puuttuva = ehjä. */
  condition?: number;
}

export interface SceneItemTakeModeOverride {
  instanceId: string;
  takeMode: TakeMode;
}

export interface TheftRecord {
  type: "theft";
  instanceId: string;
  siteId: string;
  itemId: ItemId;
  quantity: number;
  ownerId?: string;
  atWorldMinutes: number;
}

/**
 * Pelaajan myöhemmin pudottama esine. Pudotus-UI ei vielä käytä tätä rakennetta,
 * mutta tallennusmuoto on valmis ilman seuraavaa skeemamuutosta.
 */
export interface DroppedSceneItem {
  instanceId: string;
  siteId: string;
  itemId: ItemId;
  quantity: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  takeMode: "allowed";
}

/** Tallennetaan vain poikkeamat koodissa olevien staattisten esineiden oletuksiin. */
export interface SceneItemState {
  takenInstanceIds: string[];
  takeModeOverrides: SceneItemTakeModeOverride[];
  thefts: TheftRecord[];
  droppedItems: DroppedSceneItem[];
  nextDroppedItemId: number;
}

/** Kartalle konkretisoitu paikkainstanssi. Tallennetaan tulos eikä vain siementä (generaattori muuttuu). */
/** "hunt" = kertakäyttöinen metsästysapaja (erämaakohtaus), joka katoaa kartalta, kun sinne mennään. */
/** "lakeside" = tietäjän rantamökki, "cairn" = kalmisto (Louhi vain `cairnfield`-instanssissa). */
/** "smithy" = pysyvä sepän pihapiiri omassa rauhallisessa 3D-kohtauksessaan. */
/** "esker" = kertakäyttöinen hirviapaja harjulla (v08.20); kuluu kuten "hunt". */
/** "market" = rantamarkkina suuren ulkoveden rannalla; kartalla vain markkinan ajan (marketSite.ts). */
/** "sagehome" = toisen tietäjän koju ja käräjäkivet metsässä. */
/** "lakefarm" = Koivuranta, kolmas talo järven rannalla (oma kohtaus, ei `yard`-roolia). */
/** "home" = sankarin poltettu kotiranta, josta uusi matka alkaa. "muori" = äidin äidin siskon asumus metsässä,
 *  "herbbog" = suo, jolta muori pyytää kyyn ja suopursun. */
export type SiteInstanceKind = "yard" | "smithy" | "camp" | "hunt" | "esker" | "lakeside" | "cairn" | "market" | "raiderCamp" | "sagehome" | "lakefarm" | "home" | "muori" | "herbbog";
export const SITE_INSTANCE_KINDS: readonly SiteInstanceKind[] = [
  "yard", "smithy", "camp", "hunt", "esker", "lakeside", "cairn", "market", "raiderCamp", "sagehome", "lakefarm", "home", "muori", "herbbog",
];

export interface SiteInstance {
  /**
   * Pysyvä tunniste, myös 3D-esineiden etuliite: pihat "yard" ja "yard-b", sepän paja "smithy",
   * vainolaisten leiri "camp", tietäjän mökki "lakeside" sekä kalmistot "cairnfield" (Louhi) ja
   * "cairn-b" (uhrikivi ilman Louhta).
   */
  id: string;
  kind: SiteInstanceKind;
  x: number;
  y: number;
  /** Pihan parametri: onko jousineito paikalla (V6: hän antaa taivaanrautamiekan). */
  archer: boolean;
}

export const SITE_INSTANCE_ID_PATTERN = /^[a-z][a-z0-9-]{0,39}$/;

export interface CampaignWorld {
  mapId: string;
  width: number;
  height: number;
  x: number;
  y: number;
  discovered: boolean[];
  /** Pelaajan todella näkemien tai muuten tietämien 2D-kohtaamisinstanssien tunnisteet. */
  knownSiteIds: string[];
  worldMinutes: number;
  sceneItems: SceneItemState;
  /** Paikkojen sijoittelun siemen (0 = ei vielä arvottu, vanha tallennus). Satunnaisuus ei arvota uudelleen latauksessa. */
  worldSeed: number;
  /** Konkretisoidut satunnaiset paikat. Tyhjä lista = vielä sijoittamatta (täydennetään latauksessa). */
  siteInstances: SiteInstance[];
  /**
   * Metsästysapajien 20 päivän jaksoista viimeisin käsitelty (huntGrounds.ts). −1 = alkuapajia ei ole
   * vielä arvottu (tallennus ennen v06.06:ta): ne arvotaan latauksessa kerran.
   */
  huntCycle: number;
  /** Viimeksi sijoitettu markkina: monesko ja missä. null = aikataulun mukaista markkinaa ei ole vielä ollut. */
  market: MarketPlace | null;
}

export interface MarketPlace { round: number; x: number; y: number }

export function createSceneItemState(): SceneItemState {
  return {
    takenInstanceIds: [],
    takeModeOverrides: [],
    thefts: [],
    droppedItems: [],
    nextDroppedItemId: 1,
  };
}

export interface CampaignPlayer extends Progression {
  gender: PlayerGender;
  /** 100 = kylläinen, 0 = nääntynyt. Kylläisyys ei itsessään tapa. */
  satiety: number;
  inventory: Inventory;
  equipment: Equipment;
  /** Pikanäppäinten 1–5 asetyyppiviitteet. Ne eivät siirrä esineitä eivätkä lisää kapasiteettia. */
  weaponQuickSlots: WeaponQuickSlots;
  /** Pitkäkestoiset efektit (siunaukset, kiroukset), `longEffects.ts`. Luetaan sallivasti; puuttuva = tyhjä. */
  effects: ActiveLongEffect[];
  /** Käytössä olevan kilven kunto 0–1 (`equipment.offHand`). Puuttuva = ehjä. Luetaan sallivasti. */
  offHandCondition?: number;
  mainHandRune?: WeaponRune;
}

export interface CampaignState {
  schemaVersion: typeof CAMPAIGN_SCHEMA_VERSION;
  world: CampaignWorld;
  player: CampaignPlayer;
  /** Maailmamoottorin liput ja laskurit: oma versioitu lohkonsa, luetaan sallivasti. */
  engine: EngineState;
  marketStock?: MarketStockSave;
  /** Kotitalon kätkön tavarat (`homeCache.ts`). Puuttuva = pelaaja ei ole vielä siirtänyt mitään. Luetaan sallivasti. */
  homeCache?: ItemStack[];
  /** Kesken oleva herääminen häviön jälkeen (`defeat.ts`). Puuttuva = ei heräämistä. */
  wake?: WakeState;
  /** Ryöstäjien viemät varusteet: seuraavien väijytysten soturit kantavat niitä (`defeat.ts`). */
  stolenGear?: ItemStack[];
}

export interface CampaignStart {
  mapId?: string;
  width?: number;
  height?: number;
  x?: number;
  y?: number;
  discovered?: readonly boolean[];
  knownSiteIds?: readonly string[];
  worldSeed?: number;
  siteInstances?: readonly SiteInstance[];
  huntCycle?: number;
}

/**
 * Uusi kampanja alkaa kolmella rieskalla, jousella ja täydellä nuolipinolla. Keihään saa myöhemmin
 * Kalevalan sepältä ja säärisuojat markkinoilta.
 */
export function createCampaign(start: CampaignStart = {}): CampaignState {
  const width = start.width ?? 30;
  const height = start.height ?? 30;
  const x = start.x ?? Math.floor(width / 2);
  const y = start.y ?? Math.floor(height / 2);
  const discovered = start.discovered ? [...start.discovered] : Array<boolean>(width * height).fill(false);
  const knownSiteIds = start.knownSiteIds ? [...new Set(start.knownSiteIds)] : [];
  if (discovered.length !== width * height) throw new Error("Paljastetun kartan koko ei vastaa karttaa");
  if (!validKnownSiteIds(knownSiteIds)) throw new Error("Tunnettujen paikkojen lista ei ole kelvollinen");
  if (x < 0 || y < 0 || x >= width || y >= height) throw new Error("Aloituspaikka ei ole kartalla");
  return {
    schemaVersion: CAMPAIGN_SCHEMA_VERSION,
    world: {
      mapId: start.mapId ?? "prototype",
      width,
      height,
      x,
      y,
      discovered,
      knownSiteIds,
      worldMinutes: 0,
      sceneItems: createSceneItemState(),
      worldSeed: start.worldSeed ?? 0,
      siteInstances: (start.siteInstances ?? []).map((instance) => ({ ...instance })),
      huntCycle: start.huntCycle ?? -1,
      market: null,
    },
    player: {
      xp: 0,
      attributes: { strength: 1, resilience: 1, will: 1 },
      discoveries: [],
      gender: "male",
      satiety: SATIETY_MAX,
      inventory: {
        backpack: null,
        stacks: [
          { itemId: "barley_flatbread", quantity: 3 },
          { itemId: "bow", quantity: 1 },
          { itemId: "arrow", quantity: ARROW_STACK },
        ],
      },
      equipment: {
        head: null,
        torso: null,
        hands: null,
        legs: null,
        feet: "leather_shoes",
        mainHand: "sword",
        offHand: "round_shield",
      },
      weaponQuickSlots: defaultWeaponQuickSlots(),
      effects: [],
    },
    engine: createEngineState(),
  };
}

/**
 * Lisää määrän inventaarioon atomisesti. Vajaat pinot täytetään ensin ja tarvittaessa
 * luodaan useita saman esinelajin pinoja. null tarkoittaa, ettei koko määrä mahdu.
 */
export function tryAddItem(inventory: Inventory, itemId: ItemId, quantity: number, condition?: number, rune?: WeaponRune): Inventory | null {
  const def = ITEMS[itemId];
  if (!def || !Number.isInteger(quantity) || quantity < 1) return null;
  if (def.storageCapacity !== undefined) {
    if (quantity !== 1 || inventory.backpack !== null) return null;
    return { backpack: itemId, stacks: inventory.stacks.map((stack) => ({ ...stack })) };
  }
  const stacks = inventory.stacks.map((stack) => ({ ...stack }));
  let remaining = quantity;
  for (const stack of stacks) {
    if (stack.itemId !== itemId || stack.quantity >= def.stackMax) continue;
    const add = Math.min(remaining, def.stackMax - stack.quantity);
    stack.quantity += add;
    remaining -= add;
    if (remaining === 0) return { backpack: inventory.backpack, stacks };
  }
  while (remaining > 0 && stacks.length < inventoryCapacity(inventory)) {
    const add = Math.min(remaining, def.stackMax);
    stacks.push({ itemId, quantity: add, ...(def.wears ? conditionField(condition) : {}), ...(rune && isMainHand(itemId) && { rune }) });
    remaining -= add;
  }
  return remaining === 0 ? { backpack: inventory.backpack, stacks } : null;
}

export function itemHasTag(itemId: ItemId, tag: ItemTag): boolean {
  return ITEMS[itemId].tags?.includes(tag) === true;
}

/** Tietyn tyypin esineiden yhteismäärä inventaariossa (esim. kaikki liha). */
export function taggedItemCount(inventory: Inventory, tag: ItemTag): number {
  return inventory.stacks.reduce((sum, stack) => sum + (itemHasTag(stack.itemId, tag) ? stack.quantity : 0), 0);
}

/**
 * Ottaa määrän tietyn tyypin esineitä atomisesti, esinelaji kerrallaan siinä järjestyksessä kuin lajit
 * ovat `ITEMS`issä (sama tulos joka kerta). null tarkoittaa, ettei niitä ole tarpeeksi.
 */
export function tryRemoveTagged(inventory: Inventory, tag: ItemTag, quantity: number): Inventory | null {
  if (!Number.isInteger(quantity) || quantity < 1 || taggedItemCount(inventory, tag) < quantity) return null;
  let current = inventory;
  let remaining = quantity;
  for (const itemId of Object.keys(ITEMS) as ItemId[]) {
    if (remaining === 0 || !itemHasTag(itemId, tag)) continue;
    const have = current.stacks.reduce((sum, stack) => sum + (stack.itemId === itemId ? stack.quantity : 0), 0);
    const take = Math.min(have, remaining);
    if (take === 0) continue;
    const next = tryRemoveItem(current, itemId, take);
    if (!next) return null;
    current = next;
    remaining -= take;
  }
  return remaining === 0 ? current : null;
}

/** Esinelajin yhteismäärä kaikissa pinoissa. */
export function itemCount(inventory: Inventory, itemId: ItemId): number {
  return inventory.stacks.reduce((sum, stack) => sum + (stack.itemId === itemId ? stack.quantity : 0), 0);
}

/** Lisää enintään `quantity` kappaletta, niin monta kuin mahtuu (poimitut nuolet ruhosta). */
export function addUpTo(inventory: Inventory, itemId: ItemId, quantity: number): { inventory: Inventory; added: number } {
  for (let n = quantity; n > 0; n--) {
    const next = tryAddItem(inventory, itemId, n);
    if (next) return { inventory: next, added: n };
  }
  return { inventory, added: 0 };
}

/** Jousi on mukana: pikavalinta 5 ja X toimivat vain silloin. */
export function hasBow(state: CampaignState): boolean {
  return itemCount(state.player.inventory, "bow") > 0;
}

/** Ruoka on esine, joka ravitsee (`satietyGain`): lihat, kalat ja rieskat. */
export function isFood(itemId: ItemId): boolean {
  return (ITEMS[itemId].satietyGain ?? 0) > 0;
}

/** Inventaario ilman ainuttakaan ruokaa (väijytyksessä kaatuneelta viedään ruoat). Muut pinot säilyvät
 *  järjestyksessään; säilytysesine (tuohikontti) jää paikalleen. */
export function withoutFood(inventory: Inventory): Inventory {
  return { backpack: inventory.backpack, stacks: inventory.stacks.filter((stack) => !isFood(stack.itemId)).map((stack) => ({ ...stack })) };
}

/** Nimen perusteella saa kuluttaa vain tavallisia kappaleita. Riimuase valitaan aina yksilönä. */
export function tryRemoveItem(inventory: Inventory, itemId: ItemId, quantity: number): Inventory | null {
  if (!Number.isInteger(quantity) || quantity < 1) return null;
  if (ITEMS[itemId].storageCapacity !== undefined) {
    if (quantity !== 1 || inventory.backpack !== itemId || inventory.stacks.length > BASE_INVENTORY_CAPACITY) return null;
    return { backpack: null, stacks: inventory.stacks.map((stack) => ({ ...stack })) };
  }
  const have = inventory.stacks.reduce((sum, stack) => sum + (stack.itemId === itemId && !stack.rune ? stack.quantity : 0), 0);
  if (have < quantity) return null;
  let remaining = quantity;
  const stacks: ItemStack[] = [];
  // Tyhjennetään viimeisin pino ensin, jotta täydet pinot säilyvät.
  for (let i = inventory.stacks.length - 1; i >= 0; i--) {
    const stack = inventory.stacks[i];
    if (stack.itemId !== itemId || stack.rune || remaining === 0) { stacks.unshift({ ...stack }); continue; }
    const take = Math.min(remaining, stack.quantity);
    remaining -= take;
    if (stack.quantity - take > 0) stacks.unshift({ ...stack, quantity: stack.quantity - take });
  }
  return { backpack: inventory.backpack, stacks };
}

/** Vangilta saatu ylimääräinen jousi ei lukitse paikkaa repusta. Viimeinen on edelleen suojattu. */
export function canDiscardStack(inventory: Inventory, index: number): boolean {
  const stack = inventory.stacks[index];
  return !!stack && (!ITEMS[stack.itemId].essential
    || (stack.itemId === "bow" && itemCount(inventory, "bow") > stack.quantity));
}

/**
 * Tuhoaa yhden näkyvän tavarapaikan koko pinon. Indeksi yksilöi juuri valitun pinon myös silloin,
 * kun samaa esinettä on useassa paikassa. Reppupaikka ei kuulu tähän operaatioon.
 */
export function discardInventoryStack(inventory: Inventory, stackIndex: number): Inventory | null {
  if (!Number.isInteger(stackIndex) || stackIndex < 0 || stackIndex >= inventory.stacks.length) return null;
  if (!canDiscardStack(inventory, stackIndex)) return null;
  return {
    backpack: inventory.backpack,
    stacks: inventory.stacks.filter((_, index) => index !== stackIndex).map((stack) => ({ ...stack })),
  };
}

/**
 * Siirtää pinosta enintään annetun määrän saman esineen pinoon tai ensimmäiseen vapaaseen paikkaan.
 * Vajaa kohdepino täytetään pinorajaan asti ja ylijäämä jää lähteeseen. Tyhjät paikat ovat listan lopussa.
 */
export function moveInventoryStack(
  inventory: Inventory, fromIndex: number, toIndex: number, quantity?: number,
): Inventory | null {
  const { stacks } = inventory;
  if (!Number.isInteger(fromIndex) || fromIndex < 0 || fromIndex >= stacks.length
    || !Number.isInteger(toIndex) || toIndex < 0 || toIndex > stacks.length || toIndex === fromIndex) return null;
  const source = stacks[fromIndex];
  const target = stacks[toIndex];
  const requested = quantity ?? source.quantity;
  if (!Number.isInteger(requested) || requested < 1 || requested > source.quantity) return null;
  if (target) {
    if (source.itemId !== target.itemId || itemCondition(source) !== itemCondition(target)) return null;
  } else if (stacks.length >= inventoryCapacity(inventory)) {
    return null;
  }
  const transferred = Math.min(requested, ITEMS[source.itemId].stackMax - (target?.quantity ?? 0));
  if (transferred <= 0) return null;

  const next = [...stacks];
  next[toIndex] = { ...(target ?? source), quantity: (target?.quantity ?? 0) + transferred };
  if (transferred === source.quantity) next.splice(fromIndex, 1);
  else next[fromIndex] = { ...source, quantity: source.quantity - transferred };
  return { ...inventory, stacks: next };
}

/** Ottaa yksilöllisen varusteen valitusta paikasta. Pikavalinta suosii riimuasetta tai ehjintä kilpeä. */
function takeEquipment(inventory: Inventory, itemId: ItemId, stackIndex?: number): { inventory: Inventory; condition: number; rune?: WeaponRune } | null {
  let index = stackIndex ?? -1;
  if (stackIndex === undefined) {
    inventory.stacks.forEach((stack, i) => {
      if (stack.itemId === itemId && (index === -1 || (stack.rune && !inventory.stacks[index].rune) || itemCondition(stack) > itemCondition(inventory.stacks[index]))) index = i;
    });
  }
  const stack = inventory.stacks[index];
  if (!stack || stack.itemId !== itemId) return null;
  return {
    condition: itemCondition(stack), rune: stack.rune,
    inventory: { backpack: inventory.backpack, stacks: inventory.stacks.filter((_, i) => i !== index).map((s) => ({ ...s })) },
  };
}

export function sceneItemTakeMode(state: CampaignState, item: Pick<SceneItemDefinition, "instanceId" | "takeMode">): TakeMode {
  return state.world.sceneItems.takeModeOverrides.find((entry) => entry.instanceId === item.instanceId)?.takeMode
    ?? item.takeMode;
}

/** Dialogi tai tapahtuma voi muuttaa ottamisen luvan muuttamatta staattista kohtaustietoa. */
export function setSceneItemTakeMode(state: CampaignState, instanceId: string, takeMode: TakeMode): CampaignState {
  const previous = state.world.sceneItems.takeModeOverrides;
  const existing = previous.find((entry) => entry.instanceId === instanceId);
  if (existing?.takeMode === takeMode) return state;
  const takeModeOverrides = existing
    ? previous.map((entry) => entry.instanceId === instanceId ? { instanceId, takeMode } : { ...entry })
    : [...previous.map((entry) => ({ ...entry })), { instanceId, takeMode }];
  return withSceneItems(state, { ...state.world.sceneItems, takeModeOverrides });
}

export type TakeSceneItemResult =
  | { state: CampaignState; status: "taken"; takeMode: TakeMode; theft: TheftRecord | null }
  | { state: CampaignState; status: "already-taken" | "inventory-full" };

/**
 * Siirtää staattisen maailmanesineen inventaarioon yhtenä muuttumattomana operaationa.
 * Varkaus ei estä ottamista, vaan tallentaa myöhempien seurausten tarvitseman faktan.
 */
export function tryTakeSceneItem(state: CampaignState, item: SceneItemDefinition): TakeSceneItemResult {
  if (state.world.sceneItems.takenInstanceIds.includes(item.instanceId)) {
    return { state, status: "already-taken" };
  }
  const inventory = tryAddItem(state.player.inventory, item.itemId, item.quantity, item.condition, item.rune);
  if (!inventory) return { state, status: "inventory-full" };
  const takeMode = sceneItemTakeMode(state, item);
  const theft: TheftRecord | null = takeMode === "theft" ? {
    type: "theft",
    instanceId: item.instanceId,
    siteId: item.siteId,
    itemId: item.itemId,
    quantity: item.quantity,
    ...(item.ownerId ? { ownerId: item.ownerId } : {}),
    atWorldMinutes: state.world.worldMinutes,
  } : null;
  const sceneItems: SceneItemState = {
    ...state.world.sceneItems,
    takenInstanceIds: [...state.world.sceneItems.takenInstanceIds, item.instanceId],
    takeModeOverrides: state.world.sceneItems.takeModeOverrides.map((entry) => ({ ...entry })),
    thefts: theft ? [...state.world.sceneItems.thefts.map((entry) => ({ ...entry })), theft]
      : state.world.sceneItems.thefts.map((entry) => ({ ...entry })),
    droppedItems: state.world.sceneItems.droppedItems.map((entry) => ({ ...entry })),
  };
  return {
    status: "taken",
    takeMode,
    theft,
    state: {
      ...state,
      world: { ...state.world, sceneItems },
      player: { ...state.player, inventory },
    },
  };
}

function withSceneItems(state: CampaignState, sceneItems: SceneItemState): CampaignState {
  return { ...state, world: { ...state.world, sceneItems } };
}

/** Vaihtaa karttasankarin ulkoasun muuttamatta matkan muuta tilaa. */
export function setPlayerGender(state: CampaignState, gender: PlayerGender): CampaignState {
  if (state.player.gender === gender) return state;
  return { ...state, player: { ...state.player, gender } };
}

/** Syö yhden ruuan valitusta pinosta tai ilman indeksiä ensimmäisestä vastaavasta pinosta. */
export function consumeFood(state: CampaignState, itemId: FoodId, stackIndex?: number): { state: CampaignState; consumed: boolean } {
  const def = ITEMS[itemId];
  const { inventory } = state.player;
  const index = stackIndex ?? inventory.stacks.findIndex((stack) => stack.itemId === itemId && stack.quantity > 0);
  const stack = inventory.stacks[index];
  if (state.player.satiety >= SATIETY_MAX || stack?.itemId !== itemId || stack.quantity < 1 || def.satietyGain === undefined) {
    return { state, consumed: false };
  }
  const stacks = [...inventory.stacks];
  if (stack.quantity === 1) stacks.splice(index, 1);
  else stacks[index] = { ...stack, quantity: stack.quantity - 1 };
  return {
    consumed: true,
    state: {
      ...state,
      player: {
        ...state.player,
        satiety: clamp(state.player.satiety + def.satietyGain, 0, SATIETY_MAX),
        inventory: { ...inventory, stacks },
      },
    },
  };
}

/** Vaihtaa paperinuken kädessä olevan esineen. Varusteiden omistajuus ratkaistaan UI:ssa. */
export function setEquipped(state: CampaignState, slot: keyof Equipment, itemId: EquipmentItemId | null): CampaignState {
  if (itemId !== null && ITEMS[itemId].equipmentSlot !== slot) return state;
  const player = { ...state.player, equipment: { ...state.player.equipment, [slot]: itemId } };
  if (slot === "offHand") delete player.offHandCondition;
  if (slot === "mainHand") delete player.mainHandRune;
  return { ...state, player } as CampaignState;
}

/** Käytössä olevan kilven kunto 0–1. */
export function offHandCondition(state: CampaignState): number {
  return state.player.equipment.offHand ? state.player.offHandCondition ?? 1 : 0;
}

/**
 * Kirjaa käytössä olevan kilven kunnon. Nolla tarkoittaa hajonnutta kilpeä: se poistuu kädestä
 * eikä palaa tavaroihin.
 */
export function withOffHandCondition(state: CampaignState, condition: number): CampaignState {
  if (!state.player.equipment.offHand) return state;
  const player = { ...state.player };
  if (condition <= 0) {
    player.equipment = { ...player.equipment, offHand: null };
    delete player.offHandCondition;
    return { ...state, player };
  }
  const field = conditionField(condition);
  if (field.condition === state.player.offHandCondition) return state;
  delete player.offHandCondition;
  return { ...state, player: { ...player, ...(field.condition !== undefined && { offHandCondition: field.condition }) } };
}

export type EquipmentChangeStatus = "equipped" | "unequipped" | "missing-item" | "inventory-full" | "incompatible";
export interface EquipmentChangeResult {
  state: CampaignState;
  status: EquipmentChangeStatus;
}

/**
 * Siirtää inventaariossa olevan varusteen paperinukelle atomisesti. Nykyinen varuste
 * palautuu tavaroihin; keihäs siirtää samalla kilven pois kädestä. Epäonnistuminen ei
 * muuta kampanjaa osittain.
 */
export function tryEquipItem(state: CampaignState, itemId: EquipmentItemId, stackIndex?: number): EquipmentChangeResult {
  const slot = ITEMS[itemId].equipmentSlot;
  if (!slot) return { state, status: "incompatible" };
  const worn = takeEquipment(state.player.inventory, itemId, stackIndex);
  let inventory = worn?.inventory;
  if (!inventory) return { state, status: "missing-item" };
  const equipment = { ...state.player.equipment };
  const previous = equipment[slot];
  equipment[slot] = itemId as never;
  if (!combatLoadout(equipment)) return { state, status: "incompatible" };
  if (previous) {
    const next = tryAddItem(inventory, previous, 1, slot === "offHand" ? state.player.offHandCondition : undefined,
      slot === "mainHand" ? state.player.mainHandRune : undefined);
    if (!next) return { state, status: "inventory-full" };
    inventory = next;
  }
  const player = { ...state.player, inventory, equipment };
  if (slot === "mainHand") {
    delete player.mainHandRune;
    if (worn?.rune) player.mainHandRune = worn.rune;
  }
  if (slot === "offHand") {
    delete player.offHandCondition;
    const field = conditionField(worn?.condition);
    if (field.condition !== undefined) player.offHandCondition = field.condition;
  }
  return { status: "equipped", state: { ...state, player } };
}

/** Siirtää varusteen tavaroihin. Pääasetta ei voi vielä riisua, koska 3D tarvitsee tuetun aseen. */
export function tryUnequipItem(state: CampaignState, slot: EquipmentSlot): EquipmentChangeResult {
  const itemId = state.player.equipment[slot];
  if (!itemId) return { state, status: "unequipped" };
  if (slot === "mainHand") return { state, status: "incompatible" };
  const inventory = tryAddItem(state.player.inventory, itemId, 1, slot === "offHand" ? state.player.offHandCondition : undefined);
  if (!inventory) return { state, status: "inventory-full" };
  const player = { ...state.player, inventory, equipment: { ...state.player.equipment, [slot]: null } };
  if (slot === "offHand") delete player.offHandCondition;
  return { status: "unequipped", state: { ...state, player } };
}

/** Yhden käden ase: kaikki paitsi pitkä keihäs, jota pidetään kahdella kädellä. */
function isOneHanded(item: Equipment["mainHand"]): boolean {
  return isMainHand(item) && item !== "spear";
}

/** Onko pääkädessä taivaanrautamiekka? */
/** Puettujen hansikkaiden väri 3D-mallille (fighter.ts GloveColour); ilman hansikkaita undefined. */
export function gloveColour(equipment: Pick<Equipment, "hands">): "brown" | "black" | undefined {
  return equipment.hands === "leather_gloves_black" ? "black" : equipment.hands === "leather_gloves" ? "brown" : undefined;
}

export function isSkyIron(equipment: Pick<Equipment, "mainHand">): boolean {
  return equipment.mainHand === "sky_iron_sword";
}

/** Onko pääkädessä Taaton neula? */
export function isNeedle(equipment: Pick<Equipment, "mainHand">): boolean {
  return equipment.mainHand === "taatto_needle";
}

/** Onko pääkädessä yhden käden lehtikeihäs? */
export function isLeafSpear(equipment: Pick<Equipment, "mainHand">): boolean {
  return equipment.mainHand === "leaf_spear";
}

/** Merkitsee hahmon ulkoasuun, mikä yhden käden ase pääkädessä on. */
export function setSwordLook(look: { skyIron?: boolean; needle?: boolean; leafSpear?: boolean }, equipment: Pick<Equipment, "mainHand">) {
  look.skyIron = isSkyIron(equipment);
  look.needle = isNeedle(equipment);
  look.leafSpear = isLeafSpear(equipment);
}

/** Voiko pelaaja valita pääkätensä esineeksi (onko se kädessä tai tavaroissa)? */
export function ownsMainHand(state: CampaignState, item: NonNullable<Equipment["mainHand"]>): boolean {
  return state.player.equipment.mainHand === item
    || state.player.inventory.stacks.some((stack) => stack.itemId === item);
}

/** Liittää omistetun aseen pikanäppäimeen 1–4 siirtämättä esinettä. Slotti 5 on aina jousi. */
export function assignWeaponQuickSlot(state: CampaignState, index: number, item: NonNullable<Equipment["mainHand"]>): CampaignState {
  if (!Number.isInteger(index) || index < 0 || index > 3
    || !isMainHand(item)
    || !ownsMainHand(state, item)) return state;
  const weaponQuickSlots = [...state.player.weaponQuickSlots] as WeaponQuickSlots;
  weaponQuickSlots[index] = item;
  return { ...state, player: { ...state.player, weaponQuickSlots } };
}

/** Aktivoi pikanäppäimen 1–4 atomisena varustevaihtona. Jousi käsitellään 3D-metsästysmoottorissa. */
export function activateWeaponQuickSlot(state: CampaignState, index: number): EquipmentChangeResult {
  const item = state.player.weaponQuickSlots[index];
  if (!item || item === "bow" || !ownsMainHand(state, item)) return { state, status: "missing-item" };
  if (state.player.equipment.mainHand === item) return { state, status: "equipped" };
  return tryEquipItem(state, item);
}

/** Muuntaa vain nykyisen 3D-moottorin tukemat käsi-varusteyhdistelmät Loadoutiksi. */
export function combatLoadout(equipment: Pick<Equipment, "mainHand" | "offHand">): Loadout | null {
  // Taivaanrautamiekka käyttää samaa miekan mallia ja otetta; ero on aseen arvoissa (`isSkyIron`).
  if (isOneHanded(equipment.mainHand) && equipment.offHand === "round_shield") return "sword_shield";
  if (isOneHanded(equipment.mainHand) && equipment.offHand === null) return "sword";
  if (equipment.mainHand === "spear") return "spear";
  return null;
}

export function serializeCampaign(state: CampaignState): string {
  return JSON.stringify(state);
}

/** Lukee JSON-merkkijonon tai jo parsitun arvon. Rikkinäinen tallennus ei pääse peliin. */
export function parseCampaign(value: unknown): CampaignState | null {
  let data: unknown = value;
  if (typeof value === "string") {
    try { data = JSON.parse(value); } catch { return null; }
  }
  if (!isRecord(data) || !validLegacyWorld(data.world)) return null;
  if (data.schemaVersion === CAMPAIGN_SCHEMA_VERSION
    && validKnownSiteIds(data.world.knownSiteIds)
    && validSceneItemState(data.world.sceneItems)
    && validPlayer(data.player)) {
    return cloneCampaign(data as unknown as ParsedCampaign);
  }
  return null;
}

type SiteGenerationFields = "worldSeed" | "siteInstances" | "huntCycle" | "market";
type LegacyCampaignWorld = Omit<CampaignWorld, "knownSiteIds" | "sceneItems" | SiteGenerationFields>;
type ParsedCampaignWorld = LegacyCampaignWorld & { knownSiteIds?: unknown; sceneItems?: unknown };

function validLegacyWorld(value: unknown): value is ParsedCampaignWorld {
  if (!isRecord(value) || typeof value.mapId !== "string" || value.mapId.length < 1 || value.mapId.length > 80) return false;
  const { width, height, x, y, worldMinutes, discovered } = value;
  if (!integerBetween(width, 1, 512) || !integerBetween(height, 1, 512)) return false;
  if (!integerBetween(x, 0, width - 1) || !integerBetween(y, 0, height - 1)) return false;
  if (!validWorldTime(worldMinutes)) return false;
  return Array.isArray(discovered)
    && discovered.length === width * height
    && discovered.every((cell) => typeof cell === "boolean");
}

function validKnownSiteIds(value: unknown): value is string[] {
  if (!Array.isArray(value) || value.length > 2_048) return false;
  const unique = new Set<string>();
  for (const siteId of value) {
    if (typeof siteId !== "string" || siteId.length < 1 || siteId.length > 80 || unique.has(siteId)) return false;
    unique.add(siteId);
  }
  return true;
}

function validSceneItemState(value: unknown): value is SceneItemState {
  if (!isRecord(value)
    || !Array.isArray(value.takenInstanceIds)
    || !Array.isArray(value.takeModeOverrides)
    || !Array.isArray(value.thefts)
    || !Array.isArray(value.droppedItems)
    || !integerBetween(value.nextDroppedItemId, 1, 1_000_000_000)) return false;
  if (value.takenInstanceIds.length > 4_096 || value.takeModeOverrides.length > 4_096
    || value.thefts.length > 4_096 || value.droppedItems.length > 1_024) return false;

  const takenIds = new Set<string>();
  for (const id of value.takenInstanceIds) {
    if (!validId(id, 160) || takenIds.has(id)) return false;
    takenIds.add(id);
  }

  const overrideIds = new Set<string>();
  for (const entry of value.takeModeOverrides) {
    if (!isRecord(entry) || !validId(entry.instanceId, 160) || !isTakeMode(entry.takeMode)
      || overrideIds.has(entry.instanceId)) return false;
    overrideIds.add(entry.instanceId);
  }

  const theftIds = new Set<string>();
  for (const theft of value.thefts) {
    if (!isRecord(theft) || theft.type !== "theft" || !validId(theft.instanceId, 160)
      || theftIds.has(theft.instanceId) || !validId(theft.siteId, 80) || !isItemId(theft.itemId)
      || !integerBetween(theft.quantity, 1, 999) || !validWorldTime(theft.atWorldMinutes)
      || (theft.ownerId !== undefined && !validId(theft.ownerId, 80))) return false;
    theftIds.add(theft.instanceId);
  }

  const droppedIds = new Set<string>();
  for (const dropped of value.droppedItems) {
    if (!isRecord(dropped) || !validId(dropped.instanceId, 160) || droppedIds.has(dropped.instanceId)
      || !validId(dropped.siteId, 80) || !isItemId(dropped.itemId)
      || !integerBetween(dropped.quantity, 1, 999) || dropped.takeMode !== "allowed"
      || !finiteCoordinate(dropped.x) || !finiteCoordinate(dropped.y) || !finiteCoordinate(dropped.z)
      || typeof dropped.yaw !== "number" || !Number.isFinite(dropped.yaw) || Math.abs(dropped.yaw) > Math.PI * 2) return false;
    droppedIds.add(dropped.instanceId);
  }
  return true;
}

function validPlayer(value: unknown): value is CampaignPlayer {
  if (!isRecord(value) || !isPlayerGender(value.gender)
    || typeof value.satiety !== "number" || !Number.isFinite(value.satiety)
    || value.satiety < 0 || value.satiety > SATIETY_MAX) return false;
  if (!validProgression(value) || !validInventory(value.inventory) || !validEquipment(value.equipment) || !validWeaponQuickSlots(value.weaponQuickSlots)) return false;
  return true;
}

function validInventory(value: unknown): value is Inventory {
  if (!isRecord(value) || !(value.backpack === null || isStorageItemId(value.backpack))
    || !Array.isArray(value.stacks) || value.stacks.length > MAX_INVENTORY_CAPACITY) return false;
  return value.stacks.every(validStack);
}

function validStack(stack: unknown): stack is ItemStack {
  return isRecord(stack) && isItemId(stack.itemId) && integerBetween(stack.quantity, 1, ITEMS[stack.itemId].stackMax);
}

/** Kätkön pinot: kelvoton pino pudotetaan, muu tallennus säilyy. Reput eivät kuulu pinoihin. */
function parseStoredStacks(value: readonly unknown[], max = BASE_INVENTORY_CAPACITY): ItemStack[] {
  return value.filter(validStack).filter(({ itemId }) => ITEMS[itemId].storageCapacity === undefined).slice(0, max)
    .map(({ itemId, quantity, condition, rune }) => parseStackCondition({ itemId, quantity, condition, rune }));
}

function validEquipment(value: unknown): value is Equipment {
  if (!isRecord(value)) return false;
  const main = value.mainHand;
  const off = value.offHand;
  if (!(value.head === null || value.head === "iron_helmet")
    || !(value.torso === null || value.torso === "ring_mail" || value.torso === "fine_ring_mail")
    || !(value.hands === null || value.hands === "leather_gloves" || value.hands === "leather_gloves_black")
    || !(value.legs === null || value.legs === "iron_greaves")
    || !(value.feet === null || value.feet === "leather_shoes" || value.feet === "hunter_shoes")) return false;
  if (!(main === null || isMainHand(main))
    || !(off === null || off === "round_shield")) return false;
  return combatLoadout({ mainHand: main, offHand: off }) !== null;
}


/**
 * Jäsennetty kampanja ennen sallivaa lukua: moottoriosiota ja paikkainstansseja ei ole vanhoissa
 * tallennuksissa, ja ne luetaan aina sallivasti (virheellinen osa pudotetaan, tallennus säilyy).
 */
type ParsedCampaign = Omit<CampaignState, "engine" | "world" | "player" | "marketStock" | "homeCache" | "wake" | "stolenGear"> & {
  engine?: unknown;
  wake?: unknown;
  stolenGear?: unknown;
  marketStock?: unknown;
  homeCache?: unknown;
  world: Omit<CampaignWorld, SiteGenerationFields> & { worldSeed?: unknown; siteInstances?: unknown; huntCycle?: unknown; market?: unknown };
  player: Omit<CampaignPlayer, "weaponQuickSlots"> & { weaponQuickSlots?: unknown };
};

/** Pudottaa virheelliset ja päällekkäiset instanssit; ei koskaan hylkää koko kampanjaa. */
export function parseSiteInstances(value: unknown, width: number, height: number): SiteInstance[] {
  if (!Array.isArray(value)) return [];
  const result: SiteInstance[] = [];
  const ids = new Set<string>();
  const cells = new Set<string>();
  for (const entry of value.slice(0, 32)) {
    if (!isRecord(entry) || !SITE_INSTANCE_KINDS.includes(entry.kind as SiteInstanceKind) || typeof entry.id !== "string"
      || !SITE_INSTANCE_ID_PATTERN.test(entry.id) || ids.has(entry.id)
      || !integerBetween(entry.x, 0, width - 1) || !integerBetween(entry.y, 0, height - 1)
      || cells.has(`${entry.x},${entry.y}`) || typeof entry.archer !== "boolean") continue;
    ids.add(entry.id);
    cells.add(`${entry.x},${entry.y}`);
    result.push({ id: entry.id, kind: entry.kind as SiteInstanceKind, x: entry.x as number, y: entry.y as number, archer: entry.archer });
  }
  return result;
}

function cloneCampaign(state: ParsedCampaign): CampaignState {
  const marketStock = parseMarketStock(state.marketStock);
  const wake = parseWake(state.wake, isItemId);
  return {
    schemaVersion: CAMPAIGN_SCHEMA_VERSION,
    ...(marketStock && { marketStock }),
    ...(Array.isArray(state.homeCache) && { homeCache: parseStoredStacks(state.homeCache) }),
    ...(wake && { wake }),
    ...(Array.isArray(state.stolenGear) && { stolenGear: parseStoredStacks(state.stolenGear, STOLEN_GEAR_MAX) }),
    world: {
      ...state.world,
      discovered: [...state.world.discovered],
      knownSiteIds: [...state.world.knownSiteIds],
      worldSeed: integerBetween(state.world.worldSeed, 0, 0xffffffff) ? state.world.worldSeed as number : 0,
      siteInstances: parseSiteInstances(state.world.siteInstances, state.world.width, state.world.height),
      // Salliva: puuttuva tai kelvoton jakso = alkuapajat arvotaan latauksessa uudelleen.
      huntCycle: integerBetween(state.world.huntCycle, -1, 1_000_000) ? state.world.huntCycle as number : -1,
      market: parseMarketPlace(state.world.market, state.world.width, state.world.height),
      sceneItems: {
        takenInstanceIds: [...state.world.sceneItems.takenInstanceIds],
        takeModeOverrides: state.world.sceneItems.takeModeOverrides.map((entry) => ({ ...entry })),
        thefts: state.world.sceneItems.thefts.map((entry) => ({ ...entry })),
        droppedItems: state.world.sceneItems.droppedItems.map((entry) => ({ ...entry })),
        nextDroppedItemId: state.world.sceneItems.nextDroppedItemId,
      },
    },
    player: {
      xp: state.player.xp,
      attributes: { ...state.player.attributes },
      discoveries: [...state.player.discoveries],
      ...(state.player.background ? { background: state.player.background } : {}),
      gender: state.player.gender,
      satiety: state.player.satiety,
      inventory: { backpack: state.player.inventory.backpack, stacks: state.player.inventory.stacks.map(parseStackCondition) },
      equipment: { ...state.player.equipment },
      weaponQuickSlots: parseWeaponQuickSlots(state.player.weaponQuickSlots, state.player.equipment.mainHand),
      effects: parseLongEffects((state.player as { effects?: unknown }).effects),
      ...parseOffHandCondition(state.player),
      ...(state.player.mainHandRune === "power" && { mainHandRune: "power" as const }),
    },
    // Moottoriosio luetaan aina sallivasti: tuntematon lippu pudotetaan, tallennus säilyy.
    engine: parseEngineState(state.engine),
  };
}

function parseMarketPlace(value: unknown, width: number, height: number): MarketPlace | null {
  if (!isRecord(value) || !integerBetween(value.round, -1, 1_000_000)
    || !integerBetween(value.x, 0, width - 1) || !integerBetween(value.y, 0, height - 1)) return null;
  return { round: value.round as number, x: value.x as number, y: value.y as number };
}

/** Kunto luetaan sallivasti: kelvoton arvo tai kulumaton esine = ehjä (kenttä pudotetaan). */
function parseStackCondition(stack: ItemStack): ItemStack {
  const { condition, rune, ...rest } = stack;
  if (rune === "power" && isMainHand(rest.itemId)) return { ...rest, rune };
  return ITEMS[rest.itemId].wears ? { ...rest, ...validConditionField(condition) } : rest;
}

function parseOffHandCondition(player: { equipment: Equipment; offHandCondition?: unknown }): { offHandCondition?: number } {
  if (!player.equipment.offHand) return {};
  const field = validConditionField(player.offHandCondition);
  return field.condition === undefined ? {} : { offHandCondition: field.condition };
}

/** Käytössä oleva tai tallennettu kilpi on aina ehjempi kuin nolla: hajonnut kilpi poistuu heti. */
function validConditionField(value: unknown): { condition?: number } {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? conditionField(value) : {};
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isItemId(value: unknown): value is ItemId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(ITEMS, value);
}

function isStorageItemId(value: unknown): value is StorageItemId {
  return isItemId(value) && ITEMS[value].storageCapacity !== undefined;
}

function isPlayerGender(value: unknown): value is PlayerGender {
  return value === "male" || value === "female";
}

function isQuickWeaponId(value: unknown): value is QuickWeaponId {
  return isMainHand(value) || value === "bow";
}

function validWeaponQuickSlots(value: unknown): value is WeaponQuickSlots {
  return Array.isArray(value) && value.length === 5
    && value.slice(0, 4).every((entry) => entry === null || (isQuickWeaponId(entry) && entry !== "bow"))
    && value[4] === "bow";
}

function parseWeaponQuickSlots(value: unknown, mainHand: Equipment["mainHand"]): WeaponQuickSlots {
  if (!validWeaponQuickSlots(value)) return defaultWeaponQuickSlots(mainHand);
  return [...value] as WeaponQuickSlots;
}

function isTakeMode(value: unknown): value is TakeMode {
  return value === "allowed" || value === "theft";
}

function validId(value: unknown, max: number): value is string {
  return typeof value === "string" && value.length >= 1 && value.length <= max;
}

function finiteCoordinate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 10_000;
}

/**
 * Maailman aika ja kaikki siitä otetut aikaleimat: ei-negatiivinen äärellinen luku. Kartan liike kuluttaa
 * päivän murto-osia, joten aika ei ole kokonaisluku. Sama tarkistus kaikille aikakentille, jotta aikaleima
 * ei voi kaataa tallennusta, jonka oma aika kelpaa.
 */
function validWorldTime(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function integerBetween(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
