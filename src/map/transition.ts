// Kartan ja 3D-kohtausten välinen tyypitetty silta. Moduuli ei riipu DOM:sta tai Three.js:stä,
// joten siirtymän tasapaino ja rajatapaukset voidaan testata ilman 3D-maailman lataamista.
import { SCENE_IDS, SITE_PATTERN, type SceneId, type SceneKind } from "../app/route";
import { MAP_DIRS, type MapDir } from "../sceneLayout";
import { effectiveStats, withModifier, type Modifier, type Stats } from "../stats";
import { LONG_EFFECT_MOD_PREFIX, longEffectModifiers } from "./longEffects";
import type { Armour } from "../combat";
import type { CampaignState, Equipment } from "./campaign";
import { heroStats, tunedMaximum } from "../progression";

/** Inventaario ja 3D-taistelu lukevat saman suojan myös varusteille, joilla ei ole mallia. */
export function campaignArmour(equipment: Equipment): Armour {
  return {
    ringMail: equipment.torso === "ring_mail" || equipment.torso === "fine_ring_mail",
    fineMail: equipment.torso === "fine_ring_mail",
    greaves: equipment.legs === "iron_greaves",
    gloves: equipment.hands !== null,
  };
}

export interface SceneTransitionBalance {
  hungryBelow: number;
  /** Prosenttia sankarin omista enimmäisarvoista ennen siunauksia. */
  hungryPenalty: number;
  starvingAt: number;
  starvingPenalty: number;
}

/** Yksi keskitetty säätöpiste kartalta alkavan taistelun kylläisyysvaikutukselle. */
export const SCENE_TRANSITION_BALANCE: Readonly<SceneTransitionBalance> = {
  hungryBelow: 50,
  hungryPenalty: 20,
  starvingAt: 0,
  starvingPenalty: 40,
};

export interface MapToSceneTransition {
  schemaVersion: 1;
  scene: SceneId;
  kind: SceneKind;
  satiety: number;
  maxHpPenalty: number;
  maxStaminaPenalty: number;
}

/** Paluukanava on nyt tarkoituksella tyhjä. Rewards-rakenne varaa paikan tuleville ruuille. */
export interface SceneReward {
  itemId: string;
  quantity: number;
}

export interface SceneToMapTransition {
  schemaVersion: 1;
  scene: SceneId;
  rewards: SceneReward[];
  /** Polunsuun suunta, jos kohtauksesta poistuttiin polkua pitkin; kartta siirtää sankaria yhden ruudun. */
  exitDir?: MapDir;
  /** Tällä 3D-käynnillä uutena tunnetuksi tulleet karttapaikat. */
  revealedSiteIds?: string[];
  /** Tehtävälokissa valittu paikka. Kartta tarkistaa, että se on edelleen käytettävissä. */
  focusSiteId?: string;
}

export const SCENE_RETURN_STORAGE_KEY = "laulun-miekka.scene-return.v2";

export interface TransitionStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function satietyPenalty(
  satiety: number,
  kind: SceneKind,
  balance: Readonly<SceneTransitionBalance> = SCENE_TRANSITION_BALANCE,
): number {
  if (kind !== "battle") return 0;
  const level = hungerLevel(satiety, balance);
  if (level === "starving") return Math.max(0, balance.starvingPenalty);
  if (level === "hungry") return Math.max(0, balance.hungryPenalty);
  return 0;
}

function hungerLevel(satiety: number, balance: Readonly<SceneTransitionBalance>) {
  const safeSatiety = Number.isFinite(satiety) ? Math.max(0, Math.min(100, satiety)) : 100;
  if (safeSatiety <= balance.starvingAt) return "starving";
  if (safeSatiety < balance.hungryBelow) return "hungry";
  return "fed";
}

export function createMapToSceneTransition(
  scene: SceneId,
  kind: SceneKind,
  satiety: number,
  balance: Readonly<SceneTransitionBalance> = SCENE_TRANSITION_BALANCE,
): MapToSceneTransition {
  const safeSatiety = Number.isFinite(satiety) ? Math.max(0, Math.min(100, satiety)) : 100;
  const penalty = satietyPenalty(safeSatiety, kind, balance);
  return {
    schemaVersion: 1,
    scene,
    kind,
    satiety: safeSatiety,
    maxHpPenalty: penalty,
    maxStaminaPenalty: penalty,
  };
}

export function createSceneReturn(
  scene: SceneId,
  options: { exitDir?: MapDir | null; revealedSiteIds?: readonly string[]; focusSiteId?: string } = {},
): SceneToMapTransition {
  const { exitDir, revealedSiteIds, focusSiteId } = options;
  const result: SceneToMapTransition = { schemaVersion: 1, scene, rewards: [] };
  if (exitDir) result.exitDir = exitDir;
  if (revealedSiteIds?.length) result.revealedSiteIds = [...revealedSiteIds];
  if (focusSiteId && SITE_PATTERN.test(focusSiteId)) result.focusSiteId = focusSiteId;
  return result;
}

/** Tallentaa 3D:n paluukuorman sivunlatauksen yli. Tallennuksen esto ei estä kartalle palaamista. */
export function saveSceneReturn(payload: SceneToMapTransition, storage?: TransitionStorage): boolean {
  try {
    (storage ?? localStorage).setItem(SCENE_RETURN_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * Kuluttaa paluukuorman korkeintaan kerran. Myös rikkinäinen arvo poistetaan, jotta peli ei
 * jää yrittämään samaa vioittunutta siirtymää jokaisella kartan käynnistyksellä.
 */
export function consumeSceneReturn(storage?: TransitionStorage): SceneToMapTransition | null {
  try {
    const target = storage ?? localStorage;
    const raw = target.getItem(SCENE_RETURN_STORAGE_KEY);
    if (raw === null) return null;
    target.removeItem(SCENE_RETURN_STORAGE_KEY);
    return parseSceneReturn(raw);
  } catch {
    return null;
  }
}

export function parseSceneReturn(value: unknown): SceneToMapTransition | null {
  let data: unknown = value;
  if (typeof value === "string") {
    try { data = JSON.parse(value); } catch { return null; }
  }
  if (!isRecord(data) || data.schemaVersion !== 1 || !isSceneId(data.scene)
    || !Array.isArray(data.rewards)) return null;
  const rewards: SceneReward[] = [];
  for (const reward of data.rewards) {
    if (!isRecord(reward) || typeof reward.itemId !== "string" || reward.itemId.length < 1
      || !Number.isInteger(reward.quantity) || (reward.quantity as number) < 1) return null;
    rewards.push({ itemId: reward.itemId, quantity: reward.quantity as number });
  }
  const result: SceneToMapTransition = { schemaVersion: 1, scene: data.scene, rewards };
  // Tuntematon suunta pudotetaan, mutta muuta kuorta ei hylätä.
  if (typeof data.exitDir === "string" && (MAP_DIRS as readonly string[]).includes(data.exitDir)) {
    result.exitDir = data.exitDir as MapDir;
  }
  if (Array.isArray(data.revealedSiteIds)) {
    const ids = data.revealedSiteIds.slice(0, 2048).filter(
      (id): id is string => typeof id === "string" && id.length > 0 && id.length <= 80,
    );
    if (ids.length) result.revealedSiteIds = [...new Set(ids)];
  }
  if (typeof data.focusSiteId === "string" && SITE_PATTERN.test(data.focusSiteId)) {
    result.focusSiteId = data.focusSiteId;
  }
  return result;
}

interface TransitionActor {
  entry?: MapToSceneTransition;
  base: Stats;
  mods: Modifier[];
  stats: Stats;
  hp: number;
  stamina: number;
}

const HP_MOD = "map-transition:satiety-max-hp";
const STAMINA_MOD = "map-transition:satiety-max-stamina";
const CAMPAIGN_MOD_PREFIX = "campaign:";

export function campaignStatModifiers(state: Pick<CampaignState, "player" | "world">, base = { maxHp: 100, maxStamina: 100 }): Modifier[] {
  const level = hungerLevel(state.player.satiety, SCENE_TRANSITION_BALANCE);
  const powerScale = { fed: 1, hungry: 0.8, starving: 0.6 }[level];
  const hero = heroStats(state.player);
  return [
    // Säätövalikon 100/100 on vertailutaso. Myös kokeelliset muutokset säilyvät tasoa vaihtaessa.
    { id: "campaign:hp", stat: "maxHp", add: tunedMaximum(hero.hp, base.maxHp) - base.maxHp },
    { id: "campaign:stamina", stat: "maxStamina", add: tunedMaximum(hero.stamina, base.maxStamina) - base.maxStamina },
    { id: "campaign:regen", stat: "staminaRegen", mul: hero.regenMultiplier },
    { id: "campaign:weapon", stat: "damageDealt", mul: hero.weaponMultiplier },
    { id: `${CAMPAIGN_MOD_PREFIX}satiety-power`, stat: "power", mul: powerScale },
    ...longEffectModifiers(state),
  ];
}

/**
 * Lisää siirtymän pysyvät taistelumodifierit sankariin. Samat tunnisteet korvataan, joten kutsu
 * on idempotentti eikä rangaistus pinoudu restartissa tai varusteen vaihdossa.
 */
export function applyMapToSceneTransition(
  actor: TransitionActor,
  transition: MapToSceneTransition,
  now = 0,
): void {
  actor.entry = transition;
  actor.mods = actor.mods.filter((mod) => mod.id !== HP_MOD && mod.id !== STAMINA_MOD);
  const own = effectiveStats(actor.base, actor.mods.filter((mod) => !mod.id.startsWith(LONG_EFFECT_MOD_PREFIX)), now);
  if (transition.maxHpPenalty > 0) {
    actor.mods = withModifier(actor.mods, {
      id: HP_MOD,
      stat: "maxHp",
      add: Math.max(1, Math.round(own.maxHp * (100 - transition.maxHpPenalty) / 100)) - own.maxHp,
    });
  }
  if (transition.maxStaminaPenalty > 0) {
    actor.mods = withModifier(actor.mods, {
      id: STAMINA_MOD,
      stat: "maxStamina",
      add: Math.max(1, Math.round(own.maxStamina * (100 - transition.maxStaminaPenalty) / 100)) - own.maxStamina,
    });
  }
  actor.stats = effectiveStats(actor.base, actor.mods, now);
  actor.hp = Math.min(actor.hp, actor.stats.maxHp);
  actor.stamina = Math.min(actor.stamina, actor.stats.maxStamina);
}

/**
 * Päivittää myös kesken käynnin. Tason ja sitkeyden noustessa haavat ja käytetty kestävyys säilyvät.
 */
export function applyCampaignStatModifiers(actor: TransitionActor, state: Pick<CampaignState, "player" | "world">, now = 0): void {
  const previous = actor.stats;
  actor.mods = actor.mods.filter((mod) => !mod.id.startsWith(CAMPAIGN_MOD_PREFIX) && !mod.id.startsWith(LONG_EFFECT_MOD_PREFIX));
  actor.mods.push(...campaignStatModifiers(state, actor.base));
  if (actor.entry) applyMapToSceneTransition(actor, actor.entry, now);
  else actor.stats = effectiveStats(actor.base, actor.mods, now);
  if (actor.hp > 0) {
    actor.hp += Math.max(0, actor.stats.maxHp - previous.maxHp);
    actor.stamina += Math.max(0, actor.stats.maxStamina - previous.maxStamina);
  }
  actor.hp = Math.min(actor.hp, actor.stats.maxHp);
  actor.stamina = Math.min(actor.stamina, actor.stats.maxStamina);
}

let activeTransition: MapToSceneTransition | null = null;

/** Asetetaan kerran ennen ensimmäistä spawnHero-kutsua; sama siirtymä koskee myös restarteja. */
export function configureMapToSceneTransition(transition: MapToSceneTransition | null): void {
  activeTransition = transition;
}

export function applyActiveMapTransition(actor: TransitionActor, now = 0): void {
  if (activeTransition) applyMapToSceneTransition(actor, activeTransition, now);
}

/** Tukee yhden julkaisun ajan myös v1-tallennuksen hunger-kenttää suoraa URL-käynnistystä varten. */
export function campaignSatiety(player: { satiety?: unknown; hunger?: unknown }): number {
  if (typeof player.satiety === "number" && Number.isFinite(player.satiety)) {
    return Math.max(0, Math.min(100, player.satiety));
  }
  if (typeof player.hunger === "number" && Number.isFinite(player.hunger)) {
    return Math.max(0, Math.min(100, 100 - player.hunger));
  }
  return 100;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Sama lista kuin reitillä (SCENE_IDS), jotta uusi kohtaus (esim. väijytys) ei pudota paluukuormaa. */
function isSceneId(value: unknown): value is SceneId {
  return typeof value === "string" && (SCENE_IDS as readonly string[]).includes(value);
}
