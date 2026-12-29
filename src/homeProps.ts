// Kotirannan jäljet koodilla: viitan alla makaava isä, nuolet hirressä, noki- ja puumerkit sekä nokiset jalanjäljet ovella.
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Ground = (x: number, z: number) => number;

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Toistettava kohina 0..1. */
const hash = (i: number, j = 0) => {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const bump = (d: number, s: number) => Math.exp(-(d * d) / (2 * s * s));

/** Selällään makaava keho kankaan alla: korkeus (m) kohdassa u (leveys) ja v (pituus, pää = +v). */
function bodyHeight(u: number, v: number): number {
  const head = 0.2 * bump(u, 0.09) * bump(v - 0.8, 0.1);
  const chest = 0.25 * bump(u, 0.18) * bump(v - 0.38, 0.22);
  const hips = 0.19 * bump(u, 0.17) * bump(v + 0.02, 0.2);
  const arms = 0.12 * (bump(u - 0.27, 0.06) + bump(u + 0.27, 0.06)) * bump(v - 0.2, 0.3);
  const legs = 0.135 * (bump(u - 0.11, 0.07) + bump(u + 0.12, 0.07)) * (v < 0 ? bump(Math.max(0, -v - 0.72), 0.07) : bump(v, 0.15));
  const feet = 0.12 * (bump(u - 0.12, 0.06) + bump(u + 0.13, 0.06)) * bump(v + 0.72, 0.1);
  return 1.3 * Math.max(head, chest, hips, arms, legs, feet);
}

type Pose = { x: number; z: number; yaw: number };
/** Piste kehon omissa koordinaateissa: u = leveys, v = pituus (pää = +v). */
const local = (at: Pose, u: number, v: number) => ({ x: at.x + u * Math.cos(at.yaw) + v * Math.sin(at.yaw), z: at.z - u * Math.sin(at.yaw) + v * Math.cos(at.yaw) });

/** Viitan villa: karkea kudos ja vaalea reunus. */
const cloakTexture = () => canvasTexture(256, 256, (g) => {
  // Karkea villa: poikittaiset ja pystyt langat, vaalea reunus viitan reunoilla.
  g.fillStyle = "#4b5560";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 2) {
    g.fillStyle = `rgba(${hash(i) > 0.5 ? "150,160,165" : "18,22,28"},${0.03 + hash(i, 1) * 0.05})`;
    g.fillRect(0, i, 256, 1);
    g.fillRect(i, 0, 1, 256);
  }
  for (const [a, w, color] of [[8, 6, "#9a4a33"], [18, 2, "#c9b48a"]] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.strokeRect(a, a, 256 - 2 * a, 256 - 2 * a);
  }
});

/** Kivet, joilla äiti painoi viitan reunat: paikallaan ja metsän väen jäljiltä vierineinä. */
const CLOAK_STONES = [[-0.54, 0.86], [0.55, 0.78], [-0.56, 0.05], [0.56, -0.2], [-0.52, -0.72], [0.52, -0.75]] as const;
const FALLEN_STONES = [[-1.35, 1.2], [0.75, 0.5], [-0.6, -0.15], [1.5, -0.35], [-1.0, -1.5], [0.35, -1.05]] as const;

export function buildCloakStones(parent: THREE.Object3D, at: Pose, ground: Ground, scattered: boolean) {
  const stone = new THREE.MeshStandardMaterial({ color: 0x77736b, roughness: 0.95 });
  (scattered ? FALLEN_STONES : CLOAK_STONES).forEach(([u, v], i) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.075 + 0.03 * hash(i, 4), 1), stone);
    const { x, z } = local(at, u, v);
    rock.position.set(x, ground(x, z) + 0.045, z);
    rock.scale.set(1.25, 0.75, 1);
    rock.rotation.y = i * 1.7;
    rock.castShadow = rock.receiveShadow = true;
    parent.add(rock);
  });
}

/** Viitan riekaleet: revittyjä kankaanpaloja maassa. */
export function buildCloakRags(parent: THREE.Object3D, at: Pose, ground: Ground) {
  const wool = cloakTexture().image as HTMLCanvasElement;
  ([[-0.35, 0.55, 0.85, 0.4], [0.42, -0.1, 0.6, 2.1], [-0.15, -0.75, 0.68, 1.2], [1.1, 0.75, 0.4, 3.0], [-1.15, 0.1, 0.5, 5.2], [0.8, -1.35, 0.36, 4.0]] as const).forEach(([u, v, size, turn], n) => {
    const map = canvasTexture(128, 128, (g) => {
      // Repeytynyt kaistale: pitkät sivut melkein suorat, päät rispaantuneet. Joka toisessa on viitan reunus.
      const h = 34 + hash(n, 51) * 34, top = 64 - h / 2;
      g.beginPath();
      for (let i = 0; i <= 14; i++) g.lineTo(14 + i * 7.1, top + hash(i, n + 50) * 4);
      for (let i = 0; i <= 9; i++) g.lineTo(114 + (i % 2 ? 11 : -7) * (0.4 + hash(i, n + 60)), top + (i / 9) * h);
      for (let i = 14; i >= 0; i--) g.lineTo(14 + i * 7.1, top + h - hash(i, n + 70) * 9);
      for (let i = 7; i >= 0; i--) g.lineTo(14 + (i % 2 ? -10 : 8) * (0.4 + hash(i, n + 80)), top + (i / 7) * h);
      g.closePath();
      g.clip();
      g.drawImage(wool, 60, n % 2 ? 60 : 0, 128, 128, 0, top - 4, 128, 128);
    });
    const geo = new THREE.PlaneGeometry(size, size, 10, 10);
    geo.rotateX(-Math.PI / 2);
    geo.rotateY(turn);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const { x, z } = local(at, u, v), base = ground(x, z);
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), pz = pos.getZ(i);
      pos.setY(i, ground(x + px, z + pz) - base + 0.03 + Math.max(0, Math.sin(px * 17 + n) * Math.cos(pz * 14 + n * 2)) * 0.06);
    }
    geo.computeVertexNormals();
    const rag = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 1, side: THREE.DoubleSide }));
    rag.position.set(x, base, z);
    rag.castShadow = rag.receiveShadow = true;
    parent.add(rag);
  });
}

/** Rovion yläpinnan korkeus maasta (m). */
export const PYRE_TOP = 0.74;

/** Ristiin ladottu rovio isän alla: neljä kerrosta kuorellisia halkoja ja tuohta raoissa. */
export function buildPyre(parent: THREE.Object3D, at: Pose, ground: Ground) {
  const logs: { u: number; v: number; y: number; along: boolean; r: number }[] = [];
  const r = PYRE_TOP / 8;
  for (let layer = 0; layer < 4; layer++) {
    const along = layer % 2 === 1, n = along ? 7 : 9;
    for (let i = 0; i < n; i++) {
      const k = (i / (n - 1) - 0.5) + (hash(i, layer + 60) - 0.5) * 0.03;
      logs.push({ u: along ? k * 1.24 : 0, v: along ? 0 : k * 2.0, y: r * (2 * layer + 1), along, r: r * (0.86 + 0.24 * hash(i, layer + 61)) });
    }
  }
  const base = ground(at.x, at.z) - 0.03;
  const wood = canvasTexture(64, 256, (g) => {
    g.fillStyle = "#6d5a45";
    g.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 190; i++) {
      g.fillStyle = hash(i, 62) > 0.5 ? `rgba(28,20,14,${0.15 + hash(i, 63) * 0.3})` : `rgba(170,150,120,${0.08 + hash(i, 63) * 0.2})`;
      g.fillRect(hash(i, 64) * 64, hash(i, 65) * 256, 1 + hash(i, 66) * 2.5, 12 + hash(i, 67) * 60);
    }
  });
  const side = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.95 });
  const end = new THREE.MeshStandardMaterial({ color: 0xb48f5e, roughness: 0.9 });
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 9), [side, end, end], logs.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), tint = new THREE.Color();
  logs.forEach(({ u, v, y, along, r: radius }, i) => {
    const { x, z } = local(at, u, v);
    const yaw = at.yaw + (along ? 0 : Math.PI / 2) + (hash(i, 68) - 0.5) * 0.07;
    q.setFromEuler(new THREE.Euler(Math.PI / 2, yaw, 0, "YXZ"));
    m.compose(new THREE.Vector3(x, base + y, z), q, new THREE.Vector3(radius, (along ? 2.3 : 1.5) + (hash(i, 69) - 0.5) * 0.18, radius));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, tint.setScalar(0.75 + hash(i, 70) * 0.4));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  // Tuohta sytykkeeksi alakerrosten rakoihin.
  const bark = new THREE.MeshStandardMaterial({ color: 0xd9cdb8, roughness: 0.85, side: THREE.DoubleSide });
  for (let i = 0; i < 12; i++) {
    const s = i % 2 ? 1 : -1, { x, z } = local(at, s * 0.72, (i / 11 - 0.5) * 1.9);
    const curl = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.24, 10, 1, true, 0, 4.4), bark);
    curl.position.set(x, base + 0.14 + 0.16 * hash(i, 71), z);
    curl.rotation.set(1.3, at.yaw + hash(i, 72) * 2, 0.4);
    curl.castShadow = true;
    parent.add(curl);
  }
}

/** Matala hautakiveys: nokinen maa, kivikehä, sen sisällä laakeita kiviä ja päädyssä puumerkkikivi. */
export function buildGrave(parent: THREE.Object3D, at: Pose, ground: Ground) {
  const soot = canvasTexture(128, 128, (g) => {
    const fill = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    fill.addColorStop(0, "rgba(20,18,16,0.95)");
    fill.addColorStop(0.62, "rgba(34,31,28,0.8)");
    fill.addColorStop(1, "rgba(40,36,32,0)");
    g.fillStyle = fill;
    g.fillRect(0, 0, 128, 128);
  });
  const geo = new THREE.PlaneGeometry(2.7, 3.5, 12, 16);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const { x, z } = local(at, pos.getX(i), -pos.getZ(i));
    pos.setXYZ(i, x, ground(x, z) + 0.02, z);
  }
  geo.computeVertexNormals();
  const ash = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: soot, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  ash.receiveShadow = true;
  parent.add(ash);

  const stones: { u: number; v: number; size: number; lift: number }[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + (hash(i, 80) - 0.5) * 0.08;
    stones.push({ u: Math.cos(a) * 0.76, v: Math.sin(a) * 1.2, size: 0.15 + hash(i, 81) * 0.06, lift: 0.05 });
  }
  for (let i = 0; i < 40; i++) {
    const a = i * 2.39996, d = Math.sqrt((i + 0.5) / 40) * 0.93;
    stones.push({ u: Math.cos(a) * d * 0.68, v: Math.sin(a) * d * 1.1, size: 0.1 + hash(i, 82) * 0.07, lift: 0.03 + 0.11 * (1 - d) });
  }
  // Epäsäännöllinen kivi: särmikäs perusmuoto, jonka kärkiä on siirretty.
  const base = new THREE.IcosahedronGeometry(1, 3);
  base.deleteAttribute("normal");
  base.deleteAttribute("uv");
  const rock = mergeVertices(base);
  const rp = rock.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < rp.count; i++) {
    const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i);
    const k = 1 + 0.11 * Math.sin(x * 3.1 + y * 2.3) + 0.09 * Math.sin(z * 4.3 - x * 1.7) + 0.05 * Math.sin(y * 7 + z * 5);
    rp.setXYZ(i, x * k, y * k, z * k);
  }
  rock.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(rock, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), stones.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), tint = new THREE.Color();
  stones.forEach(({ u, v, size, lift }, i) => {
    const { x, z } = local(at, u, v);
    q.setFromEuler(new THREE.Euler((hash(i, 83) - 0.5) * 0.4, hash(i, 84) * 6.28, (hash(i, 85) - 0.5) * 0.4));
    m.compose(new THREE.Vector3(x, ground(x, z) + lift, z), q, new THREE.Vector3(size * 1.2, size * 0.62, size));
    mesh.setMatrixAt(i, m);
    const g = 0.2 + hash(i, 86) * 0.13;
    mesh.setColorAt(i, tint.setRGB(g * 1.12, g, g * (0.74 + hash(i, 87) * 0.14)));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);

  // Päätykivi: laakea paasi pystyssä rannan puoleisessa päässä, puumerkki pihalle päin.
  const head = local(at, 0, -1.46), yaw = at.yaw - 1.1, y = ground(head.x, head.z);
  const slab = new THREE.Mesh(rock, new THREE.MeshStandardMaterial({ color: 0x6e6555, roughness: 0.95 }));
  slab.position.set(head.x, y + 0.24, head.z);
  slab.rotation.set(-0.08, yaw, 0, "YXZ");
  slab.scale.set(0.3, 0.42, 0.11);
  slab.castShadow = slab.receiveShadow = true;
  parent.add(slab);
  buildMark(parent, "house", { x: head.x + Math.sin(yaw) * 0.13, y: y + 0.34, z: head.z + Math.cos(yaw) * 0.13, yaw }, 0.3);
}

/** Tuohikäärö ja rantakivikasa, jotka pelaaja kokoaa roviota varten. */
export function buildBarkBundle(parent: THREE.Object3D, x: number, z: number, ground: Ground) {
  const bark = new THREE.MeshStandardMaterial({ color: 0xd9cdb8, roughness: 0.85, side: THREE.DoubleSide });
  const inner = new THREE.MeshStandardMaterial({ color: 0xb07f4e, roughness: 0.9 });
  [[0, 0.09, 0], [0.17, 0.08, 0.03], [0.08, 0.23, 0.01], [-0.16, 0.07, -0.02]].forEach(([dx, dy, dz], i) => {
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.5, 14, 1, true), bark);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.49, 10), inner);
    for (const part of [roll, core]) {
      part.rotation.set(Math.PI / 2, 0.5 + i * 0.12, 0, "YXZ");
      part.position.set(x + dx, ground(x + dx, z + dz) + dy, z + dz);
      part.castShadow = part.receiveShadow = true;
      parent.add(part);
    }
  });
}

export function buildStonePile(parent: THREE.Object3D, x: number, z: number, ground: Ground) {
  const stone = new THREE.MeshStandardMaterial({ color: 0x86827a, roughness: 0.8 });
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, d = i < 8 ? 0.1 + 0.035 * i : 0.08, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09 + 0.04 * hash(i, 90), 1), stone);
    rock.position.set(px, ground(px, pz) + (i < 8 ? 0.06 : 0.17), pz);
    rock.scale.set(1.2, 0.72, 1);
    rock.rotation.y = i * 1.3;
    rock.castShadow = rock.receiveShadow = true;
    parent.add(rock);
  }
}

/** Isä viittansa alla ilman reunakiviä; `yaw` on suunta jaloista päähän. `lift` nostaa hänet rovion päälle. */
export function buildCoveredBody(scene: THREE.Object3D, at: Pose, terrain: Ground, lift = 0) {
  const flat = terrain(at.x, at.z) + lift;
  const ground: Ground = lift > 0 ? () => flat : terrain;
  // Viitta ylettyy päästä nilkkoihin: saappaat jäävät näkyviin.
  const W = 1.16, L = 1.98;
  const geo = new THREE.PlaneGeometry(W, L, 44, 80);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const s = Math.sin(at.yaw), c = Math.cos(at.yaw), base = ground(at.x, at.z);
  for (let i = 0; i < pos.count; i++) {
    let u = pos.getX(i), v = -pos.getZ(i);
    const edge = Math.max(Math.abs(u) / (W / 2), Math.abs(v) / (L / 2));
    // Reuna aaltoilee ja laskeutuu maahan; laskokset kulkevat poikittain kehon yli.
    u += (Math.sin(v * 5.1) * 0.035 + Math.sin(v * 11.7 + 1) * 0.012) * Math.sign(u) * Math.min(1, Math.abs(u) * 2);
    v += Math.sin(u * 7.3 + 2) * 0.03 * Math.sign(v) * Math.min(1, Math.abs(v));
    const body = bodyHeight(u * 0.94, v);
    const folds = (Math.sin(u * 26 + v * 9) * 0.5 + Math.sin(u * 13 - v * 17 + 1.3) * 0.5) * (0.005 + body * 0.035);
    v += 0.1;
    const x = at.x + u * c + v * s, z = at.z - u * s + v * c;
    const y = ground(x, z) - base + 0.018 + body + folds * (1 - 0.5 * edge) + (edge > 0.93 ? -0.02 : 0);
    pos.setXYZ(i, x - at.x, y, z - at.z);
  }
  geo.computeVertexNormals();
  const map = cloakTexture();
  const cloak = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 1, side: THREE.DoubleSide }));
  cloak.position.set(at.x, base, at.z);
  cloak.castShadow = cloak.receiveShadow = true;
  scene.add(cloak);
  // Saappaiden kärjet viitan alta: pohja poispäin, kärki pystyssä ja hieman ulospäin.
  const leather = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 });
  for (const side of [-1, 1]) {
    const boot = new THREE.Group();
    const sole = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), leather);
    sole.scale.set(0.05, 0.135, 0.045);
    sole.position.y = 0.13;
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.22, 4, 10), leather);
    shin.rotation.x = Math.PI / 2;
    shin.position.set(0, 0.06, 0.14);
    boot.add(sole, shin);
    const u = side * 0.13, v = -0.98, x = at.x + u * c + v * s, z = at.z - u * s + v * c;
    boot.position.set(x, ground(x, z), z);
    boot.rotation.set(0, at.yaw, -side * 0.35, "YXZ");
    boot.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    scene.add(boot);
  }
}

/** Seinään osunut nuoli: kärki pisteessä, varsi osoittaa suuntaan `yaw` ja hieman ylös (`pitch`). */
export function buildWallArrows(scene: THREE.Scene, hits: readonly { x: number; y: number; z: number; yaw: number; pitch: number }[]) {
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0x9a7a4e, roughness: 0.8 });
  const featherMat = new THREE.MeshStandardMaterial({ color: 0x14130f, roughness: 0.9, side: THREE.DoubleSide });
  const sinewMat = new THREE.MeshStandardMaterial({ color: 0xcfc3a0, roughness: 0.7 });
  const length = 0.62;
  const shaft = new THREE.CylinderGeometry(0.0055, 0.0055, length, 6).translate(0, length / 2, 0);
  const feather = new THREE.PlaneGeometry(0.03, 0.13).translate(0.018, length - 0.11, 0);
  const sinew = new THREE.CylinderGeometry(0.0075, 0.0075, 0.022, 6);
  for (const hit of hits) {
    const arrow = new THREE.Group();
    arrow.add(new THREE.Mesh(shaft, shaftMat));
    for (let i = 0; i < 3; i++) {
      const vane = new THREE.Mesh(feather, featherMat);
      vane.rotation.y = (i / 3) * Math.PI * 2;
      arrow.add(vane);
    }
    for (const y of [length - 0.185, length - 0.035]) {
      const band = new THREE.Mesh(sinew, sinewMat);
      band.position.y = y;
      arrow.add(band);
    }
    arrow.position.set(hit.x, hit.y, hit.z);
    const dir = new THREE.Vector3(Math.sin(hit.yaw) * Math.cos(hit.pitch), Math.sin(hit.pitch), Math.cos(hit.yaw) * Math.cos(hit.pitch));
    arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    arrow.traverse((o) => { o.castShadow = true; });
    scene.add(arrow);
  }
}

export type MarkKind = "soot" | "house" | "blaze";

function drawMark(g: CanvasRenderingContext2D, kind: MarkKind) {
  const stroke = (points: [number, number][], width: number, color: string) => {
    // Kädellä vedetty viiva: leveys ja reuna elävät.
    for (let p = 0; p < points.length - 1; p++) {
      const [ax, ay] = points[p], [bx, by] = points[p + 1];
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 1.5);
      for (let i = 0; i <= n; i++) {
        const k = i / n, w = width * (0.75 + hash(i, p + width) * 0.45);
        g.fillStyle = color;
        g.beginPath();
        g.arc(ax + (bx - ax) * k + (hash(i, 3) - 0.5) * 2, ay + (by - ay) * k + (hash(i, 5) - 0.5) * 2, w / 2, 0, Math.PI * 2);
        g.fill();
      }
    }
  };
  if (kind === "soot") {
    // Hiiltynyt hirsi on musta: merkin alle on hangattu vaaleaa tuhkaa, johon noki piirtyy.
    for (let i = 0; i < 260; i++) {
      const a = hash(i, 30) * Math.PI * 2, d = Math.sqrt(hash(i, 31)) * 52;
      g.fillStyle = `rgba(${172 + hash(i, 32) * 30},${166 + hash(i, 32) * 28},${154 + hash(i, 32) * 24},${0.34 * (1 - d / 64)})`;
      g.beginPath();
      g.ellipse(64 + Math.cos(a) * d, 70 + Math.sin(a) * d * 0.95, 10, 5, 0.3 * (hash(i, 33) - 0.5), 0, Math.PI * 2);
      g.fill();
    }
    const soot = "rgba(6,5,5,0.92)";
    const arc: [number, number][] = [];
    for (let i = 0; i <= 12; i++) { const a = Math.PI * (1.08 + 0.84 * (i / 12)); arc.push([64 + Math.cos(a) * 46, 62 + Math.sin(a) * 34]); }
    stroke(arc, 9, soot);
    stroke([[40, 52], [30, 84], [34, 116]], 10, soot);
    stroke([[64, 46], [64, 86], [63, 122]], 11, soot);
    stroke([[88, 52], [98, 84], [94, 116]], 10, soot);
    return;
  }
  if (kind === "blaze") {
    // Vaalea lovi: kuori ja pinta on hakattu pois.
    g.fillStyle = "#c9a877";
    g.beginPath();
    g.ellipse(64, 60, 34, 56, 0.05, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(110,74,40,${0.1 + hash(i, 8) * 0.2})`;
      g.fillRect(36 + hash(i, 9) * 56, 12 + hash(i, 10) * 40, 1.4, 50);
    }
  }
  const cut = kind === "blaze" ? "rgba(46,26,14,0.95)" : "rgba(205,178,132,0.95)";
  stroke([[64, 26], [64, 96]], 7, cut);
  stroke([[64, 48], [44, 34]], 6, cut);
  stroke([[64, 66], [84, 54]], 6, cut);
}

/** Merkki pystypinnalla. `yaw` on pinnan ulospäin osoittava suunta. */
export function buildMark(scene: THREE.Object3D, kind: MarkKind, at: { x: number; y: number; z: number; yaw: number }, size: number) {
  const map = canvasTexture(128, 128, (g) => drawMark(g, kind));
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({
    map, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  }));
  mesh.position.set(at.x, at.y, at.z);
  mesh.rotation.y = at.yaw;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

/** Vanha merkki rungon kyljessä: jokainen verkon piste lepää kaarnan pinnalla. `trunk` on rungon mallin kappale
 *  paikallaan maailmassa, `yaw` merkin suunta rungosta ulospäin. */
export function buildTrunkMark(scene: THREE.Scene, trunk: THREE.Mesh, at: { x: number; y: number; z: number; yaw: number }, size: number) {
  const out = new THREE.Vector3(Math.sin(at.yaw), 0, Math.cos(at.yaw));
  const ray = new THREE.Raycaster();
  const geo = new THREE.PlaneGeometry(size, size, 6, 6);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  let depth = 0.25;
  for (let i = 0; i < pos.count; i++) {
    const p = new THREE.Vector3(at.x + pos.getX(i) * out.z, at.y + pos.getY(i), at.z - pos.getX(i) * out.x);
    ray.set(p.clone().addScaledVector(out, 1.2), out.clone().negate());
    const hit = ray.intersectObject(trunk, false)[0];
    if (hit) depth = 1.2 - hit.distance;
    pos.setZ(i, depth + 0.008);
  }
  geo.computeVertexNormals();
  // Lovi on vuosien harmaannuttama: se ei loista metsästä.
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: canvasTexture(128, 128, (g) => drawMark(g, "blaze")), color: 0xb0a898, transparent: true, depthWrite: false, roughness: 1,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  }));
  mesh.position.set(at.x, at.y, at.z);
  mesh.rotation.y = at.yaw;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

/** Yksi nokinen jälki: suunta `yaw`, pituus metreinä ja noen määrä 0..1. */
export interface SootPrint { x: number; z: number; yaw: number; length: number; soot: number; left: boolean }

/** Nokiset jalanjäljet palaneen talon ovella: hankautuneita ja epätasaisia, eivät leimattuja kuvioita. */
export function buildSootPrints(scene: THREE.Scene, prints: readonly SootPrint[], ground: Ground) {
  const map = canvasTexture(64, 128, (g) => {
    const blur = (x: number, y: number, rx: number, ry: number, alpha: number) => {
      g.save();
      g.translate(x, y);
      g.scale(rx, ry);
      const fill = g.createRadialGradient(0, 0, 0.2, 0, 0, 1);
      fill.addColorStop(0, `rgba(20,17,15,${alpha})`);
      fill.addColorStop(0.7, `rgba(22,19,16,${alpha * 0.7})`);
      fill.addColorStop(1, "rgba(22,19,16,0)");
      g.fillStyle = fill;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    };
    blur(32, 44, 24, 42, 1);
    blur(31, 74, 17, 28, 0.7);
    blur(30, 100, 19, 25, 1);
    // Kohdat, joista noki ei tarttunut maahan.
    g.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 45; i++) {
      g.fillStyle = `rgba(0,0,0,${0.25 + hash(i, 42) * 0.6})`;
      g.beginPath();
      g.ellipse(hash(i, 40) * 64, hash(i, 41) * 128, 1 + hash(i, 43) * 4, 1 + hash(i, 44) * 7, hash(i, 45) * 3, 0, Math.PI * 2);
      g.fill();
    }
  });
  const positions: number[] = [], uvs: number[] = [], colors: number[] = [], index: number[] = [];
  for (const { x, z, yaw, length, soot, left } of prints) {
    const s = Math.sin(yaw), c = Math.cos(yaw), w = length * 0.42, first = positions.length / 3;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const px = x + (u * w * c + v * length * s) / 2, pz = z + (-u * w * s + v * length * c) / 2;
      positions.push(px, ground(px, pz) + 0.02, pz);
      uvs.push(((left ? -u : u) + 1) / 2, (v + 1) / 2);
      colors.push(1, 1, 1, soot);
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map, vertexColors: true, transparent: true, depthWrite: false, roughness: 1, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  mesh.receiveShadow = true;
  scene.add(mesh);
}
