import { beforeEach, expect, it, vi } from "vitest";
import { createCampaign } from "../map/campaign";
import { createCampaignStore } from "../map/campaignStore";
import { assessWound } from "../rescueCare";
import type { Actor } from "./actor";
import { careStart, finishCare } from "./care";

const allies: Actor[] = [];
let arrows = 0;
let saved = true;
let store: ReturnType<typeof createCampaignStore>;
vi.mock("./state", () => ({ g: { get allies() { return allies; } } }));
vi.mock("./store", () => ({ campaignStore: () => store, isCampaignVisit: () => true }));
vi.mock("./hunt", () => ({ woundArrowCount: () => arrows }));
vi.mock("./ambush", () => ({ ambushState: { seed: 7 } }));
vi.mock("./melee", () => ({ killActor: (a: Actor) => allies.splice(allies.indexOf(a), 1) }));

beforeEach(() => {
  arrows = 0;
  saved = true;
  const state = createCampaign();
  state.engine.flags["song.heal.learned"] = true;
  store = createCampaignStore(state, () => saved);
  allies.length = 0;
  for (const character of ["matkamies", "matkanainen", "kulkukauppias", "isanta", "urho"]) {
    allies.push({ character, hp: 15, stats: { maxHp: 80 }, wound: assessWound(15, 80) } as Actor);
  }
});

const choices = (id: string) => careStart(id)?.view.choices.map((c) => c.text);

it("nuolen irrotus ei vaadi laulua eikä lievä osuma tarjoa parannuspisteitä", () => {
  arrows = 2;
  expect(choices("pelastettu_kauppias")).toContain("care.pullSingMany");
  store.update((s) => ({ ...s, engine: { ...s.engine, flags: {} } }));
  expect(choices("pelastettu_kauppias")).toEqual(["care.pullMany", "care.help", "care.topics", "care.leave"]);
  allies[2].wound = undefined;
  expect(choices("pelastettu_kauppias")).toEqual(["care.pullMany", "care.topics", "care.leave"]);
});

it("molemmat matkalaiset voi hoitaa erikseen ja jäljelle jäänyt saa oman puheensa", () => {
  expect(choices("matkamies")).not.toContain("care.topics");
  expect(finishCare(careStart("matkamies")!, 5)).toBe("failed");
  expect(careStart("matkamies")?.hint).toBe("care.last");
  expect(careStart("matkanainen")?.patient.wound?.attempts).toBe(0);
  expect(finishCare(careStart("matkamies")!, 5)).toBe("dead");
  expect(careStart("matkamies")).toBeNull();
  const widow = careStart("matkanainen_yksin")!;
  expect(finishCare(widow, 6)).toBe("rewarded");
  expect(widow.patient.hp).toBe(80);
  expect(careStart("matkanainen_yksin")).toBeNull();
  expect(finishCare(widow, 8)).toBe("gone");
  expect(store.get().engine.counters["healer.praise"]).toBe(10);
});

it("tallennusvirhe ei kuluta viimeistä tilaisuutta tai maksa kaksinkertaista palkkiota", () => {
  const entry = careStart("isanta")!;
  expect(finishCare(entry, 0)).toBe("failed");
  saved = false;
  expect(finishCare(entry, 8)).toBe("saveFailed");
  expect(entry.patient.hp).toBe(15);
  expect(entry.patient.wound?.attempts).toBe(1);
  saved = true;
  expect(finishCare(entry, 8)).toBe("rewarded");
  expect(store.get().engine.counters["healer.praise"]).toBe(10);
});
