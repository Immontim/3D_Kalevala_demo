const side = 4;
export const gap = side * side - 1;
export const solvedBoard = Array.from({ length: gap + 1 }, (_, index) => index);

export function isSolved(board: readonly number[]) {
  return board.every((piece, index) => piece === index);
}

export function adjacent(index: number) {
  const column = index % side;
  return [index - side, index + side, column ? index - 1 : -1,
    column < side - 1 ? index + 1 : -1].filter(cell => cell >= 0 && cell <= gap);
}

export function slide(board: number[], cell: number) {
  const empty = board.indexOf(gap);
  if (!adjacent(empty).includes(cell)) return false;
  board[empty] = board[cell];
  board[cell] = gap;
  return true;
}

// The arrow indicates the direction in which the piece travels.
export function arrowCell(empty: number, key: string) {
  switch (key) {
    case 'ArrowUp': return empty + side;
    case 'ArrowDown': return empty - side;
    case 'ArrowLeft': return empty + 1;
    case 'ArrowRight': return empty - 1;
    default: return undefined;
  }
}

// Each step increases the Manhattan lower bound by exactly one. This
// makes the shortest solution as long as the shuffle even on a lucky draw.
export function shuffleBoard(random = Math.random) {
  let best = solvedBoard;
  let longest = 0;
  for (let attempt = 0; attempt < 16; attempt++) {
    const board = [...solvedBoard];
    for (let step = 1; step <= 24; step++) {
      const empty = board.indexOf(gap);
      const choices = adjacent(empty).filter(cell => {
        const axis = Math.abs(empty - cell) === 1 ? 1 : side;
        const goal = Math.floor(board[cell] / axis) % side;
        const current = Math.floor(cell / axis) % side;
        return (empty - cell) * (current - goal) >= 0;
      });
      if (!choices.length) break;
      slide(board, choices[Math.floor(random() * choices.length)]);
      if (step > longest) {
        best = board;
        longest = step;
      }
      if (step === 24) return board;
    }
  }
  return best;
}
