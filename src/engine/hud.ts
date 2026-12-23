import { AttackDef, COMBAT, StrikeStyle, angleBetween, canStrikeHeavy, chargeLevel, exhausted, makeAttack, shieldWearStage, strikeExtra } from "../combat";
import { t } from "../i18n";
import { heroStats } from "../progression";
import { songSlots } from "../songLogic";
import { xpLabel } from "../ui/heroProgress";
import { campaignStore } from "./store";
import type { OutMessage } from "../world/types";
import { Actor } from "./actor";
import { focusEnemy, lockTarget } from "./enemies";
import { paused } from "./loop";
import { $ } from "./dom";
import { foeOf } from "./foe";
import { isAlly } from "./allies";
import { aim, g } from "./state";
import { updateTensionMeter } from "./tension";
import { camera } from "./view";

// ---------- HUD ----------
const SITE_REVEAL_MESSAGE_SECONDS = 4.5;
let gainTimer = 0;
let levelTimer = 0;
let recentXp = 0;

/** Kokemuspalkki päivittyy vain tallennetuista tapahtumista. Älä peitä taisteluviestejä. */
export function initXpHud() {
  const store = campaignStore();
  function draw(stats: ReturnType<typeof heroStats>) {
    $("pxp").style.width = stats.xpRequired ? `${100 * stats.xpInLevel / stats.xpRequired}%` : "100%";
    $("pxpNum").textContent = xpLabel(stats);
  }
  draw(heroStats(store.get().player));
  store.subscribe((next, previous) => {
    const earned = next.player.xp - previous.player.xp;
    if (!earned) return;
    const stats = heroStats(next.player);
    draw(stats);
    if (earned < 0) return;
    recentXp += earned;
    $("xpGain").textContent = `+${recentXp} XP`;
    gainTimer = 2.5;
    const before = heroStats(previous.player);
    if (stats.level > before.level) {
      $("levelUp").textContent = t("hero.levelUp", {
        level: stats.level, hp: stats.hp - before.hp, sta: stats.stamina - before.stamina,
        points: stats.level - before.level,
      });
      levelTimer = 5;
    }
  });
}

export let msgTimer = 0;
export function showMsg(text: string, sub = "", dur = 1.6) {
  // Laulun aikana viesti on säekaarten sisällä; muuten tavallisella paikallaan.
  if ($("songArcs").classList.contains("hidden")) document.documentElement.style.removeProperty("--msg-top");
  $("msg").textContent = text;
  $("sub").textContent = sub;
  $("msg").style.opacity = "1";
  $("sub").style.opacity = "1";
  msgTimer = dur;
}

export function showWorldMessages(messages: readonly OutMessage[], seconds = 3) {
  const [first, ...rest] = messages;
  if (!first) return;
  const sub = first.sub ? [t(first.sub)] : [];
  for (const message of rest) {
    if (message.text !== first.text) sub.push(t(message.text));
    if (message.sub) sub.push(t(message.sub));
  }
  const hasReveal = messages.some((message) => message.text === "world.siteRevealed");
  showMsg(t(first.text), sub.join(" · "), hasReveal ? SITE_REVEAL_MESSAGE_SECONDS : seconds);
}
export function flash(color: string, strength: number) {
  const f = $("flash");
  f.style.background = color;
  f.style.transition = "none";
  f.style.opacity = String(strength);
  requestAnimationFrame(() => {
    f.style.transition = "opacity 0.35s";
    f.style.opacity = "0";
  });
}
/**
 * Vastustaja, jonka mittarit näytetään: lukittu tai lähin. Kaatunut jää näkyviin hetkeksi
 * (`FALLEN_METER_SECONDS`), jotta tyhjenevä palkki ehtii näkyä, ja poistuu sitten, vaikka
 * ruumis jäisi kentälle (väijytyksissä ruumiit jäävät pysyvästi).
 */
const FALLEN_METER_SECONDS = 1.5;
let shown: Actor | null = null;
let unfocusedSince = 0;
function shownEnemy(): Actor | null {
  const f = focusEnemy();
  if (f) {
    shown = f;
    unfocusedSince = g.gameTime;
  } else if (shown && (!g.corpses.some((c) => c.actor === shown) || g.gameTime - unfocusedSince > FALLEN_METER_SECONDS)) {
    shown = null;
  }
  return shown;
}

/**
 * Elämämittarin sykähdys suon vahinkotikin tahdissa: mittari muistaa, kenen tikkilaskuria se näytti,
 * ja välähtää, kun saman vastustajan laskuri kasvaa.
 */
const pulseSeen = new Map<HTMLElement, { a: Actor; n: number }>();
function pulseOnDot(el: HTMLElement, a: Actor | null) {
  if (!a) { pulseSeen.delete(el); return; }
  const seen = pulseSeen.get(el);
  pulseSeen.set(el, { a, n: a.dotPulse });
  if (!seen || seen.a !== a || seen.n === a.dotPulse) return;
  el.classList.remove("dotPulse");
  void el.offsetWidth; // animaatio alkaa alusta joka tikillä
  el.classList.add("dotPulse");
}

/** Pieni elämäpalkki jokaisen vastustajan pään päällä. Palkit kierrätetään: yksi elementti vastustajaa kohti. */
const foeBars: HTMLElement[] = [];
function updateFoeBars(locked: Actor | null) {
  const box = $("foeBars");
  // Liittolaisen palkki vain taistelun ajan, viimeisenä.
  const shown = g.enemies.length > 0 ? [...g.enemies, ...g.allies] : g.enemies;
  while (foeBars.length < shown.length) {
    const el = document.createElement("div");
    el.className = "foe";
    el.appendChild(document.createElement("i"));
    box.appendChild(el);
    foeBars.push(el);
  }
  foeBars.forEach((el, i) => {
    const e = shown[i];
    const p = e ? e.pos.clone().setY(e.pos.y + 1.92).project(camera) : null;
    const show = !!e && !!p && p.z < 1 && Math.abs(p.x) < 1.1;
    el.style.display = show ? "" : "none";
    if (!show || !e || !p) return;
    el.style.left = `${((p.x + 1) / 2) * innerWidth}px`;
    el.style.top = `${((1 - p.y) / 2) * innerHeight}px`;
    (el.firstChild as HTMLElement).style.width = `${(Math.max(0, e.hp) / e.stats.maxHp) * 100}%`;
    el.classList.toggle("ally", isAlly(e));
    el.classList.toggle("locked", e === locked);
    el.classList.toggle("striking", !isAlly(e) && (e.state === "windup" || e.state === "release"));
    pulseOnDot(el, e);
  });
}

/**
 * Varoitus iskusta, joka tulee näkökentän ulkopuolelta: nuoli ruudun keskustan ympärillä
 * osoittaa lyöjän suuntaan (alas = suoraan takaa).
 */
function updateRearWarn() {
  const el = $("rearWarn");
  const p = g.player;
  const e = p.state === "dead" ? null : g.enemies.find((x) => foeOf(x) === p && (x.state === "windup" || x.state === "release"));
  // Varoitetaan vain lyöjästä, jota ei näy ruudulla (kamera on sankarin takana ja näkee sivuillekin).
  const ndc = e ? e.pos.clone().setY(e.pos.y + 1.2).project(camera) : null;
  const show = !!e && !!ndc && (ndc.z > 1 || Math.abs(ndc.x) > 0.96);
  el.classList.toggle("hidden", !show);
  if (!show || !e) return;
  const rel = angleBetween(aim.yaw, Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z));
  // Positiivinen kulma on ruudulla vasemmalla.
  const r = Math.min(innerWidth, innerHeight) * 0.3;
  el.style.transform = `translate(${-Math.sin(rel) * r}px, ${-Math.cos(rel) * r}px) rotate(${-rel}rad)`;
}

/** Eläinvastustaja (karhu) vastustajan mittarissa: vain elämä, ei kestävyyttä eikä kilpeä. */
export interface CreatureMeter { name: string; hp: number; maxHp: number }
let creatureMeter: (() => CreatureMeter | null) | null = null;
/** Kohtaus asettaa eläimen mittarin (null poistaa). Taistelija menee aina eläimen edelle. */
export function setCreatureMeter(fn: (() => CreatureMeter | null) | null) { creatureMeter = fn; }

export function updateHud() {
  const foe = shownEnemy();
  const creature = foe ? null : creatureMeter?.() ?? null;
  // Ilman vastustajaa mittari on piilossa; tauolla se näkyy, jotta sen voi raahata paikalleen.
  $("meterEnemy").style.visibility = foe || creature || paused ? "" : "hidden";
  $("ename").textContent = foe ? foe.name : creature ? creature.name : "";
  $("php").style.width = `${(Math.max(0, g.player.hp) / g.player.stats.maxHp) * 100}%`;
  const eHp = foe ? foe.hp / foe.stats.maxHp : creature ? creature.hp / creature.maxHp : 0;
  $("ehp").style.width = `${Math.max(0, eHp) * 100}%`;
  pulseOnDot($("ehp").parentElement!, foe);
  // Lukuarvot: elämä pyöristetään ylöspäin (1 = vielä hengissä), kestävyys alaspäin (käytettävissä oleva).
  const num = (v: number, max: number, up: boolean) => `${up ? Math.ceil(Math.max(0, v)) : Math.floor(Math.max(0, v))} / ${Math.round(max)}`;
  $("phpNum").textContent = num(g.player.hp, g.player.stats.maxHp, true);
  // Lukitusmerkki lukitun vastustajan pään yläpuolella.
  const locked = lockTarget();
  const mark = $("lockMark");
  if (locked) {
    const p = locked.pos.clone().setY(locked.pos.y + 2.0).project(camera);
    const show = p.z < 1;
    mark.classList.toggle("hidden", !show);
    if (show) { mark.style.left = `${((p.x + 1) / 2) * innerWidth}px`; mark.style.top = `${((1 - p.y) / 2) * innerHeight}px`; }
  } else mark.classList.add("hidden");
  $("ehpNum").textContent = foe ? num(foe.hp, foe.stats.maxHp, true) : creature ? num(creature.hp, creature.maxHp, true) : "";
  updateFoeBars(locked);
  updateRearWarn();
  const staminaBar = (id: string, a: Actor | null) => {
    $(id + "Num").textContent = a ? num(a.stamina, a.stats.maxStamina, false) : "";
    $(id).style.width = a ? `${(a.stamina / a.stats.maxStamina) * 100}%` : "0%";
    $(id).parentElement!.classList.toggle("spent", !!a && a.state !== "dead" && exhausted(a.stamina));
  };
  staminaBar("psta", g.player);
  staminaBar("esta", foe);
  // Eläimen kestävyys on loputon: palkkia ei näytetä.
  $("esta").parentElement!.style.visibility = creature ? "hidden" : "";
  const s = $("psong");
  s.style.width = `${(g.songPower / COMBAT.songMax) * 100}%`;
  s.classList.toggle("full", g.songPower >= COMBAT.songMax);
  $("songReady").textContent = g.songPower >= COMBAT.songMax && songSlots(campaignStore().get().engine.flags).some(Boolean) ? t("hud.ready") : "";

  // Kilpien kesto.
  const shieldBar = (id: string, a: Actor | null) => {
    const wrap = $(id).parentElement!;
    wrap.style.visibility = a && a.fighter.look.loadout === "sword_shield" ? "visible" : "hidden";
    $(id).style.width = a && a.shield ? `${(a.shieldHp / a.shield.durability) * 100}%` : "0%";
    // Iso lovi näkyy samasta rajasta, jonka alle kilpeä ei enää oteta vaihtokaupassa.
    $(id).classList.toggle("worn", !!a && !!a.shield && shieldWearStage(a.shieldHp / a.shield.durability) >= 3);
  };
  shieldBar("pshield", g.player);
  shieldBar("eshield", foe);

  // Viritysmittari: täyttyy, kun iskunappi on pohjassa. Täysi = raskas isku viritetty.
  const p = g.player;
  let charge = 0;
  if (p.state === "windup" && p.attack.kind !== "bash") {
    charge = p.charging ? chargeLevel(p.stateTime, heavyOf(p)) : p.attack.weight === "heavy" ? 1 : 0;
  } else if (p.state === "release" && p.attack.weight === "heavy") charge = 1;
  // Jos voimat eivät riitä raskaaseen lyöntiin, mittari ei täyty.
  const tooTired = p.state === "windup" && p.charging && !canStrikeHeavy(p.stamina, strikeExtra(p.weapon, p.strikeChain, g.gameTime));
  if (tooTired) charge = Math.min(charge, 0.6);
  $("charge").classList.toggle("on", charge > 0.12);
  $("charge").classList.toggle("full", charge >= 1);
  $("chargeFill").style.width = `${charge * 100}%`;
  $("chargeLabel").textContent = charge >= 1 ? `${STYLE_NAME[p.attack.kind]} · ${t("hud.heavy")}` : charge > 0 ? `${STYLE_NAME[p.attack.kind]}${tooTired ? ` · ${t("hud.tooTired")}` : ""}` : "";

  // Jousen (myöhemmin heittoaseiden) jännitys; järjestettäessä mittari näkyy tyhjänä.
  updateTensionMeter($("hud").classList.contains("arrange"));

  // Vastustajan tuleva isku ja oma torjunta-asento tekstinä.
  // Vihje näytetään siitä vastustajasta, joka on lyömässä (vain yksi lyö kerrallaan).
  const e = g.enemies.find((x) => x.state === "windup") ?? null;
  $("cue").textContent = e && e.state === "windup" ? `${STYLE_ICON[e.attack.kind]} ${STYLE_NAME[e.attack.kind]}${e.attack.weight === "heavy" ? ` (${t("hud.heavy")})` : ""}` : "";
  $("pstance").textContent = p.state !== "dead" && exhausted(p.stamina) ? t("hud.exhausted")
    : p.state === "block" && !p.shield ? t("hud.blockStance", { stance: BLOCK_NAME[p.stance] })
      : g.running && g.sneaking && p.state !== "dead" ? t("hud.sneaking") : "";
}
export const STYLE_NAME: Record<AttackDef["kind"], string> = { overhead: t("strike.overhead"), slash: t("strike.slash"), thrust: t("strike.thrust"), bash: t("strike.bash") };
export const STYLE_ICON: Record<AttackDef["kind"], string> = { overhead: "↓", slash: "→", thrust: "•", bash: "◐" };
export const BLOCK_NAME: Record<StrikeStyle, string> = { overhead: t("block.overhead"), slash: t("block.slash"), thrust: t("block.thrust") };
export function heavyOf(a: Actor) { return makeAttack(a.weapon, a.attack.kind === "bash" ? "slash" : a.attack.kind, "heavy"); }

/** Viesti häipyy, kun sen aika on kulunut. */
export function tickMsg(realDt: number, covered = false) {
  if (!paused && g.running && !covered) {
    if (gainTimer > 0 && (gainTimer -= realDt) <= 0) {
      $("xpGain").textContent = "";
      recentXp = 0;
    }
    if (levelTimer > 0 && (levelTimer -= realDt) <= 0) $("levelUp").textContent = "";
  }
  if (msgTimer <= 0) return;
  msgTimer -= realDt;
  if (msgTimer <= 0) { $("msg").style.opacity = "0"; $("sub").style.opacity = "0"; }
}
