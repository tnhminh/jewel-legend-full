/**
 * Kim Cương Huyền Thoại FULL — production bootstrap
 */
(function (global) {
  const UI = () => global.JL_UI;
  const SAVE = () => global.JL_SAVE;
  const LEVELS = () => global.JL_LEVELS;
  const $ = (id) => document.getElementById(id);

  const App = {
    game: null,
    pendingLevel: 1,
    lifeTimer: null,
    deferredPrompt: null,

    init() {
      // i18n
      const lang = SAVE().data.settings.lang || "vi";
      JL_I18N.setLang(lang);
      UI().applyI18n();

      // audio
      JL_AUDIO.setSfx(SAVE().data.settings.sound !== false);
      JL_AUDIO.setMusic(false); // start after gesture

      const canvas = $("board");
      this.game = new JL_GAME.Game(canvas);
      this.game.settings = {
        sound: SAVE().data.settings.sound !== false,
        haptic: SAVE().data.settings.haptic !== false,
        hint: SAVE().data.settings.hint !== false,
      };

      this.game.onUpdate = (hud) => UI().updateHud(hud);
      this.game.onWin = (hud) => this._onWin(hud);
      this.game.onLose = () => this._onLose();

      // 3D GLB gems on play board (async — attaches when ready)
      this._initBoard3D(canvas);

      this._bindUI();
      UI().bindSettings();
      UI().refreshHome();
      UI().updateBoosterCounts();
      UI().show("home");

      if (!SAVE().data.tutorialDone) {
        setTimeout(() => UI().show("tutorial"), 400);
      }

      // lives ticker
      this.lifeTimer = setInterval(() => {
        SAVE().tickLives();
        if ($("screen-home")?.classList.contains("active")) UI().refreshHome();
        if ($("screen-nolives")?.classList.contains("active")) {
          const left = SAVE().lifeMsLeft();
          $("nolife-timer").textContent = left ? UI().fmtTime(left) : "✓";
          if (SAVE().data.lives > 0) {
            UI().show("home");
            UI().refreshHome();
          }
        }
      }, 1000);

      window.addEventListener("resize", () => this.game && this.game.resize());

      document.body.addEventListener(
        "touchmove",
        (e) => {
          if (e.target.closest(".map-scroll, .shop-list, .profile-body")) return;
          if (e.target.closest("#board")) e.preventDefault();
        },
        { passive: false }
      );

      // unlock audio on first gesture
      const unlock = () => {
        JL_AUDIO.unlock();
        if (SAVE().data.settings.music !== false) JL_AUDIO.setMusic(true);
        window.removeEventListener("pointerdown", unlock);
      };
      window.addEventListener("pointerdown", unlock);

      // PWA install
      window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        this.deferredPrompt = e;
        const btn = $("btn-install");
        if (btn) btn.style.display = "";
      });
      $("btn-install")?.addEventListener("click", async () => {
        if (!this.deferredPrompt) return;
        this.deferredPrompt.prompt();
        await this.deferredPrompt.userChoice;
        this.deferredPrompt = null;
        $("btn-install").style.display = "none";
      });
    },

    _bindUI() {
      $("btn-play").onclick = () => {
        JL_AUDIO.click();
        const id = Math.min(SAVE().data.maxLevel, LEVELS().TOTAL);
        this.openLevel(id);
      };

      $("btn-map").onclick = () => {
        JL_AUDIO.click();
        UI().buildMap();
        UI().show("map");
      };
      $("map-back").onclick = () => {
        UI().refreshHome();
        UI().show("home");
      };

      $("btn-shop").onclick = () => {
        JL_AUDIO.click();
        UI().buildShop();
        UI().show("shop");
      };
      $("shop-back").onclick = () => {
        UI().refreshHome();
        UI().updateBoosterCounts();
        UI().show("home");
      };

      $("btn-daily").onclick = () => {
        JL_AUDIO.click();
        UI().showDaily();
      };
      $("btn-daily-close").onclick = () => UI().show("home");
      $("btn-claim-daily").onclick = () => {
        const reward = SAVE().claimDaily();
        if (!reward) {
          UI().toast(JL_I18N.t("dailyDone"));
          return;
        }
        JL_AUDIO.claim();
        UI().toast(`+${reward.gems} 💎` + (reward.hammer ? " +🔨" : "") + (reward.rocket ? " +🚀" : ""));
        UI().showDaily();
        UI().refreshHome();
      };

      $("btn-profile").onclick = () => {
        JL_AUDIO.click();
        UI().buildProfile();
        UI().show("profile");
      };
      $("profile-back").onclick = () => {
        UI().refreshHome();
        UI().show("home");
      };

      $("btn-settings").onclick = () => {
        UI().bindSettings();
        UI().show("settings");
      };
      $("settings-close").onclick = () => {
        UI().applyI18n();
        UI().refreshHome();
        UI().show("home");
      };
      $("btn-reset-progress").onclick = () => {
        if (confirm(JL_I18N.t("reset") + "?")) {
          SAVE().reset();
          UI().toast("OK");
          UI().refreshHome();
          UI().show("home");
        }
      };

      $("btn-tutorial-ok").onclick = () => {
        SAVE().data.tutorialDone = true;
        SAVE().save();
        UI().show("home");
      };

      $("btn-start-level").onclick = () => this._startPending();
      $("btn-start-back").onclick = () => {
        UI().buildMap();
        UI().show("map");
      };

      $("btn-pause").onclick = () => {
        if (this.game.state === "idle" || this.game.state === "anim") UI().show("pause");
      };
      $("btn-resume").onclick = () => UI().show("game");
      $("btn-restart").onclick = () => this._startPending(true);
      $("btn-quit").onclick = () => {
        UI().buildMap();
        UI().show("map");
      };

      $("btn-next").onclick = () => {
        const next = this.pendingLevel + 1;
        this.openLevel(next);
      };
      $("btn-win-map").onclick = () => {
        UI().buildMap();
        UI().show("map");
      };

      $("btn-retry").onclick = () => this.openLevel(this.pendingLevel);
      $("btn-lose-map").onclick = () => {
        UI().buildMap();
        UI().show("map");
      };
      $("btn-extra-moves").onclick = () => {
        if (!SAVE().spendGems(50)) {
          UI().toast(JL_I18N.t("needGems"));
          return;
        }
        this.game.addMoves(5);
        UI().toast("+5");
        UI().show("game");
      };

      $("btn-buy-life").onclick = () => {
        if (!SAVE().buyLife()) {
          UI().toast(JL_I18N.t("needGems"));
          return;
        }
        UI().toast("+1 ❤️");
        UI().refreshHome();
        UI().show("home");
      };
      $("btn-nolife-close").onclick = () => {
        UI().refreshHome();
        UI().show("home");
      };

      document.querySelectorAll(".booster-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const type = btn.dataset.booster;
          JL_AUDIO.click();
          const ok = this.game.useBooster(type);
          this.refreshBoosters();
          document.querySelectorAll(".booster-btn").forEach((b) => {
            b.classList.toggle("active", b.dataset.booster === this.game.activeBooster);
          });
          if (ok && type === "shuffle") UI().toast(JL_I18N.t("shuffled"));
        });
      });
    },

    _initBoard3D(canvas) {
      const attach = () => {
        if (!global.JL_BOARD3D_INIT) return false;
        global
          .JL_BOARD3D_INIT(canvas)
          .then((b3d) => {
            if (this.game) this.game.setBoard3D(b3d || null);
            if (b3d) console.info("[JL] Board3D gems ready");
            else console.warn("[JL] Board3D unavailable — 2D fallback");
          })
          .catch((e) => {
            console.warn("[JL] Board3D failed", e);
            if (this.game) this.game.setBoard3D(null);
          });
        return true;
      };
      if (attach()) return;
      let n = 0;
      const iv = setInterval(() => {
        if (attach() || ++n > 50) {
          clearInterval(iv);
          if (n > 50 && this.game) this.game.setBoard3D(null);
        }
      }, 80);
    },

    openLevel(id) {
      SAVE().tickLives();
      if (SAVE().data.lives <= 0) {
        $("nolife-timer").textContent = UI().fmtTime(SAVE().lifeMsLeft());
        UI().show("nolives");
        return;
      }
      this.pendingLevel = id;
      UI().showLevelStart(LEVELS().getLevel(id));
    },

    _startPending() {
      if (!SAVE().spendLife()) {
        $("nolife-timer").textContent = UI().fmtTime(SAVE().lifeMsLeft());
        UI().show("nolives");
        return;
      }
      const level = LEVELS().getLevel(this.pendingLevel);
      const pre = UI().getPreBoost();
      SAVE().recordPlay();
      UI().show("game");
      UI().updateBoosterCounts();
      this.refreshBoosters();
      const bootLevel = () => {
        this.game.settings.hint = !!SAVE().data.settings.hint;
        this.game.setPreBoost(pre);
        this.game.startLevel(level);
        this.game.resize();
        // second layout pass after paint
        requestAnimationFrame(() => this.game.resize());
        setTimeout(() => this.game.resize(), 50);
        UI().updateBoosterCounts();
        this.refreshBoosters();
      };
      requestAnimationFrame(() => requestAnimationFrame(bootLevel));
    },

    refreshBoosters() {
      UI().updateBoosterCounts();
      const b = SAVE().data.boosters;
      document.querySelectorAll(".booster-btn").forEach((btn) => {
        const t = btn.dataset.booster;
        const empty = !(b[t] > 0);
        btn.classList.toggle("disabled", empty && this.game.activeBooster !== t);
        btn.classList.toggle("active", this.game.activeBooster === t);
      });
    },

    _onWin(hud) {
      const reward = UI().showWin(hud);
      const unlocked = SAVE().completeLevel(
        hud.levelId,
        hud.starCount,
        reward,
        hud.score,
        hud.bestCombo || hud.combo
      );
      UI().showAchievements(unlocked);
      UI().refreshHome();
      if (hud.starCount >= 3 && Math.random() > 0.45) {
        const types = ["hammer", "shuffle", "rocket", "bomb", "rainbow"];
        const t = types[Math.floor(Math.random() * types.length)];
        SAVE().addBooster(t, 1);
        setTimeout(() => UI().toast(`3★ +1 ${t}`), 500);
      }
    },

    _onLose() {
      SAVE().recordLoss();
      UI().showLose();
      UI().refreshHome();
    },
  };

  global.JL_APP = App;

  function boot() {
    try {
      App.init();
    } catch (err) {
      console.error("[JL] init failed", err);
      const toast = document.getElementById("toast");
      if (toast) {
        toast.textContent = "Lỗi khởi động: " + (err && err.message ? err.message : err);
        toast.classList.add("show");
      }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(typeof window !== "undefined" ? window : globalThis);
