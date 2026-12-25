import * as THREE from "three";
import type { Vec2 } from "./sceneLayout";
import { dimSunGlint } from "./summerLighting";
import type { SummerEnvironment } from "./world/summer";

const MAX_POOLS = 9;
const MAX_RINGS = 24;
const FOOT_RINGS = 6;
const SPLASHES = 144;
const RAIN_STREAKS = 1040;

export interface SummerPuddle extends Vec2 {
  y: number;
  radius: number;
  aspect: number;
  angle: number;
}

interface PuddleSite {
  paths: readonly (readonly Vec2[])[];
  yard: boolean;
  height: (x: number, z: number) => number;
  allowed: (x: number, z: number) => boolean;
}

function ellipseDistance(pool: SummerPuddle, x: number, z: number): number {
  const c = Math.cos(pool.angle), s = Math.sin(pool.angle);
  const dx = x - pool.x, dz = z - pool.z;
  return Math.hypot((c * dx + s * dz) / pool.radius, (c * dz - s * dx) / (pool.radius * pool.aspect));
}

/** Place small basins on gentle playable ground and leave roofed areas alone. */
export function planSummerPuddles(site: PuddleSite): SummerPuddle[] {
  const pools: SummerPuddle[] = [];
  function add(x: number, z: number, radius: number, aspect: number, angle: number) {
    if (pools.length >= MAX_POOLS || !site.allowed(x, z)
      || pools.some((p) => Math.hypot(p.x - x, p.z - z) < p.radius + radius + 1)) return;
    const height = site.height(x, z);
    for (let i = 0; i < 8; i++) {
      const bearing = i * Math.PI / 4;
      const ex = x + Math.cos(bearing) * radius, ez = z + Math.sin(bearing) * radius;
      if (!site.allowed(ex, ez) || Math.abs(site.height(ex, ez) - height) > 0.13) return;
    }
    pools.push({ x, z, y: height - 0.035, radius, aspect, angle });
  }
  if (site.yard) {
    add(-2.0, 3.8, 1.65, 0.77, -0.5);
    add(2.8, 7.2, 1.4, 0.80, 0.5);
    add(6.1, 1.4, 1.45, 0.74, 0.2);
    add(-6.3, -1.6, 1.35, 0.82, -0.7);
    add(3.2, -4.6, 1.30, 0.78, 0.8);
  }
  for (const path of site.paths) {
    let remaining = 1.8;
    const startCount = pools.length;
    for (let i = 1; i < path.length && pools.length < startCount + 3 && pools.length < MAX_POOLS; i++) {
      const a = path[i - 1], b = path[i];
      const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
      if (!length) continue;
      while (remaining <= length && pools.length < startCount + 3 && pools.length < MAX_POOLS) {
        const k = remaining / length;
        const previousCount = pools.length;
        add(a.x + dx * k, a.z + dz * k, 1.44, 0.71, Math.atan2(dz, dx));
        remaining += pools.length > previousCount ? 10 : 2;
      }
      remaining -= length;
    }
  }
  return pools;
}

/** Gentle depressions in the terrain mesh and the height consulted by the actors. */
export function puddleDepression(pools: readonly SummerPuddle[], x: number, z: number): number {
  let dip = 0;
  for (const pool of pools) {
    if (Math.abs(x - pool.x) > pool.radius * 1.25 || Math.abs(z - pool.z) > pool.radius * 1.25) continue;
    dip = Math.max(dip, 0.16 * (1 - THREE.MathUtils.smoothstep(ellipseDistance(pool, x, z), 0.30, 1.25)));
  }
  return dip;
}

function lineBatch(scene: THREE.Scene, count: number, color: number, opacity: number) {
  const positions = new Float32Array(count * 6);
  const attr = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry().setAttribute("position", attr);
  geometry.setDrawRange(0, 0);
  const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
    color, opacity, transparent: true, depthWrite: false,
  }));
  lines.frustumCulled = false;
  lines.renderOrder = 4;
  scene.add(lines);
  return {
    segment(i: number, x: number, y: number, z: number, dx: number, dy: number, dz: number) {
      const offset = i * 6;
      positions[offset] = x;
      positions[offset + 1] = y;
      positions[offset + 2] = z;
      positions[offset + 3] = x + dx;
      positions[offset + 4] = y + dy;
      positions[offset + 5] = z + dz;
    },
    show(n: number) {
      geometry.setDrawRange(0, n * 2);
      attr.needsUpdate = true;
    },
  };
}

interface Splash {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

let actorSplash: ((foot: THREE.Object3D, speed: number) => void) | undefined;
const footPosition = new THREE.Vector3();
export function wetFootfall(foot: THREE.Object3D, speed: number) {
  actorSplash?.(foot, speed);
}

/** A gait phase wraps from swing to contact once on each foot. */
export function landedFoot(previous: number, phase: number): "L" | "R" | null {
  if (phase < previous) return "L";
  if (previous < 0.5 && phase >= 0.5) return "R";
  return null;
}

function applyWetGround(material: THREE.MeshStandardMaterial, wetness: number, pools: readonly SummerPuddle[]) {
  if (wetness <= 0) return;
  const basins = pools.map((p) => new THREE.Vector4(p.x, p.z, p.radius, p.aspect));
  const turns = pools.map((p) => new THREE.Vector2(Math.cos(p.angle), Math.sin(p.angle)));
  const buildGroundShader = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    buildGroundShader.call(this, shader, renderer);
    shader.uniforms.uSummerWet = { value: wetness };
    if (pools.length) {
      shader.uniforms.uWetBasins = { value: basins };
      shader.uniforms.uWetTurns = { value: turns };
    }
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      uniform float uSummerWet;
      ${pools.length ? `uniform vec4 uWetBasins[${pools.length}];
      uniform vec2 uWetTurns[${pools.length}];` : ""}
    `).replace("#include <roughnessmap_fragment>", `
      #include <roughnessmap_fragment>
      float wetEdge = 0.0;
      ${pools.length ? `for (int i = 0; i < ${pools.length}; ++i) {
        vec4 basin = uWetBasins[i];
        vec2 p = vGuv - basin.xy, a = uWetTurns[i];
        vec2 oval = vec2(dot(p, a), dot(p, vec2(-a.y, a.x)) / basin.w) / basin.z;
        float boundary = length(oval) + sin(p.x * 17.0 + p.y * 11.0) * 0.045;
        wetEdge = max(wetEdge, 1.0 - smoothstep(0.65, 1.38, boundary));
      }` : ""}
      float summerWet = clamp(uSummerWet * 0.34 + wetEdge * 0.57, 0.0, 1.0);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.55, 0.59), summerWet);
      roughnessFactor = mix(roughnessFactor, 0.53, summerWet);
    `);
  };
  material.customProgramCacheKey = () => `summer-wet-ground-${pools.length}`;
}

function puddleMaterial(envMap: THREE.Texture, rings: THREE.Vector4[], sunGlint: number) {
  const material = new THREE.MeshStandardMaterial({
    color: 0x393e34, roughness: 0.17, metalness: 0.18, envMap, envMapIntensity: 0.87,
    transparent: true, opacity: 0.83, depthWrite: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRainRings = { value: rings };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vPuddle;\nvarying vec2 vPuddleShape;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPuddle = (modelMatrix * vec4(position, 1.0)).xz;
        vPuddleShape = 2.26 * (uv - 0.5);
      `);
    shader.fragmentShader = dimSunGlint(shader.fragmentShader, sunGlint)
      .replace("#include <common>", `#include <common>
        varying vec2 vPuddle;
        varying vec2 vPuddleShape;
        uniform vec4 uRainRings[${MAX_RINGS}];
      `)
      .replace("#include <alphamap_fragment>", `#include <alphamap_fragment>
        float tread = sin(vPuddle.x * 6.2 + vPuddle.y * 3.8) * 0.07
          + sin(vPuddle.x * 11.6 - vPuddle.y * 9.7) * 0.045
          + sin(vPuddle.x * 25.0 + vPuddle.y * 19.0) * 0.018;
        float shoreline = length(vPuddleShape) + tread;
        diffuseColor.a *= 1.0 - smoothstep(0.73, 1.0, shoreline);
        diffuseColor.rgb *= 0.94 + 0.12 * sin(vPuddle.x * 2.2 + sin(vPuddle.y * 2.0));
      `)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec2 ripple = vec2(0.0);
        float glint = 0.0;
        for (int i = 0; i < ${MAX_RINGS}; ++i) {
          vec4 ring = uRainRings[i];
          if (ring.w <= 0.0) continue;
          vec2 offset = vPuddle - ring.xy;
          float distanceToDrop = length(offset);
          float age = ring.z;
          float band = distanceToDrop - age * 0.67;
          float envelope = (1.0 - smoothstep(0.014, 0.046, abs(band))) * ring.w;
          ripple += offset / max(distanceToDrop, 0.001) * sin(band * 100.0) * envelope * 0.16;
          glint += envelope * 0.13;
        }
        normal = normalize(normal + (viewMatrix * vec4(ripple.x, 0.0, ripple.y, 0.0)).xyz);
        diffuseColor.rgb += clamp(glint, 0.0, 0.19) * vec3(0.24, 0.29, 0.33);
      `);
  };
  return material;
}

export function buildSummerRain(
  scene: THREE.Scene, environment: SummerEnvironment, envMap: THREE.Texture,
  pools: readonly SummerPuddle[], sheltered: (x: number, z: number, y: number) => boolean,
  terrain: (x: number, z: number) => number, sunGlint: number,
) {
  const raining = environment.weather === "rain";
  const streaks = raining ? lineBatch(scene, RAIN_STREAKS, 0xaabdc7, 0.29) : null;
  const splashes = pools.length ? lineBatch(scene, SPLASHES, 0xb5c9d2, 0.83) : null;
  const rings = Array.from({ length: MAX_RINGS }, () => new THREE.Vector4());
  const drops = streaks ? Array.from({ length: RAIN_STREAKS }, () => new THREE.Vector3(0, -1000, 0)) : [];
  const spray: Splash[] = Array.from({ length: SPLASHES }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 1, life: 0 }));
  let ringIndex = 0, footRingIndex = MAX_RINGS - FOOT_RINGS, splashIndex = 0, rainBudget = 0;
  let randomSeed = (environment.seed >>> 0) || 1;
  function random() {
    randomSeed ^= randomSeed << 13;
    randomSeed ^= randomSeed >>> 17;
    randomSeed ^= randomSeed << 5;
    return (randomSeed >>> 0) / 4294967296;
  }
  function impact(x: number, y: number, z: number, strength: number, count: number, footstep = false) {
    // Keep footsteps legible even when several puddles are producing rain rings at once.
    const firstFootRing = MAX_RINGS - FOOT_RINGS;
    if (footstep) {
      rings[footRingIndex].set(x, z, 0, strength);
      footRingIndex = firstFootRing + (footRingIndex + 1 - firstFootRing) % FOOT_RINGS;
    } else {
      rings[ringIndex].set(x, z, 0, strength);
      ringIndex = (ringIndex + 1) % firstFootRing;
    }
    for (let i = 0; i < count; i++) {
      const particle = spray[splashIndex];
      splashIndex = (splashIndex + 1) % SPLASHES;
      const angle = random() * Math.PI * 2, speed = (0.18 + random() * 0.46) * strength;
      particle.x = x;
      particle.y = y + 0.012;
      particle.z = z;
      particle.vx = Math.cos(angle) * speed;
      particle.vy = 0.36 + random() * 0.58 + strength * 0.33;
      particle.vz = Math.sin(angle) * speed;
      particle.age = 0;
      particle.life = 0.10 + strength * 0.15;
    }
  }
  if (pools.length) {
    const material = puddleMaterial(envMap, rings, sunGlint);
    const disc = new THREE.CircleGeometry(1.13, 36).rotateX(-Math.PI / 2);
    for (const p of pools) {
      const mesh = new THREE.Mesh(disc, material);
      mesh.position.set(p.x, p.y, p.z);
      mesh.rotation.y = -p.angle;
      mesh.scale.set(p.radius, 1, p.radius * p.aspect);
      mesh.renderOrder = 2;
      scene.add(mesh);
    }
  }
  actorSplash = pools.length ? (foot, speed) => {
    foot.getWorldPosition(footPosition);
    const { x, y, z } = footPosition;
    const pool = pools.find((p) => Math.abs(y - p.y) < 0.38 && ellipseDistance(p, x, z) < 1.05);
    if (pool && terrain(x, z) < pool.y + 0.04) {
      const strength = THREE.MathUtils.clamp(0.73 + speed * 0.19, 0.8, 1.65);
      impact(x, pool.y, z, strength, Math.round(7 * strength), true);
    }
  } : undefined;

  return {
    applyWetGround(material: THREE.MeshStandardMaterial) {
      applyWetGround(material, environment.wetness, pools);
    },
    update(dt: number, camera: THREE.Camera) {
      if (!streaks && !splashes) return;
      const { x: cx, y: cy, z: cz } = camera.position;
      for (const ring of rings) {
        if (ring.w === 0) continue;
        ring.z += dt;
        ring.w = Math.max(0, ring.w - dt * 0.63);
      }
      if (streaks) {
        let visible = 0;
        for (const drop of drops) {
          drop.x += dt * 1.7;
          drop.z += dt * 0.6;
          drop.y -= dt * 10.5;
          if (drop.y < cy - 3.5 || Math.abs(drop.x - cx) > 15.5 || Math.abs(drop.z - cz) > 15.5) {
            drop.set(cx + (random() - 0.5) * 30, cy - 3.2 + random() * 18, cz + (random() - 0.5) * 30);
          }
          if (drop.y <= cy + 6 && (drop.y < terrain(drop.x, drop.z) + 0.12 || sheltered(drop.x, drop.z, drop.y))) continue;
          streaks.segment(visible++, drop.x, drop.y, drop.z, -0.052, 0.31, -0.018);
        }
        streaks.show(visible);
        const nearby = pools.filter((p) => Math.hypot(p.x - cx, p.z - cz) < 20);
        rainBudget = nearby.length ? Math.min(3, rainBudget + dt * Math.min(40, nearby.length * 11)) : 0;
        while (rainBudget >= 1) {
          rainBudget--;
          const pool = nearby[Math.floor(random() * nearby.length)];
          const angle = random() * Math.PI * 2, radius = Math.sqrt(random()) * pool.radius * 0.72;
          const u = Math.cos(angle) * radius, v = Math.sin(angle) * radius * pool.aspect;
          const c = Math.cos(pool.angle), s = Math.sin(pool.angle);
          const x = pool.x + c * u - s * v, z = pool.z + s * u + c * v;
          if (terrain(x, z) < pool.y) impact(x, pool.y, z, 0.45 + random() * 0.25, 3);
        }
      }
      if (splashes) {
        let visible = 0;
        for (const p of spray) {
          p.age += dt;
          if (p.age >= p.life) continue;
          const y = p.y + p.age * (p.vy - 4.9 * p.age);
          if (y < p.y - 0.015) continue;
          const fade = 1 - p.age / p.life;
          splashes.segment(visible++, p.x + p.age * p.vx, y, p.z + p.age * p.vz, p.vx * 0.10, (p.vy - 9.8 * p.age) * 0.065 * fade, p.vz * 0.10);
        }
        splashes.show(visible);
      }
    },
  };
}
