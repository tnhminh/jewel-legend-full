/** Web Audio SFX + simple looping music bed */
(function (global) {
  let ctx = null;
  let sfxOn = true;
  let musicOn = true;
  let musicNodes = null;
  let musicTimer = null;

  function ac() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, slide) {
    if (!sfxOn) return;
    const c = ac();
    if (!c) return;
    const t0 = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.08, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function noise(dur, gain) {
    if (!sfxOn) return;
    const c = ac();
    if (!c) return;
    const n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = c.createBufferSource();
    const g = c.createGain();
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 1200;
    src.buffer = buf;
    g.gain.value = gain || 0.06;
    src.connect(f);
    f.connect(g);
    g.connect(c.destination);
    src.start();
  }

  function stopMusic() {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
    if (musicNodes) {
      try {
        musicNodes.gain.gain.exponentialRampToValueAtTime(0.0001, ac().currentTime + 0.3);
      } catch (_) {}
      setTimeout(() => {
        try {
          musicNodes.oscs.forEach((o) => o.stop());
        } catch (_) {}
        musicNodes = null;
      }, 350);
    }
  }

  function startMusic() {
    if (!musicOn) return;
    const c = ac();
    if (!c || musicNodes) return;

    const master = c.createGain();
    master.gain.value = 0.035;
    master.connect(c.destination);

    // soft pad chord loop
    const notes = [196, 246.94, 293.66, 329.63]; // G minor-ish
    const oscs = notes.map((f, i) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = i % 2 ? "triangle" : "sine";
      o.frequency.value = f;
      g.gain.value = 0.2;
      o.connect(g);
      g.connect(master);
      o.start();
      return o;
    });

    // gentle arpeggio
    const arp = [392, 493.88, 587.33, 659.25, 587.33, 493.88];
    let step = 0;
    musicTimer = setInterval(() => {
      if (!musicOn || !ctx) return;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = "sine";
      o.frequency.value = arp[step % arp.length];
      const t0 = c.currentTime;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.04, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + 0.4);
      step++;
    }, 480);

    musicNodes = { oscs, gain: master };
  }

  const SFX = {
    setSfx(v) { sfxOn = !!v; },
    setMusic(v) {
      musicOn = !!v;
      if (!musicOn) stopMusic();
      else startMusic();
    },
    isSfx() { return sfxOn; },
    isMusic() { return musicOn; },
    unlock() {
      ac();
      if (musicOn && !musicNodes) startMusic();
    },
    startMusic,
    stopMusic,
    setEnabled(v) { sfxOn = !!v; }, // back-compat
    swap() { tone(420, 0.06, "triangle", 0.05); tone(520, 0.05, "triangle", 0.04); },
    invalid() { tone(180, 0.12, "sawtooth", 0.04, 90); },
    match(combo) {
      const base = 480 + Math.min(combo, 8) * 40;
      tone(base, 0.1, "sine", 0.07);
      tone(base * 1.5, 0.12, "triangle", 0.04);
    },
    special() { tone(600, 0.08, "square", 0.05); tone(900, 0.15, "sine", 0.06, 400); },
    drop() { tone(280, 0.05, "sine", 0.03, 200); },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => {
        setTimeout(() => tone(f, 0.18, "triangle", 0.07), i * 90);
      });
    },
    lose() {
      tone(300, 0.2, "sawtooth", 0.05, 100);
      setTimeout(() => tone(180, 0.3, "triangle", 0.05), 150);
    },
    click() { tone(660, 0.04, "square", 0.03); },
    star() { tone(880, 0.12, "sine", 0.06); tone(1320, 0.15, "triangle", 0.04); },
    bomb() { noise(0.2, 0.1); tone(120, 0.25, "sawtooth", 0.06, 40); },
    rocket() { tone(200, 0.2, "sawtooth", 0.05, 800); noise(0.15, 0.05); },
    claim() {
      [660, 880, 1100].forEach((f, i) => setTimeout(() => tone(f, 0.1, "triangle", 0.06), i * 70));
    },
  };

  global.JL_AUDIO = SFX;
})(typeof window !== "undefined" ? window : globalThis);
