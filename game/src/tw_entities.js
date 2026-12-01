/* tw_entities.js — Tidewrack の登場人物: プレイヤーの移動・空腹・アニメ、狼の湧き・追跡・咬傷 AI。
   乱数はすべて world.rng（決定論）。Date.now は使わず tick だけで進める。 */
(() => {
'use strict';

TW.makePlayer = function (x, y) {
  return {
    x, y,
    hp: TW.PLAYER_HP,
    hunger: TW.PLAYER_HUNGER,
    facing: 0,
    moving: false,
    gatherAnim: 0,
    throwAnim: 0,
    hitAnim: 0,
    inv: { wood: 0, stone: 0, berry: 0, cooked: 0 },
  };
};

TW.makeWolf = function (world, x, y, mode) {
  return {
    x, y,
    hp: TW.WOLF_HP,
    mode,                    // 'night'（追跡）| 'wander'（日中の見回り）
    facing: 0,
    biteCd: 0,
    hitAnim: 0,
    dying: 0,
    wanderCd: 20,
    wanderTo: null,
    vx: 0, vy: 0,            // 咬後・被弾のバックオフ減衰
  };
};

function steer(world, e, tx, ty, speed) {
  const d = Math.hypot(tx - e.x, ty - e.y);
  if (d < 1.5) return;
  const nx = e.x + ((tx - e.x) / d) * speed;
  const ny = e.y + ((ty - e.y) / d) * speed;
  if (TW.passableAt(world, nx, e.y)) e.x = nx;
  if (TW.passableAt(world, e.x, ny)) e.y = ny;
  e.facing = Math.atan2(ty - e.y, tx - e.x);
}

TW.updatePlayer = function (world) {
  const p = world.player;
  if (world.dead) return;
  const k = world.keys;
  const dx = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
  const dy = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);
  p.moving = dx !== 0 || dy !== 0;
  if (p.moving) {
    const n = Math.hypot(dx, dy);
    const nx = p.x + (dx / n) * TW.PLAYER_SPEED;
    const ny = p.y + (dy / n) * TW.PLAYER_SPEED;
    if (TW.passableAt(world, nx, p.y)) p.x = Math.max(10, Math.min(TW.WORLD_W * TW.TILE - 10, nx));
    if (TW.passableAt(world, p.x, ny)) p.y = Math.max(10, Math.min(TW.WORLD_H * TW.TILE - 10, ny));
  }
  const m = TW.mouseWorld(world);
  p.facing = Math.atan2(m.y - p.y, m.x - p.x);

  // 空腹は 180 s で 0、以降 HP が減る
  p.hunger = Math.max(0, p.hunger - TW.HUNGER_DRAIN);
  if (p.hunger === 0) p.hp -= TW.STARVE_HP_DRAIN;
  if (p.hitAnim > 0) p.hitAnim--;
  if (p.gatherAnim > 0) p.gatherAnim--;
  if (p.throwAnim > 0) p.throwAnim--;
  if (p.hp <= 0) { p.hp = 0; world.dead = true; }
};

// 森の縁から、指定距離帯かつプレイヤーから十分遠い湧き点を選ぶ。
TW.pickSpawnSpot = function (world, minD, maxD) {
  const cand = world.forestEdge.filter((s) => {
    const d = Math.hypot(s.x - world.player.x, s.y - world.player.y);
    return d >= minD && d <= maxD;
  });
  if (cand.length === 0) return null;
  return cand[Math.floor(world.rng() * cand.length)];
};

// 夜明け・日暮れの境界を跨いだtickでのみ湧く（tick 単位なので決定論）。
function spawnPhase(world) {
  const c = world.tick % TW.CYCLE;
  const prev = world.prevC;
  if (prev < TW.DAY_TICKS && c >= TW.DAY_TICKS) {
    // 夜明け → 夜: 1 + 夜次数/2（上限 5）
    world.nights += 1;
    const n = Math.min(1 + Math.floor(world.nights / 2), TW.WOLF_MAX_NIGHT);
    for (let i = 0; i < n; i++) {
      const spot = TW.pickSpawnSpot(world, 320, 900);
      if (spot) world.wolves.push(TW.makeWolf(world, spot.x, spot.y, 'night'));
    }
  } else if (c < prev) {
    // 夜 → 翌朝: 見回りの 1 匹だけ残す（夜狼は朝に退散）
    world.wolves = world.wolves.filter((w) => w.mode === 'wander');
    if (!world.wolves.some((w) => w.hp > 0)) {
      const spot = TW.pickSpawnSpot(world, 280, 700);
      if (spot) world.wolves.push(TW.makeWolf(world, spot.x, spot.y, 'wander'));
    }
  }
  world.prevC = c;
}

TW.updateWolves = function (world) {
  spawnPhase(world);
  const p = world.player;
  const fires = world.structures.filter((s) => s.kind === 'fire');

  for (const w of world.wolves) {
    if (w.hp <= 0) { if (w.dying > 0) w.dying--; continue; }
    if (w.biteCd > 0) w.biteCd--;
    if (w.hitAnim > 0) w.hitAnim--;

    // バックオフ減衰
    if (w.vx || w.vy) {
      if (TW.passableAt(world, w.x + w.vx, w.y + w.vy)) { w.x += w.vx; w.y += w.vy; }
      w.vx *= 0.82; w.vy *= 0.82;
      if (Math.hypot(w.vx, w.vy) < 0.05) { w.vx = 0; w.vy = 0; }
    }

    const dp = Math.hypot(p.x - w.x, p.y - w.y);

    // 焚き火は狼を半径 140 px に近づけない（明かりの外縁で反針路）
    let repel = null;
    for (const f of fires) {
      const df = Math.hypot(f.x - w.x, f.y - w.y);
      if (df < TW.FIRE_REPEL_R && (!repel || df < repel.d)) repel = { f, d: df };
    }
    if (repel) {
      steer(world, w, w.x * 2 - repel.f.x, w.y * 2 - repel.f.y, TW.WOLF_SPEED * 0.9);
      continue;
    }

    const chaseR = w.mode === 'night' ? TW.WOLF_CHASE : TW.WOLF_WANDER_CHASE;
    if (!world.dead && dp < chaseR) {
      if (dp < TW.WOLF_BITE_RANGE && w.biteCd === 0) {
        w.biteCd = TW.WOLF_BITE_CD;
        TW.playerHit(world, w);
      } else {
        steer(world, w, p.x, p.y, TW.WOLF_SPEED);
      }
    } else {
      // 徘徊: 森の縁付近をのそのそ
      if (--w.wanderCd <= 0 || !w.wanderTo) {
        w.wanderCd = 90 + Math.floor(world.rng() * 120);
        const near = world.forestEdge.filter((s) => Math.hypot(s.x - w.x, s.y - w.y) < 240);
        w.wanderTo = near.length > 0
          ? near[Math.floor(world.rng() * near.length)]
          : { x: w.x + (world.rng() - 0.5) * 200, y: w.y + (world.rng() - 0.5) * 200 };
      }
      steer(world, w, w.wanderTo.x, w.wanderTo.y, TW.WOLF_SPEED * 0.28);
    }
  }

  world.wolves = world.wolves.filter((w) => w.hp > 0 || w.dying > 0);
};

/** 狼に咬まれた: HP-12、被弾アニメ、狼は小バックオフ。 */
TW.playerHit = function (world, wolf) {
  const p = world.player;
  p.hp -= TW.WOLF_BITE_DMG;
  p.hitAnim = 18;
  if (p.hp <= 0) { p.hp = 0; world.dead = true; }
  const d = Math.hypot(wolf.x - p.x, wolf.y - p.y) || 1;
  wolf.vx = ((wolf.x - p.x) / d) * 2.4;
  wolf.vy = ((wolf.y - p.y) / d) * 2.4;
  TW.addFloat(world, p.x, p.y - 24, '-' + TW.WOLF_BITE_DMG, '#ff8d8d');
};
})();
