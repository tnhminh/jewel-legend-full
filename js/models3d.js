/**
 * 3D GLB showcase — smooth 60fps home logo
 * Models: Polygonal Mind CC0 · optimized render path
 */
import * as THREE from "three";
import { GLTFLoader } from "../vendor/three/GLTFLoader.js";

const GEM_URLS = [
  "assets/models/Gem01_Art.glb",
  "assets/models/Gem02_Art.glb",
  "assets/models/Gem03_Art.glb",
];

const COLORS = [
  0xff3d68, 0x2ec8f0, 0x3ddc8a, 0xffd000, 0xc43dff, 0xff8c1a,
];

const LOOK = new THREE.Vector3(0, 0.1, 0);
const _tmp = new THREE.Vector3();

function resolveUrl(path) {
  try {
    return new URL(path, document.baseURI).href;
  } catch {
    return path;
  }
}

/** Cheap jewel look — Standard is ~2–3× faster than Physical+transmission */
function jewelMaterial(hex) {
  const c = new THREE.Color(hex);
  return new THREE.MeshStandardMaterial({
    color: c,
    metalness: 0.35,
    roughness: 0.18,
    emissive: c.clone().multiplyScalar(0.28),
    emissiveIntensity: 0.65,
    envMapIntensity: 1.1,
    flatShading: false,
    side: THREE.FrontSide,
  });
}

function applyMaterial(root, hex) {
  const mat = jewelMaterial(hex);
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.material = mat;
    obj.castShadow = false;
    obj.receiveShadow = false;
    obj.frustumCulled = true;
    // reduce overdraw cost on dense meshes
    if (obj.geometry && !obj.geometry.boundingSphere) {
      obj.geometry.computeBoundingSphere();
    }
  });
}

function fitUpright(root, targetSize) {
  root.rotation.set(0, 0, 0);
  root.position.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);

  let box = new THREE.Box3().setFromObject(root);
  let size = box.getSize(new THREE.Vector3());

  // Many gem GLBs are authored flat — stand them up once
  if (size.y < size.x * 0.85 || size.y < size.z * 0.85) {
    root.rotation.x = -Math.PI / 2;
    root.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(root);
    size = box.getSize(new THREE.Vector3());
  }

  const max = Math.max(size.x, size.y, size.z) || 1;
  root.scale.setScalar(targetSize / max);
  root.updateMatrixWorld(true);
  box.setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  root.position.sub(center);
  // sit slightly above origin after center
  root.position.y += box.getSize(new THREE.Vector3()).y * 0.02;
}

function isMobile() {
  return (
    (typeof window !== "undefined" && window.innerWidth < 480) ||
    (typeof navigator !== "undefined" && /Mobi|Android/i.test(navigator.userAgent || ""))
  );
}

class Home3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ready = false;
    this.disposed = false;
    this.running = false;
    this.floaters = [];
    this.heroPivot = null;
    this.disc = null;
    this._t0 = 0;
    this._last = 0;
    this._cache = new Map(); // url -> prepared Group template
    this._visHandler = null;
    this._resizeHandler = null;
    this._resizeRaf = 0;

    const mobile = isMobile();
    const w = Math.max(1, canvas.clientWidth || 200);
    const h = Math.max(1, canvas.clientHeight || 200);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: !mobile,
      powerPreference: "high-performance",
      stencil: false,
      depth: true,
    });
    // Cap DPR — biggest smoothness win on phones
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75));
    this.renderer.setSize(w, h, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    // Avoid expensive auto-clear thrash
    this.renderer.setClearColor(0x000000, 0);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 20);
    this.camera.position.set(0, 0.4, 3.4);
    this.camera.lookAt(LOOK);

    // Lean lighting (3 lights total)
    this.scene.add(new THREE.HemisphereLight(0xfff0ff, 0x3a2080, 1.15));
    const key = new THREE.DirectionalLight(0xffffff, 1.85);
    key.position.set(2.5, 4.5, 3);
    this.scene.add(key);
    const fill = new THREE.PointLight(0xffa0e8, 1.35, 12);
    fill.position.set(-2.2, 0.8, 2.2);
    this.scene.add(fill);

    // soft disc
    const discMat = new THREE.MeshBasicMaterial({
      color: 0x9b5cff,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(1.05, 32), discMat);
    this.disc.rotation.x = -Math.PI / 2;
    this.disc.position.y = -0.82;
    this.scene.add(this.disc);

    this.loader = new GLTFLoader();
    this._bindLifecycle();
    this._loadAll();
  }

  _bindLifecycle() {
    this._resizeHandler = () => {
      if (this._resizeRaf) cancelAnimationFrame(this._resizeRaf);
      this._resizeRaf = requestAnimationFrame(() => {
        this._resizeRaf = 0;
        this.resize();
      });
    };
    window.addEventListener("resize", this._resizeHandler, { passive: true });

    // Pause when tab hidden — prevent catch-up hitch on return
    this._visHandler = () => {
      if (document.hidden) this.stop();
      else if (this._shouldRun()) this.start();
    };
    document.addEventListener("visibilitychange", this._visHandler);
  }

  _shouldRun() {
    if (this.disposed || !this.ready) return false;
    if (document.hidden) return false;
    const home = document.getElementById("screen-home");
    return !!(home && home.classList.contains("active"));
  }

  _loadGltf(url) {
    if (this._cache.has(url)) {
      return Promise.resolve(this._cache.get(url));
    }
    const full = resolveUrl(url);
    return new Promise((resolve, reject) => {
      this.loader.load(
        full,
        (g) => {
          // Freeze template: one-time prep
          const template = g.scene;
          template.traverse((o) => {
            if (o.isMesh && o.geometry) {
              o.geometry.computeBoundingSphere();
            }
          });
          this._cache.set(url, template);
          resolve(template);
        },
        undefined,
        reject
      );
    });
  }

  _instance(template, size, color) {
    const gem = template.clone(true);
    fitUpright(gem, size);
    applyMaterial(gem, color);
    return gem;
  }

  async _loadAll() {
    try {
      // Load each unique model ONCE in parallel
      const templates = await Promise.all(GEM_URLS.map((u) => this._loadGltf(u)));

      // Hero
      const hero = this._instance(templates[0], 1.4, COLORS[4]);
      this.heroPivot = new THREE.Group();
      this.heroPivot.add(hero);
      this.heroPivot.position.set(0, 0.08, 0);
      this.scene.add(this.heroPivot);

      // 5 orbiters (enough variety, less fill-rate cost than 6)
      const count = isMobile() ? 4 : 5;
      for (let i = 0; i < count; i++) {
        const tpl = templates[i % templates.length];
        const gem = this._instance(tpl, 0.36 + (i % 3) * 0.05, COLORS[i % COLORS.length]);
        const pivot = new THREE.Group();
        // gem sits at local offset; we rotate the pivot for smooth orbit
        gem.position.set(1.32 + (i % 2) * 0.12, 0, 0);
        pivot.add(gem);
        pivot.rotation.y = (i / count) * Math.PI * 2;
        pivot.rotation.z = ((i % 3) - 1) * 0.08;
        this.scene.add(pivot);
        this.floaters.push({
          pivot,
          gem,
          baseY: -0.08 + (i % 3) * 0.12,
          orbitSpeed: 0.28 + i * 0.035,
          spinSpeed: 0.7 + i * 0.12,
          bobSpeed: 1.1 + i * 0.15,
          bobAmp: 0.1,
          phase: (i / count) * Math.PI * 2,
        });
      }

      this.ready = true;
      this.start();
    } catch (err) {
      console.error("[JL3D] load failed", err);
      this.canvas.style.display = "none";
      document.body.classList.add("no-webgl");
      const fb = document.querySelector(".logo-gem-fallback");
      if (fb) fb.style.display = "block";
    }
  }

  resize() {
    if (this.disposed) return;
    const w = Math.max(1, this.canvas.clientWidth || 200);
    const h = Math.max(1, this.canvas.clientHeight || 200);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  start() {
    if (this.disposed || !this.ready || this.running) return;
    this.running = true;
    this._last = performance.now();
    if (!this._t0) this._t0 = this._last;
    // Three's loop is well-paced vs manual rAF chaining
    this.renderer.setAnimationLoop((now) => this._frame(now));
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  _frame(now) {
    if (this.disposed || !this.running) return;

    // Clamped delta → no multi-frame catch-up jumps after tab focus
    let dt = (now - this._last) / 1000;
    if (dt > 0.05) dt = 0.05; // max 50ms step
    if (dt < 0) dt = 0;
    this._last = now;
    const t = (now - this._t0) / 1000;

    // Hero — smooth continuous spin + soft bob
    if (this.heroPivot) {
      this.heroPivot.rotation.y += dt * 0.55;
      this.heroPivot.position.y = 0.08 + Math.sin(t * 1.15) * 0.07;
      this.heroPivot.rotation.z = Math.sin(t * 0.65) * 0.06;
    }

    // Disc pulse (opacity only — cheap)
    if (this.disc) {
      this.disc.material.opacity = 0.12 + 0.06 * (0.5 + 0.5 * Math.sin(t * 1.6));
      const s = 1 + 0.04 * Math.sin(t * 1.3);
      this.disc.scale.set(s, s, s);
    }

    // Orbiters: rotate pivot (GPU-friendly path), bob on local Y
    for (let i = 0; i < this.floaters.length; i++) {
      const f = this.floaters[i];
      f.pivot.rotation.y += dt * f.orbitSpeed;
      f.gem.rotation.y += dt * f.spinSpeed;
      f.gem.rotation.x = Math.sin(t * f.bobSpeed + f.phase) * 0.22;
      f.gem.position.y = f.baseY + Math.sin(t * f.bobSpeed + f.phase) * f.bobAmp;
    }

    // Gentle camera sway — no lookAt alloc
    this.camera.position.x = Math.sin(t * 0.12) * 0.12;
    this.camera.position.y = 0.4 + Math.sin(t * 0.18) * 0.04;
    this.camera.lookAt(LOOK);

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    this.stop();
    if (this._resizeHandler) window.removeEventListener("resize", this._resizeHandler);
    if (this._visHandler) document.removeEventListener("visibilitychange", this._visHandler);
    this.renderer.dispose();
    this._cache.clear();
  }
}

let home3d = null;

export function initHome3D() {
  const canvas = document.getElementById("home-3d");
  if (!canvas || home3d) return home3d;

  try {
    const test = document.createElement("canvas");
    if (!test.getContext("webgl") && !test.getContext("experimental-webgl")) {
      document.body.classList.add("no-webgl");
      return null;
    }
  } catch {
    document.body.classList.add("no-webgl");
    return null;
  }

  home3d = new Home3D(canvas);

  // Start/stop with home screen visibility
  const home = document.getElementById("screen-home");
  if (home) {
    const obs = new MutationObserver(() => {
      if (!home3d) return;
      if (home.classList.contains("active") && !document.hidden) {
        canvas.style.opacity = "1";
        home3d.resize();
        home3d.start();
      } else {
        canvas.style.opacity = "0";
        home3d.stop();
      }
    });
    obs.observe(home, { attributes: true, attributeFilter: ["class"] });
  }

  return home3d;
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => initHome3D());
} else {
  initHome3D();
}

window.JL_3D = { initHome3D };
