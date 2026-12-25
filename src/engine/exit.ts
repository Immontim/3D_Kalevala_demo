// Polunsuusta poistuminen: kun sankari kävelee polunsuuhun, ruutu häipyy mustaksi noin sekunnissa
// PELIN JATKUESSA (vihollinen voi vielä lyödä). Kuolema häivytyksen aikana peruu poistumisen.
// Häivytys kulkee oikeassa ajassa (realDt), joten laulun hidastus ei venytä sitä.
import { parseAppRoute } from "../app/route";
import { t } from "../i18n";
import { exitCrossed, nearestExit, type MapDir, type SceneExit } from "../sceneLayout";
import { LAYOUT as SCENE_LAYOUT } from "../world";
import { showMsg } from "./hud";
import { postLeftBehind, returnToMap } from "./leave";
import { g } from "./state";

export const EXIT_FADE_SECONDS = 1.0;
const HINT_NEAR = 6;
const HINT_RESET = 10;

const LAYOUT = SCENE_LAYOUT;
/** Polunsuun karttasuunta. Oletuksena layoutin `mapDir`; väijytys ratkaisee sen kulkusuunnasta (scene3d.ts). */
let resolveMapDir: (exit: SceneExit) => MapDir | null = (exit) => exit.mapDir;
export function setExitMapDir(fn: (exit: SceneExit) => MapDir | null) { resolveMapDir = fn; }
let fade = 0;
let active: SceneExit | null = null;
let finished = false;
// Sankari aloittaa polunsuun sisäpuolelta (sceneLayout.ENTRY_INSET): vihje tulee vasta, kun hän on käynyt
// kauempana (HINT_RESET) ja palaa polunsuulle, ei heti kohtauksen alussa.
let hintShown = true;
let overlay: HTMLElement | null = null;

function fadeEl(): HTMLElement | null {
  if (overlay || typeof document === "undefined") return overlay;
  overlay = document.getElementById("exitFade");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "exitFade";
    document.body.appendChild(overlay);
  }
  return overlay;
}

/** Musta peite: poistuminen, kaatuminen ja herääminen käyttävät samaa. */
export function setOpacity(v: number) {
  const el = fadeEl();
  if (el) el.style.opacity = String(v);
}

function cancel() {
  fade = 0;
  active = null;
  setOpacity(0);
}

/** Kutsutaan joka pelin askeleella, kun peli käy eikä ole tauolla, dialogissa tai laulun valinnassa. */
export function updateExit(realDt: number, fallback: () => void) {
  if (finished) return;
  if (g.gameOver) { if (active || fade > 0) cancel(); return; }
  const p = g.player.pos;
  const hit = exitCrossed(LAYOUT, p.x, p.z);
  if (!hit) {
    if (active) cancel();
    const near = nearestExit(LAYOUT, p.x, p.z);
    if (near) {
      if (!hintShown && near.distance < HINT_NEAR) { hintShown = true; showMsg(t("exit.near"), "", 2); }
      else if (hintShown && near.distance > HINT_RESET) hintShown = false;
    }
    return;
  }
  active = hit;
  hintShown = true;
  fade = Math.min(EXIT_FADE_SECONDS, fade + realDt);
  setOpacity(fade / EXIT_FADE_SECONDS);
  if (fade < EXIT_FADE_SECONDS) return;
  finished = true;
  const route = parseAppRoute(location.href);
  if (route.mode === "scene" && route.returnToMap) {
    postLeftBehind();
    returnToMap(route.scene, resolveMapDir(hit));
  } else {
    finished = false;
    cancel();
    fallback();
  }
}

/** Savutestejä varten. */
export function exitState() {
  return { fading: active !== null, fade: +fade.toFixed(2), exit: active?.id ?? null, finished };
}
