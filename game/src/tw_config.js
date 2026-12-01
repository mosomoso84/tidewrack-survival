/* tw_config.js — Tidewrack 全定数: 画面・タイル・昼夜周期・バランス値・色パレット。
   トップレベル宣言は TW のみ。他ファイルは TW. 経由で参照する。 */
const TW = {
  // 画面と世界
  VIEW_W: 1280,
  VIEW_H: 720,
  TILE: 32,
  WORLD_W: 64,   // タイル数
  WORLD_H: 48,

  // 昼夜: 1日 = 日中 100 s + 夜 45 s（60 fps の tick 単位）。夕暮れ/夜明けは各 10 s 傾斜。
  DAY_TICKS: 6000,
  NIGHT_TICKS: 2700,
  DUSK_TICKS: 600,
  DAWN_TICKS: 600,
  MIN_LIGHT: 0.15,

  // プレイヤー
  PLAYER_SPEED: 160 / 60,            // 32 px / 0.2 s
  PLAYER_HP: 100,
  PLAYER_HUNGER: 100,
  HUNGER_DRAIN: 100 / (180 * 60),    // 空腹は 180 s で 0
  STARVE_HP_DRAIN: 1 / 60,           // 空腹 0 時 HP -1/s
  BERRY_FOOD: 22,
  COOKED_FOOD: 44,

  // 採集
  GATHER_RANGE: 64,
  GATHER_CD: 30,                     // 0.5 s
  TREE_AMOUNT: 3,
  ROCK_AMOUNT: 2,
  BUSH_YIELD: 3,
  BUSH_RESPAWN: 3600,                // ベリーは 60 s で再生

  // 建築
  FIRE_COST: { wood: 3, stone: 2 },
  FENCE_COST: { wood: 2, stone: 1 },
  FIRE_LIGHT_R: 180,
  FIRE_REPEL_R: 140,
  FIRE_SPACING: 46,
  COOK_RANGE: 170,

  // 狼
  WOLF_HP: 30,
  WOLF_SPEED: 120 / 60,
  WOLF_CHASE: 420,
  WOLF_WANDER_CHASE: 220,
  WOLF_BITE_RANGE: 26,
  WOLF_BITE_DMG: 12,
  WOLF_BITE_CD: 66,                  // 1.1 s
  WOLF_MAX_NIGHT: 5,

  // 石投げ
  STONE_DMG: 10,                     // 狼 HP30 の 3 分の 1
  PROJ_SPEED: 10,                    // px/tick
  PROJ_RANGE: 500,                   // ttl 50 tick × 10 px
};
TW.CYCLE = TW.DAY_TICKS + TW.NIGHT_TICKS;
TW.PROJ_TTL = Math.floor(TW.PROJ_RANGE / TW.PROJ_SPEED);

// タイル種別
TW.T = { DEEP: 0, WATER: 1, SAND: 2, GRASS: 3, FOREST: 4, ROCK: 5 };

// 色パレット
TW.C = {
  deep: '#0d2b49',
  deepLine: '#0a2138',
  water: '#175a86',
  waterLine: '#1e6b9c',
  foam: '#cfe9f2',
  sand: '#dcc88c',
  sandSpeck: '#c9b075',
  grass: '#5d9149',
  grassSpeck: '#4f7f40',
  forestFloor: '#426f3a',
  forestSpeck: '#375c30',
  rock: '#83858d',
  rockDark: '#5f616a',
  trunk: '#5b4026',
  canopy: ['#2f5c2e', '#38682f', '#27502a'],
  bush: '#4e7a3f',
  berry: '#c8373b',
  woodItem: '#8a5a34',
  stoneItem: '#9aa0aa',
  cooked: '#9a5bd0',
  hp: '#d8443a',
  hunger: '#e0a039',
  panelWood: '#6b4a2b',
  panelWoodEdge: '#3a2716',
  panelInk: '#241a12',
  slotBg: 'rgba(18, 24, 34, 0.86)',
  slotEdge: '#4a5566',
  textBright: '#f0e6d2',
  floatText: '#ffffff',
  fireCore: '#ffe08a',
  fireMid: '#ffb347',
  fireEdge: '#ff6b35',
  wolfBody: '#6a6f78',
  wolfDark: '#4a4e56',
  eyeGlow: '#ffd76a',
  skin: '#e8b98a',
  shirt: '#b8552f',
  hat: '#5d3b22',
  hatBrim: '#8a6a3c',
};

/** tick からの昼夜明るさ 0..1（日中 1、夕暮れで 1→MIN_LIGHT、夜 MIN_LIGHT、夜明けで戻る）。 */
TW.daylightAt = function (tick) {
  const c = ((tick % TW.CYCLE) + TW.CYCLE) % TW.CYCLE;
  if (c < TW.DAY_TICKS - TW.DUSK_TICKS) return 1;
  if (c < TW.DAY_TICKS) {
    const k = (c - (TW.DAY_TICKS - TW.DUSK_TICKS)) / TW.DUSK_TICKS;
    return 1 - (1 - TW.MIN_LIGHT) * k;
  }
  if (c < TW.CYCLE - TW.DAWN_TICKS) return TW.MIN_LIGHT;
  const k = (c - (TW.CYCLE - TW.DAWN_TICKS)) / TW.DAWN_TICKS;
  return TW.MIN_LIGHT + (1 - TW.MIN_LIGHT) * k;
};

/** 夕暮れの窓か（暖色ティント用）。窓内なら 0..1 の強さ、外なら 0。 */
TW.duskTintAt = function (tick) {
  const c = ((tick % TW.CYCLE) + TW.CYCLE) % TW.CYCLE;
  if (c < TW.DAY_TICKS - TW.DUSK_TICKS || c >= TW.DAY_TICKS) return 0;
  const k = (c - (TW.DAY_TICKS - TW.DUSK_TICKS)) / TW.DUSK_TICKS;
  return Math.sin(k * Math.PI);
};

/** 何日目の朝か（1 始まり）。 */
TW.dayNumberAt = function (tick) {
  return Math.floor(Math.max(0, tick) / TW.CYCLE) + 1;
};
