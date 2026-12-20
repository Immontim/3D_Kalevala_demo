// Yhden mallin animaatioleikkeiden vaihto ristihäivytyksellä. Invariantti: vain nykyinen leike on täydellä
// painolla, ja jokainen leike häivytetään pois sillä hetkellä, kun se lakkaa olemasta nykyinen. Saman leikkeen
// uudelleenaloitus (`restart`) ei saa unohtaa edellistä leikettä soimaan: niin kävi karhulle v10.01.00:ssa, kun
// makuuleike jäi täydelle painolle ja karhu taisteli puoliksi makuuasennossa.
import * as THREE from "three";

export interface ClipPlayer {
  actions: Map<string, THREE.AnimationAction>;
  /** Nykyisen leikkeen nimi ("" = ei mitään). */
  clip: string;
}

export interface PlayOptions {
  fade?: number;
  loop?: boolean;
  rate?: number;
  from?: number;
  /** Aloita leike alusta, vaikka se on jo nykyinen (osuma, uusi käpälälyönti). */
  restart?: boolean;
  /** Jatka edellisen silmukkaleikkeen vaiheesta (käynti → ravi): askel ei hyppää alkuun. */
  syncPhase?: boolean;
}

/** Vaihtaa nykyisen leikkeen. Palauttaa false, jos leikettä ei ole. */
export function playClip(p: ClipPlayer, name: string, opts: PlayOptions = {}): boolean {
  const { fade = 0.25, loop = true, rate = 1, from = 0, restart = false, syncPhase = false } = opts;
  const a = p.actions.get(name);
  if (!a) return false;
  a.timeScale = rate;
  if (p.clip === name && !restart) return true;
  const prev = p.clip === name ? null : p.actions.get(p.clip) ?? null;
  a.reset();
  a.time = from;
  if (syncPhase && prev && loop) {
    const pd = prev.getClip().duration, ad = a.getClip().duration;
    if (pd > 0) a.time = ((prev.time % pd) / pd) * ad;
  }
  a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
  a.clampWhenFinished = !loop;
  a.setEffectiveWeight(1);
  // Ristihäivytys vain toisesta leikkeestä: yksin sisään häivyttyvä leike sekoittuisi mallin lepoasentoon.
  if (fade > 0 && prev) a.fadeIn(fade);
  a.play();
  if (prev) { if (fade > 0) prev.fadeOut(fade); else prev.stop(); }
  p.clip = name;
  return true;
}

/** Testit ja savutestit: leikkeet, joilla on painoa nykyisen lisäksi. */
export function strayClipWeights(p: ClipPlayer): { name: string; weight: number }[] {
  const out: { name: string; weight: number }[] = [];
  for (const [name, a] of p.actions) {
    if (name === p.clip || !a.enabled || !a.isScheduled()) continue;
    const w = a.getEffectiveWeight();
    if (w > 0) out.push({ name, weight: +w.toFixed(3) });
  }
  return out;
}
