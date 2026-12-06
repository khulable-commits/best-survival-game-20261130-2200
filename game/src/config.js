// Pinehollow — tuning constants. One place for every number the game
// balances on, so a change here retunes the whole game at once.
export const CONFIG = {
  // World and view
  worldWidth: 1600,
  worldHeight: 1000,
  viewWidth: 1280,
  viewHeight: 800,

  // A full day lasts this many seconds; the first 58% is daylight.
  dayLength: 75,
  dayEnd: 0.58,

  // Player
  playerSpeed: 235,
  playerRadius: 15,
  maxHealth: 100,
  maxHunger: 100,
  hungerDrain: 0.62, // hunger points lost per second
  starveDps: 2.5, // health lost per second while hunger is 0
  shelterRegen: 3.5, // health per second resting near a shelter at night
  fireHungerRelief: 0.5, // hunger drains this much slower near a fire

  // Gathering (seconds of holding E beside the resource)
  chopTime: 0.9,
  mineTime: 1.2,
  pickTime: 0.5,
  gatherRange: 62,

  // Axe swing
  swingTime: 0.35,
  swingRange: 82,
  swingArc: 1.9, // radians of the swing arc

  // Wolves
  wolfSpeed: 188,
  wolfRadius: 14,
  wolfBite: 12,
  wolfBiteCooldown: 1.1,
  wolfHp: 2,
  wolfFleeTime: 6,
  wolfSpawnEvery: 9,

  // Building
  fireCost: { wood: 5, stone: 2 },
  shelterCost: { wood: 8, stone: 4 },
  fireRadius: 250, // light radius, and wolves will not enter it
  fireWarmRadius: 200,
  shelterRadius: 95,

  // Food
  berryHunger: 26,
  berryHealth: 5,

  // Scoring
  scoreGather: 1,
  scoreBuild: 30,
  scoreRepel: 10,
  scoreDay: 25,
  winDay: 4, // reaching day 4 means three full days survived

  // World dressing (seeded, so every seed plays the same)
  pineCount: 26,
  rockCount: 10,
  bushCount: 12,
  spawnClear: 130, // nothing spawns this close to the spawn point

  // Look
  palette: {
    skyDawnTop: '#7d8fc4',
    skyDawnBottom: '#e8a56b',
    skyDayTop: '#5ea0d8',
    skyDayBottom: '#bfe0f2',
    skyDuskTop: '#4a3f6e',
    skyDuskBottom: '#e07b4f',
    skyNightTop: '#0a1026',
    skyNightBottom: '#1c2b4a',
    grassLight: '#6da24a',
    grassDark: '#4d7a35',
    dirt: '#8a6b48',
    pineDark: '#1e4d2b',
    pineMid: '#2c6b3a',
    pineLight: '#3f8a4c',
    trunk: '#5d4126',
    rock: '#8d8f96',
    rockDark: '#6a6c73',
    berryLeaf: '#2f6b2a',
    berryFruit: '#d93b4a',
    fireCore: '#ffd23e',
    fireMid: '#ff8c1a',
    fireOuter: '#e8481e',
    hudPanel: 'rgba(12, 18, 12, 0.72)',
    hudText: '#f2ead8',
    hudGood: '#7fd67a',
    hudBad: '#ff6b5e',
    hudWarn: '#ffb347',
  },
};
