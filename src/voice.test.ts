import { describe, expect, it } from "vitest";
import { finnishText, type TextKey } from "./i18n";
import { parseVoicePath, voiceFiles, voiceIndex, voiceUrl } from "./voice";

describe("repliikkien puhetiedostot", () => {
  it("tiedostonimi on kieli ja tekstiavain", () => {
    expect(parseVoicePath("../assets/voice/fi/dialogue.archer.wounded.2.mp3"))
      .toEqual({ language: "fi", key: "dialogue.archer.wounded.2" });
    expect(parseVoicePath("../assets/voice/dialogue.archer.wounded.mp3")).toBeNull();
    expect(parseVoicePath("../assets/voice/fi/notes.txt")).toBeNull();
  });

  it("hakemisto erottaa kielet ja muunnelmat", () => {
    const index = voiceIndex({
      "../assets/voice/fi/a.b.mp3": "/fi-ab.mp3",
      "../assets/voice/fi/a.b.2.mp3": "/fi-ab2.mp3",
      "../assets/voice/en/a.b.mp3": "/en-ab.mp3",
    });
    expect(index.get("fi/a.b")).toBe("/fi-ab.mp3");
    expect(index.get("fi/a.b.2")).toBe("/fi-ab2.mp3");
    expect(index.get("en/a.b")).toBe("/en-ab.mp3");
  });

  it("jokainen puhetiedosto vastaa olemassa olevaa repliikkiä", () => {
    const files = voiceFiles();
    expect(files.length).toBeGreaterThan(0);
    for (const { language, key } of files) {
      expect(["fi", "en"], `${language}/${key}`).toContain(language);
      expect(finnishText(key as TextKey), `tuntematon tekstiavain ${key}`).toBeTypeOf("string");
    }
  });

  it("haavoittuneen jousineidon kaikilla muunnelmilla on suomenkielinen puhe", () => {
    for (const key of ["dialogue.archer.wounded", "dialogue.archer.wounded.2", "dialogue.archer.wounded.3"] as const) {
      expect(voiceUrl("fi", key), key).toBeTypeOf("string");
      expect(voiceUrl("en", key), key).toBeUndefined();
    }
  });
});
