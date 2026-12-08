// Luiden suuntaus ja kahden nivelen käänteiskinematiikka kyläläisille (folk.ts, folkSeat.ts).
import * as THREE from "three";

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const v4 = new THREE.Vector3(), v5 = new THREE.Vector3(), v6 = new THREE.Vector3();

/** Kääntää luun niin, että sen oma akseli (oletus: luun pituussuunta) osoittaa annettuun
 *  suuntaan maailman koordinaatistossa; lapsiluut seuraavat. */
export function aimBone(bone: THREE.Object3D, dir: THREE.Vector3, axis?: THREE.Vector3) {
  const pw = bone.parent!.getWorldQuaternion(q1);
  const w = bone.getWorldQuaternion(q2);
  const cur = (axis ? v1.copy(axis) : v1.set(0, 1, 0)).applyQuaternion(w).normalize();
  w.premultiply(q3.setFromUnitVectors(cur, v2.copy(dir).normalize()));
  bone.quaternion.copy(pw.invert().multiply(w));
  bone.updateMatrixWorld(true);
}

/**
 * Kahden nivelen ratkaisu: olkavarsi ja kyynärvarsi (tai reisi ja sääri) niin, että ketjun pää on
 * pisteessä `end` ja keskinivel taipuu `pole`-suuntaan. Pituudet maailman mittakaavassa.
 */
export function solveTwoBone(a: THREE.Object3D, b: THREE.Object3D, l1: number, l2: number, end: THREE.Vector3, pole: THREE.Vector3) {
  const root = a.getWorldPosition(v3);
  const toward = v4.copy(end).sub(root);
  const dist = THREE.MathUtils.clamp(toward.length(), Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.999);
  toward.normalize();
  const p = v5.copy(pole).addScaledVector(toward, -pole.dot(toward));
  if (p.lengthSq() < 1e-8) p.set(0, -1, 0).addScaledVector(toward, toward.y);
  p.normalize();
  const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const height = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const mid = v6.copy(root).addScaledVector(toward, along).addScaledVector(p, height);
  aimBone(a, mid.clone().sub(root));
  const midNow = b.getWorldPosition(v3);
  aimBone(b, v4.copy(end).sub(midNow));
}

/** Asettaa luun maailman kierron. */
export function setWorldQuaternion(bone: THREE.Object3D, world: THREE.Quaternion) {
  bone.quaternion.copy(bone.parent!.getWorldQuaternion(q1).invert().multiply(world));
  bone.updateMatrixWorld(true);
}
