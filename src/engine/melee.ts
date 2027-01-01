// Lähitaistelu: iskun kulku, osuman seuraukset ja törmäykset.
import * as THREE from "three";
import { ActionState, BASH, COMBAT, StrikeStyle, StrikeWeight, angleBetween, bashPushStep, damageAfterArmour, graceAfter, graceCovers, helmetAbsorbsOverhead, helmetBreaks, hitStaggers, hpTick, inStrikeZone, attackPhase, enemyAttackTiming, extendStrikeChain, lungeProgress, makeAttack, resolveHit, shieldWear, staminaAfterBlock, staminaTick, strikeCost, strikeDamage, strikeExtra, strikeLands, strikeSurcharge, strikeTier, styleFor, weakened } from "../combat";
import { FALLEN, GESTURE_TIME, Gesture } from "../fighter";
import { t } from "../i18n";
import { effectiveStats } from "../stats";
import { TALKABLES, TALK_ZONE, pickTarget } from "../interact";
import { groundHeight, LAYOUT as SCENE_LAYOUT } from "../world";
import { clampToWalkable, walkableDepth } from "../sceneLayout";
import { separateDiscBodies } from "../collision";
import { planFall } from "../corpseFall";
import { sidestepPose } from "../sidestep";
import { stepBogDot } from "../songLogic";
import { Actor, bogged, setState, settle } from "./actor";
import { emitBlood, emitSparks } from "./effects";
import { STYLE_NAME, flash, showMsg } from "./hud";
import { onPlayerDeath } from "./loop";
import { foeOf } from "./foe";
import { allyDown, enemyDown, lockTarget } from "./enemies";
import { campaignStore } from "./store";
import { runePower } from "../powerRune";
import { hasPowerRune } from "../world/dreamQuest";
import { gainSongPower, interruptSong, songState } from "./song";
import { isAlly } from "./allies";
import { fx, g, sfx } from "./state";
import { scene, world } from "./view";
import { takeLockedSceneItem } from "./sceneItems";
import { breakPlayerHelmet, savePlayerShield, showShieldWear } from "./hero";
import { approachPrisoner, executed } from "./mercy";
import { talkTo } from "./dialogue";

export function startAttack(a: Actor, kind: StrikeStyle | "bash", weight: StrikeWeight = "light", charging = false) {
  setState(a, "windup");
  a.attack = kind === "bash" ? BASH : makeAttack(a.weapon, styleFor(a.weapon, kind), weight);
  a.timing = { ...(a === g.player ? a.attack.timing : enemyAttackTiming(a.attack, a.level)) };
  a.charging = charging;
  a.extraRecovery = 0;
  a.attackId++;
}

/** Rauhan ele alkaa: puhe (vilkutus) tai käyttö (tartunta). Vaikutus ratkeaa eleen keskellä (gestureEffect). */
export function startGesture(a: Actor, kind: Gesture) {
  setState(a, kind);
}

/**
 * Eleen vaikutus: kohde etsitään kantaman ja sektorin sisältä samoin kuin lyönnin kohde.
 * Puhe ilmoittaa maailmamoottorille `npc.talked` ja avaa dialogin, jos hahmolla on sellainen. Käyttö ratkaisee katseella
 * lukitun maailmanesineen tartuntaeleen vaikutushetkellä.
 */
function gestureEffect(a: Actor, kind: Gesture) {
  const from = { x: a.pos.x, z: a.pos.z, yaw: a.yaw };
  if (kind === "talk") {
    if (approachPrisoner(from)) return;
    const target = pickTarget(from, TALKABLES, TALK_ZONE);
    g.events.push(`pelaaja:puhe:${target ? target.id : "ei kohdetta"}`);
    // Hahmolla, jolla on dialogi tässä kohtauksessa, puhe avaa sen; muille näytetään vain nimi.
    if (target && !talkTo(target.id, target.name)) showMsg(target.name, t("talk.listens"), 1.4);
  } else {
    takeLockedSceneItem();
  }
  if (g.events.length > 30) g.events.shift();
}

/** Kilpi hajoaa: palaset putoavat maahan, ja kantaja taistelee tästä eteenpäin ilman kilpeä. */
export function breakShield(a: Actor) {
  a.shield = null;
  a.shieldHp = 0;
  if (a.loadout === "sword_shield") a.loadout = "sword";
  const d = a.fighter.breakShield();
  if (d) { scene.add(d.group); g.debris.push(d); }
  sfx.shieldBreak();
  fx.shake = Math.max(fx.shake, 0.25);
  fx.hitstop = Math.max(fx.hitstop, 0.1);
  if (a === g.player) { showMsg(t("combat.yourShieldBroke"), t("combat.blockWithSword"), 1.6); flash("#b33a2e", 0.25); }
  else showMsg(t("combat.shieldBroke"), "", 1.1);
}

/** Samat kestävyyden rajat lähitaistelulle ja nuolten torjunnalle. */
export function wearShield(a: Actor, wear: number) {
  // Matkalaisen sauva ei kulu eikä katkea.
  if (wear <= 0 || !a.shield || a.shield.durability === Infinity) return false;
  a.shieldHp -= wear;
  const broken = a.shieldHp <= 0;
  if (broken) breakShield(a);
  else showShieldWear(a);
  if (a === g.player) savePlayerShield();
  return broken;
}

export function spendOnBlock(a: Actor) {
  a.stamina = staminaAfterBlock(a.stamina);
  a.calmTime = 0;
  a.strikeChain = null;
}

export function lerpAngle(a: number, b: number, t: number) { return a + angleBetween(a, b) * t; }

export function moveActor(a: Actor, dir: THREE.Vector3, speed: number, dt: number) {
  if (bogged(a)) { a.moveSpeed = 0; return; }
  if (dir.lengthSq() > 1) dir.normalize();
  const ox = a.pos.x, oz = a.pos.z;
  const moved = world.collision.moveDisc(ox, oz, dir.x * speed * dt, dir.z * speed * dt, a.radius, "slide");
  a.pos.x = moved.x;
  a.pos.z = moved.z;
  a.moveSpeed = dt > 0 ? Math.hypot(moved.x - ox, moved.z - oz) / dt : 0;
}

/**
 * Esityskerroksen ympäristöosuma. Kohteen ollessa oikeassa iskusektorissa este
 * etsitään hänen suuntaansa; muulloin aseen omaan etusuuntaan. Näin myös tyhjässä
 * rauhallisessa kohtauksessa kiveen tai pöytään lyöminen antaa palautteen.
 */
function resolveEnvironmentStrike(att: Actor, def: Actor | null) {
  const atk = att.attack;
  let x1 = att.pos.x + Math.sin(att.yaw) * atk.range;
  let z1 = att.pos.z + Math.cos(att.yaw) * atk.range;
  if (def) {
    const toDef = def.pos.clone().sub(att.pos);
    const geometry = {
      distance: def.pos.distanceTo(att.stepFrom),
      angleToDefender: angleBetween(att.yaw, Math.atan2(toDef.x, toDef.z)),
    };
    if (inStrikeZone(geometry, atk)) { x1 = def.pos.x; z1 = def.pos.z; }
  }
  const obstruction = world.collision.firstMeleeHit(att.pos.x, att.pos.z, x1, z1);
  if (!obstruction) return false;
  const contact = new THREE.Vector3(obstruction.x, groundHeight(obstruction.x, obstruction.z) + 1.05, obstruction.z);
  g.events.push(`${actorTag(att)}:${atk.kind}/${atk.weight}:environment:${obstruction.collider.id}`);
  if (g.events.length > 30) g.events.shift();
  emitSparks(contact, atk.weight === "heavy" ? 30 : 20, 3.5, "environment");
  sfx.environmentHit(obstruction.collider.projectileSurface ?? "wood");
  if (foeOf(att) !== g.player || isAlly(att)) return true;
  fx.hitstop = Math.max(fx.hitstop, 0.05);
  fx.shake = Math.max(fx.shake, 0.05);
  return true;
}

/** Taistelijan nimi tapahtumalokissa (savutestit). */
function actorTag(a: Actor) { return a === g.player ? "pelaaja" : a.allyMind?.tag ?? "vihollinen"; }

/** Kauppiaan ja soturin välinen isku näkyy ja kuuluu, mutta ei pysäytä ruutua eikä puhu sankarille. */
export function resolveStrike(att: Actor, def: Actor) {
  if (def.mercy && (def.mercy.captured || att !== g.player)) return;
  const toDef = def.pos.clone().sub(att.pos);
  // Kantama lasketaan paikasta, josta tukiaskel lähti: askel ei pidennä ulottumaa.
  const dist = def.pos.distanceTo(att.stepFrom);
  const angleToDefender = angleBetween(att.yaw, Math.atan2(toDef.x, toDef.z));
  const angleToAttacker = angleBetween(def.yaw, Math.atan2(-toDef.x, -toDef.z));
  const atk = att.attack;
  const defState = def.state;
  const geometry = { distance: dist, angleToDefender };
  const defender = {
    state: defState, blockStart: def.blockStart, angleToAttacker,
    shield: def.shield, stance: def.stance, blockArc: def.weapon.blockArc,
  };
  let res = resolveHit(geometry, defender, g.gameTime, atk);
  // Suoja-aika: juuri torjuttu isku pysäyttää hetken myös muiden lyöjien iskut samasta suunnasta.
  const arc = def.shield ? def.shield.blockArc : def.weapon.blockArc;
  const fromDef = Math.atan2(-toDef.x, -toDef.z);
  const graced = atk.kind !== "bash" && res === "hit" && defState !== "stagger" && defState !== "rooted"
    && graceCovers(g.gameTime, def.graceUntil, def.graceFrom === att, angleToAttacker, arc, angleBetween(def.graceDir, fromDef));
  if (graced) res = "blocked";
  else if (graceAfter(res) > 0) { def.graceUntil = g.gameTime + graceAfter(res); def.graceFrom = att; def.graceDir = fromDef; }
  const isPlayer = att === g.player, hitsPlayer = def === g.player;
  const juice = (hitstop: number, shake: number) => {
    if (!isPlayer && !hitsPlayer) return;
    if (hitstop > 0) fx.hitstop = hitstop;
    fx.shake = shake;
  };
  if ((isPlayer || hitsPlayer) && res !== "miss") g.playerEngaged = true;
  if (isPlayer && hasPowerRune(campaignStore().get())) {
    g.songPower = runePower(g.songPower, atk.kind, res);
  }
  if (isPlayer && def.ai && res !== "miss" && res !== "dodged") def.ai.playerHitAt = g.gameTime;
  const heavy = atk.weight === "heavy";
  const lightAgainstUnshielded = isPlayer && !def.shield && !def.ai?.bow?.active && atk.kind !== "bash" && !heavy;
  const staggerFreeUntil = hitsPlayer || isAlly(def) || lightAgainstUnshielded ? def.staggerFreeUntil : -1;
  // Suojan aikana ja kesken horjahduksen jatko-osuma tekee vain vahingon.
  const staggers = hitStaggers(atk.kind, res, defState, g.gameTime, staggerFreeUntil);
  const contact = att.pos.clone().lerp(def.pos, 0.55).setY(groundHeight(def.pos.x, def.pos.z) + 1.3);
  // Kilpityönnön vahinko on kiinteä (combat.ts BASH): ei vahinkokerrointa eikä panssaria.
  const damage = def.mercy && res === "hit" ? def.hp : atk.kind === "bash"
    ? strikeDamage(att.stats.power, atk, res, defState, def.rootedDamageMultiplier)
    : damageAfterArmour(strikeDamage(att.stats.power, atk, res, defState, def.rootedDamageMultiplier) * att.stats.damageDealt * def.stats.damageTaken, def.armour);
  const helmetSaved = !def.mercy && res === "hit" && helmetAbsorbsOverhead(
    atk.kind as StrikeStyle,
    atk.weight,
    def.fighter.hasHelmet,
    def.hp - damage <= 0,
    Math.random(),
  );
  if (helmetSaved) {
    const away = toDef.clone().setY(0).normalize();
    const side = new THREE.Vector3(away.z, 0, -away.x);
    const prop = def.fighter.knockHelmet(away.addScaledVector(side, Math.random() - 0.5));
    if (prop) { scene.add(prop.group); g.debris.push(prop); }
    if (def === g.player && helmetBreaks(Math.random()) && breakPlayerHelmet()) {
      emitSparks(contact, 60, 6);
      showMsg(t("combat.yourHelmetBroke"), t("combat.helmetGone"), 1.8);
    }
  } else {
    const hpBefore = def.hp;
    def.hp -= damage;
    if (def.hp < hpBefore) sfx.pain();
  }
  g.events.push(`${actorTag(att)}${isAlly(def) ? `>${actorTag(def)}` : ""}:${atk.kind}/${atk.weight}:${res}${graced ? "+suoja" : ""}${helmetSaved ? "+kypärä" : ""}`);
  if (g.events.length > 30) g.events.shift();
  // Kilpi kuluu torjutuista iskuista: puolivälissä siihen tulee lovi, lopussa se hajoaa.
  const shieldBroke = wearShield(def, shieldWear(atk, res, defender));
  if (defender.shield && !shieldBroke && (res === "blocked" || res === "parried" || res === "guardbreak")) {
    sfx.shieldImpact({ axe: att.weapon.id === "axe" && atk.kind !== "bash", heavy, parry: res === "parried" });
  }
  if (res === "blocked" || res === "parried") spendOnBlock(def);
  const died = def.hp <= 0;
  const pushed = atk.kind === "bash" && staggers;
  if (pushed && !died) {
    const away = def.pos.clone().sub(att.pos).setY(0);
    if (away.lengthSq() < 0.0001) away.set(Math.sin(att.yaw), 0, Math.cos(att.yaw));
    def.bashPushDir.copy(away.normalize());
    def.bashPushLeft = Math.max(def.bashPushLeft, COMBAT.bashPushDistance);
  }
  if (def === g.player && songState && (res === "hit" || res === "guardbreak")) interruptSong();
  if (died) killActor(def, Math.abs(angleToAttacker) > Math.PI / 2);

  if (res === "hit") {
    if (helmetSaved) {
      sfx.helmetHit();
      emitSparks(contact, 42, 5);
      juice(heavy ? 0.12 : 0.08, 0.16);
      if (hitsPlayer) flash("#d9a441", 0.18);
    } else {
      sfx.strikeHit(att.weapon.id, atk.kind, heavy);
      juice(heavy ? 0.11 : 0.07, (isPlayer ? 0.12 : 0.22) * (heavy ? 1.5 : atk.kind === "bash" ? 0.7 : 1));
      emitBlood(contact, heavy ? 32 : 20, 2.8);
      if (isPlayer) gainSongPower(COMBAT.songGainHit);
      else if (hitsPlayer) flash("#b33a2e", heavy ? 0.45 : atk.kind === "bash" ? 0.15 : 0.35);
    }
    if (!helmetSaved && hitsPlayer && defState === "block" && !died) showMsg(t("combat.wrongBlock"), t("combat.strikePassed", { strike: STYLE_NAME[atk.kind] }), 0.9);
    // Lyhyt horjahdus keskeyttää noston; kilpityöntö pysäyttää myös jo alkaneen iskun.
    if (!died && staggers) {
      setState(def, "stagger");
      def.staggeredByLight = lightAgainstUnshielded;
      def.stateTime = COMBAT.staggerTime - COMBAT.hitStagger;
    }
  } else if (res === "guardbreak") {
    // Murrettu suoja: kilpityöntö osuu aseeseen kilven pinnalla, muut iskut omalla aseellaan.
    if (!defender.shield) {
      if (atk.kind === "bash") sfx.shieldImpact({ axe: false, heavy: false, parry: false });
      else sfx.weaponBlock(att.weapon.id, def.weapon.id, false);
    }
    sfx.strikeHit(att.weapon.id, atk.kind, heavy);
    emitSparks(contact, 36, 5);
    juice(0.08, 0.18);
    if (!died && staggers) {
      setState(def, "stagger");
      def.stateTime = COMBAT.staggerTime - COMBAT.guardbreakStagger;
    }
    // Murtaja toipuu nopeasti ja ehtii iskeä ennen kuin puolustaja saa suojan takaisin.
    att.extraRecovery = -COMBAT.guardbreakAdvantage;
    if (att.ai) att.ai.counter = true;
    if (isPlayer) showMsg(t("combat.guardBroke"), t("combat.strikeNow"), 0.9);
    else if (hitsPlayer) { showMsg(t("combat.yourGuardBroke"), "", 0.8); flash("#b33a2e", 0.2); }
  } else if (res === "blocked") {
    if (!defender.shield) sfx.weaponBlock(att.weapon.id, def.weapon.id, false);
    emitSparks(contact, 32, 4);
    att.extraRecovery = COMBAT.blockRecoil;
    juice(0, 0.08);
    if (isPlayer) showMsg(t("combat.blocked"), "", 0.6);
    else if (graced && hitsPlayer) showMsg(t("combat.guardHeld"), "", 0.6);
  } else if (res === "parried") {
    if (!defender.shield) sfx.weaponBlock(att.weapon.id, def.weapon.id, true);
    emitSparks(contact, 56, 6);
    juice(0.14, 0.18);
    setState(att, "stagger");
    if (hitsPlayer) {
      gainSongPower(COMBAT.songGainParry);
      showMsg(t("combat.parried"), t("combat.enemyStaggers"), 1);
      flash("#f0c766", 0.25);
    }
  } else if (res === "dodged" && hitsPlayer) {
    showMsg(t("combat.dodged"), "", 0.5);
  }
}

/** Lyönti laukeaa: kestävyys ratkaisee, onko se raskas, kevyt vai uupuneen heikko, ja hinta maksetaan. */
export function spendOnStrike(a: Actor) {
  a.calmTime = 0;
  const chained = strikeSurcharge(a.strikeChain, g.gameTime);
  const surcharge = a.attack.kind === "bash" ? chained : strikeExtra(a.weapon, a.strikeChain, g.gameTime);
  const tier = strikeTier(a.stamina, a.attack.weight, surcharge);
  if (tier !== "heavy" && a.attack.weight === "heavy" && a.attack.kind !== "bash") a.attack = makeAttack(a.weapon, a.attack.kind, "light");
  if (tier === "weak") a.attack = weakened(a.attack);
  a.stamina = Math.max(0, a.stamina - strikeCost(tier, surcharge));
  if (a === g.player) a.strikeChain = extendStrikeChain(chained, g.gameTime);
}

/**
 * Kaatuminen: valitaan makuuasento ja pudotetaan ase ja kilpi maahan.
 * Selkään lyöty kaatuu vatsalleen, edestä lyöty selälleen (kolme eri asentoa). Makuupaikka
 * tarkistetaan kerran tässä (corpseFall.ts): jos vartalo osuisi kiveen, puuhun tai muuhun esteeseen,
 * hahmo kiertyy, kaatuu toiseen suuntaan tai valuu hieman sivuun.
 */
export function fallDown(a: Actor, fromBehind: boolean) {
  const fits = FALLEN.map((_, i) => i).filter((i) => FALLEN[i].prone === fromBehind);
  for (let i = fits.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [fits[i], fits[j]] = [fits[j], fits[i]];
  }
  // Matalien esteiden (maahan levitetty vaate) päälle saa kaatua.
  const lowTop = a.pos.y + 0.25;
  const free = (x: number, z: number, r: number) => world.collision.discFree(x, z, r, (c) => c.top !== undefined && c.top < lowTop);
  const plan = planFall(a.pos.x, a.pos.z, a.yaw, FALLEN, fits, free);
  a.fighter.fallen = FALLEN[plan.pose] ?? FALLEN[0];
  a.fallPlan = { yaw0: a.yaw, yaw1: plan.yaw, x0: a.pos.x, z0: a.pos.z, x1: plan.x, z1: plan.z };
  for (const d of a.fighter.dropGear()) { scene.add(d.group); g.debris.push(d); }
}

/** Yhteinen kaatuminen myös maailman vaaratekijöille (esim. nuotio). */
export function killActor(a: Actor, fromBehind = false) {
  if (a.state === "dead" || a.mercy?.captured) return;
  sfx.stopBowDraw(a);
  setState(a, "dead");
  if (a.wound) a.wound.pose = "dead";
  else fallDown(a, fromBehind);
  if (a === g.player) onPlayerDeath();
  else if (isAlly(a)) allyDown(a);
  else {
    enemyDown(a);
    if (a.mercy) executed(a);
  }
}

/**
 * Sankarin isku muihin kuin taistelijoihin (metsästyksen villisika). Metsästysmoduuli rekisteröi
 * käsittelijän, joka palauttaa true, jos isku osui eläimeen; muuten isku ratkeaa tavalliseen tapaan.
 */
let creatureStrike: ((att: Actor) => boolean) | null = null;
export function setCreatureStrike(fn: ((att: Actor) => boolean) | null) { creatureStrike = fn; }

/**
 * Kehen isku kohdistuu: vastustajan isku kohteeseensa (tai toiseen, jos vain hän on ulottuvilla),
 * sankarin isku lukittuun tai lähimpään ulottuvilla olevaan ja kauppiaan isku lähimpään.
 */
function strikeTarget(att: Actor): Actor | null {
  const inZone = (e: Actor) => {
    const to = e.pos.clone().sub(att.pos);
    return inStrikeZone({ distance: e.pos.distanceTo(att.stepFrom), angleToDefender: angleBetween(att.yaw, Math.atan2(to.x, to.z)) }, att.attack);
  };
  if (att !== g.player && !isAlly(att)) {
    const foe = foeOf(att);
    if (!inZone(foe)) {
      // Kohde väisti ulottuvilta: isku osuu toiseen, joka on juuri iskun tiellä (sankari tai liittolainen).
      const other = [g.player, ...g.allies].find((o) => o !== foe && o.state !== "dead" && inZone(o));
      if (other) return other;
    }
    return foe.state === "dead" ? null : foe;
  }
  if (att === g.player && g.prisoner && !g.prisoner.mercy?.captured && inZone(g.prisoner)) return g.prisoner;
  const locked = att === g.player ? lockTarget() : null;
  if (locked && inZone(locked)) return locked;
  const near = [...g.enemies].sort((a, b) => a.pos.distanceToSquared(att.pos) - b.pos.distanceToSquared(att.pos));
  return near.find(inZone) ?? locked ?? near[0] ?? null;
}

export function updateCombatant(a: Actor, dt: number) {
  a.stateTime += dt;
  // Kyvyt lasketaan joka ruutu, jotta ajastetut vaikutukset (ruoka, loitsut) alkavat ja loppuvat itsestään.
  a.stats = effectiveStats(a.base, a.mods, g.gameTime);
  if (a.state !== "dead") {
    a.hp = Math.min(a.hp, a.stats.maxHp);
    a.stamina = staminaTick(a.stamina, a.stats.maxStamina, a.exerting ? 0 : a.stats.staminaRegen, a.state === "block", dt);
    // Torjunta-asento ja jousen jännitys pitävät tauon nollassa.
    a.calmTime = a.state === "block" || a.exerting ? 0 : a.calmTime + dt;
    if (a === g.player) a.hp = hpTick(a.hp, a.stats.maxHp, a.calmTime, dt, a.stats.hpRegenBonus);
  }
  a.dodgeCd -= dt;
  if (bogged(a)) {
    // Suohon juuttuminen katkaisee myös jo alkaneen työnnön; liike ei jatku vapautuessa.
    a.bashPushLeft = 0;
    a.moveSpeed = 0;
    if (a.bogDot && bogDamage(a, dt)) return;
    a.rootTime -= dt;
    if (a.rootTime <= 0) {
      a.rootedDamageMultiplier = COMBAT.rootedDamage;
      // Kesken oleva isku tai torjunta viedään loppuun.
      if (a.state === "rooted") setState(a, "idle");
    }
  } else if (a.bashPushLeft > 0) {
    const step = bashPushStep(a.bashPushLeft, dt);
    const ox = a.pos.x, oz = a.pos.z;
    const moved = world.collision.moveDisc(a.pos.x, a.pos.z, a.bashPushDir.x * step, a.bashPushDir.z * step, a.radius, "stop");
    a.pos.x = moved.x;
    a.pos.z = moved.z;
    a.bashPushLeft -= step;
    if (dt > 0) a.moveSpeed = Math.hypot(moved.x - ox, moved.z - oz) / dt;
  }
  const t = a.timing;

  if (a.state === "windup" || a.state === "release" || a.state === "recovery") {
    const phase = a.charging ? "windup" : attackPhase(a.stateTime, { ...t, recovery: t.recovery + a.extraRecovery });
    if (phase === "release" && a.state !== "release") {
      a.state = "release";
      a.lunged = 0;
      a.stepFrom.copy(a.pos);
      spendOnStrike(a);
      sfx.swing(a.weapon.id, a.attack.kind);
    }
    const inRelease = a.stateTime - t.windup;
    if (phase === "release") {
      // Tukiaskel eteen iskuvaiheen alussa. Isku ratkeaa vasta, kun askel on otettu.
      const done = lungeProgress(inRelease, t.release);
      const step = (done - a.lunged) * (bogged(a) ? 0 : a.attack.lunge);
      a.lunged = done;
      const moved = world.collision.moveDisc(a.pos.x, a.pos.z, Math.sin(a.yaw) * step, Math.cos(a.yaw) * step, a.radius, "stop");
      a.pos.x = moved.x;
      a.pos.z = moved.z;
    }
    // Jos ruutu hyppäsi osumahetken yli suoraan palautumiseen, isku ratkeaa silti.
    const lands = phase === "release" ? strikeLands(inRelease, t.release) : phase !== "windup" && a.state === "release";
    if (lands && !a.struck) {
      const target = strikeTarget(a);
      a.struck = true;
      if (a === g.player && g.encounter.onPlayerStrike?.(a, target)) { /* osui kohtauksen erikoiskohteeseen */ }
      else if (a === g.player && creatureStrike?.(a)) {
        if (hasPowerRune(campaignStore().get())) g.songPower = runePower(g.songPower, a.attack.kind, "hit");
      }
      else if (!resolveEnvironmentStrike(a, target) && target) {
        resolveStrike(a, target);
        if ((a.state as ActionState) === "stagger") return; // täydellinen torjunta keskeytti
      }
    }
    if (phase === "recovery") a.state = "recovery";
    if (phase === "done") settle(a);
  } else if (a.state === "talk" || a.state === "use") {
    const T = GESTURE_TIME[a.state];
    if (!a.struck && a.stateTime >= T.effectAt) {
      a.struck = true;
      if (a === g.player) gestureEffect(a, a.state);
    }
    if (a.stateTime >= T.total) setState(a, "idle");
  } else if (a.state === "stagger") {
    if (a.stateTime >= COMBAT.staggerTime) {
      // Usea lyöjä ei saa pitää sankaria horjahdusketjussa: hetken rauha ennen seuraavaa horjahdusta.
      if (a === g.player || isAlly(a)) a.staggerFreeUntil = g.gameTime + COMBAT.staggerImmunity;
      else if (a.staggeredByLight) a.staggerFreeUntil = g.gameTime + COMBAT.lightStaggerImmunity;
      settle(a);
    }
  } else if (a.state === "dodge") {
    // Vartalo kulkee askeleen käyrää pitkin samassa tahdissa kuin jalat (fighter.ts), jottei maassa oleva jalka liu'u.
    const T = COMBAT.dodgeTime;
    const step = (sidestepPose(a.stateTime / T).body - sidestepPose((a.stateTime - dt) / T).body) * COMBAT.dodgeDistance;
    const moved = world.collision.moveDisc(a.pos.x, a.pos.z, a.dodgeDir.x * step, a.dodgeDir.z * step, a.radius, "stop");
    a.pos.x = moved.x;
    a.pos.z = moved.z;
    // Askel ei ole kävelyä: askellus ei käynnisty väistön nopeudesta.
    a.moveSpeed = 0;
    if (a.stateTime >= COMBAT.dodgeTime) setState(a, "idle");
  }
  if (!bogged(a)) a.bogDot = null;
}

/** Suo vahingoittaa juuttunutta tikeittäin (ohi haarniskan). Palauttaa true, jos vahinko kaatoi hänet. */
function bogDamage(a: Actor, dt: number): boolean {
  const { ticks, damage } = stepBogDot(a.bogDot!, dt);
  if (ticks === 0) return false;
  a.hp -= damage;
  a.dotPulse += ticks;
  g.events.push(`suo:${damage.toFixed(1)}`);
  if (g.events.length > 30) g.events.shift();
  if (a.hp > 0) return false;
  a.bogDot = null;
  killActor(a);
  return true;
}

/** Kohtauksen kuljettava alue (data: sceneLayout.ts). */
const LAYOUT = SCENE_LAYOUT;

/** Metsästä saapuva vastustaja kulkee alueen ulkopuolella, kunnes on kokonaan sisällä (tai aika loppuu). */
function arriving(a: Actor): boolean {
  const ai = a.ai;
  if (!ai || ai.arriveUntil < 0) return false;
  if (g.gameTime > ai.arriveUntil || walkableDepth(LAYOUT, a.pos.x, a.pos.z) >= a.radius + 0.1) ai.arriveUntil = -1;
  return ai.arriveUntil >= 0;
}

/** Pitää taistelijat kuljettavalla alueella ja erillään toisistaan. */
export function keepApartAndInside(actors: Actor[]) {
  const alive = actors.filter((a) => a.state !== "dead");
  // Useampi kierros ratkaisee tilanteen, jossa toinen hahmo on puristettu seinää
  // vasten: seinä ei anna periksi, joten liike palautuu lopulta toiseen hahmoon.
  for (let pass = 0; pass < 5; pass++) {
    for (const a of alive) {
      if (arriving(a)) continue;
      const c = clampToWalkable(LAYOUT, a.pos.x, a.pos.z, a.radius + 0.1);
      a.pos.x = c.x; a.pos.z = c.z;
    }
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        const a = alive[i], b = alive[j];
        const ab = { x: a.pos.x, z: a.pos.z, radius: a.radius, immovable: !!a.mercy || !!a.wound || bogged(a) };
        const bb = { x: b.pos.x, z: b.pos.z, radius: b.radius, immovable: !!b.mercy || !!b.wound || bogged(b) };
        if (!separateDiscBodies(ab, bb)) continue;
        a.pos.x = ab.x; a.pos.z = ab.z;
        b.pos.x = bb.x; b.pos.z = bb.z;
      }
    }
    for (const a of alive) {
      const solved = world.collision.depenetrateDisc(a.pos.x, a.pos.z, a.radius);
      a.pos.x = solved.x;
      a.pos.z = solved.z;
    }
  }
}
