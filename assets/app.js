const LEVELS = {
  easy: { label: "Kezdo", rows: 9, cols: 9, mines: 10 },
  medium: { label: "Kozepes", rows: 12, cols: 12, mines: 24 },
  hard: { label: "Halado", rows: 16, cols: 16, mines: 45 },
};

const boardEl = document.querySelector("#board");
const boardWrapEl = document.querySelector(".board-wrap");
const mineCountEl = document.querySelector("#mine-count");
const timerEl = document.querySelector("#timer");
const messageEl = document.querySelector("#message");
const faceButton = document.querySelector("#face-button");
const newGameButton = document.querySelector("#new-game-button");
const flagModeInput = document.querySelector("#flag-mode");
const difficultyButtons = [...document.querySelectorAll("[data-difficulty]")];

let state = createState("easy");
let timerId = null;
let touchTimer = null;
let longPressUsed = false;

function createState(levelKey) {
  const level = LEVELS[levelKey];
  return {
    levelKey,
    rows: level.rows,
    cols: level.cols,
    mines: level.mines,
    cells: [],
    started: false,
    finished: false,
    elapsed: 0,
    flags: 0,
    opened: 0,
  };
}

function reset(levelKey = state.levelKey) {
  stopTimer();
  state = createState(levelKey);
  state.cells = Array.from({ length: state.rows * state.cols }, (_, index) => ({
    index,
    mine: false,
    open: false,
    flagged: false,
    adjacent: 0,
  }));
  flagModeInput.checked = false;
  faceButton.textContent = "🙂";
  messageEl.textContent = "Erintes: felfedes. Hosszu nyomas: zaszlo.";
  updateDifficultyButtons();
  renderBoard();
  fitBoard();
  updateMetrics();
}

function renderBoard() {
  boardEl.innerHTML = "";
  boardEl.style.gridTemplateColumns = `repeat(${state.cols}, var(--cell))`;
  boardEl.setAttribute("aria-rowcount", state.rows);
  boardEl.setAttribute("aria-colcount", state.cols);

  const fragment = document.createDocumentFragment();
  state.cells.forEach((cell) => {
    const button = document.createElement("button");
    button.className = "cell";
    button.type = "button";
    button.dataset.index = String(cell.index);
    button.setAttribute("role", "gridcell");
    button.setAttribute("aria-label", cellLabel(cell));
    button.addEventListener("click", onCellClick);
    button.addEventListener("contextmenu", onCellContextMenu);
    button.addEventListener("touchstart", onCellTouchStart, { passive: true });
    button.addEventListener("touchend", onCellTouchEnd);
    button.addEventListener("touchcancel", clearTouchTimer);
    fragment.append(button);
  });
  boardEl.append(fragment);
}

function fitBoard() {
  const wrapRect = boardWrapEl.getBoundingClientRect();
  const boardGap = 3;
  const boardPadding = 14;
  const wrapPadding = 8;
  const maxCell = 48;
  const minCell = 18;
  const availableWidth = wrapRect.width - wrapPadding - boardPadding - boardGap * (state.cols - 1);
  const availableHeight = wrapRect.height - wrapPadding - boardPadding - boardGap * (state.rows - 1);
  const widthCell = availableWidth / state.cols;
  const heightCell = availableHeight > 0 ? availableHeight / state.rows : maxCell;
  const cellSize = Math.max(minCell, Math.min(maxCell, Math.floor(widthCell), Math.floor(heightCell)));

  boardEl.style.setProperty("--cell", `${cellSize}px`);
}

function paintBoard() {
  for (const cell of state.cells) {
    const button = boardEl.children[cell.index];
    button.className = "cell";
    button.textContent = "";
    button.removeAttribute("data-number");
    button.setAttribute("aria-label", cellLabel(cell));

    if (cell.open) {
      button.classList.add("is-open");
      if (cell.mine) {
        button.classList.add("is-mine");
        button.textContent = "✹";
      } else if (cell.adjacent > 0) {
        button.dataset.number = String(cell.adjacent);
        button.textContent = String(cell.adjacent);
      }
    } else if (cell.flagged) {
      button.classList.add("is-flagged");
      button.textContent = "⚑";
    }
  }
}

function onCellClick(event) {
  const index = Number(event.currentTarget.dataset.index);
  if (longPressUsed) {
    longPressUsed = false;
    return;
  }
  if (flagModeInput.checked) {
    toggleFlag(index);
    return;
  }
  openCell(index);
}

function onCellContextMenu(event) {
  event.preventDefault();
  toggleFlag(Number(event.currentTarget.dataset.index));
}

function onCellTouchStart(event) {
  clearTouchTimer();
  const index = Number(event.currentTarget.dataset.index);
  longPressUsed = false;
  touchTimer = window.setTimeout(() => {
    longPressUsed = true;
    toggleFlag(index);
    if (navigator.vibrate) {
      navigator.vibrate(20);
    }
  }, 430);
}

function onCellTouchEnd() {
  clearTouchTimer();
}

function clearTouchTimer() {
  if (touchTimer) {
    window.clearTimeout(touchTimer);
    touchTimer = null;
  }
}

function startGame(firstIndex) {
  placeMines(firstIndex);
  calculateAdjacency();
  state.started = true;
  timerId = window.setInterval(() => {
    state.elapsed += 1;
    updateMetrics();
  }, 1000);
}

function placeMines(firstIndex) {
  const blocked = new Set([firstIndex, ...neighbors(firstIndex)]);
  const candidates = state.cells
    .map((cell) => cell.index)
    .filter((index) => !blocked.has(index));

  for (let placed = 0; placed < state.mines; placed += 1) {
    const choice = Math.floor(Math.random() * candidates.length);
    const [index] = candidates.splice(choice, 1);
    state.cells[index].mine = true;
  }
}

function calculateAdjacency() {
  for (const cell of state.cells) {
    cell.adjacent = neighbors(cell.index).filter((index) => state.cells[index].mine).length;
  }
}

function openCell(index) {
  if (state.finished) return;
  const cell = state.cells[index];
  if (!cell || cell.open || cell.flagged) return;

  if (!state.started) {
    startGame(index);
  }

  if (cell.mine) {
    cell.open = true;
    lose();
    return;
  }

  floodOpen(index);
  paintBoard();
  updateMetrics();
  checkWin();
}

function floodOpen(startIndex) {
  const queue = [startIndex];
  const seen = new Set();

  while (queue.length > 0) {
    const index = queue.shift();
    if (seen.has(index)) continue;
    seen.add(index);

    const cell = state.cells[index];
    if (!cell || cell.open || cell.flagged || cell.mine) continue;

    cell.open = true;
    state.opened += 1;

    if (cell.adjacent === 0) {
      queue.push(...neighbors(index));
    }
  }
}

function toggleFlag(index) {
  if (state.finished) return;
  const cell = state.cells[index];
  if (!cell || cell.open) return;

  cell.flagged = !cell.flagged;
  state.flags += cell.flagged ? 1 : -1;
  messageEl.textContent = cell.flagged ? "Zaszlo elhelyezve." : "Zaszlo leveve.";
  paintBoard();
  updateMetrics();
}

function lose() {
  state.finished = true;
  stopTimer();
  faceButton.textContent = "😵";
  messageEl.textContent = "Bumm. Uj jatek?";
  state.cells.forEach((cell) => {
    if (cell.mine) cell.open = true;
  });
  paintBoard();
}

function checkWin() {
  const safeCells = state.rows * state.cols - state.mines;
  if (state.opened !== safeCells) return;

  state.finished = true;
  stopTimer();
  faceButton.textContent = "😎";
  messageEl.textContent = "Megvan! Minden aknat elkerultel.";
  state.cells.forEach((cell) => {
    if (cell.mine && !cell.flagged) {
      cell.flagged = true;
      state.flags += 1;
    }
  });
  paintBoard();
  updateMetrics();
}

function neighbors(index) {
  const row = Math.floor(index / state.cols);
  const col = index % state.cols;
  const result = [];

  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const nextRow = row + dr;
      const nextCol = col + dc;
      if (nextRow < 0 || nextCol < 0 || nextRow >= state.rows || nextCol >= state.cols) continue;
      result.push(nextRow * state.cols + nextCol);
    }
  }
  return result;
}

function updateMetrics() {
  mineCountEl.textContent = padNumber(Math.max(0, state.mines - state.flags));
  timerEl.textContent = padNumber(state.elapsed);
}

function updateDifficultyButtons() {
  difficultyButtons.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.difficulty === state.levelKey);
  });
}

function padNumber(value) {
  return String(Math.min(999, value)).padStart(3, "0");
}

function stopTimer() {
  if (timerId) {
    window.clearInterval(timerId);
    timerId = null;
  }
}

function cellLabel(cell) {
  if (cell.open && cell.mine) return "Akna";
  if (cell.open && cell.adjacent > 0) return `${cell.adjacent} szomszedos akna`;
  if (cell.open) return "Ures mezo";
  if (cell.flagged) return "Zaszlozott mezo";
  return "Fedett mezo";
}

difficultyButtons.forEach((button) => {
  button.addEventListener("click", () => reset(button.dataset.difficulty));
});

faceButton.addEventListener("click", () => reset());
newGameButton.addEventListener("click", () => reset());

window.addEventListener("resize", fitBoard);

if ("ResizeObserver" in window) {
  new ResizeObserver(fitBoard).observe(boardWrapEl);
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}

reset();
