import { Mesh, Quaternion, SkinnedMesh, Vector3, type BufferGeometry, type Material, type Object3D } from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { describe, expect, it, vi } from "vitest";
import men from "../assets/kyla_dress.json";
import women from "../assets/kyla_dress_f.json";
import { attachPart, withoutPieces } from "./dressParts";
import { dressFolk, loadFolkDress } from "./folkDress";

const FILES: Record<string, string> = {
  urho: "characters", tietaja: "villagers", seppa: "smithfolk", salli: "smithfolk", lapsi: "smithfolk_child",
  kauppias: "marketfolk", salli_markkina: "marketfolk", seppa_markkina: "marketfolk",
  emanta: "villagers_f", jousineito: "villagers_f", nainen_arki: "marketfolk_f", emanta_markkina: "marketfolk_f",
};

/** GLB ilman kuvia: Node-testissä ei ole kuvanpurkua. */
async function load(url: string): Promise<GLTF> {
  const fsModule = "node:fs/promises";
  const { readFile } = await import(fsModule) as { readFile(path: URL): Promise<Uint8Array> };
  const bytes = await readFile(new URL(`../assets/${url.split("?")[0].split("/").at(-1)!}`, import.meta.url));
  const length = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)));
  gltf.materials = gltf.materials?.map(({ name }: { name: string }) => ({ name }));
  delete gltf.images;
  delete gltf.textures;
  const json = new TextEncoder().encode(JSON.stringify(gltf));
  const padded = Math.ceil(json.length / 4) * 4;
  const binary = bytes.subarray(20 + length);
  const out = new Uint8Array(20 + padded + binary.length).fill(32);
  out.set(bytes.subarray(0, 20));
  new DataView(out.buffer).setUint32(8, out.length, true);
  new DataView(out.buffer).setUint32(12, padded, true);
  out.set(json, 20);
  out.set(binary, 20 + padded);
  return new GLTFLoader().parseAsync(out.buffer, "");
}

const meshes = (root: Object3D) => {
  const out: Mesh[] = [];
  root.traverse((o) => { if (o instanceof Mesh) out.push(o); });
  return out;
};
const material = (m: Mesh) => (m.material as Material).name;

describe("Kylän väen vaatteet", () => {
  for (const [character, entry] of Object.entries({ ...men, ...women } as unknown as Record<string, { parts: string[]; hide: string[]; drop: [string, number, number, number][] }>)) {
    it(`${character}: uudet osat tulevat, vanhat lähtevät ja jokainen poisto osuu kappaleeseen`, async () => {
      const body = `char_${character}`;
      const dress = await loadFolkDress(character, load);
      const root = (await load(`${FILES[character]}.glb`)).scene;
      const before = meshes(root.getObjectByName(body)!);
      const center = new Vector3();
      for (const [name, x, y, z] of entry.drop) {
        const geometry = before.find((m) => material(m) === name)!.geometry.clone() as BufferGeometry;
        const kept = withoutPieces(geometry, (b) => b.getCenter(center).distanceTo(new Vector3(x, y, z)) < 0.005);
        expect(kept.index!.count, `${name} ${x} ${y} ${z}`).toBeLessThan(geometry.index!.count);
      }
      expect(dressFolk(root, dress!, body)).toBe(true);
      const after = meshes(root);
      for (const name of entry.hide) {
        expect(before.some((m) => material(m) === name), name).toBe(true);
        expect(meshes(root.getObjectByName(body)!).some((m) => material(m) === name && before.includes(m)), name).toBe(false);
      }
      expect(after.some((m) => m instanceof SkinnedMesh && material(m) === "Kyla_wool")).toBe(true);
      expect(after.some((m) => material(m) === "C_Skin")).toBe(true);
    });
  }

  it("pitää vanhan asun, jos vaatetiedosto ei lataudu", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await loadFolkDress("urho", () => Promise.reject(new Error("Yhteys katkesi")))).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("Olkapään apuluu", () => {
  it("kääntyy puolet käsivarren kulmasta ja pysyy olkanivelessä", async () => {
    const root = (await load("characters.glb")).scene;
    const part = (await load("characters.glb")).scene;
    // Koe ilman uutta mallia: sama vartalo vaatteena, jonka olkaluu on nimetty puolikkaaksi.
    part.traverse((o) => { if ((o.userData.name ?? o.name) === "upper_arm_R") o.userData.name = "upper_arm_half_R"; });
    expect(attachPart(root, part, "char_pohja", "char_urho")).toBe(true);
    const arm = root.getObjectByName("upper_arm_R")!, half = root.getObjectByName("upper_arm_R_half")!;
    const rest = arm.quaternion.clone();
    root.updateMatrixWorld(true);
    expect(half.quaternion.angleTo(rest)).toBeLessThan(1e-3);
    arm.quaternion.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 2.4));
    root.updateMatrixWorld(true);
    expect(half.quaternion.angleTo(rest)).toBeCloseTo(1.2, 3);
    expect(half.getWorldPosition(new Vector3()).distanceTo(arm.getWorldPosition(new Vector3()))).toBeLessThan(1e-6);
  });
});
