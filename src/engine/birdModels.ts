import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import birdsUrl from "../../assets/animals/linnut.glb?url";
import { BIRD_SPECIES, type SpeciesId } from "../fauna/birds";
import { loadGltf } from "../folk";

// Blenderin yksikkömallin saranat. Nokka osoittaa +Z-akselille ja jalat ovat maassa.
const WING_X = 0.12, WING_Y = 0.28, NECK_Y = 0.30, NECK_Z = 0.20;
const PARTS = ["runko", "siivet", "paa"] as const;

/** Muotoavaimen suhteelliset siirtymät luetaan varjostimessa lintukohtaisella painolla. */
function foldOffsets(count: number, attribute?: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const offsets = new THREE.Float32BufferAttribute(count * 3, 3);
  if (attribute) {
    for (let i = 0; i < count; i++) offsets.setXYZ(i, attribute.getX(i), attribute.getY(i), attribute.getZ(i));
  }
  return offsets;
}

function birdGeometry(scene: THREE.Object3D, species: SpeciesId): THREE.BufferGeometry {
  const parts = PARTS.map((part, index) => {
    const name = `${species}_${part}`;
    const mesh = scene.getObjectByName(name);
    if (!(mesh instanceof THREE.Mesh)) throw new Error(`Lintumallista puuttuu verkko ${name}`);
    const geometry = mesh.geometry.clone();
    const count = geometry.attributes.position.count;
    const fold = mesh.morphTargetDictionary?.fold;
    const position = fold === undefined ? undefined : geometry.morphAttributes.position?.[fold];
    const normal = fold === undefined ? undefined : geometry.morphAttributes.normal?.[fold];
    if (part === "siivet" && (!geometry.morphTargetsRelative || position?.count !== count || normal?.count !== count)) {
      throw new Error(`Lintumallista puuttuu siipien fold-muotoavain: ${name}`);
    }

    geometry.setAttribute("aPart", new THREE.Float32BufferAttribute(new Float32Array(count).fill(index), 1));
    geometry.setAttribute("aFoldOffset", foldOffsets(count, position));
    geometry.setAttribute("aFoldNormalOffset", foldOffsets(count, normal));
    // Osat saavat samat attribuutit ennen yhdistämistä yhdeksi instanssigeometriaksi.
    geometry.morphAttributes = {};
    geometry.morphTargetsRelative = false;
    return geometry;
  });
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error(`Lintumallin verkkojen yhdistäminen epäonnistui: ${species}`);
  return merged;
}

export async function loadBirdGeometries(): Promise<Record<SpeciesId, THREE.BufferGeometry>> {
  const { scene } = await loadGltf(birdsUrl);
  const species = Object.keys(BIRD_SPECIES) as SpeciesId[];
  return Object.fromEntries(species.map((id) => [id, birdGeometry(scene, id)])) as Record<SpeciesId, THREE.BufferGeometry>;
}

export function birdMaterial(): THREE.Material {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        attribute float aPart;
        attribute vec3 aAnim, aFoldOffset, aFoldNormalOffset;
        vec2 birdRotate(vec2 v, float angle) {
          float c = cos(angle), s = sin(angle);
          return vec2(v.x * c - v.y * s, v.x * s + v.y * c);
        }`)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
        if (aPart > 0.5 && aPart < 1.5) {
          float side = position.x < 0.0 ? -1.0 : 1.0;
          objectNormal = normalize(objectNormal + aFoldNormalOffset * aAnim.y);
          vec2 n = birdRotate(vec2(side * objectNormal.x, objectNormal.y), aAnim.x);
          objectNormal.xy = vec2(side * n.x, n.y);
        } else if (aPart > 1.5) {
          objectNormal.yz = birdRotate(objectNormal.yz, aAnim.z);
        }`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        if (aPart > 0.5 && aPart < 1.5) {
          float side = position.x < 0.0 ? -1.0 : 1.0;
          transformed += aFoldOffset * aAnim.y;
          vec2 hinge = vec2(${WING_X}, ${WING_Y});
          vec2 wing = birdRotate(vec2(side * transformed.x, transformed.y) - hinge, aAnim.x) + hinge;
          transformed.xy = vec2(side * wing.x, wing.y);
        } else if (aPart > 1.5) {
          vec2 neck = vec2(${NECK_Y}, ${NECK_Z});
          transformed.yz = birdRotate(transformed.yz - neck, aAnim.z) + neck;
        }`);
  };
  material.customProgramCacheKey = () => "fauna-bird-glb";
  return material;
}
