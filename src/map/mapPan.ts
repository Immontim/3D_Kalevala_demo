import type { MapPosition } from "./domain";

export function clampMapOrigin(origin: MapPosition, limit: MapPosition): MapPosition {
  return {
    x: Math.max(0, Math.min(origin.x, limit.x)),
    y: Math.max(0, Math.min(origin.y, limit.y)),
  };
}

export function mapReturnOrigin(from: MapPosition, to: MapPosition, progress: number): MapPosition {
  const eased = progress * progress * (3 - 2 * progress);
  return { x: from.x + (to.x - from.x) * eased, y: from.y + (to.y - from.y) * eased };
}

/** Ikkunan sijainti pikseleinä. Raahaus ei muuta kampanjan sijaintia. */
export function bindMapPan(
  canvas: HTMLCanvasElement,
  centered: () => MapPosition,
  limit: () => MapPosition,
  render: () => void,
) {
  let view: MapPosition | null = null;
  let drag: { id: number; x: number; y: number } | null = null;
  let returning: { from: MapPosition; start: number; duration: number } | null = null;
  let focusTimer: number | undefined;
  let frame: number | null = null;

  function drawFrame(now: number) {
    frame = null;
    if (returning) {
      const progress = Math.max(0, Math.min(1, (now - returning.start) / returning.duration));
      view = progress === 1 ? null : mapReturnOrigin(returning.from, centered(), progress);
      if (progress === 1) returning = null;
    }
    render();
    if (returning) queueFrame();
  }

  function queueFrame() {
    frame ??= requestAnimationFrame(drawFrame);
  }

  function releaseCapture() {
    if (!drag) return;
    const { id } = drag;
    drag = null;
    canvas.classList.remove("dragging");
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }

  function returnToCenter() {
    if (!view) return;
    const target = centered();
    const distance = Math.hypot(view.x - target.x, view.y - target.y);
    if (!distance || window.matchMedia("(prefers-reduced-motion: reduce)").matches) view = null;
    else returning = { from: view, start: performance.now(), duration: Math.min(1050, 360 + distance) };
    queueFrame();
  }

  function release() {
    if (!drag) return;
    releaseCapture();
    returnToCenter();
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0 || drag) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    window.clearTimeout(focusTimer);
    returning = null;
    view ??= centered();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("dragging");
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag || !view || drag.id !== event.pointerId) return;
    if (!(event.buttons & 1)) { release(); return; }
    const { width, height } = canvas.getBoundingClientRect();
    const bounds = limit();
    // Koko kartan voi käydä läpi yhdellä ikkunan mittaisella vedolla.
    view = clampMapOrigin({
      x: view.x - (event.clientX - drag.x) * Math.max(canvas.width, bounds.x) / width,
      y: view.y - (event.clientY - drag.y) * Math.max(canvas.height, bounds.y) / height,
    }, bounds);
    drag.x = event.clientX;
    drag.y = event.clientY;
    queueFrame();
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    canvas.addEventListener(type, (event) => { if (drag?.id === event.pointerId) release(); });
  }
  window.addEventListener("blur", release);

  function reset() {
    window.clearTimeout(focusTimer);
    releaseCapture();
    returning = view = null;
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  }

  return {
    origin() {
      const position = view ?? centered();
      return { x: Math.round(position.x), y: Math.round(position.y) };
    },
    release,
    reset,
    focus(origin: MapPosition, holdMs: number) {
      reset();
      view = clampMapOrigin(origin, limit());
      focusTimer = window.setTimeout(returnToCenter, holdMs);
    },
  };
}
