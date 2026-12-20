import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { type ClipPlayer, playClip, strayClipWeights } from "./clipPlayer";

function rig(names: string[]) {
  const root = new THREE.Object3D();
  const mixer = new THREE.AnimationMixer(root);
  const p: ClipPlayer = { actions: new Map(), clip: "" };
  for (const [i, name] of names.entries()) {
    const track = new THREE.VectorKeyframeTrack(".position", [0, 1], [i, 0, 0, i, 0, 0]);
    p.actions.set(name, mixer.clipAction(new THREE.AnimationClip(name, 1, [track])));
  }
  return { root, mixer, p };
}

describe("playClip", () => {
  it("karhun herätys ei jätä makuuleikettä soimaan (v10.01.00 vinokarhu)", () => {
    const { mixer, p } = rig(["lie", "wake", "angry", "swipe", "hit", "trot"]);
    playClip(p, "lie", { fade: 0 });
    mixer.update(0.5);
    // Sama järjestys kuin karhulla: herää, uhkaa, juoksee, lyö, lyö uudelleen, horjahtaa.
    playClip(p, "wake", { fade: 0.3, loop: false, restart: true });
    mixer.update(1);
    playClip(p, "angry", { fade: 0.3 });
    mixer.update(1);
    playClip(p, "trot", { fade: 0.2 });
    mixer.update(1);
    playClip(p, "swipe", { fade: 0.12, loop: false, restart: true });
    mixer.update(0.3);
    playClip(p, "swipe", { fade: 0.12, loop: false, restart: true });
    mixer.update(0.3);
    playClip(p, "hit", { fade: 0.1, loop: false, restart: true });
    mixer.update(1);
    expect(p.clip).toBe("hit");
    expect(strayClipWeights(p)).toEqual([]);
  });

  it("ristihäivytyksen jälkeen malli on täysin uuden leikkeen asennossa", () => {
    const { root, mixer, p } = rig(["a", "b"]);
    playClip(p, "a", { fade: 0 });
    mixer.update(0.1);
    playClip(p, "b", { fade: 0.25 });
    mixer.update(0.5);
    expect(root.position.x).toBeCloseTo(1, 5);
  });

  it("puuttuva leike ei muuta nykyistä", () => {
    const { p } = rig(["a"]);
    playClip(p, "a", { fade: 0 });
    expect(playClip(p, "ei-ole")).toBe(false);
    expect(p.clip).toBe("a");
  });
});
