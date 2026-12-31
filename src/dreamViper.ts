import { dreamLayout } from "./dreamLayout";
import { spawnViper, updateViper, viperDangerous, VIPER, type Viper } from "./hunt/viper";
import { walkableDepth, type Vec2 } from "./sceneLayout";

export interface DreamHero extends Vec2 {
  sneaking: boolean;
  state: string;
}

export function dreamViper(den: Vec2) {
  return { ...spawnViper(den), den };
}

type Snake = ReturnType<typeof dreamViper>;

export function clearPath(start: Vec2, end: Vec2) {
  const dx = end.x - start.x, dz = end.z - start.z;
  const steps = Math.ceil(Math.hypot(dx, dz) / 0.25);
  for (let i = 1; i <= steps; i++) {
    if (walkableDepth(dreamLayout, start.x + dx * i / steps, start.z + dz * i / steps) < 0.15) return false;
  }
  return true;
}

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

// One snake keeps the initiative through its recovery, even when another nest is closer.
export function activeViper(snakes: Snake[], hero: DreamHero) {
  const fighting = snakes.find(viperDangerous);
  if (fighting) return fighting;
  let closest: Snake | undefined;
  let range: number = hero.sneaking ? 2.3 : VIPER.warnRange;
  for (const snake of snakes) {
    const d = distance(snake, hero);
    if (snake.state !== "dead" && d < range && clearPath(snake, hero) && clearPath(snake.den, hero)) {
      closest = snake;
      range = d;
    }
  }
  return closest;
}

function approach(snake: Viper, goal: Vec2, travel: number) {
  const d = distance(snake, goal);
  if (!d) return;
  const fraction = Math.min(1, travel / d);
  snake.x += (goal.x - snake.x) * fraction;
  snake.z += (goal.z - snake.z) * fraction;
}

export function stepDreamViper(snake: Snake, hero: DreamHero, dt: number) {
  const visible = distance(snake.den, hero) < VIPER.calmRange && clearPath(snake, hero) && clearPath(snake.den, hero);
  if (snake.state === "alert" && visible) {
    const travel = Math.min(1.35 * dt, distance(snake, hero) - 1.25);
    if (travel > 0) approach(snake, hero, travel);
  }
  const events = updateViper(snake, dt, {
    x: hero.x, z: hero.z, alive: visible && hero.state !== "dead",
    hittable: hero.state !== "block" && hero.state !== "dodge",
  });
  return events;
}

export function returnToDen(snake: Snake, dt: number) {
  if (snake.state !== "rest" || !distance(snake, snake.den)) return;
  snake.yaw = Math.atan2(snake.den.x - snake.x, snake.den.z - snake.z);
  approach(snake, snake.den, dt);
}
