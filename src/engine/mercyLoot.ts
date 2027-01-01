import { ambushLoot, ambushWeaponKind, lootAfterFall } from "../ambush";
import type { CampGroup } from "../finalCamp";
import { t } from "../i18n";
import { ITEMS, tryTakeSceneItem, type ItemStack, type SceneItemDefinition, type TakeSceneItemResult } from "../map/campaign";
import { lootItemDefinitions } from "../map/lootItems";
import { ARENA } from "../world";
import type { DroppedProp } from "../fighter";
import type { Actor } from "./actor";
import { ambush, ambushState } from "./ambush";
import { pressedFoliage } from "./foliageFade";
import { showMsg } from "./hud";
import { openAmbushLoot, type CorpseLootInteraction } from "./loot";
import { raiderCamp } from "./raiderCamp";
import type { Pickable } from "./sceneItems";
import { currentWave, skirmish } from "./skirmish";
import { g } from "./state";
import { campaignStore } from "./store";

/** Maahan heitetty esine poistuu, kun se on kirjattu otetuksi, oli ottotapa mikä tahansa. */
interface PendingLoot extends Pickable {
  taken?(): boolean;
  prop?: DroppedProp;
}
const pending = new Map<string, PendingLoot>();
const campGroups = new WeakMap<Actor, CampGroup>();

export function markCampGroup(actor: Actor, group: CampGroup) {
  campGroups.set(actor, group);
}

export function clearMercyLoot() {
  pending.clear();
  cover.fill(null);
  for (const spot of pressedFoliage) spot.w = 0;
}

/** Varvut painuvat heitettyjen varusteiden alta ja nousevat, kun esine on poimittu. */
const cover: (DroppedProp | null)[] = pressedFoliage.map(() => null);
export function updateGearCover(dt: number) {
  const gear = new Set<DroppedProp>(g.prisoner?.fighter.thrownGear);
  for (const pick of pending.values()) if (pick.prop && !pick.taken?.()) gear.add(pick.prop);
  for (const prop of gear) {
    if (cover.includes(prop)) continue;
    const free = cover.findIndex((other, i) => !other && pressedFoliage[i].w === 0);
    if (free >= 0) cover[free] = prop;
  }
  pressedFoliage.forEach((spot, i) => {
    const prop = cover[i];
    if (prop && gear.has(prop)) {
      const { x, y, z } = prop.group.position;
      spot.set(x, y, z, Math.min(1, spot.w + dt * 2.5));
    } else {
      cover[i] = null;
      spot.w = Math.max(0, spot.w - dt * 2.5);
    }
  });
}
export function mercyPickables(): Pickable[] {
  for (const [key, pick] of pending) {
    if (!pick.taken?.()) continue;
    pick.prop?.collect();
    pending.delete(key);
  }
  return [...pending.values()];
}

function isTaken(item: SceneItemDefinition) {
  return campaignStore().get().world.sceneItems.takenInstanceIds.includes(item.instanceId);
}

/** Yksi antautuja ryhmää kohti myös uusintayrityksillä. Pääleirin porttivahdit
 * voivat puuttua palattaessa, joten yleinen saapumisjärjestys ei käy tunnisteeksi. */
function lootKey(actor: Actor) {
  const group = g.encounter === ambush ? `${ambushState.seed}:${ambushState.travel}`
    : g.encounter === skirmish ? currentWave() : campGroups.get(actor) ?? "group";
  return `mercy:${ARENA}:${group}`;
}

/** Valan jälkeen heitetyt varusteet odottavat maassa, ja kukin poimitaan erikseen katseella.
 * Ikkuna aukeaa vain täydellä repulla, koska tilaa ei voi muuten tehdä kesken aaltotaistelun. */
export function grantPrisonerLoot(actor: Actor) {
  if (!actor.mercy?.captured || actor.state === "dead") return;
  const key = lootKey(actor);
  const loot: ItemStack[] = [{ itemId: actor.mercy.weapon, quantity: 1 }];
  if (actor.shield && actor.shieldHp > 0) {
    loot.push({ itemId: "round_shield", quantity: 1, condition: actor.shieldHp / actor.shield.durability });
  }
  const items = lootItemDefinitions(key, loot);
  if (items.some(isTaken)) return;
  // Soturi juoksee pois: ilman heitettyä mallia esine jää siihen, missä hän polvistui.
  const knelt = actor.pos.clone();
  const interaction: CorpseLootInteraction = {
    corpseKey: key, corpseName: actor.name, loot,
    title: t("mercy.loot"), source: actor.name, hint: t("mercy.lootHint"),
    resolve() {},
  };
  for (const item of items) {
    const prop = actor.fighter.thrownGear.find(p => p.isShield === (item.itemId === "round_shield"));
    if (prop) prop.keep = true;
    const pos = prop?.group.position ?? knelt;
    const label = t(ITEMS[item.itemId].nameKey);
    pending.set(item.instanceId, {
      id: item.instanceId, label, radius: 0.6,
      get x() { return pos.x; }, get y() { return pos.y + 0.1; }, get z() { return pos.z; },
      room: () => true, fullText: "",
      taken: () => isTaken(item),
      prop,
      take() {
        let status!: TakeSceneItemResult["status"];
        const update = campaignStore().update(state => {
          const result = tryTakeSceneItem(state, item);
          status = result.status;
          return result.state;
        });
        if (status === "inventory-full") { openAmbushLoot(interaction); return true; }
        if (!update.ok) { showMsg(t("interact.saveFailed"), "", 1.6); return false; }
        showMsg(t("interact.taken", { item: label }), "", 1.6);
        return true;
      },
    });
  }
  showMsg(t("mercy.dropped"), items.map(item => t(ITEMS[item.itemId].nameKey)).join(" · "), 3);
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
  const interaction: CorpseLootInteraction = {
    corpseKey: key, corpseName: actor.name, loot: loot ? [loot] : null,
    resolve() { pending.delete(key); },
  };
  // Ruumis voi vielä kaatua, joten paikka luetaan hahmosta.
  const pos = actor.pos;
  pending.set(key, {
    id: key, label: actor.name, radius: 0.9,
    get x() { return pos.x; }, get y() { return pos.y + 0.4; }, get z() { return pos.z; },
    prompt: t("interact.searchCorpse", { name: actor.name }),
    room: () => true, fullText: "",
    take() {
      openAmbushLoot(interaction);
      if (!loot) interaction.resolve();
      return true;
    },
  });
}
