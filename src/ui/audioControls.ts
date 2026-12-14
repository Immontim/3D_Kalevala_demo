import { audioSettings } from "../audioSettings";
import { t } from "../i18n";
import "./audioControls.css";

export function audioControls() {
  const panel = document.createElement("section");
  panel.className = "audio-controls";
  panel.setAttribute("aria-label", t("audio.title"));
  const header = document.createElement("header");
  const title = document.createElement("strong");
  title.textContent = t("audio.title");
  const muteLabel = document.createElement("label");
  const mute = document.createElement("input");
  mute.type = "checkbox";
  mute.checked = audioSettings.get().muted;
  mute.addEventListener("change", () => audioSettings.set({ muted: mute.checked }));
  muteLabel.append(mute, t("audio.mute"));
  header.append(title, muteLabel);
  panel.append(header);

  for (const channel of ["master", "effects", "speech", "ambient"] as const) {
    const row = document.createElement("label");
    const slider = document.createElement("input");
    slider.type = "range";
    slider.value = String(audioSettings.get()[channel]);
    const percent = document.createElement("span");
    percent.setAttribute("aria-hidden", "true");
    const display = () => { percent.textContent = slider.value + " %"; };
    display();
    slider.addEventListener("input", () => {
      display();
      audioSettings.set({ [channel]: slider.valueAsNumber });
    });
    row.append(t(`audio.${channel}`), slider, percent);
    panel.append(row);
  }
  const note = document.createElement("small");
  note.textContent = t("audio.note");
  panel.append(note);
  return panel;
}
