/**
 * Full production save: lives, daily, achievements, stats, settings
 */
(function (global) {
  const SAVE_KEY = "jewel_legend_full_v2";
  const LIFE_MAX = 5;
  const LIFE_MS = 20 * 60 * 1000; // 20 min per life

  const ACHIEVEMENTS = [
    { id: "first_win", icon: "🥇", nameVi: "Chiến thắng đầu", nameEn: "First victory", check: (d) => d.stats.won >= 1 },
    { id: "stars_10", icon: "⭐", nameVi: "10 sao", nameEn: "10 stars", check: (d) => d.totalStars >= 10 },
    { id: "stars_50", icon: "🌟", nameVi: "50 sao", nameEn: "50 stars", check: (d) => d.totalStars >= 50 },
    { id: "stars_150", icon: "✨", nameVi: "150 sao", nameEn: "150 stars", check: (d) => d.totalStars >= 150 },
    { id: "level_10", icon: "🔟", nameVi: "Màn 10", nameEn: "Level 10", check: (d) => d.maxLevel > 10 },
    { id: "level_50", icon: "5️⃣", nameVi: "Màn 50", nameEn: "Level 50", check: (d) => d.maxLevel > 50 },
    { id: "level_100", icon: "💯", nameVi: "Màn 100", nameEn: "Level 100", check: (d) => d.maxLevel > 100 },
    { id: "combo_5", icon: "🔥", nameVi: "Combo x5", nameEn: "Combo x5", check: (d) => d.stats.bestCombo >= 5 },
    { id: "combo_10", icon: "💥", nameVi: "Combo x10", nameEn: "Combo x10", check: (d) => d.stats.bestCombo >= 10 },
    { id: "streak_3", icon: "📅", nameVi: "Chuỗi 3 ngày", nameEn: "3-day streak", check: (d) => d.daily.streak >= 3 },
    { id: "streak_7", icon: "🗓️", nameVi: "Chuỗi 7 ngày", nameEn: "7-day streak", check: (d) => d.daily.streak >= 7 },
    { id: "gems_1k", icon: "💎", nameVi: "Giàu có", nameEn: "Gem hoarder", check: (d) => d.gems >= 1000 || d.stats.gemsEarned >= 1000 },
  ];

  function todayKey() {
    return new Date().toISOString().slice(0, 10);
  }

  function defaultSave() {
    return {
      version: 2,
      maxLevel: 1,
      stars: {},
      totalStars: 0,
      gems: 300,
      boosters: { hammer: 5, shuffle: 3, rocket: 2, bomb: 2, rainbow: 1 },
      lives: LIFE_MAX,
      lifeTs: Date.now(),
      daily: { lastClaim: "", streak: 0 },
      achievements: {},
      stats: {
        played: 0,
        won: 0,
        lost: 0,
        bestCombo: 0,
        totalScore: 0,
        gemsEarned: 0,
      },
      settings: {
        sound: true,
        music: true,
        haptic: true,
        hint: true,
        lang: "vi",
      },
      tutorialDone: false,
      preBoost: { hammer: false, rocket: false, bomb: false },
    };
  }

  function migrate(raw) {
    const base = defaultSave();
    if (!raw || typeof raw !== "object") return base;
    const d = { ...base, ...raw };
    d.boosters = { ...base.boosters, ...(raw.boosters || {}) };
    d.settings = { ...base.settings, ...(raw.settings || {}) };
    d.stats = { ...base.stats, ...(raw.stats || {}) };
    d.daily = { ...base.daily, ...(raw.daily || {}) };
    d.achievements = raw.achievements || {};
    d.stars = raw.stars || {};
    // migrate v1 key if present and empty stars
    try {
      if (!Object.keys(d.stars).length) {
        const old = localStorage.getItem("jewel_legend_vn_v1");
        if (old) {
          const o = JSON.parse(old);
          d.stars = o.stars || {};
          d.totalStars = o.totalStars || 0;
          d.maxLevel = o.maxLevel || 1;
          d.gems = Math.max(d.gems, o.gems || 0);
          d.boosters = { ...d.boosters, ...(o.boosters || {}) };
        }
      }
    } catch (_) {}
    return d;
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return migrate(null);
      return migrate(JSON.parse(raw));
    } catch {
      return defaultSave();
    }
  }

  const SAVE = {
    data: load(),
    LIFE_MAX,
    LIFE_MS,
    ACHIEVEMENTS,

    save() {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    },

    /** Tick lives regeneration */
    tickLives() {
      const d = this.data;
      if (d.lives >= LIFE_MAX) {
        d.lifeTs = Date.now();
        return;
      }
      const elapsed = Date.now() - (d.lifeTs || Date.now());
      if (elapsed >= LIFE_MS) {
        const gained = Math.floor(elapsed / LIFE_MS);
        d.lives = Math.min(LIFE_MAX, d.lives + gained);
        d.lifeTs = (d.lifeTs || Date.now()) + gained * LIFE_MS;
        if (d.lives >= LIFE_MAX) d.lifeTs = Date.now();
        this.save();
      }
    },

    lifeMsLeft() {
      this.tickLives();
      if (this.data.lives >= LIFE_MAX) return 0;
      const left = LIFE_MS - (Date.now() - this.data.lifeTs);
      return Math.max(0, left);
    },

    spendLife() {
      this.tickLives();
      if (this.data.lives <= 0) return false;
      if (this.data.lives === LIFE_MAX) this.data.lifeTs = Date.now();
      this.data.lives--;
      this.save();
      return true;
    },

    addLife(n) {
      this.data.lives = Math.min(LIFE_MAX, this.data.lives + (n || 1));
      if (this.data.lives >= LIFE_MAX) this.data.lifeTs = Date.now();
      this.save();
    },

    buyLife() {
      if (!this.spendGems(80)) return false;
      this.addLife(1);
      return true;
    },

    useBooster(type) {
      if (!this.data.boosters[type]) return false;
      this.data.boosters[type]--;
      this.save();
      return true;
    },

    addBooster(type, n) {
      this.data.boosters[type] = (this.data.boosters[type] || 0) + n;
      this.save();
    },

    spendGems(n) {
      if (this.data.gems < n) return false;
      this.data.gems -= n;
      this.save();
      return true;
    },

    addGems(n) {
      this.data.gems += n;
      this.data.stats.gemsEarned += n;
      this.save();
      this.checkAchievements();
    },

    canClaimDaily() {
      return this.data.daily.lastClaim !== todayKey();
    },

    claimDaily() {
      if (!this.canClaimDaily()) return null;
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yKey = yesterday.toISOString().slice(0, 10);
      if (this.data.daily.lastClaim === yKey) {
        this.data.daily.streak = (this.data.daily.streak || 0) + 1;
      } else if (this.data.daily.lastClaim !== todayKey()) {
        this.data.daily.streak = 1;
      }
      this.data.daily.lastClaim = todayKey();
      const streak = this.data.daily.streak;
      const reward = {
        gems: 50 + Math.min(100, streak * 15),
        hammer: streak >= 2 ? 1 : 0,
        rocket: streak >= 4 ? 1 : 0,
        bomb: streak >= 6 ? 1 : 0,
        rainbow: streak >= 7 ? 1 : 0,
      };
      this.data.gems += reward.gems;
      this.data.stats.gemsEarned += reward.gems;
      if (reward.hammer) this.data.boosters.hammer += reward.hammer;
      if (reward.rocket) this.data.boosters.rocket += reward.rocket;
      if (reward.bomb) this.data.boosters.bomb += reward.bomb;
      if (reward.rainbow) this.data.boosters.rainbow = (this.data.boosters.rainbow || 0) + reward.rainbow;
      this.save();
      this.checkAchievements();
      return reward;
    },

    completeLevel(id, starCount, rewardGems, score, combo) {
      const prev = this.data.stars[id] || 0;
      if (starCount > prev) {
        this.data.totalStars += starCount - prev;
        this.data.stars[id] = starCount;
      }
      if (id >= this.data.maxLevel) this.data.maxLevel = id + 1;
      this.data.gems += rewardGems;
      this.data.stats.gemsEarned += rewardGems;
      this.data.stats.won++;
      this.data.stats.totalScore += score || 0;
      if (combo > this.data.stats.bestCombo) this.data.stats.bestCombo = combo;
      // refund life on win
      this.addLife(1);
      this.save();
      return this.checkAchievements();
    },

    recordPlay() {
      this.data.stats.played++;
      this.save();
    },

    recordLoss() {
      this.data.stats.lost++;
      this.save();
    },

    noteCombo(c) {
      if (c > this.data.stats.bestCombo) {
        this.data.stats.bestCombo = c;
        this.save();
        this.checkAchievements();
      }
    },

    checkAchievements() {
      const unlocked = [];
      for (const a of ACHIEVEMENTS) {
        if (this.data.achievements[a.id]) continue;
        if (a.check(this.data)) {
          this.data.achievements[a.id] = Date.now();
          this.data.gems += 30;
          this.data.stats.gemsEarned += 30;
          unlocked.push(a);
        }
      }
      if (unlocked.length) this.save();
      return unlocked;
    },

    reset() {
      this.data = defaultSave();
      this.save();
    },
  };

  // initial tick
  SAVE.tickLives();
  global.JL_SAVE = SAVE;
})(typeof window !== "undefined" ? window : globalThis);
