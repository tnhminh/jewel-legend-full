/**
 * Game controller + canvas renderer
 */
(function (global) {
  const B = () => global.JL_BOARD;
  const A = () => global.JL_AUDIO;
  const FX = () => global.JL_FX;

  const GEM_COLORS = [
    { main: "#ff3d68", light: "#ffc2d0", mid: "#ff6b8a", dark: "#b01040", deep: "#6a0828", glow: "rgba(255,61,104,0.65)" },
    { main: "#2ec8f0", light: "#d0f6ff", mid: "#5ed8f8", dark: "#0678a8", deep: "#034a6a", glow: "rgba(46,200,240,0.65)" },
    { main: "#3ddc8a", light: "#c8ffe0", mid: "#6eecab", dark: "#1a8a52", deep: "#0c5432", glow: "rgba(61,220,138,0.65)" },
    { main: "#ffd000", light: "#fff4b0", mid: "#ffe44a", dark: "#d49200", deep: "#8a5a00", glow: "rgba(255,208,0,0.65)" },
    { main: "#c43dff", light: "#efd0ff", mid: "#d97aff", dark: "#7a12b8", deep: "#4a0870", glow: "rgba(196,61,255,0.65)" },
    { main: "#ff8c1a", light: "#ffe0b8", mid: "#ffb04a", dark: "#c45a00", deep: "#7a3400", glow: "rgba(255,140,26,0.65)" },
  ];

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      // 2D ctx is lazy — only if Board3D unavailable (WebGL owns canvas otherwise)
      this.ctx = null;
      this.board3d = null;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.state = "idle"; // idle | anim | resolving
      this.board = null;
      this.level = null;
      this.selected = null;
      this.score = 0;
      this.moves = 0;
      this.goals = [];
      this.combo = 0;
      this.anim = [];
      this.hint = null;
      this.hintTimer = 0;
      this.activeBooster = null;
      this.inputLocked = false;
      this.swapFrom = null;
      this.pointer = null;
      this.onUpdate = null;
      this.onWin = null;
      this.onLose = null;
      this.settings = { sound: true, haptic: true, hint: true };
      this._raf = null;
      this._lastT = 0;
      this.cellSize = 0;
      this.pad = 4;
      this.collectFlash = {};
      this.cssW = 100;
      this.cssH = 100;
      // Prefer 3D until init settles (avoid grabbing 2D context before WebGL)
      this.waiting3d = true;

      this._bindInput();
    }

    /** Attach live 3D board renderer (GLB gems) */
    setBoard3D(b3d) {
      this.waiting3d = false;
      this.board3d = b3d || null;
      if (this.board3d && this.board) {
        this.board3d.setBoard(this.board);
        this.board3d.resize(this.cssW, this.cssH);
        this.board3d.start();
        this._viewSync();
      } else if (!this.board3d) {
        // fallback 2D path
        this._ensure2d();
        this.resize();
      }
    }

    _viewSync() {
      if (!this.board3d) return;
      this.board3d.setSelection(this.selected);
      this.board3d.setHint(this.hint);
      this.board3d.setBooster(!!this.activeBooster);
      this.board3d.refresh();
    }

    _ensure2d() {
      if (this.board3d || this.waiting3d) return false;
      if (!this.ctx) {
        try {
          this.ctx = this.canvas.getContext("2d", { alpha: false });
        } catch (_) {
          return false;
        }
      }
      return !!this.ctx;
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      // Fallback when layout not ready (hidden screen / first paint)
      let w = rect.width;
      let h = rect.height;
      if (w < 32 || h < 32) {
        const parent = this.canvas.parentElement;
        const pr = parent ? parent.getBoundingClientRect() : null;
        w = Math.max(w, pr && pr.width > 32 ? pr.width - 16 : 0);
        h = Math.max(h, pr && pr.height > 32 ? pr.height - 16 : 0);
      }
      if (w < 32 || h < 32) {
        const vw = Math.min(typeof window !== "undefined" ? window.innerWidth : 360, 420);
        w = Math.max(w, vw - 24);
        h = w;
      }
      w = Math.max(64, w);
      h = Math.max(64, h);
      this.cssW = w;
      this.cssH = h;
      if (this.board) {
        this.cellSize = Math.min(w, h) / Math.max(this.board.cols, this.board.rows);
      }
      if (this.board3d) {
        this.board3d.resize(w, h);
      } else if (this._ensure2d()) {
        this.canvas.width = Math.round(w * this.dpr);
        this.canvas.height = Math.round(h * this.dpr);
        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      }
    }

    startLevel(level) {
      this.level = level;
      this.board = B().createBoard(level);
      this.score = 0;
      this.moves = level.moves;
      this.goals = level.goals.map((g) => ({ ...g, current: 0 }));
      // ice/stone goals track remaining
      this.goals.forEach((g) => {
        if (g.type === "ice") g.current = 0;
        if (g.type === "stone") g.current = 0;
      });
      this.selected = null;
      this.combo = 0;
      this.bestCombo = 0;
      this.anim = [];
      this.hint = null;
      this.hintTimer = 0;
      this.activeBooster = null;
      this.inputLocked = false;
      this.state = "idle";
      this.pendingPreBoost = null;
      this.resize();
      // ensure no opening matches
      this._stabilizeBoard();
      // ensure at least one move exists
      let guard = 0;
      while (!B().findHint(this.board) && guard++ < 12) {
        B().shuffle(this.board);
        this._stabilizeBoard();
      }
      if (this.pendingPreBoost) {
        this._applyPreBoost(this.pendingPreBoost);
        this.pendingPreBoost = null;
      }
      if (this.board3d) {
        this.board3d.setBoard(this.board);
        this.board3d.resize(this.cssW, this.cssH);
        this.board3d.start();
        this._viewSync();
      }
      this._notify();
      this._loop(true);
    }

    setPreBoost(pb) {
      this.pendingPreBoost = pb;
    }

    _randomJewelSpots() {
      const spots = [];
      for (let r = 0; r < this.board.rows; r++) {
        for (let c = 0; c < this.board.cols; c++) {
          const cell = this.board.grid[r][c];
          if (B().isJewel(cell) && cell.color >= 0 && !cell.special && !cell.ice && !cell.stone) {
            spots.push([r, c]);
          }
        }
      }
      return spots;
    }

    _applyPreBoost(pb) {
      if (!pb || !this.board) return;
      if (pb.rocket && global.JL_SAVE.useBooster("rocket")) {
        const spots = this._randomJewelSpots();
        if (spots.length) {
          const [r, c] = spots[Math.floor(Math.random() * spots.length)];
          B().placeSpecial(this.board, r, c, "row");
        }
      }
      if (pb.bomb && global.JL_SAVE.useBooster("bomb")) {
        const spots = this._randomJewelSpots();
        if (spots.length) {
          const [r, c] = spots[Math.floor(Math.random() * spots.length)];
          B().placeSpecial(this.board, r, c, "bomb");
        }
      }
      if (pb.hammer && global.JL_SAVE.useBooster("hammer")) {
        const spots = this._randomJewelSpots();
        if (spots.length) {
          const [r, c] = spots[Math.floor(Math.random() * spots.length)];
          B().hammerAt(this.board, r, c);
          B().gravity(this.board);
        }
      }
    }

    _stabilizeBoard() {
      let guard = 0;
      while (guard++ < 30) {
        const { matched } = B().findMatches(this.board);
        if (matched.size < 3) break;
        for (const key of matched) {
          const [r, c] = key.split(",").map(Number);
          const cell = this.board.grid[r][c];
          if (B().isJewel(cell)) {
            cell.color = Math.floor(Math.random() * this.board.colors);
          }
        }
      }
    }

    _notify() {
      if (this.onUpdate) this.onUpdate(this.getHud());
    }

    getHud() {
      const iceLeft = B().countIce(this.board);
      const stoneLeft = B().countStone(this.board);
      const goals = this.goals.map((g) => {
        if (g.type === "ice") {
          return { ...g, current: Math.max(0, g.target - iceLeft), done: iceLeft <= 0 };
        }
        if (g.type === "stone") {
          return { ...g, current: Math.max(0, g.target - stoneLeft), done: stoneLeft <= 0 };
        }
        if (g.type === "score") {
          return { ...g, current: this.score, done: this.score >= g.target };
        }
        // collect
        return { ...g, done: g.current >= g.target };
      });
      return {
        score: this.score,
        moves: this.moves,
        goals,
        stars: this.level.stars,
        levelId: this.level.id,
        starCount: this._starCount(),
        combo: this.combo,
        isHard: !!this.level.isHard,
        isCastle: !!this.level.isCastle,
        bestCombo: this.bestCombo || this.combo,
      };
    }

    _starCount() {
      const s = this.level.stars;
      let n = 0;
      if (this.score >= s[0]) n = 1;
      if (this.score >= s[1]) n = 2;
      if (this.score >= s[2]) n = 3;
      return n;
    }

    _goalsMet() {
      const hud = this.getHud();
      return hud.goals.every((g) => g.done);
    }

    _bindInput() {
      const el = this.canvas;
      const pos = (e) => {
        const rect = el.getBoundingClientRect();
        const x = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
        const y = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
        return { x, y };
      };
      const cellAt = (x, y) => {
        if (!this.board) return null;
        const c = Math.floor(x / this.cellSize);
        const r = Math.floor(y / this.cellSize);
        if (!B().inBounds(this.board, r, c)) return null;
        return { r, c };
      };

      el.addEventListener("pointerdown", (e) => {
        if (this.inputLocked || this.state !== "idle") return;
        el.setPointerCapture(e.pointerId);
        const p = pos(e);
        const cell = cellAt(p.x, p.y);
        this.pointer = { ...p, cell, id: e.pointerId };
        A().unlock();
      });

      el.addEventListener("pointermove", (e) => {
        if (!this.pointer || this.inputLocked) return;
        const p = pos(e);
        if (!this.pointer.cell) return;
        const dx = p.x - this.pointer.x;
        const dy = p.y - this.pointer.y;
        if (Math.hypot(dx, dy) < this.cellSize * 0.28) return;
        const { r, c } = this.pointer.cell;
        let r2 = r, c2 = c;
        if (Math.abs(dx) > Math.abs(dy)) c2 = c + (dx > 0 ? 1 : -1);
        else r2 = r + (dy > 0 ? 1 : -1);
        this.pointer = null;
        this.selected = null;
        this.trySwap(r, c, r2, c2);
      });

      el.addEventListener("pointerup", (e) => {
        if (!this.pointer) return;
        const p = pos(e);
        const cell = (() => {
          const rect = el.getBoundingClientRect();
          const x = (e.changedTouches ? e.changedTouches[0].clientX : e.clientX) - rect.left;
          const y = (e.changedTouches ? e.changedTouches[0].clientY : e.clientY) - rect.top;
          return cellAt(x, y);
        })();
        const start = this.pointer.cell;
        this.pointer = null;
        if (!start || !cell) return;
        if (this.activeBooster) {
          this._useBoosterOn(cell.r, cell.c);
          return;
        }
        if (start.r === cell.r && start.c === cell.c) {
          this._onTap(cell.r, cell.c);
        }
      });

      el.addEventListener("pointercancel", () => { this.pointer = null; });
    }

    _onTap(r, c) {
      const cell = this.board.grid[r][c];
      if (!cell || cell.hole || cell.stone) return;

      // Tap special to activate (bomb/rocket) when selected same
      if (this.selected && this.selected.r === r && this.selected.c === c) {
        if (cell.special && cell.special !== "rainbow") {
          this._activateSpecialAt(r, c);
          return;
        }
        this.selected = null;
        return;
      }

      if (this.selected) {
        const { r: r1, c: c1 } = this.selected;
        if (B().adjacent(r1, c1, r, c)) {
          this.selected = null;
          this.trySwap(r1, c1, r, c);
          return;
        }
      }
      this.selected = { r, c };
      this.hint = null;
      A().click();
    }

    async trySwap(r1, c1, r2, c2) {
      if (!B().inBounds(this.board, r2, c2)) return;
      if (!B().adjacent(r1, c1, r2, c2)) return;
      const a = this.board.grid[r1][c1];
      const b = this.board.grid[r2][c2];
      if (!a || !b || a.hole || b.hole || a.stone || b.stone) return;

      this.inputLocked = true;
      this.state = "anim";
      this.hint = null;

      // animate swap
      await this._animateSwap(r1, c1, r2, c2, false);
      B().swapCells(this.board, r1, c1, r2, c2);
      this._clearOffsets();
      this._viewSync();

      // Rainbow logic
      const ra = this.board.grid[r1][c1];
      const rb = this.board.grid[r2][c2];
      if ((ra && ra.special === "rainbow") || (rb && rb.special === "rainbow") ||
          (ra && ra.color === -2) || (rb && rb.color === -2)) {
        await this._handleRainbowSwap(r1, c1, r2, c2);
        this.moves = Math.max(0, this.moves - 1);
        this._notify();
        await this._cascade();
        this._afterMove();
        return;
      }

      // Two specials combined
      if (ra && rb && ra.special && rb.special) {
        await this._handleSpecialCombo(r1, c1, r2, c2);
        this.moves = Math.max(0, this.moves - 1);
        this._notify();
        await this._cascade();
        this._afterMove();
        return;
      }

      const { matched, groups } = B().findMatches(this.board);
      if (matched.size < 3) {
        // revert
        A().invalid();
        await this._animateSwap(r1, c1, r2, c2, true);
        B().swapCells(this.board, r1, c1, r2, c2);
        // clear visual offsets
        this._clearOffsets();
        this._viewSync();
        this.inputLocked = false;
        this.state = "idle";
        return;
      }

      A().swap();
      this.moves = Math.max(0, this.moves - 1);
      this.combo = 0;
      this._notify();
      await this._resolveMatches(groups, matched, [r1, c1], [r2, c2]);
      await this._cascade();
      this._afterMove();
    }

    async _handleRainbowSwap(r1, c1, r2, c2) {
      const g = this.board.grid;
      let rr = r1, rc = c1, tr = r2, tc = c2;
      if (g[r2][c2].special === "rainbow" || g[r2][c2].color === -2) {
        rr = r2; rc = c2; tr = r1; tc = c1;
      }
      const target = g[tr][tc];
      const color = target && target.color >= 0 ? target.color : -1;
      A().special();
      const keys = B().activateRainbow(this.board, rr, rc, color);
      // also if target is special, detonate it
      if (target && target.special) keys.add(tr + "," + tc);

      const fakeGroups = [{ cells: [...keys].map((k) => k.split(",").map(Number)), color: color < 0 ? 0 : color, dir: "h", len: keys.size }];
      await this._popKeys(keys, fakeGroups, null, null);
    }

    async _handleSpecialCombo(r1, c1, r2, c2) {
      const a = this.board.grid[r1][c1];
      const b = this.board.grid[r2][c2];
      const keys = new Set();
      keys.add(r1 + "," + c1);
      keys.add(r2 + "," + c2);

      const types = [a.special, b.special].sort().join("+");
      // bomb+bomb or any bomb combo -> big blast
      if (a.special === "bomb" || b.special === "bomb") {
        const cr = r2, cc = c2;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            if (B().inBounds(this.board, cr + dr, cc + dc)) keys.add((cr + dr) + "," + (cc + dc));
          }
        }
        A().bomb();
      }
      if (a.special === "row" || a.special === "col" || b.special === "row" || b.special === "col") {
        // clear row and col of both
        for (const [r, c] of [[r1, c1], [r2, c2]]) {
          for (let cc = 0; cc < this.board.cols; cc++) keys.add(r + "," + cc);
          for (let rr = 0; rr < this.board.rows; rr++) keys.add(rr + "," + c);
        }
        A().rocket();
      }
      const fakeGroups = [{ cells: [...keys].map((k) => k.split(",").map(Number)), color: 0, dir: "h", len: 3 }];
      await this._popKeys(keys, fakeGroups, null, null);
    }

    async _activateSpecialAt(r, c) {
      this.inputLocked = true;
      this.state = "anim";
      this.selected = null;
      const cell = this.board.grid[r][c];
      if (!cell || !cell.special) {
        this.inputLocked = false;
        this.state = "idle";
        return;
      }
      this.moves = Math.max(0, this.moves - 1);
      this._notify();
      const keys = new Set([r + "," + c]);
      // mark special for detonation via clearMatches
      const fakeMatched = keys;
      const groups = [{ cells: [[r, c]], color: cell.color, dir: "h", len: 1 }];
      // force detonate
      await this._popKeys(keys, groups, null, null, true);
      await this._cascade();
      this._afterMove();
    }

    async _resolveMatches(groups, matched, swapA, swapB) {
      this.combo++;
      if (this.combo > (this.bestCombo || 0)) this.bestCombo = this.combo;
      if (global.JL_SAVE) global.JL_SAVE.noteCombo(this.combo);
      A().match(this.combo);
      this._notify();
      await this._popKeys(matched, groups, swapA, swapB);
    }

    async _popKeys(matchedSet, groups, swapA, swapB, forceSpecial) {
      const matched = matchedSet instanceof Set ? matchedSet : new Set(matchedSet);
      const detonate = forceSpecial ? new Set(matched) : new Set();

      // Visual pop
      for (const key of matched) {
        const [r, c] = key.split(",").map(Number);
        const cell = this.board.grid[r][c];
        if (cell && !cell.hole) {
          cell.pop = 1;
          cell.scale = 1;
        }
      }
      await this._wait(180);

      const iceBefore = B().countIce(this.board);
      const stoneBefore = B().countStone(this.board);

      const result = B().clearMatches(this.board, groups, matched, swapA, swapB, detonate);
      const mult = 1 + Math.min(this.combo - 1, 6) * 0.25;
      const gained = Math.round(result.score * mult);
      this.score += gained;

      // collect goals
      for (const [col, n] of Object.entries(result.colorCounts || {})) {
        for (const g of this.goals) {
          if (g.type === "collect" && g.color === +col) {
            g.current = Math.min(g.target, g.current + n);
          }
        }
      }

      // FX
      const L = document.getElementById("fx-layer");
      const rect = this.canvas.getBoundingClientRect();
      for (const item of result.cleared) {
        if (item.kind === "jewel" || item.kind === "special") {
          const x = (item.c + 0.5) * this.cellSize;
          const y = (item.r + 0.5) * this.cellSize;
          const col = item.color >= 0 ? GEM_COLORS[item.color % GEM_COLORS.length].main : "#fff";
          FX().burst(x, y, col, item.special ? 14 : 8);
        }
      }
      if (gained > 0) {
        const mid = result.cleared[0];
        if (mid) {
          FX().floatText(
            (mid.c + 0.5) * this.cellSize,
            (mid.r + 0.5) * this.cellSize,
            "+" + gained,
            "#ffd56a"
          );
        }
      }

      if (result.specialPos) A().special();
      this._notify();
      this._viewSync();
      await this._wait(80);
    }

    async _cascade() {
      let guard = 0;
      while (guard++ < 40) {
        // gravity
        for (const row of this.board.grid) {
          for (const cell of row) {
            if (cell) cell.fall = 0;
          }
        }
        B().gravity(this.board);
        this._viewSync();
        // animate falls
        await this._animateFalls();
        this._clearOffsets();
        this._viewSync();

        const { matched, groups } = B().findMatches(this.board);
        if (matched.size < 3) break;
        await this._resolveMatches(groups, matched, null, null);
      }
    }

    async _afterMove() {
      this._clearOffsets();
      this.selected = null;
      this.inputLocked = false;
      this.state = "idle";
      this.hintTimer = 0;
      this._notify();

      if (this._goalsMet()) {
        this.state = "won";
        this.inputLocked = true;
        A().win();
        if (this.onWin) this.onWin(this.getHud());
        return;
      }
      if (this.moves <= 0) {
        this.state = "lost";
        this.inputLocked = true;
        A().lose();
        if (this.onLose) this.onLose(this.getHud());
        return;
      }

      // auto shuffle if no moves
      if (!B().findHint(this.board)) {
        B().shuffle(this.board);
        this._viewSync();
        this._toast("Không còn nước đi — đã xáo trộn!");
      }
    }

    _toast(msg) {
      if (global.JL_UI && global.JL_UI.toast) global.JL_UI.toast(msg);
    }

    async _useBoosterOn(r, c) {
      const type = this.activeBooster;
      if (!type) return;
      if (!global.JL_SAVE.useBooster(type)) {
        this._toast("Hết vật phẩm!");
        this.activeBooster = null;
        this._notify();
        return;
      }
      this.inputLocked = true;
      this.state = "anim";
      this.activeBooster = null;

      if (type === "hammer") {
        const info = B().hammerAt(this.board, r, c);
        if (info) {
          A().bomb();
          FX().burst((c + 0.5) * this.cellSize, (r + 0.5) * this.cellSize, "#fff", 12);
          if (info.color >= 0) {
            for (const g of this.goals) {
              if (g.type === "collect" && g.color === info.color) {
                g.current = Math.min(g.target, g.current + 1);
              }
            }
          }
          this.score += 40;
        }
        this._viewSync();
        await this._cascade();
        this._afterMove();
        return;
      }
      if (type === "rocket") {
        B().placeSpecial(this.board, r, c, "row");
        A().rocket();
        this.inputLocked = false;
        this.state = "idle";
        this._viewSync();
        this._notify();
        return;
      }
      if (type === "bomb") {
        B().placeSpecial(this.board, r, c, "bomb");
        A().special();
        this.inputLocked = false;
        this.state = "idle";
        this._viewSync();
        this._notify();
        return;
      }
      if (type === "rainbow") {
        B().placeSpecial(this.board, r, c, "rainbow");
        A().special();
        this.inputLocked = false;
        this.state = "idle";
        this._viewSync();
        this._notify();
        return;
      }
      if (type === "shuffle") {
        B().shuffle(this.board);
        A().swap();
        this.inputLocked = false;
        this.state = "idle";
        this._viewSync();
        this._notify();
      }
    }

    useBooster(type) {
      if (this.state !== "idle" || this.inputLocked) return false;
      if (type === "shuffle") {
        if (!global.JL_SAVE.useBooster("shuffle")) {
          this._toast("Hết lượt xáo!");
          return false;
        }
        B().shuffle(this.board);
        A().swap();
        this._viewSync();
        this._notify();
        return true;
      }
      if (this.activeBooster === type) {
        this.activeBooster = null;
        return true;
      }
      const inv = global.JL_SAVE.data.boosters;
      if (!inv[type]) {
        this._toast("Hết vật phẩm — mua thêm ở cửa hàng!");
        return false;
      }
      this.activeBooster = type;
      this.selected = null;
      this._toast(type === "hammer" ? "Chọn 1 viên để đập" : "Chọn ô để đặt");
      return true;
    }

    addMoves(n) {
      this.moves += n;
      this.state = "idle";
      this.inputLocked = false;
      this._notify();
    }

    _clearOffsets() {
      if (!this.board) return;
      for (const row of this.board.grid) {
        for (const cell of row) {
          if (cell) {
            cell.hx = 0;
            cell.hy = 0;
            cell.fall = 0;
            cell.pop = 0;
            cell.scale = 1;
          }
        }
      }
    }

    _animateSwap(r1, c1, r2, c2, reverse) {
      return new Promise((resolve) => {
        const a = this.board.grid[r1][c1];
        const b = this.board.grid[r2][c2];
        // Before swap in memory for forward: animate toward each other
        // For reverse: already swapped, animate back then caller swaps again
        const dx = (c2 - c1) * this.cellSize;
        const dy = (r2 - r1) * this.cellSize;
        const dur = 140;
        const t0 = performance.now();
        const step = (t) => {
          let p = Math.min(1, (t - t0) / dur);
          p = p * (2 - p);
          if (a) {
            a.hx = dx * p;
            a.hy = dy * p;
          }
          if (b) {
            b.hx = -dx * p;
            b.hy = -dy * p;
          }
          if (p < 1) requestAnimationFrame(step);
          else {
            if (a) { a.hx = 0; a.hy = 0; }
            if (b) { b.hx = 0; b.hy = 0; }
            resolve();
          }
        };
        requestAnimationFrame(step);
      });
    }

    _animateFalls() {
      return new Promise((resolve) => {
        const falling = [];
        for (let r = 0; r < this.board.rows; r++) {
          for (let c = 0; c < this.board.cols; c++) {
            const cell = this.board.grid[r][c];
            if (cell && cell.fall > 0) falling.push(cell);
          }
        }
        if (!falling.length) {
          resolve();
          return;
        }
        const maxFall = Math.max(...falling.map((c) => c.fall));
        const dur = Math.min(420, 120 + maxFall * 55);
        const t0 = performance.now();
        // set initial offset above
        for (const cell of falling) {
          cell.hy = -cell.fall * this.cellSize;
          cell.hx = 0;
        }
        A().drop();
        const step = (t) => {
          let p = Math.min(1, (t - t0) / dur);
          // ease out bounce-ish
          const e = 1 - Math.pow(1 - p, 3);
          for (const cell of falling) {
            cell.hy = -cell.fall * this.cellSize * (1 - e);
          }
          if (p < 1) requestAnimationFrame(step);
          else {
            for (const cell of falling) {
              cell.hy = 0;
              cell.fall = 0;
            }
            resolve();
          }
        };
        requestAnimationFrame(step);
      });
    }

    _wait(ms) {
      return new Promise((r) => setTimeout(r, ms));
    }

    _loop(force) {
      if (this._raf) cancelAnimationFrame(this._raf);
      const tick = (t) => {
        const dt = Math.min(0.05, (t - (this._lastT || t)) / 1000);
        this._lastT = t;
        this._update(dt);
        this._draw();
        this._raf = requestAnimationFrame(tick);
      };
      this._raf = requestAnimationFrame(tick);
    }

    _update(dt) {
      if (this.state === "idle" && this.settings.hint && !this.hint) {
        this.hintTimer += dt;
        if (this.hintTimer > 5) {
          this.hint = B().findHint(this.board);
          this.hintTimer = 0;
        }
      }
    }

    _draw() {
      // 3D board owns the canvas + its own render loop
      if (this.board3d) {
        this.board3d.setSelection(this.selected);
        this.board3d.setHint(this.hint);
        this.board3d.setBooster(!!this.activeBooster);
        return;
      }
      if (!this._ensure2d()) return;
      const ctx = this.ctx;
      const w = this.cssW;
      const h = this.cssH;
      if (!w || !this.board) return;
      ctx.clearRect(0, 0, w, h);

      const cs = this.cellSize;
      const { grid, rows, cols } = this.board;
      const t = performance.now();

      // velvet board base
      const boardGrad = ctx.createLinearGradient(0, 0, w, h);
      boardGrad.addColorStop(0, "#2a1560");
      boardGrad.addColorStop(0.5, "#1a0c40");
      boardGrad.addColorStop(1, "#120830");
      ctx.fillStyle = boardGrad;
      ctx.fillRect(0, 0, w, h);

      // cells
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cell = grid[r][c];
          const x = c * cs;
          const y = r * cs;
          if (cell && cell.hole) {
            ctx.fillStyle = "rgba(0,0,0,0.45)";
            this._roundRect(ctx, x + 3, y + 3, cs - 6, cs - 6, 10);
            ctx.fill();
            ctx.strokeStyle = "rgba(0,0,0,0.35)";
            ctx.lineWidth = 2;
            ctx.stroke();
            continue;
          }
          const dark = (r + c) % 2 === 0;
          const cellG = ctx.createLinearGradient(x, y, x + cs, y + cs);
          if (dark) {
            cellG.addColorStop(0, "rgba(70, 35, 130, 0.55)");
            cellG.addColorStop(1, "rgba(30, 12, 70, 0.65)");
          } else {
            cellG.addColorStop(0, "rgba(90, 45, 160, 0.4)");
            cellG.addColorStop(1, "rgba(40, 18, 90, 0.5)");
          }
          ctx.fillStyle = cellG;
          this._roundRect(ctx, x + 1.5, y + 1.5, cs - 3, cs - 3, 8);
          ctx.fill();
          // inner bevel
          ctx.strokeStyle = "rgba(255,255,255,0.06)";
          ctx.lineWidth = 1;
          this._roundRect(ctx, x + 3, y + 3, cs - 6, cs - 6, 7);
          ctx.stroke();
        }
      }

      // hint
      if (this.hint && this.state === "idle") {
        const pulse = 0.5 + 0.5 * Math.sin(t / 220);
        ctx.save();
        ctx.globalAlpha = 0.4 + pulse * 0.4;
        ctx.strokeStyle = "#ffd76a";
        ctx.lineWidth = 3.5;
        ctx.shadowColor = "#ffd76a";
        ctx.shadowBlur = 14;
        for (const p of [
          [this.hint.r1, this.hint.c1],
          [this.hint.r2, this.hint.c2],
        ]) {
          this._roundRect(ctx, p[1] * cs + 4, p[0] * cs + 4, cs - 8, cs - 8, 12);
          ctx.stroke();
        }
        ctx.restore();
      }

      // selection
      if (this.selected) {
        const { r, c } = this.selected;
        ctx.save();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 3.5;
        ctx.shadowColor = "#ff5ec8";
        ctx.shadowBlur = 16;
        this._roundRect(ctx, c * cs + 3, r * cs + 3, cs - 6, cs - 6, 12);
        ctx.stroke();
        ctx.restore();
      }

      const drawList = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cell = grid[r][c];
          if (!cell || cell.hole) continue;
          drawList.push({ r, c, cell });
        }
      }

      for (const { r, c, cell } of drawList) {
        const x = c * cs + (cell.hx || 0);
        const y = r * cs + (cell.hy || 0);
        if (cell.stone) {
          this._drawStone(ctx, x, y, cs);
          continue;
        }
        if (cell.ice > 0) this._drawIce(ctx, x, y, cs, cell.ice);

        if (cell.color >= 0 || cell.special === "rainbow" || cell.color === -2) {
          let scale = cell.scale || 1;
          if (cell.pop) scale *= 0.15;
          if (this.selected && this.selected.r === r && this.selected.c === c) {
            scale *= 1.1 + 0.02 * Math.sin(t / 120);
          }
          this._drawGem(ctx, x, y, cs, cell, scale, t);
        }
      }

      if (this.activeBooster && this.state === "idle") {
        ctx.save();
        ctx.fillStyle = "rgba(255,215,106,0.07)";
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

    _drawGem(ctx, x, y, cs, cell, scale, t) {
      const pad = cs * 0.09;
      const s = cs - pad * 2;
      const cx = x + cs / 2;
      const cy = y + cs / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.translate(-cx, -cy);

      const isRainbow = cell.special === "rainbow" || cell.color === -2;
      const colorIdx = isRainbow ? 0 : Math.max(0, cell.color);
      const pal = isRainbow ? null : GEM_COLORS[colorIdx % GEM_COLORS.length];
      const shape = isRainbow ? 5 : colorIdx % 6;
      const gx = x + pad;
      const gy = y + pad;

      // soft glow under gem
      ctx.save();
      ctx.shadowColor = isRainbow ? "rgba(255,255,255,0.7)" : pal.glow;
      ctx.shadowBlur = cs * 0.22;
      ctx.beginPath();
      this._gemPath(ctx, gx, gy, s, shape);
      ctx.fillStyle = isRainbow ? "rgba(255,255,255,0.35)" : pal.main;
      ctx.fill();
      ctx.restore();

      // body fill
      ctx.beginPath();
      this._gemPath(ctx, gx, gy, s, shape);
      if (isRainbow) {
        const ang = ((t || 0) / 40) % 360;
        const grd = ctx.createLinearGradient(gx, gy, gx + s, gy + s);
        const hues = ["#ff4d78", "#ffd76a", "#5dffb0", "#5ef0ff", "#c44dff", "#ff5ec8", "#ff4d78"];
        hues.forEach((h, i) => grd.addColorStop(i / (hues.length - 1), h));
        ctx.fillStyle = grd;
      } else {
        const grd = ctx.createLinearGradient(gx, gy, gx + s * 0.15, gy + s);
        grd.addColorStop(0, pal.light);
        grd.addColorStop(0.28, pal.mid || pal.main);
        grd.addColorStop(0.62, pal.main);
        grd.addColorStop(0.88, pal.dark);
        grd.addColorStop(1, pal.deep || pal.dark);
        ctx.fillStyle = grd;
      }
      ctx.fill();

      // inner radial shine
      ctx.beginPath();
      this._gemPath(ctx, gx, gy, s, shape);
      ctx.save();
      ctx.clip();
      const shine = ctx.createRadialGradient(
        gx + s * 0.32, gy + s * 0.28, s * 0.02,
        gx + s * 0.45, gy + s * 0.45, s * 0.7
      );
      shine.addColorStop(0, "rgba(255,255,255,0.55)");
      shine.addColorStop(0.35, "rgba(255,255,255,0.12)");
      shine.addColorStop(1, "rgba(0,0,0,0.18)");
      ctx.fillStyle = shine;
      ctx.fillRect(gx, gy, s, s);

      // facet strokes
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx + s * 0.5, gy + s * 0.08);
      ctx.lineTo(gx + s * 0.5, gy + s * 0.55);
      ctx.moveTo(gx + s * 0.18, gy + s * 0.38);
      ctx.lineTo(gx + s * 0.5, gy + s * 0.55);
      ctx.lineTo(gx + s * 0.82, gy + s * 0.38);
      ctx.stroke();

      // top specular
      ctx.beginPath();
      ctx.ellipse(gx + s * 0.38, gy + s * 0.28, s * 0.14, s * 0.08, -0.5, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.fill();
      // tiny sparkle
      ctx.beginPath();
      ctx.arc(gx + s * 0.62, gy + s * 0.42, s * 0.035, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fill();
      ctx.restore();

      // rim edge
      ctx.beginPath();
      this._gemPath(ctx, gx, gy, s, shape);
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = Math.max(1.2, cs * 0.025);
      ctx.stroke();
      ctx.beginPath();
      this._gemPath(ctx, gx + 1, gy + 1, s - 2, shape);
      ctx.strokeStyle = "rgba(0,0,0,0.18)";
      ctx.lineWidth = 1;
      ctx.stroke();

      if (cell.special && cell.special !== "rainbow") {
        this._drawSpecialIcon(ctx, cx, cy, s, cell.special);
      }
      if (isRainbow) {
        const pulse = 0.85 + 0.15 * Math.sin((t || 0) / 150);
        ctx.font = `900 ${Math.floor(s * 0.42 * pulse)}px Nunito, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#fff";
        ctx.shadowColor = "#ffd76a";
        ctx.shadowBlur = 10;
        ctx.fillText("✦", cx, cy + 1);
      }

      ctx.restore();
    }

    _gemPath(ctx, x, y, s, shape) {
      const cx = x + s / 2;
      const cy = y + s / 2;
      if (shape === 0) {
        // diamond
        ctx.moveTo(cx, y);
        ctx.lineTo(x + s, cy);
        ctx.lineTo(cx, y + s);
        ctx.lineTo(x, cy);
        ctx.closePath();
      } else if (shape === 1) {
        // circle gem
        ctx.arc(cx, cy, s * 0.46, 0, Math.PI * 2);
      } else if (shape === 2) {
        // hex
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i - Math.PI / 6;
          const px = cx + Math.cos(a) * s * 0.48;
          const py = cy + Math.sin(a) * s * 0.48;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else if (shape === 3) {
        // square rounded
        this._roundRect(ctx, x + s * 0.08, y + s * 0.08, s * 0.84, s * 0.84, s * 0.18);
      } else if (shape === 4) {
        // triangle
        ctx.moveTo(cx, y + s * 0.06);
        ctx.lineTo(x + s * 0.94, y + s * 0.9);
        ctx.lineTo(x + s * 0.06, y + s * 0.9);
        ctx.closePath();
      } else {
        // pentagon / star-ish
        for (let i = 0; i < 5; i++) {
          const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
          const px = cx + Math.cos(a) * s * 0.48;
          const py = cy + Math.sin(a) * s * 0.48;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      }
    }

    _drawSpecialIcon(ctx, cx, cy, s, type) {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 4;
      // badge plate
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.22, 0, Math.PI * 2);
      const bg = ctx.createRadialGradient(cx - s * 0.05, cy - s * 0.05, 0, cx, cy, s * 0.22);
      bg.addColorStop(0, "rgba(255,255,255,0.95)");
      bg.addColorStop(1, "rgba(230,230,255,0.75)");
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255, 215, 106, 0.85)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "#5a2d9e";
      if (type === "row") {
        ctx.fillRect(cx - s * 0.14, cy - s * 0.04, s * 0.28, s * 0.08);
        ctx.beginPath();
        ctx.moveTo(cx - s * 0.16, cy);
        ctx.lineTo(cx - s * 0.08, cy - s * 0.09);
        ctx.lineTo(cx - s * 0.08, cy + s * 0.09);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx + s * 0.16, cy);
        ctx.lineTo(cx + s * 0.08, cy - s * 0.09);
        ctx.lineTo(cx + s * 0.08, cy + s * 0.09);
        ctx.fill();
      } else if (type === "col") {
        ctx.fillRect(cx - s * 0.04, cy - s * 0.14, s * 0.08, s * 0.28);
        ctx.beginPath();
        ctx.moveTo(cx, cy - s * 0.16);
        ctx.lineTo(cx - s * 0.09, cy - s * 0.08);
        ctx.lineTo(cx + s * 0.09, cy - s * 0.08);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx, cy + s * 0.16);
        ctx.lineTo(cx - s * 0.09, cy + s * 0.08);
        ctx.lineTo(cx + s * 0.09, cy + s * 0.08);
        ctx.fill();
      } else if (type === "bomb") {
        ctx.beginPath();
        ctx.arc(cx, cy, s * 0.09, 0, Math.PI * 2);
        ctx.fillStyle = "#2a1048";
        ctx.fill();
        ctx.strokeStyle = "#ffd76a";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, s * 0.14, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawIce(ctx, x, y, cs, layers) {
      const n = layers || 1;
      ctx.save();
      const pad = 3;
      const g = ctx.createLinearGradient(x, y, x + cs, y + cs);
      g.addColorStop(0, n > 1 ? "rgba(180, 230, 255, 0.55)" : "rgba(190, 235, 255, 0.38)");
      g.addColorStop(0.5, "rgba(140, 210, 255, 0.22)");
      g.addColorStop(1, n > 1 ? "rgba(100, 180, 255, 0.48)" : "rgba(120, 200, 255, 0.3)");
      ctx.fillStyle = g;
      this._roundRect(ctx, x + pad, y + pad, cs - pad * 2, cs - pad * 2, 10);
      ctx.fill();
      ctx.strokeStyle = "rgba(220, 245, 255, 0.9)";
      ctx.lineWidth = n > 1 ? 2.5 : 1.8;
      ctx.stroke();
      // frost cracks
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x + cs * 0.28, y + cs * 0.22);
      ctx.lineTo(x + cs * 0.52, y + cs * 0.48);
      ctx.lineTo(x + cs * 0.38, y + cs * 0.78);
      ctx.moveTo(x + cs * 0.52, y + cs * 0.48);
      ctx.lineTo(x + cs * 0.72, y + cs * 0.35);
      ctx.stroke();
      // shine
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.beginPath();
      ctx.ellipse(x + cs * 0.38, y + cs * 0.32, cs * 0.12, cs * 0.06, -0.4, 0, Math.PI * 2);
      ctx.fill();
      if (n > 1) {
        ctx.fillStyle = "#fff";
        ctx.font = `900 ${Math.floor(cs * 0.2)}px Nunito, sans-serif`;
        ctx.textAlign = "center";
        ctx.shadowColor = "rgba(0,100,180,0.5)";
        ctx.shadowBlur = 4;
        ctx.fillText("2", x + cs * 0.78, y + cs * 0.28);
      }
      ctx.restore();
    }

    _drawStone(ctx, x, y, cs) {
      ctx.save();
      const pad = cs * 0.11;
      const g = ctx.createLinearGradient(x, y, x + cs, y + cs);
      g.addColorStop(0, "#a8a29a");
      g.addColorStop(0.35, "#7a746c");
      g.addColorStop(0.7, "#4e4942");
      g.addColorStop(1, "#2e2a26");
      ctx.fillStyle = g;
      this._roundRect(ctx, x + pad, y + pad, cs - pad * 2, cs - pad * 2, 10);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.4)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // rock facets
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath();
      ctx.moveTo(x + pad + 4, y + cs * 0.4);
      ctx.lineTo(x + cs * 0.55, y + pad + 4);
      ctx.lineTo(x + cs - pad - 4, y + cs * 0.55);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillRect(x + pad + 5, y + pad + 5, cs * 0.22, 3);
      ctx.restore();
    }

    _roundRect(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }

    destroy() {
      if (this._raf) cancelAnimationFrame(this._raf);
    }
  }

  // Mini gem drawer for UI
  function drawMiniGem(canvas, color) {
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const pal = GEM_COLORS[color % GEM_COLORS.length];
    ctx.shadowColor = pal.glow;
    ctx.shadowBlur = 4;
    const grd = ctx.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, pal.light);
    grd.addColorStop(0.4, pal.mid || pal.main);
    grd.addColorStop(1, pal.dark);
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(w / 2, 1);
    ctx.lineTo(w - 1, h / 2);
    ctx.lineTo(w / 2, h - 1);
    ctx.lineTo(1, h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.beginPath();
    ctx.moveTo(w * 0.35, h * 0.32);
    ctx.lineTo(w * 0.5, h * 0.18);
    ctx.lineTo(w * 0.52, h * 0.4);
    ctx.fill();
  }

  global.JL_GAME = { Game, GEM_COLORS, drawMiniGem };
})(typeof window !== "undefined" ? window : globalThis);
