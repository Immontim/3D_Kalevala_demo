// Koivurannan askareiden esineet: kalan kuivausorsi, verkkotanko, sikojen kaukalo ja kannettavat astiat.
// Orsi, tanko, verkko ja kaukalo ovat koodilla tehtyjä kappaleita, eivät Blender-malleja; kalaniput ja ruukku
// tulevat pelin GLB-malleista (`proto`).
import * as THREE from "three";
import type { VillagerHandle } from "./folk";
import { FARM_FISH_RACK, FARM_NET, FARM_TROUGH, farmLocal } from "./lakeFarmLayout";

type Parts = readonly { geometry: THREE.BufferGeometry; material: THREE.Material }[];
type Ground = (x: number, z: number) => number;

const pole = new THREE.MeshStandardMaterial({ color: 0x9a8468, roughness: 0.95 });
const plank = new THREE.MeshStandardMaterial({ color: 0x77614a, roughness: 0.95 });
const slop = new THREE.MeshStandardMaterial({ color: 0x8a7650, roughness: 0.8 });
const floatWood = new THREE.MeshStandardMaterial({ color: 0xb79a6c, roughness: 0.9 });

function solid(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function modelCopy(parts: Parts, scale = 1): THREE.Group {
  const root = new THREE.Group();
  for (const p of parts) root.add(solid(p.geometry, p.material));
  root.scale.setScalar(scale);
  return root;
}

/** Sepän pajan katoksen mallissa on halkopino perällä. Koivurannassa katos on sikojen suoja, joten halot jäävät pois. */
export function withoutFirewood(parts: Parts): { geometry: THREE.BufferGeometry; material: THREE.Material }[] {
  return parts.filter((p) => p.material.name !== "M_Wood").map((p) => {
    const index = p.geometry.index, pos = p.geometry.attributes.position;
    if (!index || !/Bark/.test(p.material.name)) return p;
    const log = (i: number) => Math.abs(pos.getX(i)) < 1.45 && pos.getY(i) < 1.35 && pos.getZ(i) > -1.15 && pos.getZ(i) < -0.15;
    const kept: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const tri = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      if (!tri.every(log)) kept.push(...tri);
    }
    const geometry = p.geometry.clone();
    geometry.setIndex(kept);
    return { geometry, material: p.material };
  });
}

/** Kaksi haarukkapäistä pylvästä ja niiden varassa orsi. */
function polePair(scene: THREE.Scene, at: { x: number; z: number; yaw: number; half: number; height: number }, ground: Ground) {
  const y = ground(at.x, at.z);
  const root = new THREE.Group();
  root.position.set(at.x, y, at.z);
  root.rotation.y = at.yaw;
  for (const s of [-1, 1]) {
    const post = solid(new THREE.CylinderGeometry(0.035, 0.05, at.height + 0.45, 7), pole);
    post.position.set(s * at.half, (at.height + 0.45) / 2 - 0.35, 0);
    post.rotation.z = s * -0.03;
    root.add(post);
    const fork = solid(new THREE.CylinderGeometry(0.018, 0.025, 0.24, 5), pole);
    fork.position.set(s * at.half, at.height + 0.02, 0.055);
    fork.rotation.x = 0.6;
    root.add(fork);
  }
  const bar = solid(new THREE.CylinderGeometry(0.024, 0.032, at.half * 2 + 0.5, 7), pole);
  bar.rotation.z = Math.PI / 2;
  bar.position.y = at.height;
  root.add(bar);
  scene.add(root);
  return root;
}

/** Silmukkakuvio: läpinäkyvä kangas, jossa on ohut vinoruudukko. */
function meshTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.strokeStyle = "#b8a684";
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (const [a, b, c, d] of [[-4, -4, 68, 68], [68, -4, -4, 68]]) { ctx.moveTo(a, b); ctx.lineTo(c, d); }
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Kuivuva verkko tangolla: poimuileva kangas ja alareunassa painot, yläreunassa puiset kohot. */
export function buildNet(scene: THREE.Scene, ground: Ground) {
  const root = polePair(scene, FARM_NET, ground);
  const width = FARM_NET.half * 2 - 0.3, drop = 1.15;
  const geometry = new THREE.PlaneGeometry(width, drop, 40, 10);
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), k = 0.5 - pos.getY(i) / drop;          // 0 = orsi, 1 = helma
    pos.setZ(i, Math.sin(x * 7 + Math.sin(x * 2.3)) * 0.09 * (0.25 + k) + 0.04);
    pos.setY(i, -k * (drop - 0.16 * Math.sin((x / width + 0.5) * Math.PI * 3) ** 2));
  }
  geometry.computeVertexNormals();
  const map = meshTexture();
  map.repeat.set(width * 11, drop * 11);
  const net = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 1 }));
  net.position.y = FARM_NET.height;
  net.castShadow = net.receiveShadow = true;
  root.add(net);
  for (let x = -width / 2 + 0.2; x < width / 2; x += 0.42) {
    const cork = solid(new THREE.BoxGeometry(0.11, 0.045, 0.03), floatWood);
    cork.position.set(x, FARM_NET.height - 0.07, 0.07);
    cork.rotation.z = Math.sin(x * 9) * 0.25;
    root.add(cork);
  }
}

/** Yhdestä puusta koverrettu kaukalo: pohja, laidat ja ruoka. */
export function buildTrough(scene: THREE.Scene, ground: Ground) {
  const { x, z, yaw, halfX, halfZ } = FARM_TROUGH;
  const root = new THREE.Group();
  root.position.set(x, ground(x, z), z);
  root.rotation.y = yaw;
  const box = (w: number, h: number, d: number, px: number, py: number, pz: number, material: THREE.Material) => {
    const mesh = solid(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(px, py, pz);
    root.add(mesh);
    return mesh;
  };
  box(halfX * 2, 0.08, halfZ * 2, 0, 0.05, 0, plank);
  for (const s of [-1, 1]) {
    box(0.06, 0.24, halfZ * 2, s * (halfX - 0.02), 0.17, 0, plank).rotation.z = s * -0.2;
    box(halfX * 2, 0.22, 0.07, 0, 0.16, s * (halfZ - 0.035), plank);
  }
  box(halfX * 2 - 0.1, 0.02, halfZ * 2 - 0.12, 0, 0.17, 0, slop);
  scene.add(root);
}

/** Isäntä vie kalanipun pöydältä orteen. Orren täytyttyä vanhin kuivunut nippu lähtee aittaan. */
export class FishDrying {
  private readonly hung: { slot: number; root: THREE.Object3D }[] = [];
  private readonly slots: readonly { x: number; y: number; z: number }[];

  constructor(private readonly scene: THREE.Scene, private readonly parts: Parts, ground: Ground) {
    polePair(scene, FARM_FISH_RACK, ground);
    const y = ground(FARM_FISH_RACK.x, FARM_FISH_RACK.z) + FARM_FISH_RACK.height - 0.02;
    this.slots = [-1, -0.62, -0.24, 0.14, 0.52, 0.9].map((lx) => ({ ...farmLocal(FARM_FISH_RACK, lx, 0), y }));
    for (const slot of [0, 1, 3, 5]) this.hang(modelCopy(parts), slot);
  }

  private hang(root: THREE.Object3D, slot: number) {
    const s = this.slots[slot];
    root.position.set(s.x, s.y, s.z);
    root.rotation.set(0, FARM_FISH_RACK.yaw + 0.12 * (slot % 2 ? 1 : -1), 0);
    if (!root.parent) this.scene.add(root);
    this.hung.push({ slot, root });
  }

  onEvent(name: string, villager: VillagerHandle) {
    if (name === "takeFish") {
      villager.carry(modelCopy(this.parts));
    } else if (name === "hangFish") {
      const bundle = villager.carry(null);
      if (!bundle) return;
      if (this.hung.length === this.slots.length) this.hung.shift()!.root.removeFromParent();
      const used = new Set(this.hung.map((h) => h.slot));
      this.hang(bundle, this.slots.findIndex((_, i) => !used.has(i)));
    }
  }
}

/** Emäntä vie ruukussa ruoantähteet kaukalolle ja palauttaa ruukun tulen viereen. */
export class PigFeeding {
  private readonly jar: THREE.Object3D;

  constructor(private readonly scene: THREE.Scene, parts: Parts, private readonly home: { x: number; y: number; z: number }) {
    this.jar = modelCopy(parts, 0.85);
    this.putDown();
  }

  private putDown() {
    this.jar.position.set(this.home.x, this.home.y, this.home.z);
    this.jar.rotation.set(0, 1.1, 0);
    this.scene.add(this.jar);
  }

  onEvent(name: string, villager: VillagerHandle) {
    if (name === "takeJar") villager.carry(this.jar);
    else if (name === "dropJar" && villager.carry(null)) this.putDown();
  }
}
