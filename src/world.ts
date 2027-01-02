import * as THREE from "three";
import { setBloodLight, weatherBlood } from "./bloodLook";
import { groundSampler } from "./woundGround";
import { WoundCover } from "./woundCover";
import type { Loadout } from "./combat";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import forestUrl from "../assets/forest.glb?url";
import forestLodUrl from "../assets/forest_lod.glb?url";
import bushesUrl from "../assets/bushes.glb?url";
import homesteadUrl from "../assets/homestead.glb?url";
import householdUrl from "../assets/household.glb?url";
import yardUrl from "../assets/yard.glb?url";
import lakesideUrl from "../assets/lakeside.glb?url";
import shoreUrl from "../assets/shore.glb?url";
import firesUrl from "../assets/fires.glb?url";
import kotitaloUrl from "../assets/kotitalo.glb?url";
import muoriUrl from "../assets/muori.glb?url";
import muorinkotaUrl from "../assets/muorinkota.glb?url";
import paaleiriUrl from "../assets/paaleiri.glb?url";
import siskoUrl from "../assets/sisko.glb?url";
import lakeruinUrl from "../assets/lakeruin.glb?url";
import farmruinUrl from "../assets/farmruin.glb?url";
import isantaUrl from "../assets/isanta.glb?url";
import type { FatherState } from "./map/homeFather";
import type { FarmRaidPhase } from "./map/farmRaid";
import cairnfieldUrl from "../assets/cairnfield.glb?url";
import smithyUrl from "../assets/smithy.glb?url";
import smithfolkUrl from "../assets/smithfolk.glb?url";
import smithfolkChildUrl from "../assets/smithfolk_child.glb?url";
import sagehomeUrl from "../assets/sagehome.glb?url";
import rotkoUrl from "../assets/rotko.glb?url";
import runolaulajaUrl from "../assets/runolaulaja.glb?url";
import marketUrl from "../assets/market.glb?url";
import marketGoodsUrl from "../assets/market_goods.glb?url";
import largePackUrl from "../assets/large_pack.glb?url";
import marketBoatUrl from "../assets/market_boat.glb?url";
import marketfolkUrl from "../assets/marketfolk.glb?url";
import marketfolkFUrl from "../assets/marketfolk_f.glb?url";
import louhiUrl from "../assets/louhi.glb?url";
import villagersUrl from "../assets/villagers.glb?url";
import villagersFUrl from "../assets/villagers_f.glb?url";
import charactersUrl from "../assets/characters.glb?url";
import dogUrl from "../assets/animals/koira.glb?url";
import henUrl from "../assets/animals/kana.glb?url";
import pigUrl from "../assets/animals/possu.glb?url";
import fowlUrl from "../assets/animals/kukko_kana.glb?url";
import needlesDiffUrl from "../assets/ground/needles_diff.webp";
import needlesNorUrl from "../assets/ground/needles_nor.webp";
import mossDiffUrl from "../assets/ground/moss_diff.webp";
import mossNorUrl from "../assets/ground/moss_nor.webp";
import dirtDiffUrl from "../assets/ground/dirt_diff.webp";
import dirtNorUrl from "../assets/ground/dirt_nor.webp";
import { buildReliefMap, COLLISION, CollisionWorld, type ReliefMap } from "./collision";
import { noise2, rand } from "./noise";
import { ambushVariantForSite, isWideAmbushTerrain } from "./ambushTerrain";
import { wideLand } from "./ambushWide";
import { AMBUSH_BOG_POOLS, ambushBogMix, ambushBogPool, ambushEskerHeight, ambushEskerSourceX, ambushLayout } from "./ambushLandscape";
import { ESKER_BROWSE, eskerHeight, eskerSlope, kettleMix, ridgeMix, ridgeOffset, ridgeX } from "./esker";
import { BUSH_RADIUS, pickPlant, planUndergrowth, plantRadius } from "./undergrowth";
import { TRAIL_MASK_SIZE, TRAIL_MASK_SPAN, rasterizeTrails } from "./trailMask";
import { MARKET_TRAIL_BOULDER, sceneTrails } from "./sceneTrails";
import kirveetUrl from "../assets/kirveet.glb?url";
import matkamiesUrl from "../assets/matkamies.glb?url";
import matkanainenUrl from "../assets/matkanainen.glb?url";
import kulkukauppiasUrl from "../assets/kulkukauppias.glb?url";
import { travellerOutfit, travellerOutfitCount, type TravellerId } from "./travellerOutfit";
import type { MarketGuests } from "./map/marketSeason";
import { keepsGrass, quality, QUALITY, thinned, type QualityLevel } from "./quality";
import { loadGltfCopy } from "./modelCache";
import viperUrl from "../assets/animals/kyy.glb?url";
import suopursuUrl from "../assets/suopursu.glb?url";
import { preloadVillager, animalDebug, animalPose, clipVillager, dogGreetNext, folkBody, folkDebug, folkPath, equipVillagerSword, loadGltf, setFolkNav, spawnAnimal, spawnVillager, updateFolk, vanishVillager, villagerWorkState, type VillagerDef } from "./folk";
import type { ClipSet } from "./clipVillager";
import type { DogConfig, DogPlace } from "./dogLife";
import type { PigPen } from "./pigLife";
import { wrapAngle } from "./npcTurn";
import { NavGrid } from "./navGrid";
import { Routine, type Station } from "./folkRoutine";
import { SmithyBlanks, WoodChopping } from "./yardChores";
import { buildDreamWorld } from "./dreamWorld";
import { dreamStart } from "./dreamLayout";
import { t, type TextKey } from "./i18n";
import { addTalkable, removeTalkable } from "./interact";
import { pickSpot, planYardAnimals, type Circle, type Point, type Spot, type YardAnimals } from "./yardLife";
import { birdLevelAtDistance } from "./ambience";
import { parseAppRoute, SCENE_IDS, sceneKind, type SceneId } from "./app/route";
import { Forest, ScatterField, placeForestWall, type ScatterItem, type TreeSpot } from "./forest";
import { createBirds, type BirdsView } from "./engine/birds";
import { loadBirdGeometries } from "./engine/birdModels";
import { addFoliageFade } from "./engine/foliageFade";
import { BOG_GLSL, bogHole } from "./bogHole";
import { addRockVariation } from "./rockSurface";
import { AMBUSH_RX, AMBUSH_RZ, ambushRim, ambushShape, clampToWalkable, entrySpawn, sceneLayout, walkableDepth } from "./sceneLayout";
import { SMITHY_TRADE_SPOTS, planSmithyLife, type SmithyLifePlan } from "./smithyLife";
import { bellowsMotion, hammerMotion } from "./smithyMotion";
import { TRADE_GOODS, type StockItem, type TradeStock } from "./marketTradeStock";
import {
  SMITHY_ANGLE, SMITHY_RADIUS, SMITHY_SHIELDS_LOCAL, SMITHY_TABLE_LOCAL, SMITHY_TRADE_SMITH_LOCAL,
  SMITHY_WORK_LOCAL, smithyPoint,
} from "./smithyLayout";
import {
  CRAFT_CLOTH, FISH_HANGERS, FOOD_TABLE, MARKET_DOG, MARKET_FIRE, MARKET_GOODS, MARKET_GUARDS, MARKET_GUEST_PEOPLE, MARKET_HENS, MARKET_PEOPLE,
  MARKET_SQUARE, MARKET_STALLS, SHIP, SHIP_CARGO, SHIP_PITCH, STALL_ARMS, TRADER_CLOTH,
  type MarketPerson,
  localPoint, marketShoreZ, shipGround, shipLocal, shipPoint,
} from "./marketLayout";
import {
  COURT_STONES, COURT_STONE_RADIUS, RITE_BRONZE, RITE_STONE, SAGE_BENCH, SAGE_HILL, SAGE_HUT, SAGE_KANTELE, SAGE_PLAY, SAGE_SEAT_FORWARD, SAGE_SEAT_HEIGHT, SAGE_SING,
  SAGE_TABLE, SAGE_TABLE_BENCH, SAGE_TREES, sageHillMix,
} from "./sageHomeLayout";
import { SageRite, riteStations } from "./sageRite";
import {
  FARM_BOAT_X, FARM_CHILD_SPOTS, FARM_COOP, FARM_DOG_SPOTS, FARM_FIRE, FARM_FISH_RACK, FARM_FISH_TABLE, FARM_GOODS, FARM_HENS,
  FARM_HIDES, FARM_HOUSE, FARM_MASTER_SPOTS, FARM_MISTRESS_SPOTS, FARM_NET, FARM_PANEL_SCALE, FARM_PEN, FARM_PIGS, FARM_PIG_SHED, FARM_SAUNA, FARM_SEATS,
  FARM_SHORE_SHIFT, FARM_SLOPE, FARM_TABLE, FARM_TODDLER_SPOTS, FARM_TREES, FARM_TROUGH, farmLocal, penPanels, type Place,
} from "./lakeFarmLayout";
import { HERB_POOLS, HERB_PROPS, HERB_PLANT, VIPER_DEN, herbBogMix, herbHummock, herbRim } from "./herbBogLayout";
import { MUORI_FIRE, MUORI_HOMECOMING, MUORI_HOUSE, MUORI_PORCH, MUORI_RACK, MUORI_SEAT, MUORI_SPOTS, MUORI_WAKE_SPOTS, MUORI_TABLE, MUORI_TREES } from "./muoriLayout";
import { BARRICADES, CAMP_ARENA, CAMP_FIRES, CAMP_HOUSES, CAMP_PROPS, CAMP_STONE, CAMP_TREES, PRISON } from "./raiderCampLayout";
import { PYRE_TOP, buildBarkBundle, buildCloakRags, buildCloakStones, buildCoveredBody, buildGrave, buildMark, buildPyre, buildStonePile, buildSootPrints, buildTrunkMark, buildWallArrows } from "./homeProps";
import { buildShoreMarks } from "./shoreMarks";
import type { HomeClue } from "./world/homeDialogue";
import { FishDrying, PigFeeding, buildNet, buildTrough, withoutFirewood } from "./lakeFarmProps";
import { buildSummerSky, dimSunGlint, summerLighting, type SummerLighting } from "./summerLighting";
import {
  LIPPA_SHELTER_HALF, ROTKO_BOULDERS, ROTKO_FLOOR_SPRUCES, ROTKO_HEAD_Z, ROTKO_LIPPA, ROTKO_MOUTH_FACES, ROTKO_MOUTH_Z, ROTKO_SCREES,
  ROTKO_WALL_PLACEMENTS, ROTKO_WALLS, lippaCeiling, lippaLocal, rotkoCenter, rotkoEdge, rotkoFloor, rotkoHalfWidth, rotkoHeight,
} from "./rotkoLayout";
import { buildSummerRain, planSummerPuddles, puddleDepression, type SummerPuddle } from "./summerRain";
import type { SummerEnvironment } from "./world/summer";

// Taistelualueet kangasmetsässä: maasto, männyt, kuuset, koivut, varvut ja kivet
// sekä alueen oma keskus (nuotioaukion kota tai pihapiirin rakennukset). Mallit
// tulevat Blenderistä (assets/forest.glb, assets/homestead.glb); tämä tiedosto
// sijoittelee ne instansseina ja hoitaa valon, maaston ja tulen.

/** Taistelukehän säde; sama molemmilla alueilla. */
export const ARENA_RADIUS = 11;

export type ArenaId = SceneId;
export const ARENAS: Record<ArenaId, { name: string; desc: string }> = {
  clearing: { name: t("arena.clearing.name"), desc: t("arena.clearing.desc") },
  homestead: { name: t("arena.homestead.name"), desc: t("arena.homestead.desc") },
  yard: { name: t("arena.yard.name"), desc: t("arena.yard.desc") },
  lakeside: { name: t("arena.lakeside.name"), desc: t("arena.lakeside.desc") },
  lakeruin: { name: t("arena.lakeruin.name"), desc: t("arena.lakeruin.desc") },
  cairnfield: { name: t("arena.cairnfield.name"), desc: t("arena.cairnfield.desc") },
  smithy: { name: t("arena.smithy.name"), desc: t("arena.smithy.desc") },
  wilds: { name: t("arena.wilds.name"), desc: t("arena.wilds.desc") },
  esker: { name: t("arena.esker.name"), desc: t("arena.esker.desc") },
  ambush: { name: t("arena.ambush.name"), desc: t("arena.ambush.desc") },
  market: { name: t("arena.market.name"), desc: t("arena.market.desc") },
  sagehome: { name: t("arena.sagehome.name"), desc: t("arena.sagehome.desc") },
  lakefarm: { name: t("arena.lakefarm.name"), desc: t("arena.lakefarm.desc") },
  home: { name: t("arena.home.name"), desc: t("arena.home.desc") },
  muori: { name: t("arena.muori.name"), desc: t("arena.muori.desc") },
  dream: { name: t("arena.dream.name"), desc: t("arena.dream.desc") },
  herbbog: { name: t("arena.herbbog.name"), desc: t("arena.herbbog.desc") },
  raidercamp: { name: t("arena.raidercamp.name"), desc: t("arena.raidercamp.desc") },
  rotko: { name: t("arena.rotko.name"), desc: t("arena.rotko.desc") },
};
const ARENA_STORE = "laulun-miekka.arena.v1";

function isArena(v: string | null): v is ArenaId {
  return v !== null && (SCENE_IDS as readonly string[]).includes(v);
}

function savedArena(): ArenaId {
  try {
    const v = localStorage.getItem(ARENA_STORE);
    if (isArena(v)) return v;
  } catch { /* muisti ei käytössä */ }
  return "clearing";
}

function requestedArena(): ArenaId | null {
  try {
    const value = new URL(location.href).searchParams.get("scene");
    // Vanha osoite: pääleiri oli ennen samassa kohtauksessa kuin vihjeleirit (sama muunnos route.ts:ssä).
    if (value === "clearing" && new URL(location.href).searchParams.get("site") === "camp") return "raidercamp";
    return isArena(value) ? value : null;
  } catch { return null; }
}

/** Tallentaa valinnan; se tulee voimaan, kun sivu ladataan uudelleen (maailma rakennetaan kerran). */
export function saveArena(id: ArenaId): boolean {
  try { localStorage.setItem(ARENA_STORE, id); return true; } catch { return false; }
}

/** Tällä latauksella käytössä oleva alue. */
export const ARENA: ArenaId = requestedArena() ?? savedArena();
/**
 * Pihakohtauksen instanssi (V3): sama `yard`-kohtaus ajetaan usealle kartan pihalle, ja instanssi
 * määrää esineiden tunnisteiden etuliitteen ("yard", "yard-b") sekä sen, onko jousineito paikalla.
 * `scene3d.ts` asettaa arvon kampanjan paikkainstanssista ennen maailman rakentamista.
 */
export const siteInstance = { id: "yard", archer: true };
/** Pihan emännän tunniste: jousineidon talossa `emanta`, toisessa `emanta_b` (myös pöydän ruoan omistaja). */
export function yardHousewifeId() { return siteInstance.archer ? "emanta" : "emanta_b"; }
export function setSiteInstance(next: { id: string; archer: boolean }) {
  siteInstance.id = next.id;
  siteInstance.archer = next.archer;
}

/**
 * Pihan pysyvä tila `scene3d.ts`:ltä: terve ja parannettu jousineito seisovat, haavoittunut makaa
 * vuoteella ja kuollutta ei enää ole pihassa. Parannettu/kuollut menevät haavoittumislipun edelle.
 */
export const yardState = { archerHealed: false, archerDead: false, archerWounded: false, urhoSwordGiven: false,
  /** Maatilan hyökkäys (`map/farmRaid.ts`): vain urhon talossa muu kuin "peace". */
  raid: "peace" as FarmRaidPhase, urhoDead: false, isantaDead: false,
  /** Savutesti `&isanta=1`: isäntä on varmasti kotona. */
  isantaHome: false,
  /** Poltetun talon emäntä asuu nyt tässä (jousineidon) talossa. */
  neighborHere: false };

/** Tämän markkinan satunnaiset kävijät `scene3d.ts`:ltä (`map/marketSeason.ts`). */
export const marketState: { guests: MarketGuests; urho: boolean; /** Talojen miehet vartiossa. */ guards: boolean } = {
  urho: true, guards: false,
  guests: { peddlers: 0, apprentice: true, man: false, woman: false, lookSeed: 0 },
};

/** Vihjeleiri käyttää nuotioaukiota, mutta sen nuotio sammuu tyhjänä ja voiton jälkeen. */
export const raiderCampState = { active: false, occupied: false, defeated: false };
const raidFireOut = () => yardState.raid === "lost" || raiderCampState.active && (!raiderCampState.occupied || raiderCampState.defeated);

/** Makaavan jousineidon jalkojen kohta vuoteella (vartalo ulottuu juuresta pielukseen päin, +X). */
const archerLyingAt = () => { const [x, z] = fromLocal(BED, -0.8, 0); return { x, z, yaw: BED.yaw - Math.PI / 2 }; };
/** Vuoteen etelälaita pihan keskustaan päin: tähän neito nousee, kun hänet parannetaan kesken käynnin. */
const archerBedside = () => {
  const [x, z] = fromLocal(BED, -0.1, 1.0);
  return { x, z, yaw: Math.atan2(-0.5 - x, 3 - z) };
};
/** Parannetun jousineidon paikka tällä käynnillä (`populateYardLife` arpoo sen myöhemmillä käynneillä). */
let archerStand: { x: number; z: number; yaw: number } | null = null;
const archerStandingAt = () => archerStand ?? archerBedside();
/** Puhepiste: makaavalla vuoteen keskellä (vartalon kohdalla), seisovalla hänen paikallaan. */
const archerTalkAt = (standing: boolean) => standing ? archerStandingAt() : { x: BED.x, z: BED.z };

/**
 * Jousineito pihassa: loukkaantuneena selällään vuoteella nuotion ääressä (ilman jousta) tai terveenä/parannettuna
 * seisomassa jousi kädessä. Sama tunniste "jousineito" molemmille, jotta `vanishVillager` löytää hänet.
 */
function spawnArcher(scene: THREE.Scene, standing: boolean): Promise<void> {
  if (!standing) {
    const { x, z, yaw } = archerLyingAt();
    return spawnVillager(scene, {
      id: "jousineito", url: villagersFUrl, character: "jousineito", x, y: groundHeight(BED.x, BED.z) + BED_TOP, z, yaw, scale: 0.95, lying: true,
    });
  }
  const { x, z, yaw } = archerStandingAt();
  return spawnVillager(scene, {
    id: "jousineito", url: villagersFUrl, character: "jousineito", x, y: groundHeight(x, z), z, yaw, scale: 0.95,
    armL: { upper: [0.16, -1, 0.06], fore: [0.12, -0.25, 1] },
    prop: { name: "jousi", hand: "L", kind: "bow", grip: GRIP_FEMALE_L },
  });
}

/** Jousineidon puhuteltavuus ja este. Makaavalla este on vuode itse, seisovalla oma ympyrä. */
function placeArcherPresence(collision: CollisionWorld, standing: boolean) {
  removeTalkable("jousineito");
  const at = archerTalkAt(standing);
  addTalkable({ id: "jousineito", x: at.x, z: at.z, name: t("folk.jousineito") });
  if (standing) collision.add({ id: "folk:jousineito", kind: "circle", x: at.x, z: at.z, radius: 0.38, blocksMovement: true, blocksMelee: false });
}

/**
 * Hahmon tilan vaihto kesken kohtauksen (moottorin `setNpcState`-toimi). Nyt vain jousineito:
 * "healed" = nousee seisomaan vuoteen viereen; "dead" = jää vuoteelle eikä hänelle voi enää puhua.
 */
export function setNpcStateInScene(scene: THREE.Scene, collision: CollisionWorld, npcId: string, state: string): boolean {
  if (npcId === "urho" && state === "armed") { yardState.urhoSwordGiven = true; return equipVillagerSword("urho"); }
  if (npcId === "runolaulaja") return state === "leadToStones" && !!rite?.lead();
  if (npcId !== "jousineito") return false;
  if (state === "dead") return removeTalkable("jousineito");
  if (state !== "healed" || !vanishVillager("jousineito", true)) return false;
  archerStand = archerBedside();        // nousee vuoteeltaan juuri siihen viereen
  void spawnArcher(scene, true);
  placeArcherPresence(collision, true);
  return true;
}

/**
 * Kalmiston tila `scene3d.ts`:ltä ennen rakennusta: onko tämä Louhen kalmisto (`cairnfield`; uhrikalmistolla
 * `cairn-b` häntä ei ole) ja onko Louhi karkotettu (`louhi.banished`), jolloin häntä ei luoda.
 */
export const cairnState = { louhiHere: true, louhiBanished: false };

/**
 * Poistaa hahmon kesken kohtauksen (moottorin `removeNpc`-toimi): kyläläinen vaipuu näkyvistä,
 * este poistuu käytöstä ja hahmolle ei voi enää puhua. Palauttaa true, jos jokin poistettiin.
 */
export function removeNpcFromScene(npcId: string, collision: CollisionWorld): boolean {
  const gone = vanishVillager(npcId);
  const blocked = collision.disable(`folk:${npcId}`);
  const talk = removeTalkable(npcId);
  return gone || blocked || talk;
}

/** Rauhallinen paikka: kohtaus alkaa ilman vastustajia. Paikka voi silti muuttua vihamieliseksi,
 *  koska vastustajat tuo kohtaus (Encounter), ei paikka. */
const arenaRoute = parseAppRoute(location.href);
export const ARENA_PEACEFUL = sceneKind(ARENA, arenaRoute.mode === "scene" ? arenaRoute.site : null) === "friendly";
/** Pihan rakennukset, aita ja portti ovat yhteiset taistelupihalle ja rauhalliselle pihalle. */
const HAS_YARD = ARENA === "homestead" || ARENA === "yard";
/** Sepän aidattu pihapiiri: oma sommittelu, paja ja työväki. */
const SMITHY_SITE = ARENA === "smithy";
/** Järven ranta: mökki, laituri ja vesi (lakeside.glb). */
/** Kotiranta: sama palanut rantapiha, mutta sankarin oma koti jälkineen (homeProps.ts) ja veneineen. */
const HOME = ARENA === "home";
const LAKESIDE = ARENA === "lakeside" || ARENA === "lakeruin" || HOME;
/** Kalmisto: kalliokumpu järven rannalla (cairnfield.glb), ei mökkiä, laituria eikä tulta. */
const CAIRN = ARENA === "cairnfield";
/** Rantamarkkinat: kauppalaiva rantaan vedettynä, kojut rantaniityllä (marketLayout.ts). */
const MARKET = ARENA === "market";
/** Koivuranta (lakeFarmLayout.ts): kolmas talo koivikossa rinteen ja järven välissä. */
const FARM = ARENA === "lakefarm";
/** Järvi ja kaukoranta: sama vesi ja maastonmuoto rantakohtauksilla, kalmistolla, markkinoilla ja Koivurannassa. */
export const LAKE = LAKESIDE || CAIRN || MARKET || FARM;
/** Sama ranta tuhon jälkeen (lakeruin.glb): mökki poltettu, tietäjä kuollut, vene ja koira poissa, tulet sammuneet. */
const RUIN = ARENA === "lakeruin" || HOME;
/** Erämaa: laaja (200 x 200 m) metsä, jonka keskellä suoniitty ja reunalla paloaukea; ei rakennuksia eikä tulta. */
const WILDS = ARENA === "wilds";
/** Harju (hirviapaja, esker.ts): soraharju, itäpuolella koivikko ja vesakkoa, lännessä kuusikko. */
const ESKER = ARENA === "esker";
/** Laaja 200 × 200 m:n metsästysmaa (erämaa tai harju): yhteinen koko, metsä, sumu ja linnut, ei nuotiota. */
export const HUNT_LAND = WILDS || ESKER;
/** Väijytys: metsäpolku polun suuntaisella soikealla aukiolla (AMBUSH_RX × AMBUSH_RZ); ei rakennuksia eikä tulta. */
const AMBUSH = ARENA === "ambush";
/** Tietäjän kotipaikka metsässä: koju, penkit ja käräjäkivimäki (sageHomeLayout.ts); ei tulta. */
const SAGE_HOME = ARENA === "sagehome";
/** Muorin asumus metsäaukiolla (muoriLayout.ts): keittotuli, rohdot ja kota. */
const MUORI = ARENA === "muori";
/** Muorin yrttisuo (herbBogLayout.ts): avoin suo suonsilmineen; maasto ja sijoittelu kuten suopolulla. */
const HERB_BOG = ARENA === "herbbog";
/** Vainolaisten pääleiri (raiderCampLayout.ts): kodat aukion reunoilla, murros ja kolme tulta. */
const MAIN_CAMP = ARENA === "raidercamp";
/** Rotkolaakso (rotkoLayout.ts): kallioseinät, lippa ja karhun pesä; ei nuotiota eikä rakennuksia. */
export const ROTKO = ARENA === "rotko";
/** Pääleirin tulien voima 0..1; Kourasen loitsu kuluttaa nuotion hetkeksi (engine/kouranen.ts). */
export const campFireStrength: Record<(typeof CAMP_FIRES)[number]["id"], number> = { main: 1, cook: 1, sage: 1 };
/** Kohtaukset, joissa ei ole nuotiota: SITE.fire on kaukana pelialueen ulkopuolella. */
const NO_FIRE = CAIRN || HUNT_LAND || AMBUSH || HERB_BOG || SAGE_HOME || ROTKO;
interface AmbushScenery {
  props: readonly { key: string; x: number; z: number; s: number; yaw: number; clear: number }[];
  eskerSourceX?: (x: number, z: number) => number;
  bogMix?: (x: number, z: number) => number;
}

/** Maasto vaihtuu saman taistelukohtauksen ja samojen polunsuiden ympärillä. */
const AMBUSH_SCENERY = {
  forest: {
    props: [
      { key: "pine_b", x: -3.6, z: 7.5, s: 1.25, yaw: 0.4, clear: 1.4 },
      { key: "birch_b", x: 3.2, z: 12.2, s: 1.15, yaw: 2.1, clear: 1.2 },
      { key: "spruce_a", x: 4.2, z: -2.0, s: 1.2, yaw: 1.3, clear: 1.6 },
      { key: "pine_a", x: -3.4, z: -9.5, s: 1.3, yaw: 5.0, clear: 1.4 },
      { key: "rock_3", x: 4.8, z: 4.5, s: 2.3, yaw: 0.9, clear: 2.2 },
    ],
  },
  esker: {
    eskerSourceX: ambushEskerSourceX,
    props: [
      { key: "pine_a", x: -4.4, z: 8.6, s: 1.25, yaw: 1.2, clear: 1.4 },
      { key: "rock_3", x: 5.6, z: 3.8, s: 1.7, yaw: 0.85, clear: 1.7 },
    ],
  },
  bog: {
    bogMix: ambushBogMix,
    props: [
      { key: "spruce_a", x: 4.4, z: 7.5, s: 1.25, yaw: 0.65, clear: 1.6 },
      { key: "spruce_b", x: 5.3, z: -0.5, s: 1.15, yaw: 2.2, clear: 1.5 },
      { key: "pine_b", x: -8.0, z: 5.3, s: 0.48, yaw: 0.3, clear: 1.0 },
    ],
  },
  // Laajat maastot veden äärellä (ambushWide.ts) sijoittelevat kasvillisuutensa itse (placeWideAmbush).
  shore: { props: [] },
  isthmus: { props: [] },
} satisfies Record<ReturnType<typeof ambushVariantForSite>["terrain"], AmbushScenery>;

/** Väijytyksen maasto ja veden puoli kohtauksen tunnisteesta. */
const AMBUSH_VARIANT = ambushVariantForSite(arenaRoute.mode === "scene" ? arenaRoute.site : null);
const PATH_SCENERY: AmbushScenery | null = AMBUSH ? AMBUSH_SCENERY[AMBUSH_VARIANT.terrain]
  : HERB_BOG ? { bogMix: herbBogMix, props: HERB_PROPS } : null;
/** Laaja polkukohtaaminen veden äärellä: rantapolku tai kannasharju (oma maasto ja sijoittelu). */
export const WIDE_LAND = AMBUSH && isWideAmbushTerrain(AMBUSH_VARIANT.terrain) ? wideLand(AMBUSH_VARIANT.terrain, AMBUSH_VARIANT.side) : null;
const WIDE = WIDE_LAND !== null;
/** Suopolulla on laajennettu länsiraja ja sen suonsilmät, yrttisuolla omansa. */
const BOG_POOLS = HERB_BOG || (AMBUSH && AMBUSH_VARIANT.terrain === "bog");
const POOLS = HERB_BOG ? HERB_POOLS : AMBUSH_BOG_POOLS;
const bogPool = (x: number, z: number) => ambushBogPool(x, z, POOLS);
/** Metsän keskellä oleva alue ilman aukion kehää: puut ja kivet jäävät kuljettavan alueen ulkopuolelle. */
const OPEN_LAND = AMBUSH || HERB_BOG;
/** Kohtaukset, joilla on vesipinta vesitasolla (järvi tai laajan polkukohtaamisen vesi). */
const HAS_WATER = LAKE || WIDE;
/** Kohtaukset, joiden puut, kivet ja kasvillisuus sijoitetaan omalla funktiolla (ei aukion kehiä). */
const OWN_PLACEMENT = HUNT_LAND || WIDE || ROTKO;
/** Onko piste väijytyksen aukion sisällä (pad laajentaa). Suolla ja laajoilla maastoilla muoto on monikulmio. */
function insideAmbush(x: number, z: number, pad: number) {
  if (BOG_POOLS || WIDE) return walkableDepth(LAYOUT, x, z) > -pad;
  return ambushShape(x, z, pad) < 1;
}
/**
 * Kohtauksen varustus kampanjan varusteista: metsästysapajalla (erämaa) kilpi jää leiriin, joten
 * miekka ja kilpi -yhdistelmä on siellä pelkkä miekka (omistajan päätös 2026-11-22). Kampanjan
 * varusteet eivät muutu.
 */
export function sceneLoadout(loadout: Loadout): Loadout {
  return HUNT_LAND && loadout === "sword_shield" ? "sword" : loadout;
}
/** Kohtauksen kuljettava alue ja polunsuut (sceneLayout.ts; väijytyksellä maaston mukaan). */
export const LAYOUT = AMBUSH ? ambushLayout(AMBUSH_VARIANT) : sceneLayout(ARENA);

/** Rakennuksen pohja maassa: suorakaide, jonka etusivu (ovi) osoittaa suuntaan yaw. */
interface Footprint { x: number; z: number; yaw: number; hx: number; front: number; back: number; }

interface Site {
  fire: { x: number; z: number };
  /** Maaston tasainen alue: kumpuilu alkaa säteeltä flat0 ja on täysi säteellä flat1. */
  flat0: number; flat1: number;
  /** Tasaisen alueen jäljelle jäävä epätasaisuus (0..1). */
  rough: number;
  /** Lähimpien puiden etäisyys keskipisteestä. */
  treeMin: number;
  /** Varvikko alkaa säteeltä shrub0 ja on täysi säteellä shrub1. */
  shrub0: number; shrub1: number;
  /** Tallatun maan säde keskeltä. */
  dirtR: number;
  /** Kamera pidetään tämän säteen sisällä, ettei se mene rakennusten sisään. */
  camMaxR: number;
  footprints: Footprint[];
  /** Pyöreät esteet (nuotio, kota, uhrikivi): x, z, säde. */
  circles: { x: number; z: number; r: number }[];
  /** Nuotion liekin koko (oletus 1): keittotulella liekki jää padan alle. */
  fireScale?: number;
}


const KOTA = { x: 8.6, z: -9.6 };
const OFFERING = { x: -7.5, z: 5 };

/** Paikka kehällä: kulma asteina (0 = +z, 90 = +x) ja etäisyys d; etusivu osoittaa keskipisteeseen. */
function onRing(aDeg: number, d: number, hx: number, front: number, back: number): Footprint {
  const a = (aDeg * Math.PI) / 180;
  return { x: Math.sin(a) * d, z: Math.cos(a) * d, yaw: a + Math.PI, hx, front, back };
}

// Pihapiirin rakennukset kehällä taistelukehän ulkopuolella.
const HOUSE = onRing(180, 16.2, 6.3, 3.6, 3.6);
const PITHOUSE = onRing(72, 16.9, 2.5, 4.3, 2.8);
const STOREHOUSE = onRing(-104, 15.6, 2.0, 3.0, 2.1);
const SHED = onRing(-52, 14.6, 2.5, 1.9, 1.9);
const RACK = onRing(126, 15.4, 2.0, 0.8, 0.8);
// Rauhallisen pihan omat rakennelmat: sikolätti kuoppatalon paikalla (aitaus kehän reunalla
// niin, että possu näkyy kulkijalle), kanakoppi pihan länsilaidalla ja ruokapöytä talon edessä.
const STY = onRing(74, 13.7, 1.85, 2.15, 2.2);
const COOP = onRing(-80, 9.7, 0.8, 0.65, 0.65);
const TABLE = { x: -4.4, z: -6.6, yaw: 0.22 };
/** Emännän keittotuli pöydän päädyssä (fires.glb `keittotuli`, pöydän paikallisissa koordinaateissa 2,5; -0,5). */
const YARD_POT = (() => { const [x, z] = fromLocal({ ...TABLE, hx: 0, front: 0, back: 0 }, 2.5, -0.5); return { x, z }; })();
/** Kuinka usein padan alla palaa tuli, kun pihaan tullaan. */
const YARD_COOKFIRE_CHANCE = 0.6;
/** Jousineidon vuode nuotion länsipuolella (household.glb `vuode`): pääty +X (pielus) on tuleen päin. */
const BED = { x: 1.0, z: -6.4, yaw: 0.1, hx: 1.06, front: 0.47, back: 0.47 };
/** Vuoteen makuupinta maasta (household.py `BED_TOP` 0,50 m, hahmo painuu taljaan hieman). */
const BED_TOP = 0.47;
const FENCE_R = 12.9;
const GATE_HALF = 0.11;       // portin puolileveys radiaaneina (etelässä, +z)
/** Kuoppatalon kulkukuilu, joka leikataan maastoon: puolileveys sekä alku ja loppu etusuuntaan
 *  (homestead.py: dw + 0.34, L/2 - 0.25, L/2 + RAMP). */
const PIT_HOLE = { half: 0.76, from: 2.05, to: 4.2 };

// ---------- Sepän pihapiiri ----------
// Assetin paikallismitat tulevat smithy.py:stä; pihasijoittelu on keskitetty smithyLayout.ts:ään.
const SMITHY = onRing((SMITHY_ANGLE * 180) / Math.PI, SMITHY_RADIUS, 3.4, 2.6, 2.3);
const SMITH_HOUSE = onRing(255, 16.0, 5.3, 3.4, 3.4);
const SMITH_STOREHOUSE = onRing(-38, 15.6, 2.0, 3.0, 2.1);
const SMITH_COOKFIRE = { x: -10.223, z: -5.120 };
const SMITH_TABLE = { ...smithyPoint(SMITHY_TABLE_LOCAL), yaw: SMITHY.yaw };
const SMITH_LOGS = [
  { x: -4.592, z: -11.087, yaw: 6.6759 }, { x: -6.623, z: -10.007, yaw: 6.8679 },
  { x: -8.411, z: -8.559, yaw: 7.0599 }, { x: -4.298, z: -10.505, yaw: 6.6715 },
  { x: -6.306, z: -9.437, yaw: 6.8722 }, { x: -8.061, z: -7.991, yaw: 7.0729 },
] as const;

// ---------- Järven ranta ----------
/** Vesipinnan korkeus; maasto painuu sen alle rannasta järveen päin (+z). */
export const WATER_LEVEL = -0.42;
/** Rantaviivan (maan ja kaltevan rannan raja) z-paikka kohdassa x. */
function shoreZ(x: number) {
  if (MARKET) return marketShoreZ(x);
  const base = 3.6 + Math.sin(x * 0.22 + 0.6) * 0.9 + Math.sin(x * 0.07 + 2.0) * 1.5;
  if (FARM) return base + FARM_SHORE_SHIFT;
  // Kalmisto on niemi: ranta on kauempana ja vetäytyy sivuille päin, joten järvi näkyy kumpareen takana ja sivuilla.
  return CAIRN ? base + 17.5 - 9 * THREE.MathUtils.smoothstep(Math.abs(x), 7, 28) : base;
}
/** Lahden puolileveys (m) etäisyydellä d rannasta, kummallekin puolelle erikseen: kapea lahdelma mökin kohdalla,
 *  joka aukeaa kaukana laajaksi järvenseläksi. Reunat ovat hieman epäsäännölliset. */
function bayHalf(d: number, side: number) {
  const dd = Math.max(0, d);
  const k = side < 0 ? 0.78 : 1.1;
  // Markkinarannalla lahdenpohja on leveä: rantaniitty jatkuu koko kuljettavan alueen leveydeltä.
  if (MARKET) return 36 + dd * k + (noise2(dd * 0.045 + side * 7.3, 3.1) - 0.5) * 9 * Math.min(1, dd / 12);
  // Koivurannan piha on rantaniittyä koko leveydeltään.
  return (FARM ? 30 : 21) + dd * k + (noise2(dd * 0.045 + side * 7.3, 3.1) - 0.5) * 9 * Math.min(1, dd / 12);
}
/** Järven vaikutus 0..1: alkaa rantakaistalta, ja lahti aukeaa sivuille päin. Kaukana (r > 125) maa vajoaa
 *  veteen, jotta maaston reuna ei jää näkyviin; vastaranta on erillinen kaukainen harju (buildFarShore). */
function lakeMix(x: number, z: number) {
  const d = z - shoreZ(x);
  const w = bayHalf(d, Math.sign(x) || 1);
  const side = 1 - THREE.MathUtils.smoothstep(Math.abs(x), w - 11, w);
  const sea = THREE.MathUtils.smoothstep(Math.hypot(x, z), 125, 150) * THREE.MathUtils.smoothstep(z, 10, 40);
  return Math.max(THREE.MathUtils.smoothstep(d, -0.8, 3.8) * side, sea);
}
const lakeBed = (d: number) => -0.5 - 1.7 * THREE.MathUtils.smoothstep(d, 2, 10);
/** Veden reunan z-paikka kohdassa x (ensimmäinen kohta, jossa pohja on vesipinnan alla). */
function waterlineZ(x: number) {
  for (let z = shoreZ(x) - 1; z < shoreZ(x) + 70; z += 0.1) if (terrainHeight(x, z) < WATER_LEVEL) return z;
  return shoreZ(x) + 2.5;
}

/** Etäisyys veden reunaan. Viereiset pisteet huomioivat myös vinon rantaviivan. */
export function shoreSoundDistance({ x, z }: { x: number; z: number }): number {
  if (WIDE_LAND) return Math.abs(WIDE_LAND.shoreDepth(x, z));
  if (!LAKE) return Infinity;
  return Math.min(
    Math.abs(z - waterlineZ(x)),
    Math.hypot(6, z - waterlineZ(x - 6)),
    Math.hypot(6, z - waterlineZ(x + 6)),
  );
}

/** Kotirannan päätalo (koti_palanut) on mökkiä leveämpi, mutta ovi ja etuseinä ovat samoissa kohdissa. */
const CABIN: Footprint = { x: -1.6, z: -2.2, yaw: 0.1, hx: HOME ? 3.4 : 2.5, front: 1.95, back: 1.95 };
const LAKE_FIRE = { x: 2.7, z: 1.5 };
/** Laituri: origo maalla, kansi 0,30 m origon yläpuolella, ulottuu +z-suuntaan (lakeside.py). */
const JETTY = { x: -0.8, len: 3.9, half: 0.55, deck: 0.3 };
const RACK_LAKE = { x: -6.4, z: 1.6, yaw: Math.PI / 2 + 0.12 };
/** Tuhon jälkeen (lakeruin): tietäjä makaa selällään tulen vieressä, päänsä mökkiä kohti. Pisteet ovat jalkojen kohta;
 *  vartalo ulottuu hahmon omaan -z-suuntaan (`RUIN_BODY`), ja verilammikko on rinnan kohdalla. */
const RUIN_SAGE = { dx: 3.1, dz: 0.8, yaw: 1.26 };
const RUIN_BODY = { x: -Math.sin(RUIN_SAGE.yaw), z: -Math.cos(RUIN_SAGE.yaw) };
/** Kotirannan jäljet. Seinän ja oven pisteet ovat mökin omissa koordinaateissa (lz = etuseinän ulkopinta). */
const HOME_PINE = { x: 7.8, z: -5.4, yaw: 1.1 };
/** Halkopino on kaukana talosta, joten se säästyi palolta. */
const HOME_WOODPILE = { x: 10.4, z: -3.2, yaw: -1.1 };
/** Merkkipuu: mökin takana kasvava kuusi, joka on lähinnä tätä kohtaa. Lovi on tyvessä alaoksien alla: sen näkee vain mökin takaa oikeasta kulmasta. */
const HOME_TREE = { x: -2.7, z: -11.5, height: 0.42, yaw: 0.36 };
/** Pinnat, joilla merkit ovat: rinnan korkeus ja ulospäin osoittava suunta. */
const HOME_WALL = {
  arrows: { lx: 1.35, lz: 1.8, y: 0.72 },
  soot: { lx: 0.4, lz: 1.84, y: 0.62 },
  house: { lx: -1.02, lz: 1.86, y: 1.1 },
};
const homeWallPoint = ({ lx, lz, y }: { lx: number; lz: number; y: number }) => {
  const [x, z] = fromLocal(CABIN, lx, lz);
  return { x, z, y: groundHeight(x, z) + y, yaw: CABIN.yaw };
};
/** Kohta, johon viholliset vetivät veneensä. */
const homeLanding = () => ({ x: -4.7, z: waterlineZ(-4.7), yaw: 0.1 });
/** Noki tarttui jalkoihin palaneen talon ovella: jäljet mökin koordinaateissa, haalistuvat pihalle päin. */
const HOME_SOOT_PRINTS = [
  { lx: -0.72, lz: 2.4, turn: 0.1, length: 0.31, soot: 1 }, { lx: -0.4, lz: 3.0, turn: -0.12, length: 0.31, soot: 0.85 },
  { lx: -0.78, lz: 3.75, turn: -0.3, length: 0.3, soot: 0.6 },
  { lx: -0.08, lz: 2.45, turn: 0.2, length: 0.22, soot: 0.95 }, { lx: 0.14, lz: 2.9, turn: 0.35, length: 0.22, soot: 0.75 },
  { lx: 0.02, lz: 3.45, turn: -0.05, length: 0.21, soot: 0.6 }, { lx: -0.2, lz: 4.0, turn: -0.4, length: 0.21, soot: 0.4 },
];
/** Saapuminen: ensimmäisellä kerralla veneellä laiturille, myöhemmin polkua pitkin. */
export const homeState = {
  byBoat: false, tree: { x: HOME_TREE.x, z: HOME_TREE.z },
  /** Miten isän kävi, ja voiko hänet nyt saattaa roviolla (`map/homeFather.ts`, `engine/burial.ts`). */
  father: "covered" as FatherState, rite: false,
};
export type HomeGatherId = "wood" | "bark" | "stones";
/** Saaton vaihdettavat osat. Tehdään latauksessa, jotta valojen määrä ei muutu kesken kohtauksen; null = saatto ei ole tarjolla. */
export let homeBurial: {
  /** Liekkien voima 0..1. */
  fire: number;
  setStage(stage: "body" | "pyre" | "grave"): void;
  showGather(on: boolean): void;
  takeGather(id: HomeGatherId): void;
} | null = null;
/** Isän paikka: kehon keskikohta ja suunta jaloista päähän. Rovio ja hauta ovat samassa kohdassa. */
const homeFatherPose = () => {
  const f = ruinSagePos();
  return { x: f.x + RUIN_BODY.x, z: f.z + RUIN_BODY.z, yaw: Math.atan2(RUIN_BODY.x, RUIN_BODY.z) };
};
/** Sankarin paikka rovion vierellä: talon puolella, katse roviolle ja järvelle. */
export function homeRiteSpot() {
  const { x, z } = homeFatherPose(), d = 2.5;
  return { x: x - RUIN_BODY.z * d, z: z + RUIN_BODY.x * d, yaw: Math.atan2(RUIN_BODY.z, -RUIN_BODY.x) };
}
const homeGatherAt = () => {
  return { wood: HOME_WOODPILE, bark: { x: RACK_LAKE.x + 1.5, z: RACK_LAKE.z + 0.6 }, stones: { x: 6.6, z: waterlineZ(6.6) - 0.9 } };
};
export function homeGatherSpots(): Record<HomeGatherId, { x: number; y: number; z: number; radius: number }> {
  const at = homeGatherAt();
  const spot = ({ x, z }: { x: number; z: number }, y: number, radius: number) => ({ x, z, y: groundHeight(x, z) + y, radius });
  return { wood: spot(at.wood, 0.6, 0.75), bark: spot(at.bark, 0.12, 0.4), stones: spot(at.stones, 0.1, 0.45) };
}
export function arriveHomeByBoat() {
  homeState.byBoat = true;
  Object.assign(SPAWN, { x: JETTY_AT.x, z: JETTY_AT.z + 2.2, yaw: Math.PI });
}
/** Tutkittavien jälkien kohdistuspisteet ja osumasäteet. */
export function homeClueSpots(): Record<HomeClue, { x: number; y: number; z: number; radius: number }> {
  const f = ruinSagePos(), shore = homeLanding(), tree = homeState.tree;
  const at = (x: number, z: number, y: number, radius: number) => ({ x, y: groundHeight(x, z) + y, z, radius });
  const wall = (p: { lx: number; lz: number; y: number }, radius: number) => {
    const { x, y, z } = homeWallPoint(p);
    return { x, y, z, radius };
  };
  return {
    isa: at(f.x + RUIN_BODY.x, f.z + RUIN_BODY.z, 0.2, homeState.father === "covered" ? 0.7 : 1),
    nuolet: wall(HOME_WALL.arrows, 0.4),
    nokimerkki: wall(HOME_WALL.soot, 0.34),
    jaljet: at(shore.x, shore.z - 1.0, 0, 0.8),
    puumerkki: wall(HOME_WALL.house, 0.28),
    lovipuu: at(tree.x + Math.sin(HOME_TREE.yaw) * 0.25, tree.z + Math.cos(HOME_TREE.yaw) * 0.25, HOME_TREE.height, 0.3),
  };
}
const ruinSagePos = () => ({ x: LAKE_FIRE.x + RUIN_SAGE.dx + (HOME ? 1.1 : 0), z: LAKE_FIRE.z + RUIN_SAGE.dz });

// ---------- Kalmisto ----------
/** Kuppikivi kalmiston keskellä (cairnfield.glb: noin 2,2 x 1,75 m, lakipinta 0,8 m). */
export const CUPSTONE = { x: 1.2, z: 3.0, yaw: 0.5 };
/** Matalat röykkiöt kumpareella: malli, paikka, kierto ja mittakaava. Törmäysympyrän säde on PROP_COLLIDERS:ssa. */
const CAIRNS_AT = [
  { key: "roykkio_a", x: -6.2, z: 0.2, yaw: 0.4, s: 1 },
  { key: "roykkio_b", x: 7.6, z: 5.6, yaw: 1.1, s: 1 },
  { key: "roykkio_c", x: -3.2, z: 9.6, yaw: 2.0, s: 1 },
  { key: "roykkio_d", x: 5.0, z: -4.4, yaw: 0.9, s: 1 },
  { key: "roykkio_a", x: -9.6, z: -5.4, yaw: 3.2, s: 0.8 },
  { key: "roykkio_b", x: 11.2, z: -2.6, yaw: 0.2, s: 0.75 },
];
/** Karsikkomänty alueen länsilaidalla; Louhi seisoo sen vierellä katse kuppikiveen päin. */
const KARSIKKO = { x: -11.6, z: 9.2 };
export const LOUHI_AT = { x: -9.9, z: 7.5 };
/** Musta maa röykkiöiden ja kuppikiven välissä: keskipiste ja säde. */
const DARK_SOIL = [
  { x: -1.9, z: 5.6, r: 1.7, seed: 3 }, { x: 4.6, z: 1.3, r: 1.5, seed: 8 }, { x: -1.6, z: -1.2, r: 1.8, seed: 5 },
  { x: 3.0, z: 8.4, r: 1.3, seed: 11 }, { x: 4.4, z: -3.0, r: 1.2, seed: 14 }, { x: -7.6, z: 4.4, r: 1.5, seed: 17 },
];

const SITES: Record<ArenaId, Site> = {
  clearing: {
    fire: { x: 4.5, z: 3 }, flat0: ARENA_RADIUS - 2, flat1: ARENA_RADIUS + 10, rough: 0.12,
    treeMin: ARENA_RADIUS + 2.2, shrub0: 5.5, shrub1: ARENA_RADIUS, dirtR: ARENA_RADIUS - 3, camMaxR: Infinity,
    footprints: [],
    circles: [{ x: 4.5, z: 3, r: 2.2 }, { x: KOTA.x, z: KOTA.z, r: 3.2 }, { x: OFFERING.x, z: OFFERING.z, r: 2.4 }],
  },
  homestead: {
    fire: { x: 5.6, z: -6.4 }, flat0: 20, flat1: 34, rough: 0.03,
    treeMin: 25, shrub0: 17, shrub1: 24, dirtR: 15, camMaxR: 12.2,
    footprints: [HOUSE, PITHOUSE, STOREHOUSE, SHED, RACK],
    circles: [{ x: 5.6, z: -6.4, r: 2.0 }],
  },
  yard: {
    fire: { x: 3.6, z: -4.6 }, flat0: 20, flat1: 34, rough: 0.03,
    treeMin: 25, shrub0: 17, shrub1: 24, dirtR: 15, camMaxR: 12.2,
    footprints: [HOUSE, STY, STOREHOUSE, SHED, RACK],
    circles: [{ x: 3.6, z: -4.6, r: 2.0 }, { x: COOP.x, z: COOP.z, r: 1.6 }, { x: TABLE.x, z: TABLE.z, r: 2.0 }, { x: BED.x, z: BED.z, r: 1.25 }],
  },
  lakeside: {
    fire: LAKE_FIRE, fireScale: 0.62, flat0: 20, flat1: 34, rough: 0.03,
    treeMin: 11, shrub0: 10, shrub1: 18, dirtR: 7, camMaxR: Infinity,
    footprints: [CABIN],
    circles: [{ x: LAKE_FIRE.x, z: LAKE_FIRE.z, r: 1.8 }, { x: RACK_LAKE.x, z: RACK_LAKE.z, r: 2.2 }],
  },
  lakeruin: {
    fire: LAKE_FIRE, fireScale: 0.62, flat0: 20, flat1: 34, rough: 0.03,
    treeMin: 11, shrub0: 10, shrub1: 18, dirtR: 7, camMaxR: Infinity,
    footprints: [CABIN],
    circles: [{ x: LAKE_FIRE.x, z: LAKE_FIRE.z, r: 1.8 }, { x: RACK_LAKE.x, z: RACK_LAKE.z, r: 2.2 }],
  },
  home: {
    fire: LAKE_FIRE, fireScale: 0.62, flat0: 20, flat1: 34, rough: 0.03,
    treeMin: 11, shrub0: 10, shrub1: 18, dirtR: 7, camMaxR: Infinity,
    footprints: [CABIN],
    circles: [{ x: LAKE_FIRE.x, z: LAKE_FIRE.z, r: 1.8 }, { x: RACK_LAKE.x, z: RACK_LAKE.z, r: 2.2 }, { x: HOME_PINE.x, z: HOME_PINE.z, r: 1.6 }, { x: HOME_WOODPILE.x, z: HOME_WOODPILE.z, r: 1.8 }],
  },
  muori: {
    // Metsä tulee aukion reunaan asti; tallattua maata on tulen ja oven välissä.
    fire: MUORI_FIRE, fireScale: 0.58, flat0: 16, flat1: 34, rough: 0.04,
    treeMin: 11.5, shrub0: 5, shrub1: 11, dirtR: 5, camMaxR: Infinity,
    footprints: [MUORI_HOUSE, MUORI_PORCH],
    circles: [
      { x: MUORI_FIRE.x, z: MUORI_FIRE.z, r: 1.7 }, { x: MUORI_SEAT.x, z: MUORI_SEAT.z, r: 1.0 },
      { x: MUORI_TABLE.x, z: MUORI_TABLE.z, r: 1.5 }, { x: MUORI_RACK.x, z: MUORI_RACK.z, r: 1.8 },
      ...MUORI_TREES.map((p) => ({ x: p.x, z: p.z, r: 0.9 })),
    ],
  },
  cairnfield: {
    // Ei nuotiota: "tuli" on kaukana pelialueen ulkopuolella (maaston tallattu maa ja valo eivät osu).
    fire: { x: -380, z: -380 }, flat0: 16, flat1: 34, rough: 0.12,
    treeMin: 13, shrub0: 0.5, shrub1: 6, dirtR: 2, camMaxR: Infinity,
    footprints: [],
    circles: [
      { x: CUPSTONE.x, z: CUPSTONE.z, r: 2.0 },
      ...CAIRNS_AT.map((c) => ({ x: c.x, z: c.z, r: (c.key === "roykkio_b" ? 2.4 : c.key === "roykkio_d" ? 1.5 : 2.0) * c.s })),
      { x: KARSIKKO.x, z: KARSIKKO.z, r: 1.2 },
      { x: LOUHI_AT.x, z: LOUHI_AT.z, r: 1.0 },
    ],
  },
  smithy: {
    fire: SMITH_COOKFIRE, fireScale: 0.58, flat0: 20, flat1: 34, rough: 0.03,
    treeMin: 25, shrub0: 17, shrub1: 24, dirtR: 15, camMaxR: 12.2,
    // SMITHY on mukana maaston tasauksessa sekä puiden ja aidan karsinnassa. Sen törmäys tehdään
    // osista buildWorldissa, jotta avoimeen pajakatokseen pääsee sisään.
    footprints: [SMITH_HOUSE, SMITH_STOREHOUSE, SMITHY],
    circles: [
      { x: SMITH_COOKFIRE.x, z: SMITH_COOKFIRE.z, r: 1.55 },
      { x: SMITH_TABLE.x, z: SMITH_TABLE.z, r: 1.35 },
    ],
  },
  wilds: {
    // Erämaa: ei nuotiota eikä rakennuksia; metsä ja kasvillisuus tulevat erämaan omasta sijoittelusta.
    fire: { x: -380, z: -380 }, flat0: 0, flat1: 60, rough: 0.5,
    treeMin: 0, shrub0: 0, shrub1: 4, dirtR: 0, camMaxR: Infinity,
    footprints: [],
    circles: [],
  },
  esker: {
    // Harju: ei nuotiota eikä rakennuksia; maasto, metsä ja vesakot tulevat esker.ts:stä (placeEsker).
    fire: { x: -380, z: -380 }, flat0: 0, flat1: 60, rough: 0.5,
    treeMin: 0, shrub0: 0, shrub1: 4, dirtR: 0, camMaxR: Infinity,
    footprints: [],
    circles: [],
  },
  ambush: {
    // Puut pysyvät soikion ulkopuolella lukuun ottamatta maaston käsin sijoitettuja puita ja kiviä.
    fire: { x: -380, z: -380 }, flat0: AMBUSH_RZ + 2, flat1: AMBUSH_RZ + 18, rough: 0.1,
    treeMin: AMBUSH_RX, shrub0: 3.5, shrub1: AMBUSH_RX + 1, dirtR: WIDE ? 0 : 2, camMaxR: Infinity,
    footprints: [],
    circles: PATH_SCENERY?.props.map((p) => ({ x: p.x, z: p.z, r: p.clear })) ?? [],
  },
  dream: {
    fire: { x: -380, z: -380 }, flat0: 60, flat1: 80, rough: 0,
    treeMin: 80, shrub0: 0, shrub1: 0, dirtR: 0, camMaxR: Infinity, footprints: [], circles: [],
  },
  herbbog: {
    fire: { x: -380, z: -380 }, flat0: 26, flat1: 46, rough: 0.12,
    treeMin: 22, shrub0: 0.5, shrub1: 9, dirtR: 0, camMaxR: Infinity,
    footprints: [],
    circles: [...HERB_PROPS.map((p) => ({ x: p.x, z: p.z, r: p.clear })), { x: HERB_PLANT.x, z: HERB_PLANT.z, r: 0.9 }, { x: VIPER_DEN.x, z: VIPER_DEN.z, r: 2.5 }],
  },
  raidercamp: {
    // Tallattu maa seuraa tulia ja kotien edustoja (buildGround); metsä alkaa heti kuljettavan alueen takaa.
    fire: { x: CAMP_FIRES[0].x, z: CAMP_FIRES[0].z }, flat0: 31, flat1: 50, rough: 0.05,
    treeMin: 9, shrub0: 4, shrub1: 16, dirtR: 0, camMaxR: Infinity,
    footprints: [],
    circles: [
      ...CAMP_FIRES.map((f) => ({ x: f.x, z: f.z, r: f.r + 1.3 })), ...CAMP_HOUSES.map((h) => ({ x: h.x, z: h.z, r: h.r + 0.4 })),
      ...BARRICADES.map((b) => ({ x: b.x, z: b.z, r: 1.9 })), { x: PRISON.x, z: PRISON.z, r: 2.4 },
      ...CAMP_PROPS.map((p) => ({ x: p.x, z: p.z, r: 1.1 })), ...CAMP_TREES.map((p) => ({ x: p.x, z: p.z, r: 0.9 })),
      { x: CAMP_STONE.x, z: CAMP_STONE.z, r: 1.6 },
    ],
  },
  market: {
    // Rantaniitty: tasainen ja avoin kojujen ja rannan välillä, metsä vasta kuljettavan alueen takana
    // (puut karsitaan populatessa). Laivan vetouoma on blocked()-tarkistuksessa erikseen.
    fire: MARKET_FIRE, fireScale: 0.72, flat0: 24, flat1: 44, rough: 0.035,
    treeMin: 24, shrub0: 21, shrub1: 30, dirtR: 1, camMaxR: Infinity,
    footprints: [],
    circles: [
      { x: MARKET_FIRE.x, z: MARKET_FIRE.z, r: 1.8 },
      { ...MARKET_TRAIL_BOULDER, r: 1.8 },
      ...MARKET_STALLS.map((s) => ({ x: s.x, z: s.z, r: s.clear })),
      { x: TRADER_CLOTH.x, z: TRADER_CLOTH.z, r: 1.25 },
      ...SHIP_CARGO.map((c) => ({ x: c.x, z: c.z, r: 0.6 })),
    ],
  },
  sagehome: {
    // Tietäjän koju: metsä tulee kulkualueen reunaan asti ja varvikko kasvaa pihan laidoille.
    fire: { x: -380, z: -380 }, flat0: 15, flat1: 34, rough: 0.03,
    treeMin: 11.5, shrub0: 2.5, shrub1: 9, dirtR: 3, camMaxR: Infinity,
    footprints: [SAGE_HUT],
    circles: [
      { x: SAGE_TABLE.x, z: SAGE_TABLE.z, r: 2.0 },
      { x: SAGE_TABLE_BENCH.x, z: SAGE_TABLE_BENCH.z, r: 2.0 },
      { x: SAGE_BENCH.x, z: SAGE_BENCH.z, r: 1.7 },
      ...COURT_STONES.map((s) => ({ x: s.x, z: s.z, r: 0.75 })),
    ],
  },
  lakefarm: {
    // Avoin rantapiha: talo rinteen juurella, sika-aitaus lännessä ja sauna idässä. Metsä alkaa kuljettavan
    // alueen takaa (puut karsitaan populatessa).
    fire: FARM_FIRE, fireScale: 0.58, flat0: 19, flat1: 36, rough: 0.03,
    treeMin: 13, shrub0: 18, shrub1: 27, dirtR: 5, camMaxR: Infinity,
    footprints: [FARM_HOUSE, FARM_SAUNA, FARM_PIG_SHED],
    circles: [
      { x: FARM_FIRE.x, z: FARM_FIRE.z, r: 1.6 }, { x: FARM_TABLE.x, z: FARM_TABLE.z, r: 1.7 },
      { x: FARM_FISH_TABLE.x, z: FARM_FISH_TABLE.z, r: 1.5 }, { x: FARM_COOP.x, z: FARM_COOP.z, r: 1.5 },
      { x: FARM_HIDES.x, z: FARM_HIDES.z, r: 1.7 }, { x: FARM_FISH_RACK.x, z: FARM_FISH_RACK.z, r: 1.2 },
      ...FARM_TREES.map((p) => ({ x: p.x, z: p.z, r: 0.8 })),
    ],
  },
  rotko: {
    // Rotko: ei nuotiota eikä rakennuksia; maasto, kalliot ja puut tulevat rotkoLayout.ts:stä (placeRotko).
    fire: { x: -380, z: -380 }, flat0: 0, flat1: 60, rough: 0.5,
    treeMin: 0, shrub0: 0, shrub1: 1, dirtR: 0, camMaxR: Infinity,
    footprints: [],
    circles: [],
  },
};
const SITE = SITES[ARENA];
/** Sumun väri; sama väri sekoitetaan kaukorannan siluetteihin. Hävitetyllä rannalla utuisempi, kalmistolla vaalea ja kostea. */
const FOG_COLOR = RUIN ? 0x8d9698 : CAIRN ? 0xa4b0b2 : 0x93a6ad;
export const FIRE = SITE.fire;

/**
 * Mallityypin törmäys määritellään kerran tässä. Kaikki put()-kutsulla koodista
 * sijoitetut instanssit saavat saman muodon automaattisesti sijainnin, kierron ja
 * mittakaavan mukaan. Uusi kohtaus ei siis tarvitse käsin merkittyjä törmäyksiä.
 */
/** relief = nuolet osuvat mallin todelliseen pintaan (korkeuskartta luetaan mallista latauksessa). */
export type PropColliderTemplate =
  | { kind: "circle"; radius: number; blocksMelee?: boolean; blocksCamera?: boolean; height?: number; relief?: boolean }
  | { kind: "box"; halfX: number; halfZ: number; blocksMelee?: boolean; blocksCamera?: boolean; height?: number; relief?: boolean };

export const PROP_COLLIDERS: Record<string, PropColliderTemplate> = {
  // Kivet: liike-este on ympyrä, nuolille mallin pinta (relief). height = mallin huippu (forest.glb).
  rock_1: { kind: "circle", radius: 0.7, blocksMelee: true, height: 1.3, relief: true },
  rock_2: { kind: "circle", radius: 0.7, blocksMelee: true, height: 0.96, relief: true },
  rock_3: { kind: "circle", radius: 0.8, blocksMelee: true, height: 1.56, relief: true },
  rock_4: { kind: "circle", radius: 0.65, blocksMelee: true, height: 0.46, relief: true },
  rock_5: { kind: "circle", radius: 0.75, blocksMelee: true, height: 1.15, relief: true },
  rock_6: { kind: "circle", radius: 0.7, blocksMelee: true, height: 1.11, relief: true },
  pine_a: { kind: "circle", radius: 0.3, blocksMelee: true, blocksCamera: true },
  pine_b: { kind: "circle", radius: 0.34, blocksMelee: true, blocksCamera: true },
  pine_c: { kind: "circle", radius: 0.3, blocksMelee: true, blocksCamera: true },
  spruce_a: { kind: "circle", radius: 0.3, blocksMelee: true, blocksCamera: true },
  spruce_b: { kind: "circle", radius: 0.28, blocksMelee: true, blocksCamera: true },
  spruce_young: { kind: "circle", radius: 0.22, blocksMelee: true, blocksCamera: true },
  birch_a: { kind: "circle", radius: 0.22, blocksMelee: true, blocksCamera: true },
  // Rantapolun kallistuneet puut (shore.glb): runko lähtee penkan reunalta.
  rantamanty_a: { kind: "circle", radius: 0.3, blocksMelee: true, blocksCamera: true },
  rantamanty_b: { kind: "circle", radius: 0.28, blocksMelee: true, blocksCamera: true },
  rantakoivu_a: { kind: "circle", radius: 0.2, blocksMelee: true, blocksCamera: true },
  birch_b: { kind: "circle", radius: 0.24, blocksMelee: true, blocksCamera: true },
  kota: { kind: "circle", radius: 2.25, blocksMelee: true, blocksCamera: true },
  aita: { kind: "box", halfX: 1.02, halfZ: 0.12, blocksMelee: true, height: 1.2 },
  portinpieli: { kind: "circle", radius: 0.13, blocksMelee: true, height: 2.0 },
  pino: { kind: "box", halfX: 1.15, halfZ: 0.45, blocksMelee: true, height: 1.3 },
  polkky: { kind: "circle", radius: 0.55, blocksMelee: true, height: 0.6 },
  haasia: { kind: "box", halfX: 1.95, halfZ: 0.65, blocksMelee: true, height: 3.0 },
  ruukku: { kind: "circle", radius: 0.2, blocksMelee: false, height: 0.5 },
  // Clauden talousesineet eivät ole vielä kohtauksessa, mutta tuleva koodisijoittelu
  // saa törmäykset ilman kohtauskohtaista käsityötä.
  pukkipoyta: { kind: "box", halfX: 1.18, halfZ: 0.42, blocksMelee: true, height: 0.8 },
  penkki: { kind: "box", halfX: 0.98, halfZ: 0.3, blocksMelee: true, height: 0.5 },
  vuode: { kind: "box", halfX: 1.04, halfZ: 0.46, blocksMelee: false, height: 0.6 },
  kanakoppi: { kind: "box", halfX: 0.8, halfZ: 0.65, blocksMelee: true, height: 1.6 },
  pata: { kind: "circle", radius: 0.5, blocksMelee: false, height: 0.6 },
  keittotuli: { kind: "circle", radius: 0.6, blocksMelee: false, height: 0.6 },
  tuohikontti: { kind: "circle", radius: 0.2, blocksMelee: false, height: 0.6 },
  // Järven rannan esineet (lakeside.glb); mökki, laituri ja nuotio saavat törmäyksensä erikseen.
  istuinhirsi: { kind: "box", halfX: 0.66, halfZ: 0.2, blocksMelee: false, height: 0.45 },
  vene: { kind: "box", halfX: 0.36, halfZ: 1.7, blocksMelee: true, height: 0.7 },
  haasia_kaatunut: { kind: "box", halfX: 1.9, halfZ: 0.7, blocksMelee: false, height: 1.0 },
  lyhde: { kind: "circle", radius: 0.25, blocksMelee: false, height: 1.0 },
  // Kalmisto (cairnfield.glb): röykkiöt ovat matalia, joten niiden yli lyödään, mutta päälle ei astuta.
  kuppikivi: { kind: "box", halfX: 1.02, halfZ: 0.76, blocksMelee: true, height: 0.7 },
  // Röykkiöt ovat noin puolimetrisiä kumpuja (cairnfield.glb); nuolille mallin pinta kuten kivillä.
  roykkio_a: { kind: "circle", radius: 1.45, blocksMelee: false, height: 0.48, relief: true },
  roykkio_b: { kind: "box", halfX: 1.9, halfZ: 1.0, blocksMelee: false, height: 0.53, relief: true },
  roykkio_c: { kind: "circle", radius: 1.65, blocksMelee: false, height: 0.55, relief: true },
  roykkio_d: { kind: "circle", radius: 0.95, blocksMelee: false, height: 0.34, relief: true },
  karsikko: { kind: "circle", radius: 0.34, blocksMelee: true, blocksCamera: true },
  // Erämaan reunat ja paloaukea (forest_lod.glb): juurakon levy ja pystyyn kuollut mänty.
  // height = esteen korkeus metreinä mittakaavassa 1 (nuolet lentävät matalan esteen yli); puuttuva = rajaton.
  juurakko: { kind: "circle", radius: 1.15, blocksMelee: true, blocksCamera: true, height: 2.2 },
  kelo_pysty: { kind: "circle", radius: 0.3, blocksMelee: true, blocksCamera: true },
  // Rantamarkkinat (market.glb, market_goods.glb; mitat skriptien docstringeistä). Kojujen paalut ja
  // nahkasuojan tuulensuoja tehdään addMarketCollidersissa, koska niissä on useita osia.
  myyntipoyta: { kind: "box", halfX: 1.1, halfZ: 0.35, blocksMelee: true, height: 0.8 },
  turkisteline: { kind: "box", halfX: 1.6, halfZ: 0.35, blocksMelee: true, height: 1.9 },
  maavaate: { kind: "box", halfX: 1.0, halfZ: 0.7, blocksMelee: false, height: 0.1 },
  nassakka: { kind: "circle", radius: 0.16, blocksMelee: false, height: 0.42 },
  nassakka_kylki: { kind: "box", halfX: 0.22, halfZ: 0.16, blocksMelee: false, height: 0.32 },
  tynnyri_suolakala: { kind: "circle", radius: 0.36, blocksMelee: true, height: 0.7 },
  tynnyri_kiinni: { kind: "circle", radius: 0.29, blocksMelee: true, height: 0.8 },
  viljakori_a: { kind: "circle", radius: 0.24, blocksMelee: false, height: 0.27 },
  viljakori_b: { kind: "circle", radius: 0.17, blocksMelee: false, height: 0.4 },
  // Tietäjän kotipaikka (sagehome.glb). Penkin este on istuinta kapeampi, jotta istuja mahtuu nousemaan sen edestä.
  poyta_matala: { kind: "box", halfX: 0.68, halfZ: 0.32, blocksMelee: true, height: 0.65 },
  penkki_matala: { kind: "box", halfX: 0.85, halfZ: 0.14, blocksMelee: false, height: 0.4 },
  karajakivi_a: { kind: "circle", radius: COURT_STONE_RADIUS, blocksMelee: false, height: 0.46 },
  karajakivi_b: { kind: "circle", radius: COURT_STONE_RADIUS, blocksMelee: false, height: 0.42 },
  karajakivi_c: { kind: "circle", radius: COURT_STONE_RADIUS, blocksMelee: false, height: 0.48 },
  // Rotkolaakso (rotko.glb, mitat rotko.py:stä): siirtolohkareet ja aarniokuuset.
  lohkare_a: { kind: "circle", radius: 1.0, blocksMelee: true, height: 1.25, relief: true },
  lohkare_b: { kind: "circle", radius: 1.6, blocksMelee: true, blocksCamera: true, height: 2.1, relief: true },
  lohkare_c: { kind: "circle", radius: 2.4, blocksMelee: true, blocksCamera: true, height: 3.1, relief: true },
  lohkare_d: { kind: "box", halfX: 1.8, halfZ: 0.8, blocksMelee: true, height: 1.9, relief: true },
  aarniokuusi_a: { kind: "circle", radius: 0.45, blocksMelee: true, blocksCamera: true },
  aarniokuusi_b: { kind: "circle", radius: 0.38, blocksMelee: true, blocksCamera: true },
  // Pääleiri (paaleiri.glb, mitat paaleiri.py:stä).
  jurtta_a: { kind: "circle", radius: 3.3, blocksMelee: true, blocksCamera: true },
  jurtta_b: { kind: "circle", radius: 2.8, blocksMelee: true, blocksCamera: true },
  jurtta_kouranen: { kind: "circle", radius: 2.2, blocksMelee: true, blocksCamera: true },
  murros_a: { kind: "box", halfX: 1.8, halfZ: 0.45, blocksMelee: true, height: 1.3 },
  murros_b: { kind: "box", halfX: 1.8, halfZ: 0.45, blocksMelee: true, height: 1.3 },
  arkku_a: { kind: "box", halfX: 0.55, halfZ: 0.32, blocksMelee: false, height: 0.55 },
  arkku_b: { kind: "box", halfX: 0.55, halfZ: 0.32, blocksMelee: false, height: 0.55 },
  arkku_auki: { kind: "box", halfX: 0.55, halfZ: 0.35, blocksMelee: false, height: 0.55 },
  saalis_nyytit: { kind: "circle", radius: 0.6, blocksMelee: false, height: 0.5 },
  saalis_sakit: { kind: "circle", radius: 0.6, blocksMelee: false, height: 0.6 },
  saalis_turkikset: { kind: "circle", radius: 0.7, blocksMelee: false, height: 0.6 },
  asepuu: { kind: "box", halfX: 0.9, halfZ: 0.2, blocksMelee: true, height: 1.4 },
  nokipaalu: { kind: "circle", radius: 0.18, blocksMelee: true, height: 2.4 },
};

/** Nuolten korkeuskartan ruutu mallin mittakaavassa 1 (m). */
const RELIEF_STEP = 0.06;

/** Mallin kaikkien osien kolmiot korkeuskartaksi (sama geometria, jonka peli piirtää). */
function propRelief(parts: Proto | undefined): ReliefMap | null {
  if (!parts?.length) return null;
  const tris: number[] = [];
  for (const { geometry } of parts) {
    const pos = geometry.getAttribute("position"), index = geometry.getIndex();
    const count = index ? index.count : pos.count;
    for (let i = 0; i < count; i++) {
      const v = index ? index.getX(i) : i;
      tris.push(pos.getX(v), pos.getY(v), pos.getZ(v));
    }
  }
  return buildReliefMap(tris, RELIEF_STEP);
}

/**
 * Kallioseinän kielekkeet: ylöspäin katsovat kolmiot (normaalin pystykomponentti ≥ minUp) korkeudella minY…maxY mallin omassa
 * koordinaatistossa. Palauttaa satunnaispisteitä pinta-alan mukaan (tiheys kpl/m²), joihin saniaiset kasvavat.
 */
function wallLedges(parts: Proto | undefined, minY: number, maxY: number, density: number, r: () => number, minUp = 0.72): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  if (!parts?.length) return out;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();
  for (const { geometry } of parts) {
    const pos = geometry.getAttribute("position"), index = geometry.getIndex();
    const count = index ? index.count : pos.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const at = (k: number) => (index ? index.getX(i + k) : i + k);
      a.fromBufferAttribute(pos, at(0)); b.fromBufferAttribute(pos, at(1)); c.fromBufferAttribute(pos, at(2));
      n.subVectors(b, a).cross(e.subVectors(c, a));
      const area = n.length() / 2;
      if (area < 0.02 || n.y / (2 * area) < minUp) continue;
      const cy = (a.y + b.y + c.y) / 3;
      if (cy < minY || cy > maxY || r() >= area * density) continue;
      let u = r(), v = r();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      out.push(new THREE.Vector3().copy(a).addScaledVector(e.subVectors(b, a), u).addScaledVector(n.subVectors(c, a), v));
    }
  }
  return out;
}

function addPropCollider(
  collision: CollisionWorld,
  id: string,
  name: string,
  x: number,
  z: number,
  scale: number,
  yaw: number,
  y: number,
  reliefMap?: ReliefMap | null,
) {
  const def = PROP_COLLIDERS[name];
  if (!def) return;
  const top = def.height === undefined ? {} : { top: y + def.height * scale };
  const projectileSurface = /^(rock_|roykkio_|karajakivi_|kuppikivi$|lohkare_)/.test(name) ? "stone" : "wood";
  // Kallistusta (muutama aste) ei huomioida: kartta kiertyy vain pystyakselin ympäri.
  const relief = def.relief && reliefMap ? { relief: { map: reliefMap, base: y, yaw, scale } } : {};
  if (def.kind === "circle") {
    collision.add({ id, kind: "circle", x, z, radius: def.radius * scale, blocksMovement: true, blocksMelee: !!def.blocksMelee, blocksCamera: !!def.blocksCamera, projectileSurface, ...top, ...relief });
  } else {
    collision.add({ id, kind: "box", x, z, yaw, halfX: def.halfX * scale, halfZ: def.halfZ * scale, blocksMovement: true, blocksMelee: !!def.blocksMelee, blocksCamera: !!def.blocksCamera, projectileSurface, ...top, ...relief });
  }
}

function addFootprintCollider(collision: CollisionWorld, id: string, f: Footprint) {
  const center = (f.front - f.back) / 2;
  const [x, z] = fromLocal(f, 0, center);
  collision.add({
    id, kind: "box", x, z, yaw: f.yaw, halfX: f.hx, halfZ: (f.front + f.back) / 2,
    blocksMovement: true, blocksMelee: true, blocksCamera: true,
  });
}

/** Pisteen paikka rakennuksen omassa koordinaatistossa: [sivulle, eteen]. */
function toLocal(f: Footprint, x: number, z: number): [number, number] {
  const dx = x - f.x, dz = z - f.z, s = Math.sin(f.yaw), c = Math.cos(f.yaw);
  return [dx * c - dz * s, dx * s + dz * c];
}
/** Rakennuksen oman pisteen (sivulle, eteen) paikka maailmassa. */
function fromLocal(f: Footprint, lx: number, lz: number): [number, number] {
  const s = Math.sin(f.yaw), c = Math.cos(f.yaw);
  return [f.x + lx * c + lz * s, f.z - lx * s + lz * c];
}

/** Avoimen pajakatoksen koneet ja paalut erillisinä esteinä; koko katosta ei suljeta laatikoksi. */
function addSmithyColliders(collision: CollisionWorld) {
  const circle = (id: string, bx: number, by: number, radius: number) => {
    const [x, z] = fromLocal(SMITHY, bx, -by);
    collision.add({ id: `smithy:${id}`, kind: "circle", x, z, radius, blocksMovement: true, blocksMelee: true, blocksCamera: true });
  };
  const box = (id: string, x0: number, x1: number, y0: number, y1: number, blocksCamera = true) => {
    const [x, z] = fromLocal(SMITHY, (x0 + x1) / 2, -(y0 + y1) / 2);
    collision.add({
      id: `smithy:${id}`, kind: "box", x, z, yaw: SMITHY.yaw,
      halfX: (x1 - x0) / 2, halfZ: (y1 - y0) / 2,
      blocksMovement: true, blocksMelee: true, blocksCamera,
    });
  };
  for (const x of [-3, 3]) for (const y of [-2, 0, 2]) circle(`post:${x}:${y}`, x, y, 0.13);
  box("stone-wall", -3.2, 3.2, 1.7, 2.3);
  box("forge", -1.85, -0.1, 0.2, 1.6);
  box("bellows", -3.0, -1.8, 0.4, 1.4, false);
  circle("anvil", 0.35, 0.3, 0.32);
  circle("stone-anvil", 1.45, -0.4, 0.4);
  box("quench-trough", 0.2, 1.5, 0.98, 1.66, false);
  circle("water-tub", 2.3, 1.22, 0.33);
  circle("charcoal", -2.35, -0.95, 0.55);
  circle("slag", 3.8, 1.15, 0.7);
  box("spear-rack", 0.6, 2.9, -3.7, -3.0, false);
}

/**
 * Markkinoiden monikappaleiset esteet: kojujen paalut, nahkasuojan tuulensuoja, aseteline ja laiva.
 * Kojujen alle pääsee kävelemään (räystäs yli 2 m), joten katosta ei suljeta laatikoksi.
 */
function addMarketColliders(collision: CollisionWorld) {
  const circle = (id: string, at: { x: number; z: number; yaw: number }, lx: number, lz: number, radius: number, blocksMelee = true) => {
    const p = localPoint(at, lx, lz);
    collision.add({ id: `market:${id}`, kind: "circle", x: p.x, z: p.z, radius, blocksMovement: true, blocksMelee, blocksCamera: false });
  };
  const box = (id: string, at: { x: number; z: number; yaw: number }, lx: number, lz: number, halfX: number, halfZ: number, height?: number, blocksCamera = false) => {
    const p = localPoint(at, lx, lz);
    collision.add({
      id: `market:${id}`, kind: "box", x: p.x, z: p.z, yaw: at.yaw, halfX, halfZ,
      blocksMovement: true, blocksMelee: true, blocksCamera, ...(height === undefined ? {} : { top: groundHeight(p.x, p.z) + height }),
    });
  };
  for (const stall of MARKET_STALLS) {
    // Blenderin piste (bx, by) on paikallinen (bx, -by).
    if (stall.model === "katos_vaate") {
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) circle(`${stall.key}:post${sx}${sy}`, stall, sx * 1.4, -sy * 1.1, 0.12);
      for (const sx of [-1, 1]) circle(`${stall.key}:stake${sx}`, stall, sx * 1.95, -1.95, 0.1, false);
    } else if (stall.model === "katos_tuohi") {
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) circle(`${stall.key}:post${sx}${sy}`, stall, sx * 1.45, -sy * 1.05, 0.14);
    } else if (stall.model === "katos_nahka") {
      for (const sx of [-1, 1]) circle(`${stall.key}:post${sx}`, stall, sx * 1.2, 0, 0.1);
      box(`${stall.key}:windbreak`, stall, 0, -0.525, 1.3, 0.475, 1.2, true);
    } else if (stall.model === "aseteline") {
      box(`${stall.key}:rack`, stall, 0, 0.025, 1.7, 0.525, 2.1);
    } else if (stall.model === "turkisteline") {
      box(`${stall.key}:rack`, stall, 0, -0.05, 1.6, 0.35, 1.9, true);
    }
  }
  // Laiva (market_boat.py): runko laatikkona ja päät ympyröinä; ohjausmela ja haarapukit erikseen. Laivaan ei
  // kävellä. Paikallinen (u, s) on Blenderin (x, y).
  const ship = { x: SHIP.x, z: SHIP.z, yaw: SHIP.yaw };
  const shipBox = (id: string, u: number, s: number, halfX: number, halfZ: number) => box(`ship:${id}`, ship, u, -s, halfX, halfZ, undefined, true);
  shipBox("hull", 0, 0, 1.3, 4.6);
  shipBox("rudder", -0.7, 5.3, 0.2, 1.0);
  circle("ship:bow", ship, 0, 5.2, 0.6);
  circle("ship:stern", ship, 0, -5.1, 0.6);
  circle("ship:trestle1", ship, 1.75, 1.2, 0.15);
  circle("ship:trestle2", ship, -1.75, -1.2, 0.15);
}

/** Onko piste rakennuksen, nuotion tai muun kiinteän kohteen alla (pad laajentaa aluetta). */
function blocked(x: number, z: number, pad: number) {
  if (MARKET) {
    // Laiva ja sen vetouoma pysyvät vapaina kasvillisuudesta ja kivistä.
    const { u, s } = shipLocal(x, z);
    if (Math.abs(u) < 2.4 + pad && s > -SHIP.bow - 0.6 - pad && s < SHIP.stern + 0.6 + pad) return true;
  }
  if (FARM) {
    // Sikojen tonkima aitaus on paljasta maata, ja veneen ympärys pysyy vapaana.
    if (x > FARM_PEN.x0 - 0.2 - pad && x < FARM_PEN.x1 + 0.2 + pad && z > FARM_PEN.z0 - 0.2 - pad && z < FARM_PEN.z1 + 0.2 + pad) return true;
    if (Math.hypot(x - BOAT_AT.x, z - BOAT_AT.z) < 2.0 + pad) return true;
  }
  if (LAKESIDE) {
    if (Math.abs(x - JETTY_AT.x) < 1.3 + pad && z > JETTY_AT.z - 1.2 - pad && z < JETTY_AT.z + JETTY.len + 0.8 + pad) return true;
    if (Math.hypot(x - BOAT_AT.x, z - BOAT_AT.z) < 2.3 + pad) return true;
  }
  for (const c of SITE.circles) if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return true;
  // Polunsuun polku pysyy avoimena: ei puita eikä kiviä, varvikko ja heinä harvenevat reunoille.
  if (pathDist(x, z) < 1.0 + Math.max(0, pad)) return true;
  for (const f of SITE.footprints) {
    const [lx, lz] = toLocal(f, x, z);
    if (Math.abs(lx) < f.hx + pad && lz < f.front + pad && lz > -f.back - pad) return true;
  }
  return false;
}

/** Koivurannan tallatut kulkureitit: keskipihalta polunsuulle, talolle, rantaan, aitaukselle ja saunalle. */
const FARM_WALKS = ([
  [{ x: 11, z: -8.6 }, { x: 5.5, z: -2.4 }], [{ x: 5.5, z: -2.4 }, { x: 0, z: 0.6 }], [{ x: 0, z: 0.6 }, { x: -4.4, z: -6 }],
  [{ x: 0, z: 0.6 }, { x: 0.4, z: 11 }], [{ x: 0, z: 0.6 }, { x: -8, z: 2 }], [{ x: 0, z: 0.6 }, { x: 9, z: 4.8 }],
] as const);
function segmentDist(x: number, z: number, a: Point, b: Point) {
  const vx = b.x - a.x, vz = b.z - a.z;
  const k = THREE.MathUtils.clamp(((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz), 0, 1);
  return Math.hypot(x - a.x - vx * k, z - a.z - vz * k);
}

// ---------- Polut ja erämaa ----------
const PATHS = sceneTrails(ARENA, AMBUSH ? AMBUSH_VARIANT : false);

/** Lyhin etäisyys polun keskiviivaan (m). */
function pathDist(x: number, z: number): number {
  let best = Infinity;
  for (const p of PATHS) {
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = p[i + 1];
      if (Math.abs(x - a.x) > best + 3 && Math.abs(x - b.x) > best + 3) continue;
      if (Math.abs(z - a.z) > best + 3 && Math.abs(z - b.z) > best + 3) continue;
      const vx = b.x - a.x, vz = b.z - a.z, wx = x - a.x, wz = z - a.z;
      const t = THREE.MathUtils.clamp((wx * vx + wz * vz) / (vx * vx + vz * vz || 1), 0, 1);
      best = Math.min(best, Math.hypot(wx - vx * t, wz - vz * t));
    }
  }
  return best;
}

/** Erämaan suoniitty 0..1: matala, märkä ja puuton painanne keskellä, repaleinen reuna. */
function bogMix(x: number, z: number) {
  const ex = (x + 6) / 30, ez = (z - 4) / 23;
  const k = Math.hypot(ex, ez) + (noise2(x * 0.06 + 2, z * 0.06) - 0.5) * 0.35;
  return 1 - THREE.MathUtils.smoothstep(k, 0.72, 1.02);
}
/** Erämaan paloaukea 0..1 (kaakossa): kaatuneita ja pystyyn kuolleita puita, mustaa maata. */
const BURN = { x: 52, z: -40 };
/** Erämaan riistan arvonta-alueet (metsästys): suoniityn ja paloaukean ydin ellipseinä. */
export const WILDS_ZONES = {
  bog: { x: -6, z: 4, rx: 19, rz: 14 },
  burn: { x: BURN.x, z: BURN.z, rx: 16, rz: 13 },
} as const;
function burnMix(x: number, z: number) {
  const k = Math.hypot(x - BURN.x, (z - BURN.z) * 1.2) / 24 + (noise2(x * 0.08, z * 0.08 + 6) - 0.5) * 0.4;
  return 1 - THREE.MathUtils.smoothstep(k, 0.7, 1.0);
}
/** Erämaan loivat moreenikumpareet ilman pientä pinnanvaihtelua. */
function wildsRaw(x: number, z: number) {
  return noise2(x * 0.017 + 4, z * 0.017) * 7.5 + noise2(x * 0.055 + 3, z * 0.055) * 1.8;
}
/** Suon pinnan taso: suon keskikohdan maasto hieman painettuna. */
const BOG_LEVEL = wildsRaw(-6, 4) - 0.45;
function wildsHeight(x: number, z: number) {
  // Suon ympäristö loivenee kohti suon tasoa (ei jyrkkää kuoppaa), kauempana maasto kumpuilee vapaasti.
  const k = Math.hypot((x + 6) / 30, (z - 4) / 23);
  const flat = (1 - THREE.MathUtils.smoothstep(k, 0.9, 2.6)) * 0.85;
  const base = wildsRaw(x, z) * (1 - flat) + (BOG_LEVEL + 0.45) * flat + noise2(x * 0.24, z * 0.24) * 0.3;
  const bog = bogMix(x, z);
  // Suon pinta on lähes tasainen; mättäät antavat vähän pintaa.
  return base * (1 - bog) + (BOG_LEVEL + noise2(x * 0.4, z * 0.4) * 0.25) * bog;
}

let rainPuddles: readonly SummerPuddle[] = [];

function terrainHeight(x: number, z: number): number {
  return baseTerrainHeight(x, z) - puddleDepression(rainPuddles, x, z);
}

/** Maaston pinta ilman rakennelmia (maastoverkko, rantakaistan laskenta). */
function baseTerrainHeight(x: number, z: number): number {
  if (WILDS) return wildsHeight(x, z);
  if (ESKER) return eskerHeight(x, z);
  if (ROTKO) return rotkoHeight(x, z);
  if (WIDE_LAND) return WATER_LEVEL + WIDE_LAND.height(x, z);
  const scenery = PATH_SCENERY;
  if (scenery?.eskerSourceX) return ambushEskerHeight(x, z);
  const r = Math.hypot(x, z);
  const n = noise2(x * 0.08, z * 0.08) * 2.2 + noise2(x * 0.3, z * 0.3) * 0.35;
  // Aukio on lähes tasainen, reunoilla maasto kumpuilee.
  const t = THREE.MathUtils.smoothstep(r, SITE.flat0, SITE.flat1);
  let h = n * (SITE.rough + (1 - SITE.rough) * t) + t * 1.5;
  if (CAIRN) {
    // Kallionokka: loiva kumpare, jonka laelta maa laskee rantaan, ja pinnassa matalia kalliokumpuja.
    const hx = x - 1, hz = z - 4;
    h += 1.15 * Math.exp(-(hx * hx / (2 * 13 * 13) + hz * hz / (2 * 12 * 12)));
    h += Math.abs(noise2(x * 0.32 + 5, z * 0.32) - 0.5) * 0.55 * (1 - THREE.MathUtils.smoothstep(r, 6, 20));
  }
  // Markkinoilla maa nousee loivasti pohjoiseen metsän reunaa kohti: polulta näkee torin ja laivan.
  if (MARKET) h += 1.3 * THREE.MathUtils.smoothstep(-z, 8, 28) + 0.5 * THREE.MathUtils.smoothstep(Math.abs(x), 22, 40);
  // Koivurannan rinne nousee heti talon takaa ja loivemmin pihan sivuilla.
  if (FARM) h += FARM_SLOPE.height * THREE.MathUtils.smoothstep(-z, FARM_SLOPE.from, FARM_SLOPE.to) + 1.2 * THREE.MathUtils.smoothstep(Math.abs(x), 20, 40);
  if (SAGE_HOME) h += SAGE_HILL.height * sageHillMix(x, z);
  if (scenery?.bogMix) {
    // Mättäät ovat matalia ja suo laskee pehmeästi polun länsipuolelle.
    const bottom = -0.75 + noise2(x * 0.38, z * 0.38) * 0.28;
    // Suonsilmä on 0,6 m:n painuma; sen vesitaso peittää pohjan (buildBogPools).
    return THREE.MathUtils.lerp(h, bottom, scenery.bogMix(x, z)) - (BOG_POOLS ? 0.6 * bogPool(x, z) : 0);
  }
  if (!LAKE) return h;
  const m = lakeMix(x, z);
  const lake = h * (1 - m) + lakeBed(z - shoreZ(x)) * m;
  return MARKET ? shipSlipway(x, z, lake) : lake;
}

/** Laivan vetouoma: köli lepää teloilla, joten maasto on laivan alla taso, joka laskee perää kohti
 *  (`shipGround`), ja sulautuu ympäröivään maastoon noin 2,4 metrin matkalla. */
function shipSlipway(x: number, z: number, h: number): number {
  const { u, s } = shipLocal(x, z);
  // Reunan kohina pitää uoman reunat epäsäännöllisinä (muuten vesiraja piirtyy suorana viivana). Telojen ja
  // pukkien alla kohinaa ei ole, jotta ne lepäävät tasolla.
  const base = Math.max(Math.abs(u) - SHIP.halfWidth, s - SHIP.stern - 0.4, -s - SHIP.bow - 0.2);
  const out = base + (noise2(x * 0.45, z * 0.45) - 0.5) * 1.2 * THREE.MathUtils.smoothstep(base, -0.2, 0.6);
  const w = 1 - THREE.MathUtils.smoothstep(out, 0, 2.4);
  if (w <= 0) return h;
  return h * (1 - w) + shipGround(THREE.MathUtils.clamp(s, -SHIP.bow - 0.2, SHIP.stern + 0.4)) * w;
}

/** Laiturin paikka: origo (maan päässä), kantopinnan korkeus ja sen alla olevan maan korkeus. */
const JETTY_AT = LAKESIDE
  ? (() => {
    const z = shoreZ(JETTY.x) + 1.3;
    const y = terrainHeight(JETTY.x, z);
    return { x: JETTY.x, z, y, top: y + JETTY.deck };
  })()
  : { x: 0, z: 0, y: 0, top: 0 };

/** Vene vedetty rantaan laiturin viereen, keula järvelle. */
const BOAT_AT = LAKESIDE || FARM
  ? (() => {
    const x = FARM ? FARM_BOAT_X : JETTY.x + 3.7, z = waterlineZ(x) - 0.3;
    return { x, z, y: terrainHeight(x, z) + 0.08, yaw: -0.12 };
  })()
  : { x: 0, z: 0, y: 0, yaw: 0 };

/** Sankarin aloituspaikka ja katseen suunta (yaw 0 = +z, π = -z). Kohtaukseen saavutaan polunsuulta:
 *  ensimmäisen polunsuun sisäpuolella, katse kohtaukseen (sceneLayout.entrySpawn). Kalmiston ja erämaan
 *  paikat on sommiteltu käsin saman polunsuun kohdalle. */
export const SPAWN = ARENA === "dream" ? dreamStart : CAIRN ? { x: -0.6, z: -9.5, yaw: 0.1 }
  // Erämaa: pohjoisen polunsuun sisäpuolella, katse polkua pitkin metsään.
  : WILDS ? { x: 10, z: -76, yaw: -0.1 }
  // Harju: pohjoisen polunsuun sisäpuolella laella, katse lakea pitkin etelään (koivikko vasemmalla).
  : ESKER ? { x: ridgeX(-86) + 0.5, z: -86, yaw: Math.atan2(ridgeX(-70) - ridgeX(-86), 16) }
  // Rannalla katse keittotulelle ja järvelle: mökki jää oikealle.
  : LAKESIDE ? (() => { const e = entrySpawn(LAYOUT); return { ...e, yaw: Math.atan2(LAKE_FIRE.x - e.x, LAKE_FIRE.z - e.z) }; })()
  // Pihalla portti on aidan kohdalla ja kamera pysyy aidan sisällä (camMaxR): aloitus syvemmällä portista.
  : HAS_YARD ? entrySpawn(LAYOUT, 6.4)
  // Rotkossa aloitus seinien välissä puronuomalla, katse kohti lippaa: polunsuu jää selän taakse.
  : ROTKO ? entrySpawn(LAYOUT, 12)
  : entrySpawn(LAYOUT);

/** Korkeus, jolla hahmot kävelevät: maasto, ja laiturin päällä sen kansi. */
export function groundHeight(x: number, z: number): number {
  if (ARENA === "dream") return 0;
  const h = terrainHeight(x, z);
  if (!LAKESIDE) return h;
  const lx = Math.abs(x - JETTY_AT.x), lz = z - JETTY_AT.z;
  if (lx > JETTY.half + 0.05 || lz < -0.4 || lz > JETTY.len + 0.1) return h;
  const w = THREE.MathUtils.smoothstep(lz, -0.4, 0.5);        // luiska maasta kannelle
  return h * (1 - w) + JETTY_AT.top * w;
}

/** Onko piste vedessä (maasto alle vesipinnan, laiturin ulkopuolella). */
function wet(x: number, z: number) {
  if (BOG_POOLS && bogPool(x, z) > 0.05) return true;
  return HAS_WATER && terrainHeight(x, z) < WATER_LEVEL + 0.12;
}

/** Kosteus 0..1: korkea arvo = sammalta, mustikkaa ja kuusia; matala = kuivaa kangasta. */
function moisture(x: number, z: number) {
  return noise2(x * 0.07 + 11.3, z * 0.07 - 4.1) * 0.75 + noise2(x * 0.23, z * 0.23 + 9) * 0.25;
}

export interface World {
  woundCover?: WoundCover;
  campfireLight: THREE.PointLight;
  environment: SummerEnvironment;
  puddles: readonly SummerPuddle[];
  /** Taivaasta laskettu ympäristökartta hahmojen metallipinnoille. */
  envMap: THREE.Texture;
  /** Valmistuu, kun Blender-mallit on ladattu ja sijoiteltu. */
  ready: Promise<void>;
  /** Maaston laatoittuvat tekstuurit muiden maanpintojen (suo) käyttöön. */
  groundTex: GroundTex;
  /** Metsän malli nimellä (esim. "grass_d"); tyhjä, kunnes mallit on ladattu. */
  proto(name: string): { geometry: THREE.BufferGeometry; material: THREE.Material }[];
  /** Yhteinen hahmojen, eläinten, maailmanesteiden ja vaara-alueiden 2,5D-rekisteri. */
  collision: CollisionWorld;
  /** Kohtauksen pienet, erikseen poistettavat esineet. Lista täyttyy ready-lupauksen aikana. */
  sceneItems(): readonly RuntimeSceneItem[];
  sceneItem(id: string): RuntimeSceneItem | undefined;
  /** Piilottaa tallennuksessa jo otetut esineet. Turvallinen kutsua ennen ready-lupausta. */
  setTakenSceneItemIds(ids: readonly string[]): void;
  /** Poistaa yhden esineen näkymästä ja estää sen myöhäisen luonnin. */
  removeSceneItem(id: string): boolean;
  /** Poistaa hahmon (esim. "louhi") kesken kohtauksen; false, jos häntä ei ole. */
  removeNpc(npcId: string): boolean;
  /** Vaihtaa hahmon tilan kesken kohtauksen (jousineito: "healed" = nousee seisomaan). */
  setNpcState(npcId: string, state: string): boolean;
  /** Siirtää kameran paikan pois rakennusten sisältä (pihapiirissä kehän sisäpuolelle). */
  clearCamera(pos: THREE.Vector3): void;
  songbirdDistance(point: { x: number; y: number; z: number }): number;
  /** focus = kulkija (sankari), jota pihan väki katsoo. */
  update(t: number, dt: number, camera: THREE.Camera, focus?: THREE.Vector3): void;
}

export type SceneItemTakeMode = "allowed" | "theft";

/** Renderöity, vuorovaikutettava maailmanesine. Inventaarion pysyvä tila on kampanjadomainissa. */
export interface RuntimeSceneItem {
  /** Vakaa paikkainstanssin sisäinen tunniste; sama ranta säilyttää tunnisteen myös raunioituneena. */
  id: string;
  siteId: string;
  itemId: string;
  quantity: number;
  takeMode: SceneItemTakeMode;
  ownerId?: string;
  /** Poistettava juuri; geometria ja materiaalit jaetaan prototyypin kanssa. */
  root: THREE.Group;
  /** Kohdistuksen maailmanpiste ja salliva säde, jotta ohuisiin ruokiin ei tarvitse osua pikselintarkasti. */
  focusWorldPosition: THREE.Vector3;
  focusRadius: number;
}

export interface GroundTex { mossDiff: THREE.Texture; mossNor: THREE.Texture; dirtDiff: THREE.Texture; dirtNor: THREE.Texture; }

/** Näkyvän maastoverkon pinta maassa lepääville hahmoille. */
export let groundSurface = groundHeight;

// ---------- Maasto: kolmen skannatun pinnan sekoitus ----------
function buildGround(
  scene: THREE.Scene, maxAniso: number, applyWetGround: (material: THREE.MeshStandardMaterial) => void,
  environment: SummerEnvironment,
): GroundTex {
  // Järven rannalla maasto ulottuu kauemmas (lahti aukeaa järvenselälle).
  // Erämaassa maasto jatkuu 80 m kuljettavan alueen (±100 m) yli; sen takana on horisonttimetsä.
  // Laajalla polkukohtaamisella verkko ulottuu saariin ja salmen vastarannalle (±160 m).
  const size = HUNT_LAND ? 380 : LAKE ? 360 : WIDE ? 320 : ROTKO ? 240 : 180, seg = HUNT_LAND ? 256 : LAKE ? 300 : WIDE ? 288 : SAGE_HOME ? 320 : ROTKO ? 240 : 200;   // tietäjän mäellä tiheämpi, jotta jalat osuvat pintaan
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const splat = new Float32Array(pos.count * 3);
  const burnt = new Float32Array(pos.count);
  // Sävy: x = vaalea hiekka, y = järven pohjan tumma karike.
  const tint = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, terrainHeight(x, z));
    const r = Math.hypot(x, z);
    const fire = Math.hypot(x - FIRE.x, z - FIRE.z);
    // Tallattu maa aukion keskellä ja nuotion ympärillä.
    let dirt = (1 - THREE.MathUtils.smoothstep(r, 1, SITE.dirtR)) * 0.8 + noise2(x * 0.6, z * 0.6) * 0.25 - 0.1;
    dirt = Math.max(dirt, 1 - THREE.MathUtils.smoothstep(fire, 0.8, 2.6));
    // Rakennusten edustat ja seinänvierustat ovat tallattua maata.
    for (const f of SITE.footprints) {
      const [lx, lz] = toLocal(f, x, z);
      const out = Math.max(Math.abs(lx) - f.hx, lz - f.front, -lz - f.back);
      dirt = Math.max(dirt, 1 - THREE.MathUtils.smoothstep(out + (noise2(x * 0.7, z * 0.7) - 0.5) * 1.2, 0.3, 2.2));
    }
    if (MARKET) {
      // Kojujen edustat ja laivan vetouoma ovat tallattua maata; torilta kulkee polku rantaan.
      for (const s of MARKET_STALLS) {
        const f = localPoint(s, 0, 1.2);
        const k = Math.hypot(x - f.x, z - f.z) + (noise2(x * 0.7, z * 0.7) - 0.5) * 1.4;
        dirt = Math.max(dirt, (1 - THREE.MathUtils.smoothstep(k, 1.2, 3.4)) * 0.85);
      }
      const sq = Math.hypot(x - MARKET_SQUARE.x, (z - MARKET_SQUARE.z) * 1.3) + (noise2(x * 0.35, z * 0.35) - 0.5) * 3;
      dirt = Math.max(dirt, (1 - THREE.MathUtils.smoothstep(sq, 3.5, 7.5)) * 0.55);
      const { u, s } = shipLocal(x, z);
      const slip = Math.max(Math.abs(u) - SHIP.halfWidth - 0.4, -s - SHIP.bow - 1.2) + (noise2(x * 0.8, z * 0.8) - 0.5) * 0.9;
      dirt = Math.max(dirt, (1 - THREE.MathUtils.smoothstep(slip, 0, 1.4)) * 0.9);
    }
    if (MAIN_CAMP) {
      // Puolivakinainen leiri: tulien ympärys, kotien edustat ja aukion keskusta on tallattu, reunat jäävät kasvulle.
      const wobble = (noise2(x * 0.5, z * 0.5) - 0.5) * 2;
      for (const f of CAMP_FIRES) dirt = Math.max(dirt, (1 - THREE.MathUtils.smoothstep(Math.hypot(x - f.x, z - f.z) + wobble, f.r + 1.2, f.r + 3.4)) * 0.9);
      for (const h of CAMP_HOUSES) {
        const dx = x - h.x - Math.sin(h.yaw) * (h.r + 0.8), dz = z - h.z - Math.cos(h.yaw) * (h.r + 0.8);
        dirt = Math.max(dirt, (1 - THREE.MathUtils.smoothstep(Math.hypot(dx, dz) + wobble * 0.6, 1.0, 2.8)) * 0.8);
      }
      const centre = Math.hypot((x - CAMP_ARENA.x) * 0.8, z - CAMP_ARENA.z) + wobble * 1.6;
      dirt = Math.max(dirt, (1 - THREE.MathUtils.smoothstep(centre, 5, 10.5)) * 0.62);
    }
    if (FARM) {
      // Aitauksen maa on tongittua; kotipolku kulkee polunsuulta talolle, rantaan ja aitaukselle.
      const out = Math.max(FARM_PEN.x0 - x, x - FARM_PEN.x1, FARM_PEN.z0 - z, z - FARM_PEN.z1) + (noise2(x * 0.8, z * 0.8) - 0.5) * 0.9;
      dirt = Math.max(dirt, (1 - THREE.MathUtils.smoothstep(out, 0, 1.1)) * 0.95);
      const line = Math.min(...FARM_WALKS.map(([a, b]) => segmentDist(x, z, a, b))) + (noise2(x * 0.7, z * 0.7) - 0.5) * 0.8;
      dirt = Math.max(dirt, (1 - THREE.MathUtils.smoothstep(line, 0.3, 1.3)) * 0.75);
    }
    if (LAKE) dirt = Math.max(dirt, (1 - THREE.MathUtils.smoothstep(pos.getY(i), WATER_LEVEL - 0.15, WATER_LEVEL + 0.3)) * 0.95);   // rantahiekka ja pohja
    if (WILDS) {
      // Erämaassa ei ole tallattua aukiota; suolla sammal, paloaukealla hiiltynyt maa.
      const burn = burnMix(x, z);
      dirt = burn * (0.55 + noise2(x * 0.5, z * 0.5) * 0.4);
      burnt[i] = burn * (0.75 + noise2(x * 0.3 + 1, z * 0.3) * 0.25);
    }
    dirt = THREE.MathUtils.clamp(dirt, 0, 1);
    const m = moisture(x, z) + (noise2(x * 0.9, z * 0.9) - 0.5) * 0.25;
    // Kalmisto on sammaleista ja jäkäläistä kalliokangasta: sammal alkaa heti ja havunneulaset jäävät vähäisiksi.
    const mossLo = CAIRN ? 0.28 : MARKET || FARM ? 0.05 : 0.42, mossHi = CAIRN ? 0.5 : MARKET || FARM ? 0.4 : 0.62;
    // Markkinoiden rantaniitty on vihreä myös keskeltä (muualla aukion keskus on neulasmaata).
    const mossEdge = MARKET || FARM ? 1 : THREE.MathUtils.smoothstep(r, SITE.shrub0 - 0.5, SITE.shrub1);
    let moss = THREE.MathUtils.smoothstep(m, mossLo, mossHi) * mossEdge * (1 - dirt);
    if (WILDS) moss = Math.max(moss, bogMix(x, z) * (1 - dirt));
    // Käräjäkivimäki on sammaleinen ja heinittynyt, pihan laidat laikukkaat.
    if (SAGE_HOME) moss = Math.max(moss, (0.35 + 0.65 * sageHillMix(x, z)) * THREE.MathUtils.smoothstep(noise2(x * 0.5 + 3, z * 0.5), 0.12, 0.5) * (1 - dirt));
    const scenery = PATH_SCENERY;
    if (scenery?.bogMix) {
      const bog = scenery.bogMix(x, z);
      const mud = bog * THREE.MathUtils.smoothstep(noise2(x * 0.17 + 2.1, z * 0.17), 0.35, 0.62);
      dirt = Math.max(dirt, mud * 0.76);
      moss = Math.max(moss, bog * (1 - dirt));
      if (BOG_POOLS && (HERB_BOG || x < -4)) {
        // Rajan rimpikaista: märkää, tummaa mutaa suonsilmien välissä. Silmien reunat ovat vaaleaa rahkaa.
        const edge = Math.abs(walkableDepth(LAYOUT, x, z)) + (noise2(x * 0.5, z * 0.5) - 0.5) * 1.2;
        const rimpi = (1 - THREE.MathUtils.smoothstep(edge, 0.4, 2.4)) * bog;
        dirt = Math.max(dirt, rimpi * 0.8);
        const pool = bogPool(x, z);
        moss = Math.max(moss * (1 - rimpi * 0.6), THREE.MathUtils.smoothstep(pool, 0.0, 0.25) * (1 - THREE.MathUtils.smoothstep(pool, 0.6, 0.9)));
        moss = Math.min(moss, 1 - dirt * 0.5);
        if (HERB_BOG) {
          const dry = herbHummock(x, z);
          dirt = Math.max(dirt * (1 - dry), dry * 0.95);
          moss *= 1 - dry;
        }
      }
    }
    const sourceX = scenery?.eskerSourceX;
    if (ESKER || sourceX) {
      // Harju: laki ja rinteet ovat kuivaa neulas- ja jäkäläkangasta, jyrkimmissä kohdissa sora pilkistää.
      // Alangolla koivikko on ruohoista ja kuusikko sammaleista.
      const sx = sourceX ? sourceX(x, z) : x;
      const rm = ridgeMix(sx, z), slope = eskerSlope(sx, z);
      dirt = Math.max(dirt, THREE.MathUtils.smoothstep(slope, 0.4, 0.72) * (0.35 + noise2(x * 0.4, z * 0.4) * 0.5) * (1 - dirt));
      const low = 1 - THREE.MathUtils.smoothstep(rm, 0.2, 0.55);
      // Laella ja rinteillä laikuittain sammalta ja varpua (harjukuvan vihreät pientareet), muuten neulasmaata.
      const patch = THREE.MathUtils.smoothstep(noise2(x * 0.11 + 3, z * 0.11 - 2), 0.45, 0.75) * 0.45;
      moss = THREE.MathUtils.clamp(moss * (1 - rm * 0.7) + low * (ridgeOffset(sx, z) < 0 ? 0.35 : 0.2) + rm * patch, 0, 1 - dirt);
    }
    if (WIDE_LAND) {
      // Rannat ja harju: hiekka poukamassa, rantakaistalla ja jyrkillä rinteillä; vedenalainen pohja tummuu.
      const y = pos.getY(i) - WATER_LEVEL;
      const e = 0.8;
      const slope = Math.hypot(WIDE_LAND.height(x + e, z) - WIDE_LAND.height(x - e, z), WIDE_LAND.height(x, z + e) - WIDE_LAND.height(x, z - e)) / (2 * e);
      // Jyrkimmät rinteet: hiekka ja sora pilkistävät laikuittain kasvillisuuden alta.
      const patch = THREE.MathUtils.smoothstep(noise2(x * 0.14 + 5, z * 0.14), 0.42, 0.68);
      const steep = THREE.MathUtils.smoothstep(slope, 0.85, 1.2) * patch * (0.7 + noise2(x * 0.4, z * 0.4) * 0.4);
      const shoreBand = WIDE_LAND.shoreDepth(x, z);
      // Rantapenkan jyrkkä reuna on multaa ja juurakkoa, harjun rinteet soraa ja hiekkaa.
      const sandy = WIDE_LAND.terrain === "isthmus" ? Math.max(WIDE_LAND.sand(x, z), steep) : WIDE_LAND.sand(x, z);
      if (WIDE_LAND.terrain === "shore") dirt = Math.max(dirt, steep * (1 - THREE.MathUtils.smoothstep(Math.abs(shoreBand), 1.5, 3)));
      const sand = THREE.MathUtils.clamp(sandy * (0.85 + noise2(x * 0.7, z * 0.7) * 0.3), 0, 1);
      dirt = Math.max(dirt, sand * 0.95);
      // Harjun kangas: jäkälä-, kanerva- ja puolukkalaikkuja neulasmaan seassa.
      if (WIDE_LAND.terrain === "isthmus") moss = Math.max(moss * 0.7, 0.5 * THREE.MathUtils.smoothstep(noise2(x * 0.09 + 2, z * 0.09 - 3), 0.35, 0.65));
      moss = Math.min(moss, 1 - dirt);
      const litter = THREE.MathUtils.smoothstep(-y, 0.08, 0.9) * (1 - sand * 0.7);
      tint.set([sand * (y > -0.9 ? 1 : 0.5), litter], i * 2);
    }
    if (ROTKO) {
      // Rotkon pohja on varjoisaa ja kosteaa: sammalta, neulasia ja puronuoman soraa. Jyrkät rinteet ovat
      // kallion takana piilossa, mutta tasangolla ja polunsuulla on tavallista kuusikon pohjaa.
      const slope = Math.abs(rotkoHeight(x + 0.8, z) - rotkoHeight(x - 0.8, z)) / 1.6;
      dirt = Math.max(dirt, THREE.MathUtils.smoothstep(slope, 0.6, 1.4) * 0.7);
      moss = Math.max(moss, (0.45 + 0.4 * THREE.MathUtils.smoothstep(noise2(x * 0.21 + 4, z * 0.21), 0.3, 0.7)) * (1 - dirt));
    }
    const needles = Math.max(0.05, 1 - moss - dirt) * (CAIRN ? 0.55 : 1);
    splat.set([needles, moss, dirt], i * 3);
  }
  groundSurface = groundSampler(geo);
  geo.setAttribute("splat", new THREE.BufferAttribute(splat, 3));
  geo.setAttribute("burnt", new THREE.BufferAttribute(burnt, 1));
  geo.setAttribute("tint", new THREE.BufferAttribute(tint, 2));
  geo.computeVertexNormals();

  const loader = new THREE.TextureLoader();
  const tex = (url: string, srgb: boolean) => {
    const t = loader.load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const uniforms = {
    tN: { value: tex(needlesDiffUrl, true) }, tM: { value: tex(mossDiffUrl, true) }, tD: { value: tex(dirtDiffUrl, true) },
    nN: { value: tex(needlesNorUrl, false) }, nM: { value: tex(mossNorUrl, false) }, nD: { value: tex(dirtNorUrl, false) },
    // Maastoon leikattava suorakaide (kuoppatalon kulkukuilu): keskipiste, etusuunta ja puolimitat (sivulle, eteen).
    uHoleC: { value: new THREE.Vector2() }, uHoleDir: { value: new THREE.Vector2(0, 1) }, uHoleHalf: { value: new THREE.Vector2(0, 0) },
  };
  if (ARENA === "homestead") {
    const [cx, cz] = fromLocal(PITHOUSE, 0, (PIT_HOLE.from + PIT_HOLE.to) / 2);
    uniforms.uHoleC.value.set(cx, cz);
    uniforms.uHoleDir.value.set(Math.sin(PITHOUSE.yaw), Math.cos(PITHOUSE.yaw));
    uniforms.uHoleHalf.value.set(PIT_HOLE.half, (PIT_HOLE.to - PIT_HOLE.from) / 2);
  }
  const pathMask = new THREE.DataTexture(rasterizeTrails(PATHS), TRAIL_MASK_SIZE, TRAIL_MASK_SIZE, THREE.RedFormat);
  pathMask.magFilter = THREE.LinearFilter;
  pathMask.minFilter = THREE.LinearMipmapLinearFilter;
  pathMask.generateMipmaps = true;
  pathMask.anisotropy = maxAniso;
  pathMask.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0 });
  const cloudSeed = (environment.seed >>> 0) % 256;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.uniforms.tPath = { value: pathMask };
    shader.uniforms.uBog = bogHole;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 splat;\nattribute float burnt;\nattribute vec2 tint;\nvarying vec3 vSplat;\nvarying float vBurnt;\nvarying vec2 vTint;\nvarying vec2 vGuv;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSplat = splat;\nvBurnt = burnt;\nvTint = tint;\nvGuv = position.xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform sampler2D tN, tM, tD, nN, nM, nD, tPath;
        uniform vec2 uHoleC, uHoleDir, uHoleHalf;
        varying vec3 vSplat;
        varying float vBurnt;
        varying vec2 vTint;
        varying vec2 vGuv;
        uniform float uCloudSeed, uCloudShadow;
        vec3 gW;
        vec2 gUvA, gUvB;
        ${BOG_GLSL}`,
      )
      .replace(
        "#include <map_fragment>",
        `vec2 hd = vGuv - uHoleC;
        if (abs(dot(hd, vec2(uHoleDir.y, -uHoleDir.x))) < uHoleHalf.x && abs(dot(hd, uHoleDir)) < uHoleHalf.y) discard;
        if (inBogHole(vGuv)) discard;   // laulettu suonsilmä (bog.ts)
        gUvA = vGuv * 0.27;
        gUvB = vGuv * 0.061 + vec2(0.37, 0.11);   // toinen mittakaava häivyttää laatoituksen toiston
        vec3 cN = mix(texture2D(tN, gUvA).rgb, texture2D(tN, gUvB).rgb, 0.4);
        vec3 cM = mix(texture2D(tM, gUvA).rgb, texture2D(tM, gUvB).rgb, 0.4);
        vec3 cD = mix(texture2D(tD, gUvA).rgb, texture2D(tD, gUvB).rgb, 0.4);
        // Pinnan oma kuvio terävöittää rajat: sammal kasvaa laikkuina, ei tasaisena liukuna.
        vec3 surface = vSplat;
        float path = texture2D(tPath, vGuv / ${TRAIL_MASK_SPAN.toFixed(1)} + 0.5).r;
        float wear = max(path - surface.z, 0.0) / max(1.0 - surface.z, 1e-5);
        surface = mix(surface, vec3(0.05, 0.0, 1.0), wear);
        gW = surface * vec3(0.75 + cN.r, 0.6 + cM.g * 2.2, 0.7 + cD.r);
        gW = pow(gW, vec3(3.0));
        gW /= (gW.x + gW.y + gW.z + 1e-5);
        diffuseColor.rgb *= cN * gW.x * 1.05 + cM * vec3(0.92, 1.08, 0.8) * gW.y + cD * vec3(0.72, 0.76, 0.78) * gW.z;
        // Paloaukea: hiiltynyt, harmaanmusta maa (laikuittain, kuvion mukaan).
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.2, 0.19, 0.18), clamp(vBurnt * (1.1 + cD.r), 0.0, 1.0));
        // Hiekka: maan kuvio vaaleaksi, kellertäväksi hiekaksi. Karike: järven pohja tummanruskeaksi.
        float sandLum = dot(cD, vec3(0.333));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.69, 0.65, 0.55) * (0.6 + sandLum * 1.1), clamp(vTint.x, 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.36, 0.25, 0.15), clamp(vTint.y, 0.0, 1.0));`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `vec3 gn = (texture2D(nN, gUvA).xyz * gW.x + texture2D(nM, gUvA).xyz * gW.y + texture2D(nD, gUvA).xyz * gW.z) * 2.0 - 1.0;
        normal = normalize(normal + (viewMatrix * vec4(gn.x, 0.0, -gn.y, 0.0)).xyz * 1.3);`,
      )
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
        if (uCloudShadow > 0.0) {
          float cloudPatch = sin(dot(vGuv, vec2(0.083, 0.058)) + uCloudSeed)
            + 0.48 * sin(dot(vGuv, vec2(-0.15, 0.094)) + 0.71 * uCloudSeed);
          float sunlight = 1.0 - uCloudShadow * smoothstep(0.20, 0.86, cloudPatch);
          reflectedLight.directDiffuse *= sunlight;
          reflectedLight.directSpecular *= sunlight;
        }`,
      );
    shader.uniforms.uCloudSeed = { value: cloudSeed };
    shader.uniforms.uCloudShadow = {
      value: environment.weather === "partlyCloudy" && !environment.mist ? 0.22 * (1 - 0.6 * environment.cloudShade) : 0,
    };
  };
  const ground = new THREE.Mesh(geo, mat);
  applyWetGround(mat);
  ground.receiveShadow = true;
  scene.add(ground);
  if (HOME) buildShoreMarks(scene, ground, homeLanding());
  return { mossDiff: uniforms.tM.value, mossNor: uniforms.nM.value, dirtDiff: uniforms.tD.value, dirtNor: uniforms.nD.value };
}

// ---------- Järven vesi ----------
/** Tumma, hiljainen vesipinta: taivas heijastuu, pinta väreilee hitaasti. Pohja näkyy läpi rannassa. */
function buildWater(scene: THREE.Scene, envMap: THREE.Texture, light: SummerLighting) {
  const geo = new THREE.PlaneGeometry(1800, 1800);
  geo.rotateX(-Math.PI / 2);
  const uTime = { value: 0 };
  // Polkukohtaamisen järvi on ruskean kirkas: matalassa tumma karikepohja näkyy läpi.
  const mat = new THREE.MeshStandardMaterial({
    color: WIDE ? 0x1d3534 : 0x2a5560, roughness: light.waterRoughness, metalness: 0.1, envMap, envMapIntensity: WIDE ? 1.1 : 1.25,
    transparent: true, opacity: WIDE ? 0.7 : 0.84,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vWp;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = (modelMatrix * vec4(position, 1.0)).xz;");
    shader.fragmentShader = dimSunGlint(shader.fragmentShader, light.sunGlint)
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nvarying vec2 vWp;")
      .replace(
        "#include <normal_fragment_maps>",
        `vec2 wp = vWp;
        float wa = sin(wp.x * 1.3 + uTime * 0.9 + sin(wp.y * 0.7 + uTime * 0.5)) + sin(wp.y * 1.7 - uTime * 0.7 + wp.x * 0.4) + sin((wp.x + wp.y) * 3.1 + uTime * 1.6) * 0.5;
        float wb = cos(wp.x * 1.1 - uTime * 0.6 + wp.y * 0.9) + cos(wp.y * 2.3 + uTime * 1.1) + cos((wp.x - wp.y) * 2.7 - uTime * 1.4) * 0.5;
        normal = normalize(normal + (viewMatrix * vec4(wa * 0.02, 0.0, wb * 0.02, 0.0)).xyz);`,
      );
  };
  const water = new THREE.Mesh(geo, mat);
  water.position.y = WATER_LEVEL;
  water.renderOrder = 1;
  scene.add(water);
  return { update(dt: number) { uTime.value += dt; } };
}

// ---------- Suonsilmät ----------
/** Suopolun tummavetiset silmät: jokaisella oma pieni vesitaso painuman reunan alapuolella (ambushLandscape.ts). */
function buildBogPools(scene: THREE.Scene, envMap: THREE.Texture, light: SummerLighting) {
  const uTime = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({
    color: 0x0f110b, roughness: light.waterRoughness, metalness: 0.15, envMap, envMapIntensity: 0.9, transparent: true, opacity: 0.95,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vWp;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = (modelMatrix * vec4(position, 1.0)).xz;");
    shader.fragmentShader = dimSunGlint(shader.fragmentShader, light.sunGlint)
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nvarying vec2 vWp;")
      .replace(
        "#include <normal_fragment_maps>",
        `float wa = sin(vWp.x * 2.1 + uTime * 0.6) + sin(vWp.y * 2.6 - uTime * 0.45);
        normal = normalize(normal + (viewMatrix * vec4(wa * 0.008, 0.0, wa * 0.006, 0.0)).xyz);`,
      );
  };
  for (const pool of POOLS) {
    // Vesitaso on reunan matalimman kohdan alapuolella, joten kiekon reuna jää turpeen alle.
    let rim = Infinity;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      rim = Math.min(rim, terrainHeight(pool.x + Math.cos(a) * pool.r * 1.02, pool.z + Math.sin(a) * pool.r * 1.02));
    }
    const geo = new THREE.CircleGeometry(pool.r * 1.12, 28);
    geo.rotateX(-Math.PI / 2);
    const disc = new THREE.Mesh(geo, mat);
    disc.position.set(pool.x, rim - 0.06, pool.z);
    disc.renderOrder = 1;
    scene.add(disc);
  }
  return { update(dt: number) { uTime.value += dt; } };
}

/** Suonsilmään ei voi kävellä: keskiosa on syvää vettä. */
function addBogPoolColliders(collision: CollisionWorld) {
  POOLS.forEach((pool, i) => collision.add({
    id: `bogpool:${i}`, kind: "circle", x: pool.x, z: pool.z, radius: pool.r * 0.82, blocksMovement: true, blocksMelee: false,
  }));
}

// ---------- Kaukainen vastaranta ----------
/** Järven vastaranta: kaksi matalaa metsäharjua kaukana horisontissa (z 330–460 m). Ne ovat oma verkkonsa ilman
 *  sumua (sumu peittäisi ne kokonaan) ja väri on valmiiksi sekoitettu sumun väriin, jolloin ne näkyvät vaaleina siluetteina. */
function buildFarShore(scene: THREE.Scene, fog: THREE.Color, yaw = 0) {
  // Kalmistolla vastaranta on lähes sumun peitossa: vaaleita, himmeitä siluetteja.
  const layers = [
    { z0: 330, depth: 60, h: 11, fogMix: CAIRN ? 0.78 : 0.55, tint: 0x35504a, seed: 3.0 },
    { z0: 410, depth: 70, h: 22, fogMix: CAIRN ? 0.9 : 0.74, tint: 0x40605a, seed: 9.0 },
  ];
  for (const L of layers) {
    const w = 1700, nx = 220, nz = 8;
    const geo = new THREE.PlaneGeometry(w, L.depth, nx, nz);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    const base = new THREE.Color(L.tint).lerp(fog, L.fogMix);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), u = (pos.getZ(i) + L.depth / 2) / L.depth;       // u 0 = vedenpuoleinen reuna
      const ridge = 0.45 + noise2(x * 0.004 + L.seed, L.seed) * 0.75 + noise2(x * 0.017, L.seed + 4) * 0.35;
      const jag = (noise2(x * 0.45 + L.seed, u * 3) - 0.5) * 0.12 + (noise2(x * 0.12, L.seed) - 0.5) * 0.18;   // havupuurivin pykälät
      const h = L.h * ridge * THREE.MathUtils.smoothstep(u, 0.0, 0.5) * (1 + jag);
      pos.setXYZ(i, x, -1.2 + h, pos.getZ(i) + L.z0 + L.depth / 2);
      c.copy(base).multiplyScalar(0.88 + 0.22 * THREE.MathUtils.smoothstep(h, 0, L.h * 0.9));
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    mesh.rotation.y = yaw;
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
}

// ---------- Nuotion liekki ----------
const FLAME_FRAG = `
  uniform float uTime; uniform float uSeed; varying vec2 vUv;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a*noise(p); p = p*2.03 + 7.1; a *= 0.5; } return s; }
  void main(){
    float y = vUv.y;
    float x = (vUv.x - 0.5) * 2.0;
    float n = fbm(vec2(x*1.7 + uSeed*7.0, y*2.3 - uTime*1.7));
    float n2 = fbm(vec2(x*4.5 - uSeed*3.0, y*5.0 - uTime*3.1));
    x += (n - 0.47) * 0.75 * y;                         // liekki huojuu enemmän ylhäällä
    float width = mix(0.78, 0.02, pow(y, 0.75));
    float body = 1.0 - smoothstep(width*0.35, width, abs(x));
    float f = body * (0.5 + 1.0*n) * (1.0 - y*0.7) + (n2 - 0.5) * 0.45 * body;
    f *= smoothstep(0.0, 0.07, y);
    float a = smoothstep(0.26, 0.6, f);
    vec3 col = mix(vec3(1.0, 0.20, 0.02), vec3(1.0, 0.55, 0.10), smoothstep(0.28, 0.55, f));
    col = mix(col, vec3(1.0, 0.90, 0.60), smoothstep(0.6, 0.95, f));
    gl_FragColor = vec4(col * a * 0.8, a);
  }`;

function softDot(inner: string, outer: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, inner);
  grd.addColorStop(1, outer);
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Savupatsas: pehmeät harmaat pilvet, jotka nousevat, ajelehtivat tuulessa ja haihtuvat. */
function makeSmoke(parent: THREE.Object3D, count: number, life: number, y0: number, size: number, alpha: number, tone: [number, number, number] = [0.42, 0.40, 0.38]) {
  const sPos = new Float32Array(count * 3);
  const sCol = new Float32Array(count * 4);
  const sLife = new Float32Array(count);
  for (let i = 0; i < count; i++) sLife[i] = (i / count) * life;
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute("color", new THREE.BufferAttribute(sCol, 4));
  const smoke = new THREE.Points(
    sGeo,
    new THREE.PointsMaterial({ map: softDot("rgba(255,255,255,0.55)", "rgba(255,255,255,0)"), size, transparent: true, depthWrite: false, vertexColors: true }),
  );
  smoke.frustumCulled = false;
  parent.add(smoke);
  return (dt: number) => {
    for (let i = 0; i < count; i++) {
      sLife[i] += dt;
      if (sLife[i] > life) sLife[i] = 0;
      const l = sLife[i], seed = i * 2.11;
      sPos[i * 3] = Math.sin(seed + l * 0.6) * 0.12 * l + l * l * 0.035;      // heikko tuuli vie savua
      sPos[i * 3 + 1] = y0 + l * 1.25;
      sPos[i * 3 + 2] = Math.cos(seed * 1.3 + l * 0.5) * 0.12 * l;
      const a = Math.sin((l / life) * Math.PI) * alpha;
      sCol.set([tone[0], tone[1], tone[2], a], i * 4);
    }
    sGeo.attributes.position.needsUpdate = true;
    sGeo.attributes.color.needsUpdate = true;
  };
}

/** Pieni paikallinen kipinäallas ahjolle ja alasimelle. */
function makeSmithySparks(parent: THREE.Object3D, color: number, count = 32) {
  const pos = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  const life = new Float32Array(count);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    map: softDot("rgba(255,255,255,1)", "rgba(255,255,255,0)"), color, size: 0.075,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  points.frustumCulled = false;
  parent.add(points);
  let cursor = 0;
  return {
    emit(n: number, speed: number) {
      for (let i = 0; i < n; i++) {
        const k = cursor++ % count;
        pos.set([0, 0, 0], k * 3);
        vel.set([(Math.random() - 0.5) * speed, (0.55 + Math.random() * 0.8) * speed, (Math.random() - 0.5) * speed], k * 3);
        life[k] = 0.3 + Math.random() * 0.4;
      }
    },
    update(dt: number) {
      for (let i = 0; i < count; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        vel[i * 3 + 1] -= 2.4 * dt;
        if (life[i] <= 0) pos[i * 3 + 1] = -100;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

/**
 * Nuotion rakenne kohtauksittain (fires.glb): malli, liekin leveys ja korkeus suhteessa perusliekkiin sekä
 * liekin pohjan nosto (ristikossa tuli palaa pölkkyjen päällä) sekä kivikehän törmäyssäde (r). Kohtaukset ilman
 * riviä eivät saa nuotiomallia.
 */
const FIRE_PITS: Partial<Record<ArenaId, { model: string; w: number; h: number; lift: number; r: number; embers?: number }>> = {
  clearing: { model: "nuotio_tahti", w: 0.95, h: 0.62, lift: 0, r: 0.8 },
  homestead: { model: "nuotio_keko", w: 0.82, h: 0.75, lift: 0.04, r: 0.75 },
  yard: { model: "nuotio_ristikko", w: 0.92, h: 0.9, lift: 0.14, r: 0.9 },
  market: { model: "nuotio_tahti", w: 0.95, h: 0.62, lift: 0, r: 0.8 },
  // Sepän emännän keittotuli: pata tulikivillä, liekki nuoleskelee padan kylkiä.
  smithy: { model: "keittotuli", w: 1.5, h: 0.37, lift: 0, r: 0.55, embers: 24 },
  lakefarm: { model: "keittotuli", w: 1.5, h: 0.37, lift: 0, r: 0.55, embers: 24 },
  muori: { model: "keittotuli", w: 1.5, h: 0.37, lift: 0, r: 0.55, embers: 24 },
  raidercamp: { model: "nuotio_ristikko", w: 0.92, h: 0.9, lift: 0.14, r: CAMP_FIRES[0].r },
};
const FIRE_PIT = FIRE_PITS[ARENA];

interface FireOptions {
  x: number; z: number;
  /** Koko tuli (liekit, hehku, kipinät, savu ja valon korkeus). */
  scale: number;
  /** Liekin leveys ja korkeus sekä pohjan nosto metreinä ennen skaalausta. */
  w?: number; h?: number; lift?: number;
  /** Valon voimakkuus ja kantama. */
  light?: number; range?: number;
  /** Padan suun korkeus maasta, jos padasta nousee höyryä. */
  steamY?: number;
  smoke?: boolean;
  /** Rovio: alkaa sytyttämättömänä (nollavoimalla ei savua, hehkua eikä tuhkaa), ja liekit peittävät taustan, jotta ne
   *  näkyvät oransseina kirkasta järveä vasten. */
  pyre?: boolean;
  embers?: number;
  /** Kipinät nousevat tämän säteen kehältä (padan reunoilta) eivätkä keskeltä. */
  emberRing?: number;
  /** Tuli on piilossa (esim. vihjeleirin sammunut nuotio). */
  out?: () => boolean;
  /** Tulen voima 0..1 (pääleirin käytetty nuotio hiipuu). Valo himmenee, mutta pysyy näkyvissä: valojen määrä ei saa vaihtua. */
  strength?: () => number;
}

/** Liekki, hehku, kipinät, savu ja valo; malli (kivet ja puut) sijoitetaan erikseen. */
function makeFire(scene: THREE.Scene, o: FireOptions) {
  const fy = groundHeight(o.x, o.z);
  const group = new THREE.Group();
  const fs = o.scale;
  const fw = o.w ?? 1, fh = o.h ?? 1, lift = o.lift ?? 0;
  const lightMax = o.light ?? 9;
  group.position.set(o.x, fy, o.z);
  group.scale.setScalar(fs);
  scene.add(group);

  // Kolme lomittaista liekkitasoa, jotka kääntyvät kameraa kohti.
  const flames: THREE.ShaderMaterial[] = [];
  const billboard = new THREE.Group();
  billboard.position.y = lift;
  group.add(billboard);
  [[1.15, 1.7, 0.0, 0], [0.8, 1.25, 0.06, 1.7], [0.55, 0.9, 0.12, 4.1]].forEach(([w, h, zoff, seed]) => {
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uSeed: { value: seed + o.x } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: o.pyre ? FLAME_FRAG.replace("col * a * 0.8", "col * a * 1.5") : FLAME_FRAG,
      transparent: true, depthWrite: false, blending: o.pyre ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(w * fw, h * fh), m);
    if (o.pyre) q.renderOrder = 2;   // järven pinta piirretään ennen liekkejä
    q.position.set(0, (h * fh) / 2 + 0.08, zoff);
    billboard.add(q);
    flames.push(m);
  });

  // Hehku maassa ja tuhkakehä.
  const ash = new THREE.Mesh(
    new THREE.CircleGeometry(1.0, 24),
    new THREE.MeshBasicMaterial({ map: softDot("rgba(8,7,6,0.95)", "rgba(8,7,6,0)"), transparent: true, depthWrite: false }),
  );
  ash.rotation.x = -Math.PI / 2;
  ash.position.y = 0.03;
  group.add(ash);
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 20),
    new THREE.MeshBasicMaterial({ map: softDot("rgba(255,120,30,1)", "rgba(255,60,0,0)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.06;
  group.add(glow);

  const light = new THREE.PointLight(0xff8a3c, lightMax, o.range ?? 16, 1.5);
  const ly = fy + (0.9 * fh + lift) * fs;
  light.position.set(o.x, ly, o.z);
  if (lightMax > 0) scene.add(light);

  // Kipinät
  const emberCount = o.embers ?? 70;
  const ring = (o.emberRing ?? 0) / fs;
  const ePos = new Float32Array(emberCount * 3);
  const eLife = new Float32Array(emberCount);
  for (let i = 0; i < emberCount; i++) eLife[i] = (i / emberCount) * 2.4;
  const eGeo = new THREE.BufferGeometry();
  eGeo.setAttribute("position", new THREE.BufferAttribute(ePos, 3));
  const embers = new THREE.Points(
    eGeo,
    new THREE.PointsMaterial({ map: softDot("rgba(255,255,255,1)", "rgba(255,255,255,0)"), color: 0xffa040, size: 0.07, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  embers.frustumCulled = false;
  group.add(embers);

  const haze = new THREE.Group();
  group.add(haze);
  const smoke = o.smoke === false ? null : makeSmoke(haze, 22, 7, 1.2 * fh + lift, 2.2, 0.16);
  // Keittotulella padasta nousee ohut höyry.
  const steam = o.steamY !== undefined ? makeSmoke(group, 9, 3.4, o.steamY / fs, 0.5, 0.11) : null;

  let ft = 0;
  return {
    light,
    update(dt: number, camera: THREE.Camera) {
      // Maailma rakentuu jo moduulien latauksessa; kampanjan leiritila asetetaan vasta initScene3d:ssä.
      group.visible = !o.out?.();
      light.visible = group.visible;
      if (!group.visible) return;
      ft += dt;
      flames.forEach((m) => (m.uniforms.uTime.value = ft));
      billboard.rotation.y = Math.atan2(camera.position.x - o.x, camera.position.z - o.z);
      const power = o.strength?.() ?? 1;
      billboard.scale.setScalar(0.25 + 0.75 * power);
      billboard.visible = power > 0.08;
      embers.visible = power > 0.3;
      if (o.pyre) { ash.visible = haze.visible = power > 0.02; glow.visible = ash.visible && lightMax > 0; }
      const flick = 0.78 + 0.14 * Math.sin(ft * 11 + o.x) * Math.sin(ft * 6.3 + 1) + 0.08 * Math.sin(ft * 23.7);
      light.intensity = lightMax * flick * power;
      light.position.x = o.x + Math.sin(ft * 7.1) * 0.06;
      light.position.z = o.z + Math.cos(ft * 5.3) * 0.06;
      (glow.material as THREE.MeshBasicMaterial).opacity = (0.6 + 0.4 * flick) * (0.3 + 0.7 * power);
      for (let i = 0; i < emberCount; i++) {
        eLife[i] += dt;
        if (eLife[i] > 2.4) eLife[i] = 0;
        const l = eLife[i], seed = i * 1.37;
        ePos[i * 3] = Math.sin(seed + l * 2.3) * 0.22 * (0.3 + l) + Math.sin(seed * 2.9) * ring;
        ePos[i * 3 + 1] = 0.35 * fh + lift + l * 1.5 + Math.sin(seed * 3 + l * 5) * 0.05;
        ePos[i * 3 + 2] = Math.cos(seed * 1.7 + l * 1.7) * 0.22 * (0.3 + l) + Math.cos(seed * 2.9) * ring;
      }
      eGeo.attributes.position.needsUpdate = true;
      smoke?.(dt);
      steam?.(dt);
    },
  };
}

function buildFire(scene: THREE.Scene) {
  if (RUIN || NO_FIRE) {
    // Tuhon jälkeen tuli on sammunut (tuhka on mallissa); kalmistolla ei ole tulta lainkaan: ei liekkiä, hehkua, kipinöitä, savua eikä valoa.
    const dead = new THREE.PointLight(0xff8a3c, 0, 16, 1.5);
    dead.visible = false;
    scene.add(dead);
    return { light: dead, update() { /* sammunut */ } };
  }
  return makeFire(scene, {
    x: FIRE.x, z: FIRE.z, scale: SITE.fireScale ?? 1, w: FIRE_PIT?.w, h: FIRE_PIT?.h, lift: FIRE_PIT?.lift,
    embers: FIRE_PIT?.embers, emberRing: FIRE_PIT?.model === "keittotuli" ? 0.24 : 0,
    // Keittotulella padasta nousee höyry (rannan padan suu 0,92 m, maapadan 0,48 m).
    steamY: LAKESIDE ? 0.92 : FIRE_PIT?.model === "keittotuli" ? 0.48 : undefined, out: raidFireOut,
    strength: MAIN_CAMP ? () => campFireStrength.main : undefined,
  });
}

// ---------- Blender-mallien sijoittelu ----------
type Proto = { geometry: THREE.BufferGeometry; material: THREE.Material }[];

interface SceneItemPlacement {
  id: string;
  siteId: string;
  itemId: string;
  model: string;
  quantity: number;
  takeMode: SceneItemTakeMode;
  ownerId?: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale?: number;
  focusY: number;
  focusRadius: number;
}

function prepareMaterials(protos: Map<string, Proto>, maxAniso: number) {
  const seen = new Set<THREE.Material>();
  for (const parts of protos.values()) {
    for (const p of parts) {
      const m = p.material as THREE.MeshStandardMaterial;
      if (seen.has(m)) continue;
      seen.add(m);
      for (const t of [m.map, m.normalMap]) if (t) t.anisotropy = maxAniso;
      if (/Rock/.test(m.name)) {
        // Skannin kiilto pois ja sävy harmaan graniitin suuntaan.
        m.roughness = 1;
        m.metalness = 0;
        m.color.setRGB(0.82, 0.86, 0.9);
        m.normalScale.setScalar(0.6);
      }
      if (/Thatch|Daub|Turf|Wattle|Wood|PoleBark|BirchBark|Dark/.test(m.name)) {
        // Pihapiirin rakennukset: mattapintaisia; ohuet seinät ja katot näkyvät molemmilta puolilta.
        m.roughness = 1;
        m.metalness = 0;
        m.side = THREE.DoubleSide;
        m.shadowSide = THREE.DoubleSide;
        // Sävyn viritys pelin valoon: punos ja puu ovat varjossa muuten lähes mustia, savi ja turve liian kylläisiä.
        if (/Wattle/.test(m.name)) m.color.setScalar(1.9);
        else if (/Wood|PoleBark/.test(m.name)) m.color.setScalar(1.45);
        else if (/Daub/.test(m.name)) m.color.setRGB(0.95, 1.0, 1.04);
        else if (/Turf/.test(m.name)) m.color.setRGB(0.8, 0.8, 0.8);
      }
      if (m.name === "M_BarkLOD") {
        // Kaukopuun runko on tasavärinen keskiarvo kaarnasta: ilman kaarnan uurteita ja varjoja se näyttää vaaleammalta.
        m.color.setScalar(0.62);
        m.roughness = 1;
        m.metalness = 0;
      }
      if (/Blood/.test(m.name)) {
        // Verilammikko on litteä läikkä maan päällä: nostetaan syvyydessä, ettei maaston epätasaisuus syö sitä.
        m.metalness = 0;
        m.roughness = 0.2;
        weatherBlood(m);
        m.polygonOffset = true;
        m.polygonOffsetFactor = -2;
        m.polygonOffsetUnits = -2;
      }
      if (/^M_Rotko/.test(m.name)) {
        // Rotkon kallio ja sammal: mattapinta (yksipuolinen; seinien takana on maastoa).
        m.metalness = 0;
        m.roughness = 1;
        // Kapeassa rotkossa on vähän suoraa valoa: vaaleampi kallio erottaa karhun ja lipan varjosta.
        if (m.name === "M_RotkoKallio") {
          m.color.multiplyScalar(1.35);
          // Sävyläiskät, valumajuovat, jäkälä ja sammal (rockSurface.ts): seinä ei näytä louhitulta.
          addRockVariation(m as THREE.MeshStandardMaterial);
        }
      }
      if (/^M_HH_/.test(m.name)) {
        // Talousesineet: mattapintaisia; punokset, oljet ja tuohi ovat ohuita pintoja.
        m.metalness = 0;
        m.roughness = Math.max(m.roughness, 0.85);
        if (/Weave|Straw|Kori|Bark|Birch/.test(m.name)) { m.side = THREE.DoubleSide; m.shadowSide = THREE.DoubleSide; }
      }
      if (/Foliage|Grass|Fern/.test(m.name)) {
        // Alfaleikatut oksakortit: ei läpinäkyvyyslajittelua, pehmeät reunat MSAA:lla.
        m.transparent = false;
        // GLTFLoader sammuttaa syvyyskirjoituksen BLEND-materiaaleilta. Ilman sitä myöhemmin piirretty
        // (vesi, rungot, kaukaiset puut) maalautuu lähempien oksien päälle kuvakulmasta riippuen.
        m.depthWrite = true;
        m.alphaTest = 0.42;
        m.alphaToCoverage = true;
        m.side = THREE.DoubleSide;
        m.shadowSide = THREE.DoubleSide;
        m.metalness = 0;
        // Kortin kumpikin puoli valaistaan samalla (latvuksesta ulospäin osoittavalla) normaalilla.
        m.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            "#include <normal_fragment_begin>", "#undef DOUBLE_SIDED\n#include <normal_fragment_begin>");
        };
        // Kaukopuun kortit (forest_lod.glb) saavat valoa ylöspäin kallistetuilla normaaleilla eikä niissä
        // ole latvuksen sisäistä varjoa: tummennus sovittaa ne täysien puiden sävyyn vaihtorajalla.
        if (/FoliageLOD/.test(m.name)) { m.color.setRGB(LOD_TINT[0], LOD_TINT[1], LOD_TINT[2]); m.roughness = 1; }
        if (/BushFoliageFar/.test(m.name)) { m.color.setRGB(BUSH_LOD_TINT[0], BUSH_LOD_TINT[1], BUSH_LOD_TINT[2]); m.roughness = 1; }
        // Kameran lähellä ja sankarin edessä oleva lehvästö harvenee (engine/foliageFade.ts).
        addFoliageFade(m);
      }
    }
  }
}

/** Kaukopuiden lehvästön sävykerroin (RGB), katso prepareMaterials. Viritetty vertailukuvista. */
const LOD_TINT = [0.28, 0.38, 0.32] as const;
/** Kaukopensaan sävykerroin (RGB): mitattu pelissä täyden ja kaukopensaan pikseleistä neljästä suunnasta. */
const BUSH_LOD_TINT = [0.34, 0.46, 0.46] as const;

/** Puut ja pensaat, jotka piirretään Forest-järjestelmällä (forest.glb + forest_lod.glb, bushes.glb). */
const TREE_TYPES = new Set(["pine_a", "pine_b", "pine_c", "spruce_a", "spruce_b", "spruce_young", "birch_a", "birch_b", ...Object.keys(BUSH_RADIUS)]);

/** Pensaan upotus rinteessä (m): alarinteen puoleinen helma ei jää ilmaan. */
function bushSink(type: string, x: number, z: number, scale: number) {
  const e = 0.6;
  const slope = Math.hypot(groundHeight(x + e, z) - groundHeight(x - e, z), groundHeight(x, z + e) - groundHeight(x, z - e)) / (2 * e);
  return 0.03 + Math.min(0.5, slope) * plantRadius(type, scale) * 0.45;
}

function populate(
  scene: THREE.Scene,
  protos: Map<string, Proto>,
  collision: CollisionWorld,
  sceneItems: Map<string, RuntimeSceneItem>,
  takenSceneItems: ReadonlySet<string>,
) {
  const r = rand(1849);
  const dummy = new THREE.Object3D();
  const batches = new Map<string, THREE.Matrix4[]>();
  let dynamicTris = 0;
  let colliderId = 0;
  const reliefs = new Map<string, ReliefMap | null>();
  const reliefFor = (name: string) => {
    if (!PROP_COLLIDERS[name]?.relief) return null;
    if (!reliefs.has(name)) reliefs.set(name, propRelief(protos.get(name)));
    return reliefs.get(name) ?? null;
  };
  const put = (key: string, x: number, z: number, scale: number, yaw: number, sink = 0, tilt = 0, opts: { wetOk?: boolean; y?: number; solid?: boolean } = {}) => {
    if (!opts.wetOk && wet(x, z)) return;                     // ei puita, kiviä tai heinää veteen
    dummy.position.set(x, opts.y ?? groundHeight(x, z) - sink, z);
    dummy.rotation.set(tilt * (r() - 0.5), yaw, tilt * (r() - 0.5));
    const name = key.split("@")[0];
    // Erämaassa kaukana kuljettavan alueen ulkopuolella oleville ei tarvita törmäystä.
    // solid: false = ei estettä (harjun vesakon taimet: ohuiden vesojen läpi pääsee ja nuoli lentää).
    if (opts.solid !== false && (!OWN_PLACEMENT || walkableDepth(LAYOUT, x, z) > -4)) addPropCollider(collision, `prop:${name}:${colliderId++}`, name, x, z, scale, yaw, dummy.position.y, reliefFor(name));
    if (TREE_TYPES.has(name)) {
      // Puut piirtää Forest (lähellä täysi malli, kaukana kevennetty), ei kiinteä nippu.
      treeSpots.push({ type: name, x, y: dummy.position.y, z, scale, yaw, tiltX: dummy.rotation.x, tiltZ: dummy.rotation.z });
      return;
    }
    if (HUNT_LAND && /^(rock_|log$|juurakko$|kelo_pysty$)/.test(name)) {
      // Erämaan kivet ja kelot piirretään vain pelaajan lähellä (sumu peittää kauempana).
      propSpots.push({ type: name, x, y: dummy.position.y, z, scale, yaw, tiltX: dummy.rotation.x, tiltZ: dummy.rotation.z });
      return;
    }
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key)!.push(dummy.matrix.clone());
  };
  const treeSpots: TreeSpot[] = [];
  const propSpots: TreeSpot[] = [];
  const putSceneItem = (def: SceneItemPlacement) => {
    if (takenSceneItems.has(def.id)) return;
    const parts = protos.get(def.model);
    if (!parts?.length) { console.warn("Esinemalli puuttuu:", def.model); return; }
    const root = new THREE.Group();
    root.name = `scene-item:${def.id}`;
    root.position.set(def.x, def.y, def.z);
    root.rotation.y = def.yaw;
    root.scale.setScalar(def.scale ?? 1);
    root.userData.sceneItemId = def.id;
    for (const part of parts) {
      const mesh = new THREE.Mesh(part.geometry, part.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
      dynamicTris += (part.geometry.index?.count ?? part.geometry.attributes.position.count) / 3;
    }
    scene.add(root);
    sceneItems.set(def.id, {
      id: def.id,
      siteId: def.siteId,
      itemId: def.itemId,
      quantity: def.quantity,
      takeMode: def.takeMode,
      ownerId: def.ownerId,
      root,
      focusWorldPosition: new THREE.Vector3(def.x, def.y + def.focusY * (def.scale ?? 1), def.z),
      focusRadius: def.focusRadius * (def.scale ?? 1),
    });
  };
  /** Rakennus paikalleen pohjansa mukaan, etusivu keskipisteeseen päin. */
  const place = (key: string, f: Footprint, sink = 0.03) => put(key, f.x, f.z, 1, f.yaw, sink);

  // Puut: lähimmät kehänä aukion ympärillä, loput harvenevana metsänä.
  const trees: { x: number; z: number }[] = [];
  const tryTree = (x: number, z: number) => {
    const d = Math.hypot(x, z);
    if ((OPEN_LAND ? insideAmbush(x, z, 0.4) : d < SITE.treeMin) || blocked(x, z, 1.5) || pathDist(x, z) < 2.2) return;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 2.6)) return;
    // Markkinoilla rantaniitty ja polun alku pysyvät avoimina: metsä alkaa kuljettavan alueen takaa.
    if (MARKET && walkableDepth(LAYOUT, x, z) > -2.5) return;
    // Koivurannan piha on avoin: metsä alkaa heti sen takaa, pihakoivut ovat käsin sijoitettuja (FARM_TREES).
    if (FARM && walkableDepth(LAYOUT, x, z) > -1.2) return;
    // Tietäjän pihalla kulkualueen puut ovat käsin sijoitettuja (SAGE_TREES).
    if ((MUORI || MAIN_CAMP) && walkableDepth(LAYOUT, x, z) > -0.8) return;
    if (SAGE_HOME && (walkableDepth(LAYOUT, x, z) > -0.8 || SAGE_TREES.some((t) => Math.hypot(t.x - x, t.z - z) < 2.6))) return;
    // Kalmisto: näkymä järvelle jää auki, mäntymetsä on harvaa ja kumpareen ympärillä on tilaa.
    if (CAIRN && ((z > 7 && Math.abs(x) < 14) || Math.hypot(x - 1, z - 3) < 13 || r() < 0.4)) return;
    const scenery = PATH_SCENERY;
    const bog = scenery?.bogMix?.(x, z) ?? 0;
    const sourceX = scenery?.eskerSourceX?.(x, z);
    if (bog > 0.25 && r() > 0.06) return;
    if (sourceX !== undefined && ridgeMix(sourceX, z) > 0.6 && r() > 0.38) return;
    trees.push({ x, z });
    const m = moisture(x, z), k = r();
    let type: string;
    if (scenery?.bogMix) type = bog > 0.25 ? "pine_b" : k < 0.5 ? "spruce_a" : k < 0.85 ? "spruce_b" : "spruce_young";
    else if (sourceX !== undefined) {
      const offset = ridgeOffset(sourceX, z);
      if (ridgeMix(sourceX, z) > 0.46) type = k < 0.48 ? "pine_a" : k < 0.82 ? "pine_b" : "pine_c";
      else if (offset > 0) type = k < 0.55 ? "birch_a" : k < 0.82 ? "birch_b" : "pine_c";
      else type = k < 0.5 ? "spruce_a" : k < 0.82 ? "spruce_b" : "spruce_young";
    }
    else if (CAIRN) type = k < 0.4 ? (r() < 0.5 ? "birch_a" : "birch_b") : k < 0.46 ? ["spruce_a", "spruce_b"][Math.floor(r() * 2)] : ["pine_a", "pine_b", "pine_c"][Math.floor(r() * 3)];
    // Koivikko: neljä viidestä koivuja, seassa kuusentaimia ja rinteen mäntyjä.
    else if (FARM) type = k < 0.8 ? (r() < 0.55 ? "birch_a" : "birch_b") : k < 0.9 ? "spruce_young" : k < 0.95 ? "spruce_a" : "pine_a";
    else if (LAKESIDE) type = k < 0.06 ? (r() < 0.5 ? "birch_a" : "birch_b") : k < 0.84 ? ["spruce_a", "spruce_b", "spruce_a", "spruce_young"][Math.floor(r() * 4)] : ["pine_a", "pine_b", "pine_c"][Math.floor(r() * 3)];
    else if (k < 0.1) type = r() < 0.5 ? "birch_a" : "birch_b";
    else if (k < 0.1 + 0.42 * THREE.MathUtils.smoothstep(m, 0.38, 0.62) + 0.06) type = ["spruce_a", "spruce_b", "spruce_young"][Math.floor(r() * 3)];
    else type = ["pine_a", "pine_b", "pine_c"][Math.floor(r() * 3)];
    // Lähipuut heittävät varjon, kaukaiset eivät (säästää varjorenderöintiä).
    const scale = bog > 0.25 ? 0.38 + r() * 0.24 : 0.85 + r() * 0.35;
    put(type + (d < 34 ? "@near" : "@far"), x, z, scale, r() * Math.PI * 2, 0.05, 0.05);
  };
  // Erämaa sijoittelee omat puunsa, kivensä ja kelonsa; alla olevat aukion kehät ohitetaan (0 kierrosta).
  if (WILDS) placeWilds(put, protos);
  if (ESKER) placeEsker(put);
  if (ROTKO) placeRotko(put, collision, protos);
  if (WIDE_LAND) placeWideAmbush(put, WIDE_LAND, protos);
  // Väijytyksessä kehä kiertää soikiota (pidempi kehä, enemmän puita).
  const ringCount = OWN_PLACEMENT ? 0 : HERB_BOG ? 66 : AMBUSH ? 40 : 26;
  for (let i = 0; i < ringCount; i++) {
    const a = (i / ringCount) * Math.PI * 2 + r() * 0.2, d = SITE.treeMin + 0.4 + r() * 3.5;
    if (HERB_BOG) { const p = herbRim(a, 0.8 + r() * 3.5); tryTree(p.x, p.z); }
    else if (AMBUSH) { const p = ambushRim(a, d / SITE.treeMin); tryTree(p.x, p.z); }
    else tryTree(Math.cos(a) * d, Math.sin(a) * d);
  }
  if (MAIN_CAMP) {
    // Pääleirin aukio ei ole pyöreä: tiheä metsänreuna kiertää kuljettavan alueen monikulmiota.
    LAYOUT.bounds.forEach((a, i) => {
      const b = LAYOUT.bounds[(i + 1) % LAYOUT.bounds.length];
      const len = Math.hypot(b.x - a.x, b.z - a.z), side = Math.sign((b.x - a.x) * (CAMP_ARENA.z - a.z) - (b.z - a.z) * (CAMP_ARENA.x - a.x)) || 1;
      for (let s = 0.6; s < len; s += 1.15) {
        const out = 0.95 + r() * 3.6, k = s / len;
        tryTree(a.x + (b.x - a.x) * k + side * (b.z - a.z) / len * out, a.z + (b.z - a.z) * k - side * (b.x - a.x) / len * out);
      }
    });
  }
  for (let i = 0; i < (OWN_PLACEMENT ? 0 : 520); i++) {
    const a = r() * Math.PI * 2, d = SITE.treeMin + 1.8 + Math.pow(r(), 0.8) * 62;
    tryTree(Math.cos(a) * d, Math.sin(a) * d);
  }

  // Kivet, kelot ja risut.
  for (let i = 0; i < (OWN_PLACEMENT ? 0 : 46); i++) {
    const a = r() * Math.PI * 2;
    const d = SITE.treeMin - 2.2 + (i < 9 ? 0.6 + r() * 2 : 3 + r() * 38);      // treeMin - 2,2 = aukion reuna
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (blocked(x, z, 0.5)) continue;
    if (FARM && walkableDepth(LAYOUT, x, z) > -0.5) continue;
    // Metsäpolulla aukion keskiosa pysyy vapaana: kiviä vain metsän reunassa (alle 1,5 m reunasta).
    if (OPEN_LAND && (insideAmbush(x, z, -1.5) || (PATH_SCENERY?.bogMix?.(x, z) ?? 0) > 0.25 ||
      (PATH_SCENERY?.eskerSourceX && pathDist(x, z) < 2.3))) continue;
    // Käräjäkiviä on tasan kuusi: muita kiviä ei tule mäelle eikä kulkualueelle.
    if ((MUORI || MAIN_CAMP) && walkableDepth(LAYOUT, x, z) > -0.6) continue;
    if (SAGE_HOME && (walkableDepth(LAYOUT, x, z) > -0.6 || sageHillMix(x, z) > 0.02)) continue;
    const s = i < 9 ? 0.35 + r() * 0.35 : 0.25 + r() * 0.75;
    put(`rock_${1 + Math.floor(r() * 6)}@near`, x, z, s, r() * 6.28, 0.05, 0.3);
  }
  if (ARENA === "clearing") put("rock_3@near", OFFERING.x, OFFERING.z, 1.3, 0.7, 0.62);   // uhrikivi: sammaloitunut siirtolohkare
  if (MARKET) {
    const { x, z, scale, yaw } = MARKET_TRAIL_BOULDER;
    put("rock_3@near", x, z, scale, yaw, 0.55);
  }
  // Maaston käsin sijoitetut puut ja siirtolohkareet.
  for (const p of PATH_SCENERY?.props ?? []) put(`${p.key}@near`, p.x, p.z, p.s, p.yaw, p.key === "rock_3" ? 0.7 : 0.05);
  if (LAKESIDE) put("istuinhirsi@near", FIRE.x - 1.75, FIRE.z + 0.35, 1, Math.PI / 2 + 0.2, 0.02);     // istuinhirsi keittotulella
  else if (FARM) for (const s of FARM_SEATS) put("istuinhirsi@near", s.x, s.z, 1, s.yaw, 0.02);
  else if (MUORI) put("istuinhirsi@near", MUORI_SEAT.x, MUORI_SEAT.z, 1, MUORI_SEAT.yaw, 0.02);
  else if (!NO_FIRE && !MAIN_CAMP) put("log@near", FIRE.x + 1.9, FIRE.z + 1.3, 0.75, 2.2, 0.02);       // istuinpuu nuotiolla
  for (let i = 0; i < (OWN_PLACEMENT ? 0 : 7); i++) {
    const a = r() * 6.28, d = SITE.treeMin + 0.8 + r() * 26;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (OPEN_LAND && (insideAmbush(x, z, 0.5) || pathDist(x, z) < 1.5 || (PATH_SCENERY?.bogMix?.(x, z) ?? 0) > 0.25)) continue;
    if ((SAGE_HOME || FARM || MUORI || MAIN_CAMP) && walkableDepth(LAYOUT, x, z) > -1.5) continue;
    put("log@near", x, z, 0.7 + r() * 0.5, r() * 6.28, 0.04, 0.1);
  }
  for (let i = 0; i < (OWN_PLACEMENT ? 0 : 110); i++) {
    const a = r() * 6.28, d = 6 + r() * 34;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (blocked(x, z, 0)) continue;
    put(`twig_${"abc"[Math.floor(r() * 3)]}`, x, z, 0.6 + r() * 0.8, r() * 6.28, 0.01, 0.2);
  }

  // Varvikko: mustikka kosteassa, puolukka ja kanerva kuivalla kankaalla.
  for (let i = 0; i < (OWN_PLACEMENT ? 0 : 26000); i++) {
    const a = r() * 6.28, d = SITE.shrub0 + Math.pow(r(), 0.9) * 34;
    const x = Math.cos(a) * d + (r() - 0.5), z = Math.sin(a) * d + (r() - 0.5);
    if (blocked(x, z, -0.6)) continue;
    const scenery = PATH_SCENERY;
    if ((scenery?.bogMix || scenery?.eskerSourceX) && pathDist(x, z) < 0.85) continue;
    if (SAGE_HOME && Math.hypot(x - SAGE_HILL.x, z - SAGE_HILL.z) < SAGE_HILL.top) continue;   // kivien väli on tallattua heinikkoa
    const bog = scenery?.bogMix?.(x, z) ?? 0;
    const edge = THREE.MathUtils.smoothstep(d + (noise2(x * 0.45, z * 0.45) - 0.5) * 5, SITE.shrub0, SITE.shrub1);   // repaleinen raja aukioon
    if (r() > Math.max(edge * (1 - d / 60), bog * 0.65)) continue;
    const m = moisture(x, z) + (r() - 0.5) * 0.2, k = r();
    let key: string;
    if (bog > 0.45) key = k < 0.62 ? "heather_patch" : k < 0.88 ? "grass_a" : "bilberry_patch2";
    else if (scenery?.eskerSourceX) key = k < 0.45 ? "heather_patch" : k < 0.76 ? "lingon_patch" : "bilberry_patch";
    else if (m > 0.5) key = k < 0.8 ? (k < 0.4 ? "bilberry_patch" : "bilberry_patch2") : "lingon_patch";
    else if (m > 0.36) key = k < 0.5 ? "lingon_patch" : k < 0.93 ? "bilberry_patch2" : "heather_patch";
    else key = k < 0.14 ? "heather_patch" : k < 0.75 ? "lingon_patch" : "bilberry_patch";
    put(key, x, z, 0.8 + r() * 0.6, r() * 6.28, 0.01, 0.15);
  }
  // Heinätupsut aukion laidoilla ja valoisissa kohdissa, saniaisia kosteissa painanteissa.
  for (let i = 0; i < (OWN_PLACEMENT ? 0 : MARKET ? 6500 : FARM ? 5200 : 3200); i++) {
    const a = r() * 6.28, d = 3.5 + Math.pow(r(), 0.8) * 26;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (blocked(x, z, ARENA === "clearing" ? -0.4 : 0.4)) continue;
    const scenery = PATH_SCENERY;
    if ((scenery?.bogMix || scenery?.eskerSourceX) && pathDist(x, z) < 0.85) continue;
    if (MARKET ? Math.hypot(x - MARKET_SQUARE.x, z - MARKET_SQUARE.z) < 6 && r() > 0.2 : FARM ? farmTrodden(x, z) && r() > 0.12 : d < ARENA_RADIUS - 1 && r() > (SAGE_HOME ? 0.3 + 0.6 * sageHillMix(x, z) : 0.25)) continue;   // aukion (torin) keskusta on tallattu
    if (CAIRN && r() < 0.6) continue;                        // kalliokangas: harvaa heinää, enemmän sammalta ja kiveä
    // Markkinoiden rantaniityllä kasvaa korkeaa heinää, ei aukioiden matalaa tallattua tupasta.
    const grass = MARKET || (FARM && d > 9) ? `grass_${"abc"[Math.floor(r() * 3)]}` : d < ARENA_RADIUS ? "grass_d" : `grass_${"abcd"[Math.floor(r() * 4)]}`;
    put(grass, x, z, 0.8 + r() * 0.7, r() * 6.28, 0.01);
  }
  for (let i = 0; i < (OWN_PLACEMENT ? 0 : 140); i++) {
    const a = r() * 6.28, d = SITE.treeMin - 1.2 + r() * 28;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (moisture(x, z) < 0.5 || blocked(x, z, 0)) continue;
    put(r() < 0.5 ? "fern_a" : "fern_b", x, z, 0.9 + r() * 0.8, r() * 6.28, 0.01);
  }

  // Nuotio kivikehineen (fires.glb, FIRE_PITS); rannalla keittopaikka kolmijalkoineen, sepän pihassa pelkkä pata.
  if (LAKESIDE) put(RUIN ? "keittopaikka_sammunut@near" : "keittopaikka@near", FIRE.x, FIRE.z, 1, 0, 0.02);
  else if (FIRE_PIT) put(`${FIRE_PIT.model}@near`, FIRE.x, FIRE.z, 1, 0.4, 0.02);
  if (ARENA === "clearing") {
    put("kota@near", KOTA.x, KOTA.z, 1, 2.45, 0.05);     // oviaukko aukiolle päin
  } else if (CAIRN) {
    // Kalmisto: kuppikivi keskellä, matalat röykkiöt kumpareella ja karsikkomänty länsilaidalla.
    put("kuppikivi@near", CUPSTONE.x, CUPSTONE.z, 1, CUPSTONE.yaw, 0.12);
    for (const c of CAIRNS_AT) put(`${c.key}@near`, c.x, c.z, c.s, c.yaw, 0.03);
    put("karsikko@near", KARSIKKO.x, KARSIKKO.z, 1, 0.6, 0.15);
  } else if (HUNT_LAND || OPEN_LAND) {
    // Erämaassa ja väijytyspoluilla ei rakennuksia. Ilman tätä haaraa väijytykseen
    // rakentui viimeisen haaran piha, jonka aita jäi näkymättömäksi seinäksi (pihan malleja ei ladata).
  } else if (SAGE_HOME) {
    // Koju, pöytä ja sen penkki, tietäjän penkki kauempana ja kuusi käräjäkiveä mäen laella.
    place("koju@near", SAGE_HUT, 0.02);
    put("poyta_matala@near", SAGE_TABLE.x, SAGE_TABLE.z, 1, SAGE_TABLE.yaw, 0.01);
    for (const b of [SAGE_TABLE_BENCH, SAGE_BENCH]) put("penkki_matala@near", b.x, b.z, 1, b.yaw, 0);
    for (const s of COURT_STONES) put(`${s.model}@near`, s.x, s.z, s.scale, s.yaw, 0.02);
    for (const p of SAGE_TREES) put(`${p.key}@near`, p.x, p.z, p.s, p.yaw, 0.05);
  } else if (MAIN_CAMP) {
    put("keittotuli@near", CAMP_FIRES[1].x, CAMP_FIRES[1].z, 1.1, 0.4, 0.02, 0, { solid: false }); put("nuotio_keko@near", CAMP_FIRES[2].x, CAMP_FIRES[2].z, 0.9, 1.1, 0.02, 0, { solid: false });
    for (const h of CAMP_HOUSES) put(`${h.key}@near`, h.x, h.z, 1, h.yaw, 0.03);
    for (const b of BARRICADES) put(`${b.key}@near`, b.x, b.z, 1, b.yaw, 0.03);
    for (const p of CAMP_PROPS) put(`${p.key}@near`, p.x, p.z, p.s ?? 1, p.yaw, 0.02);
    put("vankikatos@near", PRISON.x, PRISON.z, 1, PRISON.yaw, 0.02);
    put(`${CAMP_STONE.key}@near`, CAMP_STONE.x, CAMP_STONE.z, CAMP_STONE.s, CAMP_STONE.yaw, 0.25);
    for (const p of CAMP_TREES) put(`${p.key}@near`, p.x, p.z, p.s, p.yaw, 0.05);
  } else if (MUORI) {
    place("muorinkota@near", MUORI_HOUSE, 0.03);
    put("poyta_matala@near", MUORI_TABLE.x, MUORI_TABLE.z, 1, MUORI_TABLE.yaw, 0.01);
    put("lyhde@near", MUORI_TABLE.x, MUORI_TABLE.z, 0.5, 0.7, 0, 0, { y: groundHeight(MUORI_TABLE.x, MUORI_TABLE.z) + 0.62, solid: false });
    put("haasia@near", MUORI_RACK.x, MUORI_RACK.z, 0.6, MUORI_RACK.yaw, 0.02);
    put("kori@near", MUORI_TABLE.x + 0.2, MUORI_TABLE.z + 1.1, 1, 0.9, 0);
    for (const p of MUORI_TREES) put(`${p.key}@near`, p.x, p.z, p.s, p.yaw, 0.05);
  } else if (LAKESIDE) {
    // Mökki oven kanssa rantaan päin, laituri, vene ja ruovikko; pihalla halkopino, pölkky, penkki ja kuivausteline.
    place(HOME ? "koti_palanut@near" : RUIN ? "mokki_palanut@near" : "mokki@near", CABIN, 0.04);
    put("laituri@near", JETTY_AT.x, JETTY_AT.z, 1, 0, 0, 0, { y: JETTY_AT.y, wetOk: true });
    if (!RUIN || HOME) {   // tuhon jälkeen vene on poissa; kotirannassa se on sankarin oma
      put("vene@near", BOAT_AT.x, BOAT_AT.z, 1, BOAT_AT.yaw, 0, 0, { y: BOAT_AT.y, wetOk: true });
      put("mela@near", BOAT_AT.x, BOAT_AT.z, 1, BOAT_AT.yaw, 0, 0, { y: BOAT_AT.y + 0.38, wetOk: true });
    }
    for (let i = 0; i < 74; i++) {
      const x = -40 + r() * 80;
      if (Math.abs(x - JETTY_AT.x) < 1.9 || Math.abs(x - BOAT_AT.x) < 2.6 || (HOME && Math.abs(x - homeLanding().x) < 1.3)) continue;
      const k = r();
      const zw = waterlineZ(x);
      if (zw > shoreZ(x) + 69) continue;           // ei vettä tällä kohdalla (lahden reunan maa)
      put(k < 0.45 ? "ruoko_a@near" : k < 0.75 ? "ruoko_b@near" : "kaisla@near", x, zw + 0.1 + r() * 1.6, 0.8 + r() * 0.5, r() * 6.28, 0.02, 0.1, { wetOk: true });
    }
    const at = (lx: number, lz: number) => fromLocal(CABIN, lx, lz);
    const [wx, wz] = at(-3.3, 0.1);
    if (HOME) put("pino@near", HOME_WOODPILE.x, HOME_WOODPILE.z, 1, HOME_WOODPILE.yaw, 0.02);
    else put("pino@near", wx, wz, 1, CABIN.yaw + Math.PI / 2, 0.02);
    put(RUIN ? "haasia_kaatunut@near" : "haasia@near", RACK_LAKE.x, RACK_LAKE.z, 1, RACK_LAKE.yaw, 0.02);
    const [cx, cz] = at(2.3, 2.9);
    put("polkky@near", cx, cz, 1, 0.8, 0.02);
    const [bx, bz] = at(1.35, 2.3);
    put("penkki@near", bx, bz, 1, CABIN.yaw, 0.01);
    put("kori@near", bx + 0.35, bz, 1, 0.9, 0, 0, { y: groundHeight(bx, bz) + 0.47 });
    const [tx, tz] = at(-1.9, 2.3);
    if (!HOME) putSceneItem({
      id: "lakeside.sage-pack", siteId: "lakeside", itemId: "birch_bark_pack", model: "tuohikontti", quantity: 1,
      takeMode: "theft", ownerId: "tietaja",
      x: tx, y: groundHeight(tx, tz) - 0.01, z: tz, yaw: CABIN.yaw + 2.6,
      focusY: 0.22, focusRadius: 0.34,
    });
    if (HOME) {
      buildHomeFather(scene);
      buildSootPrints(scene, HOME_SOOT_PRINTS.map(({ lx, lz, turn, length, soot }, i) => {
        const [x, z] = fromLocal(CABIN, lx, lz);
        return { x, z, yaw: CABIN.yaw + turn, length, soot, left: i % 2 === 0 };
      }), groundHeight);
      const wall = homeWallPoint(HOME_WALL.arrows), out = CABIN.yaw;
      buildWallArrows(scene, [[-0.25, 0.1, 0.35], [0.06, -0.06, 0.12], [0.3, 0.16, -0.2]].map(([dx, dy, turn], i) => ({
        x: wall.x + Math.cos(out) * dx, y: wall.y + dy, z: wall.z - Math.sin(out) * dx, yaw: out + turn, pitch: 0.1 + i * 0.12,
      })));
      buildMark(scene, "soot", homeWallPoint(HOME_WALL.soot), 0.72);
      buildMark(scene, "house", homeWallPoint(HOME_WALL.house), 0.26);
      put("pine_a@near", HOME_PINE.x, HOME_PINE.z, 1.15, HOME_PINE.yaw, 0.05);
      const tree = treeSpots.filter(({ type }) => type.startsWith("spruce"))
        .sort((a, b) => Math.hypot(a.x - HOME_TREE.x, a.z - HOME_TREE.z) - Math.hypot(b.x - HOME_TREE.x, b.z - HOME_TREE.z))[0];
      const bark = protos.get(tree.type)?.find(({ material }) => !/Foliage/.test(material.name));
      if (bark) {
        homeState.tree = { x: tree.x, z: tree.z };
        const trunk = new THREE.Mesh(bark.geometry, bark.material);
        trunk.position.set(tree.x, tree.y, tree.z);
        trunk.rotation.set(tree.tiltX, tree.yaw, tree.tiltZ);
        trunk.scale.setScalar(tree.scale);
        trunk.updateMatrixWorld();
        buildTrunkMark(scene, trunk, { x: tree.x, y: groundHeight(tree.x, tree.z) + HOME_TREE.height, z: tree.z, yaw: HOME_TREE.yaw }, 0.2);
      }
    } else if (RUIN) {
      // Verta: iso lammikko tietäjän rinnan kohdalla ja jälki mökin ovelta hänen luokseen.
      const f = ruinSagePos();
      const chest = { x: f.x + RUIN_BODY.x * 1.15, z: f.z + RUIN_BODY.z * 1.15 };
      put("verilammikko@near", chest.x, chest.z, 1, 0.3, -0.03);
      const [ox, oz] = fromLocal(CABIN, -0.5, 2.2);
      [0.1, 0.24, 0.38, 0.86].forEach((k, i) => {
        const px = ox + (chest.x - ox) * k + Math.sin(i * 2.1) * 0.25, pz = oz + (chest.z - oz) * k + Math.cos(i * 1.7) * 0.25;
        put("verilammikko_pieni@near", px, pz, 0.8 + 0.2 * (i % 2), i * 1.9, -0.03);
      });
    }
  } else if (FARM) {
    placeLakeFarm(place, put, putSceneItem);
    // Harva ruovikko rannan laidoilla; veneen ja kalapaikan edusta on avovettä.
    for (let i = 0; i < 90; i++) {
      const x = -44 + r() * 88, k = r(), off = r() * 1.7, s = r(), yaw = r() * 6.28;
      if (x > -9 && x < 9.5) continue;
      const zw = waterlineZ(x);
      if (zw > shoreZ(x) + 69) continue;
      put(k < 0.45 ? "ruoko_a@near" : k < 0.75 ? "ruoko_b@near" : "kaisla@near", x, zw + 0.1 + off, 0.8 + s * 0.5, yaw, 0.02, 0.1, { wetOk: true });
    }
  } else if (MARKET) {
    // Kojut, pöytä ja turkisteline instansseina; aseteline ja laiva rakentuvat installMarketVisualsissa
    // (kiinnityspisteet ja kallistus). Myytävät tavarat saavat omat varaston mukaan näkyvät mallit.
    for (const s of MARKET_STALLS) if (s.model !== "aseteline") put(`${s.model}@near`, s.x, s.z, 1, s.yaw, 0);
    put("myyntipoyta@near", FOOD_TABLE.x, FOOD_TABLE.z, 1, FOOD_TABLE.yaw, 0);
    put("maavaate@near", TRADER_CLOTH.x, TRADER_CLOTH.z, 1, TRADER_CLOTH.yaw, 0, 0, { y: groundHeight(TRADER_CLOTH.x, TRADER_CLOTH.z) });
    for (const g of [...MARKET_GOODS.filter((good) => !Object.hasOwn(MARKET_DISPLAY_GOODS, good.model)), ...SHIP_CARGO]) {
      const y = groundHeight(g.x, g.z) + (g.lift ?? -0.005);
      put(`${g.model}@near`, g.x, g.z, g.scale ?? 1, g.yaw, 0, 0, { y });
    }
    for (const h of FISH_HANGERS) put("kuivakala_nippu@near", h.x, h.z, 1, h.yaw, 0, 0, { y: groundHeight(h.x, h.z) + h.y });
    // Halkopino savustustulen takana.
    put("pino@near", MARKET_FIRE.x - 2.2, MARKET_FIRE.z - 1.6, 1, 0.9, 0.02);
  } else if (SMITHY_SITE) {
    place("talo_seppa@near", SMITH_HOUSE);
    place("aitta@near", SMITH_STOREHOUSE);
    put("pukkipoyta@near", SMITH_TABLE.x, SMITH_TABLE.z, 1, SMITH_TABLE.yaw, 0.01);
    for (const log of SMITH_LOGS) put("pino@near", log.x, log.z, 1, log.yaw, 0.02);
    put("polkky@near", -5.253, -8.743, 1, 0.8, 0.02);
    put("penkki@near", -12.904, -1.491, 1, 7.5922, 0.01);
    // Sama aidattu kehämalli kuin muilla pihoilla. Paja, talo ja aitta leikkaavat omat aukkonsa.
    const step = 2.0 / FENCE_R;
    for (let a = GATE_HALF + step / 2; a < Math.PI * 2 - GATE_HALF - step / 2 + 1e-6; a += step) {
      const rr = FENCE_R + Math.sin(a * 3.1) * 0.25;
      const x = Math.sin(a) * rr, z = Math.cos(a) * rr;
      if (blocked(x, z, 0.9)) continue;
      put("aita@near", x, z, 1, a + Math.sin(a * 7) * 0.06, 0.02);
    }
    for (const s of [-1, 1]) put("portinpieli@near", Math.sin(s * GATE_HALF) * FENCE_R, Math.cos(s * GATE_HALF) * FENCE_R, 1, s, 0);
  } else {
    const { raid } = yardState, lost = raid === "lost";
    place(lost ? "talo_palanut@near" : "talo@near", HOUSE);
    if (ARENA === "homestead") place("kuoppatalo@near", PITHOUSE, 0);
    else place(lost ? "sikolatti_rikki@near" : "sikolatti@near", STY, 0.02);
    // Aitta palaa taistelun ajan ja on poissa jokaisella myöhemmällä käynnillä.
    place(lost || raid === "won" ? "aitta_palanut@near" : "aitta@near", STOREHOUSE);
    place("katos@near", SHED);
    place(lost ? "haasia_kaatunut@near" : "haasia@near", RACK);
    // Punosaita kehänä rakennusten väleissä; portti etelässä.
    const step = 2.0 / FENCE_R;
    for (let a = GATE_HALF + step / 2; a < Math.PI * 2 - GATE_HALF - step / 2 + 1e-6; a += step) {
      const rr = FENCE_R + Math.sin(a * 3.1) * 0.25;
      const x = Math.sin(a) * rr, z = Math.cos(a) * rr;
      if (blocked(x, z, 0.9)) continue;
      // Poltetulla pihalla aita on enimmäkseen rikki; hyökkäyksen jälki näkyy portin lähellä myös pelastetulla.
      const wear = Math.abs(Math.sin(a * 47.3) * 91.7) % 1, nearGate = Math.min(a, Math.PI * 2 - a) < 0.75;
      const model = lost ? (wear < 0.38 ? "aita_palanut" : wear < 0.75 ? "aita_rikki" : "aita") : raid !== "peace" && nearGate && wear < 0.5 ? "aita_rikki" : "aita";
      put(`${model}@near`, x, z, 1, a + Math.sin(a * 7) * 0.06, 0.02);
    }
    for (const s of [-1, 1]) put("portinpieli@near", Math.sin(s * GATE_HALF) * FENCE_R, Math.cos(s * GATE_HALF) * FENCE_R, 1, s, 0);
    // Hyökkääjät ovat jo käyneet pöydässä: ruokaa ei ole taistelun aikana eikä raunioilla.
    const served = raid === "peace" || raid === "won";
    // Pihan tavarat: ruukut keittotulella, hakkuupölkky katoksen edessä, halkopino talon päädyssä.
    put("ruukku@near", FIRE.x + 0.95, FIRE.z - 0.5, 1, 0.3, 0.01);
    put("ruukku@near", FIRE.x - 0.7, FIRE.z - 1.0, 0.8, 2.1, 0.01);
    if (ARENA === "homestead") put("ruukku@near", FIRE.x - 1.05, FIRE.z - 0.55, 1.15, 4.0, 0.01);
    if (ARENA === "yard") {
      // Katettu pöytä penkkeineen talon edessä, keittopata sen päädyssä, eväät ja lyhteet seinustoilla.
      const tb = { ...TABLE, hx: 0, front: 0, back: 0 };
      put("pukkipoyta@near", TABLE.x, TABLE.z, 1, TABLE.yaw, 0.01);
      // Blenderin poyta_kattaus yhdistää ruuat ja astiat yhdeksi verkoksi. Kootaan sama kattaus
      // erillisistä prototyypeistä, jotta rieskat ja kalat voidaan poistaa muun kattauksen jäädessä.
      const tableTopY = groundHeight(TABLE.x, TABLE.z) + 0.75;
      const tablePoint = (lx: number, blenderY: number) => fromLocal(tb, lx, -blenderY);
      const tableProp = (key: string, lx: number, blenderY: number, height = 0, yaw = 0) => {
        const [x, z] = tablePoint(lx, blenderY);
        put(`${key}@near`, x, z, 1, TABLE.yaw + yaw, 0, 0, { y: tableTopY + height });
      };
      if (lost) {
        // Ryöstetty pöytä: astiat maassa ja verta vaatteella peitetyn isännän alla.
        put("kulho@near", TABLE.x + 1.3, TABLE.z + 1.1, 1, 0.4, 0);
        put("kuppi@near", TABLE.x + 0.4, TABLE.z + 1.5, 1, 2.0, 0);
        put("verilammikko_pieni@near", 2.2, -9.1, 1, 0.3, -0.03);
      } else {
        tableProp("kulho", -0.62, 0.05, 0, 0.4);
        tableProp("nauriit", -0.62, 0.05, 0.035, 1.0);
        tableProp("lautanen", 0.42, 0.08);
        tableProp("kuppi", -0.95, -0.2, 0, 0.3);
        tableProp("kuppi", 0.1, 0.24, 0, 2.0);
        tableProp("kuppi", 0.9, -0.16, 0, 4.0);
        tableProp("kauha", -0.3, 0.22, 0, 1.2);
      }
      const [breadX, breadZ] = tablePoint(-0.12, -0.08);
      if (served) putSceneItem({
        id: `${siteInstance.id}.table-flatbread`, siteId: siteInstance.id, itemId: "barley_flatbread", model: "rieska", quantity: 3,
        takeMode: "theft", ownerId: yardHousewifeId(),
        x: breadX, y: tableTopY, z: breadZ, yaw: TABLE.yaw,
        focusY: 0.05, focusRadius: 0.28,
      });
      const [fishX, fishZ] = tablePoint(0.42, 0.08);
      if (served) putSceneItem({
        id: `${siteInstance.id}.table-dried-fish`, siteId: siteInstance.id, itemId: "dried_fish", model: "kuivakalat", quantity: 3,
        takeMode: "theft", ownerId: yardHousewifeId(),
        x: fishX, y: tableTopY + 0.012, z: fishZ, yaw: TABLE.yaw + 0.5,
        focusY: 0.04, focusRadius: 0.29,
      });
      for (const s of [-1, 1]) {
        const [x, z] = fromLocal(tb, 0, s * 0.8);
        put("penkki@near", x, z, 1, TABLE.yaw, 0.01);
      }
      const at = (key: string, lx: number, lz: number, scale = 1, yaw = 0) => {
        const [x, z] = fromLocal(tb, lx, lz);
        put(key + "@near", x, z, scale, TABLE.yaw + yaw, 0.005);
      };
      put("keittotuli@near", YARD_POT.x, YARD_POT.z, 1, TABLE.yaw + 0.6, 0.005);
      at("tuohikontti", -1.6, 0.5, 1, 2.6);
      at("kori", -1.75, -0.25, 1, 0.9);
      at("nauriit", -1.45, -0.15, 1, 0.3);
      at("ruukku", 2.0, 0.55, 0.9, 1.0);
      const [sx, sz] = fromLocal(STOREHOUSE, 1.2, 3.35);
      put("lyhde@near", sx, sz, 1, 0.4, 0.01, 0.12);
      put("lyhde@near", sx + 0.1, sz + 0.55, 0.92, 2.2, 0.01, 0.12);
      const [lx, lz] = fromLocal(STOREHOUSE, 1.75, 3.2);
      put("lyhde@near", lx, lz, 1.05, 4.1, 0.01, 0.12);
      put("kanakoppi@near", COOP.x, COOP.z, 1, COOP.yaw, 0.02);
      put("vuode@near", BED.x, BED.z, 1, BED.yaw, 0.01);
    }
    const [bx, bz] = fromLocal(SHED, 2.2, 2.6);
    put("polkky@near", bx, bz, 1, 0.8, 0.02);
    const [px, pz] = fromLocal(HOUSE, 7.2, 1.2);
    put("pino@near", px, pz, 1, HOUSE.yaw + Math.PI / 2, 0.02);
  }

  // Pensaat ja taimet (undergrowth.ts) viimeisenä: muun kasvillisuuden arvonta ei muutu. Eivät ole esteitä.
  const trunks = treeSpots.slice();
  const scenery = PATH_SCENERY;
  for (const p of WIDE ? [] : planUndergrowth(ARENA, {
    free: (x, z, radius) => !wet(x, z) && !blocked(x, z, radius) &&
      !trunks.some((t) => Math.abs(t.x - x) < 1.3 && Math.abs(t.z - z) < 1.3),
    depth: (x, z) => walkableDepth(LAYOUT, x, z),
    bog: (x, z) => WILDS ? bogMix(x, z) : scenery?.bogMix?.(x, z) ?? 0,
    burn: (x, z) => WILDS ? burnMix(x, z) : 0,
    moisture,
    eskerPart: (x, z) => {
      const sourceX = ESKER ? x : scenery?.eskerSourceX?.(x, z);
      if (sourceX === undefined) return null;
      // Väijytyksen aukio on harjun laella: koivikko alkaa jo rinteestä, jotta sitä näkyy.
      if (ridgeMix(sourceX, z) > (ESKER ? 0.35 : 0.6)) return "ridge";
      return ridgeOffset(sourceX, z) > 0 ? "birch" : "spruce";
    },
  })) put(p.type, p.x, p.z, p.scale, p.yaw, bushSink(p.type, p.x, p.z, p.scale), 0.12, { solid: false });

  let tris = 0;
  const thin: { mesh: THREE.InstancedMesh; counts: Record<QualityLevel, number> }[] = [];
  for (const [key, list] of batches) {
    const [name, tag] = key.split("@");
    // Harvennettavat kasvit järjestyksessä matala → keskitaso → korkea: laatu vaihtuu pelkällä määrällä.
    const grass = thinned(name);
    const level = (share: number) => list.filter((_, i) => keepsGrass(i, share));
    const low = grass ? level(QUALITY.low.grass) : [], medium = grass ? level(QUALITY.medium.grass) : [];
    const mats = grass ? [...new Set([...low, ...medium, ...list])] : list;
    const parts = protos.get(name);
    if (!parts) { console.warn("Malli puuttuu:", name); continue; }
    for (const p of parts) {
      const im = new THREE.InstancedMesh(p.geometry, p.material, mats.length);
      mats.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = tag === "near";
      im.receiveShadow = true;
      im.frustumCulled = false;
      if (grass) thin.push({ mesh: im, counts: { low: low.length, medium: medium.length, high: mats.length } });
      scene.add(im);
      tris += ((p.geometry.index?.count ?? p.geometry.attributes.position.count) / 3) * mats.length;
    }
  }
  // Puut: lähellä täysi malli varjoineen, kaukana kevennetty (forest_lod.glb).
  // Erämaassa kaukopuita ei piirretä sumun taakse (yli 135 m: sumu peittää yli 90 %). Pienissä
  // kohtauksissa aukion reunametsä (13–40 m) pysyy täysinä puina, jottei vaihtokaista osu siihen.
  const forest = new Forest(scene, treeSpots, (n) => protos.get(n), (n) => protos.get(n),
    HUNT_LAND ? { nearR: 38, band: 5, farR: 135 } : WIDE ? { nearR: 44, band: 6, farR: 190 } : { nearR: 48, band: 6 });
  const props = propSpots.length ? new Forest(scene, propSpots, (n) => protos.get(n), () => undefined, { farR: 60, farBand: 10 }) : null;
  // Horisonttimetsä sumun taakse: erämaassa neliönä alueen ympärillä, aukioilla kehänä metsän takana
  // (rannoilla vain maan puolella).
  const wallPts = HUNT_LAND ? squareWall(178)
    : WIDE ? ringWall(150).filter((p) => p.y > WATER_LEVEL + 0.4)
    : ringWall(LAKE ? 92 : 84).filter((p) => !LAKE || p.z < shoreZ(p.x) - 8);
  const walls = placeForestWall(scene, protos.get("metsaseina") ?? [], wallPts);
  const scatter = HUNT_LAND || WIDE_LAND
    ? new ScatterField(scene, (n) => protos.get(n), WIDE_LAND ? wideCover : ESKER ? eskerCover : wildsCover, { tile: 12, radius: 34, band: 6, step: 0.8 })
    : null;
  return {
    stats: { trees: treeSpots.length, tris: Math.round(tris + dynamicTris), sceneItems: sceneItems.size, walls },
    forest, scatter, props, treeSpots,
    setGrass: (level: QualityLevel) => { for (const { mesh, counts } of thin) mesh.count = counts[level]; },
  };
}

type PlaceFn = (key: string, f: Footprint, sink?: number) => void;

/** Onko piste Koivurannan tallatulla kulkureitillä (heinä kasvaa muualla). */
function farmTrodden(x: number, z: number) {
  return Math.hypot(x - 0.5, z) < 4 || FARM_WALKS.some(([a, b]) => segmentDist(x, z, a, b) < 0.9);
}

/** Koivurannan rakennukset, aitaus ja tavarat (lakeFarmLayout.ts). Ei pihan kehäaitaa, halkopinoa eikä hakkuupölkkyä. */
function placeLakeFarm(place: PlaceFn, put: PutFn, putSceneItem: (def: SceneItemPlacement) => void) {
  place("talo_seppa@near", FARM_HOUSE);
  place("mokki@near", FARM_SAUNA, 0.04);
  place("katos@near", FARM_PIG_SHED, 0.02);
  for (const p of penPanels()) put("aita@near", p.x, p.z, FARM_PANEL_SCALE, p.yaw + Math.sin(p.x * 3 + p.z) * 0.02, 0.02);
  for (const z of [FARM_PEN.z0, FARM_PEN.z1]) for (const x of [FARM_PEN.x0, FARM_PEN.x1]) put("portinpieli@near", x, z, 0.55, 0, 0);
  for (const [i, p] of [{ x: -15.3, z: -1.7 }, { x: -15.5, z: -0.2 }].entries()) put("lyhde@near", p.x, p.z, 0.8, i * 2.1, 0.12, 0.3, { solid: false });
  for (const p of FARM_TREES) put(`${p.key}@near`, p.x, p.z, p.s, p.yaw, 0.05);
  for (const g of FARM_GOODS) put(`${g.model}@near`, g.x, g.z, g.scale ?? 1, g.yaw, 0.005);
  put("kanakoppi@near", FARM_COOP.x, FARM_COOP.z, 1, FARM_COOP.yaw, 0.02);
  put("turkisteline@near", FARM_HIDES.x, FARM_HIDES.z, 1, FARM_HIDES.yaw, 0.01);
  put("vene@near", BOAT_AT.x, BOAT_AT.z, 1, BOAT_AT.yaw, 0, 0, { y: BOAT_AT.y, wetOk: true });
  put("mela@near", BOAT_AT.x, BOAT_AT.z, 1, BOAT_AT.yaw, 0, 0, { y: BOAT_AT.y + 0.38, wetOk: true });

  // Ruokapöytä talon edessä: kattaus, jossa on rieskaa. Kalapöytä rannassa: kulho, kuivakalat ja kori.
  for (const s of [FARM_TABLE, FARM_FISH_TABLE]) put("pukkipoyta@near", s.x, s.z, 1, s.yaw, 0.01);
  const bench = farmLocal(FARM_TABLE, 0, -0.8);
  put("penkki@near", bench.x, bench.z, 1, FARM_TABLE.yaw, 0.01);
  const on = (table: Place, key: string, lx: number, lz: number, yaw = 0, lift = 0) => {
    const p = farmLocal(table, lx, lz);
    put(`${key}@near`, p.x, p.z, 1, table.yaw + yaw, 0, 0, { y: groundHeight(table.x, table.z) + 0.75 + lift });
  };
  on(FARM_TABLE, "kulho", 0.62, -0.05, 0.4);
  on(FARM_TABLE, "nauriit", 0.62, -0.05, 1.0, 0.035);
  on(FARM_TABLE, "lautanen", -0.1, -0.1);
  for (const [lx, lz, yaw] of [[0.95, 0.2, 0.3], [0.2, 0.24, 2], [-0.75, 0.2, 4]] as const) on(FARM_TABLE, "kuppi", lx, lz, yaw);
  on(FARM_TABLE, "kauha", -0.95, -0.15, 1.2);
  on(FARM_FISH_TABLE, "kulho", 0.75, 0.05);
  on(FARM_FISH_TABLE, "kori", -0.8, 0, 0.3);
  const table = (model: string, itemId: string, at: Place, lx: number, lz: number, quantity: number, radius: number) => {
    const p = farmLocal(at, lx, lz);
    putSceneItem({
      id: `lakefarm.${model === "rieska" ? "table-flatbread" : "table-dried-fish"}`, siteId: "lakefarm", itemId, model, quantity,
      takeMode: "theft", ownerId: "rantaemanta",
      x: p.x, y: groundHeight(at.x, at.z) + 0.762, z: p.z, yaw: at.yaw, focusY: 0.05, focusRadius: radius,
    });
  };
  table("rieska", "barley_flatbread", FARM_TABLE, -0.1, -0.1, 2, 0.28);
  table("kuivakalat", "dried_fish", FARM_FISH_TABLE, 0.1, 0.05, 3, 0.29);
}

type WallPoint = { x: number; z: number; y: number; yaw: number; scale: number };
/** Horisonttisuikaleet kehälle säteellä R, katse keskustaan. */
function ringWall(R: number): WallPoint[] {
  const n = Math.ceil((2 * Math.PI * R) / 52);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, x = Math.sin(a) * R, z = Math.cos(a) * R;
    return { x, z, y: groundHeight(x, z) - 1.2, yaw: a + Math.PI, scale: 1 };
  });
}
/** Horisonttisuikaleet neliön reunoille (puolileveys H), katse sisään. */
function squareWall(H: number): WallPoint[] {
  const pts: WallPoint[] = [];
  for (let s = -H; s <= H; s += 58) {
    for (const [x, z, yaw] of [[s, -H, 0], [s, H, Math.PI], [-H, s, Math.PI / 2], [H, s, -Math.PI / 2]] as const) {
      pts.push({ x, z, y: groundHeight(x, z) - 1.2, yaw, scale: 1.1 });
    }
  }
  return pts;
}

type PutFn = (key: string, x: number, z: number, scale: number, yaw: number, sink?: number, tilt?: number, opts?: { wetOk?: boolean; y?: number; solid?: boolean }) => void;

/**
 * Erämaan puut, kivet, kelot ja juurakot. Metsä jatkuu 70 m kuljettavan alueen yli kaukopuina.
 * Rajalla on tiheä nuori kuusikko, kiviä ja kaatuneiden puiden juurakoita: luonnollinen este, jonka
 * takana näkymätön raja pitää pelaajan alueella. Polut ja suoniitty jäävät puuttomiksi.
 */
function placeWilds(put: PutFn, protos: Map<string, Proto>) {
  const r = rand(4711);
  const pick = (a: readonly string[]) => a[Math.floor(r() * a.length)];
  const SPRUCE = ["spruce_a", "spruce_b", "spruce_a", "spruce_young"], PINE = ["pine_a", "pine_b", "pine_c"], BIRCH = ["birch_a", "birch_b"];
  // Pystyyn kuolleet, hiiltyneet männyt paloaukealle: männyn runko ja oksat ilman neulasia.
  const bark = (protos.get("pine_a") ?? []).filter((p) => !/Foliage/.test(p.material.name));
  if (bark.length) {
    protos.set("kelo_pysty", bark.map((p) => {
      const m = (p.material as THREE.MeshStandardMaterial).clone();
      m.color.multiplyScalar(0.42);
      return { geometry: p.geometry, material: m };
    }));
  }
  const cell = 4.2, ext = 172;
  for (let gx = -ext; gx < ext; gx += cell) {
    for (let gz = -ext; gz < ext; gz += cell) {
      const x = gx + cell / 2 + (r() - 0.5) * cell * 0.7, z = gz + cell / 2 + (r() - 0.5) * cell * 0.7;
      const k = r(), k2 = r(), yaw = r() * Math.PI * 2, sc = r();
      // Polku on puuton noin 3,6 m:n leveydeltä keskiviivasta, jotta latvukset eivät sulje sitä tunneliksi.
      if (pathDist(x, z) < 3.6) continue;
      const depth = walkableDepth(LAYOUT, x, z);
      const bog = bogMix(x, z), burn = burnMix(x, z);
      const edge = depth < 4 && depth > -6;
      let p = edge ? 0.95 : 0.4 + noise2(x * 0.035 + 9, z * 0.035) * 0.55;
      p *= 1 - THREE.MathUtils.smoothstep(bog, 0.12, 0.55);
      p *= 1 - THREE.MathUtils.smoothstep(burn, 0.15, 0.5);
      if (k > p) {
        // Suolla harvakseltaan kitukasvuisia mäntyjä ja koivuja.
        if (bog > 0.35 && bog < 0.97 && k2 < 0.06) put(k2 < 0.03 ? pick(PINE) : pick(BIRCH), x, z, 0.42 + sc * 0.25, yaw, 0.05, 0.12);
        continue;
      }
      const m = moisture(x, z), h = wildsHeight(x, z);
      let type: string;
      if (edge && k2 < 0.55) type = "spruce_young";
      else if (bog > 0.03 || burn > 0.03 || k2 < 0.07) type = k2 < 0.6 ? pick(BIRCH) : pick(PINE);
      else if (m > 0.48 || h < 2.5) type = k2 < 0.86 ? pick(SPRUCE) : pick(PINE);
      else type = k2 < 0.78 ? pick(PINE) : pick(SPRUCE);
      put(type, x, z, (edge ? 0.75 : 0.85) + sc * 0.4, yaw, 0.05, 0.05);
    }
  }
  // Reunatiheikkö: tiheä nuori kuusikko rajan molemmin puolin (ei polunsuilla).
  for (let gx = -104; gx < 104; gx += 2.4) {
    for (let gz = -104; gz < 104; gz += 2.4) {
      const x = gx + (r() - 0.5) * 1.6, z = gz + (r() - 0.5) * 1.6, k = r(), sc = r(), yaw = r() * 6.28;
      const depth = walkableDepth(LAYOUT, x, z);
      if (depth > 2.2 || depth < -3.5 || k > 0.62 || pathDist(x, z) < 4.2) continue;
      put("spruce_young", x, z, 0.5 + sc * 0.45, yaw, 0.05, 0.1);
    }
  }
  // Kivet: siellä täällä metsässä, isoja lohkareita rajalla.
  for (let i = 0; i < 520; i++) {
    const x = (r() - 0.5) * 212, z = (r() - 0.5) * 212, s = r(), kind = 1 + Math.floor(r() * 6), yaw = r() * 6.28;
    const depth = walkableDepth(LAYOUT, x, z);
    if (pathDist(x, z) < 1.8 || bogMix(x, z) > 0.6 || depth < -8) continue;
    const edge = depth < 3;
    if (!edge && i % 2) continue;
    put(`rock_${kind}@near`, x, z, edge ? 0.8 + s * 1.0 : 0.25 + s * 0.8, yaw, 0.08, 0.3);
  }
  // Kaatuneet puut (kelot) ja juurakot: metsässä, rajalla ja paljon paloaukealla.
  for (let i = 0; i < 260; i++) {
    const x = (r() - 0.5) * 206, z = (r() - 0.5) * 206, s = r(), yaw = r() * 6.28, k = r();
    const depth = walkableDepth(LAYOUT, x, z), burn = burnMix(x, z);
    if (pathDist(x, z) < 2.6 || bogMix(x, z) > 0.5 || depth < -6) continue;
    const edge = depth < 3;
    if (!edge && burn < 0.3 && k < 0.7) continue;
    put(k < 0.45 || edge ? "juurakko@near" : "log@near", x, z, 0.85 + s * 0.35, yaw, 0.06, 0.06);
  }
  // Paloaukea: pystyyn kuolleet männyt ja nuoret koivut.
  for (let i = 0; i < 140; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 26, s = r(), yaw = r() * 6.28, k = r();
    const x = BURN.x + Math.sin(a) * d, z = BURN.z + Math.cos(a) * d;
    if (burnMix(x, z) < 0.35 || pathDist(x, z) < 2.4) continue;
    if (k < 0.28) put("kelo_pysty@near", x, z, 0.75 + s * 0.35, yaw, 0.1, 0.08);
    else if (k < 0.62) put(k < 0.53 ? "birch_a" : "birch_b", x, z, 0.35 + s * 0.25, yaw, 0.05, 0.1);
  }
}

/** Erämaan aluskasvillisuus yhdelle ruudulle (ScatterField): varvut, heinät, saniaiset ja risut. */
function wildsCover(tx: number, tz: number, size: number): ScatterItem[] {
  const r = rand(((Math.imul(tx + 1000, 73856093) ^ Math.imul(tz + 1000, 19349663)) >>> 0) % 2147483646 + 1);
  const out: ScatterItem[] = [];
  const obj = new THREE.Object3D();
  const add = (key: string, x: number, z: number, scale: number, tilt: number) => {
    obj.position.set(x, groundHeight(x, z) - 0.01, z);
    obj.rotation.set(tilt * (r() - 0.5), r() * 6.28, tilt * (r() - 0.5));
    obj.scale.setScalar(scale);
    obj.updateMatrix();
    out.push({ key, matrix: obj.matrix.clone() });
  };
  const grass = (s: number) => `grass_${"abcd"[Math.floor(s * 4)]}`;
  const x0 = tx * size, z0 = tz * size, tries = Math.round(size * size * 1.9);
  for (let i = 0; i < tries; i++) {
    const x = x0 + r() * size, z = z0 + r() * size, k = r(), s = r(), q = r();
    const pd = pathDist(x, z);
    if (pd < 0.6 || walkableDepth(LAYOUT, x, z) < -30) continue;
    const bog = bogMix(x, z), burn = burnMix(x, z);
    const m = moisture(x, z) + (q - 0.5) * 0.2;
    if (pd < 2.2) {
      // Polun pientareet: heinää ja puolukkaa.
      if (k < 0.35) add(grass(s), x, z, 0.8 + s * 0.6, 0);
      else if (k < 0.5) add("lingon_patch", x, z, 0.8 + s * 0.5, 0.15);
    } else if (bog > 0.5) {
      // Suoniitty: kanervaa, heinää ja mustikkaa mättäillä.
      if (k < 0.32) add("heather_patch", x, z, 0.9 + s * 0.6, 0.15);
      else if (k < 0.58) add(grass(s), x, z, 0.9 + s * 0.7, 0);
      else if (k < 0.66) add("bilberry_patch2", x, z, 0.8 + s * 0.5, 0.15);
    } else if (burn > 0.35) {
      // Paloaukea: heinä ja puolukka valtaavat, välissä risuja.
      if (k < 0.3) add(grass(s), x, z, 0.8 + s * 0.8, 0);
      else if (k < 0.45) add("lingon_patch", x, z, 0.7 + s * 0.5, 0.15);
      else if (k < 0.5) add(`twig_${"abc"[Math.floor(s * 3)]}`, x, z, 0.7 + s * 0.8, 0.2);
    } else if (k < 0.7) {
      // Metsänpohja: sama varpujen valinta kuin aukioiden ympärillä.
      let key: string;
      if (m > 0.5) key = q < 0.8 ? (q < 0.4 ? "bilberry_patch" : "bilberry_patch2") : "lingon_patch";
      else if (m > 0.36) key = q < 0.5 ? "lingon_patch" : q < 0.93 ? "bilberry_patch2" : "heather_patch";
      else key = q < 0.14 ? "heather_patch" : q < 0.75 ? "lingon_patch" : "bilberry_patch";
      add(key, x, z, 0.8 + s * 0.6, 0.15);
    } else if (k < 0.74 && m > 0.5) add(s < 0.5 ? "fern_a" : "fern_b", x, z, 0.9 + s * 0.8, 0);
    else if (k < 0.77) add(grass(s), x, z, 0.7 + s * 0.6, 0);
    else if (k < 0.785) add(`twig_${"abc"[Math.floor(s * 3)]}`, x, z, 0.6 + s * 0.8, 0.2);
  }
  return out;
}

/**
 * Laajan polkukohtaamisen metsä (ambushWide.ts). Rantapolulla mänty ja koivu kasvavat penkan reunalle asti ja osa
 * kallistuu veden ylle; penkan reunassa on törmäpaloja juurineen. Poukama jää avoimeksi hiekaksi, ja maan puolella
 * moreenirinteen tiheä kuusikko kätkee kuljettavan alueen rajan. Kannasharjulla laki ja rinteet ovat harvaa, pitkää
 * männikköä ja vesirajassa kasvaa koivuja. Saarilla ja salmen vastarannalla on metsää näkymäksi.
 */
function placeWideAmbush(put: PutFn, land: NonNullable<typeof WIDE_LAND>, protos: Map<string, Proto>) {
  const r = rand(land.terrain === "shore" ? 6203 : 6217);
  const pick = (a: readonly string[]) => a[Math.floor(r() * a.length)];
  const PINE = ["pine_a", "pine_c", "pine_a", "pine_b"], TALL_PINE = ["pine_c", "pine_a", "pine_c"];
  const SPRUCE = ["spruce_a", "spruce_b", "spruce_a", "spruce_young"], BIRCH = ["birch_a", "birch_b"];
  const shore = land.terrain === "shore";
  const towardWater = land.waterDir * Math.PI / 2;
  const has = (key: string) => (protos.get(key)?.length ?? 0) > 0;
  const cell = 4.0, ext = 150;
  for (let gx = -ext; gx < ext; gx += cell) {
    for (let gz = -ext; gz < ext; gz += cell) {
      const x = gx + cell / 2 + (r() - 0.5) * cell * 0.75, z = gz + cell / 2 + (r() - 0.5) * cell * 0.75;
      const k = r(), k2 = r(), yaw = r() * Math.PI * 2, sc = r();
      const h = land.height(x, z);
      if (h < 0.35 || pathDist(x, z) < 3.2) continue;
      const depth = walkableDepth(LAYOUT, x, z), sd = land.shoreDepth(x, z);
      // Maan puoleinen raja ja polunsuiden päät: tiheää nuorta kuusikkoa (ei vesirajassa).
      const edge = depth < 3 && depth > -7 && sd > 8;
      const n = noise2(x * 0.035 + 3, z * 0.035);
      let p: number, type: string;
      if (edge) {
        p = 0.95;
        type = k2 < 0.55 ? "spruce_young" : k2 < 0.85 ? pick(SPRUCE) : pick(PINE);
      } else if (shore) {
        if (land.sand(x, z) > 0.35) continue;                       // poukaman hiekka pysyy avoimena
        if (sd < 7) { p = 0.55; type = k2 < 0.6 ? pick(PINE) : pick(BIRCH); }   // penkan reuna kuten esikuvassa
        else { p = 0.3 + n * 0.3; type = k2 < 0.5 ? pick(PINE) : k2 < 0.8 ? pick(SPRUCE) : pick(BIRCH); }
      } else {
        // Kannas: laella ja rinteillä harvaa pitkää männikköä, vesirajassa koivuja; vastaranta ja saaret tiheämpiä.
        if (sd < -2) { p = 0.5; type = k2 < 0.5 ? pick(SPRUCE) : k2 < 0.85 ? pick(PINE) : pick(BIRCH); }
        else if (sd < 4 && h < 2.5) { p = 0.32; type = k2 < 0.55 ? pick(BIRCH) : pick(PINE); }
        else { p = 0.22 + n * 0.12; type = k2 < 0.9 ? pick(TALL_PINE) : pick(BIRCH); }
      }
      if (k > p) continue;
      put(type, x, z, (edge ? 0.7 : 0.88) + sc * 0.4, yaw, 0.05, 0.05);
    }
  }
  if (shore) {
    // Penkan reuna: törmäpalat vierekkäin, ja joka toisen–kolmannen kohdalla kallistunut puu veden yllä.
    // Poukaman puolella penkka päättyy maalle kaartuvaan päätypalaan; polunsuiden takana se jatkuu sumuun.
    const leaners = ["rantamanty_a", "rantakoivu_a", "rantamanty_b"].filter(has);
    /** Paikka rantaviivalla: suunta veteen naapuripisteistä ja penkan yläpinta. */
    const bankAt = (p: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }) => {
      let nx = b.z - a.z, nz = -(b.x - a.x);
      if (Math.sign(nx) !== land.waterDir) { nx = -nx; nz = -nz; }
      const nl = Math.hypot(nx, nz) || 1;
      nx /= nl; nz /= nl;
      return { nx, nz, face: Math.atan2(nx, nz), px: p.x + nx * 0.15, pz: p.z + nz * 0.15, top: groundHeight(p.x - nx * 0.5, p.z - nz * 0.5) };
    };
    for (const { end, points } of land.banks) {
      const e = bankAt(end, end, points[0]);
      // Mallin +X on pelissä (cos face, −sin face): päätypala kaartuu poispäin penkasta.
      const right = (end.x - points[0].x) * Math.cos(e.face) - (end.z - points[0].z) * Math.sin(e.face) > 0;
      const cap = right ? "rantatorma_paa_o" : "rantatorma_paa_v";
      if (has(cap)) put(`${cap}@near`, e.px, e.pz, 1, e.face, 0, 0, { y: e.top, wetOk: true, solid: false });
      // Kärjen juurella siirtolohkare puoliksi maan sisällä, osin vedessä.
      const ex = end.x - points[0].x, ez = end.z - points[0].z, el = Math.hypot(ex, ez);
      put("rock_3@near", e.px + ex / el * 1.9 - e.nx * 0.45, e.pz + ez / el * 1.9 - e.nz * 0.45, 1.0, e.face + (right ? 0.6 : 2.4), 0, 0, { y: WATER_LEVEL - 0.4, wetOk: true });
      let lastLeaner = -9;
      points.forEach((p, i) => {
        const { nx, nz, face, px, pz, top } = bankAt(p, points[i - 1] ?? end, points[i + 1] ?? p);
        // Pala vesirajan kohdalle laen korkeudelle: sen pinta peittää maaston jyrkän penkan.
        if (has("rantatorma_a")) {
          put(i % 3 === 1 ? "rantatorma_b@near" : "rantatorma_a@near", px, pz, 1, face + (r() - 0.5) * 0.08, 0, 0, { y: top, wetOk: true, solid: false });
        }
        // Kallistuneita puita harvakseltaan, ei kahta peräkkäin eikä aivan penkan päässä.
        if (i < 1 || pathDist(p.x, p.z) < 2.5 || r() > 0.3 || i === lastLeaner + 1) return;
        lastLeaner = i;
        // Puun juuret on mallinnettu 0,4 m penkan reunan taakse.
        const tx = px - nx * 0.4, tz = pz - nz * 0.4;
        if (leaners.length) put(`${leaners[i % leaners.length]}@near`, tx, tz, 0.9 + r() * 0.2, face + (r() - 0.5) * 0.6, 0, 0, { y: top - 0.02 });
        else put(i % 2 ? "pine_b" : "birch_b", tx, tz, 0.85, face, 0.05, 0);
      });
    }
    // Poukama: kivi tai kaksi vesirajassa, veteen kaatunut puu ja ruovikko poukaman suojaisassa päässä.
    const coveX = (z: number) => { let x = land.meet.x; for (let i = 0; i < 40 && land.shoreDepth(x, z) > 0; i++) x += land.waterDir * 0.5; return x; };
    for (const [dz, dw, s] of [[-7, 1.2, 1.1], [6, -0.5, 0.7], [-15, 2.2, 0.55]] as const) {
      const z = land.meet.z + dz, x = coveX(z) + land.waterDir * dw;
      put(`rock_${1 + Math.floor(r() * 6)}@near`, x, z, s, r() * 6.28, 0.25, 0.3, { wetOk: true });
    }
    {
      const z = land.meet.z + 13, x = coveX(z);
      put("log@near", x + land.waterDir * 1.6, z, 1.25, towardWater + 0.35, 0.18, 0, { wetOk: true });
    }
    if (has("ruoko_a")) {
      for (let i = 0; i < 26; i++) {
        const z = land.meet.z - 14 - r() * 9, x = coveX(z) + land.waterDir * (0.3 + r() * 3);
        if (land.height(x, z) < -0.55) continue;
        const kk = r();
        put(kk < 0.45 ? "ruoko_a@near" : kk < 0.75 ? "ruoko_b@near" : "kaisla@near", x, z, 0.8 + r() * 0.5, r() * 6.28, 0.02, 0.1, { wetOk: true, solid: false });
      }
    }
    // Penkan juurella vedessä pieniä kiviä.
    for (const p of land.banks.flatMap((b) => b.points)) {
      if (r() > 0.25) continue;
      const x = p.x + land.waterDir * (1.2 + r() * 1.5);
      put(`rock_${1 + Math.floor(r() * 6)}@near`, x, p.z + (r() - 0.5) * 2, 0.3 + r() * 0.4, r() * 6.28, 0.15, 0.3, { wetOk: true });
    }
  }
  // Kivet: rajalla isoja siirtolohkareita, muualla harvakseltaan (harjun rinteillä enemmän).
  for (let i = 0; i < 520; i++) {
    const x = (r() - 0.5) * 200, z = (r() - 0.5) * 150, s = r(), kind = 1 + Math.floor(r() * 6), yaw = r() * 6.28, k = r();
    const depth = walkableDepth(LAYOUT, x, z);
    if (pathDist(x, z) < 1.8 || depth < -10 || land.height(x, z) < 0.3) continue;
    const edge = depth < 3 && land.shoreDepth(x, z) > 8;
    if (!edge && k > (shore ? 0.12 : 0.2)) continue;
    put(`rock_${kind}@near`, x, z, edge ? 0.8 + s * 1.0 : 0.25 + s * 0.7, yaw, 0.12, 0.35);
  }
  // Kaatuneet puut ja juurakot: maan puoleisella rajalla ja metsässä.
  for (let i = 0; i < 150; i++) {
    const x = (r() - 0.5) * 200, z = (r() - 0.5) * 150, s = r(), yaw = r() * 6.28, k = r();
    const depth = walkableDepth(LAYOUT, x, z);
    if (pathDist(x, z) < 2.6 || depth < -8 || land.height(x, z) < 0.6 || land.sand(x, z) > 0.3) continue;
    const edge = depth < 3 && land.shoreDepth(x, z) > 8;
    if (!edge && k < 0.88) continue;
    put(k < 0.45 || edge ? "juurakko@near" : "log@near", x, z, 0.85 + s * 0.35, yaw, 0.06, 0.06);
  }
  // Katajia harvakseltaan laella ja rinteillä (kannas) tai metsässä (ranta).
  const br = rand(7419);
  for (let i = 0; i < 160; i++) {
    const x = (r() - 0.5) * 140, z = (r() - 0.5) * 130, yaw = r() * 6.28;
    if (pathDist(x, z) < 2.4 || walkableDepth(LAYOUT, x, z) < -6 || land.height(x, z) < 0.8 || land.sand(x, z) > 0.3) continue;
    if (br() > (shore ? 0.35 : 0.6)) continue;
    const bush = pickPlant("juniper", br);
    put(bush.type, x, z, bush.scale * 0.85, yaw, bushSink(bush.type, x, z, bush.scale), 0.12, { solid: false });
  }
}

/** Laajan polkukohtaamisen varvikko ja heinät pelaajan ympärille (ScatterField). */
function wideCover(tx: number, tz: number, size: number): ScatterItem[] {
  const land = WIDE_LAND!;
  const r = rand(((Math.imul(tx + 3000, 73856093) ^ Math.imul(tz + 3000, 19349663)) >>> 0) % 2147483646 + 1);
  const out: ScatterItem[] = [];
  const obj = new THREE.Object3D();
  const add = (key: string, x: number, z: number, scale: number, tilt: number) => {
    obj.position.set(x, groundHeight(x, z) - 0.01, z);
    obj.rotation.set(tilt * (r() - 0.5), r() * 6.28, tilt * (r() - 0.5));
    obj.scale.setScalar(scale);
    obj.updateMatrix();
    out.push({ key, matrix: obj.matrix.clone() });
  };
  const grass = (s: number) => `grass_${"abcd"[Math.floor(s * 4)]}`;
  const shore = land.terrain === "shore";
  const x0 = tx * size, z0 = tz * size, tries = Math.round(size * size * 2.1);
  for (let i = 0; i < tries; i++) {
    const x = x0 + r() * size, z = z0 + r() * size, k = r(), s = r(), q = r();
    const pd = pathDist(x, z);
    if (pd < 0.6 || walkableDepth(LAYOUT, x, z) < -30) continue;
    const h = land.height(x, z);
    if (h < 0.12) continue;
    const sand = land.sand(x, z);
    if (sand > 0.45) {
      // Hiekalla vain harvaa heinää.
      if (k < 0.05) add(grass(s), x, z, 0.7 + s * 0.5, 0);
      continue;
    }
    // Jyrkän penkan reunalla maaston kolmiot laskevat jo veteen: varvut jäisivät leijumaan.
    if (shore && land.shoreDepth(x, z) < 0.8) continue;
    if (pd < 2.0) {
      if (k < 0.3) add(grass(s), x, z, 0.8 + s * 0.6, 0);
      else if (k < 0.45) add("lingon_patch", x, z, 0.8 + s * 0.5, 0.15);
      continue;
    }
    if (shore) {
      // Rantametsä: mustikkaa reunalle asti, puolukkaa ja kanervaa kuivemmissa kohdissa.
      const m = moisture(x, z) + (q - 0.5) * 0.2;
      if (m > 0.42) { if (k < 0.55) add(k < 0.3 ? "bilberry_patch" : "bilberry_patch2", x, z, 0.85 + s * 0.6, 0.15); else if (k < 0.62) add("lingon_patch", x, z, 0.8 + s * 0.5, 0.15); }
      else if (k < 0.3) add("lingon_patch", x, z, 0.8 + s * 0.5, 0.15);
      else if (k < 0.42) add(k < 0.36 ? "heather_patch" : "bilberry_patch2", x, z, 0.8 + s * 0.6, 0.15);
      else if (k < 0.47) add(grass(s), x, z, 0.8 + s * 0.6, 0);
    } else {
      // Harjun kangas: kanervaa ja puolukkaa laikuittain; jyrkimmillä rinteillä hiekka näkyy.
      const e = 0.8;
      const slope = Math.hypot(land.height(x + e, z) - land.height(x - e, z), land.height(x, z + e) - land.height(x, z - e)) / (2 * e);
      const pDense = slope > 0.95 ? 0.55 : 1;
      if (k < 0.24 * pDense) add("heather_patch", x, z, 0.8 + s * 0.6, 0.15);
      else if (k < 0.46 * pDense) add("lingon_patch", x, z, 0.8 + s * 0.5, 0.15);
      else if (k < 0.5 * pDense) add(grass(s), x, z, 0.7 + s * 0.5, 0);
    }
  }
  return out;
}

/**
 * Harjun metsä (esker.ts): laella ja rinteillä harva männikkö, itäpuolen alangolla harva koivikko ja
 * vesakot (hirvien syöntikohteet), lännessä tiheämpi kuusikko. Kasvusto on enimmäkseen harvaa, jotta
 * hirven voi ampua kauempaa. Kivikkoa erityisesti rinteillä.
 */
/** Sisäänpäin (rotkon keskelle) osoittava normaali pohjan reunalla kohdassa z. */
function rotkoInward(side: -1 | 1, z: number) {
  const e = 0.6, tx = (rotkoEdge(side, z + e) - rotkoEdge(side, z - e)) / (2 * e), l = Math.hypot(1, tx);
  return { nx: -side / l, nz: side * tx / l };
}

/**
 * Rotkolaakso (rotkoLayout.ts, rotko.glb): seinämoduulit pohjan kummallekin laidalle, lippa perälle, louhikot
 * seinien juurelle, lohkareet ja aarniokuuset pohjalle sekä järeä kuusikko tasangoille ja polunsuulle.
 */
function placeRotko(put: PutFn, collision: CollisionWorld, protos: Map<string, Proto>) {
  const r = rand(4711);
  const floorY = (z: number) => rotkoFloor(z) - 0.05;
  for (const w of [...ROTKO_WALL_PLACEMENTS, ...ROTKO_MOUTH_FACES]) put(`${w.key}@near`, w.x, w.z, 1, w.yaw, 0, 0, { y: floorY(w.z), solid: false });
  // Kielekkeiden saniaiset (omistaja 2026-12-20, Orinoron ja Kolvananuuron kuvat): seinän hyllyille ja raoille.
  const ledges = new Map<string, THREE.Vector3[]>();
  for (const w of [...ROTKO_WALL_PLACEMENTS, ...ROTKO_MOUTH_FACES]) {
    if (!ledges.has(w.key)) ledges.set(w.key, wallLedges(protos.get(w.key), 1.2, ROTKO_WALLS[w.key].rim - 1.2, 1.2, rand(911), 0.45));
    const cs = Math.cos(w.yaw), sn = Math.sin(w.yaw), y0 = floorY(w.z);
    for (const l of ledges.get(w.key)!) {
      if (r() > 0.6) continue;
      const x = w.x + l.x * cs + l.z * sn, z = w.z - l.x * sn + l.z * cs;
      const kind = r() < 0.8 ? (r() < 0.5 ? "fern_a" : "fern_b") : r() < 0.5 ? "bilberry_patch" : "grass_b";
      put(kind, x, z, 0.95 + r() * 0.7, r() * 6.28, 0, 0, { y: y0 + l.y - 0.05, wetOk: true, solid: false });
    }
  }
  put("rotko_lippa@near", ROTKO_LIPPA.x, ROTKO_LIPPA.z, 1, ROTKO_LIPPA.yaw, 0, 0, { y: floorY(ROTKO_LIPPA.z), solid: false });
  const screeRelief = propRelief(protos.get("louhikko_a"));
  ROTKO_SCREES.forEach(({ side, z }, i) => {
    const { nx, nz } = rotkoInward(side, z);
    const x = rotkoEdge(side, z) - nx * 0.3, zz = z - nz * 0.3, yaw = Math.atan2(nx, nz);
    put("louhikko_a@near", x, zz, 1, yaw, 0, 0, { y: floorY(z), solid: false });
    // Louhikko ulottuu 5 m seinästä eteen; sen päälle ei kiivetä. Nuolille mallin todellinen pinta (korkeuskartta,
    // origo mallin takareunassa): laatikon tasakatto pysäytti nuolen ilmaan tai päästi sen kiven läpi.
    collision.add({
      id: `rotko:louhikko:${i}`, kind: "box", x: x + nx * 2.4, z: zz + nz * 2.4, yaw, halfX: 5.4, halfZ: 2.2,
      blocksMovement: true, blocksMelee: true, projectileSurface: "stone", top: floorY(z) + 0.05,
    });
    if (screeRelief) {
      collision.add({
        id: `rotko:louhikko:${i}:pinta`, kind: "box", x, z: zz, yaw, halfX: 6.5, halfZ: 5.6,
        blocksMovement: false, blocksMelee: true, projectileSurface: "stone",
        relief: { map: screeRelief, base: floorY(z), yaw, scale: 1 },
      });
    }
  });
  for (const b of ROTKO_BOULDERS) put(`${b.key}@near`, b.x, b.z, b.scale, b.yaw, 0.05);
  for (const t of ROTKO_FLOOR_SPRUCES) put(`${t.key}@near`, t.x, t.z, t.scale, r() * 6.28, 0.1);

  // Tasangot: harjan reunalla aarniokuusia, kauempana järeitä tavallisia kuusia (LOD-metsä).
  const inside = (x: number, z: number) => walkableDepth(LAYOUT, x, z) > -3;
  for (let z = ROTKO_HEAD_Z - 40; z < ROTKO_MOUTH_Z + 70; z += 3.2) {
    for (const side of [-1, 1] as const) {
      for (let k = 0; k < 7; k++) {
        const out = 4.6 + Math.pow(r(), 0.7) * 48;
        const zz = z + (r() - 0.5) * 3;
        const x = rotkoCenter(zz) + side * (rotkoHalfWidth(zz) + out);
        if (inside(x, zz) || pathDist(x, zz) < 3) continue;
        const { side: ls, depth } = lippaLocal(x, zz);
        if (depth > -2 && depth < 5.6 && Math.abs(ls) < 10) continue;        // lipan suoja ja sen etupiha
        const rim = out < 11 && zz < ROTKO_MOUTH_Z - 4 && zz > ROTKO_HEAD_Z - 12;
        if (rim && r() < 0.16) put(`${r() < 0.55 ? "aarniokuusi_a" : "aarniokuusi_b"}@far`, x, zz, 0.85 + r() * 0.3, r() * 6.28, 0.1);
        else if (r() < 0.55) {
          const k2 = r();
          put(`${k2 < 0.45 ? "spruce_a" : k2 < 0.85 ? "spruce_b" : "pine_b"}@far`, x, zz, 1.25 + r() * 0.45, r() * 6.28, 0.05, 0.04);
        }
      }
    }
  }
  // Lipan päällä muutama kuusi harjan takana.
  for (const [dx, d] of [[-4, 8.5], [3.5, 10], [0.5, 15]] as const) {
    put(`${dx < 0 ? "aarniokuusi_b" : "aarniokuusi_a"}@far`, ROTKO_LIPPA.x + dx, ROTKO_LIPPA.z - d, 0.9, r() * 6.28, 0.1);
  }

  // Pohjan aluskasvillisuus: saniaisia, mustikkaa ja sammalkiviä; puronuoma ja lipan alus jäävät paljaiksi.
  for (let i = 0; i < 2300; i++) {
    const z = ROTKO_HEAD_Z - 4 + r() * (ROTKO_MOUTH_Z + 30 - ROTKO_HEAD_Z);
    const x = rotkoCenter(z) + (r() * 2 - 1) * (rotkoHalfWidth(z) + 1);
    const depth = walkableDepth(LAYOUT, x, z);
    if (depth < -0.8 || pathDist(x, z) < 1.1) continue;
    const den = lippaLocal(x, z);
    if (den.depth > -2.5 && Math.abs(den.side) < LIPPA_SHELTER_HALF + 1.5) continue;
    const k = r();
    // Seinän juurella ja laidoilla tiheämpää, keskellä harvempaa.
    if (depth > 3 && r() < 0.55) continue;
    if (k < 0.3) put(r() < 0.5 ? "fern_a" : "fern_b", x, z, 0.9 + r() * 0.9, r() * 6.28, 0.01);
    else if (k < 0.78) put(r() < 0.6 ? "bilberry_patch" : "bilberry_patch2", x, z, 0.8 + r() * 0.6, r() * 6.28, 0.01, 0.15);
    else if (k < 0.92) put(`grass_${"abc"[Math.floor(r() * 3)]}`, x, z, 0.7 + r() * 0.5, r() * 6.28, 0.01);
    else put(`twig_${"abc"[Math.floor(r() * 3)]}`, x, z, 0.6 + r() * 0.8, r() * 6.28, 0.01, 0.2);
  }
  // Puronuoman pyöristyneet kivet ja pohjan sammalkivet (pienet eivät ole esteitä).
  for (let i = 0; i < 130; i++) {
    const z = ROTKO_HEAD_Z + 1 + r() * (ROTKO_MOUTH_Z - ROTKO_HEAD_Z);
    const along = pathDist(rotkoCenter(z), z) < 3;
    const x = rotkoCenter(z) + (along ? (r() - 0.5) * 2.2 : (r() * 2 - 1) * (rotkoHalfWidth(z) - 1));
    if (walkableDepth(LAYOUT, x, z) < 0.3) continue;
    const big = !along && r() < 0.18;
    put(`rock_${1 + Math.floor(r() * 6)}@near`, x, z, big ? 0.45 + r() * 0.4 : 0.14 + r() * 0.2, r() * 6.28, 0.05, 0.4, { solid: big });
  }
}

/** Kamera pysyy rotkon pohjan yllä (ei seinän taakse) ja lipan alla katon alapuolella. */
function clearRotkoCamera(pos: THREE.Vector3) {
  const c = clampToWalkable(LAYOUT, pos.x, pos.z, -0.3);
  pos.x = c.x;
  pos.z = c.z;
  const { side, depth } = lippaLocal(pos.x, pos.z);
  if (depth > -0.55 && Math.abs(side) < LIPPA_SHELTER_HALF + 1.5) {
    const ceiling = groundHeight(ROTKO_LIPPA.x, ROTKO_LIPPA.z) + lippaCeiling(depth) - 0.35;
    pos.y = Math.min(pos.y, Math.max(groundHeight(pos.x, pos.z) + 0.9, ceiling));
  }
}

function placeEsker(put: PutFn) {
  const r = rand(5281);
  const pick = (a: readonly string[]) => a[Math.floor(r() * a.length)];
  const SPRUCE = ["spruce_a", "spruce_b", "spruce_a", "spruce_young"], PINE = ["pine_a", "pine_b", "pine_c"], BIRCH = ["birch_a", "birch_b"];
  const nearBrowse = (x: number, z: number, d: number) => ESKER_BROWSE.some((c) => Math.abs(c.x - x) < d && Math.abs(c.z - z) < d && Math.hypot(c.x - x, c.z - z) < d);
  const cell = 4.2, ext = 172;
  for (let gx = -ext; gx < ext; gx += cell) {
    for (let gz = -ext; gz < ext; gz += cell) {
      const x = gx + cell / 2 + (r() - 0.5) * cell * 0.7, z = gz + cell / 2 + (r() - 0.5) * cell * 0.7;
      const k = r(), k2 = r(), yaw = r() * Math.PI * 2, sc = r();
      if (pathDist(x, z) < 3.6 || nearBrowse(x, z, 3)) continue;
      const depth = walkableDepth(LAYOUT, x, z);
      const edge = depth < 4 && depth > -6;
      const rm = ridgeMix(x, z), east = ridgeOffset(x, z) > 0;
      const n = noise2(x * 0.035 + 9, z * 0.035);
      const p = edge ? 0.95 : rm > 0.35 ? 0.16 + n * 0.14 : east ? 0.2 + n * 0.2 : 0.45 + n * 0.3;
      if (k > p) continue;
      let type: string;
      if (edge && k2 < 0.55) type = "spruce_young";
      else if (rm > 0.35) type = k2 < 0.88 ? pick(PINE) : pick(BIRCH);
      else if (east) type = k2 < 0.7 ? pick(BIRCH) : k2 < 0.85 ? pick(PINE) : pick(SPRUCE);
      else type = k2 < 0.8 ? pick(SPRUCE) : k2 < 0.92 ? pick(PINE) : pick(BIRCH);
      put(type, x, z, (edge ? 0.75 : 0.85) + sc * 0.4, yaw, 0.05, 0.05);
    }
  }
  // Reunatiheikkö kuten erämaassa: tiheä nuori kuusikko rajan molemmin puolin (ei polunsuilla).
  for (let gx = -104; gx < 104; gx += 2.4) {
    for (let gz = -104; gz < 104; gz += 2.4) {
      const x = gx + (r() - 0.5) * 1.6, z = gz + (r() - 0.5) * 1.6, k = r(), sc = r(), yaw = r() * 6.28;
      const depth = walkableDepth(LAYOUT, x, z);
      if (depth > 2.2 || depth < -3.5 || k > 0.62 || pathDist(x, z) < 4.2) continue;
      put("spruce_young", x, z, 0.5 + sc * 0.45, yaw, 0.05, 0.1);
    }
  }
  // Vesakot: pensaita ja nuoria koivuja ryhminä (1,5–2,6 m), joista hirvet syövät.
  for (const c of ESKER_BROWSE) {
    for (const b of c.bushes) put(b.type, b.x, b.z, b.scale, b.yaw, bushSink(b.type, b.x, b.z, b.scale), 0.12, { solid: false });
    for (const s of c.saplings) {
      // Laji arvotaan myös korvatulle taimelle, jotta harjun kivet ja kelot pysyvät paikoillaan.
      const type = r() < 0.5 ? "birch_a" : "birch_b";
      if (!s.replaced) put(type, s.x, s.z, s.scale, s.yaw, 0.03, 0.2, { solid: false });
    }
  }
  // Laella ja rinteillä katajia ja matalia nuoria kuusia, harvakseltaan; itärinteen alaosassa myös lehtipensaita.
  const br = rand(7411);
  for (let i = 0; i < 260; i++) {
    const zz = (r() - 0.5) * 190, off = (r() - 0.5) * 50, s = r(), yaw = r() * 6.28;
    const x = ridgeX(zz) + off, z = zz;
    if (pathDist(x, z) < 2.6 || walkableDepth(LAYOUT, x, z) < -6 || ridgeMix(x, z) < 0.3) continue;
    const east = off > 0, kind = br();
    const bush = kind < (east ? 0.25 : 0.5) ? pickPlant("juniper", br)
      : east && ridgeMix(x, z) < 0.55 && kind < 0.5 ? pickPlant("leaf", br) : null;
    if (bush) put(bush.type, x, z, bush.scale * 0.85, yaw, bushSink(bush.type, x, z, bush.scale), 0.12, { solid: false });
    else put("spruce_young", x, z, 0.2 + s * 0.16, yaw, 0.05, 0.12);
  }
  // Kivet: harjun rinteillä ja laella siirtolohkareita ja soraharjun kiviä, alangolla harvemmin.
  for (let i = 0; i < 900; i++) {
    const x = (r() - 0.5) * 212, z = (r() - 0.5) * 212, s = r(), kind = 1 + Math.floor(r() * 6), yaw = r() * 6.28, k = r();
    const depth = walkableDepth(LAYOUT, x, z);
    if (pathDist(x, z) < 1.8 || depth < -8 || nearBrowse(x, z, 2)) continue;
    const edge = depth < 3, rm = ridgeMix(x, z);
    if (!edge && k > 0.15 + rm * 0.55) continue;
    put(`rock_${kind}@near`, x, z, edge ? 0.8 + s * 1.0 : 0.25 + s * (0.55 + rm * 0.6), yaw, 0.12, 0.35);
  }
  // Kaatuneet puut ja juurakot: enimmäkseen kuusikossa ja rajalla.
  for (let i = 0; i < 220; i++) {
    const x = (r() - 0.5) * 206, z = (r() - 0.5) * 206, s = r(), yaw = r() * 6.28, k = r();
    const depth = walkableDepth(LAYOUT, x, z);
    if (pathDist(x, z) < 2.6 || depth < -6 || nearBrowse(x, z, 3)) continue;
    const edge = depth < 3, west = ridgeOffset(x, z) < 0 && ridgeMix(x, z) < 0.35;
    if (!edge && !(west && k < 0.5) && k < 0.85) continue;
    put(k < 0.45 || edge ? "juurakko@near" : "log@near", x, z, 0.85 + s * 0.35, yaw, 0.06, 0.06);
  }
}

/** Harjun aluskasvillisuus (ScatterField): laella kanerva ja puolukka, koivikossa heinä, kuusikossa mustikka. */
function eskerCover(tx: number, tz: number, size: number): ScatterItem[] {
  const r = rand(((Math.imul(tx + 2000, 73856093) ^ Math.imul(tz + 2000, 19349663)) >>> 0) % 2147483646 + 1);
  const out: ScatterItem[] = [];
  const obj = new THREE.Object3D();
  const add = (key: string, x: number, z: number, scale: number, tilt: number) => {
    obj.position.set(x, groundHeight(x, z) - 0.01, z);
    obj.rotation.set(tilt * (r() - 0.5), r() * 6.28, tilt * (r() - 0.5));
    obj.scale.setScalar(scale);
    obj.updateMatrix();
    out.push({ key, matrix: obj.matrix.clone() });
  };
  const grass = (s: number) => `grass_${"abcd"[Math.floor(s * 4)]}`;
  const x0 = tx * size, z0 = tz * size, tries = Math.round(size * size * 1.9);
  for (let i = 0; i < tries; i++) {
    const x = x0 + r() * size, z = z0 + r() * size, k = r(), s = r();
    const pd = pathDist(x, z);
    if (pd < 0.6 || walkableDepth(LAYOUT, x, z) < -30) continue;
    const rm = ridgeMix(x, z), east = ridgeOffset(x, z) > 0;
    if (pd < 2.2) {
      if (k < 0.3) add(grass(s), x, z, 0.8 + s * 0.6, 0);
      else if (k < 0.45) add("lingon_patch", x, z, 0.8 + s * 0.5, 0.15);
    } else if (kettleMix(x, z) > 0.5) {
      // Supan pohja: kostea, heinää ja saniaista.
      if (k < 0.4) add(grass(s), x, z, 0.9 + s * 0.7, 0);
      else if (k < 0.55) add(s < 0.5 ? "fern_a" : "fern_b", x, z, 0.9 + s * 0.8, 0);
    } else if (rm > 0.35) {
      // Harjun kangas: kanervaa ja puolukkaa, aukkoinen (sora ja jäkälä näkyvät).
      if (k < 0.22) add("heather_patch", x, z, 0.8 + s * 0.6, 0.15);
      else if (k < 0.42) add("lingon_patch", x, z, 0.8 + s * 0.5, 0.15);
      else if (k < 0.48) add(grass(s), x, z, 0.6 + s * 0.5, 0);
      else if (k < 0.5) add(`twig_${"abc"[Math.floor(s * 3)]}`, x, z, 0.6 + s * 0.8, 0.2);
    } else if (east) {
      // Koivikko: heinäinen ja valoisa.
      if (k < 0.36) add(grass(s), x, z, 0.8 + s * 0.7, 0);
      else if (k < 0.5) add("bilberry_patch2", x, z, 0.8 + s * 0.5, 0.15);
      else if (k < 0.55) add(s < 0.5 ? "fern_a" : "fern_b", x, z, 0.8 + s * 0.7, 0);
      else if (k < 0.6) add("lingon_patch", x, z, 0.8 + s * 0.5, 0.15);
    } else {
      // Kuusikko: mustikkaa, saniaista ja risuja.
      if (k < 0.5) add(s < 0.5 ? "bilberry_patch" : "bilberry_patch2", x, z, 0.8 + s * 0.6, 0.15);
      else if (k < 0.62) add(s < 0.5 ? "fern_a" : "fern_b", x, z, 0.9 + s * 0.8, 0);
      else if (k < 0.66) add(grass(s), x, z, 0.7 + s * 0.6, 0);
      else if (k < 0.68) add(`twig_${"abc"[Math.floor(s * 3)]}`, x, z, 0.6 + s * 0.8, 0.2);
    }
  }
  return out;
}

// Nyrkin otekanavat lepoasennossa (piste ja suunta mallin koordinaateissa). Miehen oikea käsi
// on sama kuin taistelijoiden GRIP_CHANNEL (fighter.ts); naisen vasen on arvio (BLENDER_HANDOFF).
const GRIP_MALE_R = { p: [-0.383, 0.795, 0.112] as [number, number, number], d: [0.31, -0.06, 0.95] as [number, number, number] };
const GRIP_FEMALE_L = { p: [0.385, 0.769, 0.058] as [number, number, number], d: [-0.283, -0.537, 0.795] as [number, number, number] };

// ---------- Kävelevä väki (v08.14) ----------
/** Askareiden esineet (halot, aihiot), joita päivitetään joka ruudulla. */
const chores: { update(dt: number): void }[] = [];
/** Kävelevien kyläläisten liikkuvat esteet: reitinhaku ohittaa ne, muuten ne olisivat omalla tiellään. */
const walkerColliders = new Set<string>();

/** Kyläläisten reitinhaku: kuljettava alue ja kiinteät esteet 0,3 m:n säteellä. Rakennetaan vasta tarvittaessa. */
/** `inset` = väen etäisyys pelaajan kuljettavan alueen reunasta; negatiivinen päästää reunan yli (esteet rajaavat silti). */
function installFolkNav(collision: CollisionWorld, area = { minX: -14, maxX: 14, minZ: -14, maxZ: 14 }, inset = 0.4) {
  setFolkNav(() => new NavGrid({
    ...area, cell: 0.7,
    free: (x, z) => walkableDepth(LAYOUT, x, z) > inset && collision.discFree(x, z, 0.3, (c) => walkerColliders.has(c.id)),
  }));
  const host = window as unknown as { __world?: object };
  Object.assign(host.__world ??= {}, { folk: folkDebug, folkBody, animals: animalDebug, dogGreet: dogGreetNext });
}

// ---------- Koira ja possu (v09.13) ----------
/** Todennäköisyys, että koira juoksee saapuvaa pelaajaa vastaan (omistaja 2026-12-11: 50–50). */
const DOG_GREET_CHANCE = 0.5;

/** Koiran reitinhaku ja vapaat paikat: samat esteet kuin kävelevällä väellä (`installFolkNav` ensin). */
function dogPlace(collision: CollisionWorld): DogPlace {
  return {
    path: (from, to) => folkPath(from, to),
    free: (x, z) => walkableDepth(LAYOUT, x, z) > 0.45 && collision.discFree(x, z, 0.32, (c) => walkerColliders.has(c.id)),
  };
}

/** Liikkuva koira: este ja puhuteltava seuraavat sitä. Vastaan juokseminen arvotaan käynnittäin. */
function spawnDog(
  scene: THREE.Scene, collision: CollisionWorld, at: { x: number; z: number; yaw: number },
  cfg: Omit<DogConfig, "greet">, extra: { leader?: string; petter?: { id: string; station: string } } = {},
) {
  const follow = walkerPresence(collision, "koira", "koira", at.x, at.z, 0.3, folkName("koira"), true);
  return spawnAnimal(scene, {
    url: dogUrl, id: "koira", x: at.x, y: groundHeight(at.x, at.z), z: at.z, yaw: at.yaw, behavior: "dog", ground: groundHeight, follow,
    dog: { cfg: { ...cfg, greet: Math.random() < DOG_GREET_CHANCE }, place: dogPlace(collision), ...extra },
  });
}

/**
 * Lapsen silitysasema liikkuvan koiran kyljessä (`Station.live`). Paikka lasketaan uudelleen vain, kun
 * koira on siirtynyt tai kääntynyt selvästi, jotta lapsen reitti ei heilu. Lapsi menee sille kyljelle,
 * joka on häntä lähempänä, ja silittää selkää 0,42 m:n korkeudelta.
 */
function petStation(collision: CollisionWorld, childId: string, start: { x: number; z: number; yaw: number }): Station {
  let cache: { dx: number; dz: number; yaw: number; x: number; z: number; aim: Point & { y: number } } | null = null;
  const free = (x: number, z: number) => walkableDepth(LAYOUT, x, z) > 0.4 && collision.discFree(x, z, 0.3, (c) => walkerColliders.has(c.id));
  const solve = () => {
    const dog = animalPose("koira") ?? start;
    if (cache && Math.hypot(dog.x - cache.dx, dog.z - cache.dz) < 0.25 && Math.abs(wrapAngle(dog.yaw - cache.yaw)) < 0.35) return cache;
    const fx = Math.sin(dog.yaw), fz = Math.cos(dog.yaw), rx = fz, rz = -fx;
    const child = folkBody(childId);
    const near = child && (child.x - dog.x) * rx + (child.z - dog.z) * rz < 0 ? -1 : 1;
    let spot = { x: dog.x + rx * near * 0.62, z: dog.z + rz * near * 0.62 }, side = near;
    search: for (const k of [near, -near]) {
      for (const along of [0, -0.18, 0.18, -0.36]) {
        const p = { x: dog.x + rx * k * 0.62 + fx * along, z: dog.z + rz * k * 0.62 + fz * along };
        if (free(p.x, p.z)) { spot = p; side = k; break search; }
      }
    }
    const ax = dog.x + rx * side * 0.14, az = dog.z + rz * side * 0.14;
    cache = { dx: dog.x, dz: dog.z, yaw: dog.yaw, ...spot, aim: { x: ax, z: az, y: groundHeight(dog.x, dog.z) + 0.42 } };
    return cache;
  };
  return {
    key: "dog", weight: 3, dwell: [8, 16], activity: "pet", run: true, live: true,
    get x() { return solve().x; },
    get z() { return solve().z; },
    get face() { const a = solve().aim; return { x: a.x, z: a.z }; },
    get aim() { return solve().aim; },
  };
}

/**
 * Pikkusällin repliikki riippuu siitä, onko koira hänen vierellään vai juoksentelemassa (`world/content.ts`,
 * paikka `dogAway`). Muilla hahmoilla null.
 */
export function dialoguePlace(npcId: string): string | null {
  if (npcId !== "pikkusalli-koira") return null;
  const dog = animalPose("koira"), child = folkBody(npcId);
  return dog && child && Math.hypot(dog.x - child.x, dog.z - child.z) > 2.2 ? "dogAway" : null;
}

/** Kävelevän kyläläisen este ja puhuteltava; molemmat seuraavat hahmoa (`VillagerDef.follow`). */
function walkerPresence(collision: CollisionWorld, id: string, talkId: string, x: number, z: number, radius: number, name: string, animal = false) {
  const collider = collision.addDynamic({ id: `folk:${id}`, kind: "circle", x, z, radius, blocksMovement: true, blocksMelee: false });
  walkerColliders.add(collider.id);
  const talk = { id: talkId, x, z, name, ...(animal ? { animal } : {}) };
  addTalkable(talk);
  return [collider, talk];
}

/** Lähin vapaa kohta pisteen ympäriltä (kiinteät esteet ja kuljettava alue), tai piste itse. */
function freeNear(collision: CollisionWorld, x: number, z: number, radius = 0.32): { x: number; z: number } {
  for (let r = 0; r <= 1.2; r += 0.15) {
    for (let i = 0; i < (r ? 12 : 1); i++) {
      const a = (i / 12) * Math.PI * 2;
      const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if (walkableDepth(LAYOUT, px, pz) > 0.4 && collision.discFree(px, pz, radius, (c) => walkerColliders.has(c.id))) return { x: px, z: pz };
    }
  }
  return { x, z };
}

/** Rutiinin asema seisontapaikasta: perillä hahmo katsoo paikan omaan suuntaan. */
function stationAt(key: string, x: number, z: number, yaw: number, extra: Partial<Station> = {}): Station {
  return { key, x, z, face: { x: x + Math.sin(yaw), z: z + Math.cos(yaw) }, weight: 1, dwell: [12, 28], activity: "idle", ...extra };
}

/** Pihan väen nimi tunnisteesta: "kana_2", "kana_b" ja "emanta_b" ovat kanoja ja emäntiä. */
const folkName = (id: string) => id === "seppa_markkina"
  ? t("folk.seppa_markkina")
  : t(`folk.${id.replace(/_[a-z0-9]+$/, "")}` as TextKey);

/** Savutesteille: tämän käynnin arvottu sepän pihan kokoonpano. */
export const smithyDebug: {
  plan: SmithyLifePlan | null;
  people: Record<string, { x: number; z: number }>;
  motion: null | {
    bellows: ReturnType<typeof bellowsMotion> & { gripError: { L: number; R: number } };
    hammer: ReturnType<typeof hammerMotion>;
  };
} = {
  plan: null,
  people: {},
  motion: null,
};

/** Sepän pihan koiran juoksentelualue: aidatun pihan etelä- ja keskiosa (`SMITHY_TRADE_SPOTS`). */
const SMITHY_DOG_ROAM = { x: -2.2, z: 3.6, r: 6.2 };

function populateSmithyLife(scene: THREE.Scene, collision: CollisionWorld, plan = planSmithyLife()) {
  smithyDebug.plan = plan;
  smithyDebug.people = {};
  installFolkNav(collision);
  const jobs: Promise<void>[] = [];
  const person = (
    id: string, character: string, url: string, x: number, z: number, yaw: number,
    action: "idle" | "hammer" | "bellows" | "quench" = "idle",
    prop?: { name: string; hand: "R"; kind: "tool"; grip: typeof GRIP_MALE_R },
    talkId = id,
    routine?: Routine,
    extra: Partial<VillagerDef> = {},
  ) => {
    const radius = character === "lapsi" ? 0.3 : 0.38;
    const name = t(character === "lapsi" ? "folk.pikkusalli" : `folk.${id}` as TextKey);
    let follow: VillagerDef["follow"];
    if (routine) follow = walkerPresence(collision, id, talkId, x, z, radius, name);
    else {
      collision.add({ id: `folk:${id}`, kind: "circle", x, z, radius, blocksMovement: true, blocksMelee: false });
      addTalkable({ id: talkId, x, z, name });
    }
    jobs.push(spawnVillager(scene, {
      id, url, character, x, y: groundHeight(x, z), z, yaw, action, ...(prop ? { prop } : {}),
      ...(routine ? { routine, ground: groundHeight, follow } : {}), ...extra,
    }));
    smithyDebug.people[id] = { x, z };
  };

  // Seppä esittelee keihästä telineen ensimmäisessä paikassa (mount_keihas_1).
  const goodsAt = smithyPoint({ x: 1.25, z: 3.28 });
  const goods = { ...goodsAt, y: groundHeight(goodsAt.x, goodsAt.z) + 1.16 };
  const showAt = freeNear(collision, ...Object.values(smithyPoint({ x: 0.8, z: 3.75 })) as [number, number]);
  const showStation = (): Station => ({
    key: "goods", x: showAt.x, z: showAt.z, face: { x: goods.x, z: goods.z }, weight: 1, dwell: [6, 10],
    activity: "present", aim: goods,
  });
  const smithTalk = { station: "goods", activity: "present" as const, aim: goods };

  if (plan.setup === "work") {
    const smith = smithyPoint(SMITHY_WORK_LOCAL.smith);
    const apprentice = smithyPoint(SMITHY_WORK_LOCAL.apprentice);
    const child = smithyPoint(SMITHY_WORK_LOCAL.child);
    // Seppä takoo alasimella ja käy välillä myyntipaikalla; puhuteltaessa hän kävelee näyttämään tavaroita.
    const smithYaw = SMITHY.yaw + Math.PI;
    const smithRoutine = new Routine([
      stationAt("anvil", smith.x, smith.z, smithYaw, { activity: "hammer", dwell: [45, 80] }),
      showStation(),
    ], "anvil", Math.random, smithTalk);
    person("seppa", "seppa", smithfolkUrl, smith.x, smith.z, smithYaw, "hammer", {
      name: "sepan_vasara", hand: "R", kind: "tool", grip: GRIP_MALE_R,
    }, "seppa", smithRoutine);
    person("salli", "salli", smithfolkUrl, apprentice.x, apprentice.z, SMITHY.yaw + Math.PI / 2, "bellows");
    // Kaukalo on pajan oikeassa takaosassa; lapsi seisoo sen etupuolella paikallisessa pisteessä
    // (1,00; 0,55), vähintään 0,13 m oman törmäysympyränsä ulkopuolella kaukalosta. Välillä hän nostaa
    // karkaistun aihion kaukalosta ja vie sen myyntipöydälle.
    const childYaw = SMITHY.yaw - 2.947;
    const tableSide = freeNear(collision, ...Object.values(smithyPoint({ x: -0.95, z: 3.4 })) as [number, number], 0.3);
    const blanks = new SmithyBlanks(scene, [-0.55, -0.3, -0.05].map((lx) => {
      const p = smithyPoint({ x: SMITHY_TABLE_LOCAL.x + lx, z: SMITHY_TABLE_LOCAL.z - 0.16 });
      return { ...p, y: groundHeight(p.x, p.z) + 0.765, yaw: SMITHY.yaw };
    }));
    const childRoutine = new Routine([
      stationAt("quench", child.x, child.z, childYaw, { activity: "quench", dwell: [20, 40], next: "lift" }),
      stationAt("lift", child.x, child.z, childYaw, { activity: "bend", dwell: [1.3, 1.3], weight: 0, next: "table", onLeave: "take" }),
      {
        key: "table", ...tableSide, face: { x: SMITH_TABLE.x, z: SMITH_TABLE.z }, weight: 0, dwell: [1.3, 1.3],
        activity: "bend", next: "quench", onLeave: "drop",
      },
    ], "quench");
    person("pikkusalli", "lapsi", smithfolkChildUrl, child.x, child.z, childYaw, "quench", undefined, "pikkusalli", childRoutine, {
      onEvent: (name, v) => blanks.onEvent(name, v),
    });
  } else {
    const smith = smithyPoint(SMITHY_TRADE_SMITH_LOCAL);
    const smithRoutine = new Routine([
      stationAt("stand", smith.x, smith.z, SMITHY.yaw, { dwell: [25, 50] }),
      showStation(),
    ], "stand", Math.random, smithTalk);
    person("seppa", "seppa", smithfolkUrl, smith.x, smith.z, SMITHY.yaw + 2 * Math.PI, "idle", undefined, "seppa", smithRoutine);
    const spot = plan.yardSpot!;
    // Pikkusälli kulkee pihan paikoissa ja juoksee välillä koiran luo silittämään sitä. Koira juoksentelee
    // pihalla, joten silityspaikka seuraa sitä (`petStation`), ja koira pysähtyy, kun lapsi tulee.
    const childRoutine = new Routine([
      stationAt("home", spot.child.x, spot.child.z, spot.child.yaw, { dwell: [6, 12] }),
      petStation(collision, "pikkusalli-koira", spot.dog),
      ...SMITHY_TRADE_SPOTS.filter((s) => s.key !== spot.key).map((s) => stationAt(s.key, s.child.x, s.child.z, s.child.yaw, { dwell: [6, 12] })),
    ], "home");
    person("pikkusalli-koira", "lapsi", smithfolkChildUrl, spot.child.x, spot.child.z, spot.child.yaw, "idle", undefined, "pikkusalli-koira", childRoutine);
    jobs.push(spawnDog(scene, collision, spot.dog, {
      style: "runner", spots: SMITHY_TRADE_SPOTS.map((s) => s.dog), roam: SMITHY_DOG_ROAM,
    }, { petter: { id: "pikkusalli-koira", station: "dog" } }));
  }
  const host = window as unknown as { __world?: object };
  Object.assign(host.__world ??= {}, { smithy: smithyDebug });
  return Promise.all(jobs).then(() => undefined);
}
/** Kanakopin orsi (kyljessä 0,6 m) ja olkikaton keskikohta (yard.py `build_coop`): sivulle, eteen, korkeus. */
const COOP_ROOST = { perch: { lx: 1.15, lz: 0, y: 0.6 }, roof: { lx: -0.1, lz: 0, y: 1.44 } } as const;

/** Isäntä on pihalla puolella käynneistä, ennen hyökkäystä ja sen jälkeen (omistaja 2026-12-28). */
const ISANTA_HOME_CHANCE = 0.5;

/**
 * Rauhallisen pihan väki: emäntä, jousineito vuoteella nuotion ääressä (tai urho), possu lätissä.
 * Emännän, parannetun neidon, urhon, kanojen (2–4 + kukko) ja koiran paikat arvotaan joka käynnillä (`yardLife.ts`).
 */
/** Puolustajien ja haavoittuneen urhon paikat hyökkäyksessä. Aitan liekit ja nuotio ovat Kourasen tulen lähteet. */
export const FARM_RAID_SPOTS = {
  isanta: { x: 2.4, z: -7.2 }, urho: { x: -1.6, z: -6.4 }, wounded: { x: 0.2, z: -9.4 },
  gate: { x: 0, z: FENCE_R - 0.4 }, road: { x: 0, z: FENCE_R + 7 },
  pits: [{ id: "campfire", x: SITE.fire.x, z: SITE.fire.z }, { id: "storehouse", x: STOREHOUSE.x, z: STOREHOUSE.z }],
} as const;

/** Hyökkäyksen aikana pihan muu väki on paennut metsään. Miekaton urho makaa haavoittuneena talon edessä. */
function populateFarmRaid(scene: THREE.Scene): Promise<void> {
  if (yardState.urhoSwordGiven) return Promise.resolve();
  const { x, z } = FARM_RAID_SPOTS.wounded;
  return spawnVillager(scene, { id: "urho", url: charactersUrl, character: "urho", x, y: groundHeight(x, z), z, yaw: 0.5, lying: true });
}

/** Poltettu piha: vaatteella peitetyt vainajat ja raunioille jäänyt urho. */
function populateFarmRuins(scene: THREE.Scene, collision: CollisionWorld): Promise<void> {
  buildCoveredBody(scene, { x: 2.6, z: -8.4, yaw: 0.5 }, groundHeight);
  if (yardState.urhoDead) { buildCoveredBody(scene, { x: 4.2, z: -7.8, yaw: 0.35 }, groundHeight); return Promise.resolve(); }
  const x = 0.9, z = -8.6;
  collision.add({ id: "folk:urho", kind: "circle", x, z, radius: 0.4, blocksMovement: true, blocksMelee: false });
  addTalkable({ id: "urho", x, z, name: folkName("urho") });
  return spawnVillager(scene, {
    id: "urho", url: charactersUrl, character: "urho", sheathedSword: true, x, y: groundHeight(x, z), z, yaw: 1.3,
    armL: { upper: [0.14, -1, 0.04], fore: [0.1, -0.8, 0.45] }, armR: { upper: [0.14, -1, 0.04], fore: [0.1, -0.8, 0.45] },
  });
}

const isantaRoll = Math.random();
const isantaVisits = () => yardState.isantaHome || isantaRoll < ISANTA_HOME_CHANCE;

/**
 * Aloittaa väen ja eläinten lataukset samaan aikaan maiseman kanssa. Paikat selviävät vasta, kun maisema esteineen
 * on valmis, mutta mallit ehtivät siihen mennessä perille. Kutsutaan, kun kampanjan tila on luettu (scene3d.ts).
 * Puuttuva rivi ei riko mitään: malli latautuu silloin vasta maiseman jälkeen.
 */
export function preloadSceneLife() {
  const people: [string, string][] = [], files: string[] = [];
  if (ARENA === "yard" && yardState.raid !== "peace") {
    files.push(farmruinUrl, ...(yardState.raid === "lost" ? [lakeruinUrl] : []));
    people.push([charactersUrl, "urho"]);
  } else if (ARENA === "yard") {
    people.push([villagersFUrl, "emanta"]);
    if (yardState.neighborHere) people.push([marketfolkFUrl, "emanta_markkina"]);
    if (siteInstance.archer && !yardState.archerDead) people.push([villagersFUrl, "jousineito"]);
    if (!siteInstance.archer && !yardState.isantaDead && isantaVisits()) people.push([isantaUrl, "isanta"]);
    if (!siteInstance.archer && !yardState.urhoDead) { people.push([charactersUrl, "urho"]); files.push(kirveetUrl); }
    files.push(dogUrl, henUrl, fowlUrl, pigUrl);
  } else if (SMITHY_SITE) people.push([smithfolkUrl, "seppa"], [smithfolkUrl, "salli"], [smithfolkChildUrl, "lapsi"]);
  else if (CAIRN) { if (cairnState.louhiHere && !cairnState.louhiBanished) files.push(louhiUrl); }
  else if (LAKESIDE) {
    if (!HOME) people.push([villagersUrl, "tietaja"]);
    if (!HOME && !RUIN) files.push(dogUrl);
  } else if (MARKET) {
    const { guests } = marketState;
    people.push([marketfolkUrl, "kauppias"], [marketfolkUrl, "seppa_markkina"], [marketfolkFUrl, "emanta_markkina"]);
    if (marketState.urho) people.push([charactersUrl, "urho"]);
    if (guests.peddlers) files.push(kulkukauppiasUrl);
    if (guests.man) files.push(matkamiesUrl);
    if (guests.woman) files.push(matkanainenUrl);
    files.push(dogUrl, henUrl);
  } else if (SAGE_HOME) files.push(runolaulajaUrl);
  else if (FARM) {
    people.push([matkamiesUrl, "matkamies"], [matkanainenUrl, "matkanainen"], [smithfolkChildUrl, "lapsi"]);
    files.push(dogUrl, pigUrl, henUrl, fowlUrl);
  } else if (MUORI) files.push(muoriUrl, ...(muoriState.sister ? [siskoUrl] : []));
  else if (MAIN_CAMP && sisterState.here) files.push(siskoUrl);
  else if (HERB_BOG) files.push(viperUrl, suopursuUrl);   // engine/herbBog.ts
  for (const [url, character] of people) preloadVillager(url, character);
  for (const url of files) loadGltf(url).catch(() => { /* varsinainen lataus yrittää uudelleen ja ilmoittaa virheen */ });
}

function populateYardLife(scene: THREE.Scene, collision: CollisionWorld) {
  if (yardState.raid === "attack") return populateFarmRaid(scene);
  if (yardState.raid === "lost") return populateFarmRuins(scene, collision);
  const tb = { ...TABLE, hx: 0, front: 0, back: 0 };
  const facing = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);
  const solid = (id: string, x: number, z: number, radius: number) => {
    collision.add({ id: `folk:${id}`, kind: "circle", x, z, radius, blocksMovement: true, blocksMelee: false });
    // Pihan ja rannan väelle voi puhua (src/interact.ts).
    addTalkable({ id, x, z, name: folkName(id), ...(id.startsWith("kana") ? { animal: true } : {}) });
  };
  const jobs: Promise<void>[] = [];
  const avoid: Circle[] = [];

  // Seisovan väen paikat arvotaan joka käynnillä (`pickSpot`); kaksi hahmoa ei osu samaan kohtaan.
  const spot = (key: string, weight: number, [x, z]: [number, number], tx: number, tz: number): Spot => ({ key, weight, x, z, yaw: facing(x, z, tx, tz) });
  const listed = <S extends Spot>(who: string, spots: S[]) => { yardDebug.spots[who] = spots.map(({ key, x, z }) => ({ key, x, z })); return spots; };
  const people: Point[] = [];
  const apart = (p: Point) => people.every((q) => Math.hypot(p.x - q.x, p.z - q.z) > 1.5);
  const { x: potX, z: potZ } = YARD_POT;
  const [jarX, jarZ] = fromLocal(tb, 2.0, 0.55);
  avoid.push({ x: potX, z: potZ, r: 0.6 }, { x: jarX, z: jarZ, r: 0.3 }, { x: FIRE.x + 1.9, z: FIRE.z + 1.3, r: 0.7 });

  // Naiset on mallinnettu miehen pituisiksi; pelissä heidät skaalataan hieman pienemmiksi.
  // Emäntiä on kaksi eri tunnisteella (`emanta`, `emanta_b`), jotta kumpikin muistaa omat asiansa.
  // Emäntä on pöydän, padan tai tulen ääressä, joskus sikolätillä tai kanakopilla.
  const housewifeId = yardHousewifeId();
  // Hakkuupölkky on 11,4 m pihan keskeltä eli hieman pelaajan ympyrän ulkopuolella, mutta aidan sisällä.
  installFolkNav(collision, undefined, -0.8);
  const housewifeSpots = listed("housewife", [
    spot("table", 0.3, fromLocal(tb, 0.2, 1.45), TABLE.x, TABLE.z),
    spot("pot", 0.25, fromLocal(tb, 3.25, -0.95), potX, potZ),
    spot("fire", 0.2, [FIRE.x + 0.9, FIRE.z + 1.3], FIRE.x, FIRE.z),
    spot("sty", 0.12, fromLocal(STY, 0.2, 3.3), STY.x, STY.z),
    spot("coop", 0.13, fromLocal(COOP, 0.9, 2.1), COOP.x, COOP.z),
  ]);
  const housewife = pickSpot(housewifeSpots);
  const { x: ex, z: ez } = housewife;
  // Emäntä kulkee samojen paikkojen välillä ja viipyy kussakin hetken (v08.14). Tunniste on sama kuin
  // puhuteltavan, jotta puhuttaessa hahmo löytyy kääntymään (`turnVillagerToward`).
  const housewifeRoutine = new Routine(
    housewifeSpots.map((s) => stationAt(s.key, s.x, s.z, s.yaw, { weight: s.weight, dwell: [14, 32] })), housewife.key,
  );
  jobs.push(spawnVillager(scene, {
    id: housewifeId, url: villagersFUrl, character: "emanta", x: ex, y: groundHeight(ex, ez), z: ez, yaw: housewife.yaw, scale: 0.95,
    armL: { upper: [0.1, -1, 0.1], fore: [-0.25, -0.75, 0.6] }, armR: { upper: [0.1, -1, 0.1], fore: [-0.25, -0.75, 0.6] },
    routine: housewifeRoutine, ground: groundHeight,
    follow: walkerPresence(collision, housewifeId, housewifeId, ex, ez, 0.35, folkName(housewifeId)),
  }));
  avoid.push({ x: ex, z: ez, r: 0.5 });
  people.push(housewife);

  // Poltetun talon emäntä tekee töitä naapurin pihassa.
  if (yardState.neighborHere) {
    const spots = [
      spot("coop", 0.4, fromLocal(COOP, 0.9, 2.1), COOP.x, COOP.z),
      spot("fire", 0.35, [FIRE.x + 1.6, FIRE.z - 1.8], FIRE.x, FIRE.z),
      spot("sty", 0.25, fromLocal(STY, -0.9, 3.4), STY.x, STY.z),
    ];
    const guest = pickSpot(spots, Math.random, apart);
    jobs.push(spawnVillager(scene, {
      id: "emanta_b", url: marketfolkFUrl, character: "emanta_markkina", x: guest.x, y: groundHeight(guest.x, guest.z), z: guest.z, yaw: guest.yaw, scale: 0.95,
      armL: { upper: [0.1, -1, 0.1], fore: [-0.25, -0.75, 0.6] }, armR: { upper: [0.1, -1, 0.1], fore: [-0.25, -0.75, 0.6] },
      routine: new Routine(spots.map((s) => stationAt(s.key, s.x, s.z, s.yaw, { weight: s.weight, dwell: [18, 40] })), guest.key),
      ground: groundHeight, follow: walkerPresence(collision, "emanta_b", "emanta_b", guest.x, guest.z, 0.35, folkName("emanta_b")),
    }));
    avoid.push({ x: guest.x, z: guest.z, r: 0.5 });
    people.push(guest);
  }

  // Vanha isäntä on kotona joka toisella käynnillä.
  if (!siteInstance.archer && !yardState.isantaDead && isantaVisits()) {
    const spots = listed("isanta", [
      spot("door", 0.35, [2.2, -10.6], 0, 3),
      spot("rack", 0.2, fromLocal(RACK, 0, 2.2), RACK.x, RACK.z),
      spot("gate", 0.25, [2.8, FENCE_R - 3.1], 0, FENCE_R + 4),
      spot("fire", 0.2, [FIRE.x - 2.3, FIRE.z + 1.0], FIRE.x, FIRE.z),
    ]);
    const old = pickSpot(spots, Math.random, apart);
    jobs.push(spawnVillager(scene, {
      id: "isanta", url: isantaUrl, character: "isanta", x: old.x, y: groundHeight(old.x, old.z), z: old.z, yaw: old.yaw,
      armL: { upper: [0.2, -1, 0.04], fore: [0.12, -0.8, 0.4] }, armR: { upper: [0.2, -1, 0.04], fore: [0.12, -0.8, 0.4] },
      // Vanha mies kävelee verkkaan ja viipyy paikoillaan pitkään.
      routine: new Routine(spots.map((s) => stationAt(s.key, s.x, s.z, s.yaw, { weight: s.weight, dwell: [25, 55] })), old.key), pace: 0.8,
      ground: groundHeight, follow: walkerPresence(collision, "isanta", "isanta", old.x, old.z, 0.42, folkName("isanta")),
    }));
    avoid.push({ x: old.x, z: old.z, r: 0.6 });
    people.push(old);
    yardDebug.people.isanta = old.key;
  }

  // Tietäjä asuu vain rannalla (MVP:ssä yksi tietäjä). Pihassa, jossa ei ole jousineitoa, seisoo
  // nuori urho (aseeton, rauhassa) tulella, hakkuupölkyllä, portinpielessä tai sikolätin luona.
  if (!siteInstance.archer && !yardState.urhoDead) {
    const [blockX, blockZ] = fromLocal(SHED, 2.2, 2.6);
    const urhoSpots = listed("urho", [
      spot("fire", 0.35, [FIRE.x + 2.5, FIRE.z - 1.5], FIRE.x - 2, FIRE.z + 4),
      spot("block", 0.25, fromLocal(SHED, 2.2, 3.45), blockX, blockZ),
      spot("gate", 0.2, [-2.6, FENCE_R - 2.9], 0, 3),
      spot("sty", 0.2, fromLocal(STY, -1.4, 3.6), 0, 0),
    ]);
    const urho = pickSpot(urhoSpots, Math.random, apart);
    const { x: ux, z: uz } = urho;
    const urhoFollow = walkerPresence(collision, "urho", "urho", ux, uz, 0.4, folkName("urho"));
    // Urho kulkee paikasta toiseen ja hakkaa välillä halkoja pölkyllä (v08.14). Kirves odottaa pölkyssä;
    // se ladataan ennen urhoa, jotta pölkyltä aloittava urho saa sen heti käteensä.
    jobs.push(loadGltf(kirveetUrl).then((axes) => {
      const axeSource = axes.scene.getObjectByName("kirves_parta");
      const blockSpot = urhoSpots.find((s) => s.key === "block")!;
      const chopping = axeSource
        ? new WoodChopping(scene, axeSource.clone(true), new THREE.Vector3(blockX, groundHeight(blockX, blockZ) + 0.52, blockZ), blockSpot, groundHeight)
        : null;
      if (chopping) chores.push(chopping);
      const stations = urhoSpots.map((s) => s.key === "block" && chopping
        ? stationAt(s.key, s.x, s.z, s.yaw, {
          weight: 0.45, dwell: [25, 45], activity: "chop", aim: chopping.strikePoint, onArrive: "takeAxe", onLeave: "dropAxe",
        })
        : stationAt(s.key, s.x, s.z, s.yaw, { weight: s.weight, dwell: [10, 22] }));
      return spawnVillager(scene, {
        id: "urho", url: charactersUrl, character: "urho", sheathedSword: yardState.urhoSwordGiven, x: ux, y: groundHeight(ux, uz), z: uz, yaw: urho.yaw,
        armL: { upper: [0.14, -1, 0.04], fore: [0.1, -0.8, 0.45] }, armR: { upper: [0.14, -1, 0.04], fore: [0.1, -0.8, 0.45] },
        toolGrip: GRIP_MALE_R, routine: new Routine(stations, urho.key), ground: groundHeight, follow: urhoFollow,
        onEvent: (name, v) => chopping?.onEvent(name, v),
      });
    }));
    avoid.push({ x: ux, z: uz, r: 0.6 });
    people.push(urho);
    yardDebug.people.urho = urho.key;
  }

  // Jousineito on vain siinä pihassa, jonka instanssi niin määrää (satunnaisesti valittu talo):
  // Terve ja parannettu seisovat vuoteen vieressä, nuotiolla, portinpielessä tai aitalla.
  // Haavoittunut makaa vuoteella; kuollutta ei enää ole pihassa.
  if (siteInstance.archer && !yardState.archerDead) {
    const standing = yardState.archerHealed || !yardState.archerWounded;
    const bed = archerBedside();
    const stand = standing ? pickSpot(listed("archer", [
      { key: "bed", weight: 0.35, ...bed },
      spot("fire", 0.25, [FIRE.x - 0.4, FIRE.z + 1.6], FIRE.x, FIRE.z),
      spot("gate", 0.2, [2.6, FENCE_R - 2.9], 0, 3),
      spot("storehouse", 0.2, fromLocal(STOREHOUSE, -0.9, 3.6), 0, 0),
    ]), Math.random, apart) : { key: "bed", weight: 1, ...bed };
    archerStand = { x: stand.x, z: stand.z, yaw: stand.yaw };
    jobs.push(spawnArcher(scene, standing));
    placeArcherPresence(collision, standing);
    avoid.push({ x: stand.x, z: stand.z, r: 0.6 });
    if (standing) people.push(stand);
    yardDebug.people.archer = stand.key;
  }
  yardDebug.people.housewife = housewife.key;

  // Kanat ja koira arvotaan joka käynnillä.
  const dogSpots = [
    { x: 1.9, z: FENCE_R - 1.4 }, { x: -1.9, z: FENCE_R - 1.4 },          // portinpielet sisäpuolella
    { x: FIRE.x - 0.6, z: FIRE.z + 2.4 },                                 // nuotion etelälaidalla
    { x: 1.2, z: -10.8 }, { x: -1.5, z: -10.9 },                          // talon ovensuu
    (() => { const [x, z] = fromLocal(COOP, -1.4, 3.6); return { x, z }; })(), // kanoja vahtimassa
    (() => { const [x, z] = fromLocal(STOREHOUSE, 0.6, 4.1); return { x, z }; })(), // aitan edusta
  ];
  const plan = planYardAnimals({
    coop: COOP,
    housewife: { x: ex, z: ez },
    table: { x: TABLE.x, z: TABLE.z },
    dogSpots,
    blocked,
    avoid,
    fenceRadius: FENCE_R,
  });
  // Koira aloittaa arvotusta paikasta ja seuraa sitten emäntää (`dogLife.ts`, companion).
  jobs.push(spawnDog(scene, collision, plan.dog, { style: "companion", spots: dogSpots }, { leader: housewifeId }));

  const roost = (spot: keyof typeof COOP_ROOST, node: "kukko" | "kana_b", dlz: number, yaw: number) => {
    const r = COOP_ROOST[spot];
    const [x, z] = fromLocal(COOP, r.lx, r.lz + dlz);
    jobs.push(spawnAnimal(scene, { url: fowlUrl, node, x, y: groundHeight(COOP.x, COOP.z) - 0.02 + r.y, z, yaw: COOP.yaw + yaw }));
  };
  roost(plan.rooster, "kukko", 0, 0.5);
  if (plan.roostingHen) roost(plan.roostingHen, "kana_b", 0, plan.roostingHen === "perch" ? -0.4 : 2.6);
  plan.hens.forEach((hen, i) => {
    jobs.push(spawnAnimal(scene, { url: henUrl, x: hen.x, y: groundHeight(hen.x, hen.z), z: hen.z, yaw: hen.yaw, behavior: "idle", clip: "olo" }));
    solid(i === 0 ? "kana" : `kana_${i + 1}`, hen.x, hen.z, 0.18);
  });
  yardDebug.animals = plan;

  // Possu tonkii, seisoo ja siirtyy välillä aitauksessa (`pigLife.ts`). Lätin oma kehys (yard.py `build_sty`):
  // aitaus eteen (lz −0,45…2,0) ja katos taakse, sisäleveys ±1,5; kaukalo lx 0…1,1, lz 1,42…1,74.
  const [px, pz] = fromLocal(STY, -0.4, 0.5);
  const [cx, cz] = fromLocal(STY, 0, 0.1);
  const pen: PigPen = {
    center: { x: cx, z: cz }, r: 1.5,
    inside: (x, z) => {
      const [lx, lz] = toLocal(STY, x, z);
      return Math.abs(lx) < 1.1 && lz > -1.45 && lz < 1.6 && !(lx > -0.3 && lx < 1.4 && lz > 1.12);
    },
    snoutOk: (x, z) => {
      const [lx, lz] = toLocal(STY, x, z);
      return Math.abs(lx) < 1.42 && lz > -1.75 && lz < 1.9 && !(lx > -0.05 && lx < 1.15 && lz > 1.37);
    },
  };
  jobs.push(spawnAnimal(scene, {
    url: pigUrl, id: "possu", x: px, y: groundHeight(px, pz), z: pz, yaw: STY.yaw + Math.random() * Math.PI * 2, behavior: "pig", pen, ground: groundHeight,
  }));

  return Promise.all(jobs).then(() => undefined);
}

/** Häviön jälkeinen herääminen muorin luona (asetetaan ennen maailman rakentamista) ja muorin rutiini. */
/** `homecoming` = loppukohtaus, jossa muori pysyy padan ääressä; `sister` = pelastettu sisko on pihassa. */
export const muoriState: { waking: boolean; homecoming: boolean; sister: boolean; routine: Routine | null } = { waking: false, homecoming: false, sister: false, routine: null };

/** Muori: hämmentää pataa, lajittelee rohtoja pöydällä ja kohentaa kuivuvia nippuja. */
function populateMuoriLife(scene: THREE.Scene, collision: CollisionWorld) {
  installFolkNav(collision, { minX: -11, maxX: 11, minZ: -11, maxZ: 10 });
  // Heräävää sankaria muori odottaa ovella; neulan hän hakee kodan takaa (`engine/wake.ts`).
  const spots = { ...MUORI_SPOTS, ...MUORI_WAKE_SPOTS };
  const station = (key: keyof typeof spots, extra: Partial<Station>) => {
    const p = spots[key], free = freeNear(collision, p.x, p.z);
    return stationAt(key, free.x, free.z, p.yaw, extra);
  };
  const start = muoriState.waking ? "door" : muoriState.homecoming ? "pot" : Math.random() < 0.7 ? "pot" : "table";
  const at = spots[start], free = freeNear(collision, at.x, at.z);
  if (muoriState.sister) {
    const s = MUORI_HOMECOMING.sister, spot = freeNear(collision, s.x, s.z);
    collision.add({ id: "folk:sisko", kind: "circle", x: spot.x, z: spot.z, radius: 0.3, blocksMovement: true, blocksMelee: false });
    const arrived = spawnVillager(scene, {
      id: "sisko", url: siskoUrl, character: "sisko", x: spot.x, y: groundHeight(spot.x, spot.z), z: spot.z, yaw: s.yaw, ground: groundHeight,
      clips: { idle: "seisoo", walk: "kavely", walkSpeed: 0.7 },
    });
    // Leirin köydet kuuluvat samaan malliin.
    void Promise.resolve(arrived).then(() => { const ropes = clipVillager("sisko")?.part("koydet"); if (ropes) ropes.visible = false; });
  }
  return spawnVillager(scene, {
    id: "muori", x: free.x, y: groundHeight(free.x, free.z), z: free.z, yaw: at.yaw, ground: groundHeight,
    url: muoriUrl, character: "muori",
    armL: { upper: [0.1, -1, 0.1], fore: [-0.25, -0.75, 0.6] }, armR: { upper: [0.1, -1, 0.1], fore: [-0.25, -0.75, 0.6] },
    outfit: { hide: ["jalat", "veri"] },
    routine: muoriState.routine = new Routine([
      ...(muoriState.waking ? [station("door", { weight: 0, dwell: [20, 30] }), station("dig", { weight: 0, activity: "bend", dwell: [30, 30] })] : []),
      station("pot", { weight: 3, activity: "bend", dwell: muoriState.homecoming ? [600, 600] : [12, 22] }),
      station("table", { weight: 1.6, activity: "bend", dwell: [12, 22] }),
      station("rack", { activity: "present", dwell: [8, 14], aim: { x: MUORI_RACK.x, z: MUORI_RACK.z, y: groundHeight(MUORI_RACK.x, MUORI_RACK.z) + 1.2 } }),
    ], start),
    follow: walkerPresence(collision, "muori", "muori", free.x, free.z, 0.34, folkName("muori")),
  });
}

/** Pikkusisko katoksessa: `sisterState` tulee kampanjasta ja moottori vaihtaa leikkeet (engine/finalCamp.ts). */
export const sisterState = { here: true };
function populateMainCamp(scene: THREE.Scene, collision: CollisionWorld) {
  // Katoksen kulmapylväät ja paalu; seinävuotien läpi ei kuljeta. Mitat: assets-src/blender/paaleiri.py.
  const sin = Math.sin(PRISON.yaw), cos = Math.cos(PRISON.yaw);
  const inShed = (x: number, z: number) => ({ x: PRISON.x + cos * x + sin * z, z: PRISON.z - sin * x + cos * z });
  for (const [i, [x, z, radius]] of ([[1.32, 0.95, 0.12], [-1.32, 0.95, 0.12], [1.31, -1.15, 0.12], [-1.31, -1.15, 0.12], [0, -0.18, 0.14]] as const).entries()) {
    collision.add({ id: `prison:post${i}`, kind: "circle", ...inShed(x, z), radius, blocksMovement: true, blocksMelee: false });
  }
  for (const [id, x, z, halfX, halfZ] of [["side", -1.42, -0.12, 0.08, 0.95], ["back", -0.47, -1.22, 0.8, 0.08]] as const) {
    collision.add({ id: `prison:${id}`, kind: "box", ...inShed(x, z), yaw: PRISON.yaw, halfX, halfZ, blocksMovement: true, blocksMelee: false });
  }
  if (!sisterState.here) return;
  const at = campSisterAt();
  collision.add({ id: "folk:sisko", kind: "circle", x: at.x, z: at.z, radius: 0.35, blocksMovement: true, blocksMelee: false });
  return spawnVillager(scene, {
    id: "sisko", url: siskoUrl, character: "sisko", x: at.x, y: groundHeight(at.x, at.z) + SISTER_HIDE, z: at.z, yaw: at.yaw,
    ground: (x, z) => groundHeight(x, z) + SISTER_HIDE,   // istuu vuodan päällä: helma ei saa upota siihen
    clips: SISTER_BOUND_CLIPS,
  });
}
/** Siskon paikka katoksessa: polvillaan paalun edessä. Paalu on katoksen pisteessä z = −0,18 ja 0,556 m siskon takana. */
export function campSisterAt() {
  const m = SISTER_MOUNT;
  return {
    x: PRISON.x + Math.cos(PRISON.yaw) * m.x + Math.sin(PRISON.yaw) * m.z, z: PRISON.z - Math.sin(PRISON.yaw) * m.x + Math.cos(PRISON.yaw) * m.z,
    yaw: PRISON.yaw,
  };
}
/** Makuuvuodan paksuus katoksen maassa (m). */
const SISTER_HIDE = 0.025;
const SISTER_MOUNT = { x: 0, z: 0.376 } as const;
const SISTER_BOUND_CLIPS: ClipSet = { idle: "sidottu", walk: "kavely", walkSpeed: 0.7 };

/** Koivurannan esteet, joita mallien omat törmäykset eivät kata: kuivausorsi ja verkkotanko. */
function addLakeFarmColliders(collision: CollisionWorld) {
  for (const [id, r] of [["fish", FARM_FISH_RACK], ["net", FARM_NET]] as const) {
    collision.add({
      id: `farm:${id}`, kind: "box", x: r.x, z: r.z, yaw: r.yaw, halfX: r.half + 0.1, halfZ: 0.12, blocksMovement: true, blocksMelee: false,
      top: groundHeight(r.x, r.z) + r.height,
    });
  }
}

/**
 * Koivurannan väki: isäntä ja emäntä ovat matkaväen hahmoja kotiasuissa (ei kantamuksia, eri värit ja tukka),
 * ja lapset sepän pajan lapsen malleja kahdessa koossa. Isäntä kuivattaa kalaa, emäntä ruokkii siat.
 */
function populateLakeFarmLife(scene: THREE.Scene, collision: CollisionWorld, protos: Map<string, Proto>) {
  installFolkNav(collision, { minX: -17, maxX: 18, minZ: -13, maxZ: 15 });
  const jobs: Promise<void>[] = [];
  const spawn = (id: string, spots: Record<string, Place>, start: string, stations: Station[], def: Omit<VillagerDef, "id" | "x" | "y" | "z" | "yaw">, radius: number) => {
    const at = spots[start];
    const free = freeNear(collision, at.x, at.z);
    jobs.push(spawnVillager(scene, {
      ...def, id, x: free.x, y: groundHeight(free.x, free.z), z: free.z, yaw: at.yaw, ground: groundHeight,
      routine: new Routine(stations, start), follow: walkerPresence(collision, id, id, free.x, free.z, radius, folkName(id)),
    }));
  };
  const station = (spots: Record<string, Place>, key: string, extra: Partial<Station> = {}) => {
    const p = spots[key], free = freeNear(collision, p.x, p.z);
    return stationAt(key, free.x, free.z, p.yaw, extra);
  };
  const pick = (keys: readonly string[]) => keys[Math.floor(Math.random() * keys.length)];
  const relaxed: VillagerDef["armL"] = { upper: [0.14, -1, 0.04], fore: [0.1, -0.8, 0.45] };
  const folded: VillagerDef["armL"] = { upper: [0.1, -1, 0.1], fore: [-0.25, -0.75, 0.6] };

  const ground = groundHeight(FARM_FISH_RACK.x, FARM_FISH_RACK.z);
  const barAim = { ...farmLocal(FARM_FISH_RACK, 0.14, 0), y: ground + FARM_FISH_RACK.height - 0.12 };
  const netAim = { ...farmLocal(FARM_NET, 0.5, 0), y: groundHeight(FARM_NET.x, FARM_NET.z) + 1.25 };
  const drying = new FishDrying(scene, protos.get("kuivakala_nippu") ?? [], groundHeight);
  buildNet(scene, groundHeight);
  buildTrough(scene, groundHeight);
  spawn("rantaisanta", FARM_MASTER_SPOTS, pick(["fish", "fish", "net", "sauna", "pen"]), [
    station(FARM_MASTER_SPOTS, "fish", { weight: 3, activity: "bend", dwell: [5, 9], next: "hang", onLeave: "takeFish" }),
    station(FARM_MASTER_SPOTS, "hang", { weight: 0, activity: "present", aim: barAim, dwell: [2.2, 3], onLeave: "hangFish" }),
    station(FARM_MASTER_SPOTS, "net", { weight: 1.6, activity: "present", aim: netAim, dwell: [14, 24] }),
    station(FARM_MASTER_SPOTS, "sauna", { dwell: [10, 20] }),
    station(FARM_MASTER_SPOTS, "pen", { dwell: [10, 20] }),
  ], {
    url: matkamiesUrl, character: "matkamies", armL: relaxed, armR: relaxed, onEvent: (name, v) => drying.onEvent(name, v),
    outfit: {
      hide: ["kontti", "lakki", "jalat", "veri", "tukka_a", "tukka_c", "parta_a", "pussit"], ribbon: 3,
      colors: { V_Paita: "#bfb195", V_Paallys: "#7c95a3", V_Housut: "#a28e55", V_Kaareet: "#95938b", V_Hius: "#8c7a62", V_Iho: "#cfa386" },
    },
  }, 0.38);

  const jarAt = { x: FARM_MISTRESS_SPOTS.pot.x - 0.25, z: FARM_MISTRESS_SPOTS.pot.z - 0.75 };
  const feeding = new PigFeeding(scene, protos.get("ruukku") ?? [], { ...jarAt, y: groundHeight(jarAt.x, jarAt.z) });
  const mistress = FARM_MISTRESS_SPOTS;
  spawn("rantaemanta", mistress, pick(["pot", "pot", "table", "coop", "hides"]), [
    station(mistress, "pot", { weight: 2.6, activity: "bend", dwell: [7, 13], next: "feed", onLeave: "takeJar" }),
    station(mistress, "feed", { weight: 0, activity: "bend", dwell: [4, 6], next: "back" }),
    { ...station(mistress, "pot", { weight: 0, activity: "bend", dwell: [1.3, 1.6], onLeave: "dropJar" }), key: "back" },
    station(mistress, "table", { dwell: [12, 24] }),
    station(mistress, "coop", { activity: "bend", dwell: [5, 9] }),
    station(mistress, "hides", { activity: "present", dwell: [8, 14], aim: { x: FARM_HIDES.x + 0.5, z: FARM_HIDES.z, y: groundHeight(FARM_HIDES.x, FARM_HIDES.z) + 1.2 } }),
  ], {
    url: matkanainenUrl, character: "matkanainen", armL: folded, armR: folded, onEvent: (name, v) => feeding.onEvent(name, v),
    outfit: {
      hide: ["nyytti", "lakki", "jalat", "veri", "tukka_a", "tukka_b", "pussit", "korut"], ribbon: 2,
      colors: { V_Paita: "#ddd1ba", V_Paallys: "#c0705a", V_Kaareet: "#95938b", V_Hius: "#7a5f49", V_Iho: "#e0bba2" },
    },
  }, 0.35);

  const dogAt = FARM_DOG_SPOTS[Math.floor(Math.random() * FARM_DOG_SPOTS.length)];
  spawn("talonlapsi", FARM_CHILD_SPOTS, pick(["yard", "shore", "hens", "pigs"]), [
    petStation(collision, "talonlapsi", dogAt),
    station(FARM_CHILD_SPOTS, "shore", { dwell: [8, 16], activity: "bend", run: true }),
    station(FARM_CHILD_SPOTS, "hens", { dwell: [6, 10], activity: "bend" }),
    station(FARM_CHILD_SPOTS, "pigs", { dwell: [8, 14] }),
    station(FARM_CHILD_SPOTS, "yard", { dwell: [5, 9], run: true }),
  ], {
    url: smithfolkChildUrl, character: "lapsi", scale: 1.04,
    outfit: { colors: { Kyla_wool: [0.78, 0.93, 0.66], C_Wool: [2.2, 3.2, 2.4], C_Hair: [2.2, 1.8, 1.4] } },
  }, 0.3);
  spawn("talonlapsi_b", FARM_TODDLER_SPOTS, pick(["pigs", "pigs", "hens", "table", "fish"]), [
    station(FARM_TODDLER_SPOTS, "pigs", { weight: 2.5, dwell: [14, 26] }),
    station(FARM_TODDLER_SPOTS, "hens", { dwell: [8, 14], run: true }),
    station(FARM_TODDLER_SPOTS, "table", { dwell: [8, 14] }),
    station(FARM_TODDLER_SPOTS, "fish", { dwell: [8, 14] }),
  ], {
    url: smithfolkChildUrl, character: "lapsi", scale: 0.8, pace: 0.85,
    outfit: { colors: { Kyla_wool: [1.5, 0.72, 0.45], C_Wool: [5, 2.6, 1.5], C_Hair: [2.2, 3.6, 5.5] } },
  }, 0.26);

  jobs.push(spawnDog(scene, collision, dogAt, { style: "companion", spots: [...FARM_DOG_SPOTS] }, {
    leader: "rantaisanta", petter: { id: "talonlapsi", station: "dog" },
  }));
  for (const zone of FARM_PIGS) {
    const center = { x: (zone.x0 + zone.x1) / 2, z: (zone.z0 + zone.z1) / 2 };
    const inside = (x: number, z: number, pad = 0) => x > zone.x0 - pad && x < zone.x1 + pad && z > zone.z0 - pad && z < zone.z1 + pad;
    const pen: PigPen = {
      center, r: Math.min(2.6, Math.max(zone.x1 - zone.x0, zone.z1 - zone.z0) / 2),
      inside: (x, z) => inside(x, z),
      snoutOk: (x, z) => inside(x, z, 0.3) && !(Math.abs(x - FARM_TROUGH.x) < FARM_TROUGH.halfX + 0.05 && Math.abs(z - FARM_TROUGH.z) < FARM_TROUGH.halfZ),
    };
    jobs.push(spawnAnimal(scene, {
      url: pigUrl, id: zone.id, ...center, y: groundHeight(center.x, center.z), yaw: Math.random() * Math.PI * 2, scale: zone.scale,
      behavior: "pig", pen, ground: groundHeight,
    }));
  }
  FARM_HENS.forEach((hen, i) => {
    const id = i === 0 ? "kana" : `kana_${i + 1}`;
    jobs.push(spawnAnimal(scene, { url: henUrl, x: hen.x, y: groundHeight(hen.x, hen.z), z: hen.z, yaw: hen.yaw, behavior: "idle", clip: "olo" }));
    collision.add({ id: `folk:${id}`, kind: "circle", x: hen.x, z: hen.z, radius: 0.18, blocksMovement: true, blocksMelee: false });
    addTalkable({ id, x: hen.x, z: hen.z, name: folkName(id), animal: true });
  });
  const roost = COOP_ROOST.roof;
  const [rx, rz] = fromLocal({ ...FARM_COOP, hx: 0, front: 0, back: 0 }, roost.lx, roost.lz);
  jobs.push(spawnAnimal(scene, { url: fowlUrl, node: "kukko", x: rx, y: groundHeight(FARM_COOP.x, FARM_COOP.z) - 0.02 + roost.y, z: rz, yaw: FARM_COOP.yaw + 0.5 }));
  return Promise.all(jobs).then(() => undefined);
}

/** Savutesteille: tämän käynnin arvottu eläinten ja väen sijoittelu (`__world.yard`). */
export const yardDebug: {
  animals: YardAnimals | null;
  /** Kenen paikka arvottiin mistäkin ehdokkaasta, ja kaikki ehdokkaat (savutestit tarkistavat esteet). */
  people: Record<string, string>;
  spots: Record<string, { key: string; x: number; z: number }[]>;
} = { animals: null, people: {}, spots: {} };

/** Savutesteille: tämän käynnin arvottu tietäjän ja koiran paikka rannalla (`__world.lake`). */
export const lakeDebug: { people: Record<string, string>; spots: Record<string, { key: string; x: number; z: number }[]> } = { people: {}, spots: {} };

/**
 * Rantakohtauksen väki. Tietäjä seisoo käynnistä riippuen padan ääressä, mökin ovensuussa tai
 * laiturilla sauvaansa nojaten (omistaja 2026-11-22); koira on useimmiten hänen lähellään, muuten
 * tulen, oven, laiturin tyven tai kuivaustelineen luona.
 */
let homeBlockPyre = () => { /* asetetaan, kun törmäykset ovat valmiit */ };
const homeFires: ReturnType<typeof makeFire>[] = [];

/** Isän paikka pihassa kampanjan tilan mukaan (`homeState.father`). */
function buildHomeFather(scene: THREE.Scene) {
  const at = homeFatherPose();
  const group = (visible: boolean) => {
    const made = new THREE.Group();
    made.visible = visible;
    scene.add(made);
    return made;
  };
  if (homeState.father === "buried") { buildGrave(scene, at, groundHeight); return; }
  if (homeState.father !== "covered") {
    buildCloakStones(scene, at, groundHeight, true);
    if (homeState.father === "taken") buildCloakRags(scene, at, groundHeight);
    return;
  }
  const body = group(true);
  buildCoveredBody(body, at, groundHeight);
  buildCloakStones(body, at, groundHeight, false);
  if (!homeState.rite) return;
  const pyre = group(false), grave = group(false);
  buildPyre(pyre, at, groundHeight);
  buildCoveredBody(pyre, at, groundHeight, PYRE_TOP);
  buildGrave(grave, at, groundHeight);
  const spots = homeGatherAt(), bark = group(false), stones = group(false);
  buildBarkBundle(bark, spots.bark.x, spots.bark.z, groundHeight);
  buildStonePile(stones, spots.stones.x, spots.stones.z, groundHeight);
  const rite = {
    fire: 0,
    setStage(stage: "body" | "pyre" | "grave") {
      body.visible = stage === "body";
      pyre.visible = stage === "pyre";
      grave.visible = stage === "grave";
      if (stage === "pyre") { homeBlockPyre(); homeBlockPyre = () => { /* este on jo paikallaan */ }; }
    },
    showGather(on: boolean) { bark.visible = stones.visible = on; },
    takeGather(id: HomeGatherId) { if (id === "bark") bark.visible = false; else if (id === "stones") stones.visible = false; },
  };
  homeBurial = rite;
  // Liekit nousevat pihan puolelta halkojen raoista ja rovion päältä; valo on yksi.
  ([
    [-0.6, -0.8, 1.2, 0.05, 0], [-0.68, -0.2, 1.5, 0, 26], [-0.66, 0.35, 1.35, 0.05, 0], [-0.58, 0.85, 1.15, 0, 0],
    [0.05, -0.65, 1.5, 0.42, 0], [0, 0, 1.75, 0.38, 0], [0.05, 0.65, 1.55, 0.42, 0],
  ] as const).forEach(([u, v, scale, lift, light], i) => homeFires.push(makeFire(scene, {
    x: at.x + Math.cos(at.yaw) * u + Math.sin(at.yaw) * v, z: at.z - Math.sin(at.yaw) * u + Math.cos(at.yaw) * v,
    scale, w: 1.25, h: 1.05, lift, light, range: 20, embers: 26, pyre: true, smoke: i > 3,
    strength: () => rite.fire,
  })));
}

function populateLakeLife(scene: THREE.Scene, collision: CollisionWorld) {
  const facing = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);
  const solid = (id: string, x: number, z: number, radius: number) => {
    collision.add({ id: `folk:${id}`, kind: "circle", x, z, radius, blocksMovement: true, blocksMelee: false });
    // Pihan ja rannan väelle voi puhua (src/interact.ts).
    addTalkable({ id, x, z, name: folkName(id), ...(id.startsWith("kana") ? { animal: true } : {}) });
  };
  const jobs: Promise<void>[] = [];

  if (HOME) {
    const { x, z } = ruinSagePos();
    const { father } = homeState;
    // Hauta ja rovio ovat ruumista leveämmät; hajalleen jääneiden kivien yli kävellään.
    const block = (radius: number) => [0.3, 1.0, 1.7].forEach((k) => collision.add({
      id: `home:body${radius}/${k}`, kind: "circle", x: x + RUIN_BODY.x * k, z: z + RUIN_BODY.z * k, radius, blocksMovement: true, blocksMelee: false,
    }));
    if (father === "covered") block(0.36);
    else if (father === "buried") block(0.72);
    homeBlockPyre = () => block(0.72);
    for (const [id, spot] of Object.entries(homeClueSpots())) addTalkable({ id, x: spot.x, z: spot.z, name: id === "isa" && father !== "covered" ? t(`folk.isa.${father}`) : folkName(id) });
    return Promise.resolve();
  }
  if (RUIN) {
    // Tuhon jälkeen: tietäjä makaa kuolleena selällään, sauva putosi viereen; koiraa ei ole.
    const { x, z } = ruinSagePos();
    jobs.push(spawnVillager(scene, {
      url: villagersUrl, character: "tietaja", x, y: groundHeight(x, z), z, yaw: RUIN_SAGE.yaw, lying: true,
      armL: { upper: [1, -0.3, 0.1], fore: [0.9, -0.2, 0.55] }, armR: { upper: [0.4, -0.9, 0.15], fore: [-0.5, -0.5, 0.8] },
      prop: { name: "sauva", hand: "R", kind: "staff", grip: GRIP_MALE_R },
    }));
    for (const k of [0.45, 1.1, 1.65]) {
      collision.add({ id: `folk:tietaja-ruumis${k}`, kind: "circle", x: x + RUIN_BODY.x * k, z: z + RUIN_BODY.z * k, radius: 0.34, blocksMovement: true, blocksMelee: false });
    }
    return Promise.all(jobs).then(() => undefined);
  }

  const spot = (key: string, weight: number, [x, z]: [number, number], tx: number, tz: number): Spot => ({ key, weight, x, z, yaw: facing(x, z, tx, tz) });
  const listed = <S extends Spot>(who: string, spots: S[]) => { lakeDebug.spots[who] = spots.map(({ key, x, z }) => ({ key, x, z })); return spots; };
  const [doorX, doorZ] = fromLocal(CABIN, -0.4, 2.9);
  const jettyZ = JETTY_AT.z + 1.3;
  const sage = pickSpot(listed("sage", [
    spot("pot", 0.45, [FIRE.x + 1.45, FIRE.z + 0.45], FIRE.x, FIRE.z),
    spot("door", 0.3, [doorX, doorZ], FIRE.x, FIRE.z),
    // Laiturilla katse järvelle; sankari puhuu hänelle laiturin tyveltä.
    spot("jetty", 0.25, [JETTY_AT.x, jettyZ], JETTY_AT.x, jettyZ + 5),
  ]));
  lakeDebug.people.sage = sage.key;
  jobs.push(spawnVillager(scene, {
    id: "tietaja", url: villagersUrl, character: "tietaja", x: sage.x, y: groundHeight(sage.x, sage.z), z: sage.z, yaw: sage.yaw,
    armR: { upper: [0.2, -1, 0.3], fore: [0.05, -0.1, 1] },
    prop: { name: "sauva", hand: "R", kind: "staff", grip: GRIP_MALE_R },
  }));
  solid("tietaja", sage.x, sage.z, 0.4);

  // Koiran paikat; `near` = tietäjän paikka, jonka lähellä tämä on (silloin todennäköisempi).
  const dogSpotNear = new Map<string, string | null>();
  const dogSpot = (key: string, near: string | null, at: [number, number]) => {
    dogSpotNear.set(key, near);
    return { ...spot(key, 0.15 + (near === sage.key ? 0.4 : 0), at, sage.x, sage.z), near };
  };
  const dog = pickSpot(listed("dog", [
    dogSpot("fire", "pot", [FIRE.x - 1.15, FIRE.z - 1.2]),
    dogSpot("door", "door", fromLocal(CABIN, 0.6, 3.4)),
    dogSpot("jettyBase", "jetty", [JETTY_AT.x + 1.5, JETTY_AT.z - 1.4]),
    dogSpot("rack", null, [RACK_LAKE.x + 1.3, RACK_LAKE.z + 0.9]),
  ]));
  lakeDebug.people.dog = dog.key;
  // Koira makoilee ja kävelee välillä toiseen paikkaan; tietäjän lähellä oleva paikka on kahdesti listalla.
  installFolkNav(collision);
  const lakeDogSpots = lakeDebug.spots.dog.flatMap((p) => (dogSpotNear.get(p.key) === sage.key ? [p, p] : [p]));
  jobs.push(spawnDog(scene, collision, dog, { style: "loafer", spots: lakeDogSpots }));

  return Promise.all(jobs).then(() => undefined);
}

/** Savutesteille: markkinaväen aloituspaikat (`__world.market`). */
export const marketDebug: { people: Record<string, string>; waterMask: number } = { people: {}, waterMask: 0 };

type MarketDisplaySeller = "smith" | "housewife" | "maid" | "trader" | "forge";
const MARKET_DISPLAY_GOODS: Record<string, { seller: MarketDisplaySeller; item: StockItem }> = {
  rieska: { seller: "housewife", item: "barley_flatbread" },
  kuivakalat: { seller: "housewife", item: "dried_fish" },
  tuohikontti: { seller: "maid", item: "birch_bark_pack" },
  iso_tuohikontti: { seller: "maid", item: "large_birch_bark_pack" },
  nassakka: { seller: "trader", item: "salt_pouch" },
};
const marketDisplay: { object: THREE.Object3D; seller: MarketDisplaySeller; item: StockItem; position: number }[] = [];
let marketDisplayStock: Readonly<Record<MarketDisplaySeller, TradeStock>> = TRADE_GOODS;

export function setMarketDisplayStock(stock: typeof marketDisplayStock) {
  marketDisplayStock = stock;
  for (const { object, seller, item, position } of marketDisplay) {
    object.visible = (stock[seller][item] ?? 0) >= position;
  }
}

/**
 * Markkinaväki (marketLayout.ts): neljä myyjää kojuillaan, nuori urho ja satunnaiset ostajat, jotka kiertävät kojuja ja
 * näyttävät kädellä tavaroita (tinkiminen). Kaikki kulkevat asemalta toiselle reitinhaulla ja pysähtyvät
 * puhuteltaessa. Koira makaa savustustulella, kanat nokkivat jyviä ruokakojun vieressä.
 */
function populateMarketLife(scene: THREE.Scene, collision: CollisionWorld) {
  // Vartijat seisovat paikallaan; hahmot itse ovat taistelijamalleja (engine/marketGuards.ts).
  if (marketState.guards) for (const { id, x, z } of MARKET_GUARDS) {
    collision.add({ id: `folk:${id}`, kind: "circle", x, z, radius: 0.42, blocksMovement: true, blocksMelee: false });
    addTalkable({ id, x, z, name: folkName(id) });
  }
  installFolkNav(collision, { minX: -24, maxX: 24, minZ: -21, maxZ: 12 });
  const urls = { marketfolk: marketfolkUrl, marketfolk_f: marketfolkFUrl, characters: charactersUrl,
    kulkukauppias: kulkukauppiasUrl, matkamies: matkamiesUrl, matkanainen: matkanainenUrl } as const;
  const { guests } = marketState;
  const here: Record<string, boolean> = {
    urho: marketState.urho, salli_markkina: guests.apprentice, markkinakauppias: guests.peddlers > 0, markkinakauppias_b: guests.peddlers > 1,
    markkinamies: guests.man, markkinanainen: guests.woman,
  };
  // Kahdella kauppiaalla on aina eri asu.
  const outfit = (p: MarketPerson, offset: number) => {
    const id = p.character as TravellerId, count = travellerOutfitCount(id);
    return travellerOutfit(id, Math.floor(guests.lookSeed / (id === "kulkukauppias" ? 1 : id === "matkamies" ? 16 : 256)) % count + offset);
  };
  // Naisten kädet edessä rennosti yhdessä (kuten emännällä), urholla kädet lepoasennossa sivuilla.
  const woman: VillagerDef["armL"] = { upper: [0.1, -1, 0.1], fore: [-0.25, -0.75, 0.6] };
  const relaxed: VillagerDef["armL"] = { upper: [0.14, -1, 0.04], fore: [0.1, -0.8, 0.45] };
  const jobs: Promise<void>[] = [];
  marketDebug.people = {};
  for (const p of [...MARKET_PEOPLE, ...MARKET_GUEST_PEOPLE]) {
    if (here[p.id] === false) continue;
    const start = p.spots.find((s) => s.key === p.start) ?? p.spots[0];
    const stations = p.spots.map((s) => stationAt(s.key, s.x, s.z, s.yaw, {
      activity: s.activity, weight: s.weight, dwell: s.dwell, ...(s.aim ? { aim: s.aim } : {}),
    }));
    const follow = walkerPresence(collision, p.id, p.id, start.x, start.z, p.female ? 0.34 : 0.38, folkName(p.id));
    const arms = p.female ? { scale: 0.95, armL: woman, armR: woman } : p.id === "urho" || p.file === "matkamies" || p.file === "kulkukauppias" ? { armL: relaxed, armR: relaxed } : {};
    const guest = MARKET_GUEST_PEOPLE.includes(p);
    jobs.push(spawnVillager(scene, {
      id: p.id, url: urls[p.file], character: p.character, x: start.x, y: groundHeight(start.x, start.z), z: start.z, yaw: start.yaw,
      ...arms, ...(guest && { scale: 1, outfit: outfit(p, p.id.endsWith("_b") ? 1 : 0) }),
      routine: new Routine(stations, start.key), ground: groundHeight, follow,
    }));
    marketDebug.people[p.id] = start.key;
  }
  const solid = (id: string, x: number, z: number, radius: number) => {
    collision.add({ id: `folk:${id}`, kind: "circle", x, z, radius, blocksMovement: true, blocksMelee: false });
    addTalkable({ id, x, z, name: folkName(id), ...(id.startsWith("kana") ? { animal: true } : {}) });
  };
  // Koira makoilee tulella ja käy välillä aukiolla tai tulen toisella puolella.
  jobs.push(spawnDog(scene, collision, MARKET_DOG, {
    style: "loafer",
    spots: [MARKET_DOG, MARKET_DOG, { x: MARKET_FIRE.x + 2.3, z: MARKET_FIRE.z - 1.1 }, { x: MARKET_SQUARE.x + 1.2, z: MARKET_SQUARE.z - 0.6 }],
  }));
  MARKET_HENS.forEach((hen, i) => {
    jobs.push(spawnAnimal(scene, { url: henUrl, x: hen.x, y: groundHeight(hen.x, hen.z), z: hen.z, yaw: hen.yaw, behavior: "idle", clip: "olo" }));
    solid(i === 0 ? "kana" : `kana_${i + 1}`, hen.x, hen.z, 0.18);
  });
  const host = window as unknown as { __world?: object };
  Object.assign(host.__world ??= {}, { market: marketDebug });
  return Promise.all(jobs).then(() => undefined);
}

/** Lintujen laulun taso 0..1 kalmistolla: kuppikiven luona linnut ovat täysin hiljaa ja laulu palaa täyteen kauempana (ambience.ts).
 *  Muilla paikoilla ei ole tässä ohjattua lintuääntä (0). */
export function birdSongLevel(x: number, z: number): number {
  if (!CAIRN) return 0;
  return birdLevelAtDistance(Math.hypot(x - CUPSTONE.x, z - CUPSTONE.z));
}

/**
 * Kalmiston väki: Louhi seisoo karsikkomännyn vieressä ja katsoo kuppikiveä kohti, rauhassa ja liikkumatta.
 * Kuppikivelle voi puhua kummallakin kalmistolla (Ukon muistaminen, `CUPSTONE_DIALOGUE`).
 */
function populateCairnLife(scene: THREE.Scene, collision: CollisionWorld) {
  // Louhen kalmiston kivi on `kuppikivi`; toisen kalmiston `uhrikivi` ottaa myös tietäjän pyytämät uhrit.
  addTalkable({ id: cairnState.louhiHere ? "kuppikivi" : "uhrikivi", x: CUPSTONE.x, z: CUPSTONE.z, name: t("folk.kuppikivi") });
  if (cairnState.louhiBanished || !cairnState.louhiHere) return Promise.resolve();   // karkotettu tai toinen kalmisto
  const { x, z } = LOUHI_AT;
  const yaw = Math.atan2(CUPSTONE.x - x, CUPSTONE.z - z);
  // Louhi liikkuu taistelussa (engine/louhi.ts), joten este ja puhuteltava seuraavat häntä.
  const follow = walkerPresence(collision, "louhi", "louhi", x, z, 0.4, t("folk.louhi"));
  // Louhi soittaa omia Blender-leikkeitään (louhi_clips.py): noitarumpu vasemmassa, vasara oikeassa kädessä.
  return spawnVillager(scene, {
    id: "louhi", url: louhiUrl, character: "louhi", x, y: groundHeight(x, z), z, yaw,
    clips: LOUHI_CLIPS, ground: groundHeight, follow,
  });
}

/** Louhen GLB:n leikkeet. Rummun lyöntileikkeen osumahetki lähettää noitasäkeen (engine/louhi.ts). */
export const LOUHI_CLIPS = {
  idle: "seisoo", walk: "kavely", walkSpeed: 0.55, sing: "laulu", hit: "osuma", drum: "rumpu",
  manaStart: "levitys", mana: "manaus",
  events: { rumpu: ["strike", 0.52] },
} as const satisfies ClipSet;

/** Savutesteille: tietäjän rutiini (`__world.sage.routine`), jonka vaihetta voi jouduttaa, ja opetuksen tila. */
export const sageDebug: { routine: Routine | null; rite: (() => object) | null } = { routine: null, rite: null };

let rite: SageRite | null = null;
/** Laulun opetus käräjäkivillä (`engine/sageLesson.ts`); null muissa kohtauksissa ja ennen mallien latausta. */
export function sageRite(): SageRite | null { return rite; }

/** Opetuskiven pinnan korkeus pisteessä, säteellä mallista. Kiven ulkopuolella lähin tunnettu laki. */
function riteStoneSurface(protos: ReadonlyMap<string, Proto>): (x: number, z: number) => number {
  const s = RITE_STONE, base = groundHeight(s.x, s.z) - 0.02;
  const stone = new THREE.Group();
  for (const part of protos.get(s.model) ?? []) stone.add(new THREE.Mesh(part.geometry, part.material));
  stone.position.set(s.x, base, s.z);
  stone.rotation.y = s.yaw;
  stone.scale.setScalar(s.scale);
  stone.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  return (x, z) => {
    ray.set(new THREE.Vector3(x, base + 2, z), down);
    return ray.intersectObject(stone, true)[0]?.point.y ?? base + 0.42 * s.scale;
  };
}

/**
 * Tietäjä kotonaan: soittaa kanteletta penkillä tai laulaa kädet lanteilla käräjäkivien keskellä ja kävelee näiden
 * väliä. Kantele jää penkille mäen ajaksi. Aloituspaikka arvotaan joka käynnillä. Opetuksen kulku: `sageRite.ts`.
 */
function populateSageLife(scene: THREE.Scene, collision: CollisionWorld, protos: ReadonlyMap<string, Proto>) {
  installFolkNav(collision, { minX: -12, maxX: 15, minZ: -11, maxZ: 10 });
  const id = "runolaulaja";
  const start = Math.random() < 0.6 ? "play" : "sing";
  const stoneSurface = riteStoneSurface(protos);
  const routine = new Routine([
    stationAt("play", SAGE_PLAY.x, SAGE_PLAY.z, SAGE_PLAY.yaw, { activity: "play", hold: "listen", dwell: [40, 70] }),
    stationAt("sing", SAGE_SING.x, SAGE_SING.z, SAGE_SING.yaw, { activity: "singHips", dwell: [30, 50] }),
    ...riteStations(stoneSurface(RITE_BRONZE.x, RITE_BRONZE.z)),
  ], start);
  // Juuri saapunut pelaaja ehtii nähdä soiton tai laulun ennen kuin tietäjä lähtee.
  if (routine.phase.kind === "dwell") routine.phase.left = Math.max(20, routine.phase.left);
  sageDebug.routine = routine;
  const lesson = rite = new SageRite(scene, routine, () => folkBody(id), stoneSurface, softDot("rgba(255,255,255,0.6)", "rgba(255,255,255,0)"));
  sageDebug.rite = () => lesson.debug();
  const host = window as unknown as { __world?: object };
  Object.assign(host.__world ??= {}, { sage: sageDebug });
  const at = start === "play" ? SAGE_PLAY : SAGE_SING;
  return spawnVillager(scene, {
    id, url: runolaulajaUrl, character: "runolaulaja", x: at.x, y: groundHeight(at.x, at.z), z: at.z, yaw: at.yaw,
    routine, ground: groundHeight, slopeFeet: true, pace: 0.8, onEvent: (name) => lesson.event(name),
    seat: {
      back: SAGE_SEAT_FORWARD,
      clips: { rest: "istuu", listen: "kuuntelee", play: "soitto" },
      prop: { node: "kantele", mount: "mount_kantele", rest: { ...SAGE_KANTELE, y: groundHeight(SAGE_BENCH.x, SAGE_BENCH.z) + SAGE_SEAT_HEIGHT } },
    },
    follow: walkerPresence(collision, id, id, at.x, at.z, 0.38, t("folk.runolaulaja")),
  });
}

/** Musta maa kivien välissä: pehmeäreunaiset tummat läiskät, jotka seuraavat maastoa (ei kaksoiskuvaa, vaan yksi tekstuuri joka läikälle). */
function buildDarkSoil(scene: THREE.Scene) {
  for (const p of DARK_SOIL) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 128;
    const g = cv.getContext("2d")!;
    const rr = rand(Math.floor(p.seed * 977) + 13);
    for (let i = 0; i < 22; i++) {
      const a = rr() * Math.PI * 2, d = Math.sqrt(rr()) * 0.5 * 58, rad = 9 + rr() * 16;
      const cx = 64 + Math.cos(a) * d, cy = 64 + Math.sin(a) * d;
      const grd = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
      grd.addColorStop(0, "rgba(70,56,42,0.5)");
      grd.addColorStop(0.5, "rgba(70,56,42,0.34)");
      grd.addColorStop(1, "rgba(70,56,42,0)");
      g.fillStyle = grd;
      g.fillRect(0, 0, 128, 128);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const seg = 14, size = p.r * 2;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = p.x + pos.getX(i), z = p.z + pos.getZ(i);
      pos.setXYZ(i, x, groundHeight(x, z) + 0.035, z);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      map: tex, transparent: true, depthWrite: false, roughness: 1, metalness: 0,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    mesh.receiveShadow = true;
    mesh.renderOrder = 0;
    scene.add(mesh);
  }
}

/** Kaukainen tumma vesilintu (kuikka) järvellä: uiskentelee hitaasti, kaulaa kallistaen, ja sukeltaa välillä. Vain siluetti,
 *  piirretään ilman sumua (muuten se katoaisi) ja väri on sekoitettu sumuun. */
function buildLoon(scene: THREE.Scene, fog: THREE.Color) {
  const col = new THREE.Color(0x232c30).lerp(fog, 0.3);
  const mat = new THREE.MeshBasicMaterial({ color: col, fog: false });
  const bird = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 6), mat);
  body.scale.set(1.5, 0.55, 0.65);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.62, 6), mat);
  neck.position.set(0.62, 0.3, 0);
  neck.rotation.z = -0.28;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), mat);
  head.position.set(0.7, 0.62, 0);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.26, 4), mat);
  beak.position.set(0.88, 0.62, 0);
  beak.rotation.z = -Math.PI / 2;
  bird.add(body, neck, head, beak);
  bird.scale.setScalar(1.5);
  bird.frustumCulled = false;
  scene.add(bird);
  let t0 = 0;
  const home = { x: -12, z: 112 };
  return (dt: number) => {
    t0 += dt;
    const cycle = t0 % 70;                                  // 70 s kierros: 8 s sukellus
    const dive = cycle > 52 && cycle < 60;
    const k = Math.floor(t0 / 70);
    const bx = home.x + Math.sin(t0 * 0.021 + k * 1.7) * 30, bz = home.z + Math.cos(t0 * 0.017 + k) * 7;
    const vx = Math.cos(t0 * 0.021 + k * 1.7) * 30 * 0.021, vz = -Math.sin(t0 * 0.017 + k) * 7 * 0.017;
    bird.position.set(bx, WATER_LEVEL + 0.05 + Math.sin(t0 * 0.9) * 0.025, bz);
    bird.rotation.y = Math.atan2(-vz, vx);          // nokka (mallin +x) kulkusuuntaan
    bird.visible = !dive;
    neck.rotation.z = -0.28 + Math.sin(t0 * 0.35) * 0.12;
    head.position.y = 0.62 + Math.sin(t0 * 0.35) * 0.03;
  };
}

/** Rannan reunaan ja laiturin sivuille törmäykset: sankari voi kahlata matalassa mutta ei mene syvään veteen. */
function addLakeColliders(collision: CollisionWorld) {
  const cell = 0.9;
  const deep = (x: number, z: number) => terrainHeight(x, z) < WATER_LEVEL - 0.1;
  let id = 0;
  // Järvellä rantakaista on kiinteällä alueella, laajalla polkukohtaamisella koko kuljettavan alueen laatikossa.
  const box = LAKE ? { x0: -44, x1: 44, z0: -2, z1: 62 } : LAYOUT.bounds.reduce((b, p) => ({
    x0: Math.min(b.x0, p.x - 2), x1: Math.max(b.x1, p.x + 2), z0: Math.min(b.z0, p.z - 6), z1: Math.max(b.z1, p.z + 6),
  }), { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity });
  for (let x = box.x0; x <= box.x1; x += cell) {
    for (let z = box.z0; z <= box.z1; z += cell) {
      if (!deep(x, z)) continue;
      let edge = false;
      for (const ox of [-cell, 0, cell]) for (const oz of [-cell, 0, cell]) if ((ox || oz) && !deep(x + ox, z + oz)) edge = true;
      if (!edge) continue;
      // Laiturin kohta jätetään auki.
      if (LAKESIDE && Math.abs(x - JETTY_AT.x) < JETTY.half + 0.9 && z > JETTY_AT.z - 0.5 && z < JETTY_AT.z + JETTY.len + 1.0) continue;
      collision.add({ id: `shore:${id++}`, kind: "circle", x, z, radius: 0.7, blocksMovement: true, blocksMelee: false });
    }
  }
  if (!LAKESIDE) return id;
  // Laiturin reunat ja pää: kannelta ei pääse sivulle veteen.
  const zc = JETTY_AT.z + (0.3 + JETTY.len) / 2;
  for (const s of [-1, 1]) {
    collision.add({ id: `jetty:rail${s}`, kind: "box", x: JETTY_AT.x + s * 1.4, z: zc, yaw: 0, halfX: 0.5, halfZ: (JETTY.len - 0.3) / 2, blocksMovement: true, blocksMelee: false });
  }
  collision.add({ id: "jetty:end", kind: "box", x: JETTY_AT.x, z: JETTY_AT.z + JETTY.len + 0.5, yaw: 0, halfX: 1.4, halfZ: 0.5, blocksMovement: true, blocksMelee: false });
  return id;
}

interface SmithyVisuals { update(dt: number): void }

function prepareRawModel(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
  });
}

function registerSmithySceneItem(
  scene: THREE.Scene,
  sceneItems: Map<string, RuntimeSceneItem>,
  taken: ReadonlySet<string>,
  object: THREE.Object3D,
  def: { id: string; itemId: string; focusRadius: number },
) {
  const root = new THREE.Group();
  root.name = `scene-item:${def.id}`;
  scene.add(root);
  root.attach(object); // säilyttää mountin tai GLB-solmun maailmamuunnoksen
  if (taken.has(def.id)) { root.removeFromParent(); return; }
  root.userData.sceneItemId = def.id;
  root.updateMatrixWorld(true);
  const focusWorldPosition = new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3());
  sceneItems.set(def.id, {
    id: def.id, siteId: "smithy", itemId: def.itemId, quantity: 1,
    takeMode: "theft", ownerId: "seppa", root, focusWorldPosition, focusRadius: def.focusRadius,
  });
}

/** Säilyttää pajan GLB-puun, jotta mountit ja palkeiden morph targetit eivät huku prototyyppilitistykseen. */
function installSmithyVisuals(
  scene: THREE.Scene,
  smithyGltf: GLTF,
  charactersGltf: GLTF,
  sceneItems: Map<string, RuntimeSceneItem>,
  taken: ReadonlySet<string>,
  plan: SmithyLifePlan,
): SmithyVisuals {
  const root = smithyGltf.scene;
  root.name = "smithy-yard-model";
  root.position.set(SMITHY.x, groundHeight(SMITHY.x, SMITHY.z), SMITHY.z);
  root.rotation.y = SMITHY.yaw;
  prepareRawModel(root);
  // Aihiopöytä kuuluu pihalle, ei pajan sisärajalle. Sen erillinen household-pöytä
  // sijoitetaan samaan pisteeseen buildWorldissa.
  const blanksTable = root.getObjectByName("poyta_aihiot");
  if (blanksTable) {
    blanksTable.position.x = SMITHY_TABLE_LOCAL.x;
    blanksTable.position.z = SMITHY_TABLE_LOCAL.z;
  }
  scene.add(root);
  root.updateMatrixWorld(true);

  // Katto käyttää samaa seulahäivytystä kuin kameran eteen osuva lehvästö, mutta omilla
  // materiaaliklooneilla, jotta pajan muut tuohi- ja turvepinnat eivät katoa mukana.
  root.getObjectByName("paja_katto")?.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => m.clone());
    materials.forEach(addFoliageFade);
    mesh.material = Array.isArray(mesh.material) ? materials : materials[0];
  });

  root.getObjectByName("saarisuojat_myytavat")?.removeFromParent();

  const mountSpear = root.getObjectByName("mount_keihas_1");
  const spearSource = charactersGltf.scene.getObjectByName("spear");
  if (mountSpear && spearSource) {
    mountSpear.updateWorldMatrix(true, false);
    const spearRoot = new THREE.Group();
    spearRoot.matrix.copy(mountSpear.matrixWorld);
    spearRoot.matrix.decompose(spearRoot.position, spearRoot.quaternion, spearRoot.scale);
    const spear = spearSource.clone(true);
    prepareRawModel(spear);
    spearRoot.add(spear);
    scene.add(spearRoot);
    registerSmithySceneItem(scene, sceneItems, taken, spearRoot, { id: "smithy.spear", itemId: "spear", focusRadius: 0.48 });
  } else console.warn("Sepän keihään mount tai spear-malli puuttuu");

  // Kilvet ovat näytteitä kuten markkinoilla: ne ostetaan sepältä, ja myyty kilpi katoaa telineestä.
  SMITHY_SHIELDS_LOCAL.forEach(({ x, y, z }, i) => {
    const source = charactersGltf.scene.getObjectByName(i === 0 ? "shield_hero" : "shield_urho");
    if (!source) { console.warn("Sepän kilpimalli puuttuu"); return; }
    const shield = source.clone(true);
    prepareRawModel(shield);
    shield.position.set(x, y, z);
    root.add(shield);
    marketDisplay.push({ object: shield, seller: "forge", item: "round_shield", position: i + 1 });
  });
  setMarketDisplayStock(marketDisplayStock);

  // Monimateriaalinen `palkeet` latautuu ryhmäksi, jonka lapsiverkoilla vasta ovat morphit.
  // Kaikkien primitiivien pitää liikkua yhdessä, tai palkeet jäävät näennäisesti paikalleen.
  const bellowsMorphs: { influences: number[]; a: number; b: number }[] = [];
  root.getObjectByName("palkeet")?.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const influences = mesh.morphTargetInfluences;
    const dictionary = mesh.morphTargetDictionary;
    if (!mesh.isMesh || !influences || !dictionary) return;
    const a = dictionary.palje_a, b = dictionary.palje_b;
    if (a === undefined || b === undefined) return;
    influences.fill(0);
    bellowsMorphs.push({ influences, a, b });
  });
  const emberMaterials: THREE.MeshStandardMaterial[] = [];
  root.getObjectByName("ahjo_hiillos")?.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const standard = m as THREE.MeshStandardMaterial;
      if (standard.emissive) emberMaterials.push(standard);
    }
  });

  const forgeMount = root.getObjectByName("mount_ahjo") ?? root;
  const forgeLight = new THREE.PointLight(0xff6f2d, 2.4, 6, 1.6);
  forgeLight.castShadow = false;
  forgeMount.add(forgeLight);
  const forgeSparkMount = root.getObjectByName("mount_kipinat") ?? forgeMount;
  const forgeSparks = makeSmithySparks(forgeSparkMount, 0xff9a42, 40);
  const forgeSmoke = makeSmoke(forgeSparkMount, 10, 5.5, 0.05, 0.55, 0.08, [0.28, 0.25, 0.22]);
  const anvilMount = root.getObjectByName("mount_alasin") ?? root;
  const anvilSparks = makeSmithySparks(anvilMount, 0xffc066, 28);
  const quenchMount = root.getObjectByName("mount_karkaisu") ?? root;
  const steam = makeSmoke(quenchMount, 7, 2.4, 0.02, 0.32, 0.09, [0.72, 0.75, 0.76]);
  let time = 0, forgeEmit = 0, hammerCycle = -1;

  return {
    update(dt: number) {
      time += dt;
      const working = plan.setup === "work";
      const apprentice = working ? villagerWorkState("salli") : null;
      const smith = working ? villagerWorkState("seppa") : null;
      const bellows = apprentice?.action === "bellows" ? bellowsMotion(apprentice.time) : null;
      const hammer = smith?.action === "hammer" ? hammerMotion(smith.time) : null;
      for (const morph of bellowsMorphs) {
        morph.influences[morph.a] = bellows?.leftWeight ?? 0;
        morph.influences[morph.b] = bellows?.rightWeight ?? 0;
      }
      smithyDebug.motion = bellows && hammer ? {
        bellows: { ...bellows, gripError: apprentice!.bellowsGripError },
        hammer,
      } : null;
      const breath = 0.5 + 0.5 * Math.sin(time * (working ? Math.PI * 2 : 1.7));
      forgeLight.intensity = (working ? 2.3 : 1.65) + breath * 0.75 + Math.random() * 0.12;
      for (const material of emberMaterials) material.emissiveIntensity = (working ? 2.6 : 2.1) + breath * 1.25;
      forgeEmit -= dt;
      if (forgeEmit <= 0) {
        forgeSparks.emit(working ? 3 : 1, working ? 0.85 : 0.45);
        forgeEmit = working ? 0.24 : 0.62;
      }
      if (hammer?.impact && hammer.cycle !== hammerCycle) {
        hammerCycle = hammer.cycle;
        if (hammer.cycle > 0) anvilSparks.emit(8, 1.7);
      }
      forgeSparks.update(dt);
      anvilSparks.update(dt);
      forgeSmoke(dt);
      if (working) steam(dt);
    },
  };
}

/** Kloonaa mallin kiinnityspisteen maailmamuunnokseen (asetelineen kilvet ja kirveet). */
function mountClone(scene: THREE.Scene, mount: THREE.Object3D | undefined, source: THREE.Object3D | undefined, what: string) {
  if (!mount || !source) { console.warn("Markkinoiden kiinnityspiste tai malli puuttuu:", what); return; }
  mount.updateWorldMatrix(true, false);
  const holder = new THREE.Group();
  mount.matrixWorld.decompose(holder.position, holder.quaternion, holder.scale);
  const clone = source.clone(true);
  prepareRawModel(clone);
  holder.add(clone);
  scene.add(holder);
  return holder;
}

/**
 * Vesimaski laivan sisälle: vesipinta on yksi taso, joka näkyisi muuten vedessä olevan perän sisällä.
 * Rungon verteksit vesirajan alapuolelta antavat vesirajan muodon (puolileveys laivan kaistoittain), ja
 * maski piirtää vain syvyyden ennen vettä (`renderOrder` 0,5 < veden 1).
 */
function buildShipWaterMask(scene: THREE.Scene, hull: THREE.Object3D): number {
  const step = 0.3, half = new Map<number, number>();
  const v = new THREE.Vector3();
  hull.updateWorldMatrix(true, true);
  hull.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      if (v.y < WATER_LEVEL - 0.14 || v.y > WATER_LEVEL + 0.01) continue;
      const { u, s } = shipLocal(v.x, v.z);
      const k = Math.round(s / step);
      half.set(k, Math.max(half.get(k) ?? 0, Math.abs(u)));
    }
  });
  const keys = [...half.keys()].sort((a, b) => a - b);
  if (keys.length < 2) return 0;
  const y = WATER_LEVEL + 0.004;
  const pts: number[] = [];
  for (let i = 0; i < keys.length - 1; i++) {
    const s0 = keys[i] * step, s1 = keys[i + 1] * step;
    const w0 = Math.max(0, half.get(keys[i])! - 0.03), w1 = Math.max(0, half.get(keys[i + 1])! - 0.03);
    const a = shipPoint(w0, s0), b = shipPoint(-w0, s0), c = shipPoint(w1, s1), d = shipPoint(-w1, s1);
    pts.push(a.x, y, a.z, c.x, y, c.z, b.x, y, b.z, b.x, y, b.z, c.x, y, c.z, d.x, y, d.z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  const mask = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, transparent: true, side: THREE.DoubleSide }));
  mask.name = "ship-water-mask";
  mask.renderOrder = 0.5;
  scene.add(mask);
  return keys.length;
}

/**
 * Markkinoiden erikseen rakennettavat mallit: kauppalaiva kallistettuna vetouomaansa (laskettu masto, lasti,
 * telat ja airot), aseteline aseineen kiinnityspisteissä ja tuohikojun viltti (maavaatteen villakangas).
 */
function installMarketVisuals(
  scene: THREE.Scene, marketGltf: GLTF, boatGltf: GLTF, charactersGltf: GLTF, axesGltf: GLTF, protos: Map<string, Proto>,
) {
  const ship = new THREE.Group();
  ship.name = "market-ship";
  ship.position.set(SHIP.x, shipGround(0), SHIP.z);
  // Keula (+z paikallisesti) nousee ja perä laskee: kierto x-akselin ympäri ennen suuntausta.
  ship.rotation.set(-SHIP_PITCH, SHIP.yaw, 0, "YXZ");
  for (const name of ["laiva", "laiva_masto_laskettu", "laiva_lasti", "laiva_telat"]) {
    const node = boatGltf.scene.getObjectByName(name);
    if (!node) { console.warn("Laivan osa puuttuu:", name); continue; }
    const clone = node.clone(true);
    prepareRawModel(clone);
    ship.add(clone);
  }
  const oar = boatGltf.scene.getObjectByName("airo");
  if (oar) {
    // Kaksi airoa tuhtojen päällä (yläpinta 0,82 m) laskettua mastoa sivuten, lapa keulaan päin.
    for (const x of [-0.74, 0.72]) {
      const o = oar.clone(true);
      prepareRawModel(o);
      o.position.set(x, 0.855, -1.35);
      o.rotation.set(0, x < 0 ? 0.03 : -0.02, 0);
      ship.add(o);
    }
    // Kolmas airo maassa laivan länsipuolella, vetouoman kaltevuudessa.
    const g = oar.clone(true);
    prepareRawModel(g);
    const at = shipPoint(2.3, 2.3);
    g.position.set(at.x, groundHeight(at.x, at.z) + 0.035, at.z);
    g.rotation.set(-SHIP_PITCH, SHIP.yaw + 0.05, 0, "YXZ");
    scene.add(g);
  }
  scene.add(ship);
  ship.updateMatrixWorld(true);
  const hull = ship.getObjectByName("laiva");
  marketDebug.waterMask = hull ? buildShipWaterMask(scene, hull) : 0;

  const rack = marketGltf.scene.getObjectByName("aseteline")?.clone(true);
  if (rack) {
    rack.position.set(STALL_ARMS.x, groundHeight(STALL_ARMS.x, STALL_ARMS.z), STALL_ARMS.z);
    rack.rotation.set(0, STALL_ARMS.yaw, 0);
    prepareRawModel(rack);
    scene.add(rack);
    rack.updateMatrixWorld(true);
    const from = (gltf: GLTF, name: string) => gltf.scene.getObjectByName(name);
    for (const i of [1, 2]) {
      const shield = mountClone(scene, rack.getObjectByName(`mount_kilpi_${i}`), from(charactersGltf, i === 1 ? "shield_urho" : "shield_pohja"), `kilpi ${i}`);
      if (shield) marketDisplay.push({ object: shield, seller: "smith", item: "round_shield", position: i });
    }
    mountClone(scene, rack.getObjectByName("mount_kirves_1"), from(axesGltf, "kirves_parta"), "kirves 1");
    mountClone(scene, rack.getObjectByName("mount_kirves_2"), from(axesGltf, "kirves_karjala"), "kirves 2");
  } else console.warn("Aseteline puuttuu market.glb:stä");

  const displayed = new Map<string, number>();
  for (const good of MARKET_GOODS) {
    if (!Object.hasOwn(MARKET_DISPLAY_GOODS, good.model)) continue;
    const parts = protos.get(good.model);
    if (!parts?.length) { console.warn("Markkinatavaran malli puuttuu:", good.model); continue; }
    const object = new THREE.Group();
    object.position.set(good.x, groundHeight(good.x, good.z) + (good.lift ?? 0), good.z);
    object.rotation.y = good.yaw;
    object.scale.setScalar(good.scale ?? 1);
    for (const { geometry, material } of parts) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      object.add(mesh);
    }
    scene.add(object);
    const position = (displayed.get(good.model) ?? 0) + 1;
    displayed.set(good.model, position);
    marketDisplay.push({ object, ...MARKET_DISPLAY_GOODS[good.model], position });
  }
  setMarketDisplayStock(marketDisplayStock);

  // Tuohikojun viltti: maavaatteen villakangas tasolle, jonka reunoilla on pieniä ryppyjä. Sävy on hieman
  // tummempi, jottei se näytä samalta kankaalta kuin kauppamiehen maavaate.
  const wool = protos.get("maavaate")?.find((p) => p.material.name === "M_MK_Wool")?.material as THREE.MeshStandardMaterial | undefined;
  if (wool) {
    const geo = new THREE.PlaneGeometry(CRAFT_CLOTH.hx * 2, CRAFT_CLOTH.hz * 2, 18, 12);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i), lz = pos.getZ(i);
      const edge = Math.max(Math.abs(lx) / CRAFT_CLOTH.hx, Math.abs(lz) / CRAFT_CLOTH.hz);
      const p = localPoint(CRAFT_CLOTH, lx, lz);
      const ground = groundHeight(p.x, p.z) - groundHeight(CRAFT_CLOTH.x, CRAFT_CLOTH.z);
      pos.setY(i, ground + 0.012 + THREE.MathUtils.smoothstep(edge, 0.82, 1) * (noise2(lx * 4, lz * 4) - 0.35) * 0.03);
    }
    geo.computeVertexNormals();
    const mat = wool.clone();
    mat.color.multiply(new THREE.Color(0.95, 0.86, 0.8));
    mat.side = THREE.DoubleSide;
    const cloth = new THREE.Mesh(geo, mat);
    cloth.position.set(CRAFT_CLOTH.x, groundHeight(CRAFT_CLOTH.x, CRAFT_CLOTH.z), CRAFT_CLOTH.z);
    cloth.rotation.y = CRAFT_CLOTH.yaw;
    cloth.receiveShadow = true;
    scene.add(cloth);
  } else console.warn("Maavaatteen villakangas puuttuu");
}

export function buildWorld(scene: THREE.Scene, renderer: THREE.WebGLRenderer, environment: SummerEnvironment): World {
  const woundCover = AMBUSH || ARENA === "yard" || FARM ? new WoundCover() : undefined;
  if (ARENA === "dream") return buildDreamWorld(scene, renderer, environment);
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const light = summerLighting(environment, FOG_COLOR, RUIN ? 0.0125 : CAIRN || HUNT_LAND ? 0.0115 : 0.0105, RUIN);
  setBloodLight(light);
  scene.background = light.horizon;
  scene.fog = new THREE.FogExp2(light.hazeColor, light.density);
  const sky = buildSummerSky(scene, light);
  const envScene = new THREE.Scene();
  envScene.add(sky.clone());
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMap = pmrem.fromScene(envScene, 0, 1, 400).texture;
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight(light.ambientColor, light.groundColor, light.indirect));
  const sun = new THREE.DirectionalLight(light.sunColor, light.direct);
  sun.position.copy(light.sunPosition);
  sun.castShadow = light.castShadow;
  sun.shadow.mapSize.setScalar(light.shadow.mapSize);
  sun.shadow.radius = light.shadow.radius;
  sun.shadow.intensity = light.shadow.intensity;
  const sc = sun.shadow.camera;
  sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 110;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = light.shadow.normalBias;
  scene.add(sun);
  // Varjokamera seuraa pelaajaa (update), joten kohteen pitää olla kohtauksessa.
  scene.add(sun.target);
  const sunOffset = light.sunPosition;
  let texel = (sc.right - sc.left) / sun.shadow.mapSize.x;
  const lightF = sunOffset.clone().normalize().negate();
  const lightR = new THREE.Vector3().crossVectors(lightF, new THREE.Vector3(0, 1, 0)).normalize();
  const lightU = new THREE.Vector3().crossVectors(lightR, lightF);
  const snapped = new THREE.Vector3();
  /** Varjo pelaajan ympärille; siirto napsautetaan varjokartan tekseleihin, ettei reunoja värisytä. */
  const followShadow = (p: THREE.Vector3) => {
    const a = Math.round(p.dot(lightR) / texel) * texel, b = Math.round(p.dot(lightU) / texel) * texel, c = p.dot(lightF);
    snapped.copy(lightR).multiplyScalar(a).addScaledVector(lightU, b).addScaledVector(lightF, c);
    sun.target.position.copy(snapped);
    sun.position.copy(snapped).add(sunOffset);
  };
  let forest: Forest | null = null, scatter: ScatterField | null = null, props: Forest | null = null;
  let setGrass: ((level: QualityLevel) => void) | null = null;
  /** Laatuasetus: varjokartan koko ja heinän määrä. Vaihtuu myös kesken kohtauksen. */
  const applyQuality = () => {
    const { shadow, grass } = quality.values();
    const size = Math.min(shadow, light.shadow.mapSize);
    sun.castShadow = light.castShadow && size > 0;
    if (size > 0 && size !== sun.shadow.mapSize.x) {
      sun.shadow.mapSize.setScalar(size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      texel = (sc.right - sc.left) / size;
    }
    // Karkeampi kartta tarvitsee suuremman siirron, ettei pinta varjosta itseään raidoiksi.
    sun.shadow.normalBias = light.shadow.normalBias * Math.sqrt(light.shadow.mapSize / Math.max(1, size || light.shadow.mapSize));
    setGrass?.(quality.level());
    scatter?.setShare(grass);
  };
  applyQuality();
  quality.subscribe(applyQuality);
  let birds: BirdsView | null = null;
  let smithyVisuals: SmithyVisuals | null = null;
  const smithyPlan = SMITHY_SITE ? planSmithyLife() : null;

  const roofs = SITE.footprints.filter((building) => building !== RACK && building !== STY).map((building) => ({
    building,
    top: baseTerrainHeight(building.x, building.z)
      + (building === HOUSE || building === SMITH_HOUSE || building === FARM_HOUSE ? 5 : building === SMITHY || building === SHED || building === FARM_PIG_SHED ? 3 : 3.5),
  }));
  const sheltered = (x: number, z: number, y = -Infinity) => roofs.some(({ building, top }) => {
    if (y > top) return false;
    const [side, forward] = toLocal(building, x, z);
    return Math.abs(side) <= building.hx && forward <= building.front && forward >= -building.back;
  });
  rainPuddles = planSummerPuddles({
    paths: PATHS,
    yard: HAS_YARD || SMITHY_SITE,
    height: baseTerrainHeight,
    allowed: (x, z) => walkableDepth(LAYOUT, x, z) > 0 && !sheltered(x, z)
      && !SITE.circles.some((spot) => Math.hypot(x - spot.x, z - spot.z) < spot.r + 0.6)
      && (!HAS_WATER || baseTerrainHeight(x, z) > WATER_LEVEL + 0.25)
      && (!BOG_POOLS || bogPool(x, z) < 0.01),
  });
  const wetPuddles = environment.wetness > 0 ? rainPuddles : [];
  const rain = buildSummerRain(scene, environment, envMap, wetPuddles, sheltered, terrainHeight, light.sunGlint);
  const groundTex = buildGround(scene, maxAniso, rain.applyWetGround, environment);
  const water = HAS_WATER ? buildWater(scene, envMap, light) : null;
  if (LAKE && !environment.mist) buildFarShore(scene, light.hazeColor);
  // Laajalla polkukohtaamisella vastaranta on avaran veden puolella (+x tai −x).
  if (WIDE_LAND && !environment.mist) buildFarShore(scene, light.hazeColor, WIDE_LAND.waterDir * Math.PI / 2);
  const pools = BOG_POOLS ? buildBogPools(scene, envMap, light) : null;
  const loon = CAIRN && !environment.mist ? buildLoon(scene, light.hazeColor) : null;
  if (CAIRN) buildDarkSoil(scene);
  const protos = new Map<string, Proto>();
  const runtimeSceneItems = new Map<string, RuntimeSceneItem>();
  // Kampanja voi asettaa nämä ennen GLB-latauksen valmistumista; populate ei silloin luo juuria lainkaan.
  const takenSceneItemIds = new Set<string>();
  const removeSceneItem = (id: string) => {
    takenSceneItemIds.add(id);
    const item = runtimeSceneItems.get(id);
    if (!item) return false;
    item.root.removeFromParent();
    runtimeSceneItems.delete(id);
    return true;
  };
  const setTakenSceneItemIds = (ids: readonly string[]) => {
    for (const id of ids) removeSceneItem(id);
  };
  const fire = buildFire(scene);
  // Emännän keittotuli padan alla palaa osalla käynneistä (arvotaan kuten pihaväen paikat).
  const cookfire = ARENA === "yard" && Math.random() < YARD_COOKFIRE_CHANCE ? makeFire(scene, {
    out: () => yardState.raid === "attack" || yardState.raid === "lost",
    x: YARD_POT.x, z: YARD_POT.z, scale: 0.45, w: 1.9, h: 0.48, light: 3.2, range: 7, embers: 24, emberRing: 0.24, smoke: false,
    steamY: 0.48,
  }) : null;
  // Pääleirin kaksi muuta tulta. Kaikki kolme ovat Kourasen loitsujen lähteitä.
  const campFires = MAIN_CAMP ? CAMP_FIRES.slice(1).map((f) => makeFire(scene, {
    x: f.x, z: f.z, scale: f.scale, w: 1.5, h: f.id === "sage" ? 0.75 : 0.4, light: 4, range: 9, embers: 24, emberRing: f.id === "cook" ? 0.24 : 0,
    steamY: f.id === "cook" ? 0.48 : undefined, strength: () => campFireStrength[f.id],
  })) : [];
  const fireCore = FIRE_PIT?.r ?? COLLISION.fireCoreRadius;
  const collision = new CollisionWorld();
  if (!NO_FIRE) collision.add({
    id: "campfire", kind: "circle", x: FIRE.x, z: FIRE.z, radius: fireCore,
    blocksMovement: true, blocksMelee: true,
  });
  if (MAIN_CAMP) for (const f of CAMP_FIRES.slice(1)) {
    collision.add({ id: `campfire:${f.id}`, kind: "circle", x: f.x, z: f.z, radius: f.r, blocksMovement: true, blocksMelee: false, top: groundHeight(f.x, f.z) + 0.5 });
  }
  if (!RUIN && !NO_FIRE) collision.addHazard({
    // Rantakohtauksen keittotuli on pieni ja rauhallinen: kivikehän vierestä ei pala.
    id: "campfire", kind: "circle", x: FIRE.x, z: FIRE.z, radius: LAKE ? COLLISION.fireHazardRadius * 0.45 : Math.max(COLLISION.fireHazardRadius, fireCore + 0.35),
    get damagePerSecond() { return raidFireOut() ? 0 : COLLISION.fireDamagePerSecond; },
  });
  const buildingFootprints = SMITHY_SITE ? [SMITH_HOUSE, SMITH_STOREHOUSE] : SITE.footprints;
  buildingFootprints.forEach((f, i) => addFootprintCollider(collision, `building:${i}`, f));
  if (SMITHY_SITE) addSmithyColliders(collision);
  if (HAS_WATER) addLakeColliders(collision);
  if (BOG_POOLS) addBogPoolColliders(collision);
  if (MARKET) addMarketColliders(collision);
  if (FARM) addLakeFarmColliders(collision);

  // Talon savu nousee päädyn savuaukosta (pihapiiri) tai mökin kattoluukusta (ranta).
  let houseSmoke: ((dt: number) => void) | null = null;
  let houseSmokeGroup: THREE.Group | null = null;
  let farmFires: ReturnType<typeof makeFire>[] = [];
  /**
   * Maatilan palo ja sen savut. Maailma rakentuu jo moduulien latauksessa, mutta hyökkäyksen tila luetaan
   * kampanjasta vasta initScene3d:ssä: siksi nämä luodaan mallien latauduttua.
   */
  const buildFarmFires = () => {
    const { raid } = yardState;
    const smokeAt = (at: { x: number; z: number }) => {
      const group = new THREE.Group();
      group.position.set(at.x, groundHeight(at.x, at.z), at.z);
      scene.add(group);
      return group;
    };
    const smokes: ((dt: number) => void)[] = [];
    if (raid === "lost") {
      if (houseSmokeGroup) scene.remove(houseSmokeGroup);
      smokes.push(makeSmoke(smokeAt(HOUSE), 24, 11, 0.8, 3.4, 0.2, [0.3, 0.29, 0.28]));
    } else if (houseSmoke) smokes.push(houseSmoke);
    smokes.push(raid === "attack" ? makeSmoke(smokeAt(STOREHOUSE), 46, 11, 3.6, 5.2, 0.5, [0.1, 0.095, 0.09])
      : makeSmoke(smokeAt(STOREHOUSE), 14, 9, 0.8, 2.2, 0.13, [0.32, 0.31, 0.3]));
    houseSmoke = (dt) => { for (const smoke of smokes) smoke(dt); };
    // Hyökkäyksessä aitan katto on tulessa; samat liekit ovat Kourasen loitsun lähde.
    if (raid === "attack") farmFires = ([[-0.5, 1.5, 2.3, 1.15, 13], [0.8, 0.6, 1.7, 1.75, 4], [-1.0, 2.0, 1.5, 0.6, 3]] as const).map(([lx, lz, scale, lift, light]) => {
      const [x, z] = fromLocal(STOREHOUSE, lx, lz);
      return makeFire(scene, { x, z, scale, lift, w: 1.25, h: 1.1, light, range: 24, embers: 60 });
    });
  };
  if (LAKESIDE) {
    const [sx, sz] = RUIN ? fromLocal(CABIN, HOME ? -1.2 : 0.4, 0.3) : fromLocal(CABIN, -0.9, -0.44);
    const g = new THREE.Group();
    g.position.set(sx, groundHeight(sx, sz), sz);
    scene.add(g);
    // Tuhon jälkeen raunio kytee: hidas, tumma savupatsas hiiltyneiden hirsien keskeltä.
    houseSmoke = RUIN ? makeSmoke(g, 20, 11, 0.8, 3.2, 0.2, [0.3, 0.29, 0.28]) : makeSmoke(g, 12, 7, 3.5, 1.8, 0.09);
  } else if (FARM) {
    // Talon savuaukko päädyssä ja lämpiävä sauna.
    const smokes = ([[...fromLocal(FARM_HOUSE, 4.4, 0), 4.3, 2.6], [...fromLocal(FARM_SAUNA, -0.9, -0.44), 3.5, 1.8]] as const).map(([x, z, y, rise]) => {
      const g = new THREE.Group();
      g.position.set(x, groundHeight(x, z), z);
      scene.add(g);
      return makeSmoke(g, 13, 7.5, y, rise, 0.1);
    });
    houseSmoke = (dt) => { for (const smoke of smokes) smoke(dt); };
  } else if (HAS_YARD || SMITHY_SITE) {
    const house = SMITHY_SITE ? SMITH_HOUSE : HOUSE;
    const [sx, sz] = fromLocal(house, 5.0, 0);
    const g = new THREE.Group();
    g.position.set(sx, groundHeight(sx, sz), sz);
    scene.add(g);
    houseSmoke = makeSmoke(g, 16, 8, 4.5, 2.6, 0.1);
    houseSmokeGroup = g;
  }

  // Taistelijat käyttävät samoja hahmo- ja kirvesmalleja omilla materiaalisäädöillään.
  const load = (url: string) => url === charactersUrl || url === kirveetUrl ? loadGltfCopy(url) : loadGltf(url);
  const files = [forestLodUrl, bushesUrl, ...(ARENA === "yard" ? [forestUrl, homesteadUrl, householdUrl, yardUrl]
    : SMITHY_SITE ? [forestUrl, homesteadUrl, householdUrl, smithyUrl, charactersUrl]
    : CAIRN ? [forestUrl, cairnfieldUrl]
    : SAGE_HOME ? [forestUrl, sagehomeUrl]
    : MUORI ? [forestUrl, homesteadUrl, householdUrl, lakesideUrl, sagehomeUrl, muorinkotaUrl]
    : MAIN_CAMP ? [forestUrl, paaleiriUrl]
    : FARM ? [forestUrl, homesteadUrl, householdUrl, yardUrl, lakesideUrl, marketUrl, marketGoodsUrl]
    : ROTKO ? [forestUrl, rotkoUrl]
    : MARKET ? [forestUrl, homesteadUrl, householdUrl, marketUrl, marketGoodsUrl, largePackUrl, marketBoatUrl, charactersUrl, kirveetUrl]
    : LAKESIDE ? [forestUrl, homesteadUrl, householdUrl, lakesideUrl, ...(RUIN ? [lakeruinUrl] : []), ...(HOME ? [kotitaloUrl] : [])]
      : HAS_YARD ? [forestUrl, homesteadUrl]
      : WIDE_LAND?.terrain === "shore" ? [forestUrl, shoreUrl] : [forestUrl]), ...(FIRE_PIT ? [firesUrl] : [])];
  const ready = Promise.all(files.map(load)).then(async (gltfs) => {
    if (ARENA === "yard" && yardState.raid !== "peace") {
      const ruins = yardState.raid === "lost" ? [farmruinUrl, lakeruinUrl] : [farmruinUrl];
      gltfs.push(...await Promise.all(ruins.map(load)));
      buildFarmFires();
    }
    for (const gltf of gltfs) {
      for (const child of gltf.scene.children) {
        const parts: Proto = [];
        child.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (mesh.isMesh) parts.push({ geometry: mesh.geometry, material: mesh.material as THREE.Material });
        });
        if (parts.length) protos.set(child.name, parts);
      }
    }
    prepareMaterials(protos, maxAniso);
    if (woundCover) {
      for (const [name, parts] of protos) {
        if (!/^(grass_|fern_|heather_patch|lingon_patch|bilberry_patch)/.test(name)) continue;
        for (const part of parts) part.material = woundCover.material(part.material);
      }
    }
    if (FARM) protos.set("katos", withoutFirewood(protos.get("katos") ?? []));
    if (SMITHY_SITE) {
      const smithyGltf = gltfs[files.indexOf(smithyUrl)];
      const charactersGltf = gltfs[files.indexOf(charactersUrl)];
      if (!smithyGltf || !charactersGltf || !smithyPlan) throw new Error("Sepän pajan mallit tai kokoonpano puuttuvat");
      smithyVisuals = installSmithyVisuals(scene, smithyGltf, charactersGltf, runtimeSceneItems, takenSceneItemIds, smithyPlan);
    }
    if (MARKET) {
      const at = (url: string) => gltfs[files.indexOf(url)];
      installMarketVisuals(scene, at(marketUrl), at(marketBoatUrl), at(charactersUrl), at(kirveetUrl), protos);
    }
    const built = populate(scene, protos, collision, runtimeSceneItems, takenSceneItemIds);
    forest = built.forest;
    scatter = built.scatter;
    props = built.props;
    setGrass = built.setGrass;
    applyQuality();
    // Taustalintujen lataus voi valmistua maiseman jälkeen. Mallivirhe ei estä apajan käynnistymistä.
    if (HUNT_LAND) {
      void loadBirdGeometries().then((geometries) => {
        birds = createBirds(scene, built.treeSpots.filter((t) => !(t.type in BUSH_RADIUS)), (n) => protos.get(n), {
          ground: groundHeight,
          groundFree: (x, z) => walkableDepth(LAYOUT, x, z) > 1.5 && collision.depenetrateDisc(x, z, 0.3).hit === null,
        }, SPAWN, geometries);
      }).catch((err) => console.warn("Lintumallit eivät latautuneet:", err));
    }
    // Liitetään tilastot samaan `__world`-olioon, jossa on maailmamoottorin konsoli (engine/worldConsole.ts).
    const host = window as unknown as { __world?: object };
    Object.assign(host.__world ??= {}, { ...built.stats, collision: collision.stats() });
    // Getteri määritellään erikseen: Object.assign kopioisi vain sen hetkisen arvon.
    Object.defineProperty(host.__world, "forest", {
      configurable: true,
      get: () => ({ ...forest?.stats(), props: props?.stats(), cover: scatter?.stats() }),
    });
    Object.defineProperty(host.__world, "birds", { configurable: true, get: () => birds?.stats() });
    Object.assign(host.__world, { birdsShow: (on: boolean) => birds?.show(on) });
    // Savutesteihin: metsän lähisäteen säätö (vertailukuvat täysi/kaukopuu).
    Object.assign(host.__world, { forestNear: (r: number, band?: number) => forest?.setNear(r, band) });
    if (ARENA === "yard") return populateYardLife(scene, collision);
    if (SMITHY_SITE) return populateSmithyLife(scene, collision, smithyPlan!);
    if (CAIRN) return populateCairnLife(scene, collision);
    if (LAKESIDE) return populateLakeLife(scene, collision);
    if (MARKET) return populateMarketLife(scene, collision);
    if (SAGE_HOME) return populateSageLife(scene, collision, protos);
    if (FARM) return populateLakeFarmLife(scene, collision, protos);
    if (MUORI) return populateMuoriLife(scene, collision);
    if (MAIN_CAMP) return populateMainCamp(scene, collision);
  });
  ready.catch((e) => console.error("Maailman mallien lataus epäonnistui", e));

  return {
    campfireLight: fire.light,
    woundCover,
    environment,
    puddles: wetPuddles,
    envMap,
    ready,
    groundTex,
    proto: (name) => protos.get(name) ?? [],
    collision,
    sceneItems: () => [...runtimeSceneItems.values()],
    sceneItem: (id) => runtimeSceneItems.get(id),
    setTakenSceneItemIds,
    removeSceneItem,
    removeNpc: (npcId) => removeNpcFromScene(npcId, collision),
    setNpcState: (npcId, state) => setNpcStateInScene(scene, collision, npcId, state),
    songbirdDistance: (point) => birds?.songbirdDistance(point) ?? Infinity,
    clearCamera(pos) {
      if (ROTKO) { clearRotkoCamera(pos); return; }
      const r = Math.hypot(pos.x, pos.z);
      if (r > SITE.camMaxR) { pos.x *= SITE.camMaxR / r; pos.z *= SITE.camMaxR / r; }
    },
    update(_t, dt, camera, focus) {
      // Järven kaukainen vastaranta on yli 300 m päässä: kameran kantama pidennetään.
      const persp = camera as THREE.PerspectiveCamera;
      if (HAS_WATER && persp.far < 700) { persp.far = 700; persp.updateProjectionMatrix(); }
      // Taivaspallo kulkee kameran mukana: laajassa kohtauksessa sen kaukainen laita jäisi muuten
      // kameran kantaman (300 m) taakse ja taustaväri näkyisi puiden välistä.
      sky.position.copy(camera.position);
      fire.update(dt, camera);
      cookfire?.update(dt, camera);
      for (const farmFire of farmFires) farmFire.update(dt, camera);
      for (const homeFire of homeFires) homeFire.update(dt, camera);
      for (const campFire of campFires) campFire.update(dt, camera);
      // Työväki päivitetään ensin: palkeet ja kipinät lukevat saman ruudun hahmokelloa.
      updateFolk(dt, focus ?? null);
      rain.update(dt, camera);
      for (const chore of chores) chore.update(dt);
      rite?.update(dt);
      smithyVisuals?.update(dt);
      houseSmoke?.(dt);
      water?.update(dt);
      pools?.update(dt);
      loon?.(dt);
      if (focus) {
        if (sun.castShadow) followShadow(focus);
        forest?.update(focus);
        props?.update(focus);
        scatter?.update(focus);
        birds?.update(dt, camera, focus);
      }
    },
  };
}
