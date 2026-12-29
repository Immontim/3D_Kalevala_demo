import { Vector3, type SkinnedMesh } from "three";
import { afterEach, expect, it, vi } from "vitest";
import { Fighter, POSES, type FighterLook } from "./fighter";
import { STRIKES } from "./combat";

// Pelin GLB-mallit samoine luineen ja mesheineen, tekstuurit jätetään lataamatta Node-testissä.
vi.mock("three/examples/jsm/loaders/GLTFLoader.js", async (importOriginal) => {
  const { GLTFLoader } = await importOriginal<typeof import("three/examples/jsm/loaders/GLTFLoader.js")>();
  const fsModule = "node:fs/promises";
  const { readFile } = await import(fsModule) as { readFile(path: URL): Promise<Uint8Array> };
  class LocalLoader extends GLTFLoader {
    override async loadAsync(url: string) {
      const file = url.split("?")[0].split("/").at(-1)!;
      const bytes = await readFile(new URL(`../assets/${file}`, import.meta.url));
      const jsonLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(12, true);
      const gltf = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
      gltf.materials = gltf.materials?.map(({ name }: { name: string }) => ({ name }));
      delete gltf.images;
      delete gltf.textures;
      const json = new TextEncoder().encode(JSON.stringify(gltf));
      const padded = Math.ceil(json.length / 4) * 4;
      const binary = bytes.subarray(20 + jsonLength);
      const out = new Uint8Array(20 + padded + binary.length).fill(32);
      out.set(bytes.subarray(0, 20));
      new DataView(out.buffer).setUint32(8, out.length, true);
      new DataView(out.buffer).setUint32(12, padded, true);
      out.set(json, 20);
      out.set(binary, 20 + padded);
      return this.parseAsync(out.buffer, "");
    }
  }
  return { GLTFLoader: LocalLoader };
});

const fighters: Fighter[] = [];
afterEach(() => { for (const f of fighters.splice(0)) f.dispose(); });
async function ready(look: FighterLook, make: new (look: FighterLook) => Fighter = Fighter) {
  const fighter = new make(look);
  fighters.push(fighter);
  await vi.waitFor(() => expect(fighter.root.getObjectByName("projectile-chest")).toBeTruthy(), { timeout: 20000 });
  fighter.root.updateMatrixWorld(true);
  return fighter;
}


/** Vasemman kyynärvarren ja käden syvin kohta vartalon pinnan sisällä (m): säde vartalon akselista samassa korkeudessa ja suunnassa. */
function buried(f: Fighter) {
  f.root.updateMatrixWorld(true);
  const torso: Vector3[] = [], hand: Vector3[] = [], fore: Vector3[] = [], c = new Vector3();
  f.root.traverseVisible((o) => {
    const m = o as SkinnedMesh; if (!m.isSkinnedMesh) return;
    const si = m.geometry.getAttribute("skinIndex"), sw = m.geometry.getAttribute("skinWeight");
    for (let i = 0; i < si.count; i++) {
      let t = 0, h = 0, a = 0;
      for (let k = 0; k < 4; k++) {
        const n = m.skeleton.bones[si.getComponent(i, k)].name, w = sw.getComponent(i, k);
        if (/^(hips|spine|chest)$/.test(n)) t += w; else if (/^(hand|finger\d)_L$/.test(n)) h += w; else if (n === "forearm_L") a += w;
      }
      const to = t > 0.8 ? torso : h > 0.8 ? hand : a > 0.8 ? fore : null; if (!to) continue;
      to.push(f.root.worldToLocal(m.localToWorld(m.getVertexPosition(i, new Vector3()))));
    }
  });
  const hips = f.root.worldToLocal(f.root.getObjectByName("hips")!.getWorldPosition(new Vector3())), chest = f.root.worldToLocal(f.root.getObjectByName("chest")!.getWorldPosition(new Vector3()));
  const surf = new Map<string, number>(), axis = (y: number) => c.lerpVectors(hips, chest, Math.min(1, Math.max(0, (y - hips.y) / (chest.y - hips.y))));
  const key = (p: Vector3, dy = 0, da = 0) => { const a = axis(p.y); return `${Math.round(p.y / 0.03) + dy}:${(Math.round(Math.atan2(p.x - a.x, p.z - a.z) / 0.15) + da + 42) % 42}`; };
  const radius = (p: Vector3) => { const a = axis(p.y); return Math.hypot(p.x - a.x, p.z - a.z); };
  for (const p of torso) { const k = key(p); surf.set(k, Math.max(surf.get(k) ?? 0, radius(p))); }
  const deep = (ps: Vector3[]) => Math.max(...ps.map((p) => (surf.get(key(p)) ?? 0) - radius(p)));
  return { hand: deep(hand), fore: deep(fore), n: [torso.length, hand.length, fore.length] };
}
const LOOKS: [string, FighterLook][] = [["tanakka", { character: "pohja", build: "tanakka", loadout: "sword" }], ["tanakka ja rengaspaita", { character: "pohja", build: "tanakka", loadout: "sword", ringMail: true }], ["vanha pohjalainen", { character: "pohja", loadout: "sword" }], ["hoikka", { character: "pohja", build: "hoikka", loadout: "sword" }],
  ["urho", { character: "urho", loadout: "sword" }], ["mies", { character: "hero", loadout: "sword", heroGear2: true, heroBody2: true, heroFace2: true }],
  ["naissankari", { character: "hero", female: true, loadout: "sword", heroGear2: true, heroBody2: true, heroFace2: true }]];

it.each(LOOKS)("vapaa käsi ei uppoa vartaloon valmiudessa eikä iskusta palatessa: %s", async (name, look) => {
  const f = await ready(look), slack = name === "mies" ? 0.05 : name === "naissankari" ? 0.01 : 0;
  f.setFoeDistance(2);
  for (let i = 0; i < 60; i++) f.animate(POSES.guard, 8, 1 / 60, 0);
  const guard = buried(f);
  expect(guard.n.every((n) => n > 100)).toBe(true);
  expect(guard.hand).toBeLessThan(slack);
  for (const kind of ["thrust", "slash"] as const) {
    const T = STRIKES[kind].light.timing, end = T.windup + T.release, total = end + T.recovery;
    for (let i = 1; i / 60 < total + 0.4; i++) {
      const t = i / 60, stage = t < T.windup ? "windup" : t < end ? "release" : "recovery";
      f.setStrike(t < total ? kind : null, stage, t, T);
      f.animate(POSES[stage === "recovery" ? "guard" : kind + (stage === "windup" ? "Windup" : "Strike")], 8, 1 / 60, 0);
      if (i % 4 === 0) expect(buried(f).hand).toBeLessThan(slack);
    }
  }
});
