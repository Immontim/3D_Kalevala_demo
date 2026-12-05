// Emäntien vihjeleiri: sama nuotioaukio kuin loppuleirillä, mutta vain kaksi soturia tai tyhjä leiri.
// Voitto ja noitakalun otto tallennetaan erikseen: nostamatta jäänyt juoniesine odottaa paluuta.
import * as THREE from "three";
import type { CampaignState } from "../map/campaign";
import { markRaiderCampDefeated, markRaiderCampVisited, raiderCampOccupied } from "../map/storySites";
import { t } from "../i18n";
import { groundHeight, raiderCampState } from "../world";
import type { Actor } from "./actor";
import { $ } from "./dom";
import { addEnemy } from "./enemies";
import type { Encounter } from "./encounter";
import { showMsg } from "./hud";
import { openAmbushLoot } from "./loot";
import type { Pickable } from "./sceneItems";
import { g } from "./state";
import { campaignStore } from "./store";
import { scene, world } from "./view";

const CAMP_IDS = ["raider-first", "raider-second"];
const WARRIOR_SPOTS = [{ x: 1.2, z: 1.2 }, { x: 6.7, z: 0.9 }];
const DEATH_RETURN_DELAY = 3.5;
let siteId = "";
let lootCorpse: Actor | null = null;
let lootBundle: THREE.Group | null = null;
let deathReturn: { at: number; go: () => void } | null = null;
let pendingVictory = false;
let pendingVisit = false;
let retryAt = 0;

/** Ennen maailman ensimmäistä piirtoa; tavallinen clearing jatkaa vanhana loppuleirinä. */
export function configureRaiderCamp(site: string | null, state: CampaignState) {
  siteId = site ?? "";
  raiderCampState.active = CAMP_IDS.includes(siteId)
    && state.world.siteInstances.some((instance) => instance.id === siteId && instance.kind === "raiderCamp");
  raiderCampState.defeated = state.engine.flags["raiders.defeated"] === true;
  // Alkuperäinen miehitys säilyy voiton jälkeen, jotta vain oikeaan leiriin jää haettavaa saalista.
  raiderCampState.occupied = raiderCampOccupied(state, siteId);
}

function corpseKey() { return `raider-charm:${campaignStore().get().world.worldSeed}`; }
function charmTaken() {
  return campaignStore().get().world.sceneItems.takenInstanceIds.includes(`${corpseKey()}:loot`);
}

function clearBundle() {
  if (!lootBundle) return;
  lootBundle.removeFromParent();
  lootBundle.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach((material) => material.dispose());
  });
  lootBundle = null;
}

/** Paluukäynnillä ruumis on jo korjattu pois, mutta soturin tavaranyytti on säilynyt. */
function createBundle() {
  if (!raiderCampState.occupied || charmTaken()) return;
  const spot = world.collision.depenetrateDisc(WARRIOR_SPOTS[1].x, WARRIOR_SPOTS[1].z, 0.4);
  const group = new THREE.Group();
  const cloth = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 0), new THREE.MeshStandardMaterial({ color: 0x69543b, roughness: 0.95 }));
  cloth.scale.set(1, 0.65, 0.8);
  cloth.position.y = 0.23;
  cloth.castShadow = true;
  group.add(cloth);
  const cord = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 5, 12), new THREE.MeshStandardMaterial({ color: 0x332c23, roughness: 1 }));
  cord.rotation.x = Math.PI / 2;
  cord.position.y = 0.41;
  group.add(cord);
  group.position.set(spot.x, groundHeight(spot.x, spot.z), spot.z);
  group.name = "raider-corpse-bundle";
  scene.add(group);
  lootBundle = group;
}

/** Voitto tallennetaan ennen rauhoittumista tai saaliin avaamista. Epäonnistunutta tallennusta uusitaan. */
function saveVictory() {
  const update = campaignStore().update(markRaiderCampDefeated);
  if (!update.ok) {
    pendingVictory = true;
    retryAt = g.realTime + 2;
    showMsg(t("raiderCamp.saveFailed"), t("interact.saveFailed"), 2);
    return;
  }
  pendingVictory = false;
  raiderCampState.defeated = true;
  showMsg(t("raiderCamp.cleared"), t("raiderCamp.clearedSub"), 4);
}

/** Sama ruumiin tutkiminen ja inventaarion tilan vapauttaminen kuin satunnaisväijytyksissä. */
export function raiderCampPickables(): Pickable[] {
  if (!raiderCampState.active || !raiderCampState.occupied || !raiderCampState.defeated || charmTaken()) return [];
  const target = lootCorpse?.pos ?? lootBundle?.position;
  if (!target) return [];
  const name = lootCorpse?.name ?? t("raiderCamp.bundle");
  return [{
    id: corpseKey(), x: target.x, y: target.y + 0.4, z: target.z, radius: 0.9,
    label: name,
    prompt: t("interact.searchCorpse", { name }),
    room: () => true,
    fullText: "",
    take() {
      openAmbushLoot({
        corpseKey: corpseKey(), corpseName: name,
        persistent: true,
        loot: { itemId: "pohja_charm", quantity: 1 },
        resolve: clearBundle,
      });
      return true;
    },
  }];
}

export const raiderCamp: Encounter = {
  keepCorpses: true,
  get peaceful() { return !raiderCampState.occupied || raiderCampState.defeated; },
  start() {
    clearBundle();
    lootCorpse = null;
    deathReturn = null;
    pendingVictory = false;
    $("wave").textContent = "";
    const visit = campaignStore().update((state) => markRaiderCampVisited(state, siteId));
    pendingVisit = !visit.ok;
    retryAt = g.realTime + 2;
    if (!raiderCampState.occupied) {
      showMsg(t("raiderCamp.title"), t("raiderCamp.empty"), 5);
      return;
    }
    if (raiderCampState.defeated) {
      createBundle();
      showMsg(t("raiderCamp.searched"), charmTaken() ? "" : t("raiderCamp.searchedSub"), 4);
      return;
    }
    WARRIOR_SPOTS.forEach((spot, index) => {
      const position = world.collision.depenetrateDisc(spot.x, spot.z, 0.6);
      const actor = addEnemy({
        name: t(index === 0 ? "enemy.pohjaShield" : "enemy.pohjaSpear"),
        look: { character: "pohja", loadout: index === 0 ? "sword_shield" : "spear", helmet: true },
        level: 0, aiLevel: 0,
      }, new THREE.Vector3(position.x, groundHeight(position.x, position.z), position.z));
      actor.yaw = Math.atan2(g.player.pos.x - position.x, g.player.pos.z - position.z);
      if (index === 1) lootCorpse = actor;
    });
    showMsg(t("raiderCamp.title"), t("raiderCamp.occupied"), 4);
  },
  update() {
    if (deathReturn && g.realTime >= deathReturn.at) {
      const go = deathReturn.go;
      deathReturn = null;
      go();
    }
    if (g.realTime < retryAt) return;
    if (pendingVisit) {
      pendingVisit = !campaignStore().update((state) => markRaiderCampVisited(state, siteId)).ok;
      retryAt = g.realTime + 2;
    }
    if (pendingVictory) saveVictory();
  },
  onEnemyDown() {
    if (g.enemies.length > 0) {
      showMsg(t("wave.enemyDown"), t("wave.remaining", { count: g.enemies.length }), 1.4);
      return;
    }
    saveVictory();
  },
  onPlayerDeath(goToMap) {
    deathReturn = { at: g.realTime + DEATH_RETURN_DELAY, go: goToMap };
    showMsg(t("raiderCamp.deathTitle"), t("raiderCamp.deathSub"), 9999);
    return true;
  },
  deathPending() { return deathReturn !== null; },
};
