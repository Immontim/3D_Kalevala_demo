import { expect, test } from "vitest";
import { adjacent, arrowCell, gap, isSolved, shuffleBoard, slide, solvedBoard } from "./slidingPuzzleLogic";

test("a move cannot wrap rows, skip a tile or travel diagonally", () => {
  const board = [...solvedBoard];
  for (const cell of [14, 13, 12]) expect(slide(board, cell)).toBe(true);
  for (const cell of [11, 10, 9, 14, 12, 16, -1]) expect(slide(board, cell)).toBe(false);
  expect(adjacent(12)).toEqual([8, 13]);
  expect(isSolved(board)).toBe(false);
  for (const cell of [13, 14, 15]) expect(slide(board, cell)).toBe(true);
  expect(isSolved(board)).toBe(true);
});

test("arrow keys slide pieces in the indicated direction", () => {
  expect(arrowCell(6, "ArrowUp")).toBe(10);
  expect(arrowCell(6, "ArrowRight")).toBe(5);
  expect(arrowCell(6, "ArrowDown")).toBe(2);
  expect(arrowCell(6, "ArrowLeft")).toBe(7);
  expect(arrowCell(6, "Escape")).toBeUndefined();
});

test("the shuffle leaves all tiles present and at least 24 moves to solve", () => {
  let seed = 134;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (let trial = 0; trial < 30; trial++) {
    const board = shuffleBoard(random);
    const distance = board.reduce((sum, tile, cell) => tile === gap ? sum :
      sum + Math.abs(tile % 4 - cell % 4) + Math.abs(Math.floor(tile / 4) - Math.floor(cell / 4)), 0);
    expect(distance).toBe(24);

    expect(board.slice().sort((a, b) => a - b)).toEqual(solvedBoard);
  }
});
