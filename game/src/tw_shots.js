/* tw_shots.js — 審査スクショ 4 枚の撮影台本。?shot=<name>&seed=N で発動。
   setup で世界を整え、check 条件の成立を tick 単位で待ち、freeze 直前にフロートテキストと
   明かりの揺らぎパーティクルを再噴霧して world.paused + window.__shotDone を立てる。 */
(() => {
'use strict';

// 円周上の通れる点（中心から r、24 方向順）
function ringSpot(world, cx, cy, r) {
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (TW.passableAt(world, x, y)) return { x, y };
  }
  return { x: cx + r, y: cy };
}

// ノードのそば、半径 r の円で「最寄りノードが当該ノードになる」通れる点
function spotBeside(world, nodeX, nodeY, r) {
  let first = null;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const x = nodeX + Math.cos(a) * r, y = nodeY + Math.sin(a) * r;
    if (!TW.passableAt(world, x, y)) continue;
    if (!first) first = { x, y };
    const n = TW.nearestNode(world, x, y, TW.GATHER_RANGE);
    if (n && Math.hypot(n.x - nodeX, n.y - nodeY) < 1) return { x, y };
  }
  return first;
}

// world の resources の node に index と px 中心を焼き付ける
function indexNodes(world) {
  const W = TW.WORLD_W;
  for (const [i, node] of world.resources) {
    node.i = i;
    node.x = (i % W) * 32 + 16;
    node.y = Math.floor(i / W) * 32 + 16;
  }
}

// 資源ノードを kind 別に全列挙（indexNodes 済みであること）
function nodesOfKind(world, kind) {
  const out = [];
  for (const [, node] of world.resources) {
    if (node.kind !== kind || node.amount <= 0) continue;
    out.push(node);
  }
  return out;
}

function expectedCam(world) {
  return {
    x: Math.max(0, Math.min(TW.WORLD_W * 32 - TW.VIEW_W, world.player.x - TW.VIEW_W / 2)),
    y: Math.max(0, Math.min(TW.WORLD_H * 32 - TW.VIEW_H, world.player.y - TW.VIEW_H / 2)),
  };
}

function setPreviewMouse(world, wx, wy) {
  const cam = expectedCam(world);
  world.mouse.x = wx - cam.x;
  world.mouse.y = wy - cam.y;
}

function pushStruct(world, kind, x, y) {
  world.structures.push({
    kind, x, y,
    phase: world.rng() * Math.PI * 2,
    sparkOffset: Math.floor(world.rng() * 5),
  });
}

function fireSparkSpray(world, n) {
  for (const s of world.structures) {
    if (s.kind === 'fire') TW.burst(world, s.x, s.y - 6, n, { speed: 1.5, life: [26, 56], grav: -0.012 });
  }
}

const SCRIPTS = {
  // 01: 夕暮れ（明るさ 0.45 付近）・浜辺の焚き火と柵 2・狼 1 匹が明かり縁に接近中
  'dusk-cove': {
    setup(world) {
      const p = world.player;
      world.tick = 5700; world.prevC = 5699;      // 夕暮れ傾斜の途中から
      const fire = ringSpot(world, p.x, p.y, 22);
      pushStruct(world, 'fire', fire.x, fire.y);
      let fences = 0;
      for (let k = 0; k < 24 && fences < 2; k++) {
        const a = (k / 24) * Math.PI * 2;
        const fx = fire.x + Math.cos(a) * 58, fy = fire.y + Math.sin(a) * 58;
        if (!TW.passableAt(world, fx, fy)) continue;
        let tooClose = false;
        for (const s of world.structures) {
          if (s.kind === 'fence' && Math.hypot(s.x - fx, s.y - fy) < 46) tooClose = true;
        }
        if (tooClose) continue;
        pushStruct(world, 'fence', fx, fy);
        fences++;
      }
      p.inv.wood = 5; p.inv.stone = 3; p.inv.berry = 2;
      p.hp = 92; p.hunger = 64;
      // 狼は焚き火から約 300 の環上に置く: 走って明かり縁（追撃が火の退行と釣合う 140 付近）に
      // 夕暮れバンドの窓内に着ける距離。これより遠いと黄昏の傾きが過ぎてしまう。
      const ws = ringSpot(world, fire.x, fire.y, 300);
      world.wolves.push(TW.makeWolf(world, ws.x, ws.y, 'night'));
      this.fire = fire;
    },
    check(world) {
      const b = TW.daylightAt(world.tick);
      if (b < 0.44 || b > 0.46) return false;
      return world.wolves.some((w) => {
        const d = Math.hypot(w.x - this.fire.x, w.y - this.fire.y);
        return d >= 126 && d <= 190;
      });
    },
    spray(world) {
      fireSparkSpray(world, 26);
      TW.addFloat(world, this.fire.x, this.fire.y - 46, 'the firelight holds the dark back', '#ffd9a0');
    },
  },

  // 02: 深夜・焚き火の明かり円の中央にプレイヤー・外縁に狼 2・石が飛途中
  'night-watch': {
    hold: 1, // 石が狼に当たる前の「飛途中」で止める
    setup(world) {
      const p = world.player;
      world.tick = 6400; world.prevC = 6399;      // 夜半
      const fire = ringSpot(world, p.x, p.y, 16);
      pushStruct(world, 'fire', fire.x, fire.y);
      p.hp = 72; p.hunger = 38;
      p.inv.stone = 4; p.inv.wood = 2; p.inv.berry = 1;
      const w1s = ringSpot(world, p.x, p.y, 150);
      const w2s = ringSpot(world, p.x, p.y, 330);
      const w1 = TW.makeWolf(world, w1s.x, w1s.y, 'night');
      const w2 = TW.makeWolf(world, w2s.x, w2s.y, 'night');
      w1.hp = 18;
      world.wolves.push(w1, w2);
      this.throwAt = world.tick + 30;
      this.wolf = w1;
    },
    schedule(world) {
      return [{ at: this.throwAt, fn: (w) => { setPreviewMouse(w, this.wolf.x, this.wolf.y); TW.throwStone(w); } }];
    },
    check(world) {
      return world.projectiles.some((pr) => {
        const d = Math.hypot(pr.x - pr.ox, pr.y - pr.oy);
        return d >= 110 && d <= 260;
      });
    },
    spray(world) {
      fireSparkSpray(world, 30);
      TW.addFloat(world, world.player.x, world.player.y - 30, 'stone flies!', '#cfd4da');
    },
  },

  // 03: 日中・柵プレビュー載せ設置直前・伐採済み資源の残景・遠景に狼 1
  'craft-build': {
    setup(world) {
      const p = world.player;
      world.tick = 2200; world.prevC = 2200;      // 日中まっただ中
      indexNodes(world);
      // 近場の木 3 本と岩 2 個を伐り尽くし、切り株 3 と岩片の山 2 を残す
      const plan = [['tree', 3], ['rock', 2]];
      for (const spec of plan) {
        const kind = spec[0];
        let targets = spec[1];
        const list = nodesOfKind(world, kind)
          .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
        for (const target of list) {
          if (targets <= 0) break;
          while (target.amount > 0) {
            const spot = spotBeside(world, target.x, target.y, 30);
            if (!spot) break;
            p.x = spot.x; p.y = spot.y;
            world.gatherCd = 0;
            TW.tryGather(world);
          }
          targets--;
        }
      }
      world.floats.length = 0;
      world.particles.length = 0;
      world.placing = 'fence';
      const spot = ringSpot(world, p.x, p.y, 88);
      setPreviewMouse(world, spot.x, spot.y);
      const wp = TW.pickSpawnSpot(world, 380, 560) || ringSpot(world, p.x, p.y, 420);
      world.wolves.push(TW.makeWolf(world, wp.x, wp.y, 'wander'));
      this.preview = spot;
    },
    check(world) {
      return world.tick > world.shot.startTick + 12;
    },
    spray(world) {
      TW.burst(world, this.preview.x, this.preview.y, 14, { colors: ['#c9b075', '#e6d6a8'], speed: 1.1, life: [12, 30], grav: 0.02 });
      TW.addFloat(world, this.preview.x, this.preview.y - 34, 'fence — click to raise', '#eafbe6');
    },
  },

  // 04: 晴れ昼・ベリー採集フロート +3 berry・背景に島と海・森の隙間に狼
  'forage': {
    hold: 1, // フロートテキスト（+3 berry）が昇り切る直前で止め、読める年齢で凍る
    setup(world) {
      const p = world.player;
      world.tick = 1400; world.prevC = 1400;
      indexNodes(world);
      // 浜辺寄りのベリー低木を選ぶ（島の中心から遠い = 海の見える位置）
      const cx = (TW.WORLD_W * 32) / 2, cy = (TW.WORLD_H * 32) / 2;
      const bushes = nodesOfKind(world, 'bush')
        .sort((a, b) => Math.hypot(b.x - cx, b.y - cy) - Math.hypot(a.x - cx, a.y - cy));
      const bush = bushes.length > 0 ? bushes[0] : null;
      if (bush) {
        const spot = spotBeside(world, bush.x, bush.y, 34);
        if (spot) { p.x = spot.x; p.y = spot.y; }
      }
      world.floats.length = 0;
      world.particles.length = 0;
      world.gatherCd = 0;
      TW.tryGather(world);
      const wp = TW.pickSpawnSpot(world, 150, 320);
      if (wp) world.wolves.push(TW.makeWolf(world, wp.x, wp.y, 'wander'));
      this.bush = bush;
    },
    check(world) {
      return world.floats.some((f) => f.age >= 6 && f.age <= 16);
    },
    spray(world) {
      if (this.bush) TW.burst(world, this.bush.x, this.bush.y - 8, 10, { colors: ['#c8373b', '#e6565a'], speed: 0.9, life: [16, 34], grav: 0.02 });
    },
  },
};

/** 撮影開始。台本がなければ false。 */
TW.initShot = function (world, name) {
  const sc = SCRIPTS[name];
  if (!sc) return false;
  sc.setup(world);
  world.shot = {
    name,
    startTick: world.tick,
    check: (w) => sc.check(w),
    spray: (w) => sc.spray(w),
    scheduled: sc.schedule ? sc.schedule(world) : [],
    hold: sc.hold === undefined ? 8 : sc.hold,
    cool: -1,
    done: false,
  };
  return true;
};

/** 毎 tick: 予約実行 → 条件成立で噴霧 → 数 tick 待って凍結。 */
TW.updateShot = function (world) {
  const sh = world.shot;
  if (!sh || sh.done) return;
  for (const ev of sh.scheduled) {
    if (!ev.fired && world.tick >= ev.at) { ev.fired = true; ev.fn(world); }
  }
  if (sh.cool < 0) {
    if (sh.check(world)) { sh.spray(world); sh.cool = sh.hold; }
  } else {
    sh.cool--;
    if (sh.cool === 0) {
      world.paused = true;
      window.__shotDone = true;
      sh.done = true;
    }
  }
};
})();
