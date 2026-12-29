// Äänimaiseman puhtaat säännöt (ei riippuvuuksia, joten testattavissa ilman selainta).

/** Etäisyys (m), jota lähempänä kuppikiveä linnut ovat täysin hiljaa. */
export const BIRDS_SILENT_WITHIN = 4;

/** Äänilähde hiipuu etäisyyden kasvaessa ja vaikenee kantaman rajalla. */
export function ambientSoundLevel(distance: number, range: number): number {
  const remaining = Math.max(0, 1 - distance / range);
  return remaining * remaining;
}

export const FOG_SOUNDS = ["fog1", "fog2"] as const;
/**
 * Mitatut tasot (RMS): kuusikon tuuli voimakkuudella 1,7 on noin -43 dB, sumuäänet tällä noin -49 dB.
 * Sumussa myös tuuli hiljenee puoleen, muuten se peittäisi sumuäänet.
 */
export const FOG_VOLUME = 1.5;
export function windVolume(mist: boolean): number {
  return mist ? 0.85 : 1.7;
}

/** Seuraava sumuääni: kumpi, millä nopeudella ja kuinka pitkä hiljaisuus (s) sen jälkeen. */
export function nextFogSound(random: () => number) {
  return {
    sound: FOG_SOUNDS[Math.floor(random() * FOG_SOUNDS.length)],
    rate: 0.94 + random() * 0.1,
    pause: 2 + random() * 8,
  };
}

/** Etäisyys (m), jonka päässä lintujen laulu on taas täydellä voimalla. */
export const BIRDS_FULL_BEYOND = 11;

/** Lintujen laulun taso 0..1 etäisyyden mukaan (smoothstep hiljaisesta täyteen). */
export function birdLevelAtDistance(distance: number): number {
  const t = Math.min(1, Math.max(0, (distance - BIRDS_SILENT_WITHIN) / (BIRDS_FULL_BEYOND - BIRDS_SILENT_WITHIN)));
  return t * t * (3 - 2 * t);
}
