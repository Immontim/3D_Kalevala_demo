import { getLanguage } from "./i18n";
import { adjacent, arrowCell, gap, isSolved, shuffleBoard, slide } from "./slidingPuzzleLogic";
import "./slidingPuzzle.css";

interface PuzzleOptions {
  seconds: number;
  onFinish: (solved: boolean) => void;
  image: string;
  title: string;
}

export function createSlidingPuzzle({ seconds, onFinish, image, title }: PuzzleOptions) {
  const fi = getLanguage() === "fi";
  const board = shuffleBoard();
  const panel = document.createElement("section");
  panel.className = "sliding-puzzle";
  panel.innerHTML = `
    <header><h2></h2><time></time></header>
    <div class="slide-track"><div></div></div>
    <div class="slide-play">
      <div class="slide-board"></div>
      <aside>
        <span>${fi ? "Malli" : "Pattern"}</span>
        <img alt="" draggable="false">
        <p>${fi ? "Siirrä pala tyhjään ruutuun." : "Slide a tile into the empty space."}</p>
        <strong>← ↑ ↓ →</strong>
        ${fi ? "Nuolinäppäimet tai hiiren napsautus" : "Arrow keys or mouse click"}
      </aside>
    </div>`;
  panel.querySelector("h2")!.textContent = title;
  panel.querySelector("img")!.src = image;
  const grid = panel.querySelector<HTMLElement>(".slide-board")!;
  const timer = panel.querySelector("time")!;
  const bar = panel.querySelector<HTMLElement>(".slide-track div")!;
  grid.style.setProperty("--picture", `url("${image}")`);
  let finished = false;

  function finish(success: boolean) {
    if (finished) return;
    finished = true;
    grid.inert = true;
    if (success) {
      grid.classList.add("complete");
      timer.textContent = fi ? "Valmis" : "Solved";
    }
    onFinish(success);
  }

  function move(cell: number) {
    if (finished || !slide(board, cell)) return;
    draw();
    if (isSolved(board)) finish(true);
  }

  const tiles = board.slice(0, gap).map((_, piece) => {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.style.backgroundPosition = `${piece % 4 * 100 / 3}% ${Math.floor(piece / 4) * 100 / 3}%`;
    tile.ariaLabel = (fi ? "Pala " : "Tile ") + (piece + 1);
    tile.addEventListener("click", () => move(board.indexOf(piece)));
    grid.append(tile);
    return tile;
  });

  function draw() {
    const movable = adjacent(board.indexOf(gap));
    board.forEach((piece, cell) => {
      if (piece === gap) return;
      const tile = tiles[piece];
      tile.style.transform = `translate(${cell % 4 * 100}%,${Math.floor(cell / 4) * 100}%)`;
      tile.disabled = !movable.includes(cell);
    });
  }

  function update(remainingSeconds: number, duration = seconds) {
    if (finished) return;
    const left = Math.max(0, Math.ceil(remainingSeconds));
    const label = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
    if (timer.textContent !== label) {
      timer.textContent = label;
      panel.classList.toggle("urgent", left <= 10);
    }
    bar.style.transform = `scaleX(${left ? Math.min(1, remainingSeconds / duration) : 0})`;
    if (!left) finish(false);
  }

  draw();
  document.body.append(panel);
  update(seconds);
  return {
    update,
    key(key: string) {
      const cell = arrowCell(board.indexOf(gap), key);
      if (cell === undefined) return false;
      move(cell);
      return true;
    },
    dispose() {
      finished = true;
      panel.remove();
    },
  };
}
