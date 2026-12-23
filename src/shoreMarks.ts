// Kotirannan vesiraja: ura, jonka vihollisten vene painoi hiekkaan, ja sen vieressä muutama jalanpainauma.
// Maaston verkko on tähän liian harva (1,2 m), joten painaumat ovat tiheä paikka sen päällä: paikka käyttää
// maaston omaa materiaalia, nousee muutaman sentin ja vajoaa reunoilta maan alle, joten saumaa ei näy.
import * as THREE from "three";
import { noise2 } from "./noise";

/** Veneen paikka: vesirajan kohta ja suunta maalta vedelle (yaw 0 = +z). */
export interface Landing { x: number; z: number; yaw: number }

const HALF_WIDTH = 1.35, INLAND = 3.4, SEAWARD = 0.9, CELL = 0.035;
/** Koskemattoman hiekan korkeus maaston yllä; syvin painauma jää juuri maaston pinnan yläpuolelle. */
const LEVEL = 0.055, FLOOR = 0.008;
/** Veneen keulan etäisyys vesirajasta maalle päin ja pohjan puolileveys. */
const BOW = 2.7, HULL = 0.42;

/** Jalanpainaumat veneen omissa koordinaateissa: u sivulle, v vedelle päin. Kolme saapasta ja kahdet pienet jalat. */
const PRINTS: readonly { u: number; v: number; turn: number; length: number }[] = [
  { u: -0.86, v: -1.35, turn: 0.12, length: 0.3 },
  { u: -0.68, v: -0.62, turn: -0.1, length: 0.3 },
  { u: 0.98, v: -0.95, turn: -0.25, length: 0.31 },
  { u: 0.7, v: -1.6, turn: -0.12, length: 0.22 },
  { u: 0.84, v: -1.2, turn: 0.05, length: 0.22 },
  { u: 0.68, v: -0.6, turn: -0.3, length: 0.19 },
  { u: 0.81, v: -0.3, turn: -0.2, length: 0.19 },
];

const smooth = THREE.MathUtils.smoothstep;

/** Painauman syvyys 0..1 ja reunalle noussut hiekka 0..1 veneen koordinaateissa. */
export function pressedSand(u: number, v: number): { depth: number; ridge: number } {
  let depth = 0, ridge = 0;
  // Pohja kapenee keulaa kohti; leveys elää, koska venettä on kiskottu puolelta toiselle.
  const along = v + BOW;
  if (along > -0.3) {
    const wobble = (noise2(v * 1.9 + 4, 2.3) - 0.5) * 0.14;
    const half = HULL * Math.sqrt(smooth(along, -0.05, 1.5)) + 0.03;
    const side = Math.abs(u - wobble);
    const start = smooth(along, -0.05, 0.35);
    depth = Math.max((1 - smooth(side, half * 0.55, half)) * 0.62, 1 - smooth(side, 0.035, 0.095)) * start;
    ridge = (1 - smooth(Math.abs(side - half - 0.07), 0, 0.1)) * start * (0.45 + 0.75 * noise2(v * 3.1, u > 0 ? 7 : 11));
    // Keulan eteen työntynyt hiekkakasa.
    ridge = Math.max(ridge, 1 - smooth(Math.hypot(u - wobble, (along + 0.08) * 1.6), 0.05, 0.24));
  }
  for (const print of PRINTS) {
    const s = Math.sin(print.turn), c = Math.cos(print.turn), du = u - print.u, dv = v - print.v;
    const a = (du * c - dv * s) / print.length, b = (du * s + dv * c) / print.length;
    if (Math.abs(a) > 0.6 || Math.abs(b) > 0.9) continue;
    // Päkiä ja kantapää: arvo 1 on jäljen reuna.
    const edge = Math.min(Math.hypot(a / 0.21, (b - 0.17) / 0.34), Math.hypot(a / 0.16, (b + 0.32) / 0.19));
    depth = Math.max(depth, (1 - smooth(edge, 0.65, 1.05)) * 0.95);
    if (edge > 0.95) ridge = Math.max(ridge, (1 - smooth(edge, 1.0, 1.5)) * 0.4);
  }
  return { depth, ridge: depth > 0.4 ? 0 : ridge };
}

export function buildShoreMarks(scene: THREE.Scene, ground: THREE.Mesh, at: Landing) {
  const source = ground.geometry as THREE.PlaneGeometry;
  const { width, widthSegments: seg } = source.parameters;
  const step = width / seg;
  /** Maaston kärkipisteen arvo samassa kolmiossa, jonka näytönohjain piirtää. */
  const sample = (name: string, item: number, x: number, z: number) => {
    const attr = source.getAttribute(name);
    const gx = (x + width / 2) / step, gz = (z + width / 2) / step;
    const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz;
    const get = (i: number, j: number) => attr.getComponent(ix + i + (iz + j) * (seg + 1), item);
    return fx + fz <= 1
      ? get(0, 0) + (get(1, 0) - get(0, 0)) * fx + (get(0, 1) - get(0, 0)) * fz
      : get(1, 1) + (get(0, 1) - get(1, 1)) * (1 - fx) + (get(1, 0) - get(1, 1)) * (1 - fz);
  };
  const lift = (u: number, v: number) => {
    const inside = Math.min(HALF_WIDTH - Math.abs(u), v + INLAND, SEAWARD - v) + (noise2(u * 2.3, v * 2.3) - 0.5) * 0.12;
    const { depth, ridge } = pressedSand(u, v);
    const y = THREE.MathUtils.lerp(LEVEL, FLOOR, depth) + ridge * 0.045 + (noise2(u * 9, v * 9) - 0.5) * 0.006;
    return THREE.MathUtils.lerp(-0.05, y, smooth(inside, 0.05, 0.6));
  };
  const nu = Math.round((HALF_WIDTH * 2) / CELL), nv = Math.round((INLAND + SEAWARD) / CELL);
  const count = (nu + 1) * (nv + 1), s = Math.sin(at.yaw), c = Math.cos(at.yaw);
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), splat = new Float32Array(count * 3);
  const tint = new Float32Array(count * 2), index: number[] = [];
  const n = new THREE.Vector3();
  for (let j = 0, i = 0; j <= nv; j++) {
    for (let k = 0; k <= nu; k++, i++) {
      const u = -HALF_WIDTH + (k / nu) * HALF_WIDTH * 2, v = -INLAND + (j / nv) * (INLAND + SEAWARD);
      const x = at.x + u * c + v * s, z = at.z - u * s + v * c;
      position.set([x, sample("position", 1, x, z) + lift(u, v), z], i * 3);
      const e = CELL * 0.6;
      const du = (lift(u + e, v) - lift(u - e, v)) / (2 * e), dv = (lift(u, v + e) - lift(u, v - e)) / (2 * e);
      const ny = sample("normal", 1, x, z);
      n.set(sample("normal", 0, x, z) / ny - (du * c + dv * s), 1, sample("normal", 2, x, z) / ny - (dv * c - du * s)).normalize();
      normal.set([n.x, n.y, n.z], i * 3);
      splat.set([0, 1, 2].map((item) => sample("splat", item, x, z)), i * 3);
      // Painauman pohjalla hiekka on märkää ja tummaa, reunalle noussut hiekka kuivaa ja vaaleaa.
      const { depth, ridge } = pressedSand(u, v);
      tint.set([sample("tint", 0, x, z) + ridge * 0.22, sample("tint", 1, x, z) + depth * 0.7], i * 2);
      if (j < nv && k < nu) index.push(i, i + nu + 1, i + 1, i + 1, i + nu + 1, i + nu + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geo.setAttribute("splat", new THREE.BufferAttribute(splat, 3));
  geo.setAttribute("tint", new THREE.BufferAttribute(tint, 2));
  geo.setAttribute("burnt", new THREE.BufferAttribute(new Float32Array(count), 1));
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, ground.material);
  mesh.receiveShadow = true;
  scene.add(mesh);
}
