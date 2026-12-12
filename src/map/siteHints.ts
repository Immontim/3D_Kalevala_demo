interface HintPoint {
  x: number;
  y: number;
}

type HintPlacement = HintPoint & { edge: "horizontal" | "vertical" | null };
export type SiteHintKind = "discovery" | "quest";
export const SITE_HINT_DURATION_MS = 8000;

const COLORS: Record<SiteHintKind, { site: string[]; edge: string[] }> = {
  discovery: {
    site: ["151, 221, 110", "167, 224, 110", "172, 230, 120", "127, 207, 100", "100, 192, 87"],
    edge: ["200, 243, 145", "151, 221, 110", "109, 199, 98", "100, 192, 87"],
  },
  quest: {
    site: ["255, 166, 58", "255, 162, 46", "255, 179, 68", "245, 113, 24", "229, 91, 13"],
    edge: ["255, 198, 102", "255, 166, 58", "245, 113, 24", "229, 91, 13"],
  },
};

function colorStops(glow: CanvasGradient, colors: readonly string[], stops: readonly [number, number][]) {
  stops.forEach(([at, alpha], i) => glow.addColorStop(at, `rgba(${colors[i]}, ${alpha})`));
}

/** Reunavihje on karttaikkunan keskeltä kohteeseen kulkevan suoran leikkaus reunan kanssa. */
export function placeSiteHint(point: HintPoint, width: number, height: number): HintPlacement {
  if (point.x >= 0 && point.x < width && point.y >= 0 && point.y < height) {
    return { ...point, edge: null };
  }
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const dx = point.x - halfWidth;
  const dy = point.y - halfHeight;
  const horizontal = Math.abs(dx) / halfWidth;
  const vertical = Math.abs(dy) / halfHeight;
  if (horizontal >= vertical) {
    return { x: dx < 0 ? 0 : width, y: halfHeight + dy / horizontal, edge: "vertical" };
  }
  return { x: halfWidth + dx / vertical, y: dy < 0 ? 0 : height, edge: "horizontal" };
}

function drawSiteGlow(ctx: CanvasRenderingContext2D, { x, y }: HintPoint, tileSize: number, kind: SiteHintKind) {
  const radius = tileSize * 0.77;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
  colorStops(glow, COLORS[kind].site, [[0.44, 0], [0.62, 0.38], [0.73, 0.88], [0.87, 0.47], [1, 0]]);
  ctx.fillStyle = glow;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function drawEdgeGlow(ctx: CanvasRenderingContext2D, hint: HintPlacement, tileSize: number, kind: SiteHintKind) {
  const across = tileSize * 1.15;
  const along = tileSize * 1.75;
  ctx.save();
  ctx.translate(hint.x, hint.y);
  ctx.scale(hint.edge === "vertical" ? across : along, hint.edge === "vertical" ? along : across);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  colorStops(glow, COLORS[kind].edge, [[0, 0.93], [0.25, 0.75], [0.58, 0.35], [1, 0]]);
  ctx.fillStyle = glow;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

/** Kohteiden keskipisteet annetaan näkymän pikseleinä, myös kun ne jäävät sen ulkopuolelle. */
export function drawSiteHints(
  ctx: CanvasRenderingContext2D,
  points: readonly HintPoint[],
  width: number,
  height: number,
  tileSize: number,
  opacity: number,
  kind: SiteHintKind = "discovery",
): void {
  if (!points.length || opacity <= 0) return;
  ctx.save();
  ctx.globalAlpha *= opacity;
  for (const point of points) {
    const hint = placeSiteHint(point, width, height);
    if (hint.edge) drawEdgeGlow(ctx, hint, tileSize, kind);
    else drawSiteGlow(ctx, hint, tileSize, kind);
  }
  ctx.restore();
}
