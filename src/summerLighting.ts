import * as THREE from "three";
import { summerPhase, type SummerEnvironment } from "./world/summer";

type Weather = SummerEnvironment["weather"];
const clouds: Record<Weather, { cover: number; sun: number; sky: number; haze: number }> = {
  clear: { cover: 0, sun: 1, sky: 1, haze: 1 },
  partlyCloudy: { cover: 0.53, sun: 0.84, sky: 0.98, haze: 1.1 },
  overcast: { cover: 0.89, sun: 0.19, sky: 0.91, haze: 1.35 },
  rain: { cover: 0.97, sun: 0.12, sky: 0.83, haze: 1.58 },
};

/** How strongly still water mirrors the sun itself. The dimmed direct light alone is not enough: a mirror-smooth
 *  surface concentrates even weak light into a bright glint. */
const glints: Record<Weather, number> = { clear: 1, partlyCloudy: 0.8, overcast: 0.06, rain: 0.015 };

const daylight = {
  morning: {
    zenith: 0x75a8c9, horizon: 0xa6cfe1, glow: 0xffcba6,
    sun: 0xffd5aa, ambient: 0xc6deec, ground: 0x7e7973, direct: 3.05, indirect: 1.94, elevation: 13,
  },
  day: {
    zenith: 0x87b5df, horizon: 0xc6d4d8, glow: 0xffd9a0,
    sun: 0xffdfb5, ambient: 0xccdded, ground: 0x786f56, direct: 3.6, indirect: 2, elevation: 47,
  },
  evening: {
    zenith: 0x7e99bc, horizon: 0xe9aa86, glow: 0xfeb58a,
    sun: 0xffb779, ambient: 0xc0cfe4, ground: 0x776a57, direct: 2.85, indirect: 1.94, elevation: 10,
  },
  night: {
    zenith: 0x647da8, horizon: 0x9ca9cf, glow: 0xf5b797,
    sun: 0xe7c1b6, ambient: 0xb5cae0, ground: 0x737685, direct: 0.43, indirect: 1.75, elevation: 5,
  },
};

/** Reproducible scene previews for lighting comparisons. With no parameters the campaign snapshot is used. */
export function summerPreview(environment: SummerEnvironment, params: URLSearchParams): SummerEnvironment {
  const preview = { ...environment };
  const weather = params.get("weather");
  if (weather === "clear" || weather === "partlyCloudy" || weather === "overcast" || weather === "rain") {
    preview.weather = weather;
    preview.wetness = weather === "rain" ? 1 : 0;
    preview.mist = false;
  }
  const hour = Number(params.get("hour") ?? NaN);
  if (hour >= 0 && hour < 24) {
    preview.hour = hour;
    preview.phase = summerPhase(hour);
  }
  if (params.get("mist") === "1" || params.get("mist") === "0") preview.mist = params.get("mist") === "1";
  if (params.get("wet") === "1" || params.get("wet") === "0") preview.wetness = params.get("wet") === "1" ? 1 : 0;
  const shade = Number(params.get("shade") ?? NaN);
  if (shade >= 0 && shade <= 1) preview.cloudShade = shade;
  return preview;
}

export function summerLighting(environment: SummerEnvironment, sceneFog: number, fogDensity: number, ruined: boolean) {
  const time = daylight[environment.phase];
  const cloud = clouds[environment.weather];
  const shade = environment.weather === "partlyCloudy" ? environment.cloudShade : 0;
  const cover = cloud.cover;
  // X is east, Z is south. The sun visits the northern horizon on the lightest summer nights.
  const azimuth = ((environment.hour - 12) / 24 * Math.PI * 2);
  const elevation = THREE.MathUtils.degToRad(time.elevation);
  const sunPosition = new THREE.Vector3(-Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation),
    Math.cos(azimuth) * Math.cos(elevation)).multiplyScalar(44);
  const hazeColor = new THREE.Color(sceneFog)
    .lerp(new THREE.Color(time.horizon), environment.mist ? 0.68 : 0.42)
    .lerp(new THREE.Color(environment.weather === "rain" ? 0xa2adb0 : 0xb9c2c4), cover * 0.65);
  const zenith = new THREE.Color(time.zenith).lerp(new THREE.Color(0xa6b1bf), cover * 0.75)
    .multiplyScalar(cloud.sky);
  const horizon = new THREE.Color(time.horizon).lerp(hazeColor, 0.18 + cover * 0.54 + (environment.mist ? 0.19 : 0));
  // Mist scatters most of the direct sunlight, so part of it returns as ambient light.
  const direct = time.direct * cloud.sun * (1 - 0.64 * shade) * (ruined ? 0.81 : 1) * (environment.mist ? 0.4 : 1);
  const indirect = time.indirect * cloud.sky * (ruined ? 0.92 : 1) * (environment.mist ? 1.12 : 1);
  return {
    sunPosition, direct, indirect, zenith, horizon, cover, hazeColor,
    glow: new THREE.Color(time.glow),
    sunColor: new THREE.Color(time.sun).lerp(new THREE.Color(0xe3e7df), cover * 0.75),
    ambientColor: new THREE.Color(time.ambient).lerp(new THREE.Color(0xc5cdd1), cover * 0.8),
    groundColor: new THREE.Color(time.ground),
    density: environment.mist ? 0.052 + cover * 0.009 : fogDensity * cloud.haze,
    glowStrength: (environment.phase === "night" ? 0.35 : 1) * (1 - 0.9 * cover) * (1 - 0.52 * shade) * (environment.mist ? 0.5 : 1),
    mist: environment.mist,
    /** 0–1 multiplier for the sun's own reflection on water. */
    sunGlint: environment.mist ? 0 : glints[environment.weather] * (1 - 0.5 * shade),
    /** Raindrops break up the mirror surface. */
    waterRoughness: environment.weather === "rain" ? 0.2 : environment.mist ? 0.14 : 0.07,
    castShadow: environment.weather !== "overcast" && environment.weather !== "rain" && environment.phase !== "night",
    /** In mist shadows are faint and blurred: a coarser map widens the filter to roughly a quarter of a metre. */
    shadow: environment.mist
      ? { mapSize: 1024, radius: 4, intensity: 0.5, normalBias: 0.12 }
      : { mapSize: 4096, radius: 1, intensity: 1, normalBias: 0.05 },
    visibleSun: environment.phase !== "night" && cover < 0.85,
    cloudOffset: (environment.seed >>> 0) % 256,
  };
}

const SUN_CALL = "getDirectionalLightInfo( directionalLight, directLight );";

/** Water shaders: dims only the sun, so a campfire still glitters on the surface. */
export function dimSunGlint(fragmentShader: string, glint: number): string {
  return fragmentShader.replace("#include <lights_fragment_begin>", THREE.ShaderChunk.lights_fragment_begin
    .replace(SUN_CALL, `${SUN_CALL}\n\t\tdirectLight.color *= ${glint.toFixed(3)};`));
}

const SUN_BLOCK = "#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )";

/** Wet surfaces other than water: dims only the sun's mirror highlight. Diffuse colour and campfire highlights stay. */
export function dimSunHighlight(fragmentShader: string, glint: number): string {
  return fragmentShader.replace("#include <lights_fragment_begin>", `${THREE.ShaderChunk.lights_fragment_begin
    .replace(SUN_BLOCK, `vec3 highlightBeforeSun = reflectedLight.directSpecular;\n${SUN_BLOCK}`)}
    reflectedLight.directSpecular = mix(highlightBeforeSun, reflectedLight.directSpecular, ${glint.toFixed(3)});`);
}

export type SummerLighting = ReturnType<typeof summerLighting>;

export function buildSummerSky(scene: THREE.Scene, lighting: SummerLighting) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      sunDir: { value: lighting.sunPosition.clone().normalize() },
      zenith: { value: lighting.zenith },
      horizon: { value: lighting.horizon },
      glow: { value: lighting.glow },
      cloudCover: { value: lighting.cover },
      cloudOffset: { value: lighting.cloudOffset },
      glowStrength: { value: lighting.glowStrength },
      visibleSun: { value: Number(lighting.visibleSun) },
      mist: { value: Number(lighting.mist) },
    },
    vertexShader: `varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `varying vec3 vDir;
      uniform vec3 sunDir, zenith, horizon, glow;
      uniform float cloudCover, cloudOffset, glowStrength, visibleSun, mist;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
      }
      void main() {
        vec3 dir = normalize(vDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 c = mix(horizon, zenith, pow(h, 0.56));
        float sun = max(dot(dir, sunDir), 0.0);
        c += glow * (pow(sun, 8.0) * 0.36 + pow(sun, 430.0) * 2.5 * visibleSun * (1.0 - mist)) * glowStrength;
        if (cloudCover > 0.0) {
          vec2 p = dir.xz / (0.34 + h) * 3.6 + vec2(cloudOffset, cloudOffset * 0.47);
          float n = noise(p) * 0.62 + noise(p * 2.04 + 8.0) * 0.26 + noise(p * 4.12) * 0.12;
          float cloud = smoothstep(0.94 - cloudCover, 1.25 - cloudCover, n) * smoothstep(0.01, 0.28, h);
          vec3 cloudLit = mix(vec3(0.28, 0.31, 0.36), vec3(0.67, 0.71, 0.75), n);
          cloudLit *= 1.13 - cloudCover * 0.38;
          c = mix(c, cloudLit + glow * pow(sun, 7.0) * glowStrength * 0.18, cloud);
        }
        // Mist hides the sky detail and leaves only a pale, soft-edged sun.
        c = mix(c, horizon, mist * 0.7);
        c += glow * smoothstep(0.9988, 0.9998, sun) * 0.16 * visibleSun * mist;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(260, 24, 12), material);
  sky.renderOrder = -10;
  scene.add(sky);
  return sky;
}
