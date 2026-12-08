// Istuva kyläläinen: yhdistää GLB:n istuvat leikkeet koodilla tehtyyn seisomiseen ja kävelyyn (folk.ts) ja siirtää
// soittimen penkiltä syliin. Leikkeet ajetaan näkymättömällä kaksoisluurangolla, jonka asento luetaan joka
// ruudulla: AnimationMixer ei kirjoita luuta uudelleen, jos leikkeen arvo ei muutu, joten samaan luurankoon
// ajettuna koodin ja leikkeen asennot jäisivät toistensa päälle.
import * as THREE from "three";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { setWorldQuaternion, solveTwoBone } from "./boneIk";
import { SEAT_TOTAL, ramp, seatPhase, stepSeat } from "./seatMotion";

export interface SeatDef {
  /** Istuimen keskilinja on näin paljon seisovan juuren takana (m). */
  back: number;
  /** Leikkeiden nimet: kädet reisillä, kädet soittimella levossa ja soitto. */
  clips: { rest: string; listen: string; play: string };
  /** Soittimen solmu, sen kiinnityspiste sylissä ja lepopaikka maailmassa. */
  prop: { node: string; mount: string; rest: { x: number; y: number; z: number; yaw: number } };
}

type Side = "L" | "R";
const SIDES = ["L", "R"] as const;
const UP = new THREE.Vector3(0, 1, 0);
const q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const v = new THREE.Vector3(), v2 = new THREE.Vector3();

interface Pair { bone: THREE.Object3D; ghost: THREE.Object3D; standing: THREE.Quaternion }
interface Limb { a: THREE.Object3D; b: THREE.Object3D; end: THREE.Object3D; l1: number; l2: number }

export class SeatPose {
  /** Kello: 0 = seisoo, SEAT_TOTAL = istuu soitin sylissä. */
  t = 0;
  private readonly ghost: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions: Record<"rest" | "listen" | "play", THREE.AnimationAction>;
  private readonly pairs: Pair[] = [];
  private readonly by = new Map<string, Pair>();
  private readonly hips: THREE.Object3D;
  private readonly hipsStand: THREE.Vector3;
  private readonly arms: Record<Side, Limb>;
  private readonly legs: Record<Side, Limb>;
  /** Nilkat ja jalkaterän kierto juuren kehyksessä: seisoen ja istuen. */
  private readonly ankles = {} as Record<Side, { stand: THREE.Vector3; sit: THREE.Vector3; standQ: THREE.Quaternion; sitQ: THREE.Quaternion }>;
  /** Käden paikka ja kierto soittimen kehyksessä, kun kädet lepäävät kielillä. */
  private readonly grips = {} as Record<Side, { p: THREE.Vector3; q: THREE.Quaternion }>;
  private readonly mount: THREE.Object3D;
  private readonly morphs: THREE.Mesh[] = [];
  private playing = 1;
  private posed = false;

  /**
   * `rig` on hahmon oma luuranko juuren alla (juuri origossa kääntämättä, lepoasennossa), `source` lataus,
   * josta tehdään kaksoisluuranko.
   */
  constructor(private readonly def: SeatDef, private readonly root: THREE.Object3D, rig: THREE.Object3D,
    source: THREE.Object3D, clips: readonly THREE.AnimationClip[], readonly prop: THREE.Object3D) {
    this.ghost = SkeletonUtils.clone(source);
    this.mixer = new THREE.AnimationMixer(this.ghost);
    const action = (name: string) => {
      const clip = clips.find((c) => c.name === name);
      if (!clip) throw new Error(`Istuva leike puuttuu: ${name}`);
      const a = this.mixer.clipAction(clip);
      a.play();
      a.setEffectiveWeight(0);
      return a;
    };
    this.actions = { rest: action(def.clips.rest), listen: action(def.clips.listen), play: action(def.clips.play) };
    rig.traverse((o) => {
      if ((o as THREE.Bone).isBone) {
        const ghost = this.ghost.getObjectByName(o.name);
        if (!ghost) return;
        const pair = { bone: o, ghost, standing: o.quaternion.clone() };
        this.pairs.push(pair);
        this.by.set(o.name, pair);
      }
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.morphTargetInfluences?.length) this.morphs.push(mesh);
    });
    this.hips = this.bone("hips");
    this.hipsStand = this.hips.position.clone();
    this.mount = rig.getObjectByName(def.prop.mount) ?? this.hips;
    const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
    const limb = (a: string, b: string, end: string): Limb => {
      const A = this.bone(a), B = this.bone(b), E = this.bone(end);
      return { a: A, b: B, end: E, l1: at(A).distanceTo(at(B)), l2: at(B).distanceTo(at(E)) };
    };
    this.arms = { L: limb("upper_arm_L", "forearm_L", "hand_L"), R: limb("upper_arm_R", "forearm_R", "hand_R") };
    this.legs = { L: limb("thigh_L", "shin_L", "foot_L"), R: limb("thigh_R", "shin_R", "foot_R") };

    // Istuvan asennon mitat kaksoisluurangosta: nilkat ja kädet suhteessa soittimeen.
    this.pose(0, 0, 1);
    const mountGhost = this.ghost.getObjectByName(def.prop.mount)!;
    const inv = mountGhost.matrixWorld.clone().invert();
    const mountQ = mountGhost.getWorldQuaternion(new THREE.Quaternion()).invert();
    for (const side of SIDES) {
      const foot = this.legs[side].end, sit = this.ghost.getObjectByName(`foot_${side}`)!;
      this.ankles[side] = {
        stand: at(foot), sit: at(sit).add(v.set(0, 0, -def.back)),
        standQ: foot.getWorldQuaternion(new THREE.Quaternion()), sitQ: sit.getWorldQuaternion(new THREE.Quaternion()),
      };
      const hand = this.ghost.getObjectByName(`hand_${side}`)!;
      this.grips[side] = { p: at(hand).applyMatrix4(inv), q: mountQ.clone().multiply(hand.getWorldQuaternion(new THREE.Quaternion())) };
    }
    this.restProp();
  }

  private bone(name: string) {
    const pair = this.by.get(name);
    if (!pair) throw new Error(`Istuvan hahmon luu puuttuu: ${name}`);
    return pair.bone;
  }

  /** Onko hahmo kokonaan tai osittain istuma-asennossa: silloin se ei kävele eikä käänny. */
  get active() { return this.t > 0; }
  get settled() { return this.t >= SEAT_TOTAL; }
  snap(seated: boolean) { this.t = seated ? SEAT_TOTAL : 0; }

  /** Soitin penkille. */
  private restProp() {
    const r = this.def.prop.rest;
    this.prop.position.set(r.x, r.y, r.z);
    this.prop.quaternion.setFromAxisAngle(UP, r.yaw);
  }

  /** Kaksoisluurangon asento: leikkeiden painot ja kellon askel. */
  private pose(dt: number, play: number, hands: number) {
    this.actions.rest.setEffectiveWeight(1 - hands);
    this.actions.listen.setEffectiveWeight(hands * (1 - play));
    this.actions.play.setEffectiveWeight(hands * play);
    this.mixer.update(dt);
    this.ghost.updateMatrixWorld(true);
  }

  /** Palauttaa seisovan asennon ennen kuin folk.ts jatkaa siitä. */
  restore() {
    if (!this.posed) return;
    for (const p of this.pairs) p.bone.quaternion.copy(p.standing);
    this.hips.position.copy(this.hipsStand);
    this.posed = false;
  }

  /**
   * Etenee ja asettaa istuvan asennon seisovan päälle. `seated` = pitäisikö istua, `play` = soittaako vai
   * kuunteleeko, `look` = katseen kääntö kulkijaan (rad).
   */
  update(dt: number, seated: boolean, play: boolean, look: number) {
    if (!this.prop.parent) this.root.parent?.add(this.prop);
    this.t = stepSeat(this.t, dt, seated);
    // Soitto alkaa vasta, kun kädet ovat kielillä, ja hiljenee pehmeästi puhuteltaessa.
    const wantPlay = play && seated && this.settled ? 1 : 0;
    this.playing += (wantPlay - this.playing) * (1 - Math.exp(-4 * dt));
    if (this.t <= 0) {
      this.restProp();
      for (const m of this.morphs) m.morphTargetInfluences![0] = 0;
      return;
    }
    const ph = seatPhase(this.t);
    this.pose(dt, this.playing, ph.hands);
    for (const p of this.pairs) {
      p.standing.copy(p.bone.quaternion);
      p.bone.quaternion.slerp(p.ghost.quaternion, ph.sit);
    }
    this.posed = true;
    // Helman istuva muoto tulee vasta, kun polvet ovat koukistuneet.
    for (const m of this.morphs) m.morphTargetInfluences![0] = ramp(ph.sit, 0.3, 1);

    const sitHips = this.by.get("hips")!.ghost.position;
    this.hips.position.set(
      this.hipsStand.x,
      THREE.MathUtils.lerp(this.hipsStand.y, sitHips.y, ph.down),
      THREE.MathUtils.lerp(this.hipsStand.z, sitHips.z - this.def.back, ph.back),
    );
    // Kumarrus eteen ja kurotus soittimen puolelle (hahmon vasen, +x).
    this.turnSpine("spine", ph.lean * 0.6, ph.reach * 0.12, -ph.reach * 0.16);
    this.turnSpine("chest", ph.lean * 0.4, ph.reach * 0.2, -ph.reach * 0.14);
    this.turnSpine("head", -ph.lean * 0.5, ph.reach * 0.3 + look * THREE.MathUtils.lerp(1, 0.3, this.playing) * ph.sit, 0);
    this.root.updateMatrixWorld(true);
    this.solveLegs(ph.sit);
    this.carryProp(ph);
  }

  /** Kiertää luuta hahmon omien akselien ympäri: eteen, vasemmalle ja kallistus sivulle. */
  private turnSpine(name: string, pitch: number, yaw: number, roll: number) {
    if (!pitch && !yaw && !roll) return;
    const bone = this.bone(name);
    bone.parent!.updateWorldMatrix(true, false);
    const local = this.root.getWorldQuaternion(q).invert().multiply(bone.parent!.getWorldQuaternion(q2));
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, "YXZ"));
    bone.quaternion.premultiply(local.clone().invert().multiply(turn).multiply(local));
  }

  /** Jalkaterät pysyvät maassa, kun lantio laskee. Lopussa jalat liukuvat leikkeen omaan asentoon. */
  private solveLegs(sit: number) {
    const exact = ramp(sit, 0.9, 1);
    if (exact >= 1) return;
    const s = this.root.scale.x;
    const rootQ = this.root.getWorldQuaternion(new THREE.Quaternion());
    for (const side of SIDES) {
      const leg = this.legs[side], k = this.ankles[side];
      const from = [leg.a.quaternion.clone(), leg.b.quaternion.clone(), leg.end.quaternion.clone()];
      const end = this.root.localToWorld(k.stand.clone().lerp(k.sit, sit));
      const pole = v2.set(side === "L" ? 0.22 : -0.22, 0, 1).applyQuaternion(rootQ);
      solveTwoBone(leg.a, leg.b, leg.l1 * s, leg.l2 * s, end, pole);
      setWorldQuaternion(leg.end, rootQ.clone().multiply(k.standQ.clone().slerp(k.sitQ, sit)));
      [leg.a, leg.b, leg.end].forEach((b, i) => b.quaternion.slerp(from[i], exact));
      leg.a.updateMatrixWorld(true);
    }
  }

  /** Soitin kulkee penkiltä kaaressa syliin, ja kädet seuraavat sitä. */
  private carryProp(ph: ReturnType<typeof seatPhase>) {
    this.mount.updateWorldMatrix(true, false);
    this.restProp();
    const lapP = this.mount.getWorldPosition(new THREE.Vector3()), lapQ = this.mount.getWorldQuaternion(new THREE.Quaternion());
    this.prop.position.lerp(lapP, ph.carry);
    // Reiden yli nostettaessa soitin käy hieman sylin tasoa ylempänä ja edempänä.
    const arc = Math.sin(Math.PI * ph.carry);
    this.prop.position.y += arc * 0.12;
    this.prop.position.add(v.set(0, 0, arc * 0.1).applyQuaternion(this.root.getWorldQuaternion(q)));
    this.prop.quaternion.slerp(lapQ, ph.carry);
    this.prop.updateMatrixWorld(true);
    const s = this.root.scale.x;
    const rootQ = this.root.getWorldQuaternion(new THREE.Quaternion());
    for (const [side, w] of [["L", ph.gripL], ["R", ph.gripR]] as const) {
      if (w <= 0) continue;
      const arm = this.arms[side], grip = this.grips[side];
      const from = [arm.a.quaternion.clone(), arm.b.quaternion.clone(), arm.end.quaternion.clone()];
      // Penkillä vasen käsi ottaa kiinni istujan puoleisesta päästä; sylissä ote on leikkeen oma.
      const p = grip.p.clone();
      if (side === "L") p.x -= 0.3 * (1 - ph.carry);
      const end = this.prop.localToWorld(p);
      const pole = v2.set(side === "L" ? 0.8 : -0.8, -0.7, -0.3).applyQuaternion(rootQ);
      solveTwoBone(arm.a, arm.b, arm.l1 * s, arm.l2 * s, end, pole);
      setWorldQuaternion(arm.end, this.prop.quaternion.clone().multiply(grip.q));
      [arm.a, arm.b, arm.end].forEach((b, i) => b.quaternion.copy(from[i].slerp(b.quaternion, w)));
      arm.a.updateMatrixWorld(true);
    }
  }
}
