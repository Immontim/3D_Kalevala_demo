import { MathUtils, Quaternion, Vector3, type Object3D, type PlaneGeometry } from "three";

/** Vaakatasoon käännetty neliöverkko. PlaneGeometry jakaa ruudun koillisesta
 * lounaaseen. Käytä saman kolmion korkeutta kuin piirtäjä myös harjun taitteessa. */
export function groundSampler(geometry: PlaneGeometry) {
  const { width, widthSegments: n } = geometry.parameters;
  const position = geometry.getAttribute("position");
  return (x: number, z: number) => {
    const u = MathUtils.clamp((x / width + 0.5) * n, 0, n);
    const v = MathUtils.clamp((z / width + 0.5) * n, 0, n);
    const col = Math.min(n - 1, Math.floor(u)), row = Math.min(n - 1, Math.floor(v));
    const i = row * (n + 1) + col, a = u - col, b = v - row;
    const east = position.getY(i + 1), south = position.getY(i + n + 1);
    return a + b <= 1
      ? position.getY(i) * (1 - a - b) + east * a + south * b
      : position.getY(i + n + 2) * (a + b - 1) + east * (1 - b) + south * (1 - a);
  };
}

const up = new Vector3(0, 1, 0);
const identity = new Quaternion();
const normal = new Vector3();
const tilt = new Quaternion();
const radii = new Float64Array(5);
const heights = new Float64Array(3 * radii.length);
const resting = new WeakMap<Object3D, {
  x: number; y: number; z: number; yaw: number; time: number;
  groundHeight: (x: number, z: number) => number;
  tilt: Quaternion; lift: number;
}>();

/** Pelipaikka säilyy jalkojen alla. Kallista vain kuvaa, kun paino siirtyy maahan. */
export function alignWoundGround(
  root: Object3D, yaw: number, time: number, groundHeight: (x: number, z: number) => number,
) {
  const weight = MathUtils.smoothstep(time, 0.18, 1.05);
  if (!weight) return;
  const { x, y, z } = root.position;
  // Maasto ei liiku. Hengitys ja kuolevan veltostuminen eivät siirrä tukitasoa.
  const cached = resting.get(root);
  if (cached && cached.x === x && cached.y === y && cached.z === z && cached.yaw === yaw
    && cached.time === time && cached.groundHeight === groundHeight) {
    root.quaternion.premultiply(cached.tilt);
    root.position.y += cached.lift;
    return;
  }
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  // Kantapäät liukuvat eteen ja pää laskeutuu taakse (Fighter.applyWound).
  const sit = MathUtils.smoothstep(time, 0.18, 1.3);
  const lie = MathUtils.smoothstep(time, 1.3, 2.2);
  // Istuessa takimmainen rivi on tukikäden kohdalla, makuulla takaraivon.
  const back = 0.78 * sit + 0.33 * lie;
  const front = 0.16 + 0.35 * MathUtils.smoothstep(sit, 0.45, 1);
  const center = (front - back) / 2;
  const step = (front + back) / 4;
  const arm = 0.22 * sit + 0.19 * Math.sin(Math.PI * lie);
  radii.fill(0.16);
  radii[0] += arm * (1 - lie);
  radii[1] += arm * lie;
  // Pienimmän neliösumman taso viidestä poikkileikkauksesta. Symmetrisessä
  // ruudukossa sivu- ja pituuskaltevuuden voi ratkaista erikseen.
  let sum = 0, across = 0, along = 0, index = 0, sideSquares = 0;
  for (let i = -2; i <= 2; i++) {
    const forward = center + step * i;
    const radius = radii[i + 2];
    sideSquares += 2 * radius * radius;
    for (let j = -1; j <= 1; j++) {
      const side = radius * j;
      const h = groundHeight(x + cos * side + sin * forward, z - sin * side + cos * forward) - y;
      heights[index++] = h;
      sum += h;
      across += side * h;
      along += i * h;
    }
  }
  const mean = sum / heights.length;
  const dx = across / sideSquares, dz = along / (30 * step);
  // Jyrkän reunan takia istuja ei saa kaatua. Pehmennä myös yksittäisen
  // kohouman vaikutusta, jotta muu vartalo ei jää ilmaan.
  normal.set(-dx * cos - dz * sin, 1, dx * sin - dz * cos).normalize();
  tilt.setFromUnitVectors(up, normal);
  const angle = tilt.angleTo(identity);
  tilt.slerp(identity, 1 - weight * (angle > 0.55 ? 0.55 / angle : 1));
  let peak = 0;
  index = 0;
  for (let i = -2; i <= 2; i++) {
    const radius = radii[i + 2];
    for (let j = -1; j <= 1; j++) {
      peak = Math.max(peak, heights[index++] - mean - dz * step * i - dx * radius * j);
    }
  }
  const lift = weight * MathUtils.clamp(mean - dz * center + Math.min(0.035, peak * 0.65), -0.08, 0.08);
  root.quaternion.premultiply(tilt);
  root.position.y += lift;
  if (time === 1.3 || time === 2.2) {
    resting.set(root, { x, y, z, yaw, time, groundHeight, tilt: tilt.clone(), lift });
  }
}
