// Emäntien vihjeleiri: sama nuotioaukio kuin loppuleirillä, mutta vain kaksi soturia tai tyhjä leiri.
// Voitto ja noitakalun otto tallennetaan erikseen: nostamatta jäänyt juoniesine odottaa paluuta.
// Toisella soturilla on satunnaisväijytyksen saalis, joka katoaa poistuttaessa. Loppuun käydyn leirin
// poistaa kartta (`removeFinishedRaiderCamps`). Tyhjässä leirissä sammuneen nuotion voi tutkia.
import * as THREE from "three";
import type { CampaignState } from "../map/campaign";
import { ambushLoot, ambushWeaponKind, lootAfterFall, seededRandom } from "../ambush";
import { withPohjaGloves } from "../enemyRoster";
import type { FighterLook } from "../fighter";
import { addTalkable, removeTalkable } from "../interact";
import {
  markRaiderCampDefeated, markRaiderCampVisited, raiderCampGiven, raiderCampOccupied, raiderCharmKey, raiderCharmTaken,
} from "../map/storySites";
import { t } from "../i18n";
import { FIRE, groundHeight, raiderCampState } from "../world";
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

const WARRIOR_SPOTS = [{ x: 1.2, z: 1.2 }, { x: 6.7, z: 0.9 }];
const WARRIOR_LOOKS: FighterLook[] = [
  { character: "pohja", loadout: "sword_shield", helmet: true },
  { character: "pohja", loadout: "spear", helmet: true },
];
/** Noitakalu on keihäsmiehellä, satunnaissaalis kilpimiehellä. */
const CHARM_WARRIOR = 1;
const FIRE_ID = "leirinuotio";
let siteId = "";
let lootCorpse: Actor | null = null;
/** Kilpimies; null, kun hänet on jo tutkittu tai hän ei ole kentällä. */
let sideCorpse: Actor | null = null;
/** Noitakalun jo luovuttanut keihäsmies antaa teloitettuna tavallisen ruumissaaliin. */
let surrenderedSpear: Actor | null = null;
let lootBundle: THREE.Group | null = null;
let pendingVictory = false;
let pendingVisit = false;
let retryAt = 0;

/** Ennen maailman ensimmäistä piirtoa; tavallinen clearing jatkaa vanhana loppuleirinä. */
export function configureRaiderCamp(site: string | null, state: CampaignState) {
  siteId = site ?? "";
  // Lippu eikä karttainstanssi: selaimen paluu jo poistuneeseen leiriin ei saa avata loppuleirin taistelua.
  raiderCampState.active = raiderCampGiven(state, siteId);
  raiderCampState.defeated = state.engine.flags["raiders.defeated"] === true;
  // Alkuperäinen miehitys säilyy voiton jälkeen, jotta vain oikeaan leiriin jää haettavaa saalista.
  raiderCampState.occupied = raiderCampOccupied(state, siteId);
}

function corpseKey() { return raiderCharmKey(campaignStore().get().world.worldSeed); }
function charmTaken() { return raiderCharmTaken(campaignStore().get()); }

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

/** Myös antautunut keihäsmies luovuttaa noitakalun. Nyytti pysyy leirissä, vaikka mies poistuu. */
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

/** Siemenestä, joten uusi yritys ei arvo saalista uudelleen. */
function sideCorpsePickables(actor: Actor | null, index: number): Pickable[] {
  if (actor?.state !== "dead") return [];
  const seed = campaignStore().get().world.worldSeed;
  const key = index === 0 ? `raider-corpse:${seed}` : `raider-corpse:${seed}:spear`;
  const resolve = () => {
    if (sideCorpse === actor) sideCorpse = null;
    if (surrenderedSpear === actor) surrenderedSpear = null;
  };
  return [{
    id: key, x: actor.pos.x, y: actor.pos.y + 0.4, z: actor.pos.z, radius: 0.9,
    label: actor.name,
    prompt: t("interact.searchCorpse", { name: actor.name }),
    room: () => true,
    fullText: "",
    take() {
      const look = actor.fighter.look;
      const loot = lootAfterFall(ambushLoot(seed, index, ambushWeaponKind(look), look.loadout === "sword_shield", look), !!actor.shield);
      openAmbushLoot({ corpseKey: key, corpseName: actor.name, loot, resolve });
      // Tyhjä ruumis on tutkittu yhdellä käyttökerralla, kuten väijytyksessä.
      if (!loot) resolve();
      return true;
    },
  }];
}

/** Sama ruumiin tutkiminen ja inventaarion tilan vapauttaminen kuin satunnaisväijytyksissä. */
export function raiderCampPickables(): Pickable[] {
  if (!raiderCampState.active || !raiderCampState.occupied || !raiderCampState.defeated) return [];
  return [...sideCorpsePickables(sideCorpse, 0), ...sideCorpsePickables(surrenderedSpear, 1), ...charmPickables()];
}

function charmPickables(): Pickable[] {
  if (charmTaken()) return [];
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
  cast: () => raiderCampState.occupied && !raiderCampState.defeated ? WARRIOR_LOOKS : [],
  keepCorpses: true,
  get peaceful() { return !raiderCampState.occupied || raiderCampState.defeated; },
  start() {
    clearBundle();
    lootCorpse = null;
    sideCorpse = null;
    surrenderedSpear = null;
    pendingVictory = false;
    $("wave").textContent = "";
    const visit = campaignStore().update((state) => markRaiderCampVisited(state, siteId));
    pendingVisit = !visit.ok;
    retryAt = g.realTime + 2;
    removeTalkable(FIRE_ID);
    if (!raiderCampState.occupied) {
      addTalkable({ id: FIRE_ID, name: t("folk.leirinuotio"), x: FIRE.x, z: FIRE.z });
      showMsg(t("raiderCamp.title"), t("raiderCamp.empty"), 5);
      return;
    }
    if (raiderCampState.defeated) {
      createBundle();
      showMsg(t("raiderCamp.searched"), charmTaken() ? "" : t("raiderCamp.searchedSub"), 4);
      return;
    }
    // Hansikkaat vaikuttavat myös saaliiseen, joten varustus säilyy yrityksestä toiseen.
    const gearRoll = seededRandom(campaignStore().get().world.worldSeed);
    WARRIOR_SPOTS.forEach((spot, index) => {
      const position = world.collision.depenetrateDisc(spot.x, spot.z, 0.6);
      const actor = addEnemy({
        name: t(index === 0 ? "enemy.pohjaShield" : "enemy.pohjaSpear"),
        look: withPohjaGloves(WARRIOR_LOOKS[index], gearRoll),
        level: 0, rank: index === CHARM_WARRIOR ? 3 : 2, story: true,
      }, new THREE.Vector3(position.x, groundHeight(position.x, position.z), position.z));
      actor.yaw = Math.atan2(g.player.pos.x - position.x, g.player.pos.z - position.z);
      if (index === CHARM_WARRIOR) lootCorpse = actor;
      else sideCorpse = actor;
    });
    showMsg(t("raiderCamp.title"), t("raiderCamp.occupied"), 4);
  },
  update() {
    if (g.realTime < retryAt) return;
    if (pendingVisit) {
      pendingVisit = !campaignStore().update((state) => markRaiderCampVisited(state, siteId)).ok;
      retryAt = g.realTime + 2;
    }
    if (pendingVictory) saveVictory();
  },
  onEnemyDown(enemy) {
    if (enemy === lootCorpse && enemy.mercy && enemy.state !== "dead") {
      surrenderedSpear = enemy;
      lootCorpse = null;
      createBundle();
    }
    if (g.enemies.length > 0) {
      showMsg(t("wave.enemyDown"), t("wave.remaining", { count: g.enemies.length }), 1.4);
      return;
    }
    saveVictory();
  },
};
