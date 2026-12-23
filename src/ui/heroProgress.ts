import { getLanguage, t } from "../i18n";
import type { CampaignState } from "../map/campaign";
import { allocatePoints, heroStats, type Attributes } from "../progression";

type HeroStats = ReturnType<typeof heroStats>;
const keys = ["strength", "resilience", "will"] as const;

export function xpLabel(stats: HeroStats) {
  const progress = stats.xpRequired ? `${stats.xpInLevel} / ${stats.xpRequired} XP` : t("hero.max");
  return `${t("hero.level", { level: stats.level })} · ${progress}`;
}

/** Tallennuksen perustaso on 1 (neutraali kerroin). Pelaajalle näytetään vain annetut pisteet, joten perustaso on 0. */
const shownPoints = (level: number) => level - 1;

export function attributeRows(player: CampaignState["player"]) {
  const stats = heroStats(player);
  const percent = new Intl.NumberFormat(getLanguage(), { style: "percent", maximumFractionDigits: 1 });
  const weapon = percent.format(stats.weaponMultiplier);
  const health = percent.format(stats.hpMultiplier);
  const regen = percent.format(stats.regenMultiplier);
  const gain = percent.format(stats.songGainMultiplier);
  const effect = percent.format(stats.songEffectMultiplier);
  const values = {
    strength: { value: weapon, tip: t("hero.strengthTip", { weapon }) },
    resilience: { value: `${health} / ${regen}`, tip: t("hero.resilienceTip", { health, hp: stats.hp, regen }) },
    will: { value: `${gain} / ${effect}`, tip: t("hero.willTip", { gain, effect, initial: stats.initialSongPower }) },
  };
  return keys.map((key) => ({ key, label: t(`hero.${key}`), level: shownPoints(player.attributes[key]), ...values[key] }));
}

function button(text: string) {
  const node = document.createElement("button");
  node.type = "button";
  node.textContent = text;
  return node;
}

export function progressPanel(state: CampaignState, onConfirm: (increments: Attributes) => void) {
  const stats = heroStats(state.player);
  const panel = document.createElement("section");
  panel.className = "hero-progress";
  const header = document.createElement("div");
  const level = document.createElement("strong");
  level.textContent = xpLabel(stats);
  const vitals = document.createElement("span");
  vitals.textContent = t("hero.vitals", { hp: stats.hp, sta: stats.stamina });
  header.append(level, vitals);
  const bar = document.createElement("progress");
  bar.max = stats.xpRequired || 1;
  bar.value = stats.xpRequired ? stats.xpInLevel : 1;
  bar.setAttribute("aria-label", level.textContent);
  panel.append(header, bar);
  for (const row of attributeRows(state.player)) {
    const line = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = `${row.label} ${row.level}`;
    line.title = row.tip;
    line.append(name, row.value);
    panel.append(line);
  }
  if (stats.freePoints) {
    const open = button(`${t("hero.spend")} · ${t("hero.free", { count: stats.freePoints })}`);
    open.addEventListener("click", () => openAllocation(state, onConfirm));
    panel.append(open);
  }
  return panel;
}

function openAllocation(state: CampaignState, onConfirm: (increments: Attributes) => void) {
  if (document.getElementById("inventoryConfirm")) return;
  const increments: Attributes = { strength: 0, resilience: 0, will: 0 };
  const dialog = document.createElement("dialog");
  dialog.id = "inventoryConfirm";
  dialog.className = "map-modal-card inventory-confirm hero-allocation";
  const title = document.createElement("h2");
  title.id = "heroAllocationTitle";
  title.setAttribute("aria-live", "polite");
  dialog.setAttribute("aria-labelledby", title.id);
  dialog.append(title);
  const controls = keys.map((key) => {
    const line = document.createElement("div");
    line.className = "hero-attribute";
    const label = document.createElement("strong");
    const tip = document.createElement("small");
    const minus = button("−");
    const plus = button("+");
    minus.setAttribute("aria-label", `${t(`hero.${key}`)} −1`);
    plus.setAttribute("aria-label", `${t(`hero.${key}`)} +1`);
    minus.onclick = () => { increments[key]--; preview(); };
    plus.onclick = () => { increments[key]++; preview(); };
    line.append(label, minus, plus, tip);
    dialog.append(line);
    return { label, tip, minus, plus };
  });
  const warning = document.createElement("p");
  warning.textContent = t("hero.permanent");
  const actions = document.createElement("div");
  actions.className = "inventory-confirm-actions";
  const cancel = button(t("loot.discardCancel"));
  cancel.value = "cancel";
  cancel.autofocus = true;
  cancel.onclick = () => dialog.close();
  const confirm = button(t("hero.confirm"));
  confirm.onclick = () => dialog.close("confirm");
  actions.append(cancel, confirm);
  dialog.append(warning, actions);

  function preview() {
    const { player } = allocatePoints(state, increments);
    const { freePoints } = heroStats(player);
    title.textContent = t("hero.free", { count: freePoints });
    confirm.disabled = freePoints === heroStats(state.player).freePoints;
    attributeRows(player).forEach(({ key, label, level, tip }, index) => {
      const control = controls[index];
      control.label.textContent = `${label} ${shownPoints(state.player.attributes[key])}${increments[key] ? ` → ${level}` : ""}`;
      control.tip.textContent = tip;
      control.minus.disabled = increments[key] === 0;
      control.plus.disabled = freePoints === 0;
    });
  }

  preview();
  dialog.addEventListener("keydown", (event) => event.stopPropagation());
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (dialog.returnValue === "confirm") onConfirm(increments);
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
