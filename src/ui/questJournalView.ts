import atlasUrl from "../../assets/map/kalevala-map-atlas-v2.png?url";
import cairnSiteUrl from "../../assets/map/cairn-site.png?url";
import cairnSiteEmptyUrl from "../../assets/map/cairn-site-empty.png?url";
import herbBogSiteUrl from "../../assets/map/herbbog-site.png?url";
import homeSiteUrl from "../../assets/map/home-site.png?url";
import huntSiteUrl from "../../assets/map/hunt-site.png?url";
import marketSiteUrl from "../../assets/map/market-site.png?url";
import muoriSiteUrl from "../../assets/map/muori-site.png?url";
import redHandUrl from "../../assets/map/red-hand-site.png?url";
import sageHomeSiteUrl from "../../assets/map/sagehome-site.png?url";
import smithySiteUrl from "../../assets/map/smithy-site.png?url";
import { getLanguage, t } from "../i18n";
import type { SiteInstance } from "../map/campaign";
import { LOUHI_CAIRN_ID } from "../map/sites";
import type { QuestJournalEntry } from "../world/questJournal";
import "./questJournal.css";

const TEXT = {
  fi: {
    title: "Tehtäväloki",
    expand: "Avaa tehtäväloki",
    collapse: "Kutista tehtäväloki",
    empty: "Ei avoimia tehtäviä.",
    locate: "Näytä kartalla",
    archerYard: "Jousineidon kotipiha",
    otherYard: "Toinen talo",
    offering: "Uhrikalmisto",
    raiderCamp: "Vainolaisten leiri",
    hunt: "Metsästysapaja",
    esker: "Hirviapaja harjulla",
  },
  en: {
    title: "Quest journal",
    expand: "Open quest journal",
    collapse: "Collapse quest journal",
    empty: "No active quests.",
    locate: "Show on map",
    archerYard: "Archer maiden’s farm",
    otherYard: "Other farm",
    offering: "Offering ground",
    raiderCamp: "Raiders’ camp",
    hunt: "Hunting grounds",
    esker: "Moose grounds on the esker",
  },
};

function siteName(site: SiteInstance): string {
  const text = TEXT[getLanguage()];
  switch (site.kind) {
    case "yard": return site.archer ? text.archerYard : text.otherYard;
    case "smithy": return t("arena.smithy.name");
    case "lakeside": return t("arena.lakeside.name");
    case "camp":
    case "raiderCamp": return text.raiderCamp;
    case "hunt": return text.hunt;
    case "esker": return text.esker;
    case "cairn": return site.id === LOUHI_CAIRN_ID ? t("arena.cairnfield.name") : text.offering;
    case "market": return t("arena.market.name");
    case "sagehome": return t("arena.sagehome.name");
    case "lakefarm": return t("arena.lakefarm.name");
    case "home": return t("arena.home.name");
    case "muori": return t("arena.muori.name");
    case "herbbog": return t("arena.herbbog.name");
  }
}

function siteIcon(site: SiteInstance): HTMLElement {
  const icon = document.createElement("span");
  icon.className = "quest-journal-icon";
  icon.setAttribute("aria-hidden", "true");
  const urls = {
    yard: atlasUrl,
    lakeside: atlasUrl,
    smithy: smithySiteUrl,
    camp: redHandUrl,
    raiderCamp: redHandUrl,
    hunt: huntSiteUrl,
    esker: huntSiteUrl,
    cairn: site.id === LOUHI_CAIRN_ID ? cairnSiteUrl : cairnSiteEmptyUrl,
    market: marketSiteUrl,
    sagehome: sageHomeSiteUrl,
    lakefarm: atlasUrl,
    home: homeSiteUrl,
    muori: muoriSiteUrl,
    herbbog: herbBogSiteUrl,
  } satisfies Record<SiteInstance["kind"], string>;
  icon.style.backgroundImage = `url("${urls[site.kind]}")`;
  if (site.kind === "yard" || site.kind === "lakefarm" || site.kind === "lakeside") {
    icon.style.backgroundSize = "800% 400%";
    icon.style.backgroundPosition = site.kind !== "lakeside" ? "calc(200% / 7) calc(100% / 3)" : "calc(300% / 7) calc(100% / 3)";
  }
  return icon;
}

export interface QuestJournalView {
  render(entries: readonly QuestJournalEntry[], expanded: boolean): void;
  focus(): void;
}

export function mountQuestJournal(root: HTMLElement, options: {
  /** Ilman tätä paikka on pelkkä merkintä: 3D-kohtauksesta ei siirrytä kartalle lokin kautta. */
  onSite?: (site: SiteInstance) => void;
  onToggle?: () => void;
}): QuestJournalView {
  const text = TEXT[getLanguage()];
  const header = document.createElement("header");
  const heading = document.createElement("h2");
  const body = document.createElement("div");
  const empty = document.createElement("p");
  const list = document.createElement("ul");
  const toggle = document.createElement("button");
  const key = document.createElement("kbd");
  const indicator = document.createElement("span");
  root.classList.add("quest-journal");
  root.setAttribute("aria-labelledby", "questJournalTitle");
  heading.id = "questJournalTitle";
  heading.textContent = text.title;
  header.append(heading);
  if (options.onToggle) {
    toggle.type = "button";
    toggle.className = "quest-journal-toggle";
    toggle.setAttribute("aria-controls", "questJournalBody");
    toggle.setAttribute("aria-keyshortcuts", "L");
    toggle.addEventListener("click", options.onToggle);
    key.textContent = "L";
    indicator.setAttribute("aria-hidden", "true");
    toggle.append(key, indicator);
    header.append(toggle);
  }
  body.id = "questJournalBody";
  body.className = "quest-journal-body";
  empty.className = "quest-journal-empty";
  empty.textContent = text.empty;
  list.className = "quest-journal-list";
  body.append(empty, list);
  root.replaceChildren(header, body);

  let rendered: readonly QuestJournalEntry[] = [];
  function render(entries: readonly QuestJournalEntry[], expanded: boolean) {
    root.classList.toggle("is-expanded", expanded);
    body.hidden = !expanded;
    if (options.onToggle) {
      const label = expanded ? text.collapse : text.expand;
      toggle.setAttribute("aria-expanded", String(expanded));
      toggle.setAttribute("aria-label", label);
      toggle.title = label;
      indicator.textContent = expanded ? "−" : "+";
    }
    empty.hidden = entries.length > 0;
    list.hidden = entries.length === 0;
    if (entries.length === rendered.length && entries.every((entry, i) => {
      const old = rendered[i];
      return entry.id === old.id && entry.text === old.text && entry.site?.id === old.site?.id
        && entry.site?.x === old.site?.x && entry.site?.y === old.site?.y
        && entry.site?.kind === old.site?.kind && entry.site?.archer === old.site?.archer;
    })) return;

    rendered = entries;
    const active = document.activeElement;
    const focusedQuest = active instanceof HTMLElement && list.contains(active) ? active.dataset.questId : undefined;
    let updatedFocus: HTMLButtonElement | undefined;
    list.replaceChildren(...entries.map((entry) => {
      const item = document.createElement("li");
      const description = document.createElement("p");
      description.textContent = entry.text;
      item.append(description);
      const { site } = entry;
      if (site) {
        const { onSite } = options;
        const target = document.createElement(onSite ? "button" : "div");
        const name = document.createElement("span");
        target.className = "quest-journal-site";
        name.textContent = siteName(site);
        target.append(siteIcon(site), name);
        item.append(target);
        if (onSite && target instanceof HTMLButtonElement) {
          target.type = "button";
          target.dataset.questId = entry.id;
          const label = `${text.locate} · ${name.textContent}`;
          target.setAttribute("aria-label", label);
          target.title = label;
          target.addEventListener("click", () => onSite(site));
          if (entry.id === focusedQuest) updatedFocus = target;
        }
      }
      return item;
    }));
    updatedFocus?.focus({ preventScroll: true });
  }

  return { render, focus: () => toggle.focus({ preventScroll: true }) };
}
