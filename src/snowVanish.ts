// Louhen katoaminen: hahmo jähmettyy huurteeseen ja hajoaa ylhäältä alas lumihiutaleiksi, jotka tuuli puhaltaa pois
// (omistaja 2026-12-23). Hahmon pinta leikataan pois varjostimessa korkeuden mukaan, ja leikkauskohdan pinnasta
// lähtee hiutaleita. Hiutaleiden rata lasketaan kokonaan näytönohjaimella: yksi piirtokutsu, ei työtä joka ruudulla.
//
// Varjostinlisäys tehdään jo hahmon latauksessa, jotta katoamisen alku ei tökkää kääntämiseen.
import * as THREE from "three";

export const SNOW_VANISH = {
  /** Huurre leviää ennen hajoamista (s). */
  frost: 0.7,
  /** Hajoaminen päälaelta helmaan (s). */
  dissolve: 3.4,
  /** Pisin hiutaleen elinaika (s). */
  flakeLife: 3.6,
  flakes: 2600,
  /** Rajan rosoisuus (m). */
  ragged: 0.2,
} as const;
/** Koko tehosteen kesto: viimeinen hiutale on haihtunut. */
export const SNOW_VANISH_SECONDS = SNOW_VANISH.frost + SNOW_VANISH.dissolve + SNOW_VANISH.flakeLife;

/** Leikkauksen korkeus hetkellä t: pysyy päälaen yläpuolella huurteen ajan ja laskee sitten tasaisesti maan alle. */
export function snowCut(t: number, top: number, bottom: number): number {
  const k = Math.min(1, Math.max(0, (t - SNOW_VANISH.frost) / SNOW_VANISH.dissolve));
  return top + SNOW_VANISH.ragged - k * (top + SNOW_VANISH.ragged - bottom + 0.05);
}
/** Hetki, jolloin leikkaus ohittaa korkeuden y (rosoisuus mukana lisäyksenä `rough`). */
export function snowBirth(y: number, rough: number, top: number, bottom: number): number {
  const from = top + SNOW_VANISH.ragged;
  return SNOW_VANISH.frost + (SNOW_VANISH.dissolve * (from - y - rough)) / (from - bottom + 0.05);
}

const NOISE = /* glsl */ `
float snowHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float snowNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(snowHash(i), snowHash(i + vec3(1,0,0)), f.x), mix(snowHash(i + vec3(0,1,0)), snowHash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(snowHash(i + vec3(0,0,1)), snowHash(i + vec3(1,0,1)), f.x), mix(snowHash(i + vec3(0,1,1)), snowHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

interface Uniforms { uSnowCut: { value: number }; uSnowFrost: { value: number } }

function patch(material: THREE.Material, uniforms: Uniforms, key: string) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSnowPos;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvSnowPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vSnowPos;\nuniform float uSnowCut;\nuniform float uSnowFrost;\n${NOISE}`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
  float snowEdge = 1.0;
  if (uSnowFrost > 0.0) {
    snowEdge = uSnowCut - vSnowPos.y - ${SNOW_VANISH.ragged.toFixed(2)} * (0.65 * snowNoise(vSnowPos * 13.0) + 0.35 * snowNoise(vSnowPos * 47.0));
    if (snowEdge < 0.0) discard;
  }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
  if (uSnowFrost > 0.0) {
    // Huurre kasvaa hienojakoisina läikkinä ja peittää lopulta koko hahmon; kuviot kuultavat vielä läpi.
    float grain = 0.55 * snowNoise(vSnowPos * 30.0) + 0.45 * snowNoise(vSnowPos * 95.0);
    float rime = smoothstep(1.0 - 1.15 * uSnowFrost, 1.45 - 1.15 * uSnowFrost, grain) * (0.55 + 0.3 * grain);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.83, 0.97), max(rime, smoothstep(0.3, 0.02, snowEdge)));
  }`);
  };
  material.customProgramCacheKey = () => key;
}

const FLAKE_VERTEX = /* glsl */ `
attribute float aBirth;
attribute vec4 aSeed;
uniform float uTime, uPx;
uniform vec2 uWind;
varying float vAlpha;
varying float vSpin;
varying float vShade;
void main() {
  float life = ${SNOW_VANISH.flakeLife.toFixed(1)} * (0.55 + 0.45 * aSeed.x);
  float age = uTime - aBirth;
  if (age < 0.0 || age > life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vAlpha = 0.0; vSpin = 0.0; vShade = 0.0; return; }
  vec3 p = position;
  // Hiutale irtoaa hitaasti, tarttuu puuskaan ja leijuu pois; pieni nousu ja pyörre erottavat hiutaleet toisistaan.
  float blow = (0.35 * age + 0.62 * age * age) * (0.55 + 0.9 * aSeed.y);
  p.xz += uWind * blow;
  p.y += age * (0.42 * aSeed.z - 0.12) - 0.05 * age * age;
  float swirl = min(1.0, age) * (0.10 + 0.28 * aSeed.w);
  p += swirl * vec3(sin(age * 3.1 + aSeed.x * 40.0), 0.7 * sin(age * 2.3 + aSeed.y * 40.0), cos(age * 2.7 + aSeed.z * 40.0));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float size = 0.02 + 0.045 * aSeed.w * aSeed.w;
  gl_PointSize = max(1.5, size * uPx * projectionMatrix[1][1] / max(0.1, -mv.z));
  vAlpha = smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(life * 0.6, life, age));
  vShade = aSeed.x;
  vSpin = aSeed.y * 6.28 + age * (aSeed.z - 0.5) * 4.0;
}`;
const FLAKE_FRAGMENT = /* glsl */ `
varying float vAlpha;
varying float vSpin;
varying float vShade;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  // Kuusi sakaraa: kulma taitetaan yhteen sektoriin, ja sakarassa on yksi poikkioksa.
  float a = mod(atan(p.y, p.x) + vSpin, 1.0472) - 0.5236;
  vec2 q = r * vec2(cos(a), abs(sin(a)));
  float arm = 1.0 - smoothstep(0.05, 0.15, q.y);
  float twig = 1.0 - smoothstep(0.05, 0.14, abs(q.y - (q.x - 0.45) * 0.9));
  float flake = max(arm, twig * step(0.45, q.x) * step(q.x, 0.8)) * (1.0 - smoothstep(0.8, 1.0, r));
  float alpha = vAlpha * max(flake, 1.0 - smoothstep(0.0, 0.4, r));
  if (alpha < 0.02) discard;
  // Osa hiutaleista on kirkkaita, osa sinertävän varjoisia: ne erottuvat sekä metsää että vaaleaa utua vasten.
  gl_FragColor = vec4(mix(vec3(0.30, 0.42, 0.62), vec3(0.95, 1.0, 1.08), step(0.45, vShade)), alpha * 0.95);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class SnowVanish {
  private readonly uniforms: Uniforms = { uSnowCut: { value: 1e6 }, uSnowFrost: { value: 0 } };
  private readonly meshes: THREE.Mesh[] = [];
  private flakes: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  private t = 0;
  private top = 0;
  private bottom = 0;

  /** Valmistelee hahmon: omat kopiot materiaaleista, joten jaettu malli ei muutu. */
  constructor(private readonly root: THREE.Object3D) {
    const copies = new Map<THREE.Material, THREE.Material>();
    const depth = new THREE.MeshDepthMaterial();
    patch(depth, this.uniforms, "snow-vanish-depth");
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      let copy = copies.get(mesh.material);
      if (!copy) {
        copy = mesh.material.clone();
        patch(copy, this.uniforms, "snow-vanish");
        copies.set(mesh.material, copy);
      }
      mesh.material = copy;
      mesh.customDepthMaterial = depth;
      this.meshes.push(mesh);
    });
  }

  /** Aloittaa hajoamisen hahmon nykyisestä asennosta. `wind` = tuulen suunta maassa (yksikkövektori). */
  start(wind: { x: number; z: number }) {
    this.root.updateWorldMatrix(true, true);
    const { positions, top, bottom } = this.sampleSurface(SNOW_VANISH.flakes);
    this.top = top;
    this.bottom = bottom;
    const n = positions.length / 3;
    const birth = new Float32Array(n), seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      birth[i] = snowBirth(positions[i * 3 + 1], Math.random() * SNOW_VANISH.ragged, top, bottom);
      for (let k = 0; k < 4; k++) seed[i * 4 + k] = Math.random();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aBirth", new THREE.BufferAttribute(birth, 1));
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
    const material = new THREE.ShaderMaterial({
      vertexShader: FLAKE_VERTEX, fragmentShader: FLAKE_FRAGMENT, transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uPx: { value: 400 }, uWind: { value: new THREE.Vector2(wind.x, wind.z) } },
    });
    const flakes = new THREE.Points(geometry, material);
    flakes.frustumCulled = false;
    const size = new THREE.Vector2();
    flakes.onBeforeRender = (renderer) => {
      const target = renderer.getRenderTarget();
      material.uniforms.uPx.value = (target ? target.height : renderer.getDrawingBufferSize(size).y) / 2;
    };
    this.flakes = flakes;
    // Pisteet ovat maailman koordinaateissa, joten ne eivät saa periä hahmon paikkaa: kiinnitys kohtaukseen.
    let scene: THREE.Object3D = this.root;
    while (scene.parent) scene = scene.parent;
    scene.add(flakes);
    this.t = 0;
    this.update(0);
  }

  /** Palauttaa true, kun viimeinenkin hiutale on haihtunut. */
  update(dt: number): boolean {
    this.t += dt;
    this.uniforms.uSnowFrost.value = Math.min(1, Math.max(0.001, this.t / SNOW_VANISH.frost));
    this.uniforms.uSnowCut.value = snowCut(this.t, this.top, this.bottom);
    if (this.flakes) this.flakes.material.uniforms.uTime.value = this.t;
    if (this.t > SNOW_VANISH.frost + SNOW_VANISH.dissolve) for (const mesh of this.meshes) mesh.visible = false;
    return this.t >= SNOW_VANISH_SECONDS;
  }

  dispose() {
    this.flakes?.removeFromParent();
    this.flakes?.geometry.dispose();
    this.flakes?.material.dispose();
    this.flakes = null;
  }

  /** Tasaisesti pinta-alan mukaan arvotut pisteet hahmon nykyisestä asennosta maailman koordinaateissa. */
  private sampleSurface(count: number) {
    const tris: number[] = [], areas: number[] = [];
    let total = 0, top = -Infinity, bottom = Infinity;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (const mesh of this.meshes) {
      const position = mesh.geometry.getAttribute("position"), index = mesh.geometry.index;
      const world: number[] = [];
      for (let i = 0; i < position.count; i++) {
        mesh.getVertexPosition(i, a).applyMatrix4(mesh.matrixWorld);
        world.push(a.x, a.y, a.z);
        top = Math.max(top, a.y);
        bottom = Math.min(bottom, a.y);
      }
      const corners = index ? index.count : position.count;
      for (let i = 0; i + 2 < corners; i += 3) {
        const ids = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k) * 3);
        a.fromArray(world, ids[0]); b.fromArray(world, ids[1]); c.fromArray(world, ids[2]);
        tris.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
        total += b.sub(a).cross(c.sub(a)).length();
        areas.push(total);
      }
    }
    const positions = new Float32Array(count * 3);
    for (let i = 0, t = 0; i < count; i++) {
      const want = ((i + Math.random()) / count) * total;
      while (t < areas.length - 1 && areas[t] < want) t++;
      let u = Math.random(), v = Math.random();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      for (let k = 0; k < 3; k++) {
        const p = tris[t * 9 + k];
        positions[i * 3 + k] = p + (tris[t * 9 + 3 + k] - p) * u + (tris[t * 9 + 6 + k] - p) * v;
      }
    }
    return { positions, top, bottom };
  }
}
