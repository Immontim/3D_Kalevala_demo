export const MAP_REVIEW_STORE = "laulun-miekka.map-reviews.v1";

export type MapReviewVerdict = "keep" | "reject";

export interface MapReview {
  mapId: string;
  seed: number;
  verdict: MapReviewVerdict;
  reviewedAt: string;
}

export interface MapReviewStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function isReview(value: unknown): value is MapReview {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const review = value as Record<string, unknown>;
  return typeof review.mapId === "string" && review.mapId.length > 0 && review.mapId.length <= 80
    && Number.isInteger(review.seed) && (review.seed as number) >= 0 && (review.seed as number) <= 0xffffffff
    && (review.verdict === "keep" || review.verdict === "reject")
    && typeof review.reviewedAt === "string" && Number.isFinite(Date.parse(review.reviewedAt));
}

export function loadMapReviews(storage?: MapReviewStorage): MapReview[] {
  try {
    const raw = (storage ?? localStorage).getItem(MAP_REVIEW_STORE);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isReview).slice(-2_000) : [];
  } catch {
    return [];
  }
}

export function mapReviewFor(mapId: string, seed: number, storage?: MapReviewStorage): MapReview | null {
  const reviews = loadMapReviews(storage);
  for (let index = reviews.length - 1; index >= 0; index--) {
    if (reviews[index].mapId === mapId && reviews[index].seed === seed) return reviews[index];
  }
  return null;
}

export function recordMapReview(
  mapId: string,
  seed: number,
  verdict: MapReviewVerdict,
  storage?: MapReviewStorage,
  reviewedAt = new Date().toISOString(),
): boolean {
  try {
    const target = storage ?? localStorage;
    const reviews = loadMapReviews(target).filter((review) => review.mapId !== mapId || review.seed !== seed);
    reviews.push({ mapId, seed: seed >>> 0, verdict, reviewedAt });
    target.setItem(MAP_REVIEW_STORE, JSON.stringify(reviews.slice(-2_000)));
    return true;
  } catch {
    return false;
  }
}

/** Kopioitava katselmointiaineisto ilman muuta kampanjatallennusta. */
export function serializeMapReviews(storage?: MapReviewStorage): string {
  return JSON.stringify(loadMapReviews(storage), null, 2);
}
