import { describe, expect, it } from "vitest";
import { BIRDS_FULL_BEYOND, BIRDS_SILENT_WITHIN, FOG_VOLUME, ambientSoundLevel, birdLevelAtDistance, nextFogSound, windVolume } from "./ambience";

describe("ympäristöäänen etäisyys", () => {
  it("vaimentaa lähteen ja mykistää sen kantaman ulkopuolella", () => {
    expect(ambientSoundLevel(0, 32)).toBe(1);
    expect(ambientSoundLevel(16, 32)).toBe(0.25);
    expect(ambientSoundLevel(32, 32)).toBe(0);
    expect(ambientSoundLevel(Infinity, 32)).toBe(0);
  });
});

describe("sumun äänet", () => {
  it("soivat hiljempaa kuin selkeän sään tuuli, ja tuulikin vaimenee sumussa", () => {
    expect(FOG_VOLUME).toBeLessThan(windVolume(false));
    expect(windVolume(true)).toBeLessThan(windVolume(false));
  });
  it("arpoo kumman tahansa äänen ja jättää väliin tauon", () => {
    expect(nextFogSound(() => 0)).toEqual({ sound: "fog1", rate: 0.94, pause: 2 });
    const last = nextFogSound(() => 0.999);
    expect(last.sound).toBe("fog2");
    expect(last.pause).toBeLessThan(10);
  });
});

describe("lintujen laulu kuppikiven lähellä", () => {
  it("on täysin hiljaa kiven vieressä", () => {
    expect(birdLevelAtDistance(0)).toBe(0);
    expect(birdLevelAtDistance(BIRDS_SILENT_WITHIN)).toBe(0);
  });
  it("palaa täyteen voimaan kaukana", () => {
    expect(birdLevelAtDistance(BIRDS_FULL_BEYOND)).toBe(1);
    expect(birdLevelAtDistance(40)).toBe(1);
  });
  it("voimistuu tasaisesti etäisyyden mukana", () => {
    let prev = -1;
    for (let d = 0; d <= 14; d += 0.5) {
      const v = birdLevelAtDistance(d);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });
});
