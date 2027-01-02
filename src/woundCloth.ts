import * as THREE from "three";

const { smoothstep, lerp } = THREE.MathUtils;

/** Matkaväellä helma, päällyshelma ja esiliina ovat erillisiä. Puolustajilla
 * sama materiaali jatkuu hihoihin ja isännällä myös housuihin. */
function isHem(mesh: THREE.SkinnedMesh) {
  return /_(helma|esiliina)(_|$)/.test(mesh.name)
    || mesh.name === "urho_asu_1"
    || (mesh.parent?.name === "char_isanta" && !Array.isArray(mesh.material) && /^Hero_(wool|trim)$/.test(mesh.material.name));
}

/** Laskos tehdään kerran lepoasennon koordinaateissa ennen luupainotusta.
 * Jalkojen kääntyessä +Z osoittaa ylöspäin. Reidet kannattelevat etukangasta,
 * keskikohta painuu niiden väliin ja takakangas leviää maata vasten. */
function drape(mesh: THREE.SkinnedMesh) {
  const skirt = mesh.name.includes("matkanainen");
  const apron = mesh.name.includes("esiliina");
  const elder = mesh.parent?.name === "char_isanta";
  const thigh = elder ? 0.14 : skirt ? 0.106 : mesh.name === "urho_asu_1" ? 0.094 : 0.082;
  const hips = mesh.skeleton.bones.findIndex((bone) => bone.name === "hips");
  const original = mesh.geometry;
  const { position, skinIndex, skinWeight } = original.attributes;
  const geometry = original.clone();
  const folded = geometry.getAttribute("position");
  const delta = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    if (y >= 0.96 || Math.abs(x) > 0.4) continue;
    if (elder) {
      // Isännän helmassa osa painosta on aina lantiolla, housuissa ei.
      let hem = false;
      for (let k = 0; k < 4; k++) {
        if (skinIndex.getComponent(i, k) === hips && skinWeight.getComponent(i, k) > 0) hem = true;
      }
      if (!hem) continue;
    }
    const loose = 1 - smoothstep(y, 0.745, 0.96);
    const middle = 1 - smoothstep(Math.abs(x), 0, 0.13);
    const calf = skirt ? 1 - smoothstep(y, 0.2, 0.62) : 0;
    const front = thigh - 0.038 * middle - 0.11 * calf + (apron ? 0.017 : 0);
    const back = skirt ? -0.06 : -0.109;
    const depth = z > front ? lerp(z, front, 0.79) : z < back ? lerp(z, back, 0.94) : z;
    const dz = (depth - z) * loose;
    const dx = x * loose * (skirt ? -0.16 : 0.05 * (1 - smoothstep(z, -0.12, 0.02)));
    delta.setXYZ(i, dx, 0, dz);
    folded.setXYZ(i, x + dx, y, z + dz);
  }
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute("normal"), rest = original.getAttribute("normal");
  for (let i = 0; i < position.count; i++) {
    if (delta.getX(i) === 0 && delta.getZ(i) === 0) normals.setXYZ(i, 0, 0, 0);
    else normals.setXYZ(i, normals.getX(i) - rest.getX(i), normals.getY(i) - rest.getY(i), normals.getZ(i) - rest.getZ(i));
  }
  // Fighter ei käytä GLB:n kävelyleikkeitä. Oman kopion ainoan
  // muotoavaimen sekoitus jää näytönohjaimelle.
  geometry.setAttribute("position", position.clone());
  geometry.setAttribute("normal", rest.clone());
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes = { position: [delta], normal: [normals] };
  const { morphTargetDictionary, morphTargetInfluences } = mesh;
  mesh.geometry = geometry;
  mesh.updateMorphTargets();
  return {
    set(weight: number) { mesh.morphTargetInfluences![0] = weight; },
    dispose() {
      mesh.geometry = original;
      mesh.morphTargetInfluences = morphTargetInfluences;
      mesh.morphTargetDictionary = morphTargetDictionary;
      geometry.dispose();
    },
  };
}

export function woundCloth(root: THREE.Object3D) {
  const parts: ReturnType<typeof drape>[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh && isHem(o)) parts.push(drape(o));
  });
  return {
    set(weight: number) { for (const part of parts) part.set(weight); },
    dispose() { for (const part of parts) part.dispose(); },
  };
}
