// Jännityksen moottoriosa: kytkee puhtaan laskennan (src/tension.ts) hahmon kestävyyteen, tähtäykseen ja
// jännitysmittariin. Jousi käyttää tätä ensin; heittokeihäs tai kivi saa oman TensionHoldin omalla
// TensionSpecillään, ja mittari, kestävyys ja tärinä toimivat samoin ilman uutta koodia.
import { type TensionSpec, type TensionState, aimWander, handShake, startTension, stepTension, tensionColor, tremorAmount } from "../tension";
import type { Actor } from "./actor";
import { $ } from "./dom";
import { aim } from "./state";

/** Kesken oleva jännitys; mittari näyttää sen. Vain yksi kerrallaan (yksi pelaaja, yksi käsi). */
let current: TensionHold | null = null;
/** Viimeksi näytetty taso: mittari häipyy tällä täytöllä, kun jännitys päättyy. */
let lastLevel = 0;
/** Kestävyys loppui: mittari välähtää punaisena tämän ajan (ms, performance.now). */
let spentUntil = 0;
const SPENT_FLASH_MS = 700;

export class TensionHold {
  private state: TensionState | null = null;
  /** Tähtäykseen viimeksi lisätty vaellus: seuraava ruutu lisää vain muutoksen, joten hiiri toimii yhä. */
  private wander = { yaw: 0, pitch: 0 };
  private actor: Actor | null = null;

  constructor(readonly spec: TensionSpec) {}

  get active() { return this.state !== null; }
  /** 0..1 */
  get level() { return this.state?.level ?? 0; }
  /** 0..1: käden tärinä (alkaa, kun täyttä on pidetty `tremorAfter` sekuntia). */
  get tremor() { return this.state ? tremorAmount(this.state, this.spec) : 0; }

  /** Jännitys alkaa: kestävyys ei palaudu, kunnes se päättyy. */
  begin(actor: Actor) {
    if (current && current !== this) current.end();
    this.state = startTension();
    this.actor = actor;
    this.wander = { yaw: 0, pitch: 0 };
    actor.exerting = true;
    current = this;
  }

  /**
   * Nappi pysyy pohjassa: jännitys kasvaa ja kuluttaa kestävyyttä, täyttä pidettäessä tähtäys vaeltaa.
   * Palauttaa true, jos kestävyys loppui: jännitys on silloin jo päättynyt (ei laukausta).
   */
  hold(dt: number): boolean {
    const a = this.actor;
    if (!this.state || !a) return false;
    const r = stepTension(this.state, this.spec, a.stamina, dt);
    this.state = r.state;
    a.stamina = r.stamina;
    lastLevel = r.state.level;
    const w = aimWander(r.state.time, tremorAmount(r.state, this.spec), this.spec);
    aim.yaw += w.yaw - this.wander.yaw;
    aim.pitch += w.pitch - this.wander.pitch;
    this.wander = w;
    if (r.spent) {
      spentUntil = performance.now() + SPENT_FLASH_MS;
      this.end();
      return true;
    }
    return false;
  }

  /**
   * Käsien nopea värinä (radiaaneina) asentoon lisättäväksi; ei vaikuta tähtäykseen eikä osumaan.
   * Hidas vaellus on jo tähtäyksessä, joten kädet ja kamera seuraavat sitä itsestään.
   */
  shake(): number {
    return this.state ? handShake(this.state.time, tremorAmount(this.state, this.spec), this.spec) : 0;
  }

  /** Laukaus, heitto tai keskeytys. Jo kertynyt vaellus jää tähtäykseen (ei nykäisyä laukaisuhetkellä). */
  end() {
    if (this.actor) this.actor.exerting = false;
    this.state = null;
    this.actor = null;
    if (current === this) current = null;
  }
}

/**
 * Jännitysmittari (`#meterTension`): täyttyy keskeltä molempiin laitoihin, väri tummuu täyttyessä.
 * Näkyy jännitettäessä ja häipyy sen jälkeen; mittareita järjestettäessä (tauko) se näkyy tyhjänä,
 * jotta sen voi raahata paikalleen.
 */
export function updateTensionMeter(arranging: boolean) {
  const el = $("meterTension");
  const fill = $("tensionFill");
  const level = current ? current.level : lastLevel;
  const spent = performance.now() < spentUntil;
  el.classList.toggle("on", !!current || spent || arranging);
  el.classList.toggle("full", !!current && level >= 1);
  el.classList.toggle("spent", spent);
  el.classList.toggle("strain", !!current && current.tremor > 0);
  const shown = arranging && !current && !spent ? 0 : level;
  fill.style.width = `${shown * 100}%`;
  fill.style.background = tensionColor(shown);
}
