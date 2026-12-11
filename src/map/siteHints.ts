interface HintPoint {
  x: number;
  y: number;
}

type HintPlacement = HintPoint & { edge: "horizontal" | "vertical" | null };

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

function drawSiteGlow(ctx: CanvasRenderingContext2D, { x, y }: HintPoint, tileSize: number) {
  const radius = tileSize * 0.77;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0.44, "rgba(151, 221, 110, 0)");
  glow.addColorStop(0.62, "rgba(167, 224, 110, 0.38)");
  glow.addColorStop(0.73, "rgba(172, 230, 120, 0.88)");
  glow.addColorStop(0.87, "rgba(127, 207, 100, 0.47)");
  glow.addColorStop(1, "rgba(100, 192, 87, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function drawEdgeGlow(ctx: CanvasRenderingContext2D, hint: HintPlacement, tileSize: number) {
  const across = tileSize * 1.15;
  const along = tileSize * 1.75;
  ctx.save();
  ctx.translate(hint.x, hint.y);
  ctx.scale(hint.edge === "vertical" ? across : along, hint.edge === "vertical" ? along : across);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  glow.addColorStop(0, "rgba(200, 243, 145, 0.93)");
  glow.addColorStop(0.25, "rgba(151, 221, 110, 0.75)");
  glow.addColorStop(0.58, "rgba(109, 199, 98, 0.35)");
  glow.addColorStop(1, "rgba(100, 192, 87, 0)");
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
): void {
  if (!points.length || opacity <= 0) return;
  ctx.save();
  ctx.globalAlpha *= opacity;
  for (const point of points) {
    const hint = placeSiteHint(point, width, height);
    if (hint.edge) drawEdgeGlow(ctx, hint, tileSize);
    else drawSiteGlow(ctx, hint, tileSize);
  }
  ctx.restore();
}
