import { ambushLoot, ambushWeaponKind, lootAfterFall } from "../ambush";
import type { CampGroup } from "../finalCamp";
import { t } from "../i18n";
import { ITEMS, tryTakeSceneItem, type ItemStack } from "../map/campaign";
import { lootItemDefinitions } from "../map/lootItems";
import { ARENA } from "../world";
import type { Actor } from "./actor";
import { ambush, ambushState } from "./ambush";
import { showMsg } from "./hud";
import { openAmbushLoot, type CorpseLootInteraction } from "./loot";
import { raiderCamp } from "./raiderCamp";
import type { Pickable } from "./sceneItems";
import { currentWave, skirmish } from "./skirmish";
import { g } from "./state";
import { campaignStore } from "./store";

const pending = new Map<string, Pickable>();
const campGroups = new WeakMap<Actor, CampGroup>();

export function markCampGroup(actor: Actor, group: CampGroup) {
  campGroups.set(actor, group);
}

export function clearMercyLoot() { pending.clear(); }
export function mercyPickables() { return [...pending.values()]; }

/** Yksi antautuja ryhmää kohti myös uusintayrityksillä. Pääleirin porttivahdit
 * voivat puuttua palattaessa, joten yleinen saapumisjärjestys ei käy tunnisteeksi. */
function lootKey(actor: Actor) {
  const group = g.encounter === ambush ? `${ambushState.seed}:${ambushState.travel}`
    : g.encounter === skirmish ? currentWave() : campGroups.get(actor) ?? "group";
  return `mercy:${ARENA}:${group}`;
}

function offer(actor: Actor, key: string, loot: ItemStack[] | null, alive: boolean) {
  const label = alive ? t("mercy.loot") : actor.name;
  const interaction: CorpseLootInteraction = {
    corpseKey: key, corpseName: actor.name, loot,
    ...(alive && { title: label, source: actor.name, hint: t("mercy.lootHint") }),
    resolve() { pending.delete(key); },
  };
  // Varusteet jäävät paikalle, vaikka vapautettu soturi juoksee pois. Ruumis voi vielä kaatua.
  const pos = alive ? actor.pos.clone() : actor.pos;
  pending.set(key, {
    id: key, label, radius: 0.9,
    get x() { return pos.x; }, get y() { return pos.y + 0.4; }, get z() { return pos.z; },
    ...(!alive && { prompt: t("interact.searchCorpse", { name: actor.name }) }),
    room: () => true, fullText: "",
    take() {
      openAmbushLoot(interaction);
      if (!loot) interaction.resolve();
      return true;
    },
  });
  if (alive) openAmbushLoot(interaction);
}

/** Valan jälkeen varusteet siirtyvät suoraan reppuun. Vain mahtumatta tai
 * tallentumatta jääneet esineet avataan samaan saalisikkunaan kuin ruumiit. */
export function grantPrisonerLoot(actor: Actor) {
  if (!actor.mercy?.captured || actor.state === "dead") return;
  const key = lootKey(actor);
  const loot: ItemStack[] = [{ itemId: actor.mercy.weapon, quantity: 1 }];
  if (actor.shield && actor.shieldHp > 0) {
    loot.push({ itemId: "round_shield", quantity: 1, condition: actor.shieldHp / actor.shield.durability });
  }
  const items = lootItemDefinitions(key, loot);
  const taken = campaignStore().get().world.sceneItems.takenInstanceIds;
  if (items.some(item => taken.includes(item.instanceId))) return;
  const result = campaignStore().update(state =>
    items.reduce((next, item) => tryTakeSceneItem(next, item).state, state));
  if (items.every(item => result.state.world.sceneItems.takenInstanceIds.includes(item.instanceId))) {
    showMsg(t("mercy.loot"), loot.map(item => t(ITEMS[item.itemId].nameKey)).join(" · "));
  } else {
    offer(actor, key, loot, true);
  }
}

/** Väijytyksen ja vihjeleirin ruumiit tutkitaan kohtausten omilla säännöillä. */
export function registerExecutionLoot(actor: Actor) {
  if (!actor.mercy || actor.mercy.captured || g.encounter === ambush || g.encounter === raiderCamp) return;
  const key = lootKey(actor);
  const world = campaignStore().get().world;
  if (world.sceneItems.takenInstanceIds.includes(`${key}:loot:0`)) return;
  const look = actor.fighter.look;
  const seed = [...key].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, world.worldSeed);
  const loot = lootAfterFall(ambushLoot(seed, 0, ambushWeaponKind(look), look.loadout === "sword_shield", look), !!actor.shield);
  offer(actor, key, loot ? [loot] : null, false);
}
