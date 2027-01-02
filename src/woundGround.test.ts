import { Group, Mesh, PlaneGeometry, Raycaster, Vector3 } from "three";
import { expect, it } from "vitest";
import { alignWoundGround, groundSampler } from "./woundGround";

it("näytteet seuraavat näkyviä maastokolmioita myös harjanteen molemmilla puolilla", () => {
  const geo = new PlaneGeometry(4, 4, 4, 4).rotateX(-Math.PI / 2);
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) pos.setY(i, Math.sin(i * 1.7));
  const ground = new Mesh(geo);
  const sample = groundSampler(geo);
  for (const [x, z] of [[-1.8, 0.1], [-1.2, 0.7], [0.42, -1.42], [1.9, 1.93], [2, 2]]) {
    const ray = new Raycaster(new Vector3(x, 5, z), new Vector3(0, -1, 0));
    expect(sample(x, z)).toBeCloseTo(ray.intersectObject(ground)[0].point.y, 6);
  }
});

const slope = (x: number, z: number) => 4 + 0.21 * x - 0.26 * z;

function pose(time: number, yaw: number, height = slope) {
  const root = new Group();
  root.position.set(6, height(6, -2), -2);
  root.rotation.y = yaw;
  alignWoundGround(root, yaw, time, height);
  return root;
}

it.each([0, 0.8, Math.PI / 2, -2.7])("kantapäät, lantio ja takaraivo seuraavat rinnettä, yaw %s", yaw => {
  for (const time of [1.3, 1.75, 2.2]) {
    const root = pose(time, yaw);
    for (const p of [new Vector3(0.13, 0, 0.5), new Vector3(-0.15, 0, -0.35), new Vector3(0, 0, -1.1)]) {
      root.localToWorld(p);
      expect(p.y).toBeCloseTo(slope(p.x, p.z), 8);
    }
  }
});

it("nousu oikaisee hahmon pehmeästi ennen kävelyä", () => {
  const yaw = 1.2;
  const upright = pose(0, yaw);
  let angle = 0;
  for (let frame = 0; frame <= 132; frame++) {
    const next = pose(frame / 60, yaw).quaternion.angleTo(upright.quaternion);
    expect(Math.abs(next - angle)).toBeLessThan(0.011);
    angle = next;
  }
  expect(angle).toBeCloseTo(Math.atan(Math.hypot(0.21, 0.26)));
});

it("kumpare nostaa selkää ja jyrkänteen vaikutus rajataan", () => {
  const bump = pose(2.2, 0, (_x, z) => 0.04 * Math.exp(-100 * (z + 2.3) ** 2));
  expect(bump.position.y).toBeGreaterThan(0.025);
  expect(bump.position.y).toBeLessThan(0.04);
  const cliff = pose(2.2, 0, (_x, z) => z < -2.2 ? 3 : 0);
  expect(cliff.position.y).toBeLessThanOrEqual(0.08);
  expect(cliff.quaternion.angleTo(new Group().quaternion)).toBeCloseTo(0.55);
});

it("istujan tukikäsi huomioidaan ja uusi mittaus tarvitaan vasta asennon tai paikan vaihtuessa", () => {
  let samples = 0;
  const hill = (x: number, z: number) => {
    samples++;
    return slope(x, z) + (x > 0.35 && z < -0.75 ? 0.03 : 0);
  };
  const root = new Group();
  function update(time: number, yaw: number) {
    root.rotation.set(0, yaw, 0);
    root.position.y = slope(root.position.x, 0);
    alignWoundGround(root, yaw, time, hill);
  }
  update(1.3, 0);
  const first = root.clone();
  expect(first.position.y).toBeGreaterThan(4.01);
  const cost = samples;
  update(1.3, 0);
  expect(samples).toBe(cost);
  expect(root.position).toEqual(first.position);
  expect(root.quaternion.angleTo(first.quaternion)).toBeCloseTo(0);
  update(2.2, 0);
  update(2.2, 1);
  root.position.x += 1;
  update(2.2, 1);
  expect(samples).toBe(cost * 4);
});
