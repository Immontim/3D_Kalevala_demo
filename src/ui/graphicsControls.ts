import { t } from "../i18n";
import { quality, QUALITY_LEVELS } from "../quality";
import "./audioControls.css";

/** Laatuasetuksen valinta; sama osio taukovalikossa ja kartan asetuksissa. */
export function graphicsControls() {
  const panel = document.createElement("section");
  panel.className = "audio-controls graphics-controls";
  panel.setAttribute("aria-label", t("graphics.title"));
  const header = document.createElement("header");
  const title = document.createElement("strong");
  title.textContent = t("graphics.title");
  header.append(title);
  panel.append(header);
  for (const level of QUALITY_LEVELS) {
    const row = document.createElement("label");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "graphics-quality";
    input.value = level;
    input.checked = quality.level() === level;
    input.addEventListener("change", () => { if (input.checked) quality.set(level); });
    const text = document.createElement("span");
    text.textContent = t(`graphics.${level}`);
    row.append(input, text);
    panel.append(row);
  }
  const note = document.createElement("small");
  note.textContent = t("graphics.note");
  panel.append(note);
  return panel;
}
