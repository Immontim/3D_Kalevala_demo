// Sankarin kaatuminen (omistaja 2026-12-25): kuka hänet löytää, missä hän herää ja mitä ryöstäjät vievät.
// Puhdas moduuli. Kokemus, taso, laulut ja kotitalon kätkö eivät muutu.
import type { SceneId } from "../app/route";
import {
  isFood, isMainHand, ITEMS, MAIN_HANDS, STOLEN_GEAR_MAX, tryAddItem,
  type CampaignState, type EquipmentItemId, type EquipmentSlot, type ItemId, type ItemStack, type SiteInstance, type WeaponQuickSlots,
} from "./campaign";
import { farmStands, settleFoughtRaid } from "./farmRaid";
import { revealSiteOnMap } from "./reveal";
import { MUORI_SITE_ID, sceneForMapSite } from "./sites";
import { WORLD_MINUTES_PER_DAY } from "./uiState";
import type { DefeatCause, Rescuer, WakeState, WakeStory } from "./wake";

/** Toipumisen kesto pelipäivinä. Poikkeus: muuten vain karttaliike kuluttaa aikaa. */
export const RECOVERY_DAYS = 3;
/** Kylläisyys herätessä on vähintään tämä, jotta ruokien menetys ei johda suoraan nälkäkierteeseen. */
export const WAKE_SATIETY = 60;

const BRONZE: ReadonlySet<ItemId> = new Set<ItemId>([
  "bronze_ring", "bronze_spiral_clasp", "broken_bronze_ring_half", "broken_bronze_ring_quarter",
]);
/** Tavaroissa kannetut aseet ja suojat, jotka ovat arvonnassa puettujen lisäksi. */
const CARRIED_GEAR: ReadonlySet<ItemId> = new Set<ItemId>([
  "iron_helmet", "ring_mail", "fine_ring_mail", "leather_gloves", "leather_gloves_black", "iron_greaves",
  "sword", "sky_iron_sword", "spear", "leaf_spear", "round_shield", "axe", "dagger",
]);
/** Puetut paikat arvonnassa. Kengät jätetään jalkaan, ja kädessä ollut kilpi viedään aina. */
const WORN_SLOTS: readonly EquipmentSlot[] = ["head", "torso", "hands", "legs", "mainHand"];

export interface RobberyResult { state: CampaignState; stolen: ItemStack[]; needle: boolean }

/**
 * Ryöstö: kaikki ruoat ja pronssi, kädessä ollut kilpi ja yksi arvottu ase tai suoja. `spareLast` säästää
 * viimeisen lähitaisteluaseen: talossa, josta ei saa Taaton neulaa, sankari ei saa jäädä aseettomaksi.
 */
export function robHero(state: CampaignState, roll: number, spareLast = false): RobberyResult {
  const { player } = state;
  const equipment = { ...player.equipment };
  let mainHandRune = player.mainHandRune;
  const stolen: ItemStack[] = [];
  if (equipment.offHand) {
    stolen.push({ itemId: equipment.offHand, quantity: 1, ...(player.offHandCondition !== undefined && { condition: player.offHandCondition }) });
    equipment.offHand = null;
  }
  let stacks = player.inventory.stacks.filter(({ itemId }) => !isFood(itemId) && !BRONZE.has(itemId)).map((stack) => ({ ...stack }));
  const spared = spareLast && !stacks.some(({ itemId }) => isMainHand(itemId)) ? "mainHand" : null;
  const pool: ({ slot: EquipmentSlot } | { stack: ItemStack })[] = [
    ...WORN_SLOTS.filter((slot) => slot !== spared && equipment[slot] && !ITEMS[equipment[slot]].heirloom).map((slot) => ({ slot })),
    ...stacks.filter(({ itemId }) => CARRIED_GEAR.has(itemId)).map((stack) => ({ stack })),
  ];
  const pick = pool[Math.min(pool.length - 1, Math.floor(roll * pool.length))];
  if (pick && "slot" in pick) {
    stolen.push({ itemId: equipment[pick.slot] as EquipmentItemId, quantity: 1, ...(pick.slot === "mainHand" && mainHandRune && { rune: mainHandRune }) });
    equipment[pick.slot] = null;
  } else if (pick) {
    stolen.push({ ...pick.stack, quantity: 1 });
    stacks = stacks.filter((stack) => stack !== pick.stack);
  }
  // Käteen paras mukana oleva ase; aseeton saa Taaton neulan. 3D ei tunne aseetonta sankaria.
  let needle = false;
  if (!equipment.mainHand) {
    const next = MAIN_HANDS.find((item) => stacks.some(({ itemId }) => itemId === item));
    mainHandRune = undefined;
    if (next) mainHandRune = stacks.splice(stacks.findIndex(({ itemId }) => itemId === next), 1)[0].rune;
    else needle = true;
    equipment.mainHand = next ?? "taatto_needle";
  }
  // Pikanäppäin ei saa osoittaa aseeseen, jota ei enää ole.
  const owned = (item: ItemId) => item === "bow" || equipment.mainHand === item || stacks.some(({ itemId }) => itemId === item);
  const weaponQuickSlots = player.weaponQuickSlots.map((item) => item && owned(item) ? item : null) as WeaponQuickSlots;
  if (!weaponQuickSlots.includes(equipment.mainHand)) weaponQuickSlots[Math.max(0, weaponQuickSlots.indexOf(null))] = equipment.mainHand;
  const next = { ...player, equipment, weaponQuickSlots, inventory: { ...player.inventory, stacks } };
  delete next.offHandCondition;
  if (mainHandRune) next.mainHandRune = mainHandRune;
  else delete next.mainHandRune;
  return {
    needle, stolen,
    state: {
      ...state, player: next,
      ...(stolen.length && { stolenGear: [...state.stolenGear ?? [], ...stolen].slice(-STOLEN_GEAR_MAX) }),
    },
  };
}

/** Ryöstäjät vievät tavarat, eläin ei. */
export const robs = (cause: DefeatCause) => cause !== "beast" && cause !== "viper";

/** Pääleirissä viedään vain ruoka ja pronssi: uusi yritys ei saa kaatua siihen, että varusteet jäivät leiriin. */
export function robPouch(state: CampaignState): RobberyResult {
  const { inventory } = state.player;
  const stacks = inventory.stacks.filter(({ itemId }) => !isFood(itemId) && !BRONZE.has(itemId));
  return { state: { ...state, player: { ...state.player, inventory: { ...inventory, stacks } } }, stolen: [], needle: false };
}

/** Ketkä voivat olla tuojia. Pelastuskohtauksesta selvinnyt matkalainen tuo aina itse. */
export function rescuers(state: CampaignState, cause: DefeatCause, companion: "trader" | "couple" | null = null): Rescuer[] {
  const { flags } = state.engine;
  const urho: Rescuer[] = flags["urho.swordGiven"] && !flags["urho.dead"] ? ["urho"] : [];
  const archer: Rescuer[] = flags["archer.healed"] && !flags["archer.dead"] ? ["archer"] : [];
  switch (cause) {
    case "path": return companion ? [companion] : ["merchant", "hunters", ...urho, ...archer];
    case "camp": return ["hunters", ...urho, ...archer];
    case "louhi": return ["hunters", ...archer];
    case "viper": return ["muori"];
    case "farm":
    case "final":
    case "beast": return ["hunters"];
  }
}

const storyOf = (cause: DefeatCause, rescuer: Rescuer) => `${cause}${rescuer[0].toUpperCase()}${rescuer.slice(1)}` as WakeStory;

/**
 * Heräämispaikka: muori, jos hänet on tavattu. Muuten lähin löydetty talo. Jos kumpaakaan ei ole, muori
 * (ensitapaaminen) tai vanhalla kartalla lähin talo, joka samalla paljastuu. Hyökkäyksen kohteeksi joutuneen
 * tai poltetun urhon talon tilalla on jousineidon talo.
 */
export function wakeSite(state: CampaignState): SiteInstance | null {
  const { world, engine } = state;
  const muori = world.siteInstances.find(({ id }) => id === MUORI_SITE_ID) ?? null;
  if (muori && engine.flags["muori.met"]) return muori;
  const farms = world.siteInstances.filter(({ kind }) => kind === "yard" || kind === "lakefarm")
    .sort((a, b) => Math.hypot(a.x - world.x, a.y - world.y) - Math.hypot(b.x - world.x, b.y - world.y));
  const nearest = farms.find(({ id }) => world.knownSiteIds.includes(id));
  if (nearest && !farmStands(state, nearest)) return farms.find(({ kind, archer }) => kind === "yard" && archer) ?? muori ?? null;
  return nearest ?? muori ?? farms[0] ?? null;
}

export interface Defeat {
  cause: DefeatCause;
  companion?: "trader" | "couple" | null;
  /** Arvat 0–1: viety varuste ja tuoja. */
  rolls: readonly [number, number];
}

/** Koko häviö yhtenä muutoksena: menetykset, siirto, aika, ruoka, liemi ja heräämisen tieto. null = ei paikkaa herätä. */
export function applyDefeat(before: CampaignState, defeat: Defeat): CampaignState | null {
  const state = settleFoughtRaid(before);
  const site = wakeSite(state);
  if (!site) return null;
  const { companion, rolls } = defeat;
  let { cause } = defeat;
  const robbed = robs(cause);
  const atMuori = site.id === MUORI_SITE_ID;
  const robbery = cause === "final" ? robPouch(state) : robbed ? robHero(state, rolls[0], !atMuori) : { state, stolen: [], needle: false };
  const { player } = robbery.state;
  // Kyyn purema on muorin oma kertomus: muualla sankarin toivat kylän miehet.
  if (cause === "viper" && !atMuori) cause = "beast";
  const candidates = rescuers(state, cause, companion);
  const rescuer = candidates[Math.min(candidates.length - 1, Math.floor(rolls[1] * candidates.length))];
  const hasBroth = player.inventory.stacks.some(({ itemId }) => itemId === "heart_broth");
  const withBroth = hasBroth || !atMuori ? null : tryAddItem(player.inventory, "heart_broth", 1);
  const wake: WakeState = {
    story: storyOf(cause, rescuer), siteId: site.id, lost: robbery.stolen.map(({ itemId }) => itemId),
    robbed, needle: robbery.needle, broth: withBroth !== null,
  };
  const next: CampaignState = {
    ...robbery.state, wake,
    world: { ...state.world, x: site.x, y: site.y, worldMinutes: state.world.worldMinutes + RECOVERY_DAYS * WORLD_MINUTES_PER_DAY },
    player: { ...player, satiety: Math.max(WAKE_SATIETY, player.satiety), inventory: withBroth ?? player.inventory },
  };
  return revealSiteOnMap(next, site.id) ?? next;
}

/** Heräämisen kohtaus paikan tunnisteesta. */
export function wakeScene(state: CampaignState): { scene: SceneId; site: string } | null {
  if (!state.wake) return null;
  const scene = sceneForMapSite(state.wake.siteId, state.world.siteInstances, state.engine.flags);
  return scene ? { scene, site: state.wake.siteId } : null;
}

export function withoutWake(state: CampaignState): CampaignState {
  if (!state.wake) return state;
  const next = { ...state };
  delete next.wake;
  return next;
}

/** Soturin `index` kantama viety varuste. Vanhin viety varuste tulee ensin vastaan. */
export function carriedStolenGear(state: CampaignState, index: number): ItemStack | null {
  return state.stolenGear?.[index] ?? null;
}

/** Takaisin saatu varuste poistuu ryöstäjien tavaroista. */
export function reclaimStolenGear(state: CampaignState, item: Pick<ItemStack, "itemId" | "condition" | "rune">): CampaignState {
  const list = state.stolenGear ?? [];
  const index = list.findIndex(({ itemId, condition, rune }) => itemId === item.itemId && condition === item.condition && rune === item.rune);
  if (index < 0) return state;
  const next = { ...state, stolenGear: list.filter((_, i) => i !== index) };
  if (!next.stolenGear.length) delete (next as CampaignState).stolenGear;
  return next;
}
