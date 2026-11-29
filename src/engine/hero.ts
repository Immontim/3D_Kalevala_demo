// Sankari: varusteet, luonti ja ohjaus.
import * as THREE from "three";
import { COMBAT, Loadout, SHIELDS, STYLES, canStrikeHeavy, exhausted, makeAttack, styleFor, turnToward } from "../combat";
import { CONTROLS } from "../controls";
import { FighterLook } from "../fighter";
import { makeActor, removeActor, setState } from "./actor";
import { bearing } from "./camera";
import { lockTarget } from "./enemies";
import { strikeHeld } from "./input";
import { lerpAngle, moveActor, startAttack, startGesture } from "./melee";
import { canSingAtPeace, openChoice, songState } from "./song";
import { DEG, aim, g, inputs, keys, sfx } from "./state";
import { t } from "../i18n";
import { ARENA_PEACEFUL, SPAWN, groundHeight, sceneLoadout } from "../world";
import { applyActiveMapTransition, applyLongEffects } from "../map/transition";
import { campaignStore } from "./store";
import { focusedSceneItemId, lockFocusedSceneItem } from "./sceneItems";
import { HUNTING, bowActive, hunt, rebindHeroBow, setBowOut } from "./hunt";
import { ARCHERY } from "../hunt/archery";
import { dodgeDirection } from "../sidestep";
import { activateWeaponQuickSlot, combatLoadout, hasBow, isSkyIron } from "../map/campaign";

// Sankarin varusteet valitaan aloitusikkunassa, ja valinta tallentuu selaimeen.
export const LOADOUT_STORE = "laulun-miekka.loadout.v1";
export const LOADOUTS: Record<Loadout, { name: string; desc: string }> = {
  sword_shield: { name: t("loadout.swordShield.name"), desc: t("loadout.swordShield.desc") },
  sword: { name: t("loadout.sword.name"), desc: t("loadout.sword.desc") },
  spear: { name: t("loadout.spear.name"), desc: t("loadout.spear.desc") },
};
export function savedLoadout(): Loadout {
  try {
    const v = localStorage.getItem(LOADOUT_STORE);
    if (v === "sword" || v === "sword_shield" || v === "spear") return v;
  } catch { /* muisti ei käytössä */ }
  return "sword_shield";
}
export const PLAYER_LOOK: FighterLook = { character: "hero", loadout: savedLoadout(), skyIron: false };

/** Uusi ehjä kilpi pelaajalle jokaiseen aaltoon. */
export function renewPlayerShield() {
  if (PLAYER_LOOK.loadout !== "sword_shield") return;
  g.player.shield = SHIELDS.round;
  g.player.shieldHp = g.player.shield.durability;
  g.player.loadout = "sword_shield";
  g.player.fighter.restoreShield();
}

/** Luo sankarin aloituspaikalleen. Vanha sankari on poistettava ensin (removeActor). */
export function spawnHero() {
  g.player = makeActor(PLAYER_LOOK, new THREE.Vector3(SPAWN.x, groundHeight(SPAWN.x, SPAWN.z), SPAWN.z), 0, 0xffd27a);
  g.player.yaw = SPAWN.yaw;
  aim.yaw = SPAWN.yaw;
  applyActiveMapTransition(g.player, g.gameTime);
  refreshLongEffects();
  // Rauhallisessa paikassa sankari näkyy jo aloitusikkunan taustalla ase huotrassa.
  g.player.fighter.setSheathed(ARENA_PEACEFUL);
  // Keihään aikana kampanjan kilpi on selässä/pois näkyvistä mutta sen kunto kulkee mukana.
  if (!g.player.shield && campaignStore().get().player.equipment.offHand === "round_shield") {
    g.player.shieldHp = SHIELDS.round.durability;
  }
}

/** Pitkäkestoiset efektit (Ukon siunaus) kampanjasta sankariin: spawnissa ja kun efekti saadaan kesken käynnin. */
export function refreshLongEffects() {
  if (g.player) applyLongEffects(g.player, campaignStore().get(), g.gameTime);
}

/** Rakentaa sankarin 3D-mallin uudelleen vaihdetuilla varusteilla menettämättä paikkaa tai vointia. */
export function refreshHeroLook(preserveShield = false) {
  const previous = g.player;
  const shieldHp = previous.shieldHp;
  removeActor(previous);
  const visual = makeActor(PLAYER_LOOK, previous.pos, 0, 0xffd27a);
  previous.fighter = visual.fighter;
  previous.trail = visual.trail;
  previous.weapon = visual.weapon;
  previous.loadout = visual.loadout;
  previous.armour = visual.armour;
  previous.attack = visual.attack;
  previous.shield = visual.shield;
  previous.shieldHp = preserveShield ? shieldHp : visual.shieldHp;
  previous.fighter.setSheathed(ARENA_PEACEFUL);
  rebindHeroBow();
}

let pendingWeaponSlot: number | null = null;

function finishWeaponSwitch() {
  const slot = pendingWeaponSlot;
  pendingWeaponSlot = null;
  if (slot === null) return;
  if (slot === 4) {
    if (HUNTING) setBowOut(true, true);
    return;
  }
  setBowOut(false, false);
  let equipped = false;
  const result = campaignStore().update((state) => {
    const change = activateWeaponQuickSlot(state, slot);
    equipped = change.status === "equipped";
    return change.state;
  });
  if (!result.ok || !equipped) return;
  const state = result.state;
  const loadout = combatLoadout(state.player.equipment);
  if (!loadout) return;
  PLAYER_LOOK.loadout = sceneLoadout(loadout);
  PLAYER_LOOK.skyIron = isSkyIron(state.player.equipment);
  refreshHeroLook(true);
}

/** Rauha: kohtaus on rauhallinen eikä kentällä ole vastustajia. Silloin miekka on huotrassa ja
 *  kilpi selässä, eikä sankari lyö tai torju. Ensimmäinen vastustaja saa hänet vetämään aseen. */
/** Rauha: rauhallinen kohtaus, ei vastustajia eikä hyökkäävää eläintä (metsästyksen villisika, `g.danger`). */
export function heroAtPeace() { return !!g.encounter.peaceful && g.enemies.length === 0 && !g.danger; }

export function updatePlayer(dt: number) {
  const p = g.player;
  if (p.state === "dead") return;
  if (p.state === "weapon-switch") {
    p.moveSpeed = 0;
    if (p.stateTime >= COMBAT.weaponSwitchTime) {
      finishWeaponSwitch();
      setState(p, "idle");
    }
    return;
  }
  if (pendingWeaponSlot !== null) pendingWeaponSlot = null; // osuma keskeytti vaihtoliikkeen
  if (inputs.weaponSlotQueued === 4 && (!HUNTING || !hasBow(campaignStore().get()))) {
    inputs.weaponSlotQueued = null;
  }
  if (inputs.weaponSlotQueued !== null && (p.state === "idle" || p.state === "block")) {
    pendingWeaponSlot = inputs.weaponSlotQueued;
    inputs.weaponSlotQueued = null;
    setState(p, "weapon-switch");
    p.moveSpeed = 0;
    return;
  }
  const calm = heroAtPeace();
  // Jousi esillä (myös villisikaa vastaan): miekka pysyy tupessa, oikea käsi on jänteellä.
  const bowUp = bowActive();
  p.fighter.setSheathed(calm || bowUp);
  // Lukittuna katse seuraa vastustajaa; muuten sitä ohjaa hiiri. Sankari kääntyy katseen suuntaan.
  const target = lockTarget();
  if (target) aim.yaw = lerpAngle(aim.yaw, bearing(p.pos, target.pos), 1 - Math.exp(-CONTROLS.lockTurn * dt));
  if (!songState) p.yaw = turnToward(p.yaw, aim.yaw, p.stats.turnSpeed * DEG * dt);
  // Liike katseen suhteen: W eteen katseen suuntaan, A ja D sivulle.
  const fwd = new THREE.Vector3(Math.sin(aim.yaw), 0, Math.cos(aim.yaw));
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
  const move = new THREE.Vector3();
  if (keys.has("KeyW")) move.add(fwd);
  if (keys.has("KeyS")) move.sub(fwd);
  if (keys.has("KeyD")) move.add(right);
  if (keys.has("KeyA")) move.sub(right);

  if (songState) { p.moveSpeed = 0; return; }

  // Rauha päättyi kesken eleen: ele keskeytyy ja ase on taas esillä.
  if (!calm && (p.state === "talk" || p.state === "use")) setState(p, "idle");

  // Viritys: niin kauan kuin iskunappi on pohjassa, isku ei laukea. Kun viritysaika täyttyy,
  // isku muuttuu raskaaksi. Napin vapautus laukaisee iskun.
  if (p.state === "windup" && p.charging && p.attack.kind !== "bash") {
    const style = p.attack.kind;
    const heavy = makeAttack(p.weapon, style, "heavy");
    const full = p.stateTime >= heavy.timing.windup;
    if (full && p.attack.weight === "light" && canStrikeHeavy(p.stamina)) { p.attack = heavy; sfx.tick(); }
    // Nappi lasketaan pohjassa olevaksi myös, jos ase muunsi painetun suunnan toiseksi (keihäs).
    const held = STYLES.some((st) => strikeHeld[st] && styleFor(p.weapon, st) === style);
    if (!held || p.stateTime >= heavy.timing.windup + COMBAT.chargeHoldMax) {
      p.charging = false;
      // Kevyt isku laukeaa aikaisintaan oman nostonsa jälkeen, viritetty raskas heti.
      const lightWindup = makeAttack(p.weapon, style, "light").timing.windup;
      p.timing = { ...p.attack.timing, windup: full ? p.stateTime : Math.max(p.stateTime, lightWindup) };
    }
  }

  if (p.state === "idle" || p.state === "block") {
    // Rauhassa laulunappi avaa renkaan ilman voimaa: siellä voi laulaa vain rauhan laulun (songAvailable).
    if (inputs.songQueued && (g.songPower >= COMBAT.songMax || (calm && canSingAtPeace()))) {
      openChoice();
      return;
    }
    // Väistö on sivu- tai taka-askel: se vaatii vasemman, oikean tai taaksepäin-näppäimen. Pelkkä
    // väistönappi tai väistö eteenpäin ei tee mitään (eteenpäin liikkuva osa jätetään pois).
    const step = inputs.dodgeQueued && p.dodgeCd <= 0 ? dodgeDirection(keys.has("KeyA"), keys.has("KeyD"), keys.has("KeyS")) : null;
    if (step) {
      setState(p, "dodge");
      p.dodgeCd = COMBAT.dodgeCooldown;
      p.dodgeDir.copy(right).multiplyScalar(step.x).addScaledVector(fwd, -step.back);
      return;
    }
    // Rauhassa iskunappi puhuu ja torjuntanappi käyttää; kumpikin on lyhyt ele paikallaan seisten.
    // Jousi esillä: vasen painike jännittää ja oikea tähtää (hunt.ts); oikea poimii vain kohdistetun esineen.
    if (bowUp) {
      // Jousi ohjaa hiiren painikkeita myös vaarassa (hunt.ts); väistö toimii yllä.
      if (calm && p.state === "idle" && inputs.useQueued && focusedSceneItemId()) { lockFocusedSceneItem(); startGesture(p, "use"); return; }
    } else if (calm && p.state === "idle") {
      if (inputs.strikeQueued) { startGesture(p, "talk"); return; }
      if (inputs.useQueued) { lockFocusedSceneItem(); startGesture(p, "use"); return; }
    }
    if (inputs.strikeQueued && !calm && !bowUp) {
      if (p.state === "idle") { startAttack(p, inputs.strikeQueued, "light", true); return; }
      // Torjunnan aikana: kilven kanssa kilpityöntö, pelkällä aseella torjunta-asennon vaihto.
      if (p.shield) { startAttack(p, "bash"); return; }
      // Asennon vaihto aloittaa torjunnan alusta, joten oikeaan aikaan vaihdettu asento on täydellinen torjunta.
      if (inputs.strikeQueued !== p.stance) { p.stance = inputs.strikeQueued; p.blockStart = g.gameTime; }
    }
    // Uupunut ei pysty torjumaan: suoja laskee itsestään.
    const tired = exhausted(p.stamina);
    if (inputs.blockHeld && !tired && !calm && !bowUp && p.state === "idle") { setState(p, "block"); p.blockStart = g.gameTime; }
    if ((!inputs.blockHeld || tired || calm || bowUp) && p.state === "block") setState(p, "idle");
  }
  const walk = p.stats.moveSpeed * (hunt.aiming ? ARCHERY.aimMoveScale : 1);
  // Puhuessa voi kävellä hitaasti; tartuntaan pysähdytään.
  const speed = p.state === "idle" ? walk : p.state === "talk" ? walk * 0.5 : p.state === "block" || p.state === "windup" || p.state === "recovery" ? walk * COMBAT.guardMoveScale : 0;
  if (speed > 0) moveActor(p, move, speed, dt);
  else p.moveSpeed = 0;
}
