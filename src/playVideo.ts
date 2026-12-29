import { audioSettings } from "./audioSettings";

export function playVideo(
  root: HTMLElement,
  url: string,
  labels: { title: string; play: string; skip: string },
  on: { onDone(): void; onFail(): void },
): void {
  const layer = document.createElement("div");
  layer.className = "video-dialog";
  layer.setAttribute("role", "dialog");
  layer.setAttribute("aria-modal", "true");
  layer.setAttribute("aria-label", labels.title);
  const video = document.createElement("video");
  video.src = url;
  video.playsInline = true;
  video.preload = "auto";
  const button = (text: string) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    return b;
  };
  const play = button(labels.play), skip = button(labels.skip);
  play.hidden = true;
  const frame = document.createElement("div");
  frame.className = "video-frame";
  const actions = document.createElement("div");
  actions.className = "video-actions";
  actions.append(play, skip);
  frame.append(video, actions);
  layer.append(frame);

  const applyVolume = () => {
    const { master, muted } = audioSettings.get();
    video.volume = master / 100;
    video.muted = muted;
  };
  applyVolume();
  const stopVolume = audioSettings.subscribe(applyVolume);
  let over = false;
  const finish = (after: () => void) => {
    if (over) return;
    over = true;
    stopVolume();
    window.removeEventListener("keydown", onKey, true);
    video.pause();
    video.removeAttribute("src");
    video.load();                                    // keskeyttää latauksen, ettei se hidasta 3D-kohtausta
    layer.remove();
    after();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.code !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    finish(on.onDone);
  };
  const begin = () => {
    play.hidden = true;
    // Uudelleen ladatulla sivulla selain voi vaatia painalluksen ennen äänellistä toistoa.
    video.play().catch((error: unknown) => {
      if (over) return;
      if (error instanceof DOMException && error.name === "NotAllowedError") { play.hidden = false; play.focus(); }
      else finish(on.onFail);
    });
  };
  video.addEventListener("ended", () => finish(on.onDone));
  video.addEventListener("error", () => finish(on.onFail));
  play.addEventListener("click", begin);
  skip.addEventListener("click", () => finish(on.onDone));
  window.addEventListener("keydown", onKey, true);
  root.append(layer);
  skip.focus();
  begin();
}
