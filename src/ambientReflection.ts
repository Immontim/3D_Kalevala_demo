// Three.js 0.188 heijastaa taivaan perusvalon (HemisphereLight) kaikista pinnoista. Pelin valaistus on säädetty ilman sitä:
// kasvillisuus haalistui ja vesi, jolla on jo oma ympäristökuva, vaaleni kahdesta heijastuksesta. Ulkoasu pidetään ennallaan.
import * as THREE from "three";

const SIGNATURE = "vec3 getIndirectLightRadiance( const in vec3 lookupVec, const in vec3 lookupNormal, const in float roughness ) {";

/** Poistaa perusvalon heijastuksen sävyttimen lähteestä. Virhe, jos Three.js on muuttanut kohtaa: silloin ratkaisu mietitään uudelleen. */
export function withoutAmbientReflection(chunk: string): string {
  if (chunk.split(SIGNATURE).length !== 2) throw new Error("Three.js:n perusvalon heijastus on muuttunut: tarkista ambientReflection.ts");
  return chunk.replace(SIGNATURE, `${SIGNATURE}\n\n\treturn vec3( 0.0 );\n}\n\nvec3 unusedIndirectLightRadiance( const in vec3 lookupVec, const in vec3 lookupNormal, const in float roughness ) {`);
}

/** Kutsutaan kerran ennen ensimmäisen materiaalin kääntämistä. */
export function disableAmbientReflection() {
  THREE.ShaderChunk.lights_pars_begin = withoutAmbientReflection(THREE.ShaderChunk.lights_pars_begin);
}
