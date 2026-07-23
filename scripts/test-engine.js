/** CI smoke test for board engine */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const ctx = { console, Math, JSON, performance: { now: Date.now } };
ctx.window = ctx;
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, "js/levels.js"), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(root, "js/board.js"), "utf8"), ctx);

const B = ctx.JL_BOARD;
const L = ctx.JL_LEVELS;
if (L.TOTAL < 100) throw new Error("Expected 100 levels, got " + L.TOTAL);

for (let id = 1; id <= 100; id++) {
  const level = L.getLevel(id);
  const board = B.createBoard(level);
  let g = 0;
  while (B.findMatches(board).matched.size >= 3 && g++ < 50) {
    for (const key of B.findMatches(board).matched) {
      const [r, c] = key.split(",").map(Number);
      const cell = board.grid[r][c];
      if (B.isJewel(cell) && cell.color >= 0) cell.color = Math.floor(Math.random() * board.colors);
    }
  }
  for (let r = 0; r < board.rows; r++) {
    for (let c = 0; c < board.cols; c++) {
      if (board.grid[r][c] == null) throw new Error("null cell " + id);
    }
  }
  // gravity integrity
  B.gravity(board);
  for (let r = 0; r < board.rows; r++) {
    for (let c = 0; c < board.cols; c++) {
      if (board.grid[r][c] == null) throw new Error("null after gravity " + id);
    }
  }
}

console.log("OK · levels:", L.TOTAL, "· worlds:", L.WORLDS.length);
