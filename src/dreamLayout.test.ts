import { expect, test } from "vitest";
import { COMBAT } from "./combat";
import { dreamDens, dreamLayout, dreamStart, teacher } from "./dreamLayout";
import { clearPath } from "./dreamViper";
import { runePower } from "./powerRune";
import { walkableDepth } from "./sceneLayout";

test("kuusen luo johtaa yhtenäinen kuljettava polku, oikaisu ei kulje tyhjyyden yli", () => {
  const way = [dreamStart, {x:0,z:19}, {x:-16,z:19}, {x:-16,z:-14}, {x:16,z:-14},
    {x:16,z:8}, {x:0,z:8}, teacher];
  for (let i=1;i<way.length;i++) expect(clearPath(way[i-1],way[i])).toBe(true);
  expect(clearPath(dreamStart,teacher)).toBe(false);
});

test("jokainen uniyritys sijoittaa 5–8 erillistä kyytä poluille", () => {
  let seed=17;
  const counts=new Set<number>();
  for (let attempt=0;attempt<80;attempt++){
    const dens=dreamDens(()=> (seed=seed*16807%2147483647)/2147483647);
    counts.add(dens.length);
    for(const [i,p] of dens.entries()){
      expect(walkableDepth(dreamLayout,p.x,p.z)).toBeGreaterThan(1);
      expect(Math.hypot(p.x,p.z-dreamStart.z)).toBeGreaterThan(5.5);
      for(const q of dens.slice(i+1)) expect(Math.hypot(p.x-q.x,p.z-q.z)).toBeGreaterThan(6);
    }
  }
  expect(counts).toEqual(new Set([5,6,7,8]));
});

test("voimariimu toimii myös torjuttuna, ei väistöstä, hudista eikä kilpityönnöstä", () => {
  for (const result of ["hit","blocked","guardbreak","parried"] as const) {
    expect(runePower(0,"slash",result)).toBe(5);
    expect(runePower(COMBAT.songMax-2,"thrust",result)).toBe(COMBAT.songMax);
    expect(runePower(0,"bash",result)).toBe(0);
  }
  expect(runePower(0,"overhead","miss")).toBe(0);
  expect(runePower(0,"overhead","dodged")).toBe(0);
});
