// Väijytys polulla: 1–3 Pohjan soturia hyökkää kerralla (ei aaltoja). Kaatuneet jäävät maahan koko
// kohtauksen ajaksi. Pako polunsuusta (exit.ts); kuolema vie ruoat ja palauttaa kartalle viiveellä.
// Joukko, tulopaikat ja säännöt ovat puhtaassa moduulissa src/ambush.ts.
import * as THREE from "three";
import {
  ambushExitDir,
  ambushLoot,
  lootAfterFall,
  ambushRoster,
  ambushSpawns,
  ambushWeaponKind,
  warriorNameKey,
} from "../ambush";
import { isWideAmbushTerrain, parseAmbushSite, type AmbushVariant } from "../ambushTerrain";
import { WIDE_LURK_RADIUS, wideLand } from "../ambushWide";
import { withoutFood } from "../map/campaign";
import type { MapDir, SceneExit } from "../sceneLayout";
import { t } from "../i18n";
import { groundHeight } from "../world";
import type { Actor } from "./actor";
import { $ } from "./dom";
import { addEnemy } from "./enemies";
import type { Encounter } from "./encounter";
import { showMsg } from "./hud";
import type { Pickable } from "./sceneItems";
import { g } from "./state";
import { configureCouple, coupleActive, coupleCanThank, coupleWarriorSpots, setCoupleWarriorWake, startCouple, updateCouple } from "./couple";
import { campaignStore } from "./store";
import { world } from "./view";

/** Kuoleman jälkeinen viive ennen paluuta kartalle (reaaliaikaa, s); sama kuin metsästyksessä. */
const DEATH_RETURN_DELAY = 3.5;

/** Tämän käynnin väijytys: siemen ja kartan kulkusuunta väijytyksen paikkatunnisteesta. */
export const ambushState: { seed: number; travel: MapDir; cleared: boolean; variant: AmbushVariant } = {
  seed: 1, travel: "n", cleared: false, variant: { terrain: "forest", side: "r" },
};

/** Asettaa väijytyksen reitin site-parametrista; puuttuva tai tuntematon arpoo siemenen (suora avaus valikosta). */
export function configureAmbush(site: string | null) {
  const parsed = parseAmbushSite(site);
  ambushState.seed = parsed?.seed ?? Math.floor(Math.random() * 4294967296);
  ambushState.travel = parsed?.travel ?? "n";
  ambushState.variant = { terrain: parsed?.terrain ?? "forest", side: parsed?.side ?? "r" };
  ambushState.cleared = false;
  configureCouple(site);
}

/**
 * Matkalaisparin soturit odottavat polun etupäässä, kunnes pari huomaa sankarin (couple.ts herättää).
 * `lurk` on heräämissäde: lähes nolla pitää soturit paikoillaan, mutta osuma herättää heidät silti.
 */
const COUPLE_HOLD = 0.01;

setCoupleWarriorWake(() => {
  for (const enemy of g.enemies) if (enemy.ai) enemy.ai.lurk = 0;
});

/** Polunsuun karttasuunta: taaksepäin palaa lähtöruutuun, eteenpäin jää kohderuutuun. */
export function ambushExitMapDir(exit: SceneExit): MapDir | null {
  return ambushExitDir(exit.id, ambushState.travel);
}

let deathReturn: { at: number; go: () => void } | null = null;

type RolledAmbushLoot = ReturnType<typeof ambushLoot>;

interface AmbushCorpse {
  actor: Actor;
  spawnIndex: number;
  loot: RolledAmbushLoot;
  fallen: boolean;
  resolved: boolean;
}

/** Modaali saa ruumiskohtaisen, jo spawnissa arvotun saaliin. `resolve` poistaa ruumiin kohdistuksesta. */
export interface AmbushCorpseLootInteraction {
  corpseKey: string;
  corpseName: string;
  spawnIndex: number;
  loot: RolledAmbushLoot;
  resolve(): void;
}

let corpses = new Map<Actor, AmbushCorpse>();
let openCorpseLoot: (interaction: AmbushCorpseLootInteraction) => void = () => {};

/** Kytkee ruumiin käyttöeleen saalisikkunaan ilman DOM-riippuvuutta. */
export function setAmbushCorpseLootHandler(handler: (interaction: AmbushCorpseLootInteraction) => void) {
  openCorpseLoot = handler;
}

function corpseKey(corpse: AmbushCorpse) {
  return `ambush-corpse:${ambushState.seed}:${ambushState.travel}:${corpse.spawnIndex}`;
}

/** Kaatuneet väijyjät tavalliseen katse- ja käyttöeleeseen. */
export function ambushCorpsePickables(): Pickable[] {
  if (!ambush.peaceful) return [];
  const onField = new Set(g.corpses.map((corpse) => corpse.actor));
  return [...corpses.values()].filter((corpse) => corpse.fallen && !corpse.resolved && onField.has(corpse.actor)).map((corpse) => ({
    id: corpseKey(corpse),
    x: corpse.actor.pos.x,
    y: corpse.actor.pos.y + 0.4,
    z: corpse.actor.pos.z,
    radius: 0.9,
    label: corpse.actor.name,
    prompt: t("interact.searchCorpse", { name: corpse.actor.name }),
    // Ruumis täytyy voida tutkia myös täydellä inventaariolla; modaali ratkaisee yksittäisen noston.
    room: () => true,
    fullText: "",
    take: () => {
      const interaction: AmbushCorpseLootInteraction = {
        corpseKey: corpseKey(corpse),
        corpseName: corpse.actor.name,
        spawnIndex: corpse.spawnIndex,
        loot: corpse.loot,
        resolve: () => {
          if (corpses.get(corpse.actor) === corpse) corpse.resolved = true;
        },
      };
      openCorpseLoot(interaction);
      // Tyhjä ruumis on tutkittu yhdellä käyttökerralla; arvokas saalis säilyy kunnes UI kuittaa noston.
      if (corpse.loot === null) interaction.resolve();
      return true;
    },
  }));
}

function spawnRoster() {
  const roster = ambushRoster(ambushState.seed);
  const { terrain, side } = ambushState.variant;
  const wide = isWideAmbushTerrain(terrain) ? wideLand(terrain, side) : null;
  const couple = coupleActive();
  // Matkalaisparin kohtauksessa soturit tulevat polun etupäästä, parin takaa.
  const spots = ambushSpawns(roster.length, ambushState.seed, couple ? coupleWarriorSpots() : wide?.spots);
  roster.forEach((member, i) => {
    const { bowArrows, ...look } = member;
    const { x, z } = world.collision.depenetrateDisc(spots[i].x, spots[i].z, 0.6);
    // Perusarvot kuten leirin ensimmäisessä aallossa: taso 0, tekoälyn taito 0.
    const actor = addEnemy({ name: t(warriorNameKey(member)), look, level: 0, aiLevel: 0, bowArrows }, new THREE.Vector3(x, groundHeight(x, z), z));
    // Jousimiehen oma saalisase on varamiekka.
    // Pitkällä polulla väijyjät odottavat kohtaamispisteessä, kunnes sankari tulee lähelle.
    if (couple && actor.ai) actor.ai.lurk = COUPLE_HOLD;
    else if (wide && actor.ai) actor.ai.lurk = WIDE_LURK_RADIUS;
    const loot = ambushLoot(ambushState.seed, i, ambushWeaponKind(look), look.loadout === "sword_shield");
    corpses.set(actor, { actor, spawnIndex: i, loot, fallen: false, resolved: false });
  });
  return roster.length;
}

export const ambush: Encounter = {
  keepCorpses: true,
  /** Väijyjien kaaduttua kohtaus rauhoittuu: ase huotraan, polun voi kulkea rauhassa. */
  get peaceful() { return ambushState.cleared; },
  start() {
    ambushState.cleared = false;
    deathReturn = null;
    corpses = new Map();
    $("wave").textContent = "";
    const count = spawnRoster();
    startCouple();
    showMsg(t("ambush.title"), count === 1 ? t("ambush.subOne") : t("ambush.subMany", { count }), 2.6);
  },
  update(dt) {
    updateCouple(dt);
    if (deathReturn && g.realTime >= deathReturn.at) {
      const go = deathReturn.go;
      deathReturn = null;
      go();
    }
  },
  onEnemyDown(enemy) {
    const corpse = corpses.get(enemy);
    if (corpse) {
      corpse.fallen = true;
      corpse.loot = lootAfterFall(corpse.loot, !!enemy.shield);
    }
    if (g.enemies.length > 0) {
      showMsg(t("wave.enemyDown"), t("wave.remaining", { count: g.enemies.length }), 1.4);
      return;
    }
    ambushState.cleared = true;
    showMsg(t("ambush.cleared"), t(coupleCanThank() ? "couple.clearedSub" : "ambush.clearedSub"), 3.2);
  },
  onPlayerDeath(goToMap) {
    // Väijyjät vievät kaikki ruoat (omistaja 2026-11-26). Epäonnistunut tallennus jättää ruoat; paluu tapahtuu silti.
    const update = campaignStore().update((state) => ({
      ...state,
      player: { ...state.player, inventory: withoutFood(state.player.inventory) },
    }));
    if (!update.ok) console.warn("Väijytys: ruokien poiston tallennus epäonnistui");
    deathReturn = { at: g.realTime + DEATH_RETURN_DELAY, go: goToMap };
    showMsg(t("ambush.deathTitle"), t("ambush.deathSub"), 9999);
    return true;
  },
  deathPending() { return deathReturn !== null; },
};
