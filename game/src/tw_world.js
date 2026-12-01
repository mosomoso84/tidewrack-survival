/* tw_world.js — Tidewrack 島世界の生成と照会: mulberry32 決定論 PRNG、地形、資源配置、通行判定、地面ベイク。 */
(() => {
'use strict';

// mulberry32: シード同一なら列も同一。生成・湧き・パーティクルの唯一の乱源。
TW.rngFromSeed = function (seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// 整数座標+シード → [0,1)。地面ディテール用の決定的ハッシュ（列に依存せずどこでも同じ値）。
TW.hash2d = function (x, y, seed) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1013904223)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// 格子値ノイズ（cells×cells の双線形 + smoothstep）。u,v は 0..1。
function makeNoise(rng, cells) {
  const stride = cells + 1;
  const g = new Float64Array(stride * stride);
  for (let i = 0; i < g.length; i++) g[i] = rng();
  return function (u, v) {
    const fx = Math.min(0.999999, Math.max(0, u)) * cells;
    const fy = Math.min(0.999999, Math.max(0, v)) * cells;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = fx - x0, ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const i0 = y0 * stride + x0;
    const a = g[i0], b = g[i0 + 1], c = g[i0 + stride], d = g[i0 + stride + 1];
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  };
}

// 標高 = 島形の径的減衰 + 粗い/細かいノイズ。0.40 以上で陸。
function elevation(u, v, dist, n1, n2) {
  return 1.08 - 1.55 * dist + 0.55 * (n1(u, v) - 0.5) + 0.26 * (n2(u, v) - 0.5);
}

/** シードから world を生成。tw_entities の TW.makePlayer に依存（script 順で先に定義済み）。 */
TW.generateWorld = function (seed) {
  const W = TW.WORLD_W, H = TW.WORLD_H;
  const n1 = makeNoise(TW.rngFromSeed((seed ^ 0x1f2e3d4c) >>> 0), 5);
  const n2 = makeNoise(TW.rngFromSeed((seed ^ 0x7a6b5c4d) >>> 0), 11);
  const tiles = new Uint8Array(W * H);
  const cx = (W - 1) / 2, cy = (H - 1) / 2;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dist = Math.hypot((x - cx) / cx, (y - cy) / cy);
      const e = elevation(x / (W - 1), y / (H - 1), dist, n1, n2);
      const t = e < 0.28 ? TW.T.DEEP : e < 0.40 ? TW.T.WATER : e < 0.47 ? TW.T.SAND
              : e < 0.66 ? TW.T.GRASS : e < 0.80 ? TW.T.FOREST : TW.T.ROCK;
      tiles[y * W + x] = t;
    }
  }

  // 資源: 森に木、草原にベリー低木、岩場に岩。
  const resources = new Map();
  const rrng = TW.rngFromSeed((seed ^ 0x2545f491) >>> 0);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const t = tiles[i];
      if (t === TW.T.FOREST && rrng() < 0.2) resources.set(i, { kind: 'tree', amount: TW.TREE_AMOUNT, respawnAt: -1 });
      else if (t === TW.T.GRASS && rrng() < 0.05) resources.set(i, { kind: 'bush', amount: TW.BUSH_YIELD, respawnAt: -1 });
      else if (t === TW.T.ROCK && rrng() < 0.1) resources.set(i, { kind: 'rock', amount: TW.ROCK_AMOUNT, respawnAt: -1 });
    }
  }

  // 森の縁（草・砂と隣接する森タイル）: 狼の湧き地点候補。
  const forestEdge = [];
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (tiles[y * W + x] !== TW.T.FOREST) continue;
      const openN = (dx, dy) => {
        const t = tiles[(y + dy) * W + x + dx];
        return t === TW.T.GRASS || t === TW.T.SAND;
      };
      if (openN(1, 0) || openN(-1, 0) || openN(0, 1) || openN(0, -1)) forestEdge.push({ x: x * 32 + 16, y: y * 32 + 16 });
    }
  }

  // 出現地点: 島中心に最も近い陸タイル。
  let spawn = { x: cx * 32 + 16, y: cy * 32 + 16 };
  let best = Infinity;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = tiles[y * W + x];
      if (t !== TW.T.GRASS && t !== TW.T.SAND) continue;
      const d = Math.hypot(x - cx, y - cy);
      if (d < best) { best = d; spawn = { x: x * 32 + 16, y: y * 32 + 16 }; }
    }
  }

  return {
    seed,
    tick: 0,
    prevC: 0,
    nights: 0,
    tiles,
    resources,
    respawnList: [],
    forestEdge,
    spawn,
    ground: null,               // TW.bakeGround が入れるベイク済み地面
    player: TW.makePlayer(spawn.x, spawn.y),
    wolves: [],
    structures: [],
    floats: [],
    particles: [],
    projectiles: [],
    keys: new Set(),
    mouse: { x: TW.VIEW_W / 2, y: TW.VIEW_H / 2 },   // 画面座標
    cam: { x: 0, y: 0 },
    placing: null,              // null | 'fire' | 'fence'
    gatherCd: 0,
    dead: false,
    paused: false,
    shot: null,
    rng: TW.rngFromSeed((seed ^ 0x5f356495) >>> 0),  // 実行中イベント用の別系統
  };
};

/** タイル種別（範囲外は深水）。 */
TW.tileAt = function (world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= TW.WORLD_W || ty >= TW.WORLD_H) return TW.T.DEEP;
  return world.tiles[ty * TW.WORLD_W + tx];
};
TW.tileAtPx = function (world, x, y) {
  return TW.tileAt(world, Math.floor(x / TW.TILE), Math.floor(y / TW.TILE));
};

const LAND = new Set([TW.T.SAND, TW.T.GRASS, TW.T.FOREST, TW.T.ROCK]);

/** その点を歩けるか（陸タイルかつ柵に重ならない）。 */
TW.passableAt = function (world, x, y) {
  if (!LAND.has(TW.tileAtPx(world, x, y))) return false;
  for (const s of world.structures) {
    if (s.kind === 'fence' && Math.hypot(x - s.x, y - s.y) < 18) return false;
  }
  return true;
};

/** 画面マウス座標 → 世界座標。 */
TW.mouseWorld = function (world) {
  return { x: world.mouse.x + world.cam.x, y: world.mouse.y + world.cam.y };
};

/** 地面全体をオフスクリーンへ 1 回ベイク（毎フレームはカメラ分ずらして貼るだけ）。 */
TW.bakeGround = function (world) {
  const T = TW.TILE;
  const cv = document.createElement('canvas');
  cv.width = TW.WORLD_W * T;
  cv.height = TW.WORLD_H * T;
  const g = cv.getContext('2d');
  const isLand = (tx, ty) => LAND.has(TW.tileAt(world, tx, ty));

  for (let ty = 0; ty < TW.WORLD_H; ty++) {
    for (let tx = 0; tx < TW.WORLD_W; tx++) {
      const t = TW.tileAt(world, tx, ty);
      const px = tx * T, py = ty * T;
      if (t === TW.T.DEEP) g.fillStyle = TW.C.deep;
      else if (t === TW.T.WATER) g.fillStyle = TW.C.water;
      else if (t === TW.T.SAND) g.fillStyle = TW.C.sand;
      else if (t === TW.T.GRASS) g.fillStyle = TW.C.grass;
      else if (t === TW.T.FOREST) g.fillStyle = TW.C.forestFloor;
      else g.fillStyle = TW.C.rock;
      g.fillRect(px, py, T, T);

      // 決定的な斑点・木目
      const n = t === TW.T.DEEP ? 2 : t === TW.T.WATER ? 3 : 4;
      for (let k = 0; k < n; k++) {
        const h1 = TW.hash2d(tx * 8 + k, ty * 8 + 3, world.seed);
        const h2 = TW.hash2d(tx * 8 + k + 5, ty * 8 + 7, world.seed ^ 0x77);
        const h3 = TW.hash2d(tx * 3 + k, ty * 5 + k, world.seed ^ 0x123);
        const sx = px + 2 + h1 * (T - 8);
        const sy = py + 2 + h2 * (T - 8);
        if (t === TW.T.DEEP || t === TW.T.WATER) {
          g.fillStyle = 'rgba(255,255,255,0.05)';
          g.fillRect(sx, sy, 9 + h3 * 7, 1);
        } else if (t === TW.T.ROCK) {
          g.fillStyle = TW.C.rockDark;
          g.fillRect(sx, sy, 2 + h3 * 6, 2);
        } else {
          g.fillStyle = t === TW.T.SAND ? TW.C.sandSpeck : t === TW.T.GRASS ? TW.C.grassSpeck : TW.C.forestSpeck;
          g.fillRect(sx, sy, 2 + h3 * 3, 2 + h3 * 2);
        }
      }

      // 陸に接する水面の縁は泡の帯
      if (t === TW.T.WATER || t === TW.T.DEEP) {
        g.fillStyle = 'rgba(220,240,248,0.5)';
        if (isLand(tx + 1, ty)) g.fillRect(px + T - 3, py, 3, T);
        if (isLand(tx - 1, ty)) g.fillRect(px, py, 3, T);
        if (isLand(tx, ty + 1)) g.fillRect(px, py + T - 3, T, 3);
        if (isLand(tx, ty - 1)) g.fillRect(px, py, T, 3);
      }
    }
  }
  world.ground = cv;
};
})();
