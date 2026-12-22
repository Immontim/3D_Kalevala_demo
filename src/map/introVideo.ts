// Uuden matkan alkuvideo kartan päällä. Omistajan tiedosto on vapaaehtoinen: assets/video/intro.mp4 (tai .webm), ja
// kieliversio esim. assets/video/intro-en.mp4. Ilman tiedostoa tai virheen sattuessa näkyy tekstialustus.
import { audioSettings } from "../audioSettings";
import { getLanguage, t } from "../i18n";

const VIDEOS = import.meta.glob("../../assets/video/*.{mp4,webm}", { query: "?url", import: "default", eager: true }) as Record<string, string>;

/** Kielen oma versio ensin, sitten yhteinen `intro`. */
export function pickIntroVideo(files: Readonly<Record<string, string>>, language: string): string | null {
  for (const name of [`intro-${language}`, "intro"]) {
    const hit = Object.entries(files).find(([path]) => /([^/]+)\.\w+$/.exec(path)?.[1] === name);
    if (hit) return hit[1];
  }
  return null;
}

/** Soittaa videon koko ruudulla. `onDone` = katsottu tai ohitettu, `onFail` = tiedostoa ei voi toistaa. Palauttaa false, jos videota ei ole. */
export function playIntroVideo(root: HTMLElement, on: { onDone(): void; onFail(): void }): boolean {
  const url = pickIntroVideo(VIDEOS, getLanguage());
  if (!url) return false;
  const layer = document.createElement("div");
  layer.id = "introVideo";
  layer.className = "intro-video";
  layer.setAttribute("role", "dialog");
  layer.setAttribute("aria-modal", "true");
  layer.setAttribute("aria-label", t("intro.title"));
  const video = document.createElement("video");
  video.src = url;
  video.playsInline = true;
  video.preload = "auto";
  const button = (id: string, text: string) => {
    const b = document.createElement("button");
    b.type = "button";
    b.id = id;
    b.textContent = text;
    return b;
  };
  const play = button("introPlay", t("intro.play")), skip = button("introSkip", t("intro.skip"));
  play.hidden = true;
  layer.append(video, play, skip);

  const applyVolume = () => {
    const { master, muted } = audioSettings.get();
    video.volume = master / 100;
    video.muted = muted;
  };
  applyVolume();
  const stopVolume = audioSettings.subscribe(applyVolume);
  let over = false;
  const finish = (after: () => void) => {
    if (over) return;
    over = true;
    stopVolume();
    window.removeEventListener("keydown", onKey, true);
    video.pause();
    video.removeAttribute("src");
    video.load();                                    // keskeyttää latauksen, ettei se hidasta 3D-kohtausta
    layer.remove();
    after();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.code !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    finish(on.onDone);
  };
  const begin = () => {
    play.hidden = true;
    // Uudelleen ladatulla sivulla selain voi vaatia painalluksen ennen äänellistä toistoa.
    video.play().catch((error: unknown) => {
      if (over) return;
      if (error instanceof DOMException && error.name === "NotAllowedError") { play.hidden = false; play.focus(); }
      else finish(on.onFail);
    });
  };
  video.addEventListener("ended", () => finish(on.onDone));
  video.addEventListener("error", () => finish(on.onFail));
  play.addEventListener("click", begin);
  skip.addEventListener("click", () => finish(on.onDone));
  window.addEventListener("keydown", onKey, true);
  root.append(layer);
  skip.focus();
  begin();
  return true;
}
