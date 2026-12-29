// Uuden matkan alkuvideo kartan päällä. Omistajan tiedosto on vapaaehtoinen: assets/video/intro.mp4 (tai .webm), ja
// kieliversio esim. assets/video/intro-en.mp4. Ilman tiedostoa tai virheen sattuessa näkyy tekstialustus.
import { playVideo } from "../playVideo";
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

/** Soittaa videon kehyksessä. `onDone` = katsottu tai ohitettu, `onFail` = tiedostoa ei voi toistaa. Palauttaa false, jos videota ei ole. */
export function playIntroVideo(root: HTMLElement, on: { onDone(): void; onFail(): void }): boolean {
  const url = pickIntroVideo(VIDEOS, getLanguage());
  if (!url) return false;
  playVideo(root, url, {
    title: t("intro.title"),
    play: t("intro.play"),
    skip: t("intro.skip"),
  }, on);
  return true;
}
