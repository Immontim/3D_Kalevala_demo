// Taustan ja sankarin valinta kartan päällä ennen matkan alustusta. Omistajan taustakuvat ovat vapaaehtoisia:
// assets/backgrounds/{sage,warrior,hunter}.webp (tai .jpg/.png) korvaa kortin piirroksen.
import { t } from "../i18n";
import type { HeroBackground } from "../progression";
import { HERO_BACKGROUNDS } from "./background";
import type { PlayerGender } from "./campaign";

const IMAGES = import.meta.glob("../../assets/backgrounds/*.{webp,jpg,png}", { query: "?url", import: "default", eager: true }) as Record<string, string>;
const imageOf = (id: HeroBackground) => Object.entries(IMAGES).find(([path]) => path.includes(`/${id}.`))?.[1];

/** Kalliomaalauksen tapaan piirretyt tunnukset, jos kuvaa ei ole. */
const EMBLEMS: Record<HeroBackground, string> = {
  // Laulaja kädet koholla, kantele ja laulun kaaret
  sage: `<circle cx="60" cy="22" r="8"/><path d="M60 30v34M60 38 36 22M60 38l24-16M60 64 46 96M60 64l14 32"/><path d="M18 60q-10-18 4-34M102 60q10-18-4-34M8 66Q-8 40 12 16M112 66q16-26-4-50"/><path d="M38 82h44l-6 12H44zM44 86h32M46 90h28"/>`,
  // Kypäräpäinen soturi, miekka ja pyöreä kilpi
  warrior: `<path d="M52 24q8-18 16 0zM60 6v6"/><circle cx="60" cy="28" r="7"/><path d="M60 35v32M60 42 88 34M60 42 34 52M60 67 48 98M60 67l12 31"/><path d="M88 42V4M81 32h14"/><circle cx="28" cy="56" r="17"/><circle cx="28" cy="56" r="4"/>`,
  // Hirvi ja keihäsmies
  hunter: `<circle cx="22" cy="38" r="6"/><path d="M22 44v26M22 70 14 96M22 70l8 26M22 50l18 2M8 58l44-14"/><path d="M62 60h36M62 60l-4 32M70 60l2 32M92 60l-2 32M98 60l6 32M62 60 54 42l-10 4M54 42V26M54 32l-12-8M54 30l14-10M48 28v-8M62 24v-8"/>`,
};

export interface BackgroundChoice {
  open(gender: PlayerGender): void;
  close(): void;
  readonly isOpen: boolean;
}

export function mountBackgroundChoice(root: HTMLElement, options: { onChoose(background: HeroBackground, gender: PlayerGender): void }): BackgroundChoice {
  let background: HeroBackground | null = null;
  let gender: PlayerGender = "male";
  const modal = document.createElement("div");
  modal.id = "backgroundChoice";
  modal.className = "map-modal hidden";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "backgroundTitle");
  const cards = HERO_BACKGROUNDS.map((id) => {
    const image = imageOf(id);
    const picture = image ? `<img src="${image}" alt="">`
      : `<svg viewBox="-6 0 132 102" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${EMBLEMS[id]}</g></svg>`;
    return `<button type="button" class="background-card" data-background="${id}" aria-pressed="false"><span class="background-picture">${picture}</span>`
      + `<strong>${t(`background.${id}`)}</strong><span>${t(`background.${id}.story`)}</span>`
      + `<b>${t(`background.${id}.bonus`)}</b><em>${t(`background.${id}.gear`)}</em></button>`;
  }).join("");
  const genders = (["male", "female"] as const).map((id) => `<button type="button" class="map-choice gender-choice" data-hero="${id}" aria-pressed="false">`
    + `<span class="gender-face gender-face-${id}" aria-hidden="true"></span><span>${t(`map.gender.${id}`)}</span></button>`).join("");
  modal.innerHTML = `<div class="map-modal-card ending-card background-choice"><div class="ending-band" aria-hidden="true"></div>`
    + `<h2 id="backgroundTitle">${t("background.title")}</h2><p class="ending-subtitle">${t("background.help")}</p>`
    + `<div class="map-choice-row" role="group" aria-label="${t("background.hero")}">${genders}</div>`
    + `<div class="background-cards">${cards}</div>`
    + `<div class="ending-actions"><button id="backgroundStart" type="button" disabled>${t("background.start")}</button></div>`
    + `<div class="ending-band" aria-hidden="true"></div></div>`;
  root.append(modal);
  const start = modal.querySelector<HTMLButtonElement>("#backgroundStart")!;
  const render = () => {
    const mark = (button: HTMLButtonElement, on: boolean) => { button.classList.toggle("on", on); button.setAttribute("aria-pressed", String(on)); };
    modal.querySelectorAll<HTMLButtonElement>("[data-background]").forEach((b) => mark(b, b.dataset.background === background));
    modal.querySelectorAll<HTMLButtonElement>("[data-hero]").forEach((b) => mark(b, b.dataset.hero === gender));
    start.disabled = background === null;
  };
  modal.querySelectorAll<HTMLButtonElement>("[data-background]").forEach((b) => b.addEventListener("click", () => { background = b.dataset.background as HeroBackground; render(); }));
  modal.querySelectorAll<HTMLButtonElement>("[data-hero]").forEach((b) => b.addEventListener("click", () => { gender = b.dataset.hero as PlayerGender; render(); }));
  start.addEventListener("click", () => { if (background) options.onChoose(background, gender); });
  const setOpen = (open: boolean) => {
    modal.classList.toggle("hidden", !open);
    root.querySelectorAll<HTMLElement>(".map-header, .map-layout, .map-footer").forEach((element) => { element.inert = open; });
  };
  return {
    open(current) {
      background = null;
      gender = current;
      render();
      setOpen(true);
      modal.querySelector<HTMLButtonElement>("[data-background]")!.focus();
    },
    close: () => setOpen(false),
    get isOpen() { return !modal.classList.contains("hidden"); },
  };
}
