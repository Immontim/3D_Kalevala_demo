import { expect, test } from "vitest";
import { activeViper, clearPath, dreamViper, returnToDen, stepDreamViper } from "./dreamViper";
import { killViper } from "./hunt/viper";

const hero = { x: 0, z: 27, state: "idle", sneaking: false };

test("sneaking delays detection and rock walls block the route", () => {
  const snakes = [dreamViper({ x: 0, z: 23 })];
  expect(activeViper(snakes, hero)).toBe(snakes[0]);
  expect(activeViper(snakes, { ...hero, sneaking: true })).toBeUndefined();
  expect(activeViper(snakes, { ...hero, sneaking: true, z: 25 })).toBe(snakes[0]);
  expect(clearPath({ x: 10, z: 8 }, { x: 10, z: 4 })).toBe(false);
});

test("only one snake advances and a killed snake cannot return", () => {
  const a = dreamViper({ x: 0, z: 23 }), b = dreamViper({ x: 0, z: 22 });
  const snakes = [a, b];
  const events = [];
  for (let frame = 0; frame < 300; frame++) {
    expect(activeViper(snakes, hero)).toBe(a);
    events.push(...stepDreamViper(a, hero, 1 / 60));
  }
  expect(events).toContain("bite");
  expect(a.z).toBeGreaterThan(25);
  expect(killViper(a)).toBe(true);
  expect(activeViper(snakes, hero)).toBe(b);
  expect(killViper(a)).toBe(false);
});

test.each(["block", "dodge"])("%s prevents the actual bite", state => {
  const snake = dreamViper({ x: 0, z: 26 });
  const events = [];
  for (let frame = 0; frame < 120; frame++) events.push(...stepDreamViper(snake, { ...hero, state }, 1 / 60));
  expect(events).toContain("miss");
  expect(events).not.toContain("bite");
});

test("a snake losing its target returns to its own den", () => {
  const snake = dreamViper({ x: 0, z: 23 });
  stepDreamViper(snake, hero, 0.1);
  stepDreamViper(snake, hero, 0.5);
  expect(snake.z).toBeGreaterThan(23);
  stepDreamViper(snake, { ...hero, z: 32 }, 0.1);
  returnToDen(snake, 1);
  expect(snake.z).toBe(23);
});
