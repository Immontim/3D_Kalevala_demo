// Rotkon kallion pinnan vaihtelu pelin shaderissa (omistaja 2026-12-20: seinä näytti louhitulta, kuvat Orinorosta
// ja Kolvananuurosta). Malli antaa harmaan kivitekstuurin ja verteksivärit; tämä lisää maailman koordinaateissa:
// isot lämpimän ja kylmän harmaan läikät, tummat valumajuovat pystypinnoille, ruosteläikät, vaalean
// jäkälän pystypinnoille ja sammalen kielekkeille ja vaakapinnoille. Värit ovat lineaarisessa väriavaruudessa.
import type * as THREE from "three";

const NOISE = /* glsl */ `
varying vec3 vRkPos;
varying vec3 vRkN;
float rkH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rkN(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(rkH(i), rkH(i + vec3(1, 0, 0)), f.x), mix(rkH(i + vec3(0, 1, 0)), rkH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(rkH(i + vec3(0, 0, 1)), rkH(i + vec3(1, 0, 1)), f.x), mix(rkH(i + vec3(0, 1, 1)), rkH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float rkFbm(vec3 p) { return 0.5 * rkN(p) + 0.3 * rkN(p * 2.03 + 1.7) + 0.2 * rkN(p * 4.11 + 3.1); }
`;

const SURFACE = /* glsl */ `
{
  vec3 P = vRkPos;
  vec3 N = normalize(vRkN);
  float upF = smoothstep(0.25, 0.7, N.y);
  float wall = 1.0 - upF;
  // Isot sävyläiskät: lämmin ruskeanharmaa ja kylmä siniharmaa, sekä vaaleus.
  float big = rkFbm(P * 0.07);
  diffuseColor.rgb *= mix(vec3(0.86, 0.93, 1.04), vec3(1.1, 0.98, 0.84), smoothstep(0.3, 0.7, big));
  diffuseColor.rgb *= mix(0.72, 1.22, rkN(P * 0.21 + 3.1)) * mix(0.85, 1.12, rkN(vec3(P.x, P.y * 0.35, P.z) * 0.9 + 4.0));
  // Hieno rakeisuus tekstuurin naarmujen tilalle (ei suuntaa, ei toistoa).
  diffuseColor.rgb *= mix(0.86, 1.1, rkFbm(P * 3.7 + 13.0));
  // Tummat valumajuovat pystypinnoilla (venytetty kohina pystysuunnassa).
  float streak = rkN(vec3(P.x * 0.9, P.y * 0.06, P.z * 0.9) + 7.0);
  diffuseColor.rgb *= 1.0 - 0.34 * smoothstep(0.55, 0.85, streak) * wall;
  // Ruosteenruskeat läikät.
  float rust = smoothstep(0.66, 0.84, rkN(P * 0.45 + 11.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.25, 0.86, 0.62), rust * 0.6);
  // Jäkälä: vaalea harmaanvihreä rupi pystypinnoilla.
  // Pieniä pyöreitä läikkiä ryppäinä: ryväsmaski isossa mittakaavassa, läikät pienessä.
  float cluster = smoothstep(0.45, 0.7, rkN(P * 0.28 + 9.0));
  float lichen = smoothstep(0.58, 0.72, rkFbm(P * 3.1 + 5.0)) * cluster * wall;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.33, 0.25) * mix(0.8, 1.15, rkN(P * 9.0)), lichen * 0.55);
  // Sammal: kielekkeillä ja vaakapinnoilla laajasti, pystypinnoilla läikkinä.
  float mn = rkFbm(P * 0.45 + 2.0);
  float moss = max(upF * smoothstep(0.28, 0.5, mn), wall * smoothstep(0.64, 0.8, mn) * 0.85);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.085, 0.02) * mix(0.75, 1.45, rkN(P * 2.7)), moss);
  diffuseColor.rgb = min(diffuseColor.rgb, vec3(0.9));
}
`;

/** Lisää kallion vaihtelun materiaaliin (MeshStandardMaterial, myös instanssoidut mallit). */
export function addRockVariation(m: THREE.MeshStandardMaterial) {
  // Sama materiaali voi tulla vastaan usean mallin kautta: muokkaus vain kerran.
  if (m.userData.rockVariation) return;
  m.userData.rockVariation = true;
  m.normalScale.multiplyScalar(0.5);
  // Ketjutetaan mahdollinen aiempi muokkaus (esim. lähihäivytys), kuten foliageFade.ts.
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (this: THREE.Material, shader, renderer) {
    prev.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRkPos;\nvarying vec3 vRkN;")
      .replace("#include <project_vertex>", `#include <project_vertex>
  {
    mat4 rkM = modelMatrix;
    #ifdef USE_INSTANCING
      rkM = modelMatrix * instanceMatrix;
    #endif
    vRkPos = (rkM * vec4(transformed, 1.0)).xyz;
    vRkN = mat3(rkM) * objectNormal;
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${NOISE}`)
      // Kivitekstuurin toistuvat vinot naarmut tekivät seinästä louhitun näköisen: kontrastista jää 30 %.
      .replace("#include <map_fragment>", `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D(map, vMapUv);
  // Kohti tekstuurin omaa keskiarvoa (pienin mip-taso), hieman vaaleammaksi: kirkkaus ei hyppää.
  vec3 rkMean = textureLod(map, vMapUv, 12.0).rgb * 1.12;
  sampledDiffuseColor.rgb = mix(rkMean, sampledDiffuseColor.rgb, 0.3);
  diffuseColor *= sampledDiffuseColor;
#endif`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${SURFACE}`);
  };
  m.customProgramCacheKey = function (this: THREE.Material) { return `${prevKey.call(this)}|rotko-rock-1`; };
  m.needsUpdate = true;
}
