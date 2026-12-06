// Pinehollow — canvas rendering. Everything the player sees: the sky
// strip with its sun and moon, the valley floor, every tree, rock and
// wolf, the night darkness with its pools of firelight, the HUD, and the
// title, game-over and victory panels. Rendering never mutates the world.
import { CONFIG } from './config.js';
import { isNightAt } from './world.js';
import { makeRng } from './random.js';

const TAU = Math.PI * 2;
const SKY_H = 92;
const HUD_H = 48;

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a, b, t) {
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * t);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * t);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

function rgba(hex, a) {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

// Sky keyframes across one day fraction: dawn, noon, dusk, deep night.
const SKY_KEYS = [
  { f: 0.0, top: '#7d8fc4', bottom: '#e8a56b' },
  { f: 0.29, top: '#5ea0d8', bottom: '#bfe0f2' },
  { f: 0.58, top: '#4a3f6e', bottom: '#e07b4f' },
  { f: 0.79, top: '#0a1026', bottom: '#1c2b4a' },
  { f: 1.0, top: '#7d8fc4', bottom: '#e8a56b' },
];

function skyAt(f) {
  for (let i = 0; i < SKY_KEYS.length - 1; i += 1) {
    const a = SKY_KEYS[i];
    const b = SKY_KEYS[i + 1];
    if (f >= a.f && f <= b.f) {
      const t = (f - a.f) / (b.f - a.f || 1);
      return { top: mix(a.top, b.top, t), bottom: mix(a.bottom, b.bottom, t) };
    }
  }
  return { top: SKY_KEYS[0].top, bottom: SKY_KEYS[0].bottom };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dark = document.createElement('canvas');
  const darkCtx = dark.getContext('2d');
  let vw = 0;
  let vh = 0;
  let dpr = 1;
  let tufts = null;
  let tuftSeed = -1;
  let stars = null;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    vw = canvas.clientWidth || CONFIG.viewWidth;
    vh = canvas.clientHeight || CONFIG.viewHeight;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    dark.width = Math.round(vw * dpr);
    dark.height = Math.round(vh * dpr);
  }

  function worldViewport() {
    return { x: 0, y: SKY_H + HUD_H, w: vw, h: vh - SKY_H - HUD_H };
  }

  function cameraFor(world) {
    const vp = worldViewport();
    const scale = Math.min(1, Math.min(vp.w / 1180, vp.h / 720));
    const viewW = vp.w / scale;
    const viewH = vp.h / scale;
    const p = world.player;
    const x = Math.max(0, Math.min(CONFIG.worldWidth - viewW, p.x - viewW / 2));
    const y = Math.max(0, Math.min(CONFIG.worldHeight - viewH, p.y - viewH / 2));
    return { x, y, scale, vx: vp.x, vy: vp.y, vw: vp.w, vh: vp.h };
  }

  function toWorld(cam, sx, sy) {
    return {
      x: cam.x + (sx - cam.vx) / cam.scale,
      y: cam.y + (sy - cam.vy) / cam.scale,
    };
  }

  function ensureDressing(world) {
    if (tuftSeed === world.seed && tufts) return;
    tuftSeed = world.seed;
    const rng = makeRng(world.seed + 991);
    tufts = [];
    for (let i = 0; i < 240; i += 1) {
      tufts.push({
        x: rng.range(0, CONFIG.worldWidth),
        y: rng.range(0, CONFIG.worldHeight),
        s: rng.range(3, 8),
        c: rng.pick(['#5d8a3e', '#7fae56', '#4a7031']),
      });
    }
    stars = [];
    for (let i = 0; i < 80; i += 1) {
      stars.push({ x: rng.range(0, 1), y: rng.range(0, 0.85), r: rng.range(0.6, 1.8), tw: rng.range(0, TAU) });
    }
  }

  function drawSky(world, time) {
    const sky = skyAt(world.dayFrac);
    const g = ctx.createLinearGradient(0, 0, 0, SKY_H);
    g.addColorStop(0, sky.top);
    g.addColorStop(1, sky.bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, vw, SKY_H);
    const night = isNightAt(world.dayFrac);
    if (night) {
      const a = Math.min(1, (1 - world.daylight) * 1.4);
      for (const s of stars) {
        const tw = 0.5 + 0.5 * Math.sin(time * 1.7 + s.tw);
        ctx.fillStyle = `rgba(255,255,255,${(0.35 + 0.6 * tw) * a})`;
        ctx.beginPath();
        ctx.arc(s.x * vw, s.y * SKY_H, s.r, 0, TAU);
        ctx.fill();
      }
    }
    // Sun by day, moon by night, arcing across the strip.
    const span = night
      ? (world.dayFrac - CONFIG.dayEnd) / (1 - CONFIG.dayEnd)
      : world.dayFrac / CONFIG.dayEnd;
    const ox = vw * (0.3 + 0.4 * span);
    const oy = SKY_H * (0.78 - 0.5 * Math.sin(Math.PI * Math.min(1, Math.max(0, span))));
    if (night) {
      ctx.fillStyle = '#e8e4d2';
      ctx.beginPath();
      ctx.arc(ox, oy, 17, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(160,160,140,0.7)';
      ctx.beginPath();
      ctx.arc(ox - 5, oy - 3, 4, 0, TAU);
      ctx.arc(ox + 6, oy + 5, 3, 0, TAU);
      ctx.fill();
    } else {
      const glow = ctx.createRadialGradient(ox, oy, 4, ox, oy, 44);
      glow.addColorStop(0, 'rgba(255, 236, 150, 0.95)');
      glow.addColorStop(0.4, 'rgba(255, 200, 80, 0.55)');
      glow.addColorStop(1, 'rgba(255, 200, 80, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(ox, oy, 44, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffdf6b';
      ctx.beginPath();
      ctx.arc(ox, oy, 16, 0, TAU);
      ctx.fill();
    }
    // Day label on the left of the strip.
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Day ${world.day}`, 18, SKY_H / 2 - 10);
    ctx.font = '500 14px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(night ? 'Night — wolves are out' : 'Daylight — gather and build', 18, SKY_H / 2 + 14);
    ctx.textAlign = 'right';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(`Score ${world.player.score}`, vw - 18, SKY_H / 2 - 8);
    ctx.font = '500 13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(`Days survived ${world.stats.daysSurvived}`, vw - 18, SKY_H / 2 + 14);
    ctx.textAlign = 'left';
  }

  function drawGround(cam) {
    const pal = CONFIG.palette;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cam.vx, cam.vy, cam.vw, cam.vh);
    ctx.clip();
    const g = ctx.createLinearGradient(0, cam.vy, 0, cam.vy + cam.vh);
    g.addColorStop(0, pal.grassLight);
    g.addColorStop(1, pal.grassDark);
    ctx.fillStyle = g;
    ctx.fillRect(cam.vx, cam.vy, cam.vw, cam.vh);
    // Spawn clearing: worn dirt where the forager woke up.
    const sx = (CONFIG.worldWidth / 2 - cam.x) * cam.scale + cam.vx;
    const sy = (CONFIG.worldHeight / 2 - cam.y) * cam.scale + cam.vy;
    ctx.fillStyle = rgba(pal.dirt, 0.55);
    ctx.beginPath();
    ctx.ellipse(sx, sy, 120 * cam.scale, 80 * cam.scale, 0, 0, TAU);
    ctx.fill();
    // Grass tufts, seeded so the valley never changes shape.
    for (const t of tufts) {
      const px = (t.x - cam.x) * cam.scale + cam.vx;
      const py = (t.y - cam.y) * cam.scale + cam.vy;
      if (px < cam.vx - 10 || px > cam.vx + cam.vw + 10 || py < cam.vy - 10 || py > cam.vy + cam.vh + 10) continue;
      ctx.strokeStyle = t.c;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - 3, py - t.s);
      ctx.moveTo(px, py);
      ctx.lineTo(px + 3, py - t.s - 1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPine(cam, pine, time) {
    const px = (pine.x - cam.x) * cam.scale + cam.vx;
    const py = (pine.y - cam.y) * cam.scale + cam.vy;
    const s = cam.scale;
    const sway = Math.sin(time * 0.9 + pine.sway) * 2 * s;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(px, py + 6 * s, pine.r * 0.9, pine.r * 0.32, 0, 0, TAU);
    ctx.fill();
    if (pine.wood <= 0) {
      ctx.fillStyle = CONFIG.palette.trunk;
      ctx.fillRect(px - 5 * s, py - 8 * s, 10 * s, 8 * s);
      ctx.fillStyle = '#c8a06a';
      ctx.beginPath();
      ctx.ellipse(px, py - 8 * s, 5 * s, 2.5 * s, 0, 0, TAU);
      ctx.fill();
      return;
    }
    ctx.fillStyle = CONFIG.palette.trunk;
    ctx.fillRect(px - 3.5 * s, py - 6 * s, 7 * s, 12 * s);
    const tiers = [
      { w: pine.r * 1.7, y: -6, c: CONFIG.palette.pineDark },
      { w: pine.r * 1.35, y: -20, c: CONFIG.palette.pineMid },
      { w: pine.r * 0.95, y: -32, c: CONFIG.palette.pineLight },
    ];
    for (const t of tiers) {
      ctx.fillStyle = t.c;
      ctx.beginPath();
      ctx.moveTo(px + sway * 0.4 - t.w / 2, py + t.y * s);
      ctx.lineTo(px + sway, py + (t.y - 20) * s);
      ctx.lineTo(px + sway * 0.4 + t.w / 2, py + t.y * s);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawRock(cam, rock) {
    const px = (rock.x - cam.x) * cam.scale + cam.vx;
    const py = (rock.y - cam.y) * cam.scale + cam.vy;
    const s = cam.scale;
    const r = rock.r * s;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(px, py + r * 0.3, r, r * 0.3, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = rock.stone > 0 ? CONFIG.palette.rock : CONFIG.palette.rockDark;
    ctx.beginPath();
    ctx.moveTo(px - r, py + r * 0.35);
    ctx.lineTo(px - r * 0.7, py - r * 0.7);
    ctx.lineTo(px + r * 0.2, py - r * 0.95);
    ctx.lineTo(px + r * 0.9, py - r * 0.2);
    ctx.lineTo(px + r * 0.7, py + r * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(px - r * 0.7, py - r * 0.7);
    ctx.lineTo(px + r * 0.2, py - r * 0.95);
    ctx.lineTo(px - r * 0.1, py - r * 0.3);
    ctx.closePath();
    ctx.fill();
  }

  function drawBush(cam, bush) {
    const px = (bush.x - cam.x) * cam.scale + cam.vx;
    const py = (bush.y - cam.y) * cam.scale + cam.vy;
    const s = cam.scale;
    const r = bush.r * s;
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.ellipse(px, py + r * 0.4, r, r * 0.3, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = CONFIG.palette.berryLeaf;
    ctx.beginPath();
    ctx.arc(px - r * 0.45, py, r * 0.62, 0, TAU);
    ctx.arc(px + r * 0.45, py - r * 0.1, r * 0.58, 0, TAU);
    ctx.arc(px, py - r * 0.5, r * 0.6, 0, TAU);
    ctx.fill();
    if (bush.berries > 0) {
      ctx.fillStyle = CONFIG.palette.berryFruit;
      for (let i = 0; i < bush.berries; i += 1) {
        const a = (i / 3) * TAU + 0.6;
        ctx.beginPath();
        ctx.arc(px + Math.cos(a) * r * 0.5, py - r * 0.2 + Math.sin(a) * r * 0.35, 3.4 * s, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawFire(cam, fire, time) {
    const px = (fire.x - cam.x) * cam.scale + cam.vx;
    const py = (fire.y - cam.y) * cam.scale + cam.vy;
    const s = cam.scale;
    const flick = 0.85 + 0.15 * Math.sin(time * 9 + fire.x) * Math.sin(time * 5.3 + fire.y);
    const glow = ctx.createRadialGradient(px, py, 6, px, py, CONFIG.fireRadius * 0.55 * s);
    glow.addColorStop(0, 'rgba(255, 190, 80, 0.5)');
    glow.addColorStop(1, 'rgba(255, 140, 40, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py, CONFIG.fireRadius * 0.55 * s, 0, TAU);
    ctx.fill();
    ctx.fillStyle = CONFIG.palette.rockDark;
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * TAU;
      ctx.beginPath();
      ctx.arc(px + Math.cos(a) * 15 * s, py + Math.sin(a) * 10 * s, 4.5 * s, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(px - 9 * s, py + 5 * s);
    ctx.lineTo(px + 9 * s, py - 3 * s);
    ctx.moveTo(px - 9 * s, py - 3 * s);
    ctx.lineTo(px + 9 * s, py + 5 * s);
    ctx.stroke();
    const h = 26 * s * flick;
    ctx.fillStyle = CONFIG.palette.fireOuter;
    ctx.beginPath();
    ctx.moveTo(px - 9 * s, py);
    ctx.quadraticCurveTo(px - 4 * s, py - h, px, py - h * 1.25);
    ctx.quadraticCurveTo(px + 4 * s, py - h, px + 9 * s, py);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = CONFIG.palette.fireMid;
    ctx.beginPath();
    ctx.moveTo(px - 5.5 * s, py);
    ctx.quadraticCurveTo(px - 2 * s, py - h * 0.6, px, py - h * 0.85);
    ctx.quadraticCurveTo(px + 2 * s, py - h * 0.6, px + 5.5 * s, py);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = CONFIG.palette.fireCore;
    ctx.beginPath();
    ctx.arc(px, py - 3 * s, 3.5 * s * flick, 0, TAU);
    ctx.fill();
  }

  function drawShelter(cam, shelter) {
    const px = (shelter.x - cam.x) * cam.scale + cam.vx;
    const py = (shelter.y - cam.y) * cam.scale + cam.vy;
    const s = cam.scale;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(px, py + 10 * s, 46 * s, 10 * s, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 6 * s;
    ctx.beginPath();
    ctx.moveTo(px - 34 * s, py + 8 * s);
    ctx.lineTo(px - 22 * s, py - 26 * s);
    ctx.moveTo(px + 34 * s, py + 8 * s);
    ctx.lineTo(px + 22 * s, py - 26 * s);
    ctx.stroke();
    ctx.fillStyle = '#8a6b48';
    ctx.beginPath();
    ctx.moveTo(px - 40 * s, py + 6 * s);
    ctx.lineTo(px - 24 * s, py - 30 * s);
    ctx.lineTo(px + 24 * s, py - 30 * s);
    ctx.lineTo(px + 40 * s, py + 6 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = 2 * s;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(px + i * 14 * s - 6 * s, py - 20 * s + Math.abs(i) * 4 * s);
      ctx.lineTo(px + i * 14 * s + 6 * s, py + 4 * s);
      ctx.stroke();
    }
    ctx.fillStyle = '#3a2a18';
    ctx.beginPath();
    ctx.ellipse(px, py + 4 * s, 20 * s, 7 * s, 0, 0, TAU);
    ctx.fill();
  }

  function drawPlayer(cam, world, time) {
    const p = world.player;
    const px = (p.x - cam.x) * cam.scale + cam.vx;
    const py = (p.y - cam.y) * cam.scale + cam.vy;
    const s = cam.scale;
    const bob = p.moving ? Math.sin(time * 11) * 2 * s : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(px, py + 12 * s, 13 * s, 5 * s, 0, 0, TAU);
    ctx.fill();
    const hurt = p.hurtT > 0 && Math.floor(time * 14) % 2 === 0;
    // Cloak.
    ctx.fillStyle = hurt ? '#a33' : '#2e6f6a';
    ctx.beginPath();
    ctx.moveTo(px, py - 22 * s + bob);
    ctx.quadraticCurveTo(px - 13 * s, py - 8 * s + bob, px - 11 * s, py + 10 * s);
    ctx.lineTo(px + 11 * s, py + 10 * s);
    ctx.quadraticCurveTo(px + 13 * s, py - 8 * s + bob, px, py - 22 * s + bob);
    ctx.closePath();
    ctx.fill();
    // Hood and face.
    ctx.fillStyle = hurt ? '#a33' : '#245a55';
    ctx.beginPath();
    ctx.arc(px, py - 18 * s + bob, 9.5 * s, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath();
    ctx.arc(px + Math.cos(p.facing) * 2.5 * s, py - 17 * s + bob, 5.5 * s, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#1c1c1c';
    ctx.beginPath();
    ctx.arc(px + Math.cos(p.facing) * 4 * s - 1.6 * s, py - 18 * s + bob, 1.1 * s, 0, TAU);
    ctx.arc(px + Math.cos(p.facing) * 4 * s + 1.8 * s, py - 18 * s + bob, 1.1 * s, 0, TAU);
    ctx.fill();
    // Lantern glow at night.
    if (isNightAt(world.dayFrac)) {
      const lg = ctx.createRadialGradient(px, py, 2, px, py, 46 * s);
      lg.addColorStop(0, 'rgba(255, 210, 110, 0.5)');
      lg.addColorStop(1, 'rgba(255, 210, 110, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(px, py, 46 * s, 0, TAU);
      ctx.fill();
    }
    // Axe swing arc.
    if (p.swingT > 0) {
      const k = 1 - p.swingT / CONFIG.swingTime;
      const a0 = p.facing - 1.1 + k * 2.2;
      ctx.strokeStyle = 'rgba(230,230,230,0.9)';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.arc(px, py - 6 * s + bob, 30 * s, a0 - 0.5, a0 + 0.5);
      ctx.stroke();
      const hx = px + Math.cos(a0) * 30 * s;
      const hy = py - 6 * s + bob + Math.sin(a0) * 30 * s;
      ctx.fillStyle = '#cfd4da';
      ctx.beginPath();
      ctx.arc(hx, hy, 5 * s, 0, TAU);
      ctx.fill();
    }
  }

  function drawWolf(cam, wolf, time) {
    const px = (wolf.x - cam.x) * cam.scale + cam.vx;
    const py = (wolf.y - cam.y) * cam.scale + cam.vy;
    const s = cam.scale;
    const trot = Math.sin(time * 12 + wolf.x * 0.1) * 3 * s;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(px, py + 9 * s, 16 * s, 5 * s, 0, 0, TAU);
    ctx.fill();
    const fleeing = wolf.state === 'flee';
    ctx.fillStyle = fleeing ? '#7d7f88' : '#5f6169';
    ctx.beginPath();
    ctx.ellipse(px, py + trot * 0.3, 17 * s, 9 * s, 0, 0, TAU);
    ctx.fill();
    // Head, ears, tail.
    const dir = wolf.state === 'flee' ? -1 : 1;
    const hx = px + dir * 16 * s;
    ctx.beginPath();
    ctx.arc(hx, py - 4 * s + trot * 0.3, 8 * s, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx - 5 * s, py - 10 * s);
    ctx.lineTo(hx - 2 * s, py - 16 * s);
    ctx.lineTo(hx + 1 * s, py - 10 * s);
    ctx.moveTo(hx + 2 * s, py - 10 * s);
    ctx.lineTo(hx + 5 * s, py - 16 * s);
    ctx.lineTo(hx + 8 * s, py - 10 * s);
    ctx.fill();
    ctx.strokeStyle = '#4a4c53';
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(px - 15 * s, py - 2 * s);
    ctx.quadraticCurveTo(px - 26 * s, py - 8 * s + trot, px - 22 * s, py + 4 * s);
    ctx.stroke();
    ctx.fillStyle = '#ff5a4a';
    ctx.beginPath();
    ctx.arc(hx + dir * 4 * s, py - 5 * s + trot * 0.3, 1.6 * s, 0, TAU);
    ctx.fill();
  }

  function drawDarkness(world, cam, time) {
    const night = isNightAt(world.dayFrac);
    const alpha = night ? Math.min(0.62, (0.55 - world.daylight) * 1.5) : Math.max(0, (0.45 - world.daylight) * 0.9);
    if (alpha <= 0.02) return;
    darkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    darkCtx.clearRect(0, 0, vw, vh);
    darkCtx.fillStyle = `rgba(7, 11, 30, ${alpha})`;
    darkCtx.fillRect(cam.vx, cam.vy, cam.vw, cam.vh);
    darkCtx.globalCompositeOperation = 'destination-out';
    function hole(x, y, r) {
      const g = darkCtx.createRadialGradient(x, y, r * 0.25, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      darkCtx.fillStyle = g;
      darkCtx.beginPath();
      darkCtx.arc(x, y, r, 0, TAU);
      darkCtx.fill();
    }
    const p = world.player;
    hole((p.x - cam.x) * cam.scale + cam.vx, (p.y - cam.y) * cam.scale + cam.vy, 200 * cam.scale);
    for (const f of world.fires) {
      const flick = 1 + 0.06 * Math.sin(time * 8 + f.x);
      hole((f.x - cam.x) * cam.scale + cam.vx, (f.y - cam.y) * cam.scale + cam.vy, CONFIG.fireRadius * flick * cam.scale);
    }
    ctx.drawImage(dark, 0, 0);
  }

  function bar(x, y, w, h, frac, color, bg) {
    ctx.fillStyle = bg;
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    if (frac > 0) {
      ctx.fillStyle = color;
      roundRect(ctx, x + 1.5, y + 1.5, Math.max(h - 3, (w - 3) * Math.min(1, frac)), h - 3, (h - 3) / 2);
      ctx.fill();
    }
  }

  function drawHud(world, view) {
    const pal = CONFIG.palette;
    ctx.fillStyle = pal.hudPanel;
    ctx.fillRect(0, SKY_H, vw, HUD_H);
    ctx.fillStyle = pal.hudText;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const p = world.player;
    // Health and hunger.
    ctx.fillText('HP', 16, SKY_H + HUD_H / 2);
    bar(44, SKY_H + HUD_H / 2 - 8, 150, 15, p.health / CONFIG.maxHealth, p.health < 30 ? pal.hudBad : '#d94f3d', 'rgba(255,255,255,0.14)');
    ctx.fillText('FOOD', 208, SKY_H + HUD_H / 2);
    bar(258, SKY_H + HUD_H / 2 - 8, 120, 15, p.hunger / CONFIG.maxHunger, p.hunger < 25 ? pal.hudWarn : '#e8912d', 'rgba(255,255,255,0.14)');
    // Inventory: wood, stone, berries.
    let ix = 404;
    ctx.font = '700 15px system-ui, sans-serif';
    const items = [
      { label: 'Wood', n: p.inv.wood, color: '#a9763f' },
      { label: 'Stone', n: p.inv.stone, color: '#9a9ca3' },
      { label: 'Berry', n: p.inv.berry, color: '#d93b4a' },
    ];
    for (const it of items) {
      ctx.fillStyle = it.color;
      ctx.beginPath();
      ctx.arc(ix + 8, SKY_H + HUD_H / 2, 6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = pal.hudText;
      ctx.fillText(`${it.n}`, ix + 19, SKY_H + HUD_H / 2);
      ix += 62;
    }
    // Build buttons (right side). Same rects as hudButtons().
    const btns = hudButtons();
    for (const b of btns) {
      const afford = b.id === 'fire'
        ? p.inv.wood >= CONFIG.fireCost.wood && p.inv.stone >= CONFIG.fireCost.stone
        : p.inv.wood >= CONFIG.shelterCost.wood && p.inv.stone >= CONFIG.shelterCost.stone;
      ctx.fillStyle = afford ? 'rgba(255, 176, 66, 0.9)' : 'rgba(255,255,255,0.16)';
      roundRect(ctx, b.x, b.y, b.w, b.h, 8);
      ctx.fill();
      ctx.fillStyle = afford ? '#241a08' : 'rgba(255,255,255,0.55)';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2);
      ctx.textAlign = 'left';
    }
    // Toast under the HUD.
    if (world.toastT > 0 && world.toast) {
      ctx.globalAlpha = Math.min(1, world.toastT);
      ctx.font = '600 15px system-ui, sans-serif';
      const tw = ctx.measureText(world.toast).width;
      ctx.fillStyle = 'rgba(12,18,12,0.78)';
      roundRect(ctx, vw / 2 - tw / 2 - 14, SKY_H + HUD_H + 10, tw + 28, 30, 8);
      ctx.fill();
      ctx.fillStyle = pal.hudText;
      ctx.textAlign = 'center';
      ctx.fillText(world.toast, vw / 2, SKY_H + HUD_H + 26);
      ctx.textAlign = 'left';
      ctx.globalAlpha = 1;
    }
    // Controls hint at the bottom.
    ctx.font = '500 13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(242, 234, 216, 0.85)';
    ctx.fillText('WASD move · Click to walk · E gather · Space swing axe · B campfire · N shelter · Q eat berry', 16, vh - 14);
  }

  function drawPanel(title, lines, accent) {
    ctx.fillStyle = 'rgba(6, 10, 8, 0.35)';
    ctx.fillRect(0, 0, vw, vh);
    const w = 560;
    const h = 150 + lines.length * 30;
    const x = (vw - w) / 2;
    const y = (vh - h) / 2;
    ctx.fillStyle = 'rgba(16, 24, 18, 0.94)';
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 14);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, vw / 2, y + 52);
    ctx.fillStyle = CONFIG.palette.hudText;
    ctx.font = '500 17px system-ui, sans-serif';
    lines.forEach((line, i) => {
      ctx.fillText(line, vw / 2, y + 92 + i * 30);
    });
    ctx.textAlign = 'left';
  }

  function hudButtons() {
    const bw = 168;
    const bh = 34;
    const y = SKY_H + 7;
    return [
      { id: 'fire', label: 'Campfire · 5 wood, 2 stone', x: vw - bw * 2 - 24, y, w: bw, h: bh },
      { id: 'shelter', label: 'Shelter · 8 wood, 4 stone', x: vw - bw - 12, y, w: bw, h: bh },
    ];
  }

  function draw(world, view) {
    ensureDressing(world);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    const time = view.time || 0;
    drawSky(world, time);
    const cam = cameraFor(world);
    drawGround(cam);
    // Everything standing on the ground, painted back to front.
    const drawables = [];
    for (const pine of world.pines) drawables.push({ y: pine.y, fn: () => drawPine(cam, pine, time) });
    for (const rock of world.rocks) drawables.push({ y: rock.y, fn: () => drawRock(cam, rock) });
    for (const bush of world.bushes) drawables.push({ y: bush.y, fn: () => drawBush(cam, bush) });
    for (const f of world.fires) drawables.push({ y: f.y, fn: () => drawFire(cam, f, time) });
    for (const s of world.shelters) drawables.push({ y: s.y, fn: () => drawShelter(cam, s) });
    for (const w of world.wolves) drawables.push({ y: w.y, fn: () => drawWolf(cam, w, time) });
    drawables.push({ y: world.player.y, fn: () => drawPlayer(cam, world, time) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.fn();
    // Gather progress ring over the resource being worked.
    if (world.gather) {
      const g = world.gather;
      const gx = (g.ref.x - cam.x) * cam.scale + cam.vx;
      const gy = (g.ref.y - cam.y) * cam.scale + cam.vy - 26 * cam.scale;
      const frac = g.progress / g.needed;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(gx, gy, 13, -Math.PI / 2, -Math.PI / 2 + frac * TAU);
      ctx.stroke();
    }
    drawDarkness(world, cam, time);
    if (view.mode !== 'title') drawHud(world, view);
    if (view.mode === 'title') {
      drawPanel('PINEHOLLOW', [
        'Survive the Long Night',
        'Gather wood and stone, build a campfire, and do not let the wolves find you.',
        'WASD / click to move · E gather · Space swing · B campfire · N shelter · Q eat',
        'Press Enter to begin',
      ], '#ffb347');
    } else if (view.mode === 'over') {
      drawPanel('The wildwood claims another…', [
        `Days survived: ${world.stats.daysSurvived}   ·   Score: ${world.player.score}`,
        `Gathered ${world.stats.gathered} · Built ${world.stats.built} · Wolves driven off ${world.stats.repelled}`,
        'Press R to try again',
      ], '#ff6b5e');
    } else if (view.mode === 'won') {
      drawPanel('The valley is yours!', [
        'You survived three days in Pinehollow.',
        `Days survived: ${world.stats.daysSurvived}   ·   Score: ${world.player.score}`,
        'Press R to play again',
      ], '#7fd67a');
    }
  }

  return { resize, draw, cameraFor, toWorld, hudButtons, worldViewport };
}
