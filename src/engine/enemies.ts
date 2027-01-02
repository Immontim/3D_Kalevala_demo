// Vastustajat kentällä: tuonti, kaatuminen ja kohteen valinta.
import type { Warband } from "../morale";
import * as THREE from "three";
import { WAVES, angleBetween } from "../combat";
import { FighterLook } from "../fighter";
import { effectiveStats } from "../stats";
import { Actor, makeActor, removeActor } from "./actor";
import { newAi } from "./ai";
import { Encounter } from "./encounter";
import { giveEnemyBow } from "./enemyBow";
import { withPohjaGloves } from "../enemyRoster";
import { WARRIOR_CLASSES, warriorXp } from "../ambush";
import { recordDefeat, type Foe } from "../map/battleTally";
import { gainXp } from "../progression";
import { campaignStore, isCampaignVisit } from "./store";
import { aim, g } from "./state";

export interface EnemyDef {
  name: string;
  look: FighterLook;
  /** Taso kasvattaa elämää, voimaa ja tekoälyn taitoa (aaltotaistelussa aallon numero). */
  level: number;
  /** Elämän kerroin (ryhmässä alle 1). */
  hpScale?: number;
  /** Tekoälyn taito, jos se eroaa soturiluokan tai tason oletuksesta. */
  aiLevel?: number;
  /** Kiinteä soturiluokka korvaa tasosta johdetut taisteluarvot. */
  rank?: number;
  /** Juonitaistelussa kaato palkitaan erikseen. Väijytys maksaa XP:n pelastusbonuksen kanssa. */
  story?: boolean;
  bowArrows?: number;
}

/** Ryhmän lähtövahvuus säilyy viimeisenkin soturin vuoroon asti. */
let band: Warband;
export function currentBand() { return band; }

/** Kampanjan vihollinen: tiedot kaatolaskuriin ja juonitaistelun XP (muualla 0). */
const foes = new WeakMap<Actor, { foe: Foe; xp: number }>();

/** Tuo vastustajan kentälle annettuun paikkaan. */
export function addEnemy(def: EnemyDef, pos: THREE.Vector3): Actor {
  // Väijytys arpoo hansikkaat siemenestä; muut kohtaamiset (aallot, leirit, Louhen kutsumat) tässä.
  const a = makeActor(withPohjaGloves(def.look, Math.random), pos, def.level, 0xff6a3a);
  a.name = def.name;
  // Saapuu rintama valmiiksi pelaajaa kohti: hidas kääntyjä ei ehtisi kääntyä ennen kohtaamista.
  a.yaw = Math.atan2(g.player.pos.x - pos.x, g.player.pos.z - pos.z);
  const tier = def.rank === undefined ? undefined : WARRIOR_CLASSES[def.rank];
  a.level = def.aiLevel ?? tier?.aiLevel ?? def.level;
  if (tier || (def.hpScale !== undefined && def.hpScale !== 1)) {
    a.base = {
      ...a.base,
      maxHp: Math.round((tier?.hp ?? a.base.maxHp) * (def.hpScale ?? 1)),
      maxStamina: tier?.stamina ?? a.base.maxStamina,
      power: tier?.power ?? a.base.power,
    };
    a.stats = effectiveStats(a.base, a.mods, g.gameTime);
    a.hp = a.stats.maxHp;
    a.stamina = a.stats.maxStamina;
  }
  if (def.rank !== undefined && isCampaignVisit()) {
    const foe = { ...def.look, bowArrows: def.bowArrows, rank: def.rank };
    foes.set(a, { foe, xp: def.story ? warriorXp(foe) : 0 });
  }
  a.ai = newAi();
  if (def.bowArrows) a.ai.bow = giveEnemyBow(a, def.bowArrows);
  if (!g.enemies.length) band = { size: 0, hp: 0, next: 0.5 };
  band.size++;
  band.hp += a.hp;
  g.enemies.push(a);
  return a;
}

/** Vastustaja kaatui: se jää maahan ruumiina ja kohtaus saa tiedon. */
export function enemyDown(e: Actor) {
  const i = g.enemies.indexOf(e);
  if (i >= 0) g.enemies.splice(i, 1);
  const known = foes.get(e);
  if (known) {
    foes.delete(e);
    if (!g.encounter.bystander) {
      const result = campaignStore().update(state => recordDefeat(gainXp(state, known.xp), known.foe));
      if (!result.ok) console.warn("Kaadon tallennus epäonnistui");
    }
  }
  const bow = e.ai?.bow;
  if (bow) e.archerAtFall = bow.active ? "bow" : "sword";
  if (bow && e.mercy?.weapon !== "bow") {
    bow.dispose();
    e.ai!.bow = null;
  }
  g.corpses.push({ actor: e, removeAt: g.encounter.keepCorpses || e.mercy ? Infinity : g.gameTime + WAVES.corpseTime });
  if (!e.mercy || g.encounter.waitForMercy) g.encounter.onEnemyDown(e);
  if (e.mercy) g.prisoner = null;
}

/** Liittolainen kaatui: hän jää maahan kuten muutkin. Kohtaus päättää, voiko häntä tutkia (ks. ambush.ts). */
export function allyDown(a: Actor) {
  g.allies = g.allies.filter((other) => other !== a);
  g.corpses.push({ actor: a, removeAt: Infinity });
  g.encounter.onAllyDown?.(a);
}

/** Poistaa elossa olevat vastustajat ja liittolaisen kentältä jälkiä jättämättä. */
export function clearEnemies() {
  if (g.prisoner) removeActor(g.prisoner);
  g.prisoner = null;
  for (const a of g.departing) removeActor(a);
  g.departing.length = 0;
  for (const a of g.allies) removeActor(a);
  g.allies = [];
  for (const e of g.enemies) removeActor(e);
  g.enemies.length = 0;
  aim.target = null;
}

/** Vaihtaa kohtauksen: vanhat vastustajat poistuvat ja uusi kohtaus alkaa. */
export function startEncounter(enc: Encounter) {
  clearEnemies();
  g.encounter = enc;
  enc.start();
}

/** Lähin elossa oleva vastustaja, tai null. */
export function nearestEnemy(from: THREE.Vector3 = g.player.pos): Actor | null {
  let best: Actor | null = null, bestD = Infinity;
  for (const e of g.enemies) {
    const d = e.pos.distanceToSquared(from);
    if (d < bestD) { best = e; bestD = d; }
  }
  return best;
}

/** Vastustaja, johon katse on lukittu, tai null. Kaatuneen tilalle lukitaan lähin. */
export function lockTarget(): Actor | null {
  if (!aim.lockOn) return null;
  if (!aim.target || !g.enemies.includes(aim.target)) aim.target = nearestEnemy();
  return aim.target;
}

/** Vastustaja, jota mittarit ja laulut koskevat: lukittu, tai muuten lähin. */
export function focusEnemy(): Actor | null {
  return lockTarget() ?? nearestEnemy();
}

/** Siirtää lukituksen seuraavaan vastustajaan ruudulla: dir 1 = oikealle, -1 = vasemmalle. */
export function cycleLock(dir: number) {
  if (g.enemies.length < 2) return;
  const p = g.player.pos;
  // Katseen suunnasta mitattu kulma kasvaa vasemmalle, joten järjestys käännetään: vasemmalta oikealle.
  const side = (e: Actor) => -angleBetween(aim.yaw, Math.atan2(e.pos.x - p.x, e.pos.z - p.z));
  const order = [...g.enemies].sort((a, b) => side(a) - side(b));
  const i = order.indexOf(lockTarget() ?? order[0]);
  aim.target = order[(i + dir + order.length) % order.length];
}
