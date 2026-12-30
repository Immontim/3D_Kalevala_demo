import * as THREE from "three";
import { SONG_SLOT_ACTIONS, codeLabel } from "../bindings";
import { renderVerbatim, t } from "../i18n";
import { BASE_RUNES, RuneKind, SONG, SONGS, SONG_SLOTS, SongId, SongNote, SongPattern, SongScore, baseHits, beatGap, healOnHit, pressNote, slotPositions, songNotes, songOutcome, songScore, songSlots, staminaOnHit, stolenNote } from "../songLogic";
import { ARENA } from "../world";
import { setState } from "./actor";
import { talkTo } from "./dialogue";
import { $, isTouch } from "./dom";
import { focusEnemy } from "./enemies";
import { flash, showMsg, showWorldMessages } from "./hud";
import { bindings, clearInputs, lockPointer } from "./input";
import { paused } from "./loop";
import { LANE_LINE, beginSongArcs, fadeSongArcs, revealVerse } from "./songArcs";
import { fx, g, inputs, sfx } from "./state";
import { campaignStore, isCampaignVisit, worldRuntime } from "./store";
import { heroStats, rewardOnce } from "../progression";
import { COMBAT } from "../combat";
import { withModifier } from "../stats";
import { heroAtPeace } from "./hero";
import { TALKABLES, nearestTalkable } from "../interact";
import { camera, setSongLook, world } from "./view";

// ---------- Laulu ----------
// Kulku: 1) maailma hidastuu, 2) pelaaja ottaa lauluasennon normaalinopeudella,
// 3) rytmipeli kahdella radalla: hiiren vasen nappi vasemmalle radalle, oikea oikealle, 4) loitsu laukeaa tai ei.
// Jos hidastettu vastustaja ehtii osua, laulu katkeaa heti.
/** Tietäjän opetus: sama rytmipeli, mutta maailma ei hidastu ja säe näytetään etukäteen. */
export interface SongLesson {
  npcId: string;
  name: string;
  /** Laulu ilman opettajaa (isän saatto): kutsuja hoitaa seuraukset eikä dialogi avaudu. */
  done?: (hits: number) => void;
  /** Pelastetulle laulettu säe ei kuluta taistelun lauluvoimaa. */
  care?: boolean;
}

export function gainSongPower(amount: number) {
  const { songGainMultiplier } = heroStats(campaignStore().get().player);
  g.songPower = Math.min(COMBAT.songMax, g.songPower + amount * songGainMultiplier);
}

export interface SongState {
  effect: number;
  id: SongId;
  /** Opetuskerta (null = laulu taistelussa). */
  lesson: SongLesson | null;
  /** Opetuksessa viimeksi näytetyn säkeen indeksi. */
  verseShown: number;
  /** Parannuslaulun tähän mennessä palauttama elämä. */
  healed: number;
  /** Voimistavan laulun tähän mennessä palauttama kestävyys. */
  restored: number;
  start: number; // reaaliaika
  /** Rytmipeli alkaa, kun lauluasento on otettu. */
  playAt: number;
  shown: boolean;
  notes: SongNote[];
  /** true = riimuun painettiin sen alueella (Louhen riimulle virhe), false = meni ohi, null = kesken. */
  results: (boolean | null)[];
  /** Yhden osuman paino: vaikutukset on säädetty kahdeksan riimun laululle. */
  hitWeight: number;
  /** Montako riimua on jo ilmestynyt radalle (rummunlyönti). */
  appeared: number;
  runes: HTMLDivElement[];
  zones: HTMLDivElement[];
  /** Kun kaikki riimut on arvioitu: hetki, jolloin loitsu laukeaa. */
  endAt: number;
}
export let songState: SongState | null = null;
/** Vihan Vimman vahinkokertoimen tunniste sankarin muuntimissa. */
export const FURY_MODIFIER = "song:fury";

/** Louhen ja bonusriimun merkit; omat riimut kulkevat RUNES-järjestyksessä. */
const KIND_RUNES: Record<Exclude<RuneKind, "own">, string> = { rival: "ᚦ", bonus: "ᛋ" };
/** Savutestin riimumäärät (`__game.songPattern`); null = kohtaamisen omat. */
let patternOverride: SongPattern | null = null;
export function setSongPattern(pattern: SongPattern | null) { patternOverride = pattern; }

export const RUNES = ["ᚠ", "ᚹ", "ᛃ", "ᛟ", "ᚱ", "ᛉ", "ᛏ", "ᛗ"];

// ---------- Laulun valinta ----------
// Laulunappi pysäyttää pelin kokonaan ja näyttää laulupaikat hahmon ympärillä. Laulu alkaa heti,
// kun paikka valitaan pikanäppäimellä tai napsauttamalla; laulunappi uudestaan peruu valinnan.
export let choosing = false;

/** Voimassa olevat laulupaikat: opeteltu laulu ilmestyy paikkaan kampanjan lipun mukaan. */
let slots: readonly (SongId | null)[] = SONG_SLOTS;
function refreshSlots() {
  slots = songSlots(campaignStore().get().engine.flags);
  slotEls.forEach((el, i) => {
    const id = slots[i] ?? null;
    el.className = "slot " + (id ?? "empty");
    (el.firstChild as HTMLElement).textContent = id ? SONGS[id].rune : "";
  });
}

export const slotEls: HTMLDivElement[] = SONG_SLOTS.map((id, i) => {
  const d = document.createElement("div");
  d.className = "slot " + (id ?? "empty");
  const rune = document.createElement("span");
  rune.textContent = id ? SONGS[id].rune : "";
  const label = document.createElement("small");
  d.append(rune, label);
  d.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); inputs.pickQueued = i; });
  $("choice").appendChild(d);
  return d;
});
export function songAvailable(id: SongId | null): id is SongId {
  if (id === null) return false;
  const flags = campaignStore().get().engine.flags;
  if (!songSlots(flags).includes(id) || g.encounter.songBlocked?.(id)) return false;
  if (heroAtPeace()) {
    if (id === "heal" && (!flags["archer.wounded"] || flags["archer.healed"] || flags["archer.dead"])) return false;
    // Rauhassa laulaa voi vain rauhan laulun (Pohjolan uni) tai laulun, jonka kohde on kuuluvilla (parannus jousineidolle).
    const def = SONGS[id];
    if (def.peaceful) return true;
    const listener = songListener(id);
    return !!def.peaceTargets && !!listener && def.peaceTargets.includes(listener.id);
  }
  const combatTargets = SONGS[id].combatTargets;
  if (combatTargets) {
    const listener = songListener(id);
    if (!listener || !combatTargets.includes(listener.id)) return false;
  }
  return !SONGS[id].needsEnemy || focusEnemy() !== null;
}

/** Osaako sankari yhtään laulua? Soturi ja metsästäjä aloittavat ilman. */
export function knowsSongs(): boolean {
  return songSlots(campaignStore().get().engine.flags).some((id) => id !== null);
}

/** Onko pelaajalla opittu laulu, jonka voi laulaa rauhassa? Muuten rauhassa ei avata laulurengasta turhaan. */
export function canSingAtPeace(): boolean {
  return songSlots(campaignStore().get().engine.flags).some((id) => id !== null && songAvailable(id));
}

/** Kuinka kaukaa hahmo kuulee laulun (m). Louhen karkotus vaatii, että laulaja on tämän matkan sisällä. */
export const SONG_AUDIENCE_RANGE = 6;

/**
 * Laulun kuulija: laulun oma rauhan kohde (parannuksella jousineito), jos se on kuuluvilla, muuten lähin
 * puhuteltava. Näin pihan koira tai kana vuoteen vieressä ei vie parannuslaulua neidolta.
 */
function songListener(id: SongId) {
  const fixed = g.encounter.songListener?.(id);
  const heard = fixed ? TALKABLES.find((t) => t.id === fixed) : undefined;
  if (heard) return heard;
  const targets = SONGS[id].peaceTargets;
  if (targets) {
    const target = nearestTalkable(g.player.pos, SONG_AUDIENCE_RANGE, TALKABLES.filter((t) => targets.includes(t.id)));
    if (target) return target;
  }
  return nearestTalkable(g.player.pos, SONG_AUDIENCE_RANGE);
}
export function openChoice() {
  choosing = true;
  clearInputs();
  setState(g.player, "idle");
  refreshSlots();
  slots.forEach((id, i) => {
    const key = codeLabel(bindings[SONG_SLOT_ACTIONS[i]].find((c) => c) ?? "");
    slotEls[i].classList.toggle("off", id !== null && !songAvailable(id));
    (slotEls[i].lastChild as HTMLElement).innerHTML = "";
    (slotEls[i].lastChild as HTMLElement).append(key === "–" ? "" : key, document.createElement("br"), id ? SONGS[id].name : t("song.empty"));
  });
  $("choiceHint").textContent = isTouch ? t("song.chooseTouch") : t("song.choose", { key: codeLabel(bindings.song.find((c) => c) ?? "") });
  $("choice").classList.remove("hidden");
  setSongLook(true);
  if (document.pointerLockElement) { g.choiceUnlock = true; document.exitPointerLock(); }
}
export function closeChoice() {
  choosing = false;
  inputs.pickQueued = null;
  $("choice").classList.add("hidden");
  setSongLook(false);
  clearInputs();
  if (!paused) lockPointer();
}
/** Asettelee laulupaikat hahmon ympärille ruudulla ja käsittelee valinnan. */
export const choiceP = new THREE.Vector3();
export function updateChoice() {
  const w = window.innerWidth, h = window.innerHeight;
  const toScreen = (y: number) => {
    choiceP.copy(g.player.pos).setY(g.player.pos.y + y).project(camera);
    return [(choiceP.x * 0.5 + 0.5) * w, (-choiceP.y * 0.5 + 0.5) * h];
  };
  const [cx, cy] = toScreen(1.0);
  const pxPerM = Math.abs(toScreen(0.5)[1] - toScreen(1.5)[1]);
  // Paikka on noin pään kokoinen, mutta aina niin iso, että siihen osuu hiirellä ja sormella.
  const size = Math.max(56, Math.min(110, pxPerM * 0.34));
  const r = Math.max(size * 2.1, Math.min(pxPerM * 1.35, Math.min(w, h) * 0.42));
  slotPositions(cx, cy, r).forEach(([x, y], i) => {
    const el = slotEls[i];
    el.style.left = `${Math.max(size / 2 + 4, Math.min(w - size / 2 - 4, x))}px`;
    el.style.top = `${Math.max(size / 2 + 4, Math.min(h - size - 20, y))}px`;
    el.style.width = el.style.height = `${size}px`;
    el.style.fontSize = `${size * 0.58}px`;
  });
  if (inputs.songQueued) { closeChoice(); return; }
  if (inputs.pickQueued !== null) {
    const id = slots[inputs.pickQueued] ?? null;
    inputs.pickQueued = null;
    if (songAvailable(id)) { closeChoice(); startSong(id); }
  }
}

/** Aloittaa tietäjän opettaman laulun harjoituksen. Harjoituksen päätyttyä dialogi avautuu uudelleen. */
export function startLesson(id: SongId, lesson: SongLesson) {
  startSong(id, lesson);
}

export function startSong(id: SongId, lesson: SongLesson | null = null) {
  const verses = SONGS[id].verses;
  if (!lesson?.care) g.songPower = 0; // voima kuluu kokonaan, kävi laululle miten tahansa
  sfx.startDrone();
  const tracks = [$("track0"), $("track1")];
  tracks.forEach((track) => track.replaceChildren());
  const playAt = g.realTime + SONG.intro;
  // Riimut tulevat pareittain, ja parien väliin arvotaan tauko (SONG.pairPause). Rata arvotaan riimuittain.
  const pattern = patternOverride ?? (lesson ? null : g.encounter.songPattern?.(id)) ?? {};
  const notes = songNotes({ own: verses.length, ...pattern }, playAt);
  const add = (cls: string, n: SongNote, text = "") => {
    const d = document.createElement("div");
    d.className = `${cls} ${n.kind}`;
    d.textContent = text;
    tracks[n.lane].appendChild(d);
    return d;
  };
  const zones = notes.map((n) => add("zone", n));
  const runes = notes.map((n) => add("rune", n, n.kind === "own" ? RUNES[n.order % RUNES.length] : KIND_RUNES[n.kind]));
  const ownCount = notes.filter((n) => n.kind === "own").length;
  const effect = lesson ? 1 : heroStats(campaignStore().get().player).songEffectMultiplier;
  songState = { id, effect, lesson, verseShown: -1, healed: 0, restored: 0, start: g.realTime, playAt, shown: false, notes, results: notes.map(() => null), hitWeight: BASE_RUNES / ownCount, appeared: 0, runes, zones, endAt: -1 };
  $("verse").textContent = "";
  beginSongArcs(id, verses);
  // Käräjäkivillä ja roviolla haalistus on kevyempi, jotta sininen savu ja tuli näkyvät väreissään.
  setSongLook(true, lesson && (id === "strength" || id === "burial") ? 0.4 : 1);
  $("song").classList.toggle("heal", id === "heal");
  $("song").classList.toggle("strength", id === "strength");
  $("song").classList.toggle("fury", id === "fury");
  $("songHint").textContent = [
    t(lesson?.care ? "care.hint" : id === "burial" ? "burial.songHint" : lesson ? "song.lesson.hint" : "song.rhythmHint"),
    notes.some((n) => n.kind === "rival") ? t("song.rivalHint") : "",
    notes.some((n) => n.kind === "bonus") ? t("song.bonusHint") : "",
  ].filter(Boolean).join(" ");
  setState(g.player, "idle");
  showMsg(SONGS[id].name, "", 1);
  if (!lesson) g.encounter.onPlayerSongStart?.(id, songListener(id)?.id ?? null);
}

/** Aika radan yläreunasta osumaviivalle nauhan nopeudella 1 (s): riimu näkyy yhtä kauan ikkunan koosta riippumatta. */
const LANE_LEAD = 1.67;
/** Riimun korkeuden puolikas (px, `.rune`): näin paljon ennen radan yläreunaa riimu alkaa näkyä. */
const RUNE_HALF = 20;

export let lastTick = -1;
export function updateSong() {
  const s = songState;
  if (!s) return;
  if (g.realTime < s.playAt) return; // lauluasento kesken: painallukset eivät vielä laske
  if (!s.shown) { s.shown = true; $("song").classList.remove("hidden"); }
  const lineY = $("track0").clientHeight * LANE_LINE;
  const pxPerSec = (lineY / LANE_LEAD) * SONG.speed;
  s.notes.forEach((n, i) => {
    if (songState !== s) return;
    const y = lineY - (n.at - g.realTime) * pxPerSec;
    const h = 2 * n.half * pxPerSec;
    if (i >= s.appeared && y >= -RUNE_HALF) { s.appeared = i + 1; sfx.songDrumBeat(); }
    s.runes[i].style.top = `${y}px`;
    s.zones[i].style.top = `${y - h / 2}px`;
    s.zones[i].style.height = `${h}px`;
    if (s.results[i] === null && g.realTime > n.at + n.half) judge(i, false);
  });
  if (songState !== s) return;
  // Opetuksessa tietäjä laulaa säkeen etukäteen: seuraava arvioimaton säe näkyy ruudulla.
  if (s.lesson) {
    const n = s.notes.find((note, i) => note.kind === "own" && s.results[i] === null)?.order ?? -1;
    const verse = SONGS[s.id].verses[n];
    if (verse && n !== s.verseShown) { s.verseShown = n; renderVerbatim($("verse"), verse); }
  }
  // Tikitys ennen jokaista riimua, johon pitää osua. Louhen riimusta tikitys ei houkuttele painamaan.
  const next = s.notes.findIndex((n, i) => s.results[i] === null && n.kind !== "rival" && n.at > g.realTime);
  if (next >= 0) {
    const tick = Math.floor((s.notes[next].at - g.realTime) / (beatGap() / 2));
    if (tick !== lastTick && tick <= 1) { sfx.tick(); lastTick = tick; }
  }
  // Väärälle radalle tai alueen ulkopuolelle osunut painallus vie seuraavan riimun (pressNote).
  for (const lane of inputs.beatsQueued) {
    const press = pressNote(s.notes, s.results, lane, g.realTime);
    if (press) judge(press.index, press.hit);
    if (songState !== s) return;
  }
  if (songState !== s) return;
  if (s.endAt < 0 && s.results.every((r) => r !== null)) s.endAt = g.realTime + SONG.outro;
  if (s.endAt >= 0 && g.realTime >= s.endAt) {
    const score = songScore(s.notes, s.results);
    const out = songOutcome(score.hits, s.effect, score.total);
    if (s.lesson) endLesson(s.id, s.lesson, out.success, baseHits(score.hits, score.total));
    else endSong(s.id, out.success, out.rootTime, score, s.id === "strength" ? s.restored : s.healed, out.dotPerSec);
  }
}

export function judge(i: number, hit: boolean) {
  const s = songState!;
  const note = s.notes[i];
  s.results[i] = hit;
  s.runes[i].classList.add(hit ? "hit" : "miss");
  s.zones[i].classList.add(hit ? "hit" : "miss");
  if (note.kind === "rival") {
    // Louhen riimu: osuma on virhe ja vie seuraavan oman riimun; ohi mennyt on oikein eikä soi.
    if (!hit) return;
    sfx.pluck(i + 1, false, note.lane);
    flash("#b0281c", 0.22);
    const lost = stolenNote(s.notes, s.results);
    if (lost < 0) return;
    s.notes[lost].stolen = true;
    s.runes[lost].classList.add("stolen");
    judge(lost, false);
    return;
  }
  sfx.pluck(i + 1, hit, note.lane);
  if (note.kind === "bonus") {
    if (hit) flash("#8fe08a", 0.14);   // voima palautuu vasta laulun päättyessä (endSong)
    return;
  }
  // Säe singahtaa kaarelleen sankarin ylle (kulta = osuma, tuhka = ohi). Nauhan yläpuolinen
  // säerivi on käytössä vain opetuksessa, jossa tietäjä laulaa seuraavan säkeen etukäteen.
  revealVerse(note.order, hit, note.lane);
  if (hit && s.id === "heal" && !s.lesson) {
    // Parannus tulee heti jokaisesta osumasta, joten katkennutkin laulu ehtii auttaa.
    const before = g.player.hp;
    g.player.hp = healOnHit(g.player.hp, g.player.stats.maxHp, s.effect * s.hitWeight);
    s.healed += g.player.hp - before;
    flash("#e8736a", 0.16);
  } else if (hit && s.id === "strength" && !s.lesson) {
    const before = g.player.stamina;
    g.player.stamina = staminaOnHit(g.player.stamina, g.player.stats.maxStamina, s.effect * s.hitWeight);
    s.restored += g.player.stamina - before;
    flash("#4a78d0", 0.16);
  } else if (hit) flash("#f0c766", 0.14);
  if (!s.lesson && g.encounter.onPlayerSongBeat?.(s.id, note.order + 1)) {
    closeSong(true);
    g.encounter.afterPlayerSongInterrupted?.();
  }
}

/** Sulkee laulun näkymän ja palauttaa ajan kulun. */
export function closeSong(instant = false) {
  songState = null;
  fadeSongArcs();
  sfx.stopDrone();
  $("song").classList.add("hidden");
  setSongLook(false);
  if (instant) g.timeScale = 1;
}

/**
 * Opetus päättyy: tulos lähetetään moottorille (`song.performed`, lesson), jonka sääntö antaa
 * laulun lipulla. Sen jälkeen tietäjän dialogi avataan uudelleen (onnistuessa "opetettu"-solmu).
 */
export function endLesson(id: SongId, lesson: SongLesson, success: boolean, hits: number) {
  closeSong();
  if (lesson.done) { lesson.done(hits); return; }
  g.encounter.onLessonEnd?.(id);
  const posted = worldRuntime().post({ type: "song.performed", songId: id, context: "lesson", success, hits, sceneId: ARENA });
  const messages = posted.result.messages;
  // Dialogi ensin: sen avaus tyhjentää ruudun viestin, joten tulos näytetään vasta sen jälkeen.
  talkTo(lesson.npcId, lesson.name);
  if (!posted.saved) showMsg(t("dialogue.saveFailed"), "", 2);
  else if (messages.length) showWorldMessages(messages, 2.6);
  else showMsg(t("song.lesson.failed"), t("song.lesson.failedSub"), 2.2);
}

export function endSong(id: SongId, success: boolean, rootTime: number, score: SongScore, restored: number, dotPerSec = 0) {
  const effect = songState?.effect ?? 1;
  const { hits, total } = score;
  closeSong();
  if (score.bonusHits > 0) gainSongPower(score.bonusHits * SONG.bonusPower);
  // Laulu kerrotaan moottorille. Lähin kuulija (esim. Louhi kalmistolla) kulkee mukana: sääntö
  // `louhi.banished` vaatii hänen olevan kuuluvilla.
  const listener = songListener(id);
  const posted = worldRuntime().post({
    type: "song.performed", songId: id, context: "cast", success, hits: baseHits(hits, total), sceneId: ARENA,
    ...(listener ? { nearNpcId: listener.id } : {}),
  });
  // Sääntöjen pyytämät toimet: hahmo poistuu kohtauksesta heti (pysyvyys tulee säännön asettamasta lipusta).
  for (const action of posted.result.actions) {
    if (action.kind === "removeNpc") {
      world.removeNpc(action.npcId);
      g.encounter.onNpcRemoved?.(action.npcId);
    }
    else if (action.kind === "npcState") world.setNpcState(action.npcId, action.state);
  }
  // Suo lauletaan lukitun tai lähimmän vastustajan alle.
  const target = id === "bog" ? focusEnemy() : null;
  if (id === "heal") {
    // Sääntöjen seuraus (jousineito paranee, laulu ei tepsinyt tai hän kuolee) menee laulun oman viestin edelle.
    const consequence = posted.saved ? posted.result.messages[0] : undefined;
    if (consequence) showMsg(t(consequence.text), consequence.sub ? t(consequence.sub) : "", 3.6);
    else if (hits > 0) showMsg(t("song.healSuccess"), t("song.healed", { hits, total, healed: Math.round(restored) }), 2.4);
    else showMsg(t("song.failed"), t("song.rhythmFailed"), 1.6);
  } else if (id === "strength") {
    if (hits > 0) showMsg(t("song.strengthSuccess"), t("song.strengthened", { hits, total, restored: Math.round(restored) }), 2.4);
    else showMsg(t("song.failed"), t("song.rhythmFailed"), 1.6);
  } else if (id === "fury") {
    if (success) {
      const seconds = baseHits(hits, total) * SONG.furySecondsPerHit * effect;
      g.player.mods = withModifier(g.player.mods, { id: FURY_MODIFIER, stat: "damageDealt", mul: SONG.furyDamage, until: g.gameTime + seconds });
      flash("#d8542a", 0.3);
      fx.shake = 0.2;
      showMsg(t("song.furySuccess"), t("song.furious", { hits, total, percent: Math.round((SONG.furyDamage - 1) * 100), seconds: seconds.toFixed(0) }), 2.4);
    } else showMsg(t("song.failed"), t("song.rhythmFailed"), 1.6);
  } else if (id === "sleep") {
    if (success) {
      const until = g.gameTime + SONG.sleepSlowSeconds * effect;
      for (const enemy of g.enemies) {
        enemy.tempoScale = Math.min(enemy.tempoScale, SONG.sleepSlowScale);
        enemy.tempoUntil = Math.max(enemy.tempoUntil, until);
      }
    }
    // Vaikutus tulee sääntöjen kautta (Louhen karkotus); ilman kuulijaa laulu vain kaikuu.
    if (success && posted.saved && posted.result.messages.length) {
      sfx.snowGust();
      fx.shake = 0.2;
      showWorldMessages(posted.result.messages, 3.6);
    }
    else if (success) showMsg(t("song.sleepSuccess"), t("song.sleepNoListener"), 2.4);
    else showMsg(t("song.failed"), t("song.rhythmFailed"), 1.6);
  } else if (success && target) {
    g.playerEngaged = true;
    if (isCampaignVisit()) campaignStore().update(state => rewardOnce(state, "song:bog", 15));
    target.state = "rooted";
    target.stateTime = 0;
    target.rootTime = rootTime;
    // Yli kaksi osumaa: suo myös vahingoittaa koko juuttumisen ajan.
    target.bogDot = dotPerSec > 0 ? { perSec: dotPerSec, left: rootTime, acc: 0 } : null;
    sfx.swamp();
    fx.shake = 0.25;
    const sub = dotPerSec > 0
      ? t("song.rootedDot", { hits, total, seconds: rootTime.toFixed(1), dps: dotPerSec.toFixed(1) })
      : t("song.rooted", { hits, total, seconds: rootTime.toFixed(1) });
    showMsg(t("song.bogSuccess"), sub, 2.4);
  } else {
    showMsg(t("song.failed"), t("song.rhythmFailed"), 1.6);
  }
  g.encounter.onPlayerSongEnd?.(id, success);
}

/** Vastustajan isku osui kesken laulun: loitsu raukeaa ja aika palaa heti normaaliksi. */
export function interruptSong() {
  const id = songState?.id;
  closeSong(true);
  showMsg(t("song.failed"), t("song.interrupted"), 1.6);
  if (id) g.encounter.onPlayerSongEnd?.(id, false);
}
