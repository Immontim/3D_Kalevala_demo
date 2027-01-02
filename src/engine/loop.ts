// Pääsilmukka, uusi peli ja tauko.
import { dreamBusy, dreamFrame, wakeFromDream } from "./dream";
import { SONG } from "../songLogic";
import { stepFreeCam } from "../freecam";
import { rootingPigDistance } from "../folk";
import { parseAppRoute } from "../app/route";
import { openTune, renderBinds, setMetersUnlocked, showTab, type PauseTab } from "../ui/pauseMenu";
import { ARENA, birdSongLevel, groundHeight, shoreSoundDistance } from "../world";
import { bogged, removeActor, setState } from "./actor";
import { updateAi } from "./ai";
import { assessWound } from "../rescueCare";
import { syncVisual } from "./animate";
import { updateCamera } from "./camera";
import { $, isTouch } from "./dom";
import { freeCam, startFreeCam, stopFreeCam } from "./freecam";
import { bog, updateRing, updateSparks } from "./effects";
import { checkMorale, mercyPractice, updateMercy } from "./mercy";
import { clearMercyLoot } from "./mercyLoot";
import { clearEnemies } from "./enemies";
import { heroAtPeace, spawnHero, updatePlayer } from "./hero";
import { showMsg, tickMsg, updateHud } from "./hud";
import { clearInputs, lockPointer } from "./input";
import { keepApartAndInside, updateCombatant } from "./melee";
import { updateHazards } from "./hazards";
import { updateShowcase } from "./showcase";
import { updateMarketGuards } from "./marketGuards";
import { choosing, closeChoice, closeSong, songState, updateChoice, updateSong } from "./song";
import { clearSongArcs, updateSongArcs } from "./songArcs";
import { aim, bindUi, fx, g, inputs, keys, sfx } from "./state";
import { sceneReady } from "./sceneLoading";
import { camera, canvas, composer, updateSongLook, world } from "./view";
import { worldRuntime } from "./store";
import { updateSceneItemFocus } from "./sceneItems";
import { closeDialogue, dialogueOpen } from "./dialogue";
import { burialBusy } from "./burial";
import { updateCurseRite } from "./curseRite";
import { updateMerchantDialogue } from "./merchant";
import { updateCoupleDialogue } from "./couple";
import { updateTraderDialogue } from "./trader";
import { updateDefenderDialogue } from "./farmRaid";
import { closeLoot, lootOpen } from "./loot";
import { beginDefeat, defeatPending, showRetry, syncEscapeButton, updateDefeat } from "./defeat";
import { updateExit } from "./exit";
import { homecomingBusy, updateHomecoming } from "./homecoming";
import { updateWake, wakeBusy } from "./wake";
import { postLeftBehind, returnToMap } from "./leave";
import { cancelDraw, hunt, resetArrows, updateHunt, updateHuntInput, updateHuntVisuals } from "./hunt";

export function onPlayerDeath() {
  g.gameOver = true;
  cancelDraw();
  // Kaatuminen kirjataan loppuruudun tilastoon (moottorin sääntö `player.death-counted`).
  worldRuntime().post({ type: "player.died", sceneId: ARENA });
  const scene = g.encounter.onPlayerDeath?.() ?? null;
  // Kampanjassa sankari herää kolmen päivän päästä muorin tai talon hoivista (engine/defeat.ts).
  if (!beginDefeat(toStartMenu, scene)) showRetry();
}
/** Tyhjentää kentän ja luo sankarin uudelleen aloituspaikalleen. */
function resetField() {
  resetArrows();
  clearMercyLoot();
  clearEnemies();
  for (const a of [g.player, ...g.corpses.map((c) => c.actor)]) removeActor(a);
  g.corpses.length = 0;
  for (const d of g.debris) d.dispose();
  g.debris.length = 0;
  spawnHero();
  aim.yaw = 0;
  aim.pitch = 0;
  if (songState) closeSong(true);
  clearSongArcs();
  if (choosing) closeChoice();
  closeDialogue(true);
  closeLoot(true);
  g.gameOver = false;
}

/** Uusi yritys samalla paikalla ja samoilla varusteilla. */
export function restart() {
  if (ARENA === "dream") { wakeFromDream(); return; }
  if (defeatPending()) return;
  resetField();
  g.encounter.start();
  mercyPractice();
  lockPointer();
}

/** Paluu aloitusikkunaan: taistelupaikan ja varusteet voi valita uudelleen. */
export function toStartMenu() {
  if (ARENA === "dream") { wakeFromDream(); return; }
  if (defeatPending()) return;
  const route = parseAppRoute(location.href);
  if (route.mode === "scene" && route.returnToMap) {
    postLeftBehind();
    returnToMap(route.scene);
    return;
  }
  resetField();
  g.running = false;
  paused = false;
  $("pause").classList.add("hidden");
  setMetersUnlocked(false);
  showMsg("", "", 0.01);
  $("start").classList.remove("hidden");
  if (document.pointerLockElement) document.exitPointerLock();
}

// ---------- Pääsilmukka ----------
export let last = performance.now();
export let fpsAcc = 0, fpsFrames = 0;
export function frame(now: number) {
  const realDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  simulate(realDt);
  updateSongLook(realDt);
  if (sceneReady) composer.render();
  requestAnimationFrame(frame);
}

/** Yksi pelin askel ilman piirtoa. Erillään, jotta savutesti voi ajaa peliä tasaisin askelin. */
export function simulate(realDt: number) {
  if (!paused) g.realTime += realDt; // tauko pysäyttää myös laulun riimut
  updateSongArcs(); // säekaaret hiipuvat reaaliajassa myös laulun jälkeen
  fpsAcc += realDt; fpsFrames++;
  if (fpsAcc > 0.5) { $("fps").textContent = String(Math.round(fpsFrames / fpsAcc)); fpsAcc = 0; fpsFrames = 0; }

  if (dreamBusy()) { dreamFrame(realDt); return; }
  if (g.gameOver && isTouch && inputs.beatsQueued.length) restart();

  // Laulu hidastaa maailman nopeasti; paluu normaaliin on pehmeämpi.
  const targetScale = songState && !songState.lesson ? SONG.slowmo : 1;
  g.timeScale += (targetScale - g.timeScale) * (1 - Math.exp(-(songState && !songState.lesson ? 16 : 6) * realDt));
  let dt = realDt * g.timeScale;
  if (fx.hitstop > 0) { fx.hitstop -= realDt; dt = 0; }

  // Laulun valinta pysäyttää maailman kokonaan; vain laulaja ottaa asentonsa.
  // Dialogi ja saalisikkuna pysäyttävät pelilogiikan (ei taistelua eikä pelin aikaa), mutta eivät maisemaa.
  const talking = (dialogueOpen || lootOpen) && !paused;
  const advanceWorld = g.running && !paused && !choosing && !talking;
  if (paused || choosing || talking) dt = 0;
  if (g.running && !paused && choosing) updateChoice();
  else if (g.running && talking) {
    if (dialogueOpen) {
      updateMerchantDialogue(realDt);
      updateCoupleDialogue(realDt);
      updateTraderDialogue(realDt);
      updateDefenderDialogue(realDt);
    }
  } else if (advanceWorld) {
    g.gameTime += dt;
    updateSong();
    updatePlayer(dt);
    updateCombatant(g.player, dt);
    checkMorale();
    updateMercy(dt);
    updateHuntInput(dt);
    // Kopio listasta: kesken kierroksen kaatunut vastustaja poistuu elävien listalta.
    for (const e of [...g.enemies]) {
      if (e.state === "dead") continue;
      const enemyDt = dt * (g.gameTime < e.tempoUntil ? e.tempoScale : 1);
      updateAi(e, enemyDt);
      updateCombatant(e, enemyDt);
    }
    for (const a of [...g.allies]) {
      if (!a.wound && !a.fighter.tendingWound) a.allyMind?.update(a, dt);
      if (g.allies.includes(a)) updateCombatant(a, dt);
    }
    const fighters = [g.player, ...g.allies, ...g.enemies];
    keepApartAndInside(g.prisoner ? [...fighters, g.prisoner] : fighters);
    updateHazards(fighters, dt);
    g.encounter.update(dt, realDt);
    for (let i = g.corpses.length - 1; i >= 0; i--) {
      if (g.gameTime > g.corpses[i].removeAt) {
        removeActor(g.corpses[i].actor);
        g.corpses.splice(i, 1);
      }
    }
  }

  // Laulaja liikkuu omassa ajassaan, vaikka maailma on hidastettu.
  syncVisual(g.player, (songState || choosing || talking) && !paused ? realDt : dt);
  for (const e of g.enemies) syncVisual(e, dt * (g.gameTime < e.tempoUntil ? e.tempoScale : 1));
  for (const a of g.allies) syncVisual(a, talking ? realDt : dt);
  if (g.prisoner) syncVisual(g.prisoner, dt);
  for (const a of g.departing) syncVisual(a, dt);
  for (const c of g.corpses) syncVisual(c.actor, dt);
  const cover = world.woundCover;
  if (cover) {
    cover.reset();
    for (const a of g.allies) cover.add(a.fighter.root, a.yaw, a.fighter.woundPoseTime);
    for (const { actor: a } of g.corpses) {
      if (a.wound) cover.add(a.fighter.root, a.yaw, a.fighter.woundPoseTime);
    }
  }
  if (advanceWorld) {
    updateHunt(dt);
    // Nuolen tai liittolaisen osumaa ei saa seurata pelaajan isku ennen arpaa.
    checkMorale();
    // Myös viimeisen soturin jo ampuma nuoli voi vielä osua.
    if (g.encounter.peaceful) for (const a of g.allies) {
      const wound = assessWound(a.hp, a.stats.maxHp, a.wound);
      if (wound && !a.wound) {
        a.moveSpeed = 0;
        setState(a, "idle");
      }
      a.wound = wound;
    }
    updateExit(realDt, toStartMenu);
  }
  updateDefeat(realDt);
  updateWake(realDt);
  updateHomecoming(realDt);
  updateShowcase(realDt);
  updateMarketGuards(talking ? realDt : dt);
  for (let i = g.debris.length - 1; i >= 0; i--) {
    if (!g.debris[i].update(dt, groundHeight)) { g.debris[i].dispose(); g.debris.splice(i, 1); }
  }

  // Suo
  bog.update(
    fx.bogDemo ? realDt : dt,
    fx.bogDemo ?? (g.player.state === "rooted" ? g.player.pos : g.enemies.find(bogged)?.pos) ?? null,
  );


  updateRing(realDt);


  updateCurseRite(talking ? realDt : dt, dialogueOpen);
  world.update(g.realTime, talking ? realDt : dt, camera, g.player.pos);
  sfx.updateWind();
  // Tauko, kaatuminen ja aloitusvalikko vaientavat rummut; tauon jälkeen ne jatkuvat samasta kohdasta.
  const louhiAudible = g.running && !paused && !g.gameOver;
  sfx.updateShamanDrum(louhiAudible ? g.encounter.bogSongElapsed?.() ?? null : null);
  sfx.updateLouhiChant(louhiAudible ? g.encounter.chantElapsed?.() ?? null : null);
  if (g.running && !paused && ARENA !== "dream") {
    sfx.birds(realDt, birdSongLevel(g.player.pos.x, g.player.pos.z));
    sfx.updateAmbientEvents(realDt, g.player.pos, world.songbirdDistance, shoreSoundDistance);
    sfx.updateFarmPig(realDt, g.player.pos, rootingPigDistance);
  }
  updateSparks(dt);
  fx.shake = Math.max(0, fx.shake - realDt * 1.2);
  if (freeCam.active) stepFreeCam(freeCam.cam, (code) => keys.has(code), realDt);
  updateHuntVisuals();
  updateCamera(realDt);
  const calm = heroAtPeace();
  const canFocus = g.running && !paused && !choosing && !dialogueOpen && !lootOpen && songState === null &&
    !freeCam.active && !g.gameOver && !hunt.aiming && (calm || (!g.enemies.length && !g.danger));
  updateSceneItemFocus(canFocus, !calm);
  updateHud();


  tickMsg(realDt, talking || choosing);

  inputs.strikeQueued = null;
  inputs.useQueued = false;
  inputs.dodgeQueued = inputs.songQueued = inputs.bowQueued = false;
  inputs.beatsQueued.length = 0;
  inputs.sneakQueued = false;
  inputs.pickQueued = null;
}

// ---------- Hiiren lukitus ja tauko ----------
// Hiiri lukitaan pelin ajaksi, jotta kursori ei karkaa pelialueelta ja vie
// klikkauksia muualle. Jos lukitus ei ole saatavilla (esim. upotettu näkymä),
// peli pysähtyy, kun hiiri tai fokus lähtee ikkunasta.
export let paused = false;
export let pausedAt = 0;
export let pointerLockWorked = false;

export function pause(tab: PauseTab = "binds") {
  if (dreamBusy() || !g.running || paused || lootOpen || g.gameOver || wakeBusy() || homecomingBusy() || burialBusy()) return;
  paused = true;
  pausedAt = performance.now();
  clearInputs();
  renderBinds();
  openTune();
  showTab(tab);
  setMetersUnlocked(false);
  syncEscapeButton();
  $("pause").classList.remove("hidden");
}

export function resume() {
  if (freeCam.active) return;
  if (performance.now() - bindUi.endedAt < 350) return; // klikkaus, jolla juuri sidottiin hiiren nappi
  bindUi.capture = null;
  paused = false;
  $("pause").classList.add("hidden");
  setMetersUnlocked(false);
  last = performance.now();
  if (!choosing && !dialogueOpen && !lootOpen) lockPointer();
}

/** Tauon tarkastelu: valikko piiloon ja kamera vapaaksi. Peli pysyy pysäytettynä. */
export function enterFreeCam() {
  if (!paused || freeCam.active || bindUi.capture) return;
  setMetersUnlocked(false);
  startFreeCam();
  $("pause").classList.add("hidden");
  $("freecamHint").classList.remove("hidden");
  lockPointer();
}

/** Takaisin taukovalikkoon. Tauon alkuhetki päivitetään, jotta lukon vapauttava Esc ei jatka peliä. */
export function exitFreeCam() {
  if (!freeCam.active) return;
  stopFreeCam();
  keys.clear();
  $("freecamHint").classList.add("hidden");
  $("pause").classList.remove("hidden");
  pausedAt = performance.now();
  if (document.pointerLockElement) document.exitPointerLock();
}

export function autoPauseNow() { if (g.autoPause) pause(); }

export function initLoop() {
  document.addEventListener("pointerlockchange", () => {
    // Hiiren lukon vapautus (Esc) lopettaa vapaan kameran ja palaa taukovalikkoon.
    if (freeCam.active && document.pointerLockElement !== canvas) { exitFreeCam(); return; }
    if (document.pointerLockElement === canvas) pointerLockWorked = true;
    else if (g.choiceUnlock) g.choiceUnlock = false;
    else if (pointerLockWorked) autoPauseNow();
  });

  window.addEventListener("blur", () => { clearInputs(); autoPauseNow(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) autoPauseNow(); });
  document.addEventListener("mouseleave", () => { if (!pointerLockWorked && !isTouch) autoPauseNow(); });
  $("resumeBtn").addEventListener("click", resume);
  $("freeCamBtn").addEventListener("click", enterFreeCam);
  $("menuBtn").addEventListener("click", toStartMenu);
}
