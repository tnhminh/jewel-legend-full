/** Full UI screens */
(function (global) {
  const $ = (id) => document.getElementById(id);
  const t = (k) => (global.JL_I18N ? global.JL_I18N.t(k) : k);

  const OVERLAYS = new Set([
    "level-start", "pause", "win", "lose", "settings",
    "daily", "tutorial", "nolives",
  ]);

  const screens = {};

  function show(name) {
    const el = screens[name] || $(`screen-${name}`);
    if (!el) return;
    screens[name] = el;

    if (OVERLAYS.has(name)) {
      document.querySelectorAll(".screen.overlay-screen").forEach((s) => {
        s.classList.toggle("active", s === el);
      });
      el.classList.add("active");
      const baseOn =
        $("screen-game")?.classList.contains("active") ||
        $("screen-map")?.classList.contains("active") ||
        $("screen-home")?.classList.contains("active") ||
        $("screen-shop")?.classList.contains("active") ||
        $("screen-profile")?.classList.contains("active");
      if (!baseOn) $("screen-home")?.classList.add("active");
    } else {
      document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
      el.classList.add("active");
    }
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
  }

  function fmtTime(ms) {
    const s = Math.ceil(ms / 1000);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ":" + String(r).padStart(2, "0");
  }

  function applyI18n() {
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      const val = t(key);
      if (val) el.textContent = val;
    });
  }

  function goalLabel(g) {
    if (g.type === "score") return { icon: "🎯", text: `${g.target}` };
    if (g.type === "collect") return { icon: null, color: g.color, text: `×${g.target}` };
    if (g.type === "ice") return { icon: "❄️", text: `×${g.target}` };
    if (g.type === "stone") return { icon: "🪨", text: `×${g.target}` };
    return { icon: "?", text: "" };
  }

  function renderGoalsHtml(goals, withProgress) {
    return goals
      .map((g) => {
        const info = goalLabel(g);
        let inner = info.icon
          ? `<span>${info.icon}</span>`
          : info.color != null
            ? `<canvas class="mini-gem" width="28" height="28" data-color="${info.color}"></canvas>`
            : "";
        let prog = info.text;
        if (withProgress) {
          if (g.type === "score") prog = `${Math.min(g.current || 0, g.target)}/${g.target}`;
          else prog = `${g.current || 0}/${g.target}`;
        }
        return `<div class="goal-item hud-goal${g.done ? " done" : ""}">${inner}<span>${prog}</span></div>`;
      })
      .join("");
  }

  function paintMiniGems(root) {
    (root || document).querySelectorAll("canvas.mini-gem").forEach((cv) => {
      if (global.JL_GAME) global.JL_GAME.drawMiniGem(cv, +cv.dataset.color);
    });
  }

  function refreshHome() {
    const SAVE = global.JL_SAVE;
    SAVE.tickLives();
    const d = SAVE.data;
    $("home-stars").textContent = d.totalStars;
    $("home-level").textContent = Math.min(d.maxLevel, global.JL_LEVELS.TOTAL);
    $("home-gems").textContent = d.gems;
    $("home-lives").textContent = d.lives;
    $("home-streak").textContent = d.daily.streak || 0;
    const left = SAVE.lifeMsLeft();
    $("home-life-timer").textContent =
      d.lives < SAVE.LIFE_MAX && left > 0 ? fmtTime(left) : "";
  }

  function buildMap() {
    const SAVE = global.JL_SAVE;
    SAVE.tickLives();
    const path = $("map-path");
    path.innerHTML = "";
    $("map-stars").textContent = SAVE.data.totalStars;
    $("map-lives").textContent = SAVE.data.lives;
    const total = global.JL_LEVELS.TOTAL;
    let lastWorld = 0;
    const lang = global.JL_I18N.getLang();

    for (let id = total; id >= 1; id--) {
      const level = global.JL_LEVELS.getLevel(id);
      if (level.world !== lastWorld) {
        const world = global.JL_LEVELS.getWorldForLevel(id);
        const lab = document.createElement("div");
        lab.className = "world-label";
        lab.textContent = `${world.icon} ${lang === "en" ? world.nameEn : world.name}`;
        path.appendChild(lab);
        lastWorld = level.world;
      }

      const node = document.createElement("div");
      node.className = "map-node";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "map-btn";
      if (level.isCastle) btn.classList.add("castle");
      if (level.isHard) btn.classList.add("hard-lvl");

      const unlocked = id <= SAVE.data.maxLevel;
      const stars = SAVE.data.stars[id] || 0;
      if (!unlocked) {
        btn.classList.add("locked");
        btn.innerHTML = `🔒`;
      } else {
        if (stars > 0) btn.classList.add("done");
        if (id === Math.min(SAVE.data.maxLevel, total)) btn.classList.add("current");
        const starStr = "★".repeat(stars) + "☆".repeat(3 - stars);
        btn.innerHTML =
          (level.isHard ? `<span class="tag-hard">H</span>` : "") +
          `${id}<span class="stars">${starStr}</span>`;
        btn.addEventListener("click", () => global.JL_APP.openLevel(id));
      }
      node.appendChild(btn);
      path.appendChild(node);
    }

    requestAnimationFrame(() => {
      const cur = path.querySelector(".map-btn.current");
      if (cur) cur.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }

  const SHOP = [
    { id: "hammer", name: "Búa thần", nameEn: "Hammer", desc: "Đập 1 viên", descEn: "Smash 1 gem", icon: "🔨", price: 80, amount: 3 },
    { id: "shuffle", name: "Xáo trộn", nameEn: "Shuffle", desc: "Xáo bàn cờ", descEn: "Shuffle board", icon: "🔀", price: 60, amount: 2 },
    { id: "rocket", name: "Tên lửa", nameEn: "Rocket", desc: "Đặt rocket", descEn: "Place rocket", icon: "🚀", price: 100, amount: 2 },
    { id: "bomb", name: "Bom", nameEn: "Bomb", desc: "Đặt bom 3×3", descEn: "Place bomb", icon: "💣", price: 120, amount: 2 },
    { id: "rainbow", name: "Cầu vồng", nameEn: "Rainbow", desc: "Đặt cầu vồng", descEn: "Place rainbow", icon: "🌈", price: 150, amount: 1 },
    { id: "life", name: "Mạng sống", nameEn: "Life", desc: "+1 mạng", descEn: "+1 life", icon: "❤️", price: 80, amount: 1 },
    { id: "lives5", name: "Gói 5 mạng", nameEn: "5 Lives", desc: "Đầy mạng", descEn: "Full lives", icon: "💖", price: 300, amount: 5 },
    { id: "gems", name: "Quà miễn phí", nameEn: "Free bag", desc: "+100 💎 / ngày", descEn: "+100 💎 / day", icon: "💎", price: 0, amount: 100, free: true },
  ];

  function buildShop() {
    const SAVE = global.JL_SAVE;
    const lang = global.JL_I18N.getLang();
    $("shop-gems").textContent = SAVE.data.gems;
    const list = $("shop-list");
    list.innerHTML = SHOP.map((item) => {
      const name = lang === "en" ? item.nameEn : item.name;
      const desc = lang === "en" ? item.descEn : item.desc;
      return `<div class="shop-item">
        <div class="ico">${item.icon}</div>
        <div><h4>${name}</h4><p>${desc}</p></div>
        <button type="button" class="price" data-buy="${item.id}">
          ${item.free ? (lang === "en" ? "Claim" : "Nhận") : item.price + " 💎"}
        </button>
      </div>`;
    }).join("");

    list.querySelectorAll("[data-buy]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-buy");
        const item = SHOP.find((x) => x.id === id);
        if (!item) return;
        if (item.free) {
          const key = "jl_free_v2_" + new Date().toDateString();
          if (localStorage.getItem(key)) {
            toast(t("dailyDone"));
            return;
          }
          localStorage.setItem(key, "1");
          SAVE.addGems(item.amount);
          global.JL_AUDIO.claim();
          toast(`+${item.amount} 💎`);
          buildShop();
          refreshHome();
          return;
        }
        if (id === "life" || id === "lives5") {
          if (!SAVE.spendGems(item.price)) {
            toast(t("needGems"));
            return;
          }
          SAVE.addLife(item.amount);
          toast(`+${item.amount} ❤️`);
          buildShop();
          refreshHome();
          return;
        }
        if (!SAVE.spendGems(item.price)) {
          toast(t("needGems"));
          return;
        }
        SAVE.addBooster(item.id, item.amount);
        toast(`+${item.amount} ${lang === "en" ? item.nameEn : item.name}`);
        buildShop();
        if (global.JL_APP) global.JL_APP.refreshBoosters();
      });
    });
  }

  function updateHud(hud) {
    $("hud-level").textContent = hud.levelId;
    $("hud-moves").textContent = hud.moves;
    $("hud-score").textContent = hud.score;
    $("hud-goals").innerHTML = renderGoalsHtml(hud.goals, true);
    paintMiniGems($("hud-goals"));
    const maxStar = hud.stars[2] || 1;
    $("score-fill").style.width = Math.min(100, (hud.score / maxStar) * 100) + "%";
    document.querySelectorAll(".star-mark").forEach((el, i) => {
      el.classList.toggle("lit", hud.score >= hud.stars[i]);
    });
    const comboEl = $("hud-combo");
    if (comboEl) {
      comboEl.textContent = hud.combo > 1 ? `COMBO x${hud.combo}` : "";
    }
    const badge = $("hud-badge");
    if (badge) {
      badge.textContent = hud.isHard ? t("hard") : hud.isCastle ? t("boss") : "";
    }
  }

  function updateBoosterCounts() {
    const b = global.JL_SAVE.data.boosters;
    $("count-hammer").textContent = b.hammer || 0;
    $("count-shuffle").textContent = b.shuffle || 0;
    $("count-rocket").textContent = b.rocket || 0;
    $("count-bomb").textContent = b.bomb || 0;
    if ($("count-rainbow")) $("count-rainbow").textContent = b.rainbow || 0;
  }

  let preBoost = { hammer: false, rocket: false, bomb: false };

  function showLevelStart(level) {
    const lang = global.JL_I18N.getLang();
    const world = global.JL_LEVELS.getWorldForLevel(level.id);
    $("start-banner").textContent = `${t("level")} ${level.id}`;
    $("start-title").textContent = level.isCastle
      ? `🏰 ${lang === "en" ? world.nameEn : world.name}`
      : lang === "en"
        ? world.nameEn
        : world.name;
    $("start-moves").textContent = level.moves;
    $("start-goals").innerHTML = renderGoalsHtml(level.goals, false);
    paintMiniGems($("start-goals"));

    const badges = $("start-badges");
    badges.innerHTML = "";
    if (level.isHard) badges.innerHTML += `<span class="badge hard">${t("hard")}</span>`;
    if (level.isCastle) badges.innerHTML += `<span class="badge boss">${t("boss")}</span>`;

    preBoost = { hammer: false, rocket: false, bomb: false };
    const b = global.JL_SAVE.data.boosters;
    $("start-boosters").innerHTML = ["hammer", "rocket", "bomb"]
      .map((type) => {
        const ico = { hammer: "🔨", rocket: "🚀", bomb: "💣" }[type];
        return `<button type="button" class="preboost-btn" data-pre="${type}">
          ${ico}<span class="pc">${b[type] || 0}</span>
        </button>`;
      })
      .join("");

    $("start-boosters").querySelectorAll("[data-pre]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const type = btn.dataset.pre;
        if (!global.JL_SAVE.data.boosters[type]) {
          toast(t("outBooster"));
          return;
        }
        preBoost[type] = !preBoost[type];
        btn.classList.toggle("on", preBoost[type]);
        global.JL_AUDIO.click();
      });
    });

    show("level-start");
  }

  function getPreBoost() {
    return { ...preBoost };
  }

  function showWin(hud) {
    const starsEl = $("win-stars");
    starsEl.querySelectorAll(".star").forEach((el, i) => {
      el.classList.toggle("on", i < hud.starCount);
      el.classList.toggle("off", i >= hud.starCount);
    });
    $("win-score").textContent = hud.score;
    const reward = 50 + hud.starCount * 30 + Math.min(40, hud.moves * 2) + (hud.isHard ? 40 : 0) + (hud.isCastle ? 60 : 0);
    $("win-gems").textContent = reward;
    $("win-achievements").innerHTML = "";
    show("win");
    return reward;
  }

  function showAchievements(list) {
    const el = $("win-achievements");
    if (!el || !list || !list.length) return;
    const lang = global.JL_I18N.getLang();
    el.innerHTML = list
      .map((a) => `<span class="ach-pill">${a.icon} ${lang === "en" ? a.nameEn : a.nameVi} +30💎</span>`)
      .join("");
  }

  function showLose() {
    show("lose");
  }

  function showDaily() {
    const SAVE = global.JL_SAVE;
    $("daily-streak").textContent = SAVE.data.daily.streak || 0;
    const can = SAVE.canClaimDaily();
    const streak = (SAVE.data.daily.streak || 0) + (can ? 1 : 0);
    $("daily-rewards").innerHTML = `
      <div class="daily-chip">💎 ${50 + Math.min(100, streak * 15)}</div>
      <div class="daily-chip">🔨 ${streak >= 2 ? 1 : 0}</div>
      <div class="daily-chip">🚀 ${streak >= 4 ? 1 : 0}</div>
      <div class="daily-chip">💣 ${streak >= 6 ? 1 : 0}</div>
      <div class="daily-chip">🌈 ${streak >= 7 ? 1 : 0}</div>`;
    const btn = $("btn-claim-daily");
    btn.disabled = !can;
    btn.textContent = can ? t("dailyClaim") : t("dailyDone");
    btn.style.opacity = can ? "1" : "0.5";
    show("daily");
  }

  function buildProfile() {
    const d = global.JL_SAVE.data;
    const lang = global.JL_I18N.getLang();
    $("stats-grid").innerHTML = [
      [t("played"), d.stats.played],
      [t("won"), d.stats.won],
      [t("bestCombo"), d.stats.bestCombo],
      [t("totalScore"), d.stats.totalScore],
      [t("stars"), d.totalStars],
      [t("level"), d.maxLevel],
    ]
      .map(([l, v]) => `<div class="stat-box"><div class="v">${v}</div><div class="l">${l}</div></div>`)
      .join("");

    $("ach-grid").innerHTML = global.JL_SAVE.ACHIEVEMENTS.map((a) => {
      const on = !!d.achievements[a.id];
      return `<div class="ach-item${on ? " unlocked" : ""}">
        <span class="ai">${a.icon}</span>
        <span>${lang === "en" ? a.nameEn : a.nameVi}</span>
      </div>`;
    }).join("");
  }

  function bindSettings() {
    const s = global.JL_SAVE.data.settings;
    $("set-sound").checked = s.sound !== false;
    $("set-music").checked = s.music !== false;
    $("set-haptic").checked = s.haptic !== false;
    $("set-hint").checked = s.hint !== false;
    $("set-lang").value = s.lang || "vi";

    $("set-sound").onchange = () => {
      global.JL_SAVE.data.settings.sound = $("set-sound").checked;
      global.JL_SAVE.save();
      global.JL_AUDIO.setSfx(global.JL_SAVE.data.settings.sound);
    };
    $("set-music").onchange = () => {
      global.JL_SAVE.data.settings.music = $("set-music").checked;
      global.JL_SAVE.save();
      global.JL_AUDIO.setMusic(global.JL_SAVE.data.settings.music);
    };
    $("set-haptic").onchange = () => {
      global.JL_SAVE.data.settings.haptic = $("set-haptic").checked;
      global.JL_SAVE.save();
    };
    $("set-hint").onchange = () => {
      global.JL_SAVE.data.settings.hint = $("set-hint").checked;
      global.JL_SAVE.save();
      if (global.JL_APP?.game) global.JL_APP.game.settings.hint = global.JL_SAVE.data.settings.hint;
    };
    $("set-lang").onchange = () => {
      const lang = $("set-lang").value;
      global.JL_SAVE.data.settings.lang = lang;
      global.JL_SAVE.save();
      global.JL_I18N.setLang(lang);
      applyI18n();
    };
  }

  global.JL_UI = {
    show,
    toast,
    applyI18n,
    refreshHome,
    buildMap,
    buildShop,
    updateHud,
    updateBoosterCounts,
    showLevelStart,
    getPreBoost,
    showWin,
    showAchievements,
    showLose,
    showDaily,
    buildProfile,
    bindSettings,
    fmtTime,
    renderGoalsHtml,
    paintMiniGems,
  };
})(typeof window !== "undefined" ? window : globalThis);
