import { ShaderChunk } from "three";
import { describe, expect, it } from "vitest";
import { withoutAmbientReflection } from "./ambientReflection";

describe("perusvalon heijastus", () => {
  it("löytyy asennetusta Three.js:stä ja palauttaa nollan", () => {
    expect(withoutAmbientReflection(ShaderChunk.lights_pars_begin)).toMatch(/vec3 getIndirectLightRadiance\([^)]*\) \{\s*return vec3\( 0\.0 \);\s*\}/);
    expect(ShaderChunk.lights_fragment_begin).toContain("getIndirectLightRadiance(");
  });

  it("huomaa, jos kirjasto on muuttunut", () => {
    expect(() => withoutAmbientReflection("void main() {}")).toThrow();
  });
});
