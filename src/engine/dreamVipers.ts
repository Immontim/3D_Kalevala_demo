import * as THREE from "three";
import viperUrl from "../../assets/animals/kyy.glb?url";
import { angleBetween, inStrikeZone } from "../combat";
import { dreamDens } from "../dreamLayout";
import { activeViper, clearPath, dreamViper, returnToDen, stepDreamViper } from "../dreamViper";
import { loadGltf } from "../folk";
import { killViper, VIPER, type Viper } from "../hunt/viper";
import { groundHeight } from "../world";
import { setCreatureStrike } from "./melee";
import { fx, g, sfx } from "./state";

function pose(v: Viper, meshes: THREE.Mesh[], dt: number) {
  const blend = 1 - Math.exp(-(v.state === "strike" ? 36 : 9) * dt);
  const weights: Record<string, number> = {
    lepo: v.state === "rest" ? 1 : v.state === "windup" ? 0.35 : 0,
    isku: v.state === "strike" ? 1 : v.state === "recover" ? Math.max(0, 0.6 - v.time * 1.2) : v.state === "windup" ? -0.12 : 0,
    kuollut: v.state === "dead" ? 1 : 0,
  };
  for (const mesh of meshes) {
    const influences = mesh.morphTargetInfluences;
    if (!influences) continue;
    for (const [name, index] of Object.entries(mesh.morphTargetDictionary ?? {})) {
      influences[index] += ((weights[name] ?? 0) - influences[index]) * blend;
    }
  }
}

export function createDreamVipers(scene: THREE.Scene) {
  const snakes = dreamDens().map(dreamViper);
  const models = snakes.map(() => {
    const root = new THREE.Group();
    root.name = "unikyy";
    root.scale.setScalar(1.45);
    scene.add(root);
    return { root, meshes: [] as THREE.Mesh[] };
  });

  function draw(dt: number) {
    snakes.forEach((v, index) => {
      const { root, meshes } = models[index];
      const lunge = v.state === "strike" ? 0.35 * v.time / VIPER.strike :
        v.state === "recover" ? 0.35 * Math.max(0, 1 - v.time * 2) : 0;
      const x = v.x + Math.sin(v.yaw) * lunge, z = v.z + Math.cos(v.yaw) * lunge;
      root.position.set(x, groundHeight(x, z) + 0.02, z);
      root.rotation.y = v.yaw;
      pose(v, meshes, dt);
    });
  }

  const ready = loadGltf(viperUrl).then(({ scene: source }) => {
    // Tint only this scene's materials. The cached bog snake keeps its colours.
    const template = source.clone(true);
    template.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const material = o.material.clone() as THREE.MeshStandardMaterial;
      const eye = material.name === "KyySilma";
      material.color.set(eye ? 0xffffff : 0x80eaff);
      material.emissive.set(eye ? 0xaafaff : 0x062546);
      o.material = material;
      o.frustumCulled = false;
    });
    for (const { root, meshes } of models) {
      const model = template.clone(true);
      model.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        o.morphTargetInfluences = [...(o.morphTargetInfluences ?? [])];
        meshes.push(o);
      });
      root.add(model);
    }
    draw(1);
  });

  function start() {
    setCreatureStrike(att => {
      for (const v of snakes) {
        if (v.state === "dead") continue;
        const distance = Math.max(0, Math.hypot(v.x - att.stepFrom.x, v.z - att.stepFrom.z) - VIPER.hitRadius);
        const angleToDefender = angleBetween(att.yaw, Math.atan2(v.x - att.pos.x, v.z - att.pos.z));
        if (!inStrikeZone({ distance, angleToDefender }, att.attack) || !clearPath(att.pos, v)) continue;
        killViper(v);
        sfx.strikeHit(att.weapon.id, att.attack.kind);
        fx.hitstop = Math.max(fx.hitstop, 0.06);
        return true;
      }
      return false;
    });
  }

  function update(dt: number) {
    const p = g.player;
    const hero = { x: p.pos.x, z: p.pos.z, state: p.state, sneaking: g.sneaking };
    const active = activeViper(snakes, hero);
    let bitten = false;
    for (const snake of snakes) {
      if (snake !== active) {
        returnToDen(snake, dt);
        continue;
      }
      for (const event of stepDreamViper(snake, hero, dt)) {
        if (event === "hiss") sfx.viperHiss(1);
        if (event === "windup") sfx.viperHiss(0.6, 0.35);
        if (event === "miss" && hero.state === "block" && Math.hypot(hero.x - snake.x, hero.z - snake.z) < VIPER.reach) sfx.shieldImpact({ axe: false, heavy: false, parry: false });
        if (event === "bite") {
          sfx.pain();
          sfx.hit("stab");
          bitten = true;
        }
      }
    }
    draw(dt);
    return bitten;
  }

  return { ready, start, update };
}
