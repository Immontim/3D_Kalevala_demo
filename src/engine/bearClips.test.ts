import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { BEAR, type BearEnv, type BearHero, damageBear, spawnBear, updateBear } from "../hunt/bear";
import { chooseBearClip } from "./bearClips";
import { type ClipPlayer, playClip, strayClipWeights } from "./clipPlayer";

const CLIPS = ["lie", "wake", "angryIn", "angry", "sprint", "trot", "walk", "idle", "charge", "swipe", "swipeLow", "hit", "death"];

function rig() {
  const root = new THREE.Object3D();
  const mixer = new THREE.AnimationMixer(root);
  const p: ClipPlayer = { actions: new Map(), clip: "" };
  for (const [i, name] of CLIPS.entries()) {
    const track = new THREE.VectorKeyframeTrack(".position", [0, 1], [i, 0, 0, i, 0, 0]);
    p.actions.set(name, mixer.clipAction(new THREE.AnimationClip(name, 1, [track])));
  }
  return { mixer, p };
}

const env: BearEnv = { rng: () => 0.5, escapeZ: 100, move: (x, z, dx, dz) => ({ x: x + dx, z: z + dz }) };

describe("karhun leikkeet (tila → valinta → mikseri)", () => {
  it("koko taistelun ajan vain nykyisellä leikkeellä on painoa, kun häivytykset ovat ehtineet", () => {
    const { mixer, p } = rig();
    const b = spawnBear({ x: 0, z: 0, yaw: 0 });
    let last = b.state;
    const seen = new Set<string>();
    let worstAfterFade = 0;
    let sinceSwitch = 0;
    const frame = (hero: BearHero, force = false) => {
      updateBear(b, 1 / 60, hero, env);
      mixer.update(1 / 60);
      const entered = b.state !== last || force;
      last = b.state;
      const before = p.clip;
      const c = chooseBearClip(b.state, b.speed, entered, p.clip, force);
      if (c) playClip(p, c.name, c);
      sinceSwitch = p.clip === before && !c?.restart ? sinceSwitch + 1 / 60 : 0;
      seen.add(p.clip);
      // Pisin häivytys on 0,6 s: sen jälkeen vanhoja leikkeitä ei saa kuulua.
      if (sinceSwitch > 0.7) worstAfterFade = Math.max(worstAfterFade, ...strayClipWeights(p).map((s) => s.weight), 0);
    };
    frame({ x: 0, z: 30, alive: true, hittable: true }, true);
    for (let i = 0; i < 60; i++) frame({ x: 0, z: 30, alive: true, hittable: true });
    // Herää, ryntää, lyö lähellä, horjahtaa, kuolee.
    for (let i = 0; i < 60 * 8; i++) frame({ x: 0, z: 8, alive: true, hittable: true });
    for (let i = 0; i < 60 * 6; i++) frame({ x: 0.3, z: b.z + 1.8, alive: true, hittable: true });
    b.state = "idle";
    damageBear(b, 1, true);
    for (let i = 0; i < 60; i++) frame({ x: 0, z: b.z + 1.8, alive: true, hittable: true });
    damageBear(b, 99, false);
    for (let i = 0; i < 60; i++) frame({ x: 0, z: b.z + 1.8, alive: true, hittable: true });
    expect([...seen]).toEqual(expect.arrayContaining(["lie", "wake", "angryIn", "sprint", "hit", "death"]));
    expect(seen.has("swipe") || seen.has("swipeLow")).toBe(true);
    expect(worstAfterFade).toBe(0);
    expect(p.actions.get("lie")!.getEffectiveWeight() === 0 || !p.actions.get("lie")!.isScheduled()).toBe(true);
  });

  it("liike ei läpätä leikkeestä toiseen rajan kohdalla", () => {
    const current = chooseBearClip("approach", 1.7, false, "trot")!.name;
    expect(current).toBe("trot");
    expect(chooseBearClip("approach", 1.5, false, "trot")!.name).toBe("trot");
    expect(chooseBearClip("approach", 1.7, false, "walk")!.name).toBe("walk");
    expect(chooseBearClip("approach", 2.1, false, "walk")!.name).toBe("trot");
  });

  it("vaihto käynnistä raviin jatkaa askelvaihetta", () => {
    const { mixer, p } = rig();
    playClip(p, "walk", { fade: 0 });
    mixer.update(0.4);
    playClip(p, "trot", { fade: 0.2, syncPhase: true });
    expect(p.actions.get("trot")!.time).toBeCloseTo(0.4, 5);
  });

  it("pökerryksen jälkeinen liuku ei vaihda juoksuleikkeisiin", () => {
    expect(chooseBearClip("recover", 4.5, false, "charge")!.name).toBe("angry");
    expect(BEAR.flinchTime).toBeLessThan(BEAR.rammedTime);
  });
});
