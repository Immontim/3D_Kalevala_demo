import { t, type TextKey } from "../i18n";
import { ITEMS, type ItemId, type ItemStack } from "../map/campaign";
import { evaluateTrade, offerableItems, tradeStep, type TradeFailure, type TradeOffer } from "../marketTrade";
import { marketTradeLineKeys } from "../marketTradeLines";
import { MAX_HAGGLE_REFUSALS, sellerBargaining, sellerStock, stockItems, type TradeSeller } from "../marketTradeStock";
import type { MerchantTrade } from "../merchantTrade";
import { campaignStore } from "./store";

type Situation = Parameters<typeof marketTradeLineKeys>[1];
type Status = Situation | "ready" | "empty" | "full" | "pack-owned" | "missing" | "save-failed";

const PRODUCT_LINES: Partial<Record<ItemId, Situation>> = {
  iron_helmet: "helmet", ring_mail: "mail", iron_greaves: "greaves", leather_gloves: "gloves", leather_gloves_black: "glovesBlack", salt_pouch: "salt",
  round_shield: "shield", arrow: "arrows", dried_fish: "fish",
  barley_flatbread: "flatbread", birch_bark_pack: "backpack", large_birch_bark_pack: "largeBackpack",
};

const FAILURE_STATUS: Record<TradeFailure, Status> = {
  "mail-payment": "mailPayment",
  empty: "empty", "too-small": "tooSmall", unwanted: "unwanted", "sold-out": "soldOut",
  missing: "missing", full: "full", "pack-owned": "pack-owned",
  banned: "banned", strict: "strict", distrust: "distrust", "haggle-refused": "haggleRefused",
};

type GenericStatus = Exclude<Status, Situation | "empty">;
const GENERIC_STATUS: Record<GenericStatus, TextKey> = {
  ready: "trade.ready", full: "dialogue.inventoryFull", "pack-owned": "trade.packOwned",
  missing: "trade.unavailable", "save-failed": "dialogue.saveFailed",
};

function button(text: string, callback: (event: MouseEvent) => void): HTMLButtonElement {
  const control = document.createElement("button");
  control.type = "button";
  control.textContent = text;
  control.addEventListener("click", callback);
  return control;
}

function selection(entries: ReadonlyMap<ItemId, number>): ItemStack[] {
  return Array.from(entries, ([itemId, quantity]) => ({ itemId, quantity })).filter(({ quantity }) => quantity > 0);
}

export function mountTrade(seller: TradeSeller | MerchantTrade, host: HTMLElement, back: () => void) {
  const offered = new Map<ItemId, number>();
  const requested = new Map<ItemId, number>();
  const store = campaignStore();
  const speaker = typeof seller !== "string" ? "traveller" : seller;
  const haggling = typeof seller === "string" && seller !== "forge";
  let lastSituation: Situation | undefined;
  let lastLine: TextKey | undefined;
  const lines = new Map<Situation, TextKey>();

  function line(situation: Situation): string {
    let key = lines.get(situation);
    if (!key) {
      const pool = marketTradeLineKeys(speaker, situation);
      key = pool[Math.floor(Math.random() * pool.length)];
      if (key) lines.set(situation, key);
    }
    return key ? t(key) : "";
  }

  function reaction(status: Status, overpay: boolean): string {
    if (status === "ready" || status === "full" || status === "pack-owned" || status === "missing" || status === "save-failed") {
      lastSituation = undefined;
      return t(GENERIC_STATUS[status]);
    }
    if (status === "empty") {
      lastSituation = undefined;
      const firstProduct = selection(requested).find(({ itemId }) => PRODUCT_LINES[itemId]);
      return line(firstProduct ? PRODUCT_LINES[firstProduct.itemId]! : "greet");
    }
    if (lastSituation !== status) {
      const pool = marketTradeLineKeys(speaker, status);
      const alternatives = pool.filter((key) => key !== lastLine);
      lastLine = alternatives[Math.floor(Math.random() * alternatives.length)] ?? pool[0];
      lastSituation = status;
    }
    return [lastLine && t(lastLine), overpay && t("trade.overpay")].filter(Boolean).join(" ");
  }

  function column(title: TextKey, items: ItemStack[], selected: Map<ItemId, number>, side: "offer" | "request") {
    const section = document.createElement("section");
    section.setAttribute("aria-label", t(title));
    const heading = document.createElement("h3");
    heading.textContent = t(title);
    const list = document.createElement("ul");
    if (!items.length) {
      const empty = document.createElement("li");
      empty.textContent = t("trade.empty");
      list.append(empty);
    }
    for (const { itemId, quantity } of items) {
      const step = tradeStep(itemId);
      const picked = selected.get(itemId) ?? 0;
      const name = t(ITEMS[itemId].nameKey);
      const row = document.createElement("li");
      const label = document.createElement("span");
      label.textContent = name;
      const kind = side === "request" ? PRODUCT_LINES[itemId] : undefined;
      if (kind) label.title = line(kind);
      const count = document.createElement("span");
      count.textContent = `${picked} / ${quantity}`;
      const adjust = (delta: number, sign: string, action: TextKey, disabled: boolean) => {
        const key = `${side}-${itemId}-${sign}`;
        const control = button(sign, () => {
          selected.set(itemId, picked + delta);
          render(undefined, key);
        });
        control.dataset.tradeControl = key;
        control.dataset.tradeRow = `${side}-${itemId}`;
        control.setAttribute("aria-label", `${t(action)} · ${name}`);
        control.disabled = disabled;
        return control;
      };
      row.append(label, adjust(-step, "−", "trade.less", picked === 0), count, adjust(step, "+", "trade.more", picked + step > quantity));
      list.append(row);
    }
    section.append(heading, list);
    return section;
  }

  function render(statusOverride?: Status, focusKey?: string) {
    const state = store.get();
    const offer: TradeOffer = { offer: selection(offered), request: selection(requested) };
    const result = evaluateTrade(state, seller, offer);
    const stock = typeof seller === "string" ? sellerStock(state, seller) : null;
    const goods = typeof seller === "string" ? stockItems(seller)
      .map((itemId) => ({ itemId, quantity: stock?.[itemId] ?? 0 }))
      .filter(({ quantity }) => quantity > 0) : seller.goods(state);
    const strict = haggling && sellerBargaining(state, seller).refusals === MAX_HAGGLE_REFUSALS;
    const status = statusOverride ?? (result.ok
      ? (result.changeShortfall ? "noChange" : "ready")
      : result.reason === "banned" ? "banned"
        : !goods.length ? "soldOut"
          : strict && result.reason === "empty" ? "strict" : FAILURE_STATUS[result.reason]);
    const inventory = offerableItems(state, seller);
    const layout = document.createElement("div");
    layout.className = "trade-columns";
    layout.append(column("trade.offer", inventory, offered, "offer"), column("trade.request", goods, requested, "request"));
    const voice = document.createElement("p");
    voice.className = "trade-response";
    voice.setAttribute("role", "status");
    const overpay = result.ok && result.overpay;
    voice.textContent = reaction(status, overpay);
    if (status === "ready" && overpay) voice.append(" ", t("trade.overpay"));
    if (state.player.inventory.backpack === "birch_bark_pack" && requested.get("large_birch_bark_pack")
      && (result.ok || result.reason === "too-small")) voice.append(" ", t("trade.packUpgrade"));
    const actions = document.createElement("div");
    actions.className = "trade-actions";
    function submit(mode: "direct" | "proposal") {
      let failure: TradeFailure | undefined;
      let mailFromPieces = false;
      const update = store.update((current) => {
        const checked = evaluateTrade(current, seller, offer, mode);
        if (checked.ok) {
          mailFromPieces = checked.mailFromPieces;
          return checked.state;
        }
        failure = checked.reason;
        return checked.state ?? current;
      });
      if (!update.ok) render("save-failed");
      else if (failure) render(FAILURE_STATUS[failure]);
      else if (update.changed) {
        offered.clear();
        requested.clear();
        // Matkalaisten auttajan maine kuuluu noin joka toisessa tinkimällä syntyneessä kaupassa.
        const goodwill = store.get().engine.flags["travellers.goodwill"] && Math.random() < 0.5;
        render(mailFromPieces ? "mailFromPieces" : mode !== "proposal" ? "accepted" : goodwill ? "haggleGoodwill" : "haggleAccepted");
      }
    }
    const confirm = button(t("trade.confirm"), () => submit("direct"));
    confirm.disabled = !result.ok;
    const leave = button(t("trade.back"), back);
    const exchange = document.createElement("div");
    exchange.className = "trade-exchange";
    if (haggling) {
      const propose = button(t("trade.propose"), (event) => {
        if (event.detail <= 1) submit("proposal");
      });
      propose.disabled = result.ok || result.reason !== "too-small";
      propose.title = t("trade.proposeHint");
      exchange.append(propose);
    }
    exchange.append(confirm);
    actions.append(leave, exchange);
    const scrollTops = [...host.querySelectorAll("ul")].map((list) => list.scrollTop);
    host.replaceChildren(layout, voice, actions);
    host.querySelectorAll("ul").forEach((list, i) => { list.scrollTop = scrollTops[i] ?? 0; });
    const controls = [...host.querySelectorAll<HTMLButtonElement>("[data-trade-control]:enabled")];
    const focusedRow = focusKey?.slice(0, -2);
    const focused = controls.find((control) => control.dataset.tradeControl === focusKey)
      ?? controls.find((control) => control.dataset.tradeRow === focusedRow);
    (focused ?? controls[0] ?? leave).focus({ preventScroll: Boolean(focused) });
  }
  render();
}
