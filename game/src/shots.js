// Pinehollow — screenshot staging. When the page opens with
// ?shot=start|play|end&seed=1, this poses the world for that shot: a
// dawn title scene, a busy afternoon with a campfire and a wolf closing
// in, or a real death at night with the game-over panel. The posed
// states are the game's own states — the end shot dies through the
// same killPlayer path a wolf bite takes.
import { CONFIG } from './config.js';
import { killPlayer, daylightAt } from './world.js';

export function currentShot() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (shot !== 'start' && shot !== 'play' && shot !== 'end') return null;
  return shot;
}

export function shotSeed() {
  const params = new URLSearchParams(window.location.search);
  const seed = Number.parseInt(params.get('seed') || '1', 10);
  return Number.isFinite(seed) ? seed : 1;
}

function setClock(world, day, dayFrac) {
  world.day = day;
  world.dayFrac = dayFrac;
  world.time = (day - 1) * CONFIG.dayLength + dayFrac * CONFIG.dayLength;
  world.daylight = daylightAt(dayFrac);
}

// Pose the world for the named shot. Returns the view mode main should
// render: 'title' for the start shot, 'playing' for play, 'over' for end.
export function stageShot(world, shot) {
  const p = world.player;
  const cx = CONFIG.worldWidth / 2;
  const cy = CONFIG.worldHeight / 2;

  if (shot === 'start') {
    setClock(world, 1, 0.12);
    p.x = cx;
    p.y = cy;
    p.facing = -Math.PI / 2;
    return 'title';
  }

  if (shot === 'play') {
    setClock(world, 1, 0.38);
    p.x = cx;
    p.y = cy;
    p.facing = Math.PI / 6;
    p.health = 82;
    p.hunger = 64;
    p.inv = { wood: 14, stone: 7, berry: 5 };
    p.score = 62;
    world.stats = { gathered: 18, built: 2, repelled: 1, daysSurvived: 0 };
    world.fires.push({ x: cx + 70, y: cy + 42, r: 16 });
    world.shelters.push({ x: cx - 120, y: cy + 66 });
    world.wolves.push({ x: cx + 200, y: cy - 30, hp: 2, state: 'stalk', fleeT: 0, cool: 0 });
    return 'playing';
  }

  // end: night on day 2, dead by wolves, campfire and shelter lit behind.
  setClock(world, 2, 0.8);
  p.x = cx;
  p.y = cy;
  p.facing = Math.PI;
  p.hunger = 18;
  p.inv = { wood: 3, stone: 1, berry: 0 };
  p.score = 20;
  world.stats = { gathered: 12, built: 2, repelled: 1, daysSurvived: 1 };
  world.fires.push({ x: cx - 260, y: cy + 180, r: 16 });
  world.shelters.push({ x: cx + 280, y: cy + 150 });
  world.wolves.push({ x: cx - 360, y: cy - 110, hp: 2, state: 'stalk', fleeT: 0, cool: 0 });
  world.wolves.push({ x: cx + 350, y: cy - 130, hp: 2, state: 'stalk', fleeT: 0, cool: 0 });
  killPlayer(world, 'wolves');
  return 'over';
}
