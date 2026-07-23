/**
 * 3D GLB showcase — home logo + floating gems
 * Models: Polygonal Mind CC0 (via OS3A / ToxSam mirror)
 */
import * as THREE from "three";
import { GLTFLoader } from "../vendor/three/GLTFLoader.js";

const GEM_URLS = [
  "assets/models/Gem01_Art.glb",
  "assets/models/Gem02_Art.glb",
  "assets/models/Gem03_Art.glb",
];
const CRYSTAL_URLS = [
  "assets/models/Crystal_Small_01.glb",
  "assets/models/Crystal_Small_02.glb",
  "assets/models/Crystal_Small_03.glb",
];

const COLORS = [
  0xff3d68, // red
  0x2ec8f0, // blue
  0x3ddc8a, // green
  0xffd000, // yellow
  0xc43dff, // purple
  0xff8c1a, // orange
];

function resolveUrl(path) {
  // respect <base href> for GitHub Pages
  try {
    return new URL(path, document.baseURI).href;
  } catch {
    return path;
  }
}

function jewelMaterial(hex) {
  const c = new THREE.Color(hex);
  return new THREE.MeshPhysicalMaterial({
    color: c,
    metalness: 0.15,
    roughness: 0.12,
    transmission: 0.35,
    thickness: 0.6,
    ior: 1.8,
    transparent: true,
    opacity: 0.95,
    emissive: c.clone().multiplyScalar(0.22),
    emissiveIntensity: 0.55,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    reflectivity: 0.9,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
  });
}

function tintMesh(root, hex) {
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.material = jewelMaterial(hex);
    obj.castShadow = false;
    obj.receiveShadow = false;
  });
}

function centerAndScale(root, targetSize) {
  // upright-ish default then fit
  root.rotation.set(0, 0, 0);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const max = Math.max(size.x, size.y, size.z) || 1;
  const s = targetSize / max;
  root.scale.setScalar(s);
  root.updateMatrixWorld(true);
  box.setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  root.position.sub(center);
  // tip gem upward if wider than tall (many gem models lie flat)
  if (size.x > size.y * 1.15 || size.z > size.y * 1.15) {
    root.rotation.x = -Math.PI / 2;
    root.updateMatrixWorld(true);
    box.setFromObject(root);
    const c2 = box.getCenter(new THREE.Vector3());
    root.position.sub(c2);
  }
}

class Home3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ready = false;
    this.disposed = false;
    this.floaters = [];
    this.hero = null;
    this._raf = 0;
    this._t0 = performance.now();

    const w = canvas.clientWidth || 200;
    const h = canvas.clientHeight || 200;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, w / h, 0.05, 50);
    this.camera.position.set(0, 0.15, 3.2);

    // lights — jewel showcase
    const amb = new THREE.AmbientLight(0xb8a0ff, 0.55);
    this.scene.add(amb);
    const key = new THREE.DirectionalLight(0xffffff, 1.35);
    key.position.set(2.5, 4, 3);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xff80d0, 0.55);
    fill.position.set(-3, 1, 2);
    this.scene.add(fill);
    const rim = new THREE.PointLight(0x80e0ff, 1.1, 12);
    rim.position.set(0, -1.2, 2);
    this.scene.add(rim);
    const spark = new THREE.PointLight(0xffd76a, 0.7, 8);
    spark.position.set(1.5, 1.5, 1);
    this.scene.add(spark);

    // soft ground glow disc
    const discGeo = new THREE.CircleGeometry(1.1, 48);
    const discMat = new THREE.MeshBasicMaterial({
      color: 0x9b5cff,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });
    this.disc = new THREE.Mesh(discGeo, discMat);
    this.disc.rotation.x = -Math.PI / 2;
    this.disc.position.y = -0.85;
    this.scene.add(this.disc);

    this.loader = new GLTFLoader();
    this._loadAll();
  }

  async _loadGltf(url) {
    const full = resolveUrl(url);
    return new Promise((resolve, reject) => {
      this.loader.load(full, (g) => resolve(g.scene), undefined, reject);
    });
  }

  async _loadAll() {
    try {
      // hero gem
      const heroScene = await this._loadGltf(GEM_URLS[0]);
      const hero = heroScene.clone(true);
      centerAndScale(hero, 1.35);
      tintMesh(hero, COLORS[4]); // purple
      this.heroPivot = new THREE.Group();
      this.heroPivot.add(hero);
      this.heroPivot.position.set(0, 0.05, 0);
      this.scene.add(this.heroPivot);
      this.hero = hero;

      // orbiting colored gems
      for (let i = 0; i < 6; i++) {
        const url = GEM_URLS[i % GEM_URLS.length];
        const scene = await this._loadGltf(url);
        const gem = scene.clone(true);
        centerAndScale(gem, 0.38 + (i % 3) * 0.06);
        tintMesh(gem, COLORS[i % COLORS.length]);
        const pivot = new THREE.Group();
        pivot.add(gem);
        const ang = (i / 6) * Math.PI * 2;
        const r = 1.35 + (i % 2) * 0.15;
        pivot.userData = {
          ang,
          r,
          y: -0.15 + (i % 3) * 0.18,
          spin: 0.8 + i * 0.15,
          bob: 0.4 + i * 0.1,
        };
        gem.position.set(Math.cos(ang) * r, pivot.userData.y, Math.sin(ang) * r);
        this.scene.add(pivot);
        this.floaters.push({ pivot, gem, data: pivot.userData });
      }

      // small crystal accents
      try {
        const cScene = await this._loadGltf(CRYSTAL_URLS[0]);
        for (let i = 0; i < 3; i++) {
          const c = cScene.clone(true);
          centerAndScale(c, 0.45);
          tintMesh(c, COLORS[(i * 2) % COLORS.length]);
          c.position.set((i - 1) * 0.9, -0.75, -0.6 - i * 0.1);
          c.rotation.y = i * 0.8;
          this.scene.add(c);
        }
      } catch (e) {
        console.warn("[JL3D] crystal load skip", e);
      }

      this.ready = true;
      this._loop();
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
    const w = this.canvas.clientWidth || 200;
    const h = this.canvas.clientHeight || 200;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _loop() {
    if (this.disposed) return;
    this._raf = requestAnimationFrame(() => this._loop());
    const t = (performance.now() - this._t0) / 1000;

    if (this.heroPivot) {
      this.heroPivot.rotation.y = t * 0.55;
      this.heroPivot.position.y = 0.05 + Math.sin(t * 1.2) * 0.08;
      this.heroPivot.rotation.z = Math.sin(t * 0.7) * 0.08;
    }
    if (this.disc) {
      this.disc.material.opacity = 0.12 + 0.08 * (0.5 + 0.5 * Math.sin(t * 2));
      this.disc.scale.setScalar(1 + 0.06 * Math.sin(t * 1.5));
    }

    for (const f of this.floaters) {
      const d = f.data;
      const ang = d.ang + t * 0.35;
      const y = d.y + Math.sin(t * d.bob + d.ang) * 0.12;
      f.gem.position.set(Math.cos(ang) * d.r, y, Math.sin(ang) * d.r);
      f.gem.rotation.y = t * d.spin;
      f.gem.rotation.x = Math.sin(t * 0.9 + d.ang) * 0.3;
    }

    this.camera.position.x = Math.sin(t * 0.15) * 0.15;
    this.camera.lookAt(0, 0, 0);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this._raf);
    this.renderer.dispose();
  }
}

let home3d = null;

export function initHome3D() {
  const canvas = document.getElementById("home-3d");
  if (!canvas || home3d) return home3d;
  // skip heavy 3D on very low-end if no WebGL
  try {
    const test = document.createElement("canvas");
    if (!test.getContext("webgl") && !test.getContext("experimental-webgl")) {
      return null;
    }
  } catch {
    return null;
  }
  home3d = new Home3D(canvas);
  window.addEventListener("resize", () => home3d && home3d.resize());
  // pause when not on home
  const obs = new MutationObserver(() => {
    const home = document.getElementById("screen-home");
    if (!home3d) return;
    if (home && home.classList.contains("active")) {
      if (!home3d._raf && home3d.ready) home3d._loop();
      canvas.style.opacity = "1";
    } else {
      cancelAnimationFrame(home3d._raf);
      home3d._raf = 0;
      canvas.style.opacity = "0";
    }
  });
  const home = document.getElementById("screen-home");
  if (home) obs.observe(home, { attributes: true, attributeFilter: ["class"] });
  return home3d;
}

// auto boot
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => initHome3D());
} else {
  initHome3D();
}

window.JL_3D = { initHome3D };
