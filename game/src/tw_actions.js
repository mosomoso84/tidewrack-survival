/* tw_actions.js — Tidewrack の行為: 採集・食事・料理・建築・石投げと、フロートテキスト/パーティクル/飛翔体の更新。 */
(() => {
'use strict';

const LANDSET = new Set([TW.T.SAND, TW.T.GRASS, TW.T.FOREST, TW.T.ROCK]);

TW.addFloat = function (world, x, y, text, color) {
  world.floats.push({ x, y, text, color: color || TW.C.floatText, age: 0 });
};

// 決定的バースト: 明かりの揺らぎ・命中火花・ Berry 弾け。
TW.burst = function (world, x, y, n, opt) {
  const o = opt || {};
  const colors = o.colors || ['#ffd27a', '#ff9d4d', '#ff6b35'];
  const speed = o.speed || 1.2;
  const life = o.life || [20, 48];
  const grav = o.grav === undefined ? -0.01 : o.grav;
  for (let i = 0; i < n; i++) {
    const a = world.rng() * Math.PI * 2;
    const sp = speed * (0.3 + 0.7 * world.rng());
    world.particles.push({
      x: x + (world.rng() - 0.5) * (o.spread || 8),
      y: y + (world.rng() - 0.5) * (o.spread || 8),
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      age: 0,
      life: Math.round(life[0] + world.rng() * (life[1] - life[0])),
      color: colors[Math.floor(world.rng() * colors.length)],
      size: 1.5 + world.rng() * 1.8,
      grav,
    });
  }
};

/** 焚き火の常時火花（tick 同期・決定論）。 */
TW.spawnFireSpark = function (world, s) {
  world.particles.push({
    x: s.x + (world.rng() - 0.5) * 10,
    y: s.y - 6,
    vx: (world.rng() - 0.5) * 0.35,
    vy: -0.6 - world.rng() * 0.7,
    age: 0,
    life: 26 + Math.floor(world.rng() * 26),
    color: world.rng() < 0.5 ? TW.C.fireCore : TW.C.fireMid,
    size: 1.4 + world.rng() * 1.4,
    grav: -0.008,
  });
};

/** 半径 range 内の現存資源ノード（尽きた低木を除く）。 */
TW.nearestNode = function (world, x, y, range) {
  const W = TW.WORLD_W;
  let best = null, bd = range;
  for (const [i, node] of world.resources) {
    if (node.amount <= 0) continue;
    const nx = (i % W) * 32 + 16, ny = Math.floor(i / W) * 32 + 16;
    const d = Math.hypot(nx - x, ny - y);
    if (d < bd) { bd = d; best = { i, node, x: nx, y: ny }; }
  }
  return best;
};

/** 最寄りの資源を採集（64 px 内・0.5 s クールダウン・フロートテキスト）。 */
TW.tryGather = function (world) {
  if (world.dead) return false;
  const p = world.player;
  if (world.gatherCd > 0) return false;
  const n = TW.nearestNode(world, p.x, p.y, TW.GATHER_RANGE);
  if (!n) return false;
  let gained = 0, label = '';
  if (n.node.kind === 'tree') {
    n.node.amount--; gained = 1; label = '+1 wood';   // 木 1 本に wood×3 入っている
    p.inv.wood += gained;
  } else if (n.node.kind === 'rock') {
    n.node.amount--; gained = 1; label = '+1 stone';  // 岩 1 個に stone×2 入っている
    p.inv.stone += gained;
  } else { // berry bush: 1 摘みで 3 ベリー、60 s で再生
    gained = TW.BUSH_YIELD; label = '+' + gained + ' berry';
    p.inv.berry += gained;
    n.node.amount = 0;
    n.node.respawnAt = world.tick + TW.BUSH_RESPAWN;
    world.respawnList.push(n.i);
  }
  world.gatherCd = TW.GATHER_CD;
  p.gatherAnim = 18;
  TW.addFloat(world, n.x, n.y - 14, label, '#eafbe6');
  return true;
};

/** E: 食べる。調理済み（+44）が生（+22）より優先。 */
TW.eatBerry = function (world) {
  const p = world.player;
  if (p.hunger >= 100) return false;
  if (p.inv.cooked > 0) {
    p.inv.cooked--;
    p.hunger = Math.min(100, p.hunger + TW.COOKED_FOOD);
    TW.addFloat(world, p.x, p.y - 26, '+' + TW.COOKED_FOOD + ' food (cooked)', '#f2c7ff');
    return true;
  }
  if (p.inv.berry > 0) {
    p.inv.berry--;
    p.hunger = Math.min(100, p.hunger + TW.BERRY_FOOD);
    TW.addFloat(world, p.x, p.y - 26, '+' + TW.BERRY_FOOD + ' food', '#ffd9a0');
    return true;
  }
  TW.addFloat(world, p.x, p.y - 26, 'nothing to eat', '#ff8d8d');
  return false;
};

/** C: 焚き火の近くでベリー 1 を調理する。 */
TW.cookBerry = function (world) {
  const p = world.player;
  if (p.inv.berry <= 0) return false;
  let nearFire = false;
  for (const s of world.structures) {
    if (s.kind === 'fire' && Math.hypot(s.x - p.x, s.y - p.y) < TW.COOK_RANGE) { nearFire = true; break; }
  }
  if (!nearFire) {
    TW.addFloat(world, p.x, p.y - 26, 'need a fire to cook', '#ff8d8d');
    return false;
  }
  p.inv.berry--;
  p.inv.cooked++;
  TW.addFloat(world, p.x, p.y - 26, '+1 cooked', '#f2c7ff');
  return true;
};

/** 配置可否: 陸・他構造物との間隔・コスト。 */
TW.placeCheck = function (world, kind, x, y) {
  if (!LANDSET.has(TW.tileAtPx(world, x, y))) return { ok: false, why: "can't build there" };
  for (const s of world.structures) {
    if (Math.hypot(s.x - x, s.y - y) < TW.FIRE_SPACING) return { ok: false, why: 'too close' };
  }
  const cost = kind === 'fire' ? TW.FIRE_COST : TW.FENCE_COST;
  const inv = world.player.inv;
  if (inv.wood < cost.wood || inv.stone < cost.stone) return { ok: false, why: 'not enough resources' };
  return { ok: true };
};

/** 建築配置（プレビュー位置にクリックで確定）。 */
TW.placeStructure = function (world) {
  if (!world.placing || world.dead) return false;
  const kind = world.placing;
  const m = TW.mouseWorld(world);
  const chk = TW.placeCheck(world, kind, m.x, m.y);
  if (!chk.ok) {
    TW.addFloat(world, m.x, m.y - 10, chk.why, '#ff8d8d');
    return false;
  }
  const cost = kind === 'fire' ? TW.FIRE_COST : TW.FENCE_COST;
  world.player.inv.wood -= cost.wood;
  world.player.inv.stone -= cost.stone;
  world.structures.push({
    kind, x: m.x, y: m.y,
    phase: world.rng() * Math.PI * 2,        // 炎の揺らぎ位相（決定論）
    sparkOffset: Math.floor(world.rng() * 5),
  });
  TW.addFloat(world, m.x, m.y - 18, kind === 'fire' ? 'campfire built' : 'fence raised', '#eafbe6');
  TW.burst(world, m.x, m.y, 10, { colors: ['#c9b075', '#9aa0aa'], speed: 1, life: [12, 26], grav: 0.02 });
  world.placing = null;
  return true;
};

/** 左クリック主行動: 配置中→配置、資源が近い→採集、それ以外→石投げ。 */
TW.primaryAction = function (world) {
  if (world.dead) return false;
  if (world.placing) return TW.placeStructure(world);
  if (TW.tryGather(world)) return true;
  return TW.throwStone(world);
};

/** 石投げ（stone 1 消費、射程 500 px、狼に命中で -10）。 */
TW.throwStone = function (world) {
  const p = world.player;
  if (p.inv.stone <= 0) return false;
  p.inv.stone--;
  p.throwAnim = 14;
  const m = TW.mouseWorld(world);
  const d = Math.hypot(m.x - p.x, m.y - p.y) || 1;
  world.projectiles.push({
    x: p.x, y: p.y - 6, ox: p.x, oy: p.y - 6,
    vx: ((m.x - p.x) / d) * TW.PROJ_SPEED,
    vy: ((m.y - p.y) / d) * TW.PROJ_SPEED,
    ttl: TW.PROJ_TTL,
  });
  return true;
};

/** フロート・パーティクル・飛翔体・採集 CD・低木再生の 1 tick 更新。 */
TW.updateEffects = function (world) {
  if (world.gatherCd > 0) world.gatherCd--;

  for (const f of world.floats) { f.age++; f.y -= 0.45; }
  world.floats = world.floats.filter((f) => f.age < 90);

  for (const pt of world.particles) {
    pt.age++;
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.vy += pt.grav;
  }
  world.particles = world.particles.filter((pt) => pt.age < pt.life);

  for (const pr of world.projectiles) {
    pr.x += pr.vx;
    pr.y += pr.vy;
    pr.ttl--;
    for (const w of world.wolves) {
      if (w.hp <= 0) continue;
      if (Math.hypot(w.x - pr.x, w.y - pr.y) < 18) {
        w.hp -= TW.STONE_DMG;
        w.hitAnim = 12;
        const d = Math.hypot(w.x - pr.x, w.y - pr.y) || 1;
        w.vx = ((w.x - pr.x) / d) * 2.2;
        w.vy = ((w.y - pr.y) / d) * 2.2;
        pr.ttl = 0;
        TW.burst(world, pr.x, pr.y, 12, { colors: ['#cfd4da', '#9aa0aa'], speed: 1.6, life: [10, 22], grav: 0.03 });
        if (w.hp <= 0) { w.dying = 26; TW.addFloat(world, w.x, w.y - 18, 'wolf driven off', '#eafbe6'); }
        break;
      }
    }
  }
  world.projectiles = world.projectiles.filter((pr) => pr.ttl > 0);

  // ベリー低木の 60 s 再生
  if (world.respawnList.length > 0) {
    const still = [];
    for (const i of world.respawnList) {
      const node = world.resources.get(i);
      if (node && world.tick >= node.respawnAt) node.amount = TW.BUSH_YIELD;
      else if (node && node.amount <= 0) still.push(i);
    }
    world.respawnList = still;
  }
};
})();
