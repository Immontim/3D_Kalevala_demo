// Voimistavan laulun opetus käräjäkivillä (3D): tietäjä kantaa pronssin opetuskivelle, laskee sen ja ojentaa kätensä
// kiven ylle. Laulun ajan kivi savuaa sinistä. Pelaajan osuuden (milloin laulu alkaa ja loppuu) ohjaa
// `engine/sageLesson.ts`; tietäjän liikkeet kulkevat hänen rutiininsa asemina.
import * as THREE from "three";
import type { BronzePiece } from "./bronzeRing";
import type { FolkActivity, FolkBody, Routine, Station } from "./folkRoutine";
import type { VillagerHandle } from "./folk";
import { RITE_BRONZE, SAGE_RITE, SAGE_SING, atCourtStones } from "./sageHomeLayout";

/** Käsien pitää olla kiven yllä näin kauan (s) ennen laulua. */
const RAISE_TIME = 1.1;
const ARC: Record<BronzePiece, number> = { ring: Math.PI * 1.9, half: Math.PI, quarter: Math.PI / 2 };
const RING = { radius: 0.05, tube: 0.0085 } as const;

type RitePhase = "none" | "carry" | "raise" | "song";

/** Opetuksen asemat tietäjän rutiiniin. Paino 0: niille mennään vain käskystä. */
export function riteStations(stoneTop: number): Station[] {
  const aim = { x: RITE_BRONZE.x, z: RITE_BRONZE.z, y: stoneTop };
  const face = { x: RITE_BRONZE.x, z: RITE_BRONZE.z };
  const at = (key: string, activity: FolkActivity, dwell: number, extra: Partial<Station>): Station =>
    ({ key, x: SAGE_RITE.x, z: SAGE_RITE.z, face, weight: 0, dwell: [dwell, dwell], activity, aim, ...extra });
  return [
    // Opastus: odottaa kivien keskellä, että pelaaja tulee perässä, ja jatkaa sitten omaa lauluaan.
    {
      key: "stones", x: SAGE_SING.x, z: SAGE_SING.z, face: { x: SAGE_SING.x + Math.sin(SAGE_SING.yaw), z: SAGE_SING.z + Math.cos(SAGE_SING.yaw) },
      weight: 0, dwell: [75, 90], activity: "idle", next: "sing",
    },
    // Kantaa pronssin kivelle ja kääntyy ensin kiveen päin (puolikierros kestää noin 1,5 s).
    at("bring", "idle", 1.6, { next: "lay" }),
    at("lay", "lay", 1.5, { onLeave: "layBronze", next: "bless" }),
    // Käsiä pidetään kiven yllä, kunnes laulu on laulettu (`finish`).
    at("bless", "bless", Number.MAX_VALUE, { onArrive: "bless" }),
  ];
}

export class SageRite {
  private phase: RitePhase = "none";
  private raised = 0;
  private bronze: THREE.Group | null = null;
  /** Palojen matka käsistä kiven pinnalle: lähtöpiste ja edistyminen 0..1. */
  private lowering: { from: THREE.Vector3; k: number } | null = null;
  /** Pronssin hehku ja haihtuminen laulun lopussa 1 → 0. */
  private fade = 0;
  private readonly metal = new THREE.MeshStandardMaterial({ color: 0xc08540, metalness: 0.75, roughness: 0.36, emissive: 0x2a56c0, emissiveIntensity: 0 });
  private readonly smoke: ReturnType<typeof blueSmoke>;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly routine: Routine,
    private readonly body: () => (FolkBody & VillagerHandle) | null,
    /** Kiven pinnan korkeus pisteessä. */
    private readonly surface: (x: number, z: number) => number,
    dot: THREE.Texture,
  ) {
    this.smoke = blueSmoke(dot);
    this.smoke.points.position.set(RITE_BRONZE.x, surface(RITE_BRONZE.x, RITE_BRONZE.z), RITE_BRONZE.z);
    scene.add(this.smoke.points);
  }

  /** Tietäjä vie pronssia, seisoo kätensä kiven yllä tai laulaa: häntä ei voi puhutella. */
  get busy() { return this.phase !== "none"; }
  /** Kädet ovat kiven yllä ja laulu voi alkaa. */
  get ready() { return this.phase === "raise" && this.raised >= RAISE_TIME; }

  /** Missä tietäjää puhutellaan (`Dialogue.place`); null = muualla kuin kivillä. */
  place(): string | null {
    const body = this.body();
    if (!body) return null;
    if (atCourtStones(body.x, body.z)) return "stones";
    const going = this.routine.phase.kind === "travel" || this.routine.phase.kind === "paused";
    return this.routine.key === "stones" && going ? "leading" : null;
  }

  /** Lähtee opastamaan pelaajaa kiville. */
  lead(): boolean {
    const body = this.body();
    return !!body && !this.busy && this.routine.send(body, "stones");
  }

  /** Ottaa pronssin käsiinsä ja lähtee opetuskivelle. */
  begin(pieces: readonly BronzePiece[]): boolean {
    const body = this.body();
    if (!body || this.busy || !this.routine.send(body, "bring")) return false;
    this.phase = "carry";
    this.raised = 0;
    this.dropBronze();
    this.fade = 0;
    this.metal.emissiveIntensity = 0;
    this.bronze = this.makeBronze(pieces);
    body.carry(this.bronze);
    return true;
  }

  /** Rutiinin tapahtumat (`VillagerDef.onEvent`). */
  event(name: string) {
    if (name === "layBronze") {
      this.body()?.carry(null);
      this.layOnStone();
    } else if (name === "bless" && this.phase === "carry") this.phase = "raise";
  }

  /** Harjoituslaulu alkoi: kivi alkaa savuta. */
  startSong() {
    if (this.phase !== "raise") return;
    this.phase = "song";
    this.smoke.flow = 1;
  }

  /** Laulu loppui tai keskeytyi: kädet laskeutuvat, pronssi haihtuu ja viimeinen savu nousee. */
  finish() {
    if (!this.busy) return;
    const body = this.body();
    body?.carry(null);
    if (this.phase === "song") this.fade = 1;
    else this.dropBronze();
    this.phase = "none";
    this.smoke.flow = 0;
    if (body) this.routine.settle(body, "sing");
  }

  /** Laulun jälkeinen keskustelu on suljettu: tietäjä saa palata omiin toimiinsa. */
  release() { this.routine.resume(); }

  update(dt: number) {
    if (this.phase === "raise") this.raised += dt;
    if (this.lowering && this.bronze) {
      const l = this.lowering;
      l.k = Math.min(1, l.k + dt / 0.3);
      this.bronze.position.set(RITE_BRONZE.x, this.surface(RITE_BRONZE.x, RITE_BRONZE.z), RITE_BRONZE.z).lerp(l.from, 1 - l.k * l.k);
      if (l.k === 1) this.lowering = null;
    }
    if (this.phase === "song") this.metal.emissiveIntensity = Math.min(0.9, this.metal.emissiveIntensity + dt * 0.5);
    if (this.fade > 0) {
      this.fade = Math.max(0, this.fade - dt / 0.8);
      this.bronze?.scale.setScalar(Math.max(0.001, this.fade));
      if (this.fade === 0) this.dropBronze();
    }
    this.smoke.update(dt);
  }

  debug() {
    return { phase: this.phase, ready: this.ready, place: this.place(), pieces: this.bronze?.children.length ?? 0, smoke: this.smoke.alive() };
  }

  private makeBronze(pieces: readonly BronzePiece[]): THREE.Group {
    const group = new THREE.Group();
    pieces.forEach((piece, i) => {
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(RING.radius, RING.tube, 8, 28, ARC[piece]), this.metal);
      mesh.castShadow = true;
      mesh.rotation.x = -Math.PI / 2;
      // Palat vierekkäin pienessä kehässä, kukin hieman eri asennossa.
      const a = (i / pieces.length) * Math.PI * 2 + 0.6, r = pieces.length > 1 ? 0.065 : 0;
      mesh.position.set(Math.sin(a) * r, RING.tube, Math.cos(a) * r);
      mesh.rotation.z = a * 1.7 + i * 0.9;
      group.add(mesh);
    });
    return group;
  }

  /** Jokainen pala asettuu kiven pintaan omalle korkeudelleen. */
  private layOnStone() {
    const group = this.bronze;
    if (!group) return;
    const top = this.surface(RITE_BRONZE.x, RITE_BRONZE.z);
    this.lowering = { from: group.position.clone(), k: 0 };
    group.quaternion.identity();
    this.scene.add(group);
    const e = 0.03;
    for (const mesh of group.children) {
      const x = RITE_BRONZE.x + mesh.position.x, z = RITE_BRONZE.z + mesh.position.z;
      const slopeX = (this.surface(x + e, z) - this.surface(x - e, z)) / (2 * e);
      const slopeZ = (this.surface(x, z + e) - this.surface(x, z - e)) / (2 * e);
      const normal = new THREE.Vector3(-slopeX, 1, -slopeZ).normalize();
      mesh.position.y = this.surface(x, z) - top + RING.tube;
      mesh.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal));
    }
  }

  private dropBronze() {
    this.lowering = null;
    if (!this.bronze) return;
    this.bronze.removeFromParent();
    for (const mesh of this.bronze.children) (mesh as THREE.Mesh).geometry.dispose();
    this.bronze = null;
  }
}

/**
 * Hidas sininen savu kestävyysmittarin sävyssä. `flow` 1 synnyttää uutta savua; 0 antaa ilmassa olevan haihtua.
 */
function blueSmoke(dot: THREE.Texture) {
  const count = 64, life = 4.2;
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 4);
  /** Ikä sekunteina; −1 = ei ilmassa. */
  const age = new Float32Array(count).fill(-1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(col, 4));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ map: dot, size: 0.6, transparent: true, depthWrite: false, vertexColors: true }));
  points.frustumCulled = false;
  points.visible = false;
  let due = 0, cursor = 0;
  const self = {
    points,
    flow: 0,
    alive: () => age.reduce((n, a) => n + (a >= 0 ? 1 : 0), 0),
    update(dt: number) {
      if (self.flow > 0) {
        for (due += dt * (count / life); due >= 1; due--) age[cursor++ % count] = 0;
      }
      let any = false;
      for (let i = 0; i < count; i++) {
        if (age[i] >= 0) age[i] += dt;
        if (age[i] > life) age[i] = -1;
        if (age[i] < 0) { col[i * 4 + 3] = 0; continue; }
        any = true;
        const l = age[i], k = l / life, seed = i * 2.4;
        const spread = 0.09 + 0.075 * l;
        pos[i * 3] = Math.sin(seed + l * 0.9) * spread + l * l * 0.012;
        pos[i * 3 + 1] = 0.02 + l * 0.46;
        pos[i * 3 + 2] = Math.cos(seed * 1.3 + l * 0.8) * spread;
        col.set([0.05 + 0.1 * k, 0.2 + 0.14 * k, 0.95, Math.sin(Math.PI * Math.sqrt(k)) * 0.95], i * 4);
      }
      points.visible = any;
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    },
  };
  return self;
}
