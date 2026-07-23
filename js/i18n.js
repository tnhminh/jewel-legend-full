/** VI / EN strings */
(function (global) {
  const STR = {
    vi: {
      play: "CHƠI",
      map: "Bản đồ",
      shop: "Cửa hàng",
      settings: "Cài đặt",
      daily: "Quà ngày",
      profile: "Hồ sơ",
      lives: "Mạng",
      gems: "Kim cương",
      stars: "Sao",
      level: "Màn",
      moves: "Lượt",
      score: "Điểm",
      start: "BẮT ĐẦU",
      back: "Quay lại",
      pause: "Tạm dừng",
      resume: "TIẾP TỤC",
      restart: "Chơi lại",
      quit: "Thoát màn",
      win: "Thắng rồi! 🎉",
      lose: "Hết lượt 😢",
      next: "MÀN TIẾP",
      retry: "Chơi lại",
      extraMoves: "+5 lượt · 50 💎",
      noLives: "Hết mạng! Chờ hồi hoặc dùng 💎",
      refillLife: "Hồi 1 mạng · 80 💎",
      sound: "Hiệu ứng âm thanh",
      music: "Nhạc nền",
      haptic: "Rung",
      hint: "Gợi ý nước đi",
      lang: "Ngôn ngữ",
      reset: "Xóa tiến độ",
      dailyClaim: "NHẬN QUÀ",
      dailyDone: "Đã nhận hôm nay",
      streak: "Chuỗi ngày",
      achievements: "Thành tựu",
      stats: "Thống kê",
      played: "Đã chơi",
      won: "Thắng",
      bestCombo: "Combo cao nhất",
      totalScore: "Tổng điểm",
      hard: "KHÓ",
      boss: "BOSS",
      preBoost: "Hỗ trợ trước màn",
      hammerTip: "Chọn 1 viên để đập",
      placeTip: "Chọn ô để đặt",
      shuffled: "Đã xáo trộn!",
      noMoves: "Không còn nước đi — đã xáo trộn!",
      needGems: "Không đủ kim cương!",
      outBooster: "Hết vật phẩm — mua ở cửa hàng!",
      tutorialTitle: "Cách chơi",
      tutorialBody:
        "Vuốt 2 viên kề nhau để đổi chỗ. Ghép ≥3 cùng màu để nổ!\n• 4 viên → Rocket\n• L hoặc T → Bom\n• 5 viên → Cầu vồng",
      gotIt: "HIỂU RỒI",
      install: "Cài app",
      offline: "Offline · Miễn phí",
      castleMap: "Bản đồ lâu đài",
      worldLegend: "Huyền thoại",
    },
    en: {
      play: "PLAY",
      map: "Map",
      shop: "Shop",
      settings: "Settings",
      daily: "Daily",
      profile: "Profile",
      lives: "Lives",
      gems: "Gems",
      stars: "Stars",
      level: "Level",
      moves: "Moves",
      score: "Score",
      start: "START",
      back: "Back",
      pause: "Paused",
      resume: "RESUME",
      restart: "Retry",
      quit: "Quit",
      win: "You win! 🎉",
      lose: "Out of moves 😢",
      next: "NEXT",
      retry: "Retry",
      extraMoves: "+5 moves · 50 💎",
      noLives: "No lives! Wait or spend 💎",
      refillLife: "Refill 1 life · 80 💎",
      sound: "Sound FX",
      music: "Music",
      haptic: "Haptics",
      hint: "Move hints",
      lang: "Language",
      reset: "Reset progress",
      dailyClaim: "CLAIM",
      dailyDone: "Claimed today",
      streak: "Day streak",
      achievements: "Achievements",
      stats: "Stats",
      played: "Played",
      won: "Won",
      bestCombo: "Best combo",
      totalScore: "Total score",
      hard: "HARD",
      boss: "BOSS",
      preBoost: "Start boosters",
      hammerTip: "Tap a gem to smash",
      placeTip: "Tap a cell to place",
      shuffled: "Board shuffled!",
      noMoves: "No moves — board shuffled!",
      needGems: "Not enough gems!",
      outBooster: "Out of boosters — visit the shop!",
      tutorialTitle: "How to play",
      tutorialBody:
        "Swipe adjacent gems to swap. Match 3+ of the same color!\n• 4 in a row → Rocket\n• L or T → Bomb\n• 5 in a row → Rainbow",
      gotIt: "GOT IT",
      install: "Install",
      offline: "Offline · Free",
      castleMap: "Castle map",
      worldLegend: "Legend",
    },
  };

  let lang = "vi";

  function t(key) {
    return (STR[lang] && STR[lang][key]) || STR.vi[key] || key;
  }

  function setLang(l) {
    lang = l === "en" ? "en" : "vi";
    try {
      document.documentElement.lang = lang;
    } catch (_) {}
  }

  function getLang() {
    return lang;
  }

  global.JL_I18N = { t, setLang, getLang, STR };
})(typeof window !== "undefined" ? window : globalThis);
