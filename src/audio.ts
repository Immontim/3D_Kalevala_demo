import pain1Url from "../assets/audio/pain-1.mp3?url";
import pain2Url from "../assets/audio/pain-2.mp3?url";
import swordSwingUrl from "../assets/audio/sword-swing.mp3?url";
import weaponBlockUrl from "../assets/audio/weapon-block.mp3?url";
import spruceWindUrl from "../assets/audio/spruce-wind.mp3?url";
import shoreSplashesUrl from "../assets/audio/shore-splashes.mp3?url";
import distantBirdsUrl from "../assets/audio/distant-birds.mp3?url";
import fog1Url from "../assets/audio/fog-1.mp3?url";
import fog2Url from "../assets/audio/fog-2.mp3?url";
import bowDrawUrl from "../assets/audio/bow-draw.mp3?url";
import bowRelease1Url from "../assets/audio/bow-release-1.mp3?url";
import bowRelease2Url from "../assets/audio/bow-release-2.mp3?url";
import bowRelease3Url from "../assets/audio/bow-release-3.mp3?url";
import arrowImpact1Url from "../assets/audio/arrow-impact-1.mp3?url";
import arrowImpact2Url from "../assets/audio/arrow-impact-2.mp3?url";
import mooseHitUrl from "../assets/audio/moose-hit.mp3?url";
import boarHit1Url from "../assets/audio/boar-hit-1.mp3?url";
import boarHit2Url from "../assets/audio/boar-hit-2.mp3?url";
import pigOinkUrl from "../assets/audio/pig-oink.mp3?url";
import shieldHitUrl from "../assets/audio/shield-hit.mp3?url";
import shieldCrack1Url from "../assets/audio/shield-crack-1.mp3?url";
import shieldCrack2Url from "../assets/audio/shield-crack-2.mp3?url";
import warHornUrl from "../assets/audio/war-horn.mp3?url";
import louhiSpell1Url from "../assets/audio/louhi-spell-1.mp3?url";
import louhiSpell2Url from "../assets/audio/louhi-spell-2.mp3?url";
import louhiDrumBeatUrl from "../assets/audio/louhi-drum-beat.mp3?url";
import shamanDrumUrl from "../assets/audio/shaman-drum.mp3?url";
import songDrumBeatUrl from "../assets/audio/song-drum-beat.mp3?url";
import woodBlock1Url from "../assets/audio/wood-block-1.mp3?url";
import woodBlock2Url from "../assets/audio/wood-block-2.mp3?url";
import woodBlock3Url from "../assets/audio/wood-block-3.mp3?url";
import helmetHitUrl from "../assets/audio/helmet-hit.mp3?url";
import fleshCut1Url from "../assets/audio/flesh-cut-1.mp3?url";
import fleshCut2Url from "../assets/audio/flesh-cut-2.mp3?url";
import fleshStab1Url from "../assets/audio/flesh-stab-1.mp3?url";
import fleshStab2Url from "../assets/audio/flesh-stab-2.mp3?url";
import bodyThud1Url from "../assets/audio/body-thud-1.mp3?url";
import bodyThud2Url from "../assets/audio/body-thud-2.mp3?url";
import woodChopUrl from "../assets/audio/wood-chop.mp3?url";
import stoneStrikeUrl from "../assets/audio/stone-strike.mp3?url";
import spearThrust1Url from "../assets/audio/spear-thrust-1.mp3?url";
import spearThrust2Url from "../assets/audio/spear-thrust-2.mp3?url";
import axeSwing1Url from "../assets/audio/axe-swing-1.mp3?url";
import axeSwing2Url from "../assets/audio/axe-swing-2.mp3?url";
import boarGruntUrl from "../assets/audio/boar-grunt.mp3?url";
import bearGrowl1Url from "../assets/audio/bear-growl-1.mp3?url";
import bearGrowl2Url from "../assets/audio/bear-growl-2.mp3?url";
import { audioSettings, type AudioSettings } from "./audioSettings";
import { FOG_SOUNDS, FOG_VOLUME, ambientSoundLevel, nextFogSound, windVolume } from "./ambience";
import type { ProjectileSurface } from "./collision";
import type { WeaponId } from "./combat";
import { SONG } from "./songLogic";
import { blockSound, hitSound, swingSound, type AttackKind, type HitSound } from "./combatSounds";

type CombatSample = { url: string; offset: number; duration?: number };
type SoundPoint = { x: number; y: number; z: number };
type AudioChannel = "effects" | "ambient" | "speech";
type AudioClip = {
  channel?: AudioChannel;
  volume: number;
  rate: number;
  offset: number;
  duration?: number;
  start?: number;
  fadeIn?: number;
  fadeOut?: number;
  lowpass?: number;
};

// Mitatut kutsut ja lyhyet rantaloiskeet omista äänitiedostoistaan.
const BIRD_CALLS = [{ offset: 1.28, duration: 2.25 }, { offset: 8.67, duration: 2.3 }];
const SHORE_SPLASHES = [{ offset: 1.0, duration: 2.7 }, { offset: 7.3, duration: 2.45 }, { offset: 14.2, duration: 2.8 }];
const WIND_CROSSFADE = 0.9;
// Tavalliseen osumaan käytetään räsähdyksistä vain iskun alkua.
const SHIELD_HITS = [
  { sample: "shieldHit", duration: 0.28 },
  { sample: "shieldCrack1", duration: 0.11 },
  { sample: "shieldCrack2", duration: 0.16 },
] as const;
const PIG_OINKS = [{ offset: 0.59, duration: 0.23 }, { offset: 0.97, duration: 0.23 }, { offset: 1.34, duration: 0.24 }];
const BOAR_HITS = [{ sample: "boarHit1", volume: 0.65 }, { sample: "boarHit2", volume: 1.15 }] as const;

type ArrowSurface = ProjectileSurface | "ground" | "shield" | "body";
const BOW_RELEASES = [
  { sample: "bowRelease1", volume: 0.8 },
  { sample: "bowRelease2", volume: 0.58 },
  { sample: "bowRelease3", volume: 0.86 },
] as const;
const ARROW_IMPACTS = {
  wood: { sample: "arrowImpact1", offset: 0.078, duration: 0.19, volume: 0.66, rate: 0.94 },
  ground: { sample: "arrowImpact1", offset: 0.092, duration: 0.125, volume: 0.4, rate: 0.88, lowpass: 950 },
  body: { sample: "arrowImpact1", offset: 0.09, duration: 0.076, volume: 0.32, rate: 1, lowpass: 1850 },
  shield: { sample: "arrowImpact2", offset: 0.065, duration: 0.32, volume: 0.78, rate: 1.18 },
  stone: { sample: "arrowImpact2", offset: 0.087, duration: 0.14, volume: 0.65, rate: 1.08 },
} satisfies Record<ArrowSurface, { sample: "arrowImpact1" | "arrowImpact2" } & AudioClip>;

const COMBAT_SAMPLES = {
  weaponBlock: { url: weaponBlockUrl, offset: 0.08 },
  shieldHit: { url: shieldHitUrl, offset: 0.025, duration: 0.28 },
  shieldCrack1: { url: shieldCrack1Url, offset: 0.025, duration: 0.54 },
  shieldCrack2: { url: shieldCrack2Url, offset: 0.098, duration: 0.49 },
  swordSwing: { url: swordSwingUrl, offset: 0.3, duration: 0.27 },
  pain1: { url: pain1Url, offset: 0, duration: 0.43 },
  pain2: { url: pain2Url, offset: 0.09, duration: 0.38 },
  bowDraw: { url: bowDrawUrl, offset: 0.4, duration: 0.85 },
  bowRelease1: { url: bowRelease1Url, offset: 0.039, duration: 0.14 },
  bowRelease2: { url: bowRelease2Url, offset: 0.074, duration: 0.21 },
  bowRelease3: { url: bowRelease3Url, offset: 0.055, duration: 0.15 },
  arrowImpact1: { url: arrowImpact1Url, offset: 0 },
  arrowImpact2: { url: arrowImpact2Url, offset: 0 },
  mooseHit: { url: mooseHitUrl, offset: 0, duration: 0.84 },
  boarHit1: { url: boarHit1Url, offset: 0, duration: 0.92 },
  boarHit2: { url: boarHit2Url, offset: 0.035, duration: 0.42 },
  songDrumBeat: { url: songDrumBeatUrl, offset: 0, duration: SONG.drumLength },
  // Johdettu yllä olevista äänitteistä: tools/combat-sounds.py.
  woodBlock1: { url: woodBlock1Url, offset: 0 },
  woodBlock2: { url: woodBlock2Url, offset: 0 },
  woodBlock3: { url: woodBlock3Url, offset: 0 },
  helmetHit: { url: helmetHitUrl, offset: 0 },
  fleshCut1: { url: fleshCut1Url, offset: 0 },
  fleshCut2: { url: fleshCut2Url, offset: 0 },
  fleshStab1: { url: fleshStab1Url, offset: 0 },
  fleshStab2: { url: fleshStab2Url, offset: 0 },
  bodyThud1: { url: bodyThud1Url, offset: 0 },
  bodyThud2: { url: bodyThud2Url, offset: 0 },
  woodChop: { url: woodChopUrl, offset: 0 },
  stoneStrike: { url: stoneStrikeUrl, offset: 0 },
  spearThrust1: { url: spearThrust1Url, offset: 0.04 },
  spearThrust2: { url: spearThrust2Url, offset: 0.04 },
  axeSwing1: { url: axeSwing1Url, offset: 0.06 },
  axeSwing2: { url: axeSwing2Url, offset: 0.06 },
  boarGrunt: { url: boarGruntUrl, offset: 0 },
  bearGrowl1: { url: bearGrowl1Url, offset: 0 },
  bearGrowl2: { url: bearGrowl2Url, offset: 0 },
} satisfies Record<string, CombatSample>;

const WOOD_BLOCKS = ["woodBlock1", "woodBlock2", "woodBlock3"] as const;
const HITS = {
  cut: ["fleshCut1", "fleshCut2"], stab: ["fleshStab1", "fleshStab2"], blunt: ["bodyThud1", "bodyThud2"],
} as const satisfies Record<HitSound, readonly CombatSampleName[]>;
const THRUSTS = ["spearThrust1", "spearThrust2"] as const;
const AXE_SWINGS = ["axeSwing1", "axeSwing2"] as const;
const BEAR_GROWLS = ["bearGrowl1", "bearGrowl2"] as const;

type CombatSampleName = keyof typeof COMBAT_SAMPLES;

export class Sfx {
  private ctx: AudioContext | null = null;
  private channels!: Record<AudioChannel, GainNode>;
  private readonly buffers = new Map<string, AudioBuffer>();
  private windEnd = 0;
  private shoreTimer = 1.5;
  private songbirdTimer = 2;
  private fogTimer = 1;
  private mist = false;
  private nextBirdCall = 0;
  private nextSplash = 0;
  private nextPain: "pain1" | "pain2" = "pain1";
  private nextBowRelease = 0;
  private nextShieldHit = 0;
  private nextShieldCrack: "shieldCrack1" | "shieldCrack2" = "shieldCrack1";
  private nextBoarHit = 0;
  private readonly lastVariant = new Map<readonly CombatSampleName[], CombatSampleName>();
  private nextPigOink = 0;
  private farmPigTimer = 3;
  private readonly bowDraws = new WeakMap<object, () => void>();
  private drone: { gain: GainNode; oscs: OscillatorNode[] } | null = null;
  private speech: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private speechToken = 0;

  start(ambience: { shore: boolean; songbirds: boolean; rain?: boolean; mist?: boolean; louhi?: boolean; camp?: boolean }) {
    if (this.ctx) return;
    this.mist = ambience.mist ?? false;
    this.ctx = new AudioContext();
    const master = this.ctx.createGain();
    master.connect(this.ctx.destination);
    this.channels = {
      effects: this.ctx.createGain(), ambient: this.ctx.createGain(), speech: this.ctx.createGain(),
    };
    for (const channel of Object.values(this.channels)) channel.connect(master);
    // 100 % vastaa alkuperäistä miksausta. Mykistys ei muuta kanavien tasoja.
    const apply = (settings: Readonly<AudioSettings>) => {
      master.gain.value = settings.muted ? 0 : 0.5 * settings.master / 100;
      this.channels.effects.gain.value = settings.effects / 100;
      this.channels.ambient.gain.value = settings.ambient / 100;
      this.channels.speech.gain.value = settings.speech / 100;
    };
    apply(audioSettings.get());
    audioSettings.subscribe(apply);
    void this.loadSample(this.ctx, "wind", spruceWindUrl);
    void this.loadSample(this.ctx, "pigOink", pigOinkUrl);
    if (ambience.shore) void this.loadSample(this.ctx, "shore", shoreSplashesUrl);
    if (ambience.songbirds) void this.loadSample(this.ctx, "bird", distantBirdsUrl);
    if (this.mist) {
      const urls = { fog1: fog1Url, fog2: fog2Url };
      for (const name of FOG_SOUNDS) void this.loadSample(this.ctx, name, urls[name]);
    }
    if (ambience.camp) void this.loadSample(this.ctx, "warHorn", warHornUrl);
    if (ambience.louhi) {
      const samples = {
        shamanDrum: shamanDrumUrl, louhiSpell1: louhiSpell1Url, louhiSpell2: louhiSpell2Url, louhiDrumBeat: louhiDrumBeatUrl,
      };
      for (const [name, url] of Object.entries(samples)) void this.loadSample(this.ctx, name, url);
    }
    if (ambience.rain) this.startRain();
    for (const [name, sample] of Object.entries(COMBAT_SAMPLES)) {
      void this.loadSample(this.ctx, name, sample.url);
    }
    this.followFocus(this.ctx);
  }

  /**
   * Selain ei pysäytä Web Audiota, kun välilehti tai ikkuna jää taustalle, joten jo ajastetut tuulen ja
   * sateen jaksot soisivat sekunteja. Äänikello pysäytetään heti ja käynnistetään, kun peli on taas edessä.
   */
  private followFocus(ctx: AudioContext) {
    const sync = (focused: boolean) => {
      if (ctx.state === "closed") return;
      if (focused && !document.hidden) void ctx.resume();
      else void ctx.suspend();
    };
    window.addEventListener("blur", () => sync(false));
    window.addEventListener("focus", () => sync(true));
    document.addEventListener("visibilitychange", () => sync(document.hasFocus()));
  }

  /**
   * Soittaa repliikin puheen puhekanavalla ja katkaisee edellisen. Tiedosto ladataan ensimmäisellä
   * kerralla; jos repliikki ehtii vaihtua latauksen aikana, vanhaa ei soiteta.
   */
  async speak(url: string) {
    this.stopSpeech();
    const ctx = this.ctx;
    if (!ctx) return;
    const token = this.speechToken;
    if (!this.buffers.has(url)) await this.loadSample(ctx, url, url);
    const buffer = this.buffers.get(url);
    if (!buffer || token !== this.speechToken || this.ctx !== ctx) return;
    this.speech = this.playClip(buffer, { channel: "speech", volume: 1, rate: 1, offset: 0 });
  }

  /** Lopettaa puheen lyhyellä häivytyksellä (ei napsahdusta). */
  stopSpeech() {
    this.speechToken++;
    const line = this.speech;
    this.speech = null;
    if (!line || !this.ctx) return;
    const now = this.ctx.currentTime;
    line.gain.gain.cancelScheduledValues(now);
    line.gain.gain.setValueAtTime(line.gain.gain.value, now);
    line.gain.gain.linearRampToValueAtTime(0, now + 0.08);
    line.source.stop(now + 0.1);
  }

  private async loadSample(ctx: AudioContext, name: string, url: string) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      this.buffers.set(name, await ctx.decodeAudioData(await response.arrayBuffer()));
    } catch (error) {
      console.warn(`Ääntä ${name} ei voitu ladata`, error);
      if (name === "wind") this.fallbackWind();
    }
  }

  private playCombatSample(name: keyof typeof COMBAT_SAMPLES, volume: number, rate = 1, delay = 0): boolean {
    const buffer = this.buffers.get(name);
    if (!this.ctx || !buffer) return false;
    const { offset, duration }: CombatSample = COMBAT_SAMPLES[name];
    this.playClip(buffer, { volume, rate, offset, duration, start: this.ctx.currentTime + delay });
    return true;
  }

  /** Satunnainen muunnelma, joka ei ole sama kuin edellisellä kerralla. */
  private variant(names: readonly CombatSampleName[]): CombatSampleName {
    const fresh = names.filter((name) => name !== this.lastVariant.get(names));
    const name = fresh[Math.floor(Math.random() * fresh.length)];
    this.lastVariant.set(names, name);
    return name;
  }

  private playClip(buffer: AudioBuffer, {
    channel = "effects", volume, rate, offset, duration, start, fadeIn = 0.005, fadeOut = 0.035, lowpass,
  }: AudioClip) {
    const ctx = this.ctx!;
    const now = start ?? ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    if (lowpass === undefined) source.connect(gain);
    else {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = lowpass;
      source.connect(filter).connect(gain);
    }
    gain.connect(this.channels[channel]);

    if (duration !== undefined) {
      const end = now + duration / rate;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(volume, now + fadeIn);
      gain.gain.setValueAtTime(volume, end - fadeOut);
      gain.gain.linearRampToValueAtTime(0, end);
      source.start(now, offset, duration);
    } else {
      gain.gain.value = volume;
      source.start(now, offset);
    }
    return { source, gain };
  }

  private noise(dur: number) {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    return src;
  }

  private env(g: GainNode, peak: number, attack: number, decay: number) {
    const t = this.ctx!.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  /** Tuulen uudet kierrokset limittyvät, jotta sävelkorkeuden vaihtuminen ei katkaise taustaa. */
  updateWind() {
    const ctx = this.ctx;
    const wind = this.buffers.get("wind");
    if (!ctx || !wind || ctx.currentTime + 0.15 < this.windEnd - WIND_CROSSFADE) return;
    const start = Math.max(ctx.currentTime, this.windEnd - WIND_CROSSFADE);
    const rate = 0.97 + Math.random() * 0.06;
    this.windEnd = start + wind.duration / rate;
    this.playClip(wind, {
      channel: "ambient", volume: windVolume(this.mist), rate, offset: 0, duration: wind.duration, start, fadeIn: WIND_CROSSFADE, fadeOut: WIND_CROSSFADE,
    });
  }

  private fallbackWind() {
    const ctx = this.ctx!;
    const src = this.noise(4);
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 400;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    src.connect(f).connect(g).connect(this.channels.ambient);
    src.start();
  }

  private startRain() {
    const ctx = this.ctx!;
    const rain = this.noise(6);
    rain.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2250;
    filter.Q.value = 0.62;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.13, ctx.currentTime + 0.45);
    rain.connect(filter).connect(gain).connect(this.channels.ambient);
    rain.start();
  }

  /** Etäisyyksiä tarvitaan vain silloin, kun uusi kutsu tai loiske voi alkaa. */
  updateAmbientEvents(
    dt: number, listener: SoundPoint,
    songbirdDistance: (point: SoundPoint) => number, shoreDistance: (point: SoundPoint) => number,
  ) {
    const bird = this.buffers.get("bird");
    if (bird && (this.songbirdTimer -= dt) <= 0) {
      const level = ambientSoundLevel(songbirdDistance(listener), 32);
      this.songbirdTimer = level > 0 ? 4 + Math.random() * 5 : 1;
      if (level > 0) {
        this.playClip(bird, {
          channel: "ambient", ...BIRD_CALLS[this.nextBirdCall], volume: 0.22 * level, rate: 0.95 + Math.random() * 0.1,
          fadeIn: 0.05, fadeOut: 0.12,
        });
        this.nextBirdCall = (this.nextBirdCall + 1) % BIRD_CALLS.length;
      }
    }

    if (this.mist && (this.fogTimer -= dt) <= 0) {
      const next = nextFogSound(Math.random);
      const fog = this.buffers.get(next.sound);
      this.fogTimer = fog ? fog.duration / next.rate + next.pause : 1;
      if (fog) {
        this.playClip(fog, {
          channel: "ambient", volume: FOG_VOLUME, rate: next.rate, offset: 0, duration: fog.duration, fadeIn: 1.5, fadeOut: 2,
        });
      }
    }

    const shore = this.buffers.get("shore");
    if (shore && (this.shoreTimer -= dt) <= 0) {
      const level = ambientSoundLevel(shoreDistance(listener), 19);
      this.shoreTimer = level > 0 ? 5 + Math.random() * 8 : 1;
      if (level > 0) {
        this.playClip(shore, {
          channel: "ambient", ...SHORE_SPLASHES[this.nextSplash], volume: 0.55 * level, rate: 0.95 + Math.random() * 0.1,
          fadeIn: 0.25, fadeOut: 0.35,
        });
        this.nextSplash = (this.nextSplash + 1) % SHORE_SPLASHES.length;
      }
    }
  }

  private birdTimer = 2;

  /** Lintujen laulu: lyhyitä sirahduksia, joiden tiheys seuraa tasoa 0..1 (0 = linnut vaikenevat kokonaan).
   *  Kutsutaan joka ruudulla; taso tulee pelistä (kalmistolla etäisyys kuppikivestä). */
  birds(dt: number, level: number) {
    if (!this.ctx || level <= 0.02) { this.birdTimer = Math.max(this.birdTimer, 1.5); return; }
    this.birdTimer -= dt;
    if (this.birdTimer > 0) return;
    this.birdTimer = (0.9 + Math.random() * 3.2) / level;
    const ctx = this.ctx, now = ctx.currentTime;
    const notes = 2 + Math.floor(Math.random() * 4), base = 2600 + Math.random() * 2000;
    for (let i = 0; i < notes; i++) {
      const t0 = now + i * (0.09 + Math.random() * 0.05);
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(base * (1 + 0.12 * Math.random()), t0);
      o.frequency.exponentialRampToValueAtTime(base * (0.8 + 0.5 * Math.random()), t0 + 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.045 * level, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
      o.connect(g).connect(this.channels.ambient);
      o.start(t0);
      o.stop(t0 + 0.1);
    }
  }

  swing(weapon: WeaponId, kind: AttackKind) {
    const sound = swingSound(weapon, kind);
    const vary = 0.95 + Math.random() * 0.1;
    if (sound === "blade") this.playCombatSample("swordSwing", 0.56 + Math.random() * 0.08, vary * (weapon === "dagger" ? 1.15 : 1));
    else if (sound === "thrust") this.playCombatSample(this.variant(THRUSTS), 0.5, vary);
    else this.playCombatSample(this.variant(AXE_SWINGS), kind === "bash" ? 0.35 : 0.55, vary);
  }

  /** Torjunta aseella. Puuvarsi kopahtaa, terät kalahtavat; täydellinen torjunta on voimakkaampi. Hyökkääjä null = käpälä. */
  weaponBlock(attacker: WeaponId | null, defender: WeaponId, parry: boolean) {
    const sound = blockSound(attacker, defender);
    if (sound === "metal") {
      if (!this.playCombatSample("weaponBlock", parry ? 0.8 : 0.55)) this.impactThud(true);
      return;
    }
    const played = this.playCombatSample(this.variant(WOOD_BLOCKS), parry ? 0.95 : 0.7, (parry ? 0.92 : 1) * (0.97 + Math.random() * 0.06));
    if (!played) this.impactThud(true);
    const metal = this.buffers.get("weaponBlock");
    // Terän lyhyt kalahdus puun päällä ei jää soimaan.
    if (sound === "metalOnWood" && metal) {
      this.playClip(metal, { offset: COMBAT_SAMPLES.weaponBlock.offset, duration: parry ? 0.3 : 0.14, volume: parry ? 0.3 : 0.13, rate: 0.85, fadeOut: parry ? 0.24 : 0.1 });
    }
  }

  /** Isku kimpoaa kypärästä. */
  helmetHit() {
    if (!this.playCombatSample("helmetHit", 0.8, 0.95 + Math.random() * 0.1)) this.impactThud(true);
  }

  shieldImpact({ axe, heavy, parry }: { axe: boolean; heavy: boolean; parry: boolean }) {
    const { sample, duration } = SHIELD_HITS[this.nextShieldHit];
    this.nextShieldHit = (this.nextShieldHit + 1) % SHIELD_HITS.length;
    const buffer = this.buffers.get(sample);
    if (!this.ctx || !buffer) {
      this.impactThud(true);
      return;
    }
    const rate = (axe ? 0.85 : 1.01) - (heavy ? 0.025 : 0) + Math.random() * 0.07;
    const volume = 0.53 + (axe ? 0.1 : 0) + (heavy ? 0.09 : 0) + (parry ? 0.09 : 0);
    this.playClip(buffer, { offset: COMBAT_SAMPLES[sample].offset, duration, volume, rate });
  }

  shieldBreak() {
    const sample = this.nextShieldCrack;
    this.nextShieldCrack = sample === "shieldCrack1" ? "shieldCrack2" : "shieldCrack1";
    if (this.playCombatSample(sample, 0.86, 0.93 + Math.random() * 0.07)) return;
    this.impactThud(true);
  }

  pain(delay = 0) {
    const selected = this.nextPain;
    const alternate = selected === "pain1" ? "pain2" : "pain1";
    const rate = 0.95 + Math.random() * 0.1;
    const volume = 0.65 + Math.random() * 0.1;
    if (this.playCombatSample(selected, volume, rate, delay)) this.nextPain = alternate;
    else this.playCombatSample(alternate, volume, rate, delay);
  }

  /** Sankarin tai vihollisen isku osuu vartaloon. */
  strikeHit(weapon: WeaponId, kind: AttackKind, heavy = false) {
    this.hit(hitSound(weapon, kind), heavy);
  }

  hit(sound: HitSound, heavy = false) {
    const rate = (heavy ? 0.9 : 1) * (0.95 + Math.random() * 0.1);
    if (!this.playCombatSample(this.variant(HITS[sound]), heavy ? 0.95 : 0.75, rate)) this.impactThud(false);
  }

  /** Ase osuu puuhun, kiveen tai muuhun kiinteään esteeseen. */
  environmentHit(surface: ProjectileSurface) {
    const rate = 0.94 + Math.random() * 0.12;
    if (!this.playCombatSample(surface === "stone" ? "stoneStrike" : "woodChop", 0.65, rate)) this.impactThud(true);
  }

  /** Raskas isku on viritetty: varren tai otteen lyhyt narahdus. */
  chargeReady() {
    const creak = this.buffers.get("bowDraw");
    if (creak) this.playClip(creak, { offset: 0.75, duration: 0.2, volume: 0.6, rate: 1.25, fadeIn: 0.02, fadeOut: 0.08 });
  }

  /** Laulun pohjalla soiva bordun (perussävel ja kvintti, kantelemainen). */
  startDrone() {
    if (!this.ctx || this.drone) return;
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.5);
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 900;
    const oscs = [110, 165, 220.5].map((hz, i) => {
      const o = ctx.createOscillator();
      o.type = i === 0 ? "sawtooth" : "triangle";
      o.frequency.value = hz;
      o.connect(f);
      o.start();
      return o;
    });
    f.connect(gain).connect(this.channels.effects);
    this.drone = { gain, oscs };
  }

  stopDrone() {
    if (!this.ctx || !this.drone) return;
    const { gain, oscs } = this.drone;
    const t = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    oscs.forEach((o) => o.stop(t + 0.9));
    this.drone = null;
  }

  /** Kohtaamisen tahdissa soivat äänitteet: nimi → käynnissä oleva ääni. */
  private readonly followed = new Map<string, { source: AudioBufferSourceNode; gain: GainNode; startedAt: number }>();

  /**
   * Soittaa äänitettä pelin tilan tahdissa. Kutsutaan joka ruudulla: `elapsed` = kulunut aika (s), null = hiljaisuus.
   * Tauon jälkeen ääni jatkuu samasta kohdasta.
   */
  private follow(name: string, elapsed: number | null, volume: number) {
    const ctx = this.ctx, buffer = this.buffers.get(name);
    if (!ctx || !buffer) return;
    const now = ctx.currentTime;
    const playing = this.followed.get(name);
    if (playing) {
      // Äänikello seisoo ikkunan ollessa taustalla: tahti korjataan vasta, kun ääni taas kulkee.
      const drift = elapsed === null ? 0 : Math.abs(now - playing.startedAt - elapsed);
      if (elapsed !== null && (ctx.state !== "running" || drift < 0.5)) return;
      const { source, gain } = playing;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + 0.12);
      source.stop(now + 0.15);
      this.followed.delete(name);
    }
    if (elapsed === null || elapsed >= buffer.duration || ctx.state !== "running") return;
    this.followed.set(name, { ...this.playClip(buffer, { volume, rate: 1, offset: elapsed }), startedAt: now - elapsed });
  }

  /** Louhen suolaulun rummutus: äänite on laulun mittainen (18 s). */
  updateShamanDrum(elapsed: number | null) { this.follow("shamanDrum", elapsed, 0.7); }

  /** Louhen lausahdus ennen riimuvitjaa. */
  updateLouhiChant(chant: { variant: 0 | 1; elapsed: number } | null) {
    this.follow("louhiSpell1", chant?.variant === 0 ? chant.elapsed : null, 1);
    this.follow("louhiSpell2", chant?.variant === 1 ? chant.elapsed : null, 1);
  }

  /** Rummun isku, josta riimuvitja lähtee; syntetisoitu lyönti, jos äänite ei ole latautunut. */
  louhiDrumBeat(volume = 1) {
    const buffer = this.buffers.get("louhiDrumBeat");
    if (this.ctx && buffer) this.playClip(buffer, { volume: 0.9 * volume, rate: 1, offset: 0 });
    else this.drum(volume);
  }

  private songDrumEnd = 0;

  /** Rummun lyönti, kun riimu ilmestyy radalle. Edellisen vielä soidessa uutta lyöntiä ei aloiteta. */
  songDrumBeat() {
    const ctx = this.ctx;
    if (!ctx || ctx.currentTime < this.songDrumEnd) return;
    this.songDrumEnd = ctx.currentTime + SONG.drumLength;
    const buffer = this.buffers.get("songDrumBeat");
    // Äänitteen pitkä jälkikaiku häivytetään, jotta lyönti ehtii loppua ennen seuraavaa riimuparia.
    if (buffer) this.playClip(buffer, { ...COMBAT_SAMPLES.songDrumBeat, volume: 0.6, rate: 1, fadeOut: 0.35 });
    else this.drum(0.6);
  }

  private manaDrone: { gain: GainNode; oscs: OscillatorNode[] } | null = null;

  /** Louhen manan laulu: matala, hitaasti huojuva humina, joka voimistuu laulun edetessä (`level` 0..1). */
  setManaDrone(level: number) {
    if (!this.ctx) return;
    const ctx = this.ctx, now = ctx.currentTime;
    if (!this.manaDrone) {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 620;
      // Vähennetty kvintti ja lähes sama perussävel kahdesti: huojunta kuuluu myös pienistä kaiuttimista.
      const oscs = [73.4, 74.6, 103.8, 146.8].map((hz, i) => {
        const o = ctx.createOscillator();
        o.type = i < 2 ? "sawtooth" : "triangle";
        o.frequency.value = hz;
        o.connect(f);
        o.start();
        return o;
      });
      f.connect(gain).connect(this.channels.effects);
      this.manaDrone = { gain, oscs };
    }
    this.manaDrone.gain.gain.setTargetAtTime(0.07 + 0.13 * Math.min(1, Math.max(0, level)), now, 0.6);
  }

  stopManaDrone() {
    if (!this.ctx || !this.manaDrone) return;
    const { gain, oscs } = this.manaDrone, now = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0.0001, now, 0.35);
    oscs.forEach((o) => o.stop(now + 2));
    this.manaDrone = null;
  }

  /** Louhi hajoaa lumeksi: pitkä tuulenpuuska ja harvoja jäisiä helähdyksiä. */
  snowGust() {
    if (!this.ctx) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const n = this.noise(4.6);
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(420, now);
    f.frequency.exponentialRampToValueAtTime(1900, now + 2.4);
    f.frequency.exponentialRampToValueAtTime(600, now + 4.5);
    const gn = ctx.createGain();
    this.env(gn, 0.4, 1.3, 3.1);
    n.connect(f).connect(gn).connect(this.channels.effects);
    n.start(now);
    for (let i = 0; i < 9; i++) {
      const at = now + 0.6 + i * 0.33 + Math.random() * 0.2;
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = [1760, 2093, 2637, 3136][Math.floor(Math.random() * 4)];
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.035, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.7);
      o.connect(g).connect(this.channels.effects);
      o.start(at);
      o.stop(at + 0.75);
    }
  }

  /** Kanteleen näppäys: soi tahdissa. Sävel valitaan pentatonisesta asteikosta; alarata (0) soi oktaavia matalammalta. */
  pluck(step: number, good: boolean, lane: 0 | 1 = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const scale = [220, 247.5, 275, 330, 366.7, 440];
    const o = ctx.createOscillator();
    o.type = good ? "triangle" : "square";
    o.frequency.value = good ? scale[step % scale.length] * (lane === 1 ? 2 : 1) : 180;
    const g = ctx.createGain();
    this.env(g, good ? 0.35 : 0.12, 0.003, good ? 0.9 : 0.15);
    o.connect(g).connect(this.channels.effects);
    o.start();
    o.stop(ctx.currentTime + 1);
  }

  /** Vedon ääni voi hiipua ennen klipin loppua, jos veto päättyy kesken. */
  bowDraw(shooter: object, volume = 1) {
    const ctx = this.ctx;
    const buffer = this.buffers.get("bowDraw");
    if (!ctx || !buffer) return;
    this.stopBowDraw(shooter);
    const { source, gain } = this.playClip(buffer, {
      ...COMBAT_SAMPLES.bowDraw, volume, rate: 0.99 + Math.random() * 0.12, fadeIn: 0.035, fadeOut: 0.075,
    });
    const stop = () => {
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, 0.008);
      source.stop(now + 0.035);
    };
    this.bowDraws.set(shooter, stop);
    source.onended = () => {
      // Aiemman äänen häivytys voi valmistua uuden vedon jo alettua.
      if (this.bowDraws.get(shooter) === stop) this.bowDraws.delete(shooter);
    };
  }

  stopBowDraw(shooter: object) {
    this.bowDraws.get(shooter)?.();
    this.bowDraws.delete(shooter);
  }

  bowRelease(strength: number) {
    if (!this.ctx) return;
    const release = BOW_RELEASES[this.nextBowRelease];
    this.nextBowRelease = (this.nextBowRelease + 1) % BOW_RELEASES.length;
    const rate = 0.92 + strength * 0.09 + Math.random() * 0.08;
    if (this.playCombatSample(release.sample, release.volume * (0.65 + 0.35 * strength), rate)) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.setValueAtTime(140 + 60 * strength, now);
    o.frequency.exponentialRampToValueAtTime(70, now + 0.12);
    const g = ctx.createGain();
    this.env(g, 0.25 + 0.2 * strength, 0.002, 0.14);
    o.connect(g).connect(this.channels.effects);
    o.start();
    o.stop(now + 0.2);
    const n = this.noise(0.2);
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 2;
    f.frequency.setValueAtTime(2400, now);
    f.frequency.exponentialRampToValueAtTime(900, now + 0.18);
    const g2 = ctx.createGain();
    this.env(g2, 0.12 + 0.1 * strength, 0.01, 0.16);
    n.connect(f).connect(g2).connect(this.channels.effects);
    n.start();
  }

  arrowImpact(surface: ArrowSurface) {
    const { sample, rate, ...clip }: AudioClip & { sample: string } = ARROW_IMPACTS[surface];
    const buffer = this.buffers.get(sample);
    if (this.ctx && buffer) {
      this.playClip(buffer, { ...clip, rate: rate * (0.96 + Math.random() * 0.08), fadeOut: 0.022 });
    } else this.impactThud(surface !== "ground" && surface !== "body");
  }

  impactThud(hard: boolean) {
    if (!this.ctx) return;
    if (this.playCombatSample(this.variant(HITS.blunt), hard ? 0.75 : 0.5, hard ? 1.1 : 0.95)) return;
    const ctx = this.ctx;
    const n = this.noise(0.08);
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = hard ? 1600 : 500;
    const g = ctx.createGain();
    this.env(g, hard ? 0.35 : 0.22, 0.001, hard ? 0.07 : 0.1);
    n.connect(f).connect(g).connect(this.channels.effects);
    n.start();
  }

  mooseHit(distance: number) {
    const volume = 0.35 * ambientSoundLevel(distance, 85);
    if (volume > 0) this.playCombatSample("mooseHit", volume, 0.95 + Math.random() * 0.1, 0.05);
  }

  pigOink(distance: number, kind: "farm" | "wild" | "warning"): boolean {
    const buffer = this.buffers.get("pigOink");
    if (!this.ctx || !buffer) return false;
    const farm = kind === "farm";
    const warning = kind === "warning";
    const volume = warning ? 0.9 : (farm ? 0.23 : 0.70) * ambientSoundLevel(distance, farm ? 19 : 65);
    if (volume <= 0) return false;
    const rate = (farm ? 0.97 : 0.88) + Math.random() * 0.1;
    this.playClip(buffer, {
      channel: kind === "farm" ? "ambient" : "effects",
      ...PIG_OINKS[this.nextPigOink], volume, rate, fadeIn: 0.015, fadeOut: 0.035,
    });
    this.nextPigOink = (this.nextPigOink + 1) % PIG_OINKS.length;
    return true;
  }

  updateFarmPig(dt: number, listener: SoundPoint, rootingDistance: (point: SoundPoint) => number) {
    this.farmPigTimer -= dt;
    if (this.farmPigTimer > 0) return;
    this.farmPigTimer = this.pigOink(rootingDistance(listener), "farm") ? 5 + Math.random() * 7 : 1;
  }

  /** Villisian matala röhkäisy. strength 0..1 (varoitus on voimakkain). */
  boarGrunt(strength: number) {
    this.playCombatSample("boarGrunt", 0.4 + 0.45 * strength, 0.92 + Math.random() * 0.12);
  }

  /** Kyyn sihinä: korkea, ohut kohina, joka alkaa terävästi ja hiipuu. */
  viperHiss(strength: number, duration = 0.9) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const n = this.noise(duration);
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.setValueAtTime(5200, ctx.currentTime);
    f.frequency.linearRampToValueAtTime(3900, ctx.currentTime + duration);
    f.Q.value = 0.8;
    const g = ctx.createGain();
    this.env(g, 0.3 * strength, 0.04, duration);
    n.connect(f).connect(g).connect(this.channels.effects);
    n.start();
  }

  /** Karhun murina (strength 0..1, kesto s). Etäisyys hiljentää, ja voimakas murina on matalampi. */
  bearGrowl(strength: number, duration = 0.8, distance = 0) {
    const buffer = this.buffers.get(this.variant(BEAR_GROWLS));
    if (!this.ctx || !buffer) return;
    const near = Math.max(0.15, 1 - distance / 45);
    const rate = 1.08 - 0.12 * strength + Math.random() * 0.06;
    this.playClip(buffer, {
      offset: 0, duration: Math.min(duration * rate, buffer.duration), rate, volume: (0.35 + 0.55 * strength) * near,
      fadeIn: 0.03, fadeOut: Math.min(0.25, duration * 0.4),
    });
  }

  /** Osuman vingahdus: kaksi vuorottelevaa äänitettä. */
  boarSqueal(distance: number) {
    const level = ambientSoundLevel(distance, 75);
    if (level <= 0) return;
    const { sample, volume } = BOAR_HITS[this.nextBoarHit];
    this.nextBoarHit = (this.nextBoarHit + 1) % BOAR_HITS.length;
    this.playCombatSample(sample, volume * level, 0.95 + Math.random() * 0.1, 0.05);
  }

  /** Laulun tick, joka kertoo tahdin lähestyvän. */
  tick() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.frequency.value = 1800;
    const g = ctx.createGain();
    this.env(g, 0.05, 0.001, 0.04);
    o.connect(g).connect(this.channels.effects);
    o.start();
    o.stop(ctx.currentTime + 0.06);
  }

  /** Louhen noitarumpu: matala kalvon jysähdys (taajuus putoaa) ja nahan läimäys. volume 0..1 etäisyyden mukaan. */
  drum(volume = 1) {
    if (!this.ctx || volume <= 0.01) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(118, now);
    o.frequency.exponentialRampToValueAtTime(52, now + 0.32);
    const g = ctx.createGain();
    this.env(g, 0.85 * volume, 0.004, 0.55);
    o.connect(g).connect(this.channels.effects);
    o.start(now);
    o.stop(now + 0.62);
    const n = this.noise(0.12);
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 900;
    f.Q.value = 0.9;
    const gn = ctx.createGain();
    this.env(gn, 0.32 * volume, 0.002, 0.09);
    n.connect(f).connect(gn).connect(this.channels.effects);
    n.start(now);
  }

  /** Noitasäe osuu: kuiskaava suhahdus ja matala sointi. */
  verseHit(heal = false) {
    if (!this.ctx) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const n = this.noise(0.9);
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.setValueAtTime(heal ? 700 : 1400, now);
    f.frequency.exponentialRampToValueAtTime(heal ? 1500 : 380, now + 0.8);
    f.Q.value = 2.2;
    const g = ctx.createGain();
    this.env(g, 0.45, 0.03, 0.8);
    n.connect(f).connect(g).connect(this.channels.effects);
    n.start(now);
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.setValueAtTime(heal ? 220 : 147, now);
    const go = ctx.createGain();
    this.env(go, 0.16, 0.05, 0.9);
    o.connect(go).connect(this.channels.effects);
    o.start(now);
    o.stop(now + 1.0);
  }

  /** Pääleirin sotatorvi: soi portin hälytyksessä ja viimeisten soturien tullessa. */
  horn() {
    const buffer = this.buffers.get("warHorn");
    if (this.ctx && buffer) this.playClip(buffer, { volume: 0.95, rate: 1, offset: 0 });
  }

  /** Kouranen kutsuu tulta: voimistuva kohina ja rätinä varoituksen ajan. */
  fireKindle(duration: number) {
    if (!this.ctx) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const n = this.noise(duration + 0.2);
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 0.9;
    f.frequency.setValueAtTime(180, now);
    f.frequency.exponentialRampToValueAtTime(900, now + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.02, now);
    g.gain.exponentialRampToValueAtTime(0.5, now + duration);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.18);
    n.connect(f).connect(g).connect(this.channels.effects);
    n.start(now);
  }

  /** Tuli juoksee: lyhyt humahdus. */
  fireRush(volume = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const n = this.noise(1.3);
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(2600, now);
    f.frequency.exponentialRampToValueAtTime(240, now + 1.1);
    const g = ctx.createGain();
    this.env(g, 0.75 * volume, 0.05, 1.1);
    n.connect(f).connect(g).connect(this.channels.effects);
    n.start(now);
  }

  swamp() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const n = this.noise(1.2);
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(300, ctx.currentTime);
    f.frequency.linearRampToValueAtTime(80, ctx.currentTime + 1.2);
    const g = ctx.createGain();
    this.env(g, 0.7, 0.05, 1.1);
    n.connect(f).connect(g).connect(this.channels.effects);
    n.start();
  }
}
