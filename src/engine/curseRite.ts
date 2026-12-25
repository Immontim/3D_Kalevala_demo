// Kirouksen poisto näkyviin: rannan tietäjä kopauttaa sauvallaan kolmesti maata, ja käräjäkivien tietäjä vie
// pronssin kivelle kuten laulun opetuksessa (`sageRite.ts`). Kirous on poistettu ja maksu otettu tallennuksesta jo
// ennen elettä, joten keskeytys tai sivun sulkeminen ei vie maksua hukkaan.
import type { BronzePiece } from "../bronzeRing";
import { setVillagerAction } from "../folk";
import { STAFF_TAP_TOTAL, staffTaps } from "../staffTap";
import { sageRite } from "../world";
import { faceRiteStone } from "./sageLesson";
import { sfx } from "./state";

/** Pieni tauko ennen ensimmäistä nostoa, jotta tietäjä ehtii kääntyä puhujaan (s). */
const TAP_DELAY = 0.5;
/** Kivi savuaa näin kauan, ja viimeinen savu saa vielä hetken ennen loppusanoja (s). */
const SMOKE = 3;
const AFTER = 1.2;
/** Jos tietäjä ei pääse kivelle (tie tukossa), rituaali päätetään tämän ajan jälkeen (s). */
const GIVE_UP = 25;

type Rite =
  | { kind: "staff"; npcId: string; clock: number; taps: number; done: () => void }
  | { kind: "stone"; phase: "carry" | "smoke" | "after"; clock: number; done: () => void };
let rite: Rite | null = null;

export function curseRiteBusy() { return rite !== null; }

/** Aloittaa eleen; `done` kutsutaan sen lopussa (heti, jos elettä ei voi näyttää). */
export function beginCurseRite(npcId: string, pieces: readonly BronzePiece[], done: () => void) {
  if (pieces.length) {
    if (!sageRite()?.begin(pieces)) { done(); return; }
    rite = { kind: "stone", phase: "carry", clock: 0, done };
  } else rite = { kind: "staff", npcId, clock: -TAP_DELAY, taps: 0, done };
}

/** `dt` on sama aika, jolla kyläläiset liikkuvat (0 tauolla). `watching` = pelaaja katsoo elettä paikallaan. */
export function updateCurseRite(dt: number, watching: boolean) {
  if (!rite || dt <= 0) return;
  const before = rite.clock;
  rite.clock += dt;
  if (rite.kind === "staff") {
    if (before < 0 && rite.clock >= 0) setVillagerAction(rite.npcId, "tap");
    const taps = staffTaps(rite.clock);
    if (taps > rite.taps) { rite.taps = taps; sfx.arrowImpact("ground"); }
    if (rite.clock < STAFF_TAP_TOTAL) return;
    setVillagerAction(rite.npcId, "idle");
    finish();
    return;
  }
  const stone = sageRite();
  if (watching) faceRiteStone(dt);
  if (rite.phase === "carry") {
    if (stone?.ready) { stone.startSong(); rite.phase = "smoke"; rite.clock = 0; }
    else if (rite.clock > GIVE_UP) { stone?.finish(); finish(); }
  } else if (rite.phase === "smoke") {
    if (rite.clock >= SMOKE) { stone?.finish(); rite.phase = "after"; rite.clock = 0; }
  } else if (rite.clock >= AFTER) finish();
}

function finish() {
  const { done } = rite!;
  rite = null;
  done();
}
