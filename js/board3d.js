/**
 * Match-3 board as live 3D GLB gems with idle / swap / fall / pop animation
 */
import * as THREE from "three";
import { GLTFLoader } from "../vendor/three/GLTFLoader.js";

const GEM_URLS = [
  "assets/models/Gem01_Art.glb",
  "assets/models/Gem02_Art.glb",
  "assets/models/Gem03_Art.glb",
];

const HEX = [0xff3d68, 0x2ec8f0, 0x3ddc8a, 0xffd000, 0xc43dff, 0xff8c1a];

function resolveUrl(path) {
  try {
    return new URL(path, document.baseURI).href;
  } catch {
    return path;
  }
}

function matJewel(hex, emissiveScale = 0.3) {
  const c = new THREE.Color(hex);
  return new THREE.MeshStandardMaterial({
    color: c,
    metalness: 0.32,
    roughness: 0.16,
    emissive: c.clone().multiplyScalar(emissiveScale),
    emissiveIntensity: 0.7,
    envMapIntensity: 1.05,
  });
}

function matSpecial(hex) {
  const c = new THREE.Color(hex);
  return new THREE.MeshStandardMaterial({
    color: c,
    metalness: 0.55,
    roughness: 0.1,
    emissive: c.clone().multiplyScalar(0.45),
    emissiveIntensity: 1.0,
  });
}

function fitUpright(root, targetSize) {
  root.rotation.set(0, 0, 0);
  root.position.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(root);
  let size = box.getSize(new THREE.Vector3());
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
  root.position.sub(box.getCenter(new THREE.Vector3()));
}

function applyMat(root, material) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = material;
    o.castShadow = false;
    o.receiveShadow = false;
    if (o.geometry && !o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
  });
}

export class Board3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ready = false;
    this.board = null;
    this.cellSize = 1;
    this.cssW = 100;
    this.cssH = 100;
    this.selected = null;
    this.hint = null;
    this.booster = false;
    this.templates = [];
    this.mats = HEX.map((h) => matJewel(h));
    this.matsSpecial = HEX.map((h) => matSpecial(h));
    this.matRainbow = matSpecial(0xffffff);
    this.matRainbow.color.setHex(0xffe0ff);
    this.matRainbow.emissive.setHex(0xff80d0);
    this.matStone = new THREE.MeshStandardMaterial({
      color: 0x6a6560,
      metalness: 0.1,
      roughness: 0.85,
      flatShading: true,
    });
    this.matIce = new THREE.MeshPhysicalMaterial({
      color: 0xa8e4ff,
      metalness: 0.05,
      roughness: 0.08,
      transparent: true,
      opacity: 0.35,
      transmission: 0.55,
      thickness: 0.4,
      depthWrite: false,
    });
    this.matTileA = new THREE.MeshStandardMaterial({
      color: 0x3a1f78,
      metalness: 0.2,
      roughness: 0.75,
    });
    this.matTileB = new THREE.MeshStandardMaterial({
      color: 0x2a1458,
      metalness: 0.2,
      roughness: 0.8,
    });
    this.matTileHint = new THREE.MeshStandardMaterial({
      color: 0xffd76a,
      emissive: 0xffaa00,
      emissiveIntensity: 0.55,
      metalness: 0.3,
      roughness: 0.4,
    });
    this.matTileSel = new THREE.MeshStandardMaterial({
      color: 0xff80e0,
      emissive: 0xff40c0,
      emissiveIntensity: 0.7,
      metalness: 0.3,
      roughness: 0.35,
    });

    this.nodes = new Map(); // key "r,c" -> { gem, ice, stone, tile, seed, color, special, id }
    this._t0 = performance.now();
    this._last = this._t0;
    this._running = false;

    const mobile = typeof window !== "undefined" && window.innerWidth < 480;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: !mobile,
      powerPreference: "high-performance",
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setClearColor(0x1a0c40, 1);

    this.scene = new THREE.Scene();
    // Angled perspective — gems read as 3D solids, not top-down stamps
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
    this.camera.position.set(0, 11.5, 9.2);
    this.camera.lookAt(0, 0, 0.35);

    // Lights
    this.scene.add(new THREE.HemisphereLight(0xfff5ff, 0x302060, 1.15));
    const key = new THREE.DirectionalLight(0xffffff, 1.75);
    key.position.set(4, 14, 6);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xffa0e0, 0.7);
    fill.position.set(-5, 8, -3);
    this.scene.add(fill);
    const rim = new THREE.PointLight(0x80e8ff, 1.1, 35);
    rim.position.set(0, 5, 4);
    this.scene.add(rim);

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.tileGeo = new THREE.BoxGeometry(0.92, 0.12, 0.92);
    this.iceGeo = new THREE.BoxGeometry(0.88, 0.55, 0.88);
    this.stoneGeo = new THREE.DodecahedronGeometry(0.38, 0);

    this.loader = new GLTFLoader();
    this._loadPromise = this._loadTemplates();
  }

  async _loadTemplates() {
    const loadOne = (url) =>
      new Promise((resolve, reject) => {
        this.loader.load(
          resolveUrl(url),
          (g) => {
            const s = g.scene;
            s.traverse((o) => {
              if (o.isMesh && o.geometry) o.geometry.computeBoundingSphere();
            });
            resolve(s);
          },
          undefined,
          reject
        );
      });
    try {
      this.templates = await Promise.all(GEM_URLS.map(loadOne));
      this.ready = true;
      return true;
    } catch (e) {
      console.error("[Board3D] template load failed", e);
      this.ready = false;
      return false;
    }
  }

  whenReady() {
    return this._loadPromise;
  }

  _makeGem(colorIdx, special) {
    if (!this.templates.length) return new THREE.Group();
    const tpl = this.templates[Math.abs(colorIdx) % this.templates.length];
    const gem = tpl.clone(true);
    fitUpright(gem, special ? 0.78 : 0.72);
    const isRainbow = special === "rainbow" || colorIdx < 0;
    let mat;
    if (isRainbow) mat = this.matRainbow.clone();
    else if (special) mat = this.matsSpecial[colorIdx % this.matsSpecial.length];
    else mat = this.mats[colorIdx % this.mats.length];
    applyMat(gem, mat);
    const pivot = new THREE.Group();
    pivot.add(gem);
    pivot.userData.mesh = gem;
    pivot.userData.rainbow = isRainbow;
    return pivot;
  }

  _cellKey(r, c) {
    return r + "," + c;
  }

  _worldPos(r, c, cols, rows) {
    // centered board, y-up orthographic looking down → x right, z down rows
    const x = (c - (cols - 1) / 2) * 1;
    const z = (r - (rows - 1) / 2) * 1;
    return { x, z };
  }

  setBoard(board) {
    this.board = board;
    this._rebuildAll();
  }

  _clearNodes() {
    for (const n of this.nodes.values()) {
      if (n.group) this.root.remove(n.group);
    }
    this.nodes.clear();
    // clear leftover
    while (this.root.children.length) this.root.remove(this.root.children[0]);
  }

  _rebuildAll() {
    if (!this.board || !this.ready) return;
    this._clearNodes();
    const { rows, cols, grid } = this.board;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = grid[r][c];
        const group = new THREE.Group();
        const { x, z } = this._worldPos(r, c, cols, rows);
        group.position.set(x, 0, z);

        // tile
        const tile = new THREE.Mesh(
          this.tileGeo,
          (r + c) % 2 === 0 ? this.matTileA : this.matTileB
        );
        tile.position.y = -0.08;
        group.add(tile);

        const node = {
          group,
          tile,
          gem: null,
          ice: null,
          stone: null,
          seed: (r * 17 + c * 31) % 1000,
          id: null,
          color: null,
          special: null,
        };

        if (cell && cell.hole) {
          tile.visible = false;
        } else if (cell && cell.stone) {
          const stone = new THREE.Mesh(this.stoneGeo, this.matStone);
          stone.position.y = 0.22;
          group.add(stone);
          node.stone = stone;
        } else if (cell) {
          if (cell.color >= 0 || cell.color === -2 || cell.special) {
            const g = this._makeGem(
              cell.color === -2 ? 0 : cell.color,
              cell.special || (cell.color === -2 ? "rainbow" : null)
            );
            g.position.y = 0.28;
            group.add(g);
            node.gem = g;
            node.id = cell.id;
            node.color = cell.color;
            node.special = cell.special;
          }
          if (cell.ice > 0) {
            const ice = new THREE.Mesh(this.iceGeo, this.matIce);
            ice.position.y = 0.22;
            ice.scale.y = cell.ice > 1 ? 1.25 : 1;
            group.add(ice);
            node.ice = ice;
          }
        }

        this.root.add(group);
        this.nodes.set(this._cellKey(r, c), node);
      }
    }
    this._fitCamera();
  }

  /**
   * Soft sync: update gems without full rebuild when ids move (gravity)
   */
  syncFromBoard() {
    if (!this.board || !this.ready) return;
    const { rows, cols, grid } = this.board;

    // Build map of existing gem groups by id for reuse during falls
    const byId = new Map();
    for (const n of this.nodes.values()) {
      if (n.gem && n.id != null) byId.set(n.id, n.gem);
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const key = this._cellKey(r, c);
        let node = this.nodes.get(key);
        const cell = grid[r][c];
        const { x, z } = this._worldPos(r, c, cols, rows);

        if (!node) {
          // shouldn't happen mid-level
          continue;
        }
        node.group.position.x = x;
        node.group.position.z = z;

        if (!cell || cell.hole) {
          this._clearSlotContent(node);
          if (node.tile) node.tile.visible = !cell || !cell.hole ? true : false;
          if (cell && cell.hole && node.tile) node.tile.visible = false;
          continue;
        }
        if (node.tile) node.tile.visible = true;

        // stone
        if (cell.stone) {
          if (node.gem) {
            node.group.remove(node.gem);
            node.gem = null;
            node.id = null;
          }
          if (!node.stone) {
            node.stone = new THREE.Mesh(this.stoneGeo, this.matStone);
            node.stone.position.y = 0.22;
            node.group.add(node.stone);
          }
          node.stone.visible = true;
        } else {
          if (node.stone) {
            node.group.remove(node.stone);
            node.stone = null;
          }

          // gem
          const isGem =
            cell.color >= 0 || cell.color === -2 || cell.special === "rainbow";
          if (isGem) {
            const needNew =
              !node.gem ||
              node.id !== cell.id ||
              node.color !== cell.color ||
              node.special !== cell.special;
            if (needNew) {
              if (node.gem) node.group.remove(node.gem);
              // try reuse from pool by id
              let g = null;
              if (byId.has(cell.id) && byId.get(cell.id).parent !== node.group) {
                // don't steal if already correct
              }
              g = this._makeGem(
                cell.color === -2 ? 0 : Math.max(0, cell.color),
                cell.special || (cell.color === -2 ? "rainbow" : null)
              );
              g.position.y = 0.28;
              node.group.add(g);
              node.gem = g;
              node.id = cell.id;
              node.color = cell.color;
              node.special = cell.special;
            }
          } else if (node.gem) {
            node.group.remove(node.gem);
            node.gem = null;
            node.id = null;
          }
        }

        // ice
        if (cell.ice > 0) {
          if (!node.ice) {
            node.ice = new THREE.Mesh(this.iceGeo, this.matIce);
            node.ice.position.y = 0.22;
            node.group.add(node.ice);
          }
          node.ice.visible = true;
          node.ice.scale.y = cell.ice > 1 ? 1.25 : 1;
        } else if (node.ice) {
          node.group.remove(node.ice);
          node.ice = null;
        }
      }
    }
  }

  _clearSlotContent(node) {
    if (node.gem) {
      node.group.remove(node.gem);
      node.gem = null;
    }
    if (node.ice) {
      node.group.remove(node.ice);
      node.ice = null;
    }
    if (node.stone) {
      node.group.remove(node.stone);
      node.stone = null;
    }
    node.id = null;
  }

  _fitCamera() {
    if (!this.board) return;
    const n = Math.max(this.board.cols, this.board.rows);
    const half = n / 2 + 0.15;
    this.camera.left = -half;
    this.camera.right = half;
    this.camera.top = half;
    this.camera.bottom = -half;
    this.camera.updateProjectionMatrix();
  }

  resize(cssW, cssH) {
    this.cssW = cssW;
    this.cssH = cssH;
    this.renderer.setSize(cssW, cssH, false);
    if (this.board) {
      this.cellSize = Math.min(cssW, cssH) / Math.max(this.board.cols, this.board.rows);
    }
    this._fitCamera();
  }

  setSelection(sel) {
    this.selected = sel;
  }
  setHint(hint) {
    this.hint = hint;
  }
  setBooster(on) {
    this.booster = !!on;
  }

  start() {
    if (this._running) return;
    this._running = true;
    this._last = performance.now();
    this.renderer.setAnimationLoop((t) => this._frame(t));
  }

  stop() {
    this._running = false;
    this.renderer.setAnimationLoop(null);
  }

  /**
   * Called from game when logical board changes significantly
   */
  refresh() {
    if (!this.ready || !this.board) return;
    this.syncFromBoard();
  }

  _frame(now) {
    if (!this._running) return;
    let dt = (now - this._last) / 1000;
    if (dt > 0.05) dt = 0.05;
    this._last = now;
    const t = (now - this._t0) / 1000;

    if (!this.board || !this.ready) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // Keep in sync lightly (cheap property reads)
    // Full rebuild only when structure drifts — game calls refresh after cascades

    const { rows, cols, grid } = this.board;
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const node = this.nodes.get(this._cellKey(r, c));
        if (!node) continue;
        const cell = grid[r][c];

        // tile highlight
        if (node.tile && cell && !cell.hole) {
          const isSel =
            this.selected && this.selected.r === r && this.selected.c === c;
          const isHint =
            this.hint &&
            ((this.hint.r1 === r && this.hint.c1 === c) ||
              (this.hint.r2 === r && this.hint.c2 === c));
          if (isSel) node.tile.material = this.matTileSel;
          else if (isHint) {
            node.tile.material = this.matTileHint;
            node.tile.material.emissiveIntensity = 0.35 + pulse * 0.45;
          } else node.tile.material = (r + c) % 2 === 0 ? this.matTileA : this.matTileB;
        }

        if (!cell || cell.hole || cell.stone) {
          if (node.stone) {
            node.stone.rotation.y = t * 0.15 + node.seed * 0.01;
          }
          continue;
        }

        // visual offsets from game animation state (hx/hy in px → world units)
        const cs = this.cellSize || 1;
        const ox = cell.hx ? cell.hx / cs : 0;
        const oz = cell.hy ? cell.hy / cs : 0;
        const { x, z } = this._worldPos(r, c, cols, rows);
        node.group.position.x = x + ox;
        node.group.position.z = z + oz;

        if (node.gem) {
          const seed = node.seed * 0.01;
          // idle auto-animation
          const mesh = node.gem;
          let scale = cell.scale != null ? cell.scale : 1;
          if (cell.pop) scale *= 0.15;
          if (
            this.selected &&
            this.selected.r === r &&
            this.selected.c === c
          ) {
            scale *= 1.12 + Math.sin(t * 8) * 0.03;
          }
          mesh.scale.setScalar(scale);

          // continuous spin + bob
          const spin = 0.55 + (node.seed % 5) * 0.08;
          mesh.rotation.y = t * spin + seed;
          mesh.rotation.x = Math.sin(t * 1.3 + seed) * 0.12;
          mesh.rotation.z = Math.cos(t * 0.9 + seed * 2) * 0.08;
          mesh.position.y = 0.28 + Math.sin(t * 2.1 + seed) * 0.04;

          // rainbow shimmer
          if (mesh.userData.rainbow || cell.special === "rainbow" || cell.color === -2) {
            const hue = (t * 0.25 + seed) % 1;
            const col = new THREE.Color().setHSL(hue, 0.85, 0.55);
            mesh.traverse((o) => {
              if (o.isMesh && o.material && o.material.isMaterial) {
                if (o.material.emissive) o.material.emissive.copy(col);
                o.material.color.copy(col);
              }
            });
          }
        }

        if (node.ice) {
          node.ice.rotation.y = Math.sin(t * 0.5 + node.seed) * 0.05;
        }
      }
    }

    if (this.booster) {
      // slight warm clear
      this.renderer.setClearColor(0x2a1848, 1);
    } else {
      this.renderer.setClearColor(0x1a0c40, 1);
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.stop();
    this._clearNodes();
    this.renderer.dispose();
  }
}

// Singleton bound to #board
let instance = null;

export async function initBoard3D(canvas) {
  if (instance) return instance;
  instance = new Board3D(canvas);
  const ok = await instance.whenReady();
  if (!ok) {
    instance = null;
    return null;
  }
  window.JL_BOARD3D = instance;
  return instance;
}

window.JL_BOARD3D_INIT = initBoard3D;
