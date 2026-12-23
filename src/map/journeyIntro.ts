// Uuden matkan alustus kartan päällä ennen ensimmäistä 3D-kohtausta (kotirantaa): omistajan video tai lyhyt teksti.
import { t } from "../i18n";
import type { CampaignState } from "./campaign";
import { playIntroVideo } from "./introVideo";
import { HOME_SITE_ID } from "./sites";

/** Alustus näkyy, kunnes sankari on astunut kotirantaan. Ennen kotirantaa alkaneella matkalla paikkaa ei ole. */
export function shouldShowIntro({ world, engine }: Pick<CampaignState, "world" | "engine">): boolean {
  return engine.flags["home.arrived"] !== true
    && world.worldMinutes === 0
    && world.siteInstances.some(({ id }) => id === HOME_SITE_ID);
}

export interface JourneyIntro {
  open(): void;
  close(): void;
  readonly isOpen: boolean;
}

export function mountJourneyIntro(root: HTMLElement, options: { onStart: () => void }): JourneyIntro {
  const modal = document.createElement("div");
  modal.id = "journeyIntro";
  modal.className = "map-modal journey-intro hidden";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "introTitle");
  const paragraphs = (["intro.p1", "intro.p2", "intro.p3"] as const).map((key) => `<p>${t(key)}</p>`).join("");
  modal.innerHTML = `<div class="map-modal-card ending-card"><div class="ending-band" aria-hidden="true"></div>`
    + `<div class="ending-ornament" aria-hidden="true">◆ ❖ ◆</div><h2 id="introTitle">${t("intro.title")}</h2>`
    + `<div class="intro-story">${paragraphs}</div>`
    + `<div class="ending-actions"><button id="introStart" type="button">${t("intro.start")}</button></div>`
    + `<div class="ending-band" aria-hidden="true"></div></div>`;
  root.append(modal);
  const start = modal.querySelector<HTMLButtonElement>("#introStart")!;
  start.addEventListener("click", options.onStart);
  let playing = false;
  const setOpen = (open: boolean) => {
    modal.classList.toggle("hidden", !open);
    setInert(open);
    if (open) start.focus();
  };
  const setInert = (on: boolean) => root.querySelectorAll<HTMLElement>(".map-header, .map-layout, .map-footer").forEach((element) => { element.inert = on; });
  return {
    open: () => {
      if (playing) return;
      playing = playIntroVideo(root, {
        onDone: () => { playing = false; setInert(false); options.onStart(); },
        onFail: () => { playing = false; setOpen(true); },
      });
      if (playing) setInert(true);
      else setOpen(true);
    },
    close: () => setOpen(false),
    get isOpen() { return playing || !modal.classList.contains("hidden"); },
  };
}
