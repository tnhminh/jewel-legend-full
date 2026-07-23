/** Pro particle / floating score FX */
(function (global) {
  const COLORS = [
    "#ff4d78", "#5ef0ff", "#5dffb0", "#ffd76a", "#c44dff", "#ff9a3c",
  ];

  function layer() {
    return document.getElementById("fx-layer");
  }

  function floatText(x, y, text, color) {
    const el = document.createElement("div");
    el.className = "fx-float";
    el.textContent = text;
    el.style.left = x + "px";
    el.style.top = y + "px";
    if (color) el.style.color = color;
    const L = layer();
    if (!L) return;
    L.appendChild(el);
    setTimeout(() => el.remove(), 1000);
  }

  function burst(x, y, color, n) {
    const L = layer();
    if (!L) return;
    const count = n || 14;
    for (let i = 0; i < count; i++) {
      const sp = document.createElement("div");
      sp.className = "fx-spark";
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const dist = 24 + Math.random() * 48;
      const size = 3 + Math.random() * 7;
      sp.style.left = x + "px";
      sp.style.top = y + "px";
      const c = color || COLORS[i % COLORS.length];
      sp.style.background = c;
      sp.style.color = c;
      sp.style.boxShadow = `0 0 8px ${c}`;
      sp.style.setProperty("--dx", Math.cos(ang) * dist + "px");
      sp.style.setProperty("--dy", Math.sin(ang) * dist + "px");
      sp.style.width = size + "px";
      sp.style.height = size + "px";
      // diamond sparkles occasionally
      if (i % 3 === 0) sp.style.borderRadius = "2px";
      L.appendChild(sp);
      setTimeout(() => sp.remove(), 650);
    }
  }

  function clear() {
    const L = layer();
    if (L) L.innerHTML = "";
  }

  global.JL_FX = { floatText, burst, clear, COLORS };
})(typeof window !== "undefined" ? window : globalThis);
