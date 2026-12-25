// Vierailu metsän tietäjän luona ja voimistavan laulun opetus: pronssi viedään ensin kivelle (`sageRite.ts`), ja
// rytmipeli alkaa vasta, kun tietäjän kädet ovat kiven yllä ja pelaaja on lähellä.
import { wrapAngle } from "../npcTurn";
import { piecesByCount } from "../bronzeRing";
import { t } from "../i18n";
import { RITE_STONE } from "../sageHomeLayout";
import type { SongId } from "../songLogic";
import { ARENA, sageRite } from "../world";
import { counterValue } from "../world/state";
import { dialogueOpen } from "./dialogue";
import { makeVisit, type Encounter } from "./encounter";
import { showMsg } from "./hud";
import { songState, startLesson, type SongLesson } from "./song";
import { aim, g } from "./state";
import { campaignStore, worldRuntime } from "./store";

/** Pelaajan pitää olla näin lähellä kiveä (m), jotta laulu alkaa. */
const LESSON_RANGE = 6;

let pending: { songId: SongId; lesson: SongLesson } | null = null;
let waitTold = false;

/** Aloittaa opetuksen: käräjäkivillä ensin pronssin vienti, muualla harjoituslaulu heti. */
export function beginLesson(songId: SongId, lesson: SongLesson) {
  const rite = songId === "strength" ? sageRite() : null;
  const pieces = piecesByCount(counterValue(campaignStore().get().engine, "sagehome.bronzePieces"));
  if (!rite) { startLesson(songId, lesson); return; }
  // Jos tie kivelle on tukossa, pronssi säilyy tietäjällä ja häneltä voi pyytää laulua uudestaan.
  if (!rite.begin(pieces)) return;
  pending = { songId, lesson };
  waitTold = false;
}

/** Kääntää sankarin ja kameran pehmeästi opetuskiveen. */
export function faceRiteStone(realDt: number) {
  const yaw = Math.atan2(RITE_STONE.x - g.player.pos.x, RITE_STONE.z - g.player.pos.z), k = 1 - Math.exp(-4 * realDt);
  aim.yaw += wrapAngle(yaw - aim.yaw) * k;
  g.player.yaw += wrapAngle(yaw - g.player.yaw) * k;
}

const visit = makeVisit("sagehome.title", "sagehome.sub");

export const sageHomeVisit: Encounter = {
  ...visit,
  start() {
    pending = null;
    sageRite()?.finish();
    visit.start();
  },
  update(_dt, realDt = 0) {
    const rite = sageRite();
    const toStone = { x: RITE_STONE.x - g.player.pos.x, z: RITE_STONE.z - g.player.pos.z };
    if (songState?.lesson && rite?.busy) {
      faceRiteStone(realDt);   // laulun alussa katse kääntyy savuavaan kiveen
      return;
    }
    // Tietäjä jää kivelle, kunnes loppusanat on luettu. Ehto tarvitaan, koska laulun viimeinen askel avaa
    // dialogin ennen kuin kohtaus päivittyy samassa ruudussa.
    if (dialogueOpen) return;
    rite?.release();
    if (!pending || !rite?.ready) return;
    if (Math.hypot(toStone.x, toStone.z) > LESSON_RANGE) {
      if (!waitTold) showMsg(t("sagehome.riteWaits"), t("sagehome.riteWaitsSub"), 3);
      waitTold = true;
      return;
    }
    const { songId, lesson } = pending;
    pending = null;
    // Tästä eteenpäin pronssi on käytetty, vaikka laulu jäisi kesken.
    worldRuntime().post({ type: "song.lessonStarted", songId, sceneId: ARENA });
    rite.startSong();
    startLesson(songId, lesson);
  },
  onLessonEnd() { sageRite()?.finish(); },
};
