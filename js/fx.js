/** DOM particle / floating score FX */
(function (global) {
  const COLORS = [
    "#ff5c7a", "#5ce1ff", "#6dffb0", "#ffd56a", "#c44dff", "#ff9f4a",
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
    setTimeout(() => el.remove(), 950);
  }

  function burst(x, y, color, n) {
    const L = layer();
    if (!L) return;
    const count = n || 10;
    for (let i = 0; i < count; i++) {
      const sp = document.createElement("div");
      sp.className = "fx-spark";
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const dist = 20 + Math.random() * 36;
      sp.style.left = x + "px";
      sp.style.top = y + "px";
      sp.style.background = color || COLORS[i % COLORS.length];
      sp.style.setProperty("--dx", Math.cos(ang) * dist + "px");
      sp.style.setProperty("--dy", Math.sin(ang) * dist + "px");
      sp.style.width = 4 + Math.random() * 6 + "px";
      sp.style.height = sp.style.width;
      L.appendChild(sp);
      setTimeout(() => sp.remove(), 600);
    }
  }

  function clear() {
    const L = layer();
    if (L) L.innerHTML = "";
  }

  global.JL_FX = { floatText, burst, clear, COLORS };
})(typeof window !== "undefined" ? window : globalThis);
