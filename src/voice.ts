// Repliikkien puhe. Tiedosto `assets/voice/<kieli>/<tekstiavain>.mp3` on saman tekstiavaimen repliikki
// ääneen luettuna (vain lainausmerkkien sisäinen puhe, ei kertojan kuvausta). Tekstiavain on repliikin
// pysyvä tunniste: muunnelmilla on omat avaimensa (`dialogue.archer.wounded`, `.2`, `.3`), joten jokaisella
// muunnelmalla on oma tiedostonsa. Puuttuva tiedosto = repliikki näkyy vain tekstinä.
// Ohje: docs/VOICE_LINES.md.
import type { Language, TextKey } from "./i18n";

const FILES = import.meta.glob("../assets/voice/*/*.mp3", { query: "?url", import: "default", eager: true }) as Record<string, string>;

/** Polku → { kieli, tekstiavain }. Muut kuin `<kieli>/<avain>.mp3`-muotoiset polut ohitetaan. */
export function parseVoicePath(path: string): { language: string; key: string } | null {
  const match = /\/voice\/([a-z]{2})\/([^/]+)\.mp3$/.exec(path);
  return match ? { language: match[1], key: match[2] } : null;
}

/** Hakemisto `kieli/avain` → tiedoston URL. */
export function voiceIndex(files: Readonly<Record<string, string>>): ReadonlyMap<string, string> {
  const index = new Map<string, string>();
  for (const [path, url] of Object.entries(files)) {
    const parsed = parseVoicePath(path);
    if (parsed) index.set(`${parsed.language}/${parsed.key}`, url);
  }
  return index;
}

const INDEX = voiceIndex(FILES);

/** Kaikki pelin puhetiedostot (testit tarkistavat, että avaimet ovat olemassa). */
export function voiceFiles(): readonly { language: string; key: string }[] {
  return Object.keys(FILES).flatMap((path) => parseVoicePath(path) ?? []);
}

/** Repliikin puhetiedoston URL valitulla kielellä, tai undefined. */
export function voiceUrl(language: Language, key: TextKey): string | undefined {
  return INDEX.get(`${language}/${key}`);
}
