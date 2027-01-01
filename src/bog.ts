import * as THREE from "three";
import { BOG_GLSL, bogHole, bogShore } from "./bogHole";
import { World, groundHeight } from "./world";

// Suonsilmä, johon vihollinen lauletaan. Sammalmatto repeää, ja alta paljastuu musta
// turvevesi, joka kiertää uhria ja vetää lehtiä ja turvetta kohti keskustaa.

/** Säädettävät luvut yhdessä paikassa. */
export const BOG = {
  /** Kuinka nopeasti suo aukeaa ja sulkeutuu (1/s). */
  growRate: 3,
  bubbles: 10,
  bubbleRadius: [0.035, 0.11] as [number, number],
  /** Kuplan kasvuaika sekunteina. */
  bubbleLife: [0.7, 1.9] as [number, number],
  /** Puhkeamisen jälkeisen renkaan kesto. */
  rippleTime: 0.9,
  /** Heinätupsuja reunuksella. */
  tufts: 14,
  /** Pinnalla kiertävät lehdet ja turpeenpalat, ja matka-aika rannalta uhrin luo (s). */
  drift: 18,
  driftTime: [6, 11] as [number, number],
  /** Ilmassa olevia mutaroiskeita enintään, aukeamisen ryöpsähdys ja rimpuilun väli (s). */
  drops: 48,
  burst: 34,
  struggle: [0.35, 0.9] as [number, number],
  /** Taikuuden sinivihreä kajo: aukeamisen hetkellä ja sen jälkeen. */
  glow: [1, 0.5] as [number, number],
};

/** Metsän heinämallit, joita reunuksella kasvaa. */
const TUFT_MODELS = ["grass_a", "grass_c"];
const SEGS = 128;

interface Bubble { x: number; z: number; r: number; age: number; life: number; wait: number; }
interface Drift { a: number; r: number; age: number; life: number; size: number; spin: number; }
interface Drop { pos: THREE.Vector3; vel: THREE.Vector3; size: number; live: boolean; }

const between = ([a, b]: [number, number]) => a + Math.random() * (b - a);

/** Veden vaakasuora kiekko. Keskellä verkko on tiheämpi, koska muta kohoaa uhrin ympärillä. */
function waterGeometry() {
  const geo = new THREE.RingGeometry(0.02, 1.72, 48, 14);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

// Sammalreunan poikkileikkaus: osuus sisäreunalta ulos, korkeus (m), mättäisyys ja väri (kertoo tekstuurin).
const RIM: [number, number, number, [number, number, number]][] = [
  [0.05, -0.09, 0, [0.12, 0.08, 0.06]],
  [0, 0.02, 0.2, [0.42, 0.24, 0.16]],
  [0.07, 0.06, 0.6, [0.8, 0.55, 0.32]],
  [0.2, 0.09, 1, [0.95, 0.9, 0.42]],
  [0.38, 0.09, 1, [0.85, 0.98, 0.48]],
  [0.58, 0.06, 0.8, [0.85, 0.95, 0.55]],
  [0.8, 0.02, 0.4, [0.8, 0.85, 0.55]],
  [1, -0.07, 0, [0.6, 0.5, 0.38]],
];

/** Sammalmaton repeytynyt reuna: kielekkeitä veden ylle ja mutkitteleva ulkoreuna. */
function rimGeometry() {
  const pos: number[] = [], col: number[] = [], uv: number[] = [], edge: number[] = [], index: number[] = [];
  RIM.forEach(([t, h, bump, c], row) => {
    for (let s = 0; s < SEGS; s++) {
      const a = (s / SEGS) * Math.PI * 2;
      const tongue = Math.max(0, 0.45 * Math.sin(4 * a + 1.3) + 0.4 * Math.sin(7 * a + 0.4) + 0.35 * Math.sin(11 * a + 2.2));
      const notch = 0.03 * Math.sin(17 * a) + 0.025 * Math.sin(29 * a + 1);
      const inner = bogShore(a) - 0.06 - 0.3 * tongue + notch;
      const outer = bogShore(a) + 0.68 + 0.16 * Math.sin(3 * a + 5) + 0.07 * Math.sin(8 * a);
      const r = inner + (outer - inner) * t, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const lump = Math.sin(x * 7.3 + z * 3.1) * Math.sin(z * 8.1 - x * 2.3) + 0.5 * Math.sin(x * 17 + 1) * Math.sin(z * 15);
      pos.push(x, h + bump * 0.035 * lump, z);
      // Sävy vaihtelee ruosteenpunaisesta kellanvihreään laikuittain.
      const rust = bump * (0.5 + 0.5 * Math.sin(5 * a + 2) * Math.sin(3 * a));
      const tone = 0.85 + 0.2 * lump;
      col.push(c[0] * tone, c[1] * tone * (1 - 0.4 * rust), c[2] * tone * (1 - 0.35 * rust));
      uv.push(x * 0.9, z * 0.9);
      edge.push(row < 2 ? 0 : t);
      if (row === RIM.length - 1) continue;
      const n = (s + 1) % SEGS, i = row * SEGS;
      index.push(i + s, i + n, i + SEGS + s, i + n, i + SEGS + n, i + SEGS + s);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("bogEdge", new THREE.Float32BufferAttribute(edge, 1));
  geo.setIndex(index);
  return geo;
}

/** Keskeltä taittunut lehti, pituus 1. */
function leafGeometry() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([
    -0.5, 0.05, 0, -0.12, 0, 0, 0.5, 0.09, 0, -0.1, 0.07, 0.2, 0.18, 0.06, 0.14, -0.1, 0.07, -0.2, 0.18, 0.06, -0.14,
  ], 3));
  geo.setIndex([0, 3, 1, 1, 3, 4, 1, 4, 2, 0, 1, 5, 1, 6, 5, 1, 2, 6]);
  geo.computeVertexNormals();
  return geo;
}

export class Bog {
  readonly group = new THREE.Group();
  private size = 0;
  private open = false;
  private glow = 0;
  private nextSplash = 0;
  private time = { value: 0 };
  private glowUniform = { value: 0 };
  /** Puhjenneiden kuplien renkaat: x, z, ikä 0..1 (−1 = ei rengasta) ja koko. */
  private rings = Array.from({ length: BOG.bubbles }, () => new THREE.Vector4(0, 0, -1, 0));
  private rim: THREE.Mesh;
  private rimBase: Float32Array;
  private domes: THREE.InstancedMesh;
  private leaves: THREE.InstancedMesh;
  private splash: THREE.InstancedMesh;
  private tufts: { mesh: THREE.InstancedMesh; spots: number[] }[] = [];
  private tuftSpots: { x: number; z: number; yaw: number; scale: number }[] = [];
  private bubbles: Bubble[] = [];
  private drift: Drift[] = [];
  private drops: Drop[] = [];
  private dropIndex = 0;
  private dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene, world: World) {
    this.group.visible = false;
    scene.add(this.group);
    for (let i = 0; i < BOG.bubbles; i++) this.bubbles.push(this.newBubble(Math.random() * 1.5));
    for (let i = 0; i < BOG.drift; i++) this.drift.push(this.newDrift(Math.random()));
    for (let i = 0; i < BOG.drops; i++) this.drops.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), size: 0, live: false });
    for (let i = 0; i < BOG.tufts; i++) {
      const a = (i / BOG.tufts) * Math.PI * 2 + Math.random() * 0.5;
      const d = bogShore(a) + 0.25 + Math.random() * 0.3;
      this.tuftSpots.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, yaw: Math.random() * 6.28, scale: 0.8 + Math.random() * 0.6 });
    }

    const { groundTex: tex, envMap } = world;
    const water = new THREE.Mesh(waterGeometry(), this.waterMaterial(envMap));
    water.receiveShadow = true;
    water.frustumCulled = false;
    this.rim = new THREE.Mesh(rimGeometry(), this.rimMaterial(tex.mossDiff, tex.mossNor));
    this.rim.receiveShadow = true;
    this.rim.frustumCulled = false;
    this.rimBase = new Float32Array((this.rim.geometry.attributes.position as THREE.BufferAttribute).array);

    const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number) => {
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    this.domes = instanced(
      new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x1c150e, roughness: 0.1, metalness: 0.1, envMap, envMapIntensity: 1.1 }), BOG.bubbles);
    this.leaves = instanced(leafGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), BOG.drift);
    const tint = new THREE.Color();
    for (let i = 0; i < BOG.drift; i++) {
      // Joka kolmas on tumma turpeenpala, muut syksyn lehtiä.
      this.leaves.setColorAt(i, i % 3 === 2 ? tint.setHex(0x3a2413) : tint.setHSL(0.075 + Math.random() * 0.05, 0.65, 0.24 + Math.random() * 0.14));
    }
    this.splash = instanced(
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshStandardMaterial({ color: 0x24180e, roughness: 0.2, envMap, envMapIntensity: 0.7 }), BOG.drops);
    this.group.add(this.rim, water);

    // Heinätupsut ovat samoja kuin metsässä, joten ne tulevat metsän malleista.
    world.ready.then(() => {
      TUFT_MODELS.forEach((name, k) => {
        const spots = this.tuftSpots.map((_, i) => i).filter((i) => i % TUFT_MODELS.length === k);
        for (const part of world.proto(name)) {
          const mesh = instanced(part.geometry, part.material as THREE.Material, spots.length);
          mesh.receiveShadow = true;
          this.tufts.push({ mesh, spots });
        }
      });
      this.conform();
    }).catch(() => { /* kohtaus kertoo latausvirheestä itse */ });
  }

  /** Musta turvevesi: kierteinen virtaus, renkaat, rannan lieju ja taikuuden kajo samassa varjostimessa. */
  private waterMaterial(envMap: THREE.Texture) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x15100b, roughness: 0.16, metalness: 0.1, envMap, envMapIntensity: 0.28 });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uBog: bogHole, uTime: this.time, uGlow: this.glowUniform, uRings: { value: this.rings } });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;\nvarying vec2 vBogP;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vBogP = position.xz;
          float br = length(vBogP), ba = atan(vBogP.y, vBogP.x);
          // Uhrin ympärille kohoaa epätasainen mutavalli.
          float wall = exp(-pow((br - 0.33) / 0.12, 2.0));
          transformed.y += wall * (0.035 + 0.022 * sin(5.0 * ba + uTime * 2.3) + 0.016 * sin(9.0 * ba - uTime * 3.1));`);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>
          ${BOG_GLSL}
          uniform float uTime, uGlow;
          uniform vec4 uRings[${BOG.bubbles}];
          varying vec2 vBogP;
          float bogSilt, bogStreak;
          float bogHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float bogNoise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(bogHash(i), bogHash(i + vec2(1, 0)), f.x), mix(bogHash(i + vec2(0, 1)), bogHash(i + vec2(1, 1)), f.x), f.y);
          }
          // Kohina kierretään logaritmiselle spiraalille: laikut venyvät juoviksi, jotka kiertyvät keskustaan.
          float bogFlow(vec2 p) {
            float turn = 2.6 * log(length(p) + 0.12) + uTime * 0.55;
            float c = cos(turn), s = sin(turn);
            vec2 q = mat2(c, -s, s, c) * p;
            return 0.6 * bogNoise(q * 3.1 + 7.0) + 0.4 * bogNoise(q * 8.5 + 31.0);
          }`)
        .replace("#include <map_fragment>", `
          float bogR = length(vBogP), bogA = atan(vBogP.y, vBogP.x);
          float bogShoreR = (bogShore(bogA) + 0.15) * bogOpen(bogA);
          if (bogR > bogShoreR) discard;
          float bogH = bogFlow(vBogP);
          // Hitaasti vaeltavat tyynet kohdat katkovat juovat, jottei vesi ole tasainen kierre.
          float bogCalm = smoothstep(0.38, 0.62, bogNoise(vBogP * 1.9 + vec2(uTime * 0.13, 4.0)));
          bogStreak = smoothstep(0.60, 0.78, bogH) * smoothstep(0.25, 0.55, bogR) * bogCalm;
          // Ruskea lieju: uhrin ympärillä ja rannassa, juovina virran mukana.
          bogSilt = clamp((1.0 - smoothstep(0.26, 0.58, bogR)) * (0.35 + 0.9 * bogH)
            + smoothstep(0.55, 0.05, bogShoreR - bogR) * smoothstep(0.5, 0.68, bogH) * 0.6, 0.0, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.062, 0.032), bogSilt);`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor += 0.3 * bogSilt;")
        .replace("#include <normal_fragment_maps>", `
          float bogE = 0.02;
          vec2 bogN = vec2(bogFlow(vBogP + vec2(bogE, 0.0)), bogFlow(vBogP + vec2(0.0, bogE))) - bogH;
          bogN *= (0.014 + 0.03 * bogCalm) / bogE;
          vec2 bogDir = vBogP / max(bogR, 0.01);
          bogN += bogDir * 0.13 * cos(bogR * 26.0 - uTime * 6.0) * exp(-bogR * 3.6);
          for (int i = 0; i < ${BOG.bubbles}; i++) {
            vec4 ring = uRings[i];
            if (ring.z < 0.0) continue;
            vec2 rd = vBogP - ring.xy;
            float rl = length(rd), band = (rl - ring.z * 0.42) / 0.05;
            bogN += rd / max(rl, 0.01) * (1.0 - ring.z) * ring.w * 5.0 * sin(band * 2.0) * exp(-band * band);
          }
          normal = normalize(normal - (viewMatrix * vec4(bogN.x, 0.0, bogN.y, 0.0)).xyz);`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          float bogFade = smoothstep(0.02, 0.3, bogShoreR - bogR);
          // Taivaan kylmä kiilto juovien harjalla ja laulun kajo niiden ytimessä.
          totalEmissiveRadiance += bogFade * (vec3(0.018, 0.026, 0.04) * bogStreak
            + vec3(0.03, 0.17, 0.15) * uGlow * smoothstep(0.68, 0.84, bogH) * bogStreak);`);
    };
    mat.customProgramCacheKey = () => "bog-water";
    return mat;
  }

  private rimMaterial(map: THREE.Texture, normalMap: THREE.Texture) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap, roughness: 0.95, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uBog = bogHole;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${BOG_GLSL}\nattribute float bogEdge;\nvarying float vBogEdge;\nvarying vec2 vBogP;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vBogEdge = bogEdge;
          vBogP = position.xz;
          transformed *= bogOpen(atan(position.z, position.x));`);
      // Hapsuinen sisäreuna: korsia ja juuria sileän viivan sijaan.
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vBogEdge;\nvarying vec2 vBogP;")
        .replace("#include <map_fragment>", `#include <map_fragment>
          float fray = fract(sin(floor(atan(vBogP.y, vBogP.x) * 70.0) * 12.9898) * 43758.5453);
          if (vBogEdge < 0.075 * fray) discard;
          // Ulkoreuna sulautuu maahan laikkuina: tumma kuvio häviää ensin.
          float clump = diffuseColor.g * 2.2 + 0.25 * sin(vBogP.x * 9.0) * sin(vBogP.y * 8.0 + vBogP.x * 3.0);
          if (vBogEdge > 0.7 && clump < (vBogEdge - 0.7) * 2.8) discard;`);
    };
    mat.customProgramCacheKey = () => "bog-rim";
    return mat;
  }

  private newBubble(wait: number): Bubble {
    const a = Math.random() * Math.PI * 2, d = 0.4 + Math.random() * 0.55;
    return { x: Math.cos(a) * d, z: Math.sin(a) * d, r: between(BOG.bubbleRadius), age: 0, life: between(BOG.bubbleLife), wait };
  }

  private newDrift(age = 0): Drift {
    const a = Math.random() * Math.PI * 2, life = between(BOG.driftTime);
    return { a, r: bogShore(a) * 0.88, age: age * life, life, size: 0.1 + Math.random() * 0.08, spin: Math.random() * 6.28 };
  }

  /** Reunus ja tupsut seuraavat maaston muotoa; vesi pysyy vaakasuorana. */
  private conform() {
    const c = this.group.position;
    const rel = (x: number, z: number) => groundHeight(c.x + x, c.z + z) - c.y;
    const pos = this.rim.geometry.attributes.position as THREE.BufferAttribute, edge = this.rim.geometry.attributes.bogEdge;
    for (let i = 0; i < pos.count; i++) {
      const x = this.rimBase[i * 3], z = this.rimBase[i * 3 + 2];
      // Sisäreuna on aina veden tasossa ja ulkoreuna maassa. Rinteen alapuolella penkka
      // pysyy veden korkeudella, kunnes vesi on varmasti sen takana.
      const h = rel(x, z), t = edge.getX(i);
      pos.setY(i, this.rimBase[i * 3 + 1] + h * THREE.MathUtils.smoothstep(t, h > 0 ? 0.05 : 0.45, h > 0 ? 0.3 : 0.95));
    }
    pos.needsUpdate = true;
    this.rim.geometry.computeVertexNormals();
    for (const t of this.tufts) {
      t.spots.forEach((spot, i) => {
        const s = this.tuftSpots[spot];
        this.dummy.position.set(s.x, rel(s.x, s.z) + 0.07, s.z);
        this.dummy.rotation.set(0, s.yaw, 0);
        this.place(t.mesh, i, s.scale);
      });
      t.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private place(mesh: THREE.InstancedMesh, i: number, scale: number) {
    this.dummy.scale.setScalar(scale);
    this.dummy.updateMatrix();
    mesh.setMatrixAt(i, this.dummy.matrix);
  }

  /** at = kohta, jossa suo on auki, tai null kun sen pitää sulkeutua. */
  update(dt: number, at: THREE.Vector3 | null) {
    if (at && !this.open) {
      // Suo aukeaa uhrin alle ja pysyy siinä, vaikka uhri rimpuilisi.
      this.group.position.set(at.x, groundHeight(at.x, at.z) + 0.02, at.z);
      this.conform();
      this.glow = BOG.glow[0];
      this.nextSplash = 0.5;
      this.throwMud(BOG.burst, 1);
    }
    this.open = at !== null;
    this.size += ((this.open ? 1 : 0) - this.size) * (1 - Math.exp(-BOG.growRate * dt));
    this.group.visible = this.size > 0.01;
    const { x, y, z } = this.group.position;
    bogHole.value.set(x, y, z, this.group.visible ? this.size : 0);
    if (!this.group.visible || dt <= 0) return;
    this.time.value += dt;
    this.glow += ((this.open ? BOG.glow[1] : 0) - this.glow) * (1 - Math.exp(-1.1 * dt));
    this.glowUniform.value = this.glow;
    if (this.open && (this.nextSplash -= dt) <= 0) {
      this.nextSplash = between(BOG.struggle);
      this.throwMud(3 + Math.floor(Math.random() * 4), 0.55);
    }
    this.animate(dt);
  }

  /** Mutaa lentää uhrin ympäriltä ylös ja ulos. */
  private throwMud(n: number, force: number) {
    for (let i = 0; i < n; i++) {
      const d = this.drops[this.dropIndex++ % this.drops.length];
      const a = Math.random() * Math.PI * 2, out = 0.4 + Math.random() * 1.1;
      d.pos.set(Math.cos(a) * 0.32, 0.03, Math.sin(a) * 0.32);
      d.vel.set(Math.cos(a) * out, 1.6 + Math.random() * 2.2, Math.sin(a) * out).multiplyScalar(force);
      d.size = 0.012 + Math.random() * Math.random() * 0.036;
      d.live = true;
    }
  }

  private animate(dt: number) {
    const { dummy } = this;
    this.bubbles.forEach((b, i) => {
      if (b.wait > 0) b.wait -= dt;
      else b.age += dt;
      if (b.age > b.life + BOG.rippleTime) this.bubbles[i] = b = this.newBubble(0.1 + Math.random() * 1.2);
      // Kupla pullistuu hitaasti, puhkeaa ja jättää renkaan.
      const k = b.wait > 0 || b.age > b.life ? 0 : b.age / b.life;
      dummy.position.set(b.x, -0.004, b.z);
      dummy.rotation.set(0, 0, 0);
      this.place(this.domes, i, b.r * k * k * (3 - 2 * k) * this.size);
      this.rings[i].set(b.x, b.z, b.age > b.life ? (b.age - b.life) / BOG.rippleTime : -1, b.r);
    });
    this.domes.instanceMatrix.needsUpdate = true;

    this.drift.forEach((d, i) => {
      d.age += dt;
      if (d.age >= d.life) this.drift[i] = d = this.newDrift();
      // Matka keskustaan kiihtyy, ja lähellä uhria lehti painuu pinnan alle.
      const k = d.age / d.life, r = d.r + (0.34 - d.r) * Math.pow(k, 1.5);
      d.a -= dt * 0.42 / (r + 0.15);
      const sink = THREE.MathUtils.smoothstep(k, 0.88, 1);
      dummy.position.set(Math.cos(d.a) * r, 0.012 - sink * 0.06, Math.sin(d.a) * r);
      dummy.rotation.set(sink * 0.9, d.spin - d.a, 0);
      this.place(this.leaves, i, d.size * THREE.MathUtils.smoothstep(k, 0, 0.06) * THREE.MathUtils.smoothstep(this.size, 0.75, 0.98));
    });
    this.leaves.instanceMatrix.needsUpdate = true;

    this.drops.forEach((d, i) => {
      if (d.live) {
        d.vel.y -= 9 * dt;
        d.pos.addScaledVector(d.vel, dt);
        if (d.pos.y < -0.05) d.live = false;
      }
      dummy.position.copy(d.pos);
      dummy.rotation.set(0, 0, 0);
      this.place(this.splash, i, d.live ? d.size : 0);
    });
    this.splash.instanceMatrix.needsUpdate = true;
    for (const t of this.tufts) t.mesh.visible = this.size > 0.6;
  }
}
