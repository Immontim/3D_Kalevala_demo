// Kohtaus kertoo moottorille, mitä kentällä tapahtuu: keitä sinne tuodaan, milloin, ja mitä
// seuraa, kun vastustaja kaatuu. Moottori itse ei tiedä aalloista mitään. Aaltotaistelu
// (skirmish.ts) on yksi kohtaus; rauhallinen kohtaus ilman vastustajia on toinen.
import type { FighterLook } from "../fighter";
import type { Actor } from "./actor";
import type { SongId, SongPattern } from "../songLogic";
import { t, type TextKey } from "../i18n";
import { $ } from "./dom";
import { showMsg } from "./hud";

export interface Encounter {
  /** Kohtaus alkaa tai aloitetaan alusta: oma tila nollataan ja ensimmäiset vastustajat tuodaan. */
  start(): void;
  /** Kohtaamisen aikana tulevien taistelijoiden ulkonäöt: mallit valmistellaan latausruudun aikana (sceneLoading.ts). */
  cast?(): readonly FighterLook[];
  /** Kutsutaan joka pelin askeleella (ei tauolla eikä laulun valinnassa). */
  update(dt: number, realDt?: number): void;
  /** Vastustaja kaatui. Se on jo poistettu elävien listalta (g.enemies). */
  onEnemyDown(e: Actor): void;
  /** Sankari ei ole koskenut taisteluun: kaato ei ole hänen (pelastuskohtaus, jota hän vain katsoo). */
  bystander?: boolean;
  /** Aalto tai loppukohtaus odottaa pelaajan ratkaisua ennen etenemistä. */
  waitForMercy?: boolean;
  /** Liittolainen (g.ally) kaatui. */
  onAllyDown?(a: Actor): void;
  /** Louhen suolaulun kulunut aika (s): rummutus soi sen tahdissa. null = ei laulua. */
  bogSongElapsed?(): number | null;
  /** Louhen lausahdus ennen riimuvitjaa: kumpi äänite ja sen kulunut aika (s). null = ei lausahdusta. */
  chantElapsed?(): { variant: 0 | 1; elapsed: number } | null;
  /** Laulun riimut tässä kohtaamisessa: omat, Louhen ja bonusriimut. Ilman tätä kahdeksan omaa. */
  songPattern?(songId: SongId): SongPattern;
  /** Kuulija, jolle laulu menee matkasta riippumatta (kaksinlaulu Louhen kanssa); null = tavallinen haku. */
  songListener?(songId: SongId): string | null;
  /** Laulua ei voi juuri nyt valita, vaikka se on opittu. */
  songBlocked?(songId: SongId): boolean;
  /** Laulun elinkaarikoukut paikallisille kohtaamisreaktioille. */
  onPlayerSongStart?(songId: SongId, listenerId: string | null): void;
  /** True tarkoittaa, että kohtaaminen katkaisi laulun tämän riimun jälkeen. */
  onPlayerSongBeat?(songId: SongId, beat: number): boolean;
  /** Laulu päättyi loppuun laulettuna tai iskuun. Kutsutaan viimeisenä, sääntöjen ja viestien jälkeen. */
  onPlayerSongEnd?(songId: SongId, success: boolean): void;
  /** Kutsutaan sen jälkeen, kun kohtaamisen pyytämä laulunkatkaisu on sulkenut laulu-UI:n. */
  afterPlayerSongInterrupted?(): void;
  /** Vahingoittumaton kohtauskohde voi kuluttaa pelaajan iskun. */
  onPlayerStrike?(attacker: Actor, combatTarget: Actor | null): boolean;
  /** Palaako sankarin nuoli ilmassa tässä kohdassa. `from` = ampumapaikka. */
  burnsArrow?(from: { x: number; z: number }, at: { x: number; y: number; z: number }): boolean;
  /** Laulun opetus päättyi; kutsutaan ennen kuin tulos kirjataan ja opettajan dialogi avautuu. */
  onLessonEnd?(songId: SongId): void;
  /** Maailmasääntö poisti paikallisen hahmon kesken kohtaamisen. */
  onNpcRemoved?(npcId: string): void;
  /** Rauhallinen kohtaus: niin kauan kuin kentällä ei ole vastustajia, sankarin ase on huotrassa. */
  peaceful?: boolean;
  /** Kaatuneet jäävät maahan koko kohtauksen ajaksi (muuten ne poistuvat WAVES.corpseTime-ajan jälkeen). */
  keepCorpses?: boolean;
  /** Kilpi ei palaudu kohtauksen aikana, vaikka kentällä ei olisi vastustajia (aaltojen välit). Lähtiessä palautuu. */
  noShieldRest?: boolean;
  /** Sankari kaatui: kohtauksen omat seuraukset ennen häviötä (`defeat.ts`). Voi antaa kaatumiselle oman viestin. */
  onPlayerDeath?(): { title: TextKey; sub: TextKey } | null;
}

/** Rauhallinen kohtaus: kentällä ei ole vastustajia, sankari voi liikkua vapaasti. */
export const peace: Encounter = {
  peaceful: true,
  start() { $("wave").textContent = ""; },   // edellisen kohtauksen aaltonumero pois näkyvistä
  update() {},
  onEnemyDown() {},
};

/** Vierailu rauhallisella pihalla: kuin peace, mutta kertoo alussa, missä ollaan. Paikan voi
 *  muuttaa vihamieliseksi vaihtamalla kohtauksen (startEncounter) tai tuomalla yksittäisen
 *  vastustajan (addEnemy); vastustajan mittarit tulevat näkyviin itsestään. */
export function makeVisit(title: TextKey, sub: TextKey): Encounter {
  return {
    peaceful: true,
    start() { peace.start(); showMsg(t(title), t(sub), 3); },
    update() {},
    onEnemyDown() {},
  };
}
export const visit: Encounter = makeVisit("yard.title", "yard.sub");
/** Vierailu järven rannalla: sama rauhallinen kohtaus, oma otsikko. */
export const lakesideVisit: Encounter = makeVisit("lakeside.title", "lakeside.sub");
/** Sama ranta tuhon jälkeen. */
export const lakeruinVisit: Encounter = makeVisit("lakeruin.title", "lakeruin.sub");
/** Kalmisto järven rannalla: kuppikivi, röykkiöt ja Louhi. */
export const cairnfieldVisit: Encounter = makeVisit("cairnfield.title", "cairnfield.sub");
/** Sepän aidattu pihapiiri ja avopaja. */
export const smithyVisit: Encounter = makeVisit("smithy.title", "smithy.sub");
/** Erämaa: laaja metsä (200 x 200 m), josta poistutaan polunsuista. */
export const wildsVisit: Encounter = makeVisit("wilds.title", "wilds.sub");
export const eskerVisit: Encounter = makeVisit("esker.title", "esker.sub");
/** Rotkolaakso: kallion lipan alla nukkuva karhu (engine/bear.ts) ja sen vartioima kätkö. */
export const rotkoVisit: Encounter = makeVisit("rotko.title", "rotko.sub");
export const marketVisit: Encounter = makeVisit("market.title", "market.sub");
/** Koivuranta: kolmas talo järven rannalla. */
export const lakeFarmVisit: Encounter = makeVisit("lakefarm.title", "lakefarm.sub");
/** Muorin asumus metsässä kotirannan lähellä. */
export const muoriVisit: Encounter = makeVisit("muori.title", "muori.sub");
