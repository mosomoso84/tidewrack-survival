/* tw_main.js — Tidewrack の主ループ・入力・状態機械と撮影用同期フック window.Tidewrack。
   シミュレーションは固定 dt=1/60 の tick。撮影は rAF 非依存で step(n)/render() を呼べる。 */
(() => {
'use strict';

const params = new URLSearchParams(location.search);
const seedRaw = params.get('seed');
const seed = seedRaw !== null && Number.isFinite(Number(seedRaw)) ? Number(seedRaw) : 42;
const shotName = params.get('shot');

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const s = Math.min(window.innerWidth / TW.VIEW_W, window.innerHeight / TW.VIEW_H);
  canvas.style.width = Math.floor(TW.VIEW_W * s) + 'px';
  canvas.style.height = Math.floor(TW.VIEW_H * s) + 'px';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

let world = null;

function newWorld() {
  world = TW.generateWorld(seed);
  TW.bakeGround(world);
  window.__shotDone = false;
  if (shotName) TW.initShot(world, shotName);
}

// 1 tick の更新順序: 行為主体 → 狼 → 効果 → カメラ（tick 連動で決定論）→ 焚き火花 → 撮影台本
function updateWorld() {
  const w = world;
  TW.updatePlayer(w);
  TW.updateWolves(w);
  TW.updateEffects(w);
  const p = w.player;
  w.cam.x = Math.max(0, Math.min(TW.WORLD_W * 32 - TW.VIEW_W, p.x - TW.VIEW_W / 2));
  w.cam.y = Math.max(0, Math.min(TW.WORLD_H * 32 - TW.VIEW_H, p.y - TW.VIEW_H / 2));
  for (const s of w.structures) {
    if (s.kind === 'fire' && (w.tick % 5) === s.sparkOffset) TW.spawnFireSpark(w, s);
  }
  if (w.shot) TW.updateShot(w);
}

function step(n) {
  n = Math.max(1, n | 0);
  for (let i = 0; i < n; i++) {
    world.tick++;
    updateWorld();
  }
}

// ---- 入力 ----
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === ' ' || k.indexOf('arrow') === 0) e.preventDefault();
  if (k === 'r' && world.dead) { newWorld(); return; }
  if (world.dead) return;
  world.keys.add(k);
  if (k === 'q') world.placing = world.placing === 'fire' ? null : 'fire';
  else if (k === 'f') world.placing = world.placing === 'fence' ? null : 'fence';
  else if (k === 'e') TW.eatBerry(world);
  else if (k === 'c') TW.cookBerry(world);
  else if (k === 'escape') world.placing = null;
});
window.addEventListener('keyup', (e) => world.keys.delete(e.key.toLowerCase()));

canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  world.mouse.x = (e.clientX - r.left) * (TW.VIEW_W / r.width);
  world.mouse.y = (e.clientY - r.top) * (TW.VIEW_H / r.height);
});
canvas.addEventListener('mousedown', (e) => {
  if (e.button === 0) TW.primaryAction(world);
  else if (e.button === 2) world.placing = null;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ---- rAF ループ（実時間の目盛りとしてのみ。シミュレーションは常に 1/60 刻み） ----
let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (!world.paused && !world.dead) {
    acc += dt;
    let guard = 0;
    while (acc >= 1 / 60 && guard < 8) {
      acc -= 1 / 60;
      step(1);
      guard++;
    }
  } else {
    acc = 0;
  }
  TW.renderFrame(ctx, world);
  requestAnimationFrame(frame);
}

newWorld();
requestAnimationFrame(frame);

// 撮影用同期フック: paused でも render() は描く。step(n) は rAF に依存しない。
window.Tidewrack = {
  get world() { return world; },
  step(n) { step(n); },
  render() { TW.renderFrame(ctx, world); },
};
})();
