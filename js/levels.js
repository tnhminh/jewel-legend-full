/**
 * 100+ levels · 10 worlds · hard/boss flags · procedural beyond pack
 */
(function (global) {
  const WORLDS = [
    { id: 1, name: "Vườn Ngọc", nameEn: "Jade Garden", icon: "🌸", levels: 10 },
    { id: 2, name: "Hang Pha Lê", nameEn: "Crystal Cave", icon: "💎", levels: 10 },
    { id: 3, name: "Lâu Đài Sao", nameEn: "Star Castle", icon: "🏰", levels: 10 },
    { id: 4, name: "Biển Lửa", nameEn: "Fire Sea", icon: "🔥", levels: 10 },
    { id: 5, name: "Cung Điện Băng", nameEn: "Ice Palace", icon: "❄️", levels: 10 },
    { id: 6, name: "Rừng Bí Ẩn", nameEn: "Mystic Forest", icon: "🌲", levels: 10 },
    { id: 7, name: "Đền Hoàng Kim", nameEn: "Golden Temple", icon: "🏛️", levels: 10 },
    { id: 8, name: "Vực Bão Tố", nameEn: "Storm Abyss", icon: "⛈️", levels: 10 },
    { id: 9, name: "Thành Ánh Sáng", nameEn: "Light Citadel", icon: "✨", levels: 10 },
    { id: 10, name: "Huyền Thoại", nameEn: "Legend Peak", icon: "👑", levels: 10 },
  ];

  const PACK = WORLDS.reduce((s, w) => s + w.levels, 0); // 100

  function seeded(n) {
    let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function makeLevel(id) {
    const world = Math.min(10, Math.ceil(id / 10));
    const idx = ((id - 1) % 10) + 1;
    const difficulty = 1 + (id - 1) * 0.07 + world * 0.18;
    const cols = 8;
    const rows = 8;
    const colorCount = Math.min(6, 4 + Math.floor((id - 1) / 10));

    let moves = Math.max(14, Math.round(34 - difficulty * 1.6 + seeded(id * 3) * 5));
    if (id <= 3) moves = 30 + id * 2;

    const isHard = idx === 5 || idx === 9 || (id > 20 && seeded(id * 71) > 0.82);
    const isCastle = idx === 10;
    if (isHard) moves = Math.max(12, moves - 3);
    if (isCastle) moves = Math.max(14, moves - 2);

    const baseScore = Math.round(900 + id * 160 + difficulty * 220 + (isHard ? 400 : 0));
    const stars = [
      Math.round(baseScore * 0.4),
      Math.round(baseScore * 0.7),
      baseScore,
    ];

    const goals = [];
    const modeRoll = seeded(id * 17 + 5);

    if (id === 1) {
      goals.push({ type: "score", target: 1000 });
      moves = 32;
    } else if (id === 2) {
      goals.push({ type: "collect", color: 0, target: 12 });
      moves = 30;
    } else if (id === 3) {
      goals.push({ type: "collect", color: 1, target: 10 });
      goals.push({ type: "collect", color: 2, target: 10 });
      moves = 32;
    } else if (id === 4) {
      goals.push({ type: "ice", target: 6 });
      moves = 28;
    } else if (id === 5) {
      goals.push({ type: "stone", target: 3 });
      goals.push({ type: "score", target: stars[0] });
      moves = 26;
    } else if (isCastle) {
      goals.push({ type: "score", target: stars[1] });
      goals.push({ type: "ice", target: Math.round(6 + world) });
      goals.push({ type: "stone", target: Math.round(2 + world * 0.5) });
    } else if (modeRoll < 0.22) {
      goals.push({ type: "score", target: stars[1] });
    } else if (modeRoll < 0.48) {
      const c1 = Math.floor(seeded(id * 9) * colorCount);
      goals.push({ type: "collect", color: c1, target: Math.round(10 + difficulty * 2.8) });
      if (seeded(id * 11) > 0.4) {
        const c2 = (c1 + 1 + Math.floor(seeded(id * 13) * (colorCount - 1))) % colorCount;
        goals.push({ type: "collect", color: c2, target: Math.round(8 + difficulty * 2.2) });
      }
    } else if (modeRoll < 0.68) {
      goals.push({ type: "ice", target: Math.round(6 + difficulty * 2) });
      if (seeded(id * 19) > 0.45) {
        goals.push({
          type: "collect",
          color: Math.floor(seeded(id * 21) * colorCount),
          target: Math.round(8 + difficulty * 1.8),
        });
      }
    } else if (modeRoll < 0.85) {
      goals.push({ type: "stone", target: Math.round(3 + difficulty * 1.2) });
      goals.push({ type: "score", target: stars[0] });
    } else {
      goals.push({ type: "ice", target: Math.round(5 + difficulty) });
      goals.push({ type: "stone", target: Math.round(2 + difficulty * 0.8) });
    }

    const ice = [];
    const stone = [];
    const hasIceGoal = goals.some((g) => g.type === "ice");
    const hasStoneGoal = goals.some((g) => g.type === "stone");

    if (hasIceGoal || (id > 4 && seeded(id * 23) > 0.5)) {
      const count = hasIceGoal
        ? goals.find((g) => g.type === "ice").target
        : Math.round(3 + difficulty);
      for (let i = 0; i < count * 3 && ice.length < count; i++) {
        const r = Math.floor(seeded(id * 31 + i * 7) * rows);
        const c = Math.floor(seeded(id * 37 + i * 11) * cols);
        const key = r + "," + c;
        if (!ice.includes(key) && r > 0) ice.push(key);
      }
      if (hasIceGoal) goals.find((x) => x.type === "ice").target = Math.max(1, ice.length);
    }

    if (hasStoneGoal || (id > 5 && seeded(id * 29) > 0.55)) {
      const count = hasStoneGoal
        ? goals.find((g) => g.type === "stone").target
        : Math.round(2 + difficulty * 0.7);
      for (let i = 0; i < count * 4 && stone.length < count; i++) {
        const r = Math.floor(seeded(id * 41 + i * 5) * (rows - 1));
        const c = Math.floor(seeded(id * 43 + i * 9) * cols);
        const key = r + "," + c;
        if (!stone.includes(key) && !ice.includes(key)) stone.push(key);
      }
      if (hasStoneGoal) goals.find((x) => x.type === "stone").target = Math.max(1, stone.length);
    }

    const holes = [];
    if (id >= 18 && seeded(id * 47) > 0.45) {
      const hc = 2 + Math.floor(seeded(id * 53) * 5);
      for (let i = 0; i < hc; i++) {
        const r = Math.floor(seeded(id * 59 + i) * rows);
        const c = i % 2 === 0 ? 0 : cols - 1;
        const key = r + "," + c;
        if (!ice.includes(key) && !stone.includes(key)) holes.push(key);
      }
    }

    // Double ice layers on hard late levels
    const iceLayers = {};
    ice.forEach((k) => {
      iceLayers[k] = isHard && id > 30 && seeded(id + k.length * 3) > 0.6 ? 2 : 1;
    });

    return {
      id,
      world,
      worldIdx: idx,
      cols,
      rows,
      colors: colorCount,
      moves,
      goals,
      stars,
      ice,
      iceLayers,
      stone,
      holes,
      isCastle,
      isHard,
      difficulty: Math.round(difficulty * 10) / 10,
    };
  }

  const LEVELS = [];
  for (let i = 1; i <= PACK; i++) LEVELS.push(makeLevel(i));

  function getLevel(id) {
    if (id < 1) id = 1;
    if (id <= LEVELS.length) return JSON.parse(JSON.stringify(LEVELS[id - 1]));
    return JSON.parse(JSON.stringify(makeLevel(id)));
  }

  function getWorldForLevel(id) {
    const w = Math.min(WORLDS.length, Math.ceil(id / 10));
    return WORLDS[w - 1] || WORLDS[WORLDS.length - 1];
  }

  global.JL_LEVELS = {
    WORLDS,
    TOTAL: PACK,
    PACK,
    COLORS: 6,
    getLevel,
    getWorldForLevel,
    LEVELS,
    makeLevel,
  };
})(typeof window !== "undefined" ? window : globalThis);
