// Kyläläisten päivärutiini: asemat, joiden välillä hahmo kulkee, ja mitä se kullakin tekee.
// Puhdas moduuli (ei Three.js:ää): `folk.ts` toteuttaa `FolkBody`-rajapinnan, ja `world.ts` kertoo
// asemat kohtauksen mukaan (emäntä, urho, seppä, pikkusälli).
//
// Puhuttelu keskeyttää rutiinin: kävely pysähtyy ja hahmo kääntyy puhujaan (`npcTurn.ts`). Jos asemalla
// on `talk`, hahmo kävelee ensin sinne (seppä myyntipöydän ääreen) ja tekee siellä puhe-eleensä.
// Kun pelaaja on lähtenyt (`engaged` päättyy), rutiini jatkuu siitä, mihin se jäi.

import type { Point } from "./navGrid";

/** Mitä hahmo tekee asemalla. Liikkeet toteuttaa `folk.ts`. */
export type FolkActivity =
  | "idle" | "hammer" | "bellows" | "quench"
  /** Halonhakkuu kirveellä pölkyllä (urho). */
  | "chop"
  /** Toinen käsi näyttää kohti `aim`-pistettä (seppä näyttää tavaroita). */
  | "present"
  /** Kumartuu ja silittää alhaalla olevaa (pikkusälli ja koira). */
  | "pet"
  /** Kumartuu ottamaan tai laskemaan jotain. */
  | "bend"
  /** Laulaa seisten kädet lanteilla (tietäjä käräjäkivillä). */
  | "singHips"
  /** Laskee kantamansa `aim`-pisteeseen molemmin käsin. */
  | "lay"
  /** Seisoo molemmat kädet ojennettuina `aim`-pisteen ylle, kämmenet alaspäin (tietäjä ja opetuskivi). */
  | "bless"
  /** Istuu soittamassa, tai istuu soitin sylissä kuunnellen puhujaa (`folkSeat.ts`). */
  | "play" | "listen";

export interface Station extends Point {
  key: string;
  /** Kohta, jota kohti hahmo kääntyy perillä; null = säilyttää kulkusuunnan. */
  face: Point | null;
  /** Arvontapaino, kun seuraavaa asemaa ei ole määrätty. 0 = vain `next`-ketjussa. */
  weight: number;
  /** Viipymä (s). */
  dwell: readonly [number, number];
  activity: FolkActivity;
  /** Tavoitepiste `present`- ja `pet`-eleelle (maailman koordinaatit, y = korkeus). */
  aim?: Point & { y: number };
  /** Mitä hahmo tekee asemallaan puhuteltuna; oletus `idle`. Istuva soittaja jää istumaan (`listen`). */
  hold?: FolkActivity;
  /** Pakollinen seuraava asema (esim. ota → vie → palaa). */
  next?: string;
  /** Juoksee tälle asemalle. */
  run?: boolean;
  /** Tapahtuma, kun hahmo saapuu asemalle (esim. "takeAxe"). */
  onArrive?: string;
  /** Tapahtuma, kun viipymä päättyy ja hahmo lähtee (esim. "dropAxe", "take", "drop"). */
  onLeave?: string;
  /**
   * Asema liikkuu (koira, jota lapsi menee silittämään): `x`, `z`, `face` ja `aim` ovat gettereitä, ja
   * matkalla reitti päivitetään, kun asema siirtyy. Jos perille ei päästä, hahmo luovuttaa hetkeksi.
   */
  live?: boolean;
}

export interface FolkBody {
  readonly x: number;
  readonly z: number;
  /** Onko reitti kesken. */
  readonly moving: boolean;
  /** Onko hahmo puhuteltuna (pelaaja ei ole vielä lähtenyt). */
  readonly engaged: boolean;
  /** Työ on kesken kohdassa, josta ei voi lähteä (kirves ilmassa): viipymä jatkuu sen loppuun. */
  readonly busy?: boolean;
  /** Aloittaa kävelyn; false, jos reittiä ei löydy. */
  goTo(x: number, z: number, run: boolean): boolean;
  halt(): void;
  /** Kääntyy kohti pistettä (myös pienen kulman). */
  face(x: number, z: number): void;
  act(activity: FolkActivity, aim?: Point & { y: number }): void;
  event(name: string): void;
  /** Päättää puhuttelun heti, vaikka pelaaja seisoo yhä vieressä. */
  release(): void;
}

export interface TalkPlan {
  /** Asema, jolle puhuteltu kävelee ennen puhe-elettä. */
  station: string;
  activity: FolkActivity;
  aim?: Point & { y: number };
}

type Phase =
  | { kind: "dwell"; left: number }
  /** `to` = paikka, johon reitti on laskettu (liikkuva asema), `retry` = seuraavan tarkistuksen viive. */
  | { kind: "travel"; to?: Point; retry?: number; tries?: number }
  | { kind: "paused" }
  /** Pysyy paikallaan pelaajan etäisyydestä riippumatta, kunnes `resume` päästää jatkamaan. */
  | { kind: "parked" }
  /** Puhuteltu kesken viipymän: työ keskeytyy ja jatkuu, kun pelaaja lähtee. */
  | { kind: "held"; left: number }
  | { kind: "talkTravel" }
  | { kind: "talk" };

export class Routine {
  station: Station;
  phase: Phase;
  private speaker: Point = { x: 0, z: 0 };
  private readonly byKey = new Map<string, Station>();

  constructor(
    readonly stations: readonly Station[],
    start: string,
    private readonly rng: () => number = Math.random,
    readonly talk: TalkPlan | null = null,
  ) {
    for (const s of stations) this.byKey.set(s.key, s);
    this.station = this.byKey.get(start) ?? stations[0];
    // Alkuviipymä arvotaan koko välistä, jotta kaikki eivät lähde liikkeelle samaan aikaan.
    this.phase = { kind: "dwell", left: this.rng() * this.station.dwell[1] };
  }

  /** Aloittaa: hahmo on jo aloitusasemalla. */
  begin(body: FolkBody) {
    const s = this.station;
    if (s.face) body.face(s.face.x, s.face.z);
    body.act(s.activity, s.aim);
    if (s.onArrive) body.event(s.onArrive);
  }

  get key() { return this.station.key; }

  /**
   * Käskee asemalle heti, myös kesken puhuttelun. Palauttaa false, jos asemaa tai reittiä ei ole; silloin
   * mikään ei muutu.
   */
  send(body: FolkBody, key: string): boolean {
    const to = this.byKey.get(key);
    if (!to) return false;
    const near = Math.hypot(to.x - body.x, to.z - body.z) < 0.05;
    if (!near && !body.goTo(to.x, to.z, !!to.run)) return false;
    body.release();
    body.act("idle");
    this.station = to;
    if (near) this.arrive(body);
    else this.phase = { kind: "travel", to: { x: to.x, z: to.z } };
    return true;
  }

  /** Lopettaa työn siihen paikkaan ja odottaa `resume`a. Sen jälkeen hahmo lähtee asemalle `key`, kun häntä ei puhutella. */
  settle(body: FolkBody, key: string) {
    body.halt();
    body.act("idle");
    this.station = this.byKey.get(key) ?? this.station;
    this.phase = { kind: "parked" };
  }

  /** Päästää `settle`llä pysäytetyn hahmon jatkamaan. Muissa vaiheissa ei vaikuta. */
  resume() {
    if (this.phase.kind === "parked") this.phase = { kind: "paused" };
  }

  private pickNext(): Station {
    if (this.station.next) return this.byKey.get(this.station.next) ?? this.station;
    const pool = this.stations.filter((s) => s.weight > 0 && s.key !== this.station.key);
    if (!pool.length) return this.station;
    let r = this.rng() * pool.reduce((sum, s) => sum + s.weight, 0);
    for (const s of pool) { r -= s.weight; if (r < 0) return s; }
    return pool[pool.length - 1];
  }

  private travel(body: FolkBody, to: Station) {
    const from = this.station;
    body.act("idle");
    const near = Math.hypot(to.x - body.x, to.z - body.z) < 0.05;
    if (near || body.goTo(to.x, to.z, !!to.run)) {
      this.station = to;
      if (near) this.arrive(body);
      else this.phase = { kind: "travel", to: { x: to.x, z: to.z }, retry: 0.4, tries: 0 };
      return;
    }
    // Ei reittiä (joku tai jokin tukkii): jäädään nykyiselle asemalle hetkeksi ja yritetään myöhemmin.
    // Työtä ei aloiteta väärässä paikassa.
    this.station = from;
    this.phase = { kind: "dwell", left: 3 + this.rng() * 3 };
  }

  private arrive(body: FolkBody) {
    const s = this.station;
    if (s.face) body.face(s.face.x, s.face.z);
    body.act(s.activity, s.aim);
    if (s.onArrive) body.event(s.onArrive);
    this.phase = { kind: "dwell", left: s.dwell[0] + this.rng() * (s.dwell[1] - s.dwell[0]) };
  }

  /**
   * Puhuttelu kohdasta (x, z). Palauttaa true, jos rutiini hoitaa kääntymisen itse (kävelee ensin
   * puheasemalle); false, jolloin hahmo kääntyy puhujaan paikallaan.
   */
  onTalk(body: FolkBody, x: number, z: number): boolean {
    this.speaker = { x, z };
    const leaving = this.phase.kind === "dwell" ? this.station.onLeave : undefined;
    const talkStation = this.talk ? this.byKey.get(this.talk.station) : undefined;
    if (talkStation && this.phase.kind !== "talk" && this.phase.kind !== "talkTravel") {
      if (leaving) body.event(leaving);
      body.act("idle");
      if (body.goTo(talkStation.x, talkStation.z, false)) { this.phase = { kind: "talkTravel" }; return true; }
      this.startTalk(body);
      return true;
    }
    if (this.phase.kind === "talk") { body.face(x, z); return true; }
    if (this.phase.kind === "dwell") {
      body.act(this.station.hold ?? "idle");
      this.phase = { kind: "held", left: this.phase.left };
      return false;
    }
    if (this.phase.kind === "travel" || this.phase.kind === "talkTravel") {
      body.halt();
      this.phase = { kind: "paused" };
    }
    return false;
  }

  private startTalk(body: FolkBody) {
    body.face(this.speaker.x, this.speaker.z);
    body.act(this.talk!.activity, this.talk!.aim);
    this.phase = { kind: "talk" };
  }

  update(dt: number, body: FolkBody) {
    const p = this.phase;
    switch (p.kind) {
      case "held":
        if (body.engaged) return;
        if (this.station.face) body.face(this.station.face.x, this.station.face.z);
        body.act(this.station.activity, this.station.aim);
        this.phase = { kind: "dwell", left: p.left };
        return;
      case "dwell":
        p.left -= dt;
        if (p.left > 0 || body.busy) return;
        if (this.station.onLeave) body.event(this.station.onLeave);
        this.travel(body, this.pickNext());
        return;
      case "travel": {
        const s = this.station;
        if (s.live) {
          const goal = { x: s.x, z: s.z };
          const off = p.to ? Math.hypot(goal.x - p.to.x, goal.z - p.to.z) : 0;
          p.retry = (p.retry ?? 0) - dt;
          if (off > 0.3 && (p.retry <= 0 || !body.moving)) {
            p.retry = 0.4;
            // Liikkuva kohde karkasi: uusi reitti; jos sitä ei löydy muutamaan kertaan, luovutetaan hetkeksi.
            if (body.goTo(goal.x, goal.z, !!s.run)) { p.to = goal; p.tries = 0; return; }
            p.tries = (p.tries ?? 0) + 1;
            if (p.tries > 4 || !body.moving) { body.halt(); this.phase = { kind: "dwell", left: 3 + this.rng() * 3 }; return; }
          }
        }
        if (!body.moving) this.arrive(body);
        return;
      }
      case "paused":
        if (body.engaged) return;
        // Pelaaja lähti: jatketaan kesken jäänyttä matkaa.
        if (Math.hypot(this.station.x - body.x, this.station.z - body.z) < 0.05) this.arrive(body);
        else if (body.goTo(this.station.x, this.station.z, !!this.station.run)) this.phase = { kind: "travel", to: { x: this.station.x, z: this.station.z } };
        else this.phase = { kind: "dwell", left: 3 + this.rng() * 3 };     // tie tukossa: yritetään hetken päästä
        return;
      case "talkTravel":
        if (!body.moving) this.startTalk(body);
        return;
      case "talk":
        if (body.engaged) return;
        // Puhe päättyi: palataan sille asemalle, jolta lähdettiin (seppä takaisin alasimelle).
        this.travel(body, this.station);
        return;
    }
  }
}
