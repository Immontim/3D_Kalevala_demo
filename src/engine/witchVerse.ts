// Noitasäe (Louhen rummusta lähtevä riimunauha): ulkoasu, liike ja osumien tunnistus. Vaikutukset (vahinko,
// parannus, kirous) tekee engine/louhi.ts. Liike ja osumageometria ovat puhtaassa witchVerseLogic.ts:ssä.
//
// Ulkoasu: pystysuora kaari, läpikuultava tumma-oranssi runko, kirkkaat reunaviivat ja hehkuvat riimut
// (canvas-tekstuuri). Nauha on läpikuultava (tummentaa taustaa kuin savu), kipinät additiivisia. Ei kirjoita
// syvyyttä eikä heitä varjoa: yksi piirtokutsu nauhalle ja yksi kipinöille. Kerrallaan kentällä on yksi lentävä säe ja enintään yksi haihtuva.
import * as THREE from "three";
import { WITCH_VERSE, arcHeight, createVerse, stepVerse, verseSweepHit, type VerseMotion } from "../witchVerseLogic";
import { groundHeight } from "../world";
import type { Actor } from "./actor";
import { g } from "./state";
import { scene } from "./view";

export interface VerseHit { actor: Actor; player: boolean; x: number; z: number }

interface Verse {
  motion: VerseMotion;
  group: THREE.Group;
  material: THREE.ShaderMaterial;
  sparks: THREE.ShaderMaterial;
  age: number;
  /** Haihtumisen kulunut aika; null = lentää ja osuu. */
  fading: number | null;
}

const verses: Verse[] = [];
let runeTexture: THREE.CanvasTexture | null = null;
let ribbon: THREE.BufferGeometry | null = null;
let sparkGeometry: THREE.BufferGeometry | null = null;

// ---------- riimut ----------
type Stroke = readonly (readonly [number, number])[];
/** Vanhemman riimurivin kaltaiset merkit yksikköruudussa (x 0..1, y 0..1 ylös). Itse piirretyt viivat. */
const RUNES: readonly (readonly Stroke[])[] = [
  [[[0.3, 0], [0.3, 1]], [[0.3, 0.72], [0.72, 1]], [[0.3, 0.45], [0.72, 0.72]]],               // fehu
  [[[0.28, 0], [0.28, 1], [0.72, 0.72], [0.72, 0]]],                                             // uruz
  [[[0.3, 0], [0.3, 1]], [[0.3, 0.78], [0.7, 0.5], [0.3, 0.22]]],                                // thurisaz
  [[[0.3, 0], [0.3, 1]], [[0.3, 1], [0.72, 0.78], [0.3, 0.52], [0.72, 0]]],                      // raidho
  [[[0.7, 1], [0.3, 0.5], [0.7, 0]]],                                                            // kaunan
  [[[0.25, 1], [0.75, 0]], [[0.75, 1], [0.25, 0]]],                                              // gebo
  [[[0.28, 0], [0.28, 1]], [[0.72, 0], [0.72, 1]], [[0.28, 0.66], [0.72, 0.34]]],                // hagalaz
  [[[0.5, 0], [0.5, 1]], [[0.28, 0.66], [0.72, 0.4]]],                                           // naudiz
  [[[0.5, 0], [0.5, 1]], [[0.5, 0.55], [0.22, 0.95]], [[0.5, 0.55], [0.78, 0.95]]],              // algiz
  [[[0.68, 1], [0.32, 0.66], [0.68, 0.34], [0.32, 0]]],                                          // sowilo
  [[[0.5, 0], [0.5, 1]], [[0.22, 0.7], [0.5, 1], [0.78, 0.7]]],                                  // tiwaz
  [[[0.3, 0], [0.3, 1], [0.7, 0.76], [0.3, 0.5], [0.7, 0.24], [0.3, 0]]],                        // berkano
  [[[0.3, 0], [0.3, 1]], [[0.3, 1], [0.72, 0.72]]],                                              // laguz
  [[[0.25, 0], [0.75, 0.62], [0.5, 1], [0.25, 0.62], [0.75, 0]]],                                // othala
];

function runeCanvas(): HTMLCanvasElement {
  const W = 2048, H = 128, cells = 24;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d")!;
  x.fillStyle = "#000";
  x.fillRect(0, 0, W, H);
  x.strokeStyle = "#fff";
  x.lineCap = "round";
  x.lineJoin = "round";
  const cw = W / cells;
  let k = 0;
  for (let i = 0; i < cells; i++) {
    const cx = i * cw;
    x.save();
    x.shadowColor = "#fff";
    x.shadowBlur = 14;
    x.lineWidth = 9;
    if (i % 6 === 2) {
      // vinoneliö sisäkkäisine vinoneliöineen ja säteineen (konseptikuvan koriste)
      const mx = cx + cw / 2, my = H / 2, r = H * 0.36;
      x.beginPath();
      x.moveTo(mx, my - r); x.lineTo(mx + r * 0.85, my); x.lineTo(mx, my + r); x.lineTo(mx - r * 0.85, my); x.closePath();
      x.stroke();
      x.lineWidth = 6;
      x.beginPath();
      x.moveTo(mx, my - r * 0.45); x.lineTo(mx + r * 0.38, my); x.lineTo(mx, my + r * 0.45); x.lineTo(mx - r * 0.38, my); x.closePath();
      x.stroke();
      for (const s of [-1, 1]) {
        x.beginPath();
        x.moveTo(mx + s * r * 0.95, my);
        x.lineTo(mx + s * r * 1.35, my);
        x.stroke();
      }
    } else if (i % 6 === 5) {
      // pieni vinoneliö välimerkkinä
      const mx = cx + cw / 2, my = H / 2, r = H * 0.14;
      x.beginPath();
      x.moveTo(mx, my - r); x.lineTo(mx + r, my); x.lineTo(mx, my + r); x.lineTo(mx - r, my); x.closePath();
      x.fill();
    } else {
      const rune = RUNES[(k * 5 + 3) % RUNES.length];
      k++;
      const pad = 0.2;
      for (const stroke of rune) {
        x.beginPath();
        stroke.forEach(([u, v], j) => {
          const px = cx + cw * (pad + u * (1 - 2 * pad)), py = H * (1 - (0.12 + v * 0.76));
          if (j === 0) x.moveTo(px, py); else x.lineTo(px, py);
        });
        x.stroke();
      }
    }
    x.restore();
  }
  return c;
}

// ---------- geometria ----------
const SEGMENTS = 72, ROWS = 5;

/** Nauha paikallisessa kehyksessä: x sivulle, y ylös, z kulkusuuntaan. uv: u kaaren pituus, v nauhan poikki. */
function ribbonGeometry(): THREE.BufferGeometry {
  const W = WITCH_VERSE.halfWidth, band = WITCH_VERSE.band, rise = WITCH_VERSE.apex - WITCH_VERSE.endHeight;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const s = -1 + (2 * i) / SEGMENTS;
    const h = arcHeight(s);
    // Keskiviivan normaali kaaren tasossa: tangentti (W, -2·rise·s).
    const nx = 2 * rise * s, ny = W, nl = Math.hypot(nx, ny);
    for (let j = 0; j < ROWS; j++) {
      const v = j / (ROWS - 1);
      const o = (v - 0.5) * band;
      // Keskikohta kulkee hieman päiden edellä, kuin aalto: nauha ei ole litteä levy.
      pos.push(s * W + (nx / nl) * o, h + (ny / nl) * o, 0.16 * (1 - s * s));
      uv.push(i / SEGMENTS, v);
    }
  }
  for (let i = 0; i < SEGMENTS; i++) {
    for (let j = 0; j < ROWS - 1; j++) {
      const a = i * ROWS + j, b = a + ROWS;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}

function sparkGeometryOf(n = 28): THREE.BufferGeometry {
  const seed: number[] = [];
  for (let i = 0; i < n; i++) seed.push(Math.random() * 2 - 1, Math.random(), 0.6 + Math.random() * 0.8);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute("seed", new THREE.Float32BufferAttribute(seed, 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3);
  return geo;
}

// ---------- varjostimet ----------
const FOG_FACTOR = /* glsl */ `
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    col *= 1.0 - fogFactor;
  #endif
`;

const RIBBON_VERT = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vec3 p = position;
    float s = uv.x * 2.0 - 1.0;
    p.z += 0.05 * sin(uTime * 2.1 + s * 4.0);
    p.y += 0.018 * sin(uTime * 3.3 + s * 6.0);
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const RIBBON_FRAG = /* glsl */ `
  uniform sampler2D uRunes;
  uniform float uTime;
  uniform float uAlpha;
  uniform float uReveal;
  varying vec2 vUv;
  #include <fog_pars_fragment>
  void main() {
    float u = vUv.x, v = vUv.y;
    float reveal = smoothstep(uReveal * 0.5 + 0.02, uReveal * 0.5 - 0.05, abs(u - 0.5));
    float ends = smoothstep(0.0, 0.09, u) * smoothstep(1.0, 0.91, u);
    float rim = exp(-pow((v - 0.13) / 0.032, 2.0)) + exp(-pow((v - 0.87) / 0.032, 2.0));
    float outer = smoothstep(0.0, 0.1, v) * smoothstep(1.0, 0.9, v);
    float wisp = 0.5 + 0.5 * sin(u * 46.0 - uTime * 2.6 + sin(v * 9.0 + uTime * 1.3) * 2.2);
    float body = (0.16 + 0.10 * wisp) * outer;
    vec2 ruv = vec2(u - uTime * 0.025, (v - 0.2) / 0.6);
    float rune = (ruv.y > 0.0 && ruv.y < 1.0) ? texture2D(uRunes, ruv).r : 0.0;
    float flick = 0.82 + 0.18 * sin(uTime * 6.3 + u * 31.0);
    // Kerrokset alhaalta ylös: himmeä läpikuultava runko, hehkuvat reunaviivat, riimut.
    vec3 col = vec3(0.42, 0.09, 0.02);
    float a = body * 1.6;
    col = mix(col, vec3(1.0, 0.33, 0.05) * 1.5, clamp(rim, 0.0, 1.0));
    a = max(a, rim * 0.9);
    col = mix(col, vec3(1.0, 0.42, 0.08) * 1.8 * flick, clamp(rune, 0.0, 1.0));
    a = max(a, rune);
    a *= ends * reveal * uAlpha;
    #ifdef USE_FOG
      #ifdef FOG_EXP2
        float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
      #else
        float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
      #endif
      col = mix(col, fogColor, fogFactor);
    #endif
    gl_FragColor = vec4(col, a);
  }
`;

const SPARK_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uAlpha;
  attribute vec3 seed;
  varying float vA;
  #include <fog_pars_vertex>
  void main() {
    float s = seed.x;
    float k = fract(uTime * 0.35 * seed.z + seed.y);
    float h = ${WITCH_VERSE.endHeight.toFixed(3)} + ${(WITCH_VERSE.apex - WITCH_VERSE.endHeight).toFixed(3)} * (1.0 - s * s);
    vec3 p = vec3(s * ${WITCH_VERSE.halfWidth.toFixed(3)}, h + k * 0.45, 0.16 * (1.0 - s * s) - k * 0.25 + 0.04 * sin(uTime + seed.y * 20.0));
    vA = (1.0 - k) * smoothstep(0.0, 0.15, k) * uAlpha;
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = 34.0 / -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const SPARK_FRAG = /* glsl */ `
  varying float vA;
  #include <fog_pars_fragment>
  void main() {
    float d = length(gl_PointCoord - 0.5);
    vec3 col = vec3(1.0, 0.38, 0.07) * smoothstep(0.5, 0.0, d) * vA;
    ${FOG_FACTOR}
    gl_FragColor = vec4(col, 1.0);
  }
`;

function material(vertexShader: string, fragmentShader: string, extra: Record<string, THREE.IUniform> = {}, additive = true) {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uAlpha: { value: 0 }, ...extra }]),
    vertexShader,
    fragmentShader,
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
}

function buildVerse(motion: VerseMotion): Verse {
  if (!runeTexture) {
    runeTexture = new THREE.CanvasTexture(runeCanvas());
    runeTexture.wrapS = THREE.RepeatWrapping;
    runeTexture.colorSpace = THREE.NoColorSpace;
    runeTexture.anisotropy = 4;
  }
  ribbon ??= ribbonGeometry();
  sparkGeometry ??= sparkGeometryOf();
  const mat = material(RIBBON_VERT, RIBBON_FRAG, { uRunes: { value: runeTexture }, uReveal: { value: 0 } }, false);
  mat.uniforms.uRunes.value = runeTexture;      // merge kloonaa tekstuurin viittauksen; käytä jaettua
  const sparks = material(SPARK_VERT, SPARK_FRAG);
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(ribbon, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  const points = new THREE.Points(sparkGeometry, sparks);
  points.frustumCulled = false;
  points.renderOrder = 6;
  group.add(mesh, points);
  group.name = "noitasae";
  scene.add(group);
  return { motion, group, material: mat, sparks, age: 0, fading: null };
}

function place(v: Verse) {
  const m = v.motion;
  v.group.position.set(m.x, groundHeight(m.x, m.z), m.z);
  v.group.rotation.y = m.yaw;
}

function dispose(v: Verse) {
  v.group.removeFromParent();
  v.material.dispose();
  v.sparks.dispose();
}

/** Uusi säe Louhen edestä kohti suuntaa `yaw`; aiemmat haihtuvat (rummun uusi lyönti). */
export function launchVerse(x: number, z: number, yaw: number) {
  dissolveVerses();
  const ahead = WITCH_VERSE.spawnAhead;
  const v = buildVerse(createVerse(x + Math.sin(yaw) * ahead, z + Math.cos(yaw) * ahead, yaw));
  place(v);
  verses.push(v);
}

/** Kaikki lentävät säkeet alkavat haihtua eivätkä enää osu. */
export function dissolveVerses() {
  for (const v of verses) v.fading ??= 0;
}

export function clearVerses() {
  for (const v of verses) dispose(v);
  verses.length = 0;
}

/**
 * Siirtää säkeitä pelin ajassa. `inside` kertoo, onko piste kuljettavalla alueella (ulos mennyt haihtuu).
 * Palauttaa tämän askeleen osumat; osunut säe alkaa haihtua.
 */
export function updateVerses(dt: number, inside: (x: number, z: number) => boolean): VerseHit[] {
  const hits: VerseHit[] = [];
  for (let i = verses.length - 1; i >= 0; i--) {
    const v = verses[i];
    v.age += dt;
    const time = v.age;
    v.material.uniforms.uTime.value = time;
    v.sparks.uniforms.uTime.value = time;
    if (v.fading !== null) {
      v.fading += dt;
      const a = Math.max(0, 1 - v.fading / WITCH_VERSE.fadeSeconds);
      v.material.uniforms.uAlpha.value = a;
      v.sparks.uniforms.uAlpha.value = a;
      // Haihtuva säe hidastuu ja nousee hieman.
      v.motion = stepVerse(v.motion, null, dt * a * 0.5);
      place(v);
      v.group.position.y += v.fading * 0.25;
      if (a <= 0) { dispose(v); verses.splice(i, 1); }
      continue;
    }
    const unfurl = Math.min(1, v.age / WITCH_VERSE.unfurlSeconds);
    v.material.uniforms.uReveal.value = 1 - (1 - unfurl) * (1 - unfurl);
    v.material.uniforms.uAlpha.value = Math.min(1, 0.35 + unfurl);
    v.sparks.uniforms.uAlpha.value = unfurl;
    const from = { x: v.motion.x, z: v.motion.z };
    v.motion = stepVerse(v.motion, g.player.state === "dead" ? null : g.player.pos, dt);
    place(v);
    // Aikaisin kosketus pelaajaan tai elossa olevaan soturiin (väistöliikkeen aikana pelaaja on ohi).
    let best: VerseHit | null = null, bestT = Infinity;
    const test = (actor: Actor, player: boolean) => {
      if (actor.state === "dead" || (player && actor.state === "dodge")) return;
      const t = verseSweepHit(from, v.motion, v.motion.yaw, { x: actor.pos.x, z: actor.pos.z, r: actor.radius });
      if (t !== null && t < bestT) { bestT = t; best = { actor, player, x: actor.pos.x, z: actor.pos.z }; }
    };
    test(g.player, true);
    // Louhen vieritse kulkeva vartija ei niele säettä heti rummun edestä.
    if (v.motion.travelled > WITCH_VERSE.enemyGrace) for (const e of g.enemies) test(e, false);
    if (best) {
      hits.push(best);
      v.fading = 0;
    } else if (v.motion.travelled > WITCH_VERSE.maxRange || !inside(v.motion.x, v.motion.z)) v.fading = 0;
  }
  return hits;
}

/** Savutesteille: lentävien säkeiden paikat. */
export function verseDebug() {
  return verses.map((v) => ({
    x: +v.motion.x.toFixed(2), z: +v.motion.z.toFixed(2), yaw: +v.motion.yaw.toFixed(2),
    travelled: +v.motion.travelled.toFixed(2), homing: v.motion.homing, fading: v.fading !== null,
  }));
}
