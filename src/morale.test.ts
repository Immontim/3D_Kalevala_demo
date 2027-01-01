import { describe, expect, it, vi } from "vitest";
import { considerMercy } from "./morale";

describe("viimeisen vainolaisen taistelutahto", () => {
  const band = (size = 3) => ({ size, hp: size * 100, next: 0.5 });
  it("ei arvo yksinäiselle, kuolleelle tai yli puolikuntoiselle", () => {
    const roll = vi.fn(() => 0);
    for (const [size, hp] of [[1, 50], [3, 0], [3, 51]]) {
      expect(considerMercy(band(size), hp, 100, 100, roll)).toBe(false);
    }
    expect(roll).not.toHaveBeenCalled();
  });
  it.each([[2, 0, 15], [3, 0, 25], [4, 0, 35], [3, 17, 42]])("ryhmä %i, soturimaine %i → %i prosenttia", (size, fame, pct) => {
    expect(considerMercy(band(size), 50, 100, fame, () => pct / 100)).toBe(false);
    expect(considerMercy(band(size), 50, 100, fame, () => (pct - 0.01) / 100)).toBe(true);
  });
  it("ei arvo joka ruudulla eikä elvytyksen jälkeen, uusinta huomioi koko joukon HP-menetyksen", () => {
    const group = band(2);
    const roll = vi.fn(() => 0.27);
    expect(considerMercy(group, 48, 100, 0, roll)).toBe(false);
    expect(considerMercy(group, 40, 100, 0, roll)).toBe(false);
    expect(considerMercy(group, 25, 100, 0, roll)).toBe(true);
    expect(considerMercy(group, 15, 100, 0, roll)).toBe(false);
    expect(roll).toHaveBeenCalledTimes(2);
  });
  it("kaksi rajaa kerralla ylittävä isku tuottaa yhden arvonnan", () => {
    const group = band();
    const roll = vi.fn(() => 0.9);
    for (const hp of [20, 20, 10, 2]) considerMercy(group, hp, 100, 0, roll);
    expect(roll).toHaveBeenCalledOnce();
  });
});
