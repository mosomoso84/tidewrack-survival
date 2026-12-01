/* tw_render.js — Tidewrack の全描画: 地面・資源・焚き火明かり・狼・プレイヤー・HUD（HP/空腹・インベントリ・時計）。
   描画内の一切の動きは world.tick 由来（Date.now 禁止）。 */
(() => {
'use strict';

const T = TW.T;
const C = TW.C;

function rr(ctx, x, y, w, h, r) { // 角丸矩形パス
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color, align, bold) {
  ctx.font = (bold ? 'bold ' : '') + size + 'px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

// ---- 資源と構造物 ----

function drawTree(ctx, wx, wy, node, tx, ty, seed) {
  if (node.amount <= 0) { // 伐り終え: 切り株と玉切り（=採った木の残景）
    ctx.fillStyle = C.trunk;
    ctx.fillRect(wx - 5, wy - 3, 10, 8);
    ctx.fillStyle = '#7a5a38';
    ctx.fillRect(wx - 12, wy + 6, 9, 5);
    ctx.fillRect(wx + 3, wy + 7, 11, 5);
    return;
  }
  ctx.fillStyle = C.trunk;
  ctx.fillRect(wx - 3, wy - 2, 6, 12);
  const h = TW.hash2d(tx, ty, seed);
  ctx.fillStyle = C.canopy[Math.floor(h * C.canopy.length)];
  ctx.beginPath(); ctx.arc(wx, wy - 14, 13, 0, 7); ctx.fill();
  ctx.fillStyle = C.canopy[Math.floor(TW.hash2d(tx + 7, ty, seed) * C.canopy.length)];
  ctx.beginPath(); ctx.arc(wx - 8, wy - 6, 9, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(wx + 8, wy - 6, 9, 0, 7); ctx.fill();
}

function drawRockNode(ctx, wx, wy, node) {
  if (node.amount <= 0) { // 割った跡: 岩片の山
    ctx.fillStyle = C.rockDark;
    ctx.beginPath(); ctx.ellipse(wx - 6, wy + 4, 6, 3, 0.3, 0, 7); ctx.fill();
    ctx.fillStyle = C.rock;
    ctx.beginPath(); ctx.ellipse(wx + 5, wy + 5, 7, 3.4, -0.2, 0, 7); ctx.fill();
    return;
  }
  ctx.fillStyle = C.rockDark;
  ctx.beginPath();
  ctx.moveTo(wx - 11, wy + 8); ctx.lineTo(wx - 7, wy - 6); ctx.lineTo(wx + 2, wy - 10);
  ctx.lineTo(wx + 11, wy + 1); ctx.lineTo(wx + 8, wy + 9); ctx.closePath(); ctx.fill();
  ctx.fillStyle = C.rock;
  ctx.beginPath();
  ctx.moveTo(wx - 8, wy + 6); ctx.lineTo(wx - 4, wy - 4); ctx.lineTo(wx + 4, wy - 7);
  ctx.lineTo(wx + 8, wy + 2); ctx.closePath(); ctx.fill();
}

function drawBush(ctx, wx, wy, node) {
  ctx.fillStyle = C.bush;
  ctx.beginPath(); ctx.arc(wx - 6, wy, 8, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(wx + 6, wy, 8, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(wx, wy - 5, 8, 0, 7); ctx.fill();
  if (node.amount > 0) {
    ctx.fillStyle = C.berry;
    for (const [ox, oy] of [[-6, -2], [0, -7], [6, -1], [-2, 3], [4, 4]]) {
      ctx.beginPath(); ctx.arc(wx + ox, wy + oy, 2.4, 0, 7); ctx.fill();
    }
  }
}

function drawFire(ctx, s, tick, b) {
  // 薪
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.fillStyle = '#5d4126';
  ctx.rotate(0.5); ctx.fillRect(-11, -2.5, 22, 5); ctx.rotate(-1);
  ctx.fillRect(-11, -2.5, 22, 5);
  ctx.restore();
  // 炎（tick 同期の揺らぎ）
  const fl = 1 + 0.16 * Math.sin(tick * 0.31 + s.phase) + 0.08 * Math.sin(tick * 0.73 + s.phase * 2);
  const H = 22 * fl;
  ctx.fillStyle = C.fireEdge;
  ctx.beginPath();
  ctx.moveTo(s.x - 9, s.y + 2);
  ctx.quadraticCurveTo(s.x - 5 * fl, s.y - H * 0.55, s.x, s.y - H);
  ctx.quadraticCurveTo(s.x + 5 * fl, s.y - H * 0.55, s.x + 9, s.y + 2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = C.fireMid;
  ctx.beginPath();
  ctx.moveTo(s.x - 5.5, s.y + 1);
  ctx.quadraticCurveTo(s.x - 3 * fl, s.y - H * 0.4, s.x + Math.sin(tick * 0.5 + s.phase) * 1.5, s.y - H * 0.72);
  ctx.quadraticCurveTo(s.x + 3 * fl, s.y - H * 0.4, s.x + 5.5, s.y + 1);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = C.fireCore;
  ctx.beginPath(); ctx.ellipse(s.x, s.y - H * 0.22, 2.6, 4.6 * fl, 0, 0, 7); ctx.fill();
}

function drawFence(ctx, s) {
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(s.x - 12, s.y - 10, 4, 18);
  ctx.fillRect(s.x + 8, s.y - 10, 4, 18);
  ctx.fillStyle = '#8f6b42';
  ctx.fillRect(s.x - 14, s.y - 6, 28, 4);
  ctx.fillRect(s.x - 14, s.y + 2, 28, 4);
}

// ---- 生物 ----

function drawWolf(ctx, w, b) {
  const alpha = w.hp <= 0 ? Math.max(0, w.dying / 26) : 1;
  const sink = w.hp <= 0 ? (26 - w.dying) * 0.5 : 0;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(w.x, w.y + sink);
  ctx.rotate(w.facing);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(0, 3, 14, 5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = w.hitAnim > 0 ? '#e8e8ef' : C.wolfBody;
  ctx.beginPath(); ctx.ellipse(-2, 0, 13, 7, 0, 0, 7); ctx.fill();      // 胴
  ctx.beginPath(); ctx.ellipse(11, -1, 6.5, 5, 0, 0, 7); ctx.fill();    // 頭
  ctx.beginPath();                                                     // 耳
  ctx.moveTo(8, -5); ctx.lineTo(10, -11); ctx.lineTo(13, -5); ctx.closePath(); ctx.fill();
  ctx.moveTo(12, -5); ctx.lineTo(14.5, -10); ctx.lineTo(16, -4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = C.wolfDark;
  ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-21, -4 - Math.sin(TW.tickBob) * 2); ctx.lineTo(-14, 4); ctx.closePath(); ctx.fill(); // 尾
  ctx.fillStyle = '#2c2f36';
  ctx.beginPath(); ctx.ellipse(15.5, -0.5, 2.2, 1.6, 0, 0, 7); ctx.fill();  // 鼻先
  ctx.restore();
}

function drawPlayer(ctx, p, tick) {
  ctx.save();
  ctx.translate(p.x, p.y);
  const bob = p.moving ? Math.sin(tick / 5) * 1.2 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 4, 10, 4, 0, 0, 7); ctx.fill();
  ctx.rotate(p.facing);
  ctx.translate(0, bob);
  // 腕（採集・投擲で前方に伸びる）
  const reach = 6
    + (p.gatherAnim > 0 ? 8 * Math.sin((1 - p.gatherAnim / 18) * Math.PI) : 0)
    + (p.throwAnim > 0 ? 11 * Math.sin((1 - p.throwAnim / 14) * Math.PI) : 0);
  ctx.fillStyle = C.skin;
  ctx.beginPath(); ctx.arc(reach, -7, 3, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(5, 7, 3, 0, 7); ctx.fill();
  // 胴と麦藁帽
  ctx.fillStyle = C.shirt;
  ctx.beginPath(); ctx.ellipse(0, 0, 9, 10.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = C.hatBrim;
  ctx.beginPath(); ctx.arc(1, 0, 7.5, 0, 7); ctx.fill();
  ctx.fillStyle = C.hat;
  ctx.beginPath(); ctx.arc(1, 0, 5.4, 0, 7); ctx.fill();
  ctx.fillStyle = '#3a2716';
  ctx.beginPath(); ctx.arc(1, 0, 5.4, 0, 7); ctx.stroke && 0;
  ctx.restore();
  // 被弾の赤环
  if (p.hitAnim > 0) {
    ctx.strokeStyle = 'rgba(255,80,80,' + (p.hitAnim / 18 * 0.8).toFixed(2) + ')';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, 14 + (18 - p.hitAnim), 0, 7); ctx.stroke();
  }
}

// ---- HUD ----

function drawGaugeBar(ctx, x, y, w, h, v, color, label) {
  ctx.fillStyle = C.panelInk;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * Math.min(1, v / 100)), h - 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  text(ctx, label, x + 4, y + h - 3.5, 10, '#ffffff');
}

function drawSlotIcon(ctx, kind, cx, cy) {
  if (kind === 'wood') {
    ctx.fillStyle = C.woodItem;
    rr(ctx, cx - 11, cy - 5, 22, 7, 3); ctx.fill();
    rr(ctx, cx - 8, cy + 3, 18, 6, 3); ctx.fill();
    ctx.fillStyle = '#c9a06a';
    ctx.beginPath(); ctx.arc(cx - 10, cy - 1.5, 2.6, 0, 7); ctx.fill();
  } else if (kind === 'stone') {
    ctx.fillStyle = C.stoneItem;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 7); ctx.lineTo(cx - 6, cy - 5); ctx.lineTo(cx + 4, cy - 8);
    ctx.lineTo(cx + 10, cy + 1); ctx.lineTo(cx + 6, cy + 8); ctx.closePath(); ctx.fill();
  } else if (kind === 'berry' || kind === 'cooked') {
    const col = kind === 'berry' ? C.berry : C.cooked;
    for (const [ox, oy] of [[-5, 1], [5, 1], [0, -5]]) {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(cx + ox, cy + oy, 4.4, 0, 7); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.arc(cx - 6.5, cy - 0.5, 1.2, 0, 7); ctx.fill();
  }
}

function drawInventory(ctx, world) {
  const SW = 54, GAP = 8;
  const startX = (TW.VIEW_W - 6 * SW - 5 * GAP) / 2;
  const y = TW.VIEW_H - 72;
  ctx.fillStyle = 'rgba(10,14,22,0.42)';
  rr(ctx, startX - 12, y - 26, 6 * SW + 5 * GAP + 24, 78, 10); ctx.fill();
  text(ctx, 'Q campfire 3wood 2stone · F fence 2wood 1stone · E eat · C cook(near fire)',
    TW.VIEW_W / 2, y - 10, 12, 'rgba(240,230,210,0.9)', 'center');

  const inv = world.player.inv;
  const kinds = ['wood', 'stone', 'berry', 'cooked', null, null];
  const hints = { wood: 'Q·F', berry: 'E', cooked: 'E' };
  for (let i = 0; i < 6; i++) {
    const x = startX + i * (SW + GAP);
    ctx.fillStyle = C.slotBg;
    rr(ctx, x, y, SW, SW, 7); ctx.fill();
    const selected = (world.placing === 'fire' && kinds[i] === 'wood') || (world.placing === 'fence' && kinds[i] === 'wood');
    ctx.strokeStyle = selected ? '#ffd27a' : C.slotEdge;
    ctx.lineWidth = selected ? 2.5 : 1.5;
    rr(ctx, x + 0.5, y + 0.5, SW - 1, SW - 1, 7); ctx.stroke();
    const kind = kinds[i];
    if (kind) {
      drawSlotIcon(ctx, kind, x + SW / 2, y + SW / 2);
      const qty = inv[kind];
      if (qty > 0) {
        ctx.fillStyle = '#10151c';
        ctx.beginPath(); ctx.arc(x + SW - 9, y + SW - 9, 10, 0, 7); ctx.fill();
        ctx.strokeStyle = '#6b7687'; ctx.lineWidth = 1; ctx.stroke();
        text(ctx, String(qty), x + SW - 9, y + SW - 5, 11, '#ffffff', 'center', true);
      }
      if (hints[kind]) text(ctx, hints[kind], x + 5, y + 13, 10, 'rgba(255,255,255,0.75)');
    }
  }
}

function drawClockPanel(ctx, world) {
  const w = 88, h = 96, x = TW.VIEW_W - w - 12, y = 12;
  ctx.fillStyle = C.panelWood;
  rr(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = C.panelWoodEdge; ctx.lineWidth = 3;
  rr(ctx, x + 1.5, y + 1.5, w - 3, h - 3, 7); ctx.stroke();
  const day = TW.dayNumberAt(world.tick);
  text(ctx, 'Day ' + day, x + w / 2, y + 18, 14, C.textBright, 'center', true);

  const c = ((world.tick % TW.CYCLE) + TW.CYCLE) % TW.CYCLE;
  const isDay = c < TW.DAY_TICKS;
  const cx = x + w / 2, cy = y + 56, r = 24;
  ctx.fillStyle = isDay ? '#274b6d' : '#131a30';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#caa86b'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(202,168,107,0.6)'; ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
    ctx.lineTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7));
    ctx.stroke();
  }
  // 太阳/月Icon
  if (isDay) {
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath(); ctx.arc(cx - 11, cy - 9, 5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx - 11 + Math.cos(a) * 6.5, cy - 9 + Math.sin(a) * 6.5);
      ctx.lineTo(cx - 11 + Math.cos(a) * 8.5, cy - 9 + Math.sin(a) * 8.5);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#dfe6f5';
    ctx.beginPath(); ctx.arc(cx - 11, cy - 9, 5.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#131a30';
    ctx.beginPath(); ctx.arc(cx - 13.6, cy - 10.8, 4.6, 0, 7); ctx.fill();
  }
  // 周期針
  const a = -Math.PI / 2 + (c / TW.CYCLE) * Math.PI * 2;
  ctx.strokeStyle = C.textBright; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
  ctx.stroke();
  ctx.fillStyle = C.textBright;
  ctx.beginPath(); ctx.arc(cx, cy, 2.4, 0, 7); ctx.fill();
}

function drawHudPanels(ctx, world) {
  const p = world.player;
  // 左上: 木枠の HP / 空腹
  ctx.fillStyle = C.panelWood;
  rr(ctx, 12, 12, 272, 84, 8); ctx.fill();
  ctx.strokeStyle = C.panelWoodEdge; ctx.lineWidth = 3;
  rr(ctx, 13.5, 13.5, 269, 81, 7); ctx.stroke();
  text(ctx, 'TIDEWRACK', 22, 30, 11, 'rgba(240,230,210,0.75)', 'left', true);
  drawGaugeBar(ctx, 70, 38, 200, 15, p.hp, C.hp, 'HP ' + Math.ceil(p.hp));
  drawGaugeBar(ctx, 70, 62, 200, 15, p.hunger, C.hunger, 'FOOD ' + Math.ceil(p.hunger));
  drawInventory(ctx, world);
  drawClockPanel(ctx, world);
}

// ---- メイン ----

TW.renderFrame = function (ctx, world) {
  const tick = world.tick;
  TW.tickBob = tick * 0.2; // 狼の尾など微小アニメ共有位相（tick 由来）
  const cam = world.cam;
  const b = TW.daylightAt(tick);

  ctx.fillStyle = '#0b1626';
  ctx.fillRect(0, 0, TW.VIEW_W, TW.VIEW_H);
  if (world.ground) ctx.drawImage(world.ground, cam.x, cam.y, TW.VIEW_W, TW.VIEW_H, 0, 0, TW.VIEW_W, TW.VIEW_H);

  // 視点内の資源ノード
  const tx0 = Math.max(0, Math.floor(cam.x / 32) - 2), tx1 = Math.min(TW.WORLD_W - 1, Math.ceil((cam.x + TW.VIEW_W) / 32) + 1);
  const ty0 = Math.max(0, Math.floor(cam.y / 32) - 2), ty1 = Math.min(TW.WORLD_H - 1, Math.ceil((cam.y + TW.VIEW_H) / 32) + 1);
  const drawables = [];
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      const node = world.resources.get(ty * TW.WORLD_W + tx);
      if (node) drawables.push({ y: ty * 32 + 16, kind: node.kind, node, tx, ty });
    }
  }
  for (const s of world.structures) drawables.push({ y: s.y, kind: 'structure', s });
  for (const w of world.wolves) drawables.push({ y: w.y, kind: 'wolf', w });
  drawables.push({ y: world.player.y, kind: 'player' });
  drawables.sort((a, b2) => a.y - b2.y);

  for (const d of drawables) {
    const wx = d.node ? d.tx * 32 + 16 : (d.s || d.w || world.player).x;
    const wy = d.node ? d.ty * 32 + 16 : (d.s || d.w || world.player).y;
    if (wx < cam.x - 64 || wx > cam.x + TW.VIEW_W + 64 || wy < cam.y - 80 || wy > cam.y + TW.VIEW_H + 80) continue;
    if (d.kind === 'tree') drawTree(ctx, wx, wy, d.node, d.tx, d.ty, world.seed);
    else if (d.kind === 'rock') drawRockNode(ctx, wx, wy, d.node);
    else if (d.kind === 'bush') drawBush(ctx, wx, wy, d.node);
    else if (d.kind === 'structure') (d.s.kind === 'fire' ? drawFire : drawFence)(ctx, d.s, tick, b);
    else if (d.kind === 'wolf') drawWolf(ctx, d.w, b);
    else drawPlayer(ctx, world.player, tick);
  }

  // 飛翔体（石）
  for (const pr of world.projectiles) {
    ctx.strokeStyle = 'rgba(200,208,218,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(pr.x - pr.vx * 2, pr.y - pr.vy * 2); ctx.lineTo(pr.x, pr.y); ctx.stroke();
    ctx.fillStyle = C.stoneItem;
    ctx.beginPath(); ctx.arc(pr.x, pr.y, 4, 0, 7); ctx.fill();
  }

  // 夕暮れティント → 夜オーバーレイ → 焚き火の明かり
  const dusk = TW.duskTintAt(tick);
  if (dusk > 0.01) {
    ctx.fillStyle = 'rgba(255,112,38,' + (0.2 * dusk).toFixed(3) + ')';
    ctx.fillRect(0, 0, TW.VIEW_W, TW.VIEW_H);
  }
  const nightAlpha = Math.max(0, (0.72 - b) * 0.78);
  if (nightAlpha > 0.01) {
    ctx.fillStyle = 'rgba(8,14,42,' + nightAlpha.toFixed(3) + ')';
    ctx.fillRect(0, 0, TW.VIEW_W, TW.VIEW_H);
    for (const s of world.structures) {
      if (s.kind !== 'fire') continue;
      const flick = 1 + 0.06 * Math.sin(tick * 0.23 + s.phase);
      const r = TW.FIRE_LIGHT_R * flick;
      const g = ctx.createRadialGradient(s.x, s.y, 6, s.x, s.y, r);
      g.addColorStop(0, 'rgba(255,180,90,' + (0.5 * nightAlpha * 2).toFixed(3) + ')');
      g.addColorStop(0.45, 'rgba(255,140,60,' + (0.26 * nightAlpha * 2).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,120,50,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, 7); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  // 夜は狼の目だけ光る
  if (b < 0.55) {
    for (const w of world.wolves) {
      if (w.hp <= 0) continue;
      ctx.fillStyle = C.eyeGlow;
      const px1 = w.x + Math.cos(w.facing + 0.5) * 9;
      const py1 = w.y + Math.sin(w.facing + 0.5) * 9 - 2;
      const px2 = w.x + Math.cos(w.facing - 0.4) * 9;
      const py2 = w.y + Math.sin(w.facing - 0.4) * 9 - 2;
      ctx.beginPath(); ctx.arc(px1, py1, 1.8, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(px2, py2, 1.8, 0, 7); ctx.fill();
    }
  }

  // パーティクル
  for (const pt of world.particles) {
    ctx.globalAlpha = Math.max(0, 1 - pt.age / pt.life) * 0.9;
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;

  // 建築プレビュー
  if (world.placing) {
    const m = TW.mouseWorld(world);
    const chk = TW.placeCheck(world, world.placing, m.x, m.y);
    ctx.globalAlpha = 0.55;
    if (world.placing === 'fire') drawFire(ctx, { x: m.x, y: m.y, phase: 0 }, tick, b);
    else drawFence(ctx, { x: m.x, y: m.y });
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = chk.ok ? '#3fdd6a' : '#e23f3f';
    ctx.beginPath(); ctx.arc(m.x, m.y, 24, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
    text(ctx, world.placing === 'fire' ? 'Campfire — 3 wood 2 stone' : 'Fence — 2 wood 1 stone',
      m.x, m.y - 30, 12, '#eafbe6', 'center');
    text(ctx, 'click to place · Esc cancel', m.x, m.y + 40, 11, 'rgba(234,251,230,0.8)', 'center');
  }

  // フロートテキスト
  for (const f of world.floats) {
    ctx.globalAlpha = Math.max(0, 1 - f.age / 90);
    text(ctx, f.text, f.x, f.y, 14, f.color, 'center', true);
  }
  ctx.globalAlpha = 1;

  drawHudPanels(ctx, world);

  // 死亡オーバーレイ
  if (world.dead) {
    ctx.fillStyle = 'rgba(8,6,14,0.62)';
    ctx.fillRect(0, 0, TW.VIEW_W, TW.VIEW_H);
    const days = TW.dayNumberAt(tick);
    text(ctx, 'Tidewrack — you survived ' + days + (days === 1 ? ' day' : ' days'), TW.VIEW_W / 2, TW.VIEW_H / 2 - 10, 36, C.textBright, 'center', true);
    text(ctx, 'R — try again with seed ' + world.seed, TW.VIEW_W / 2, TW.VIEW_H / 2 + 26, 16, 'rgba(240,230,210,0.85)', 'center');
  }
};
})();
