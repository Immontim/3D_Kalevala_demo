// Tulijuovan kuva: maa mustuu ja savuaa varoituksen ajan, sitten liekkirintama juoksee juovaa pitkin.
// Erottuu myös päivänvalossa, koska varoitus on tumma eikä pelkkää hehkua. Geometria ja ajat: src/kouranenFire.ts.
import * as THREE from "three";
import { FIRE_RUN, fireDone, fireFront, type FireRun } from "../kouranenFire";
import { groundHeight } from "../world";
import { scene } from "./view";

const SEGMENTS = 30, ACROSS = 4, FLAMES = 54, PUFFS = 40;
/** Mustunut maa jää hetkeksi näkyviin tulen jälkeen (s). */
const SCAR_SECONDS = 3.5;

const NOISE = `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ return noise(p) * 0.55 + noise(p * 2.1 + 5.3) * 0.3 + noise(p * 4.3 + 1.7) * 0.15; }`;

function scorchMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uWarn: { value: 0 }, uFront: { value: 0 }, uLength: { value: 1 }, uFade: { value: 0 } },
    vertexShader: "varying vec2 vRun; void main(){ vRun = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float uTime, uWarn, uFront, uLength, uFade; varying vec2 vRun; ${NOISE}
      void main(){
        float along = vRun.x, side = abs(vRun.y);
        float n = fbm(vec2(along * 1.3, vRun.y * 2.2));
        // Mustuminen etenee nuotiosta kohti kohdetta varoituksen aikana.
        float reach = smoothstep(0.0, 1.6, uWarn * (uLength + 2.6) - along);
        float edge = 1.0 - smoothstep(0.55, 0.98, side + (n - 0.5) * 0.5);
        float ends = smoothstep(-0.1, 0.5, along) * (1.0 - smoothstep(uLength - 0.5, uLength + 0.1, along));
        float crack = 1.0 - smoothstep(0.02, 0.10, abs(fbm(vec2(along * 2.1 + 3.0, vRun.y * 3.1)) - 0.5));
        float hot = crack * (0.35 + 0.65 * uWarn) * (0.7 + 0.3 * sin(uTime * 9.0 + along * 2.0));
        float burning = step(along, uFront) * step(0.01, uFront);
        vec3 col = mix(vec3(0.030, 0.022, 0.018), vec3(1.7, 0.42, 0.06), max(hot * reach, burning * 0.35 * n));
        gl_FragColor = vec4(col, reach * edge * ends * 0.93 * uFade);
      }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
}

/** Kameraan kääntyvät tasot: `aSeed.x` = matka juovalla (m), y = satunnaisluku, z = vaihe. */
const BILLBOARD = `attribute vec3 aAt; attribute vec3 aSeed; uniform float uTime, uFront, uWarn, uClock, uLength; varying vec2 vUv; varying float vLife; varying float vSeed;
  void main(){
    vUv = uv; vSeed = aSeed.y;
    float size = 0.0; vec3 at = aAt;
    #ifdef SMOKE
      float reach = smoothstep(0.0, 1.0, uWarn * (uLength + 2.0) - aSeed.x);
      float k = fract(uTime * 0.55 + aSeed.z);
      vLife = reach * sin(k * 3.1416) * uClock;
      size = 0.55 + k * 1.1; at.y += 0.15 + k * 1.9; at.x += k * 0.5;
    #else
      float age = uFront - aSeed.x;
      float up = smoothstep(0.0, 0.5, age) * uClock;
      vLife = up; size = (0.75 + aSeed.y * 0.65) * up;
    #endif
    vec4 mv = modelViewMatrix * vec4(at, 1.0);
    vec2 q = position.xy * size;
    #ifndef SMOKE
      q.y = (position.y + 0.42) * size * 1.7;
    #endif
    mv.xy += q; gl_Position = projectionMatrix * mv;
  }`;

function plateMaterial(smoke: boolean) {
  return new THREE.ShaderMaterial({
    defines: smoke ? { SMOKE: 1 } : {},
    uniforms: { uTime: { value: 0 }, uFront: { value: -1 }, uWarn: { value: 0 }, uClock: { value: 0 }, uLength: { value: 1 } },
    vertexShader: BILLBOARD,
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying float vLife; varying float vSeed; ${NOISE}
      void main(){
        #ifdef SMOKE
          float d = length(vUv - 0.5) * 2.0;
          float a = (1.0 - smoothstep(0.25, 1.0, d + (fbm(vUv * 3.0 + vSeed * 9.0) - 0.5) * 0.7)) * 0.42 * vLife;
          gl_FragColor = vec4(vec3(0.075, 0.068, 0.062), a);
        #else
          float y = vUv.y, x = (vUv.x - 0.5) * 2.0;
          float n = fbm(vec2(x * 1.8 + vSeed * 17.0, y * 2.4 - uTime * 2.6));
          x += (n - 0.5) * 0.9 * y;
          float w = mix(0.8, 0.03, pow(y, 0.7));
          float f = (1.0 - smoothstep(w * 0.3, w, abs(x))) * (0.55 + n) * (1.0 - y * 0.6) * smoothstep(0.0, 0.08, y);
          float a = smoothstep(0.22, 0.55, f) * vLife;
          vec3 col = mix(vec3(0.95, 0.16, 0.01), vec3(1.6, 0.72, 0.12), smoothstep(0.3, 0.6, f));
          col = mix(col, vec3(1.9, 1.45, 0.75), smoothstep(0.65, 1.0, f));
          gl_FragColor = vec4(col, a * 0.95);
        #endif
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}

function plates(count: number, material: THREE.ShaderMaterial) {
  const plane = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = plane.index;
  geo.setAttribute("position", plane.attributes.position);
  geo.setAttribute("uv", plane.attributes.uv);
  geo.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3));
  geo.instanceCount = count;
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  return mesh;
}

export class FireRunView {
  private readonly scorch: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly smoke = plates(PUFFS, plateMaterial(true));
  private readonly flames = plates(FLAMES, plateMaterial(false));
  private readonly group = new THREE.Group();
  private run: FireRun | null = null;
  private scar = 0;

  constructor() {
    this.scorch = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, SEGMENTS, ACROSS), scorchMaterial());
    this.scorch.frustumCulled = false;
    this.scorch.renderOrder = 1;
    this.smoke.renderOrder = 3;
    this.flames.renderOrder = 4;
    this.group.add(this.scorch, this.smoke, this.flames);
    // Varjostimet kääntyvät jo kohtauksen alussa, eikä ensimmäinen loitsu nykäise ruutua.
    scene.add(this.group);
  }

  get busy() { return this.run !== null; }

  start(run: FireRun) {
    this.run = run;
    this.scar = 0;
    const px = run.dir.z, pz = -run.dir.x;
    const pos = this.scorch.geometry.attributes.position, uv = this.scorch.geometry.attributes.uv;
    for (let row = 0, i = 0; row <= ACROSS; row++) {
      const side = (row / ACROSS) * 2 - 1;
      for (let c = 0; c <= SEGMENTS; c++, i++) {
        const along = (c / SEGMENTS) * run.length, off = side * FIRE_RUN.halfWidth * 1.12;
        const x = run.from.x + run.dir.x * along + px * off, z = run.from.z + run.dir.z * along + pz * off;
        pos.setXYZ(i, x, groundHeight(x, z) + 0.045, z);
        uv.setXY(i, along, side);
      }
    }
    pos.needsUpdate = uv.needsUpdate = true;
    this.scorch.material.side = THREE.DoubleSide;
    for (const [mesh, count] of [[this.smoke, PUFFS], [this.flames, FLAMES]] as const) {
      const at = mesh.geometry.attributes.aAt, seed = mesh.geometry.attributes.aSeed;
      for (let i = 0; i < count; i++) {
        const along = ((i + Math.random()) / count) * run.length, off = (Math.random() * 2 - 1) * FIRE_RUN.halfWidth * 0.75;
        const x = run.from.x + run.dir.x * along + px * off, z = run.from.z + run.dir.z * along + pz * off;
        at.setXYZ(i, x, groundHeight(x, z), z);
        seed.setXYZ(i, along, Math.random(), Math.random());
      }
      at.needsUpdate = seed.needsUpdate = true;
    }
    this.group.visible = true;
  }

  /** Loitsu katkesi: savu ja jälki hiipuvat. */
  cancel() { if (this.run) this.scar = Math.max(this.scar, SCAR_SECONDS * 0.7); }
  clear() { this.run = null; this.group.visible = false; }

  update(dt: number, clock: number, time: number) {
    const run = this.run;
    if (!run) { this.group.visible = false; return; }
    const over = this.scar > 0 || fireDone(run, clock);
    if (over) this.scar += dt;
    if (this.scar >= SCAR_SECONDS) { this.clear(); return; }
    const warn = Math.min(1, clock / FIRE_RUN.warn), front = fireFront(run, clock);
    const s = this.scorch.material.uniforms;
    s.uTime.value = time; s.uWarn.value = warn; s.uFront.value = over ? 0 : front; s.uLength.value = run.length;
    s.uFade.value = 1 - this.scar / SCAR_SECONDS;
    const rest = clock - FIRE_RUN.warn - run.length / FIRE_RUN.speed;
    const flameLife = over ? 0 : 1 - Math.max(0, Math.min(1, rest / FIRE_RUN.burn)) ** 2;
    for (const mesh of [this.smoke, this.flames]) {
      const u = (mesh.material as THREE.ShaderMaterial).uniforms;
      u.uTime.value = time; u.uWarn.value = warn; u.uLength.value = run.length;
      u.uFront.value = front > 0 ? front : -1;
      u.uClock.value = mesh === this.smoke ? Math.max(0, 1 - this.scar / 1.2) : flameLife;
    }
    this.flames.visible = flameLife > 0.01 && front > 0;
  }
}
