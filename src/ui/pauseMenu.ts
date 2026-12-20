// Taukoikkuna: näppäinten vaihto, säätövälilehti ja siirrettävät mittarit.
import { ACTIONS, Bindings, DEFAULT_BINDINGS, RESERVED, SLOTS, assign, clearSlot, cloneBindings, codeLabel, mouseCode } from "../bindings";
import { $ } from "../engine/dom";
import { bindings, setBindings } from "../engine/input";
import { getLanguage, t } from "../i18n";
import { paused, restart, resume } from "../engine/loop";
import { bindUi } from "../engine/state";
import { DEFAULTS, FIELDS, TUNE_STORE, applyChanges, changedValues, exportTuning, parseTuningText } from "../tuning";
import { heroStats, tunedMaximum } from "../progression";
import { VERSION } from "../version";
import { audioControls } from "./audioControls";
import { mountInventoryView, type InventoryView } from "./inventoryView";
import { campaignStore } from "../engine/store";
import { combatLoadout, gloveColour, isSkyIron } from "../map/campaign";
import { PLAYER_LOOK, heroAtPeace, refreshHeroLook } from "../engine/hero";
import { sceneLoadout } from "../world";
import { parseAppRoute } from "../app/route";
import { postLeftBehind, returnToMap } from "../engine/leave";
import { questJournalEntries } from "../world/questJournal";
import { mountQuestJournal, type QuestJournalView } from "./questJournalView";

// ---------- Asetusikkuna: näppäinten vaihto ----------

export function renderBinds(note = "") {
  const rootEl = $("binds");
  rootEl.textContent = "";
  for (const { id, label } of ACTIONS) {
    const row = document.createElement("div");
    row.className = "bindrow";
    const name = document.createElement("span");
    name.textContent = label;
    row.appendChild(name);
    for (let slot = 0; slot < SLOTS; slot++) {
      const b = document.createElement("button");
      const listening = bindUi.capture?.action === id && bindUi.capture.slot === slot;
      b.className = "bind" + (listening ? " listening" : "") + (bindings[id][slot] ? "" : " empty");
      b.textContent = listening ? t("bindings.press") : codeLabel(bindings[id][slot]);
      b.addEventListener("click", () => {
        // Sama klikkaus, jolla hiiren nappi juuri sidottiin, ei avaa kuuntelua uudelleen.
        if (performance.now() - bindUi.endedAt < 350) return;
        bindUi.capture = { action: id, slot };
        renderBinds();
      });
      row.appendChild(b);
    }
    rootEl.appendChild(row);
  }
  $("bindNote").textContent = note || (bindUi.capture ? t("bindings.capture") : t("bindings.choose"));
}
export function endCapture(next: Bindings | null, note = "") {
  if (next) setBindings(next);
  bindUi.capture = null;
  bindUi.endedAt = performance.now();
  renderBinds(note);
}

// ---------- Säätövälilehti ----------
// Luonnos on polku → arvo ja sisältää vain oletuksista poikkeavat arvot. Kentät ja tekstialue
// näyttävät saman luonnoksen. Mikään ei muutu pelissä ennen kuin luonnos otetaan käyttöön;
// silloin se tallennetaan selaimen muistiin ja kohtaus alkaa alusta.
export let tuneDraft = new Map<string, number>();
export const tuneInputs = new Map<string, HTMLInputElement>();
export const tuneText = $("tuneJson") as HTMLTextAreaElement;
export const fmtValue = (v: number) => String(+v.toFixed(4));

const preview = document.createElement("output");
const levelOne = heroStats({ xp: 0, attributes: { strength: 1, resilience: 1, will: 1 }, discoveries: [] });

export function buildTuneFields() {
  const rootEl = $("tuneFields");
  let group = "";
  for (const f of FIELDS) {
    if (f.group !== group) {
      group = f.group;
      const h = document.createElement("h3");
      h.textContent = group;
      rootEl.appendChild(h);
      if (group === t("tune.group.hero") || group === t("tune.group.urho")) {
        const hero = group === t("tune.group.hero");
        const hint = document.createElement("p");
        hint.textContent = t(hero ? "tune.heroHint" : "tune.ranks");
        rootEl.appendChild(hint);
        if (hero) rootEl.appendChild(preview);
      }
    }
    const def = DEFAULTS.get(f.path)!;
    const row = document.createElement("label");
    row.className = "tunerow";
    const name = document.createElement("span");
    name.textContent = f.label;
    const input = document.createElement("input");
    input.type = "number";
    input.min = String(f.min);
    input.max = String(f.max);
    input.step = String(f.step);
    row.title = t("tune.defaultTitle", { default: fmtValue(def), min: f.min, max: f.max, path: f.path });
    const read = (final: boolean) => {
      const raw = input.valueAsNumber;
      if (!Number.isFinite(raw)) { if (final) refreshTune(); return; } // kenttä on kesken tai tyhjä
      const v = final ? Math.max(f.min, Math.min(f.max, raw)) : raw;
      if (Math.abs(v - def) < 1e-9) tuneDraft.delete(f.path);
      else tuneDraft.set(f.path, v);
      refreshTune(final ? undefined : input);
    };
    input.addEventListener("input", () => read(false));
    input.addEventListener("change", () => read(true)); // kentästä poistuttaessa arvo rajataan sallittuun väliin
    row.append(name, input);
    rootEl.appendChild(row);
    tuneInputs.set(f.path, input);
  }
}

export function sameDraft(a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>) {
  if (a.size !== b.size) return false;
  for (const [k, v] of a) if (Math.abs((b.get(k) ?? NaN) - v) > 1e-9) return false;
  return true;
}

/** Päivittää kentät, tekstin ja tilarivin luonnoksesta. skip = kenttä, johon käyttäjä juuri kirjoittaa. */
export function refreshTune(skip?: HTMLInputElement | HTMLTextAreaElement, note = "") {
  for (const [path, input] of tuneInputs) {
    if (input !== skip) input.value = fmtValue(tuneDraft.get(path) ?? DEFAULTS.get(path)!);
    input.classList.toggle("changed", tuneDraft.has(path));
  }
  const draft = (path: string) => tuneDraft.get(path) ?? DEFAULTS.get(path)!;
  preview.value = t("tune.preview", {
    hp: fmtValue(tunedMaximum(levelOne.hp, draft("characters.hero.hp"))),
    stamina: fmtValue(tunedMaximum(levelOne.stamina, draft("characters.hero.stamina"))),
  });
  if (skip !== tuneText) tuneText.value = exportTuning(VERSION, tuneDraft);
  const pending = !sameDraft(tuneDraft, changedValues());
  $("tuneApply").classList.toggle("pending", pending);
  const count = tuneDraft.size === 0 ? t("tune.allDefault") : t("tune.changedCount", { count: tuneDraft.size });
  $("tuneNote").textContent = note || `${count} ${pending ? t("tune.pending") : t("tune.active")}`;
}

/** Kulmaan merkki, kun pelataan muilla kuin oletusarvoilla. */
export function showTunedBadge() {
  const n = changedValues().size;
  $("tuned").textContent = n > 0 ? t("tune.badge", { count: n }) : "";
}

export function openTune() {
  tuneDraft = new Map(changedValues());
  refreshTune();
}

export type PauseTab = "binds" | "audio" | "tune" | "inventory" | "journal";
let pauseInventoryView: InventoryView | null = null;
let pauseJournalView: QuestJournalView | null = null;

export function showTab(tab: PauseTab) {
  if (tab === "inventory") pauseInventoryView?.render();
  if (tab === "journal") pauseJournalView?.render(questJournalEntries(campaignStore().get(), getLanguage()), true);
  for (const name of ["Binds", "Audio", "Tune", "Inventory", "Journal"] as const) {
    const active = name.toLowerCase() === tab;
    $(`pane${name}`).classList.toggle("hidden", !active);
    $(`tab${name}`).classList.toggle("on", active);
  }
  $("pause").classList.toggle("showing-inventory", tab === "inventory");
  $("pause").classList.toggle("showing-journal", tab === "journal");
}

// Mittarit (oma, vastustajan ja jännitys) voi tauon aikana raahata haluamaansa kohtaan. Paikka on siirtymä
// oletuspaikasta pikseleinä ja tallentuu selaimen muistiin.
export const METER_STORE = "laulun-miekka.meters.v1";
export const meterOff: Record<string, { x: number; y: number }> = { meterPlayer: { x: 0, y: 0 }, meterEnemy: { x: 0, y: 0 }, meterTension: { x: 0, y: 0 } };
let metersUnlocked = false;

/** Mittarit ovat tauolla oletuksena lukossa ja dialogin alla. */
export function setMetersUnlocked(unlocked: boolean) {
  metersUnlocked = unlocked;
  $("hud").classList.toggle("arrange", unlocked);
  const toggle = $("toggleMeters");
  toggle.textContent = t(unlocked ? "pause.lockMeters" : "pause.unlockMeters");
  toggle.setAttribute("aria-pressed", String(unlocked));
}

export function placeMeters(save = false) {
  for (const id of Object.keys(meterOff)) {
    const el = $(id), o = meterOff[id];
    // Mittari pysyy kokonaan ruudulla, vaikka ikkunan koko muuttuisi.
    el.style.transform = "";
    const r = el.getBoundingClientRect();
    o.x = Math.max(-r.left, Math.min(window.innerWidth - r.right, o.x));
    o.y = Math.max(-r.top, Math.min(window.innerHeight - r.bottom, o.y));
    el.style.transform = o.x || o.y ? `translate(${o.x}px, ${o.y}px)` : "";
  }
  if (save) { try { localStorage.setItem(METER_STORE, JSON.stringify(meterOff)); } catch { /* muisti ei käytössä */ } }
}

export function initPauseMenu() {
  // Kuuntelu sieppaa seuraavan painalluksen ennen pelin omia käsittelijöitä.
  window.addEventListener("keydown", (e) => {
    if (!bindUi.capture) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.code === "Escape") endCapture(null);
    else if (e.code === "Delete" || e.code === "Backspace") endCapture(clearSlot(bindings, bindUi.capture.action, bindUi.capture.slot));
    else if (RESERVED.includes(e.code)) endCapture(null, t("bindings.reserved", { key: codeLabel(e.code) }));
    else endCapture(assign(bindings, bindUi.capture.action, bindUi.capture.slot, e.code));
  }, true);
  window.addEventListener("mousedown", (e) => {
    if (!bindUi.capture) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    endCapture(assign(bindings, bindUi.capture.action, bindUi.capture.slot, mouseCode(e.button)));
  }, true);
  $("resetBinds").addEventListener("click", () => {
    if (performance.now() - bindUi.endedAt < 350) return;
    endCapture(cloneBindings(DEFAULT_BINDINGS), t("bindings.restored"));
  });
  renderBinds();

  $("paneAudio").append(audioControls());
  $("tabAudio").addEventListener("click", () => showTab("audio"));
  $("tabBinds").addEventListener("click", () => showTab("binds"));
  $("tabTune").addEventListener("click", () => showTab("tune"));
  $("tabInventory").addEventListener("click", () => showTab("inventory"));
  $("tabJournal").addEventListener("click", () => showTab("journal"));
  pauseJournalView = mountQuestJournal($("questJournalPause"), {
    onSite(site) {
      const route = parseAppRoute(location.href);
      if (route.mode !== "scene") return;
      postLeftBehind();
      returnToMap(route.scene, null, site.id);
    },
  });

  const inventoryView = mountInventoryView($("pauseInventory"), {
    getState: () => campaignStore().get(),
    editable: heroAtPeace,
    allowDiscard: heroAtPeace,
    commit(next) {
      return campaignStore().update(() => next).ok;
    },
    onChange(state, change) {
      if (change === "stack" || change === "attributes") return;
      const loadout = combatLoadout(state.player.equipment);
      if (!loadout) return;
      PLAYER_LOOK.loadout = sceneLoadout(loadout);
      PLAYER_LOOK.skyIron = isSkyIron(state.player.equipment);
      PLAYER_LOOK.female = state.player.gender === "female";
      PLAYER_LOOK.helmet = state.player.equipment.head === "iron_helmet";
      PLAYER_LOOK.ringMail = state.player.equipment.torso !== null;
      PLAYER_LOOK.greaves = state.player.equipment.legs === "iron_greaves";
      PLAYER_LOOK.shoes = state.player.equipment.feet === "leather_shoes";
      PLAYER_LOOK.gloves = gloveColour(state.player.equipment);
      refreshHeroLook();
    },
  });
  pauseInventoryView = inventoryView;
  campaignStore().subscribe(() => inventoryView.render());

  tuneText.addEventListener("input", () => {
    const parsed = parseTuningText(tuneText.value);
    if ("error" in parsed) { $("tuneNote").textContent = t("tune.cannotRead", { error: parsed.error }); return; }
    tuneDraft = parsed.values;
    const notes: string[] = [];
    if (parsed.rejected.length) notes.push(t("tune.rejected", { paths: parsed.rejected.join(", ") }));
    if (parsed.clamped.length) notes.push(t("tune.clamped", { paths: parsed.clamped.join(", ") }));
    refreshTune(tuneText, notes.join(" "));
  });

  $("tuneApply").addEventListener("click", () => {
    applyChanges(tuneDraft);
    try {
      if (changedValues().size > 0) localStorage.setItem(TUNE_STORE, exportTuning(VERSION));
      else localStorage.removeItem(TUNE_STORE);
    } catch { /* muisti ei käytössä: arvot ovat voimassa tämän istunnon */ }
    showTunedBadge();
    openTune();
    restart();
    resume();
  });

  $("tuneCopy").addEventListener("click", async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(tuneText.value); ok = true; } catch { /* leikepöytä ei sallittu: kokeillaan valintaa */ }
    if (!ok) { tuneText.select(); ok = document.execCommand("copy"); }
    refreshTune(tuneText, ok ? t("tune.copied") : t("tune.copyFailed"));
  });

  $("tuneReset").addEventListener("click", () => {
    tuneDraft = new Map();
    refreshTune();
  });

  buildTuneFields();
  showTunedBadge();

  // Taukoikkunan voi raahata sivuun, esimerkiksi kuvakaappausta varten. Siirretty ikkuna
  // poistaa myös ruudun tummennuksen. Paikka säilyy seuraavaan taukoon.
  {
    const overlay = $("pause");
    const panel = overlay.querySelector(".panel") as HTMLElement;
    const off = { x: 0, y: 0 };
    let drag: { x: number; y: number; ox: number; oy: number } | null = null;
    panel.addEventListener("pointerdown", (e) => {
      if (bindUi.capture || (e.target as HTMLElement).closest("button, input, textarea, label")) return;
      drag = { x: e.clientX, y: e.clientY, ox: off.x, oy: off.y };
      panel.setPointerCapture(e.pointerId);
    });
    panel.addEventListener("pointermove", (e) => {
      if (!drag) return;
      // Ikkunasta jää aina kaistale näkyviin, jotta sen saa takaisin.
      const maxX = (window.innerWidth + panel.offsetWidth) / 2 - 80;
      const maxY = (window.innerHeight + panel.offsetHeight) / 2 - 60;
      off.x = Math.max(-maxX, Math.min(maxX, drag.ox + e.clientX - drag.x));
      off.y = Math.max(-maxY, Math.min(maxY, drag.oy + e.clientY - drag.y));
      panel.style.left = `${off.x}px`;
      panel.style.top = `${off.y}px`;
      overlay.classList.toggle("moved", off.x !== 0 || off.y !== 0);
    });
    const drop = () => { drag = null; };
    panel.addEventListener("pointerup", drop);
    panel.addEventListener("pointercancel", drop);
  }

  try {
    const saved = JSON.parse(localStorage.getItem(METER_STORE) ?? "null") as Record<string, { x?: unknown; y?: unknown }> | null;
    for (const id of Object.keys(meterOff)) {
      const s = saved?.[id];
      if (s && Number.isFinite(s.x) && Number.isFinite(s.y)) meterOff[id] = { x: s.x as number, y: s.y as number };
    }
  } catch { /* rikkinäinen tallennus: oletuspaikat */ }
  for (const id of Object.keys(meterOff)) {
    const el = $(id);
    let drag: { x: number; y: number; ox: number; oy: number } | null = null;
    el.addEventListener("pointerdown", (e) => {
      if (!paused || !metersUnlocked) return;
      drag = { x: e.clientX, y: e.clientY, ox: meterOff[id].x, oy: meterOff[id].y };
      el.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    el.addEventListener("pointermove", (e) => {
      if (!drag || !paused || !metersUnlocked) return;
      meterOff[id] = { x: drag.ox + e.clientX - drag.x, y: drag.oy + e.clientY - drag.y };
      placeMeters();
    });
    const drop = () => { if (drag) { drag = null; placeMeters(true); } };
    el.addEventListener("pointerup", drop);
    el.addEventListener("pointercancel", drop);
  }
  $("resetMeters").addEventListener("click", () => {
    for (const id of Object.keys(meterOff)) meterOff[id] = { x: 0, y: 0 };
    placeMeters(true);
  });
  $("toggleMeters").addEventListener("click", () => setMetersUnlocked(!metersUnlocked));
  window.addEventListener("resize", () => placeMeters());
  setMetersUnlocked(false);
  placeMeters();
}
