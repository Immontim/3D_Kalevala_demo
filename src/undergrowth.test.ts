import { describe, expect, it } from "vitest";
import { SCENE_IDS, type SceneId } from "./app/route";
import { sceneLayout, walkableDepth } from "./sceneLayout";
import { planUndergrowth, plantRadius, type PlantSpot, type UndergrowthEnv } from "./undergrowth";

/** Kohtauksen kuljettava alue ilman rakennuksia, puita ja vettä. */
function envFor(scene: SceneId, over: Partial<UndergrowthEnv> = {}): UndergrowthEnv {
  const layout = sceneLayout(scene);
  return {
    free: () => true, depth: (x, z) => walkableDepth(layout, x, z),
    bog: () => 0, burn: () => 0, moisture: () => 0.4, eskerPart: () => null, ...over,
  };
}
const bushes = (s: PlantSpot[]) => s.filter((p) => p.plant === "leaf" || p.plant === "juniper");
const count = (s: PlantSpot[], plant: PlantSpot["plant"]) => s.filter((p) => p.plant === plant).length;

describe("pensaat ja taimet", () => {
  it("maanpäällisissä kohtauksissa on pensaita, ja tulos on joka käynnillä sama", () => {
    for (const id of SCENE_IDS) {
      const env = envFor(id, id === "esker" ? { eskerPart: () => "spruce" } : {});
      const plan = planUndergrowth(id, env);
      if (id === "dream") expect(plan).toEqual([]); // Leijuvan polun reunakasvit sijoittaa dreamWorld.
      else expect(bushes(plan).length, id).toBeGreaterThan(5);
      expect(planUndergrowth(id, env), id).toEqual(plan);
    }
  });

  it("pienissä kohtauksissa pensaat jäävät taistelu- ja kulkualueen ulkopuolelle", () => {
    for (const id of SCENE_IDS) {
      if (id === "wilds" || id === "esker") continue;
      const env = envFor(id);
      const plan = planUndergrowth(id, env);
      expect(plan.length, id).toBeLessThan(60);
      for (const p of plan) expect(env.depth(p.x, p.z), `${id} ${p.type}`).toBeLessThanOrEqual(0.5);
      // Hahmo ei saa kadota pensaan sisään: pensaan keskikohta on kulkualueen ulkopuolella.
      for (const p of bushes(plan)) expect(env.depth(p.x, p.z), `${id} ${p.type}`).toBeLessThanOrEqual(-0.9);
    }
  });

  it("pihoilla on lehtipensaita aidan takana, ei aidan sisällä", () => {
    for (const id of ["yard", "homestead", "smithy"] as const) {
      const plan = planUndergrowth(id, envFor(id));
      const r = bushes(plan).map((p) => Math.hypot(p.x, p.z));
      expect(Math.min(...r)).toBeGreaterThan(13.9);
      expect(r.filter((d) => d < 16).length).toBeGreaterThanOrEqual(5);
      expect(count(plan, "leaf")).toBeGreaterThan(count(plan, "juniper"));
    }
  });

  it("taistelujen kangasmetsässä on vain katajaa, suon laidassa myös lehtipensasta", () => {
    for (const id of ["clearing", "ambush"] as const) {
      const plan = planUndergrowth(id, envFor(id));
      expect(count(plan, "juniper"), id).toBeGreaterThan(8);
      expect(count(plan, "leaf"), id).toBe(0);
    }
    const bog = planUndergrowth("ambush", envFor("ambush", { bog: (x) => (x < -8 ? 0.4 : 0) }));
    expect(count(bog, "leaf")).toBeGreaterThan(3);
    for (const p of bog) if (p.plant === "juniper") expect(p.x).toBeGreaterThanOrEqual(-8);
  });

  it("metsästysmaalla on molempia pensaita ja taimia", () => {
    const plan = planUndergrowth("wilds", envFor("wilds", { moisture: (x) => (x > 0 ? 0.7 : 0.3) }));
    for (const plant of ["leaf", "juniper", "birch", "spruce"] as const) expect(count(plan, plant), plant).toBeGreaterThan(15);
  });

  it("kasvi ei tule varattuun kohtaan", () => {
    const free = (x: number, z: number, radius: number) => Math.hypot(x - 14.5, z) > 4 + radius;
    for (const p of planUndergrowth("yard", envFor("yard", { free }))) expect(free(p.x, p.z, plantRadius(p.type, p.scale))).toBe(true);
  });
});
