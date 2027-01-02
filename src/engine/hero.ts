// Sankari: varusteet, luonti ja ohjaus.
import * as THREE from "three";
import { COMBAT, Loadout, SHIELDS, STYLES, canStrikeHeavy, exhausted, makeAttack, recoveredShieldHp, shieldWearStage, strikeExtra, styleFor, turnToward } from "../combat";
import { CONTROLS } from "../controls";
import { FighterLook } from "../fighter";
import { Actor, makeActor, removeActor, setState } from "./actor";
import { bearing } from "./camera";
import { lockTarget } from "./enemies";
import { strikeHeld } from "./input";
import { lerpAngle, moveActor, startAttack, startGesture } from "./melee";
import { showMsg } from "./hud";
import { burialBusy } from "./burial";
import { canSingAtPeace, knowsSongs, openChoice, songState } from "./song";
import { DEG, aim, g, inputs, keys, sfx } from "./state";
import { t } from "../i18n";
import { ARENA, ARENA_PEACEFUL, SPAWN, groundHeight, sceneLoadout, yardState } from "../world";
import { applyActiveMapTransition, applyCampaignStatModifiers, campaignArmour } from "../map/transition";
import { campaignStore } from "./store";
import { heroStats } from "../progression";
import { focusedSceneItemId, hasFocusedArrow, lockFocusedSceneItem } from "./sceneItems";
import { bowActive, hunt, playerAimingBow, rebindHeroBow, setBowOut } from "./hunt";
import { ARCHERY } from "../hunt/archery";
import { dodgeDirection } from "../sidestep";
import { SNEAK_MOVE_SCALE } from "./playerSneak";
import { activateWeaponQuickSlot, combatLoadout, isLeafSpear, isNeedle, isSkyIron, offHandCondition, setEquipped, setSwordLook, type Equipment, withOffHandCondition } from "../map/campaign";
import { BOW_SLOT, shieldReadyForMelee, weaponQuickDraw } from "../weaponQuickDraw";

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

let meleeReady = false;
let activeMeleeSlot: number | null = null;
let pendingWeaponSlot: number | null = null;
/** Kampanjan kilpi on käytössä: sen kunto tulee tallennuksesta ja kulumat tallentuvat sinne. */
let campaignShieldEquipped = false;
/** Kilven kesto edellisen hengähdyksen jälkeen: tästä kärsitystä vahingosta 80 % palautuu. */
let shieldBaseline = 0;

function readyWeaponSlot() {
  return hunt.bowOut ? BOW_SLOT : activeMeleeSlot;
}

export function meleeWeaponReady() { return meleeReady; }

function sameSwordLook(equipment: Equipment) {
  return isSkyIron(equipment) === !!PLAYER_LOOK.skyIron && isNeedle(equipment) === !!PLAYER_LOOK.needle
    && isLeafSpear(equipment) === !!PLAYER_LOOK.leafSpear;
}

function equippedMeleeSlot() {
  const { equipment, weaponQuickSlots } = campaignStore().get().player;
  const loadout = combatLoadout(equipment);
  if (!loadout || sceneLoadout(loadout) !== PLAYER_LOOK.loadout || !sameSwordLook(equipment)) return null;
  const slot = weaponQuickSlots.findIndex((item) => item !== null && item === equipment.mainHand);
  return slot === -1 ? null : slot;
}

function syncEquipmentCarry(calm: boolean) {
  g.player.fighter.setEquipmentCarry(meleeReady, shieldReadyForMelee(g.player.loadout, meleeReady, calm), !calm);
}

function campaignShieldHp() {
  return offHandCondition(campaignStore().get()) * SHIELDS.round.durability;
}

/** Kilven kulumisvaihe näkyviin kestopisteistä (myös vastustajille). */
export function showShieldWear(a: Actor) {
  if (a.shield) a.fighter.setShieldWear(shieldWearStage(a.shieldHp / a.shield.durability));
}

/**
 * Kirjaa sankarin kilven kunnon kampanjaan heti osuman jälkeen, joten se säilyy myös keskeytetyssä
 * kohtauksessa. Hajonnut kilpi poistuu kädestä eikä palaa.
 */
export function savePlayerShield() {
  if (!campaignShieldEquipped) return;
  const condition = Math.max(0, g.player.shieldHp / SHIELDS.round.durability);
  campaignStore().update((state) => withOffHandCondition(state, condition));
  if (condition > 0) return;
  campaignShieldEquipped = false;
  shieldBaseline = 0;
  if (PLAYER_LOOK.loadout === "sword_shield") PLAYER_LOOK.loadout = "sword";
}

/**
 * Hengähdys taistelun jälkeen (ei aaltojen välissä, `Encounter.noShieldRest`): kilpeen palautuu 80 % edellisen hengähdyksen jälkeen
 * kärsitystä vahingosta. Loput jää pysyväksi kulumaksi.
 */
export function recoverPlayerShield() {
  const p = g.player;
  if (!campaignShieldEquipped || p.shieldHp <= 0 || p.shieldHp >= shieldBaseline) return;
  p.shieldHp = shieldBaseline = recoveredShieldHp(p.shieldHp, shieldBaseline);
  showShieldWear(p);
  savePlayerShield();
}

/** Sankarin kypärä hajosi irrotessaan: se poistuu kampanjan varusteista pysyvästi. */
export function breakPlayerHelmet(): boolean {
  if (campaignStore().get().player.equipment.head !== "iron_helmet") return false;
  if (!campaignStore().update((state) => setEquipped(state, "head", null)).ok) return false;
  PLAYER_LOOK.helmet = false;
  return true;
}

/** Savutestit: asettaa kampanjan kilven kunnon (0–1) ja palauttaa näkyvän kulumisvaiheen. */
export function setPlayerShieldCondition(condition: number) {
  if (!campaignShieldEquipped) return null;
  g.player.shieldHp = shieldBaseline = Math.max(0.001, Math.min(1, condition)) * SHIELDS.round.durability;
  showShieldWear(g.player);
  savePlayerShield();
  return g.player.fighter.shieldWearStage;
}

/** Luo sankarin aloituspaikalleen. Vanha sankari on poistettava ensin (removeActor). */
export function spawnHero() {
  g.sneaking = false;
  g.player = makeActor({ ...PLAYER_LOOK }, new THREE.Vector3(SPAWN.x, groundHeight(SPAWN.x, SPAWN.z), SPAWN.z), 0, 0xffd27a);
  g.player.armour = campaignArmour(campaignStore().get().player.equipment);
  g.player.yaw = SPAWN.yaw;
  aim.yaw = SPAWN.yaw;
  applyActiveMapTransition(g.player, g.gameTime);
  refreshCampaignStats();
  g.player.hp = g.player.stats.maxHp;
  g.player.stamina = g.player.stats.maxStamina;
  g.songPower = Math.min(COMBAT.songMax, heroStats(campaignStore().get().player).initialSongPower);
  pendingWeaponSlot = inputs.weaponSlotQueued = null;
  inputs.bowQueued = false;
  const peaceful = ARENA !== "dream" && ARENA_PEACEFUL && yardState.raid !== "attack";
  meleeReady = !peaceful;
  activeMeleeSlot = meleeReady ? equippedMeleeSlot() : null;
  setBowOut(false, false);
  syncEquipmentCarry(peaceful);
  // Kampanjan kilpi tuo kuntonsa mukanaan. Keihään aikana kilpi on selässä ja metsällä leirissä,
  // mutta sen kunto kulkee silti mukana.
  campaignShieldEquipped = campaignStore().get().player.equipment.offHand === "round_shield";
  if (campaignShieldEquipped) g.player.shieldHp = campaignShieldHp();
  shieldBaseline = g.player.shieldHp;
  showShieldWear(g.player);
}

export function refreshCampaignStats() {
  if (g.player) applyCampaignStatModifiers(g.player, campaignStore().get(), g.gameTime);
}

/** Rakentaa sankarin 3D-mallin uudelleen vaihdetuilla varusteilla menettämättä paikkaa tai vointia. */
export function refreshHeroLook() {
  const previous = g.player;
  const { equipment, weaponQuickSlots } = campaignStore().get().player;
  const shieldEquipped = equipment.offHand === "round_shield";
  // Kampanja on kilven kunnon omistaja: vaihdettu kilpi tuo oman kuntonsa.
  const shieldHp = shieldEquipped ? campaignShieldHp() : 0;
  // Sama kilpi (esim. aseen vaihto kesken taistelun) säilyttää palautumattoman vahinkonsa.
  if (!campaignShieldEquipped || Math.abs(shieldHp - previous.shieldHp) > 1e-3) shieldBaseline = shieldHp;
  campaignShieldEquipped = shieldEquipped;
  const helmetLost = previous.fighter.hasLostHelmet && previous.fighter.look.helmet === PLAYER_LOOK.helmet;
  const embedded = previous.fighter.takeEmbeddedProjectiles();
  removeActor(previous);
  const visual = makeActor({ ...PLAYER_LOOK }, previous.pos, 0, 0xffd27a);
  previous.fighter = visual.fighter;
  previous.trail = visual.trail;
  previous.weapon = visual.weapon;
  previous.loadout = visual.loadout;
  previous.armour = campaignArmour(equipment);
  previous.attack = visual.attack;
  previous.shield = visual.shield;
  previous.shieldHp = shieldHp;
  if (previous.shield) {
    if (previous.shieldHp <= 0) {
      previous.shield = null;
      previous.loadout = "sword";
      previous.fighter.hideShield();
    } else showShieldWear(previous);
  }
  if (helmetLost) previous.fighter.markHelmetLost();
  previous.fighter.restoreEmbeddedProjectiles(embedded);
  if (meleeReady && (activeMeleeSlot === null || weaponQuickSlots[activeMeleeSlot] !== equipment.mainHand)) activeMeleeSlot = equippedMeleeSlot();
  syncEquipmentCarry(heroAtPeace());
  rebindHeroBow();
}

let stowing = false;
/** Sankari panee aseen pois tavallisella vaihtoliikkeellä (siskon vapautus: terä ei saa jäädä hänen eteensä). */
export function putWeaponAway() {
  const p = g.player;
  if (!meleeReady || p.state !== "idle") return;
  stowing = true;
  setState(p, "weapon-switch");
}

function finishWeaponSwitch() {
  const slot = pendingWeaponSlot;
  pendingWeaponSlot = null;
  if (stowing) {
    stowing = false;
    meleeReady = false;
    activeMeleeSlot = null;
    syncEquipmentCarry(heroAtPeace());
    return;
  }
  if (slot === null) return;
  const next = weaponQuickDraw(campaignStore().get(), slot, readyWeaponSlot());
  if (!next) return;
  if (next === "bow" || next === "stow") {
    meleeReady = false;
    activeMeleeSlot = null;
    setBowOut(next === "bow", true);
    syncEquipmentCarry(heroAtPeace());
    return;
  }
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
  meleeReady = true;
  activeMeleeSlot = slot;
  setBowOut(false, false);
  const nextLoadout = sceneLoadout(loadout);
  if (nextLoadout !== PLAYER_LOOK.loadout || !sameSwordLook(state.player.equipment)) {
    PLAYER_LOOK.loadout = nextLoadout;
    setSwordLook(PLAYER_LOOK, state.player.equipment);
    refreshHeroLook();
  } else syncEquipmentCarry(heroAtPeace());
}

/** Rauha: rauhallinen kohtaus, ei vastustajia eikä hyökkäävää eläintä (metsästyksen villisika, `g.danger`). */
export function heroAtPeace() { return ARENA !== "dream" && !!g.encounter.peaceful && g.enemies.length === 0 && !g.danger; }

export function updatePlayer(dt: number) {
  const p = g.player;
  if (p.state === "dead") return;
  // Taistelu ohi (ei eläviä vastustajia eikä vaarallista eläintä): kilpi palautuu osittain.
  if (g.enemies.length === 0 && !g.danger && !g.encounter.noShieldRest) recoverPlayerShield();
  // Antautunut ei enää taistele, mutta sankari voi yhä valita surman.
  const calm = g.prisoner ? !meleeReady && !hunt.bowOut : heroAtPeace();
  syncEquipmentCarry(calm);
  if (inputs.sneakQueued && !songState && (p.state === "idle" || p.state === "weapon-switch")) {
    g.sneaking = !g.sneaking;
  }
  if (ARENA === "dream") {
    inputs.songQueued = inputs.bowQueued = false;
    if (inputs.weaponSlotQueued === BOW_SLOT) inputs.weaponSlotQueued = null;
  }
  if (inputs.bowQueued) inputs.weaponSlotQueued ??= BOW_SLOT;
  if (p.state === "weapon-switch") {
    p.moveSpeed = 0;
    if (p.stateTime >= COMBAT.weaponSwitchTime) {
      finishWeaponSwitch();
      setState(p, "idle");
    }
    return;
  }
  stowing = false;
  if (pendingWeaponSlot !== null) pendingWeaponSlot = null; // osuma keskeytti vaihtoliikkeen
  if (g.prisoner && meleeReady && activeMeleeSlot === null && inputs.weaponSlotQueued === 0) {
    inputs.weaponSlotQueued = null;
    putWeaponAway();
    return;
  }
  if (inputs.weaponSlotQueued !== null && !weaponQuickDraw(campaignStore().get(), inputs.weaponSlotQueued, readyWeaponSlot())) {
    inputs.weaponSlotQueued = null;
  }
  if (inputs.weaponSlotQueued !== null && (p.state === "idle" || p.state === "block")) {
    pendingWeaponSlot = inputs.weaponSlotQueued;
    inputs.weaponSlotQueued = null;
    setState(p, "weapon-switch");
    p.moveSpeed = 0;
    return;
  }
  const bowUp = bowActive();
  // Lukittuna katse seuraa vastustajaa; muuten sitä ohjaa hiiri. Sankari kääntyy katseen suuntaan.
  const target = playerAimingBow() ? null : lockTarget();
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

  if (songState || burialBusy()) { p.moveSpeed = 0; return; }

  // Rauha päättyi kesken eleen.
  if (!calm && (p.state === "talk" || (p.state === "use" && (g.enemies.length || g.danger)))) setState(p, "idle");

  // Viritys: niin kauan kuin iskunappi on pohjassa, isku ei laukea. Kun viritysaika täyttyy,
  // isku muuttuu raskaaksi. Napin vapautus laukaisee iskun.
  if (p.state === "windup" && p.charging && p.attack.kind !== "bash") {
    const style = p.attack.kind;
    const heavy = makeAttack(p.weapon, style, "heavy");
    const full = p.stateTime >= heavy.timing.windup;
    if (full && p.attack.weight === "light" && canStrikeHeavy(p.stamina, strikeExtra(p.weapon, p.strikeChain, g.gameTime))) {
      p.attack = heavy;
      sfx.chargeReady();
    }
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
    if (inputs.songQueued && !knowsSongs()) {
      if (g.songPower >= COMBAT.songMax) showMsg(t("song.noneKnown"), "", 1.8);
    } else if (inputs.songQueued && (g.songPower >= COMBAT.songMax || (calm && canSingAtPeace()))) {
      openChoice();
      return;
    }
    // Väistö on sivu- tai taka-askel: se vaatii vasemman, oikean tai taaksepäin-näppäimen. Pelkkä
    // väistönappi tai väistö eteenpäin ei tee mitään (eteenpäin liikkuva osa jätetään pois).
    const step = inputs.dodgeQueued && p.dodgeCd <= 0 ? dodgeDirection(keys.has("KeyA"), keys.has("KeyD"), keys.has("KeyS")) : null;
    if (step) {
      g.sneaking = false;
      setState(p, "dodge");
      p.dodgeCd = COMBAT.dodgeCooldown;
      p.dodgeDir.copy(right).multiplyScalar(step.x).addScaledVector(fwd, -step.back);
      return;
    }
    // Rauhassa iskunappi puhuu ja torjuntanappi käyttää; kumpikin on lyhyt ele paikallaan seisten.
    // Jousi esillä: vasen painike jännittää ja oikea tähtää (hunt.ts); oikea poimii vain kohdistetun esineen.
    if (!calm && p.state === "idle" && inputs.useQueued && !g.enemies.length && !g.danger && (hasFocusedArrow() || focusedSceneItemId()?.startsWith("mercy:"))) {
      lockFocusedSceneItem();
      startGesture(p, "use");
      return;
    }
    if (bowUp) {
      // Jousi ohjaa hiiren painikkeita myös vaarassa (hunt.ts); väistö toimii yllä.
      if (calm && p.state === "idle" && inputs.useQueued && focusedSceneItemId()) { lockFocusedSceneItem(); startGesture(p, "use"); return; }
    } else if (calm && p.state === "idle") {
      if (inputs.strikeQueued) { startGesture(p, "talk"); return; }
      if (inputs.useQueued) { lockFocusedSceneItem(); startGesture(p, "use"); return; }
    }
    if (inputs.strikeQueued && !calm && meleeReady) {
      if (p.state === "idle") { g.sneaking = false; startAttack(p, inputs.strikeQueued, "light", true); return; }
      // Torjunnan aikana: kilven kanssa kilpityöntö, pelkällä aseella torjunta-asennon vaihto.
      if (p.shield) { startAttack(p, "bash"); return; }
      // Asennon vaihto aloittaa torjunnan alusta, joten oikeaan aikaan vaihdettu asento on täydellinen torjunta.
      if (inputs.strikeQueued !== p.stance) { p.stance = inputs.strikeQueued; p.blockStart = g.gameTime; }
    }
    // Uupunut ei pysty torjumaan: suoja laskee itsestään.
    const tired = exhausted(p.stamina);
    if (inputs.blockHeld && !tired && !calm && meleeReady && p.state === "idle") {
      g.sneaking = false;
      setState(p, "block");
      p.blockStart = g.gameTime;
    }
    if ((!inputs.blockHeld || tired || calm || !meleeReady) && p.state === "block") setState(p, "idle");
  }
  const walk = p.stats.moveSpeed * (g.sneaking ? SNEAK_MOVE_SCALE : 1) * (hunt.aiming ? ARCHERY.aimMoveScale : 1);
  // Puhuessa voi kävellä hitaasti; tartuntaan pysähdytään.
  const speed = p.state === "idle" ? walk : p.state === "talk" ? walk * 0.5 : p.state === "block" || p.state === "windup" || p.state === "recovery" ? walk * COMBAT.guardMoveScale : 0;
  if (speed > 0) moveActor(p, move, speed, dt);
  else p.moveSpeed = 0;
}
