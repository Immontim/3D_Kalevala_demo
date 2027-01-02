// Veren yhteinen valaistus: maan tipat, lammikot, vaatteiden tahrat ja ilmassa lentävät pisarat noudattavat
// paikan säätä ja vuorokaudenaikaa. Uusi verimateriaali kulkee aina tämän kautta.
import * as THREE from "three";
import { dimSunHighlight, type SummerLighting } from "./summerLighting";

/** Auringon kiillon enimmäisosuus. Täysi kiilto tekisi litteästä läikästä valkoisen peilin. */
const MAX_GLINT = 0.06;

/** Kirkkaan keskipäivän valo maahan (summerLighting): itsevalaisevan värin vertailutaso. */
const NOON = 3.6 * Math.sin(THREE.MathUtils.degToRad(47)) + 2;

type SunAndSky = Pick<SummerLighting, "sunGlint" | "direct" | "indirect" | "sunPosition">;

/** Auringon kiilto veressä (0–MAX_GLINT) ja maahan osuvan valon osuus kirkkaasta keskipäivästä (0–1). */
export function bloodLight(light: SunAndSky) {
  const height = light.sunPosition.y / light.sunPosition.length();
  return {
    glint: MAX_GLINT * light.sunGlint,
    level: Math.min(1, (light.direct * height + light.indirect) / NOON),
  };
}

let current = { glint: MAX_GLINT, level: 1 };

/** buildWorld asettaa tämän ennen kuin yhtäkään verimateriaalia piirretään. */
export function setBloodLight(light: SunAndSky) { current = bloodLight(light); }

/** Valaistu veri: auringon kiilto sään mukaan, oma hehku valon määrän mukaan. Kutsutaan kerran materiaalia kohti. */
export function weatherBlood(material: THREE.MeshStandardMaterial) {
  if (material.userData.weatherBlood) return;
  material.userData.weatherBlood = true;
  material.emissiveIntensity *= current.level;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = dimSunHighlight(shader.fragmentShader, current.glint);
  };
}

/** Valaisemattomat pisarat: väri himmenee yhtä paljon kuin maahan osuva valo. */
export function weatherBloodColor(color: number) {
  return new THREE.Color(color).multiplyScalar(current.level);
}
