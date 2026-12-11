import { describe, expect, it } from "vitest";
import { placeSiteHint } from "./siteHints";

describe("kartan paljastusvihje", () => {
  const width = 816;
  const height = 624;

  it("ympäröi näkyvän kohteen myös aivan näkymän reunassa", () => {
    expect(placeSiteHint({ x: 24, y: 600 }, width, height)).toEqual({ x: 24, y: 600, edge: null });
  });

  it("osuu kaikkiin neljään reunaan keskeltä kohteen suuntaan", () => {
    expect(placeSiteHint({ x: -72, y: 312 }, width, height)).toEqual({ x: 0, y: 312, edge: "vertical" });
    expect(placeSiteHint({ x: 888, y: 312 }, width, height)).toEqual({ x: 816, y: 312, edge: "vertical" });
    expect(placeSiteHint({ x: 408, y: -72 }, width, height)).toEqual({ x: 408, y: 0, edge: "horizontal" });
    expect(placeSiteHint({ x: 408, y: 696 }, width, height)).toEqual({ x: 408, y: 624, edge: "horizontal" });
  });

  it("käyttää kulman takana olevalle kohteelle sitä reunaa, johon näkölinja osuu ensin", () => {
    expect(placeSiteHint({ x: 1224, y: -156 }, width, height)).toEqual({ x: 816, y: 78, edge: "vertical" });
    expect(placeSiteHint({ x: 1020, y: -312 }, width, height)).toEqual({ x: 714, y: 0, edge: "horizontal" });
  });

  it("siirtää vihjeen reunalta kohteeseen näkymää vieritettäessä", () => {
    expect(placeSiteHint({ x: 816, y: 432 }, width, height).edge).toBe("vertical");
    expect(placeSiteHint({ x: 815.5, y: 432 }, width, height).edge).toBeNull();
  });
});
