// Pinehollow — the world: generation, the day-night clock, and the whole
// simulation. Rendering never mutates this; input only arrives through
// step(), so a staged world can be frozen for a screenshot.
import { CONFIG } from './config.js';
import { makeRng } from './random.js';

const TAU = Math.PI * 2;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// Daylight for a day fraction f in [0, 1): dawn at 0, noon near 0.29,
// dusk at 0.58, deep night near 0.8. Returns 0..1.
export function daylightAt(f) {
  if (f < CONFIG.dayEnd) {
    return 0.35 + 0.65 * Math.sin((Math.PI * f) / CONFIG.dayEnd);
  }
  const n = (f - CONFIG.dayEnd) / (1 - CONFIG.dayEnd);
  return 0.12 + 0.1 * Math.sin(Math.PI * n);
}

export function isNightAt(f) {
  return f >= CONFIG.dayEnd;
}

export function createWorld(seed) {
  const rng = makeRng(seed);
  const cx = CONFIG.worldWidth / 2;
  const cy = CONFIG.worldHeight / 2;

  function scatter(count, minGap) {
    const pts = [];
    let guard = 0;
    while (pts.length < count && guard < count * 60) {
      guard += 1;
      const x = rng.range(50, CONFIG.worldWidth - 50);
      const y = rng.range(50, CONFIG.worldHeight - 50);
      if (dist(x, y, cx, cy) < CONFIG.spawnClear) continue;
      if (pts.some((p) => dist(x, y, p.x, p.y) < minGap)) continue;
      pts.push({ x, y });
    }
    return pts;
  }

  const world = {
    seed,
    rng,
    time: CONFIG.dayLength * 0.05, // the game opens in early morning
    day: 1,
    dayFrac: 0.05,
    daylight: daylightAt(0.05),
    over: false,
    won: false,
    cause: '',
    toast: '',
    toastT: 0,
    spawnTimer: 4,
    gather: null, // { kind, ref, progress, needed }
    stats: { gathered: 0, built: 0, repelled: 0, daysSurvived: 0 },

    player: {
      x: cx,
      y: cy,
      facing: -Math.PI / 2,
      health: CONFIG.maxHealth,
      hunger: CONFIG.maxHunger,
      inv: { wood: 0, stone: 0, berry: 2 },
      score: 0,
      swingT: 0,
      hurtT: 0,
      moving: false,
    },

    pines: scatter(CONFIG.pineCount, 74).map((p) => ({
      ...p,
      r: rng.range(15, 22),
      wood: 3,
      sway: rng.range(0, TAU),
    })),
    rocks: scatter(CONFIG.rockCount, 96).map((p) => ({
      ...p,
      r: rng.range(13, 20),
      stone: 4,
    })),
    bushes: scatter(CONFIG.bushCount, 88).map((p) => ({
      ...p,
      r: rng.range(13, 18),
      berries: 3,
    })),
    fires: [],
    shelters: [],
    wolves: [],
  };
  return world;
}

function nearestOf(list, x, y, maxD, alive) {
  let best = null;
  let bestD = maxD;
  for (const item of list) {
    if (alive && !alive(item)) continue;
    const d = dist(x, y, item.x, item.y);
    if (d < bestD) {
      bestD = d;
      best = item;
    }
  }
  return best ? { item: best, d: bestD } : null;
}

function nearestFire(world, x, y) {
  const hit = nearestOf(world.fires, x, y, CONFIG.fireRadius, null);
  return hit ? hit.d : Infinity;
}

function nearShelter(world, x, y) {
  return nearestOf(world.shelters, x, y, CONFIG.shelterRadius, null) !== null;
}

function say(world, text) {
  world.toast = text;
  world.toastT = 2.4;
}

export function killPlayer(world, cause) {
  if (world.over || world.won) return;
  world.player.health = 0;
  world.over = true;
  world.cause = cause;
}

// One simulation step. input: { mx, my, gather, swing, buildFire,
// buildShelter, eat, moveTarget } — mx/my is a -1..1 move vector,
// moveTarget is a world point to walk to, or null.
export function stepWorld(world, dt, input) {
  const p = world.player;
  if (world.over || world.won) return;

  // --- clock ---
  world.time += dt;
  const prevFrac = world.dayFrac;
  world.dayFrac = (world.time / CONFIG.dayLength) % 1;
  world.daylight = daylightAt(world.dayFrac);
  if (world.dayFrac < prevFrac) {
    // A new dawn: one more day survived.
    world.day += 1;
    world.stats.daysSurvived = world.day - 1;
    p.score += CONFIG.scoreDay;
    world.wolves.length = 0;
    if (world.day >= CONFIG.winDay) {
      world.won = true;
      return;
    }
  }

  // --- movement ---
  let mx = input.mx || 0;
  let my = input.my || 0;
  if ((mx !== 0 || my !== 0) && input.moveTarget) input.moveTarget = null;
  if (mx === 0 && my === 0 && input.moveTarget) {
    const d = dist(p.x, p.y, input.moveTarget.x, input.moveTarget.y);
    if (d < 10) {
      input.moveTarget = null;
    } else {
      mx = (input.moveTarget.x - p.x) / d;
      my = (input.moveTarget.y - p.y) / d;
    }
  }
  const len = Math.hypot(mx, my);
  p.moving = len > 0.01;
  if (p.moving) {
    const nx = mx / (len || 1);
    const ny = my / (len || 1);
    p.facing = Math.atan2(ny, nx);
    p.x = clamp(p.x + nx * CONFIG.playerSpeed * dt, 24, CONFIG.worldWidth - 24);
    p.y = clamp(p.y + ny * CONFIG.playerSpeed * dt, 24, CONFIG.worldHeight - 24);
  }
  if (p.swingT > 0) p.swingT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;

  // --- hunger and health ---
  const warm = nearestFire(world, p.x, p.y) <= CONFIG.fireWarmRadius;
  const drain = CONFIG.hungerDrain * (warm ? CONFIG.fireHungerRelief : 1);
  p.hunger = Math.max(0, p.hunger - drain * dt);
  if (p.hunger <= 0) p.health -= CONFIG.starveDps * dt;
  if (isNightAt(world.dayFrac) && nearShelter(world, p.x, p.y)) {
    p.health = Math.min(CONFIG.maxHealth, p.health + CONFIG.shelterRegen * dt);
  }
  if (p.health <= 0) {
    killPlayer(world, p.hunger <= 0 ? 'hunger' : 'wolves');
    return;
  }

  // --- gathering: hold E beside a pine, rock or berry bush ---
  const reach = CONFIG.gatherRange;
  const pine = nearestOf(world.pines, p.x, p.y, reach, (t) => t.wood > 0);
  const rock = nearestOf(world.rocks, p.x, p.y, reach, (r) => r.stone > 0);
  const bush = nearestOf(world.bushes, p.x, p.y, reach, (b) => b.berries > 0);
  const cands = [
    pine && { kind: 'pine', ref: pine.item, needed: CONFIG.chopTime },
    rock && { kind: 'rock', ref: rock.item, needed: CONFIG.mineTime },
    bush && { kind: 'bush', ref: bush.item, needed: CONFIG.pickTime },
  ].filter(Boolean);
  cands.sort((a, b) => {
    const da = dist(p.x, p.y, a.ref.x, a.ref.y);
    const db = dist(p.x, p.y, b.ref.x, b.ref.y);
    return da - db;
  });
  const target = cands[0] || null;
  if (input.gather && target) {
    if (!world.gather || world.gather.ref !== target.ref) {
      world.gather = { kind: target.kind, ref: target.ref, progress: 0, needed: target.needed };
    }
    world.gather.progress += dt;
    if (world.gather.progress >= world.gather.needed) {
      if (target.kind === 'pine') {
        target.ref.wood -= 1;
        p.inv.wood += 1;
      } else if (target.kind === 'rock') {
        target.ref.stone -= 1;
        p.inv.stone += 1;
      } else {
        target.ref.berries -= 1;
        p.inv.berry += 2;
      }
      p.score += CONFIG.scoreGather;
      world.stats.gathered += 1;
      world.gather = null;
    }
  } else {
    world.gather = null;
  }

  // --- axe swing ---
  if (input.swing && p.swingT <= 0) {
    p.swingT = CONFIG.swingTime;
    for (const wolf of world.wolves) {
      const d = dist(p.x, p.y, wolf.x, wolf.y);
      if (d > CONFIG.swingRange) continue;
      const ang = Math.atan2(wolf.y - p.y, wolf.x - p.x);
      let diff = Math.abs(ang - p.facing);
      if (diff > Math.PI) diff = TAU - diff;
      if (diff > CONFIG.swingArc) continue;
      wolf.hp -= 1;
      wolf.fleeT = CONFIG.wolfFleeTime;
      wolf.state = 'flee';
      if (wolf.hp <= 0) {
        wolf.dead = true;
        p.score += CONFIG.scoreRepel;
        world.stats.repelled += 1;
        say(world, 'Wolf driven off! +10');
      }
    }
  }

  // --- building ---
  if (input.buildFire) tryBuild(world, 'fire');
  if (input.buildShelter) tryBuild(world, 'shelter');

  // --- eating ---
  if (input.eat) {
    if (p.inv.berry <= 0) {
      say(world, 'No berries — pick some from a bush');
    } else if (p.hunger >= CONFIG.maxHunger) {
      say(world, 'Already full');
    } else {
      p.inv.berry -= 1;
      p.hunger = Math.min(CONFIG.maxHunger, p.hunger + CONFIG.berryHunger);
      p.health = Math.min(CONFIG.maxHealth, p.health + CONFIG.berryHealth);
    }
  }

  // --- wolves ---
  updateWolves(world, dt);

  if (world.toastT > 0) world.toastT -= dt;
}

function tryBuild(world, what) {
  const p = world.player;
  const cost = what === 'fire' ? CONFIG.fireCost : CONFIG.shelterCost;
  if (p.inv.wood < cost.wood || p.inv.stone < cost.stone) {
    say(world, `Need ${cost.wood} wood, ${cost.stone} stone to build a ${what === 'fire' ? 'campfire' : 'shelter'}`);
    return;
  }
  const bx = clamp(p.x + Math.cos(p.facing) * 52, 40, CONFIG.worldWidth - 40);
  const by = clamp(p.y + Math.sin(p.facing) * 52, 40, CONFIG.worldHeight - 40);
  const clash = [...world.fires, ...world.shelters].some((s) => dist(bx, by, s.x, s.y) < 90);
  if (clash) {
    say(world, 'Too close to another structure');
    return;
  }
  p.inv.wood -= cost.wood;
  p.inv.stone -= cost.stone;
  if (what === 'fire') world.fires.push({ x: bx, y: by, r: 16 });
  else world.shelters.push({ x: bx, y: by });
  p.score += CONFIG.scoreBuild;
  world.stats.built += 1;
  say(world, what === 'fire' ? 'Campfire built! Its light keeps wolves away.' : 'Shelter built! Rest near it at night to recover.');
}

function updateWolves(world, dt) {
  const p = world.player;
  const night = isNightAt(world.dayFrac);

  if (night) {
    world.spawnTimer -= dt;
    const cap = Math.min(3, 1 + Math.floor(world.day / 2));
    if (world.spawnTimer <= 0 && world.wolves.length < cap) {
      const edge = world.rng.pick(['n', 's', 'e', 'w']);
      let x = 0;
      let y = 0;
      if (edge === 'n') { x = world.rng.range(60, CONFIG.worldWidth - 60); y = 50; }
      if (edge === 's') { x = world.rng.range(60, CONFIG.worldWidth - 60); y = CONFIG.worldHeight - 50; }
      if (edge === 'e') { x = CONFIG.worldWidth - 50; y = world.rng.range(60, CONFIG.worldHeight - 60); }
      if (edge === 'w') { x = 50; y = world.rng.range(60, CONFIG.worldHeight - 60); }
      if (dist(x, y, p.x, p.y) > 380) {
        world.wolves.push({ x, y, hp: CONFIG.wolfHp, state: 'stalk', fleeT: 0, cool: 0 });
        world.spawnTimer = CONFIG.wolfSpawnEvery;
      } else {
        world.spawnTimer = 2; // too close to the player: try another edge soon
      }
    }
  }

  for (const wolf of world.wolves) {
    if (wolf.cool > 0) wolf.cool -= dt;
    if (wolf.fleeT > 0) wolf.fleeT -= dt;
    const d = dist(wolf.x, wolf.y, p.x, p.y);
    const fireD = nearestFire(world, wolf.x, wolf.y);
    if (wolf.state !== 'flee' && fireD <= CONFIG.fireRadius) {
      wolf.state = 'flee';
      wolf.fleeT = Math.max(wolf.fleeT, 4);
    }
    if (wolf.state === 'flee') {
      const away = Math.atan2(wolf.y - p.y, wolf.x - p.x);
      wolf.x += Math.cos(away) * 260 * dt;
      wolf.y += Math.sin(away) * 260 * dt;
      if (wolf.fleeT <= 0) wolf.state = 'stalk';
    } else {
      const ang = Math.atan2(p.y - wolf.y, p.x - wolf.x);
      wolf.x += Math.cos(ang) * CONFIG.wolfSpeed * dt;
      wolf.y += Math.sin(ang) * CONFIG.wolfSpeed * dt;
      if (d < CONFIG.playerRadius + CONFIG.wolfRadius + 4 && wolf.cool <= 0 && p.hurtT <= 0) {
        wolf.cool = CONFIG.wolfBiteCooldown;
        p.hurtT = 0.6;
        p.health -= CONFIG.wolfBite;
        const kb = Math.atan2(p.y - wolf.y, p.x - wolf.x);
        p.x = clamp(p.x + Math.cos(kb) * 26, 24, CONFIG.worldWidth - 24);
        p.y = clamp(p.y + Math.sin(kb) * 26, 24, CONFIG.worldHeight - 24);
        if (p.health <= 0) {
          killPlayer(world, 'wolves');
          return;
        }
      }
    }
    wolf.x = clamp(wolf.x, 20, CONFIG.worldWidth - 20);
    wolf.y = clamp(wolf.y, 20, CONFIG.worldHeight - 20);
  }
  world.wolves = world.wolves.filter((w) => !w.dead);
}
