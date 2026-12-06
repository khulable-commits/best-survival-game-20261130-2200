// Pinehollow — the game loop. Wires input into the world simulation and
// the world into the renderer, owns the title / playing / over / won
// states, and poses the staged screenshots when the page opens with
// ?shot=. In shot mode the world is frozen after one frame and the page
// reports window.__shotReady for the screenshot tool.
import { CONFIG } from './config.js';
import { createWorld, stepWorld } from './world.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { currentShot, shotSeed, stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = createRenderer(canvas);
const input = createInput(canvas);

function pageSeed() {
  const raw = new URLSearchParams(window.location.search).get('seed');
  const n = raw === null ? NaN : Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : (Math.random() * 0x7fffffff) | 0;
}

let world = createWorld(pageSeed());
let mode = 'title'; // title | playing | over | won
let renderTime = 0;
let lastStatus = '';

function setStatus(text) {
  if (text === lastStatus) return;
  lastStatus = text;
  statusEl.textContent = text;
}

function describeWorld() {
  const p = world.player;
  return `Day ${world.day}. Health ${Math.round(p.health)}, hunger ${Math.round(p.hunger)}. ` +
    `Wood ${p.inv.wood}, stone ${p.inv.stone}, berries ${p.inv.berry}. Score ${p.score}.`;
}

function restart() {
  world = createWorld((Math.random() * 0x7fffffff) | 0);
  mode = 'title';
  input.moveTarget = null;
  setStatus('Pinehollow. Press Enter to begin.');
}

function routeClick(sx, sy) {
  if (mode !== 'playing') return;
  const cam = renderer.cameraFor(world);
  for (const b of renderer.hudButtons()) {
    if (sx >= b.x && sx <= b.x + b.w && sy >= b.y && sy <= b.y + b.h) {
      if (b.id === 'fire') pendingBuildFire = true;
      if (b.id === 'shelter') pendingBuildShelter = true;
      return;
    }
  }
  input.moveTarget = renderer.toWorld(cam, sx, sy);
}

let pendingBuildFire = false;
let pendingBuildShelter = false;

// --- Screenshot staging: one frozen frame, then report ready. ---
const shot = currentShot();
if (shot) {
  world = createWorld(shotSeed());
  mode = stageShot(world, shot);
  renderer.resize();
  renderer.draw(world, { mode, time: 1.6 });
  window.__shotReady = true;
  setStatus(`Pinehollow screenshot: ${shot}. ${describeWorld()}`);
} else {
  renderer.resize();
  window.addEventListener('resize', () => renderer.resize());
  setStatus('Pinehollow. Press Enter to begin.');

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    renderTime += dt;

    for (const c of input.clicks) routeClick(c.x, c.y);

    if (mode === 'title' && input.take('Enter')) {
      mode = 'playing';
      setStatus(`Day 1. ${describeWorld()}`);
    } else if ((mode === 'over' || mode === 'won') && input.take('KeyR')) {
      restart();
    }

    if (mode === 'playing') {
      const mv = input.moveVector();
      const frameInput = {
        mx: mv.x,
        my: mv.y,
        gather: input.held('KeyE'),
        swing: input.take('Space'),
        buildFire: input.take('KeyB') || pendingBuildFire,
        buildShelter: input.take('KeyN') || pendingBuildShelter,
        eat: input.take('KeyQ'),
        moveTarget: input.moveTarget,
      };
      pendingBuildFire = false;
      pendingBuildShelter = false;
      stepWorld(world, dt, frameInput);
      input.moveTarget = frameInput.moveTarget;
      if (world.over) {
        mode = 'over';
        setStatus(`Game over. ${describeWorld()}`);
      } else if (world.won) {
        mode = 'won';
        setStatus(`You survived! ${describeWorld()}`);
      } else if (Math.floor(renderTime * 2) !== Math.floor((renderTime - dt) * 2)) {
        setStatus(describeWorld());
      }
    }

    renderer.draw(world, { mode, time: renderTime });
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

void CONFIG;
