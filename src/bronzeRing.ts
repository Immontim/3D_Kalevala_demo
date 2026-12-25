// Pronssia täyden rannerenkaan verran: ehyt rengas, kaksi puolikasta, neljä neljännestä tai niiden yhdistelmä.
// Puhdas moduuli. Solki ei kelpaa: se ei ole rengas eikä sen pala.
import { itemCount, tryAddItem, tryRemoveItem, type Inventory, type ItemId } from "./map/campaign";

export type BronzePiece = "ring" | "half" | "quarter";
export const BRONZE_PIECES: Record<BronzePiece, { itemId: ItemId; quarters: number }> = {
  quarter: { itemId: "broken_bronze_ring_quarter", quarters: 1 },
  half: { itemId: "broken_bronze_ring_half", quarters: 2 },
  ring: { itemId: "bronze_ring", quarters: 4 },
};

/**
 * Kaikki tavat koota täsmälleen yksi rengas, pienimmistä paloista alkaen: ehyt rengas säästyy, jos palat riittävät.
 * Palojen määrä (1–4) yksilöi tavan, joten kampanjaan riittää tallentaa pelkkä määrä.
 */
const RING_SETS: readonly (readonly BronzePiece[])[] = [
  ["quarter", "quarter", "quarter", "quarter"],
  ["half", "quarter", "quarter"],
  ["half", "half"],
  ["ring"],
];

/** Palat, joilla inventaariosta saa renkaan verran pronssia, tai null, jos pronssi ei riitä. */
export function bronzeRingPieces(inventory: Inventory): readonly BronzePiece[] | null {
  return RING_SETS.find((set) => (Object.keys(BRONZE_PIECES) as BronzePiece[]).every((piece) =>
    itemCount(inventory, BRONZE_PIECES[piece].itemId) >= set.filter((p) => p === piece).length)) ?? null;
}

/** Tallennettua palojen määrää vastaavat palat (tuntematon määrä = ehyt rengas). */
export function piecesByCount(count: number): readonly BronzePiece[] {
  return RING_SETS.find((set) => set.length === count) ?? ["ring"];
}

/** Ottaa renkaan verran pronssia atomisesti. null = pronssi ei riitä. */
export function tryTakeBronzeRing(inventory: Inventory): { inventory: Inventory; pieces: readonly BronzePiece[] } | null {
  const pieces = bronzeRingPieces(inventory);
  if (!pieces) return null;
  let current = inventory;
  for (const piece of pieces) {
    const next = tryRemoveItem(current, BRONZE_PIECES[piece].itemId, 1);
    if (!next) return null;
    current = next;
  }
  return { inventory: current, pieces };
}

/** Palat, joilla saa puolen renkaan verran pronssia: neljännekset ensin, ja ehyt rengas katkaistaan vain, jos muuta ei ole. */
export function halfRingPieces(inventory: Inventory): readonly BronzePiece[] | null {
  if (itemCount(inventory, BRONZE_PIECES.quarter.itemId) >= 2) return ["quarter", "quarter"];
  if (itemCount(inventory, BRONZE_PIECES.half.itemId) >= 1 || itemCount(inventory, BRONZE_PIECES.ring.itemId) >= 1) return ["half"];
  return null;
}

/** Ottaa puolen renkaan verran pronssia. Ehyestä renkaasta toinen puolikas jää pelaajalle. null = pronssi ei riitä. */
export function tryTakeHalfRing(inventory: Inventory): { inventory: Inventory; pieces: readonly BronzePiece[] } | null {
  const pieces = halfRingPieces(inventory);
  if (!pieces) return null;
  const { quarter, half, ring } = BRONZE_PIECES;
  const taken = pieces.length === 2 ? tryRemoveItem(inventory, quarter.itemId, 2) : tryRemoveItem(inventory, half.itemId, 1);
  if (taken) return { inventory: taken, pieces };
  const broken = tryRemoveItem(inventory, ring.itemId, 1);
  const rest = broken && tryAddItem(broken, half.itemId, 1);
  return rest ? { inventory: rest, pieces } : null;
}
