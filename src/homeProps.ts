// Kotirannan jäljet koodilla: viitan alla makaava isä, nuolet hirressä, noki- ja puumerkit sekä nokiset jalanjäljet ovella.
import * as THREE from "three";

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

/** Isä viittansa alla; `yaw` on suunta jaloista päähän. */
export function buildCoveredBody(scene: THREE.Scene, at: { x: number; z: number; yaw: number }, ground: Ground) {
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
  const map = canvasTexture(256, 256, (g) => {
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
  // Kivet, joilla äiti painoi viitan reunat.
  const stone = new THREE.MeshStandardMaterial({ color: 0x77736b, roughness: 0.95 });
  [[-0.54, 0.86], [0.55, 0.78], [-0.56, 0.05], [0.56, -0.2], [-0.52, -0.72], [0.52, -0.75]].forEach(([u, v], i) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.075 + 0.03 * hash(i, 4), 1), stone);
    const x = at.x + u * c + v * s, z = at.z - u * s + v * c;
    rock.position.set(x, ground(x, z) + 0.045, z);
    rock.scale.set(1.25, 0.75, 1);
    rock.rotation.y = i * 1.7;
    rock.castShadow = rock.receiveShadow = true;
    scene.add(rock);
  });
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
export function buildMark(scene: THREE.Scene, kind: MarkKind, at: { x: number; y: number; z: number; yaw: number }, size: number) {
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
