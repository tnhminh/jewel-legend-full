/**
 * Match-3 board engine
 * cell: null | { color, special, ice, stone, id, fall, pop, scale, hx, hy }
 * special: null | 'row' | 'col' | 'bomb' | 'rainbow'
 */
(function (global) {
  let _uid = 1;
  const nextId = () => _uid++;

  function createBoard(level) {
    const { cols, rows, colors, ice, stone, holes, iceLayers } = level;
    const holeSet = new Set(holes || []);
    const iceSet = new Set(ice || []);
    const stoneSet = new Set(stone || []);
    const layers = iceLayers || {};
    const grid = [];

    for (let r = 0; r < rows; r++) {
      grid[r] = [];
      for (let c = 0; c < cols; c++) {
        const key = r + "," + c;
        if (holeSet.has(key)) {
          grid[r][c] = { hole: true };
          continue;
        }
        if (stoneSet.has(key)) {
          grid[r][c] = {
            id: nextId(),
            color: -1,
            special: null,
            ice: 0,
            stone: 1,
            fall: 0,
            pop: 0,
            scale: 1,
            hx: 0,
            hy: 0,
          };
          continue;
        }
        let color;
        do {
          color = Math.floor(Math.random() * colors);
        } while (wouldMatchAt(grid, r, c, color, cols, rows));

        grid[r][c] = {
          id: nextId(),
          color,
          special: null,
          ice: iceSet.has(key) ? layers[key] || 1 : 0,
          stone: 0,
          fall: 0,
          pop: 0,
          scale: 1,
          hx: 0,
          hy: 0,
        };
      }
    }
    return { grid, cols, rows, colors, holeSet };
  }

  function wouldMatchAt(grid, r, c, color, cols, rows) {
    // horizontal
    if (c >= 2) {
      const a = grid[r][c - 1];
      const b = grid[r][c - 2];
      if (a && b && !a.hole && !b.hole && !a.stone && !b.stone && a.color === color && b.color === color) return true;
    }
    // vertical
    if (r >= 2) {
      const a = grid[r - 1] && grid[r - 1][c];
      const b = grid[r - 2] && grid[r - 2][c];
      if (a && b && !a.hole && !b.hole && !a.stone && !b.stone && a.color === color && b.color === color) return true;
    }
    return false;
  }

  function inBounds(board, r, c) {
    return r >= 0 && c >= 0 && r < board.rows && c < board.cols;
  }

  function isPlayable(cell) {
    return cell && !cell.hole && !cell.stone;
  }

  function isJewel(cell) {
    return cell && !cell.hole && !cell.stone && (cell.color >= 0 || cell.color === -2 || cell.special === "rainbow");
  }

  function sameColor(a, b) {
    if (!a || !b || a.hole || b.hole || a.stone || b.stone) return false;
    if (a.color < 0 || b.color < 0) return false; // rainbow / invalid
    if (a.special === "rainbow" || b.special === "rainbow") return false;
    return a.color === b.color;
  }

  /** Find all match groups (3+) */
  function findMatches(board) {
    const { grid, rows, cols } = board;
    const matched = new Set();
    const groups = [];

    // rows
    for (let r = 0; r < rows; r++) {
      let run = 1;
      for (let c = 1; c <= cols; c++) {
        const cur = c < cols ? grid[r][c] : null;
        const prev = grid[r][c - 1];
        if (c < cols && sameColor(cur, prev)) {
          run++;
        } else {
          if (run >= 3 && isJewel(prev)) {
            const cells = [];
            for (let k = 0; k < run; k++) {
              const cc = c - 1 - k;
              cells.push([r, cc]);
              matched.add(r + "," + cc);
            }
            groups.push({ cells, color: prev.color, dir: "h", len: run });
          }
          run = 1;
        }
      }
    }

    // cols
    for (let c = 0; c < cols; c++) {
      let run = 1;
      for (let r = 1; r <= rows; r++) {
        const cur = r < rows ? grid[r][c] : null;
        const prev = grid[r - 1][c];
        if (r < rows && sameColor(cur, prev)) {
          run++;
        } else {
          if (run >= 3 && isJewel(prev)) {
            const cells = [];
            for (let k = 0; k < run; k++) {
              const rr = r - 1 - k;
              cells.push([rr, c]);
              matched.add(rr + "," + c);
            }
            groups.push({ cells, color: prev.color, dir: "v", len: run });
          }
          run = 1;
        }
      }
    }

    return { matched, groups };
  }

  /** Determine special gem type from match pattern at focus cell */
  function specialFromGroups(groups, focusR, focusC) {
    // Collect all matched cells that include focus
    const related = groups.filter((g) =>
      g.cells.some(([r, c]) => r === focusR && c === focusC)
    );
    if (!related.length) {
      // any group containing a 5+ or L/T
      return specialFromAllGroups(groups, focusR, focusC);
    }

    const hasH = related.some((g) => g.dir === "h");
    const hasV = related.some((g) => g.dir === "v");
    const maxLen = Math.max(...related.map((g) => g.len));
    const color = related[0].color;

    if (maxLen >= 5) return { type: "rainbow", color };
    if (hasH && hasV) return { type: "bomb", color };
    if (maxLen === 4) {
      const g = related.find((x) => x.len === 4) || related[0];
      return { type: g.dir === "h" ? "col" : "row", color }; // 4 horiz -> vertical rocket feel: clear col? Classic: 4 in row creates rocket in that orientation
    }
    return null;
  }

  function specialFromAllGroups(groups, fr, fc) {
    // Pick best special for any group; place near fr,fc if possible
    let best = null;
    for (const g of groups) {
      if (g.len >= 5) best = { type: "rainbow", color: g.color, cells: g.cells };
      else if (g.len === 4 && (!best || best.type !== "rainbow")) {
        best = {
          type: g.dir === "h" ? "row" : "col",
          color: g.color,
          cells: g.cells,
        };
      }
    }
    // L/T: cell in both H and V groups
    const cellDirs = new Map();
    for (const g of groups) {
      for (const [r, c] of g.cells) {
        const k = r + "," + c;
        if (!cellDirs.has(k)) cellDirs.set(k, new Set());
        cellDirs.get(k).add(g.dir);
      }
    }
    for (const [k, dirs] of cellDirs) {
      if (dirs.has("h") && dirs.has("v")) {
        const [r, c] = k.split(",").map(Number);
        const color = groups[0].color;
        return { type: "bomb", color, r, c };
      }
    }
    if (best) {
      const [r, c] = best.cells[Math.floor(best.cells.length / 2)];
      return { type: best.type, color: best.color, r, c };
    }
    return null;
  }

  function resolveSpecialPlacement(groups, swapA, swapB) {
    // Prefer placing special on the swapped cell that is part of the match
    const candidates = [];
    for (const g of groups) {
      if (g.len >= 5) {
        candidates.push({ priority: 3, type: "rainbow", color: g.color, cells: g.cells });
      } else if (g.len === 4) {
        candidates.push({
          priority: 1,
          type: g.dir === "h" ? "row" : "col",
          color: g.color,
          cells: g.cells,
        });
      }
    }
    // L/T bomb
    const inH = new Set();
    const inV = new Set();
    for (const g of groups) {
      for (const [r, c] of g.cells) {
        (g.dir === "h" ? inH : inV).add(r + "," + c);
      }
    }
    for (const k of inH) {
      if (inV.has(k)) {
        const [r, c] = k.split(",").map(Number);
        const cell = groups[0] && groups.find((g) => g.cells.some(([rr, cc]) => rr === r && cc === c));
        const color = cell ? cell.color : 0;
        candidates.push({ priority: 2, type: "bomb", color, cells: [[r, c]], fixed: true, r, c });
      }
    }

    if (!candidates.length) return null;
    candidates.sort((a, b) => b.priority - a.priority);
    const best = candidates[0];

    let r, c;
    if (best.fixed) {
      r = best.r;
      c = best.c;
    } else {
      const cells = best.cells;
      // Prefer swap positions
      const prefer = [];
      if (swapA) prefer.push(swapA);
      if (swapB) prefer.push(swapB);
      let placed = null;
      for (const p of prefer) {
        if (cells.some(([rr, cc]) => rr === p[0] && cc === p[1])) {
          placed = p;
          break;
        }
      }
      if (!placed) placed = cells[Math.floor(cells.length / 2)];
      r = placed[0];
      c = placed[1];
    }
    return { type: best.type, color: best.color, r, c };
  }

  /**
   * Clear matched cells, create specials, damage blockers.
   * Returns { cleared: [[r,c,color,special]], specialsCreated, score }
   */
  function clearMatches(board, groups, matched, swapA, swapB, detonateExtras) {
    const { grid } = board;
    const cleared = [];
    const specialPos = resolveSpecialPlacement(groups, swapA, swapB);
    const skipClear = specialPos ? specialPos.r + "," + specialPos.c : null;

    // Also detonate specials that were in the match
    const toDetonate = new Set(detonateExtras || []);
    for (const key of matched) {
      const [r, c] = key.split(",").map(Number);
      const cell = grid[r][c];
      if (isJewel(cell) && cell.special) {
        toDetonate.add(key);
      }
    }

    // Expand detonations
    const explode = new Set(matched);
    const queue = [...toDetonate];
    while (queue.length) {
      const key = queue.pop();
      const [r, c] = key.split(",").map(Number);
      const cell = grid[r][c];
      if (!cell || cell.hole) continue;
      const sp = cell.special;
      if (sp === "row") {
        for (let cc = 0; cc < board.cols; cc++) {
          const k = r + "," + cc;
          if (!explode.has(k)) {
            explode.add(k);
            const o = grid[r][cc];
            if (o && o.special && k !== key) queue.push(k);
          }
        }
      } else if (sp === "col") {
        for (let rr = 0; rr < board.rows; rr++) {
          const k = rr + "," + c;
          if (!explode.has(k)) {
            explode.add(k);
            const o = grid[rr][c];
            if (o && o.special && k !== key) queue.push(k);
          }
        }
      } else if (sp === "bomb") {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const rr = r + dr, cc = c + dc;
            if (!inBounds(board, rr, cc)) continue;
            const k = rr + "," + cc;
            if (!explode.has(k)) {
              explode.add(k);
              const o = grid[rr][cc];
              if (o && o.special && k !== key) queue.push(k);
            }
          }
        }
      } else if (sp === "rainbow") {
        // handled separately with color
      }
    }

    let score = 0;
    const colorCounts = {};

    for (const key of explode) {
      const [r, c] = key.split(",").map(Number);
      const cell = grid[r][c];
      if (!cell || cell.hole) continue;

      // Damage adjacent ice/stone when clearing neighbor? ice on cell first
      if (cell.stone) {
        cell.stone = 0;
        // convert to random jewel
        cell.color = Math.floor(Math.random() * board.colors);
        cell.id = nextId();
        cell.special = null;
        score += 50;
        cleared.push({ r, c, kind: "stone" });
        continue;
      }

      if (cell.ice > 0) {
        cell.ice -= 1;
        score += 30;
        cleared.push({ r, c, kind: "ice" });
        // Ice absorbs the hit; jewel stays until ice is fully gone on a later hit
        continue;
      }

      if (skipClear === key && specialPos && isJewel(cell)) {
        // Convert to special instead of clearing
        cell.special = specialPos.type;
        if (specialPos.type === "rainbow") cell.color = -2;
        cell.scale = 1.25;
        score += 100;
        cleared.push({ r, c, kind: "special", special: specialPos.type, color: cell.color });
        continue;
      }

      if (isJewel(cell) || cell.color === -2) {
        const col = cell.color;
        if (col >= 0) colorCounts[col] = (colorCounts[col] || 0) + 1;
        score += cell.special ? 80 : 40;
        cleared.push({
          r,
          c,
          kind: "jewel",
          color: cell.color,
          special: cell.special,
        });
        grid[r][c] = null;
      }
    }

    // Damage blockers adjacent to cleared jewels
    damageAdjacentBlockers(board, explode);

    return { cleared, score, colorCounts, specialPos };
  }

  function damageAdjacentBlockers(board, explodeKeys) {
    const { grid, rows, cols } = board;
    const adj = new Set();
    for (const key of explodeKeys) {
      const [r, c] = key.split(",").map(Number);
      for (const [dr, dc] of [[0,1],[0,-1],[1,0],[-1,0]]) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && cc >= 0 && rr < rows && cc < cols) adj.add(rr + "," + cc);
      }
    }
    for (const key of adj) {
      if (explodeKeys.has(key)) continue;
      const [r, c] = key.split(",").map(Number);
      const cell = grid[r][c];
      if (!cell || cell.hole) continue;
      if (cell.stone) {
        cell.stone = 0;
        cell.color = Math.floor(Math.random() * board.colors);
        cell.id = nextId();
        cell.special = null;
      } else if (cell.ice > 0) {
        cell.ice -= 1;
      }
    }
  }

  /** Activate rainbow: clear all of color */
  function activateRainbow(board, r, c, targetColor) {
    const { grid, rows, cols } = board;
    const keys = new Set();
    keys.add(r + "," + c);
    if (targetColor < 0) {
      // pick most common color
      const counts = {};
      for (let rr = 0; rr < rows; rr++) {
        for (let cc = 0; cc < cols; cc++) {
          const cell = grid[rr][cc];
          if (isJewel(cell) && cell.color >= 0) {
            counts[cell.color] = (counts[cell.color] || 0) + 1;
          }
        }
      }
      let best = 0, bestN = -1;
      for (const [col, n] of Object.entries(counts)) {
        if (n > bestN) { bestN = n; best = +col; }
      }
      targetColor = best;
    }
    for (let rr = 0; rr < rows; rr++) {
      for (let cc = 0; cc < cols; cc++) {
        const cell = grid[rr][cc];
        if (isJewel(cell) && cell.color === targetColor) keys.add(rr + "," + cc);
      }
    }
    return keys;
  }

  function applyGravity(board) {
    const { grid, rows, cols, colors } = board;
    const moves = [];

    for (let c = 0; c < cols; c++) {
      let write = rows - 1;
      for (let r = rows - 1; r >= 0; r--) {
        const cell = grid[r][c];
        if (cell && cell.hole) {
          write = r - 1;
          continue;
        }
        if (cell && cell.stone) {
          write = r - 1;
          continue;
        }
        if (cell) {
          if (r !== write) {
            grid[write][c] = cell;
            grid[r][c] = null;
            cell.fall = (cell.fall || 0) + (write - r);
            moves.push({ id: cell.id, fromR: r, toR: write, c });
          }
          write--;
        }
      }
      // spawn new
      for (let r = write; r >= 0; r--) {
        if (grid[r][c] && grid[r][c].hole) continue;
        if (grid[r][c] && grid[r][c].stone) continue;
        const color = Math.floor(Math.random() * colors);
        const cell = {
          id: nextId(),
          color,
          special: null,
          ice: 0,
          stone: 0,
          fall: write + 1 + (write - r), // visual fall distance
          pop: 0,
          scale: 1,
          hx: 0,
          hy: 0,
        };
        // count empty slots below for fall
        let dist = 0;
        for (let rr = r + 1; rr < rows; rr++) {
          if (!grid[rr][c] || (!grid[rr][c].hole && !grid[rr][c].stone && grid[rr][c] === cell)) break;
        }
        cell.fall = (write - r) + 1 + Math.random() * 0.2;
        grid[r][c] = cell;
        moves.push({ id: cell.id, fromR: -1 - (write - r), toR: r, c, spawn: true });
      }
    }
    return moves;
  }

  // Fix applyGravity - my spawn logic is messy. Let me rewrite more carefully.
  function applyGravityFixed(board) {
    const { grid, rows, cols, colors } = board;
    const moves = [];

    for (let c = 0; c < cols; c++) {
      // Collect non-hole cells from bottom, keeping stones as fixed barriers
      // Process column in segments separated by holes/stones
      let segmentEnd = rows - 1;
      while (segmentEnd >= 0) {
        // skip holes going up
        while (segmentEnd >= 0 && grid[segmentEnd][c] && grid[segmentEnd][c].hole) {
          segmentEnd--;
        }
        if (segmentEnd < 0) break;

        // find segment start (above stones/holes)
        let segmentStart = segmentEnd;
        while (segmentStart >= 0) {
          const cell = grid[segmentStart][c];
          if (cell && (cell.hole || cell.stone)) break;
          segmentStart--;
        }
        segmentStart++; // first playable row in segment

        // If stone at segmentEnd boundary handling:
        // Actually stones block - segment is between blockers
        // Collect jewels in segment
        const jewels = [];
        for (let r = segmentStart; r <= segmentEnd; r++) {
          const cell = grid[r][c];
          if (cell && cell.stone) {
            // shouldn't happen inside
          } else if (cell && !cell.hole) {
            jewels.push(cell);
            grid[r][c] = null;
          } else if (!cell) {
            // empty
          }
        }

        // Place from bottom
        let r = segmentEnd;
        // if segmentEnd has stone, already handled by not including
        for (let i = jewels.length - 1; i >= 0; i--) {
          while (r >= segmentStart && grid[r][c] && (grid[r][c].hole || grid[r][c].stone)) r--;
          if (r < segmentStart) break;
          const cell = jewels[i];
          const fromR = cell._tmpR;
          grid[r][c] = cell;
          cell.fall = 0;
          moves.push({ id: cell.id, toR: r, c });
          r--;
        }

        // Fill empties from top of segment
        for (let rr = segmentStart; rr <= segmentEnd; rr++) {
          if (grid[rr][c] && (grid[rr][c].hole || grid[rr][c].stone)) continue;
          if (!grid[rr][c]) {
            const color = Math.floor(Math.random() * colors);
            const cell = {
              id: nextId(),
              color,
              special: null,
              ice: 0,
              stone: 0,
              fall: (segmentEnd - rr) + 2,
              pop: 0,
              scale: 1,
              hx: 0,
              hy: 0,
            };
            grid[rr][c] = cell;
            moves.push({ id: cell.id, toR: rr, c, spawn: true, fall: cell.fall });
          }
        }

        // move above this segment
        // if stone at segmentStart-1
        if (segmentStart - 1 >= 0 && grid[segmentStart - 1][c] && grid[segmentStart - 1][c].stone) {
          segmentEnd = segmentStart - 2;
        } else {
          segmentEnd = segmentStart - 1;
        }
      }
    }
    return moves;
  }

  /** Gravity: jewels fall down; stones & holes stay fixed; empty slots refill */
  function gravity(board) {
    const { grid, rows, cols, colors } = board;

    for (let c = 0; c < cols; c++) {
      const newCol = new Array(rows).fill(null);

      for (let r = 0; r < rows; r++) {
        const cell = grid[r][c];
        if (cell && (cell.hole || cell.stone)) newCol[r] = cell;
      }

      let write = rows - 1;
      for (let r = rows - 1; r >= 0; r--) {
        if (newCol[r] && (newCol[r].hole || newCol[r].stone)) {
          write = r - 1;
          continue;
        }
        const cell = grid[r][c];
        if (cell && !cell.hole && !cell.stone) {
          while (write >= 0 && newCol[write] && (newCol[write].hole || newCol[write].stone)) {
            write--;
          }
          if (write >= 0) {
            const fallDist = write - r;
            newCol[write] = cell;
            cell.fall = fallDist > 0 ? fallDist : 0;
            write--;
          }
        }
      }

      // Spawn new jewels into remaining empty slots (from top)
      let spawnDepth = 1;
      for (let r = 0; r < rows; r++) {
        if (newCol[r] === null) {
          newCol[r] = {
            id: nextId(),
            color: Math.floor(Math.random() * colors),
            special: null,
            ice: 0,
            stone: 0,
            fall: spawnDepth + r * 0.01,
            pop: 0,
            scale: 1,
            hx: 0,
            hy: 0,
          };
          spawnDepth++;
        }
      }

      for (let r = 0; r < rows; r++) grid[r][c] = newCol[r];
    }
  }

  function swapCells(board, r1, c1, r2, c2) {
    const { grid } = board;
    const a = grid[r1][c1];
    const b = grid[r2][c2];
    if (!a || !b || a.hole || b.hole || a.stone || b.stone) return false;
    grid[r1][c1] = b;
    grid[r2][c2] = a;
    return true;
  }

  function adjacent(r1, c1, r2, c2) {
    return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
  }

  /** Find a valid hint move */
  function findHint(board) {
    const { rows, cols, grid } = board;
    const dirs = [[0, 1], [1, 0]];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!isJewel(grid[r][c]) && !(grid[r][c] && grid[r][c].special === "rainbow")) continue;
        for (const [dr, dc] of dirs) {
          const r2 = r + dr, c2 = c + dc;
          if (!inBounds(board, r2, c2)) continue;
          if (!isPlayable(grid[r2][c2]) && !(grid[r2][c2] && grid[r2][c2].special === "rainbow")) continue;
          if (grid[r2][c2].stone || grid[r2][c2].hole) continue;

          swapCells(board, r, c, r2, c2);
          const { matched } = findMatches(board);
          // special + anything
          const a = grid[r][c], b = grid[r2][c2];
          const specialSwap =
            (a && a.special) || (b && b.special) ||
            (a && a.color === -2) || (b && b.color === -2);
          swapCells(board, r, c, r2, c2);

          if (matched.size >= 3 || specialSwap) {
            return { r1: r, c1: c, r2, c2 };
          }
        }
      }
    }
    return null;
  }

  function shuffle(board) {
    const { grid, rows, cols } = board;
    const jewels = [];
    const positions = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = grid[r][c];
        if (isJewel(cell) || (cell && cell.color === -2)) {
          jewels.push({
            color: cell.color,
            special: cell.special,
          });
          positions.push([r, c]);
        }
      }
    }
    // Fisher-Yates
    for (let i = jewels.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [jewels[i], jewels[j]] = [jewels[j], jewels[i]];
    }
    positions.forEach(([r, c], i) => {
      const cell = grid[r][c];
      cell.color = jewels[i].color;
      cell.special = jewels[i].special;
      cell.id = nextId();
    });
  }

  function countIce(board) {
    let n = 0;
    for (const row of board.grid) {
      for (const cell of row) {
        if (cell && cell.ice > 0) n += cell.ice;
      }
    }
    return n;
  }

  function countStone(board) {
    let n = 0;
    for (const row of board.grid) {
      for (const cell of row) {
        if (cell && cell.stone) n++;
      }
    }
    return n;
  }

  function hammerAt(board, r, c) {
    const cell = board.grid[r][c];
    if (!cell || cell.hole) return null;
    if (cell.stone) {
      cell.stone = 0;
      cell.color = Math.floor(Math.random() * board.colors);
      cell.id = nextId();
      return { kind: "stone", r, c };
    }
    if (cell.ice > 0) {
      cell.ice = 0;
    }
    const info = { kind: "jewel", r, c, color: cell.color, special: cell.special };
    board.grid[r][c] = null;
    return info;
  }

  function placeSpecial(board, r, c, type) {
    const cell = board.grid[r][c];
    if (!isJewel(cell) && !(cell && !cell.hole && !cell.stone)) return false;
    if (!cell || cell.hole || cell.stone) return false;
    cell.special = type;
    if (type === "rainbow") cell.color = -2;
    return true;
  }

  global.JL_BOARD = {
    createBoard,
    findMatches,
    clearMatches,
    gravity,
    swapCells,
    adjacent,
    findHint,
    shuffle,
    countIce,
    countStone,
    hammerAt,
    placeSpecial,
    activateRainbow,
    isJewel,
    isPlayable,
    inBounds,
  };
})(typeof window !== "undefined" ? window : globalThis);
