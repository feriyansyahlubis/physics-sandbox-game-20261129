// TUMBLEWORKS boot and the one game loop: input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there. The
// game moves between a title screen and play, with pause and result overlays.
//
// ?seed=N fixes the random layout. ?shot=1..4 stages that screenshot scene
// instead of running the loop, paints it and sets window.__shotReady.

import { BEST_KEY, FIELD, PARTS, STEP, TOOLS } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, chargeFor, fireCannon, moneyLeft, removeBody, resetWorld, spawnPart, startQuake, tieRope, boltBodies, toolCost, updateWorld } from './world.js';
import { CHALLENGES, startChallenge } from './challenges.js';
import { createInput } from './input.js';
import { createRenderer, hudButtonAt, overlayButtonAt, titleCardAt, toolAt, TOOLBAR, HUD } from './render.js';
import { stageShot } from './shots.js';
import { localPoint } from './physics.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

const state = {
  screen: 'title',
  world,
  audio,
  tool: 'plank',
  ghost: { toolId: 'plank', x: 0, y: 0, angle: 0, ok: false, visible: false },
  ghostAngle: 0,
  linkStart: null,
  grabbedBody: null,
  paused: false,
  fps: 60,
  best: 0,
  titleHover: null,
  audioMuted: false,
  toast: null,
};

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score lasts this visit only.
  }
}

function announce(message) {
  status.textContent = message;
}

function showToast(text) {
  state.toast = { text, until: world.time + 2.5 };
}

/** The topmost dynamic body at (x, y), ignoring ground, walls and platforms. */
function pickBody(x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i -= 1) {
    const body = world.bodies[i];
    if (body.dead) continue;
    if (body.label === 'ground' || body.label === 'wall' || body.label === 'platform') continue;
    if (body.kind === 'circle') {
      if (Math.hypot(x - body.x, y - body.y) <= body.r + 2) return body;
    } else {
      const local = localPoint(body, x, y);
      if (Math.abs(local.x) <= body.w / 2 + 2 && Math.abs(local.y) <= body.h / 2 + 2) return body;
    }
  }
  return null;
}

/** Is (x, y) inside the playable yard (not the HUD or the toolbar)? */
function inYard(x, y) {
  return y > HUD.h + 6 && y < TOOLBAR.y - 6 && x > 4 && x < FIELD.width - 4;
}

function startMode(modeId) {
  audio.unlock();
  const challenge = startChallenge(world, modeId);
  state.screen = 'play';
  state.paused = false;
  state.linkStart = null;
  state.grabbedBody = null;
  world.mouseJoint = null;
  state.ghost.visible = false;
  announce(`${challenge.name}. ${challenge.objective}`);
}

function backToTitle() {
  audio.unlock();
  startChallenge(world, 'free');
  state.screen = 'title';
  state.paused = false;
  state.linkStart = null;
  state.grabbedBody = null;
  world.mouseJoint = null;
  announce('Tumbleworks. Pick a mode to play.');
}

function selectTool(toolId) {
  state.tool = toolId;
  state.linkStart = null;
  state.ghost.toolId = toolId;
  audio.click();
}

/** Place the selected part at the cursor, charging the budget. */
function placePart(x, y) {
  const toolId = state.tool;
  if (!PARTS[toolId]) return;
  if (!chargeFor(world, toolId)) {
    showToast(`Not enough money for that — $${moneyLeft(world)} left!`);
    return;
  }
  const body = spawnPart(world, toolId, x, y, state.ghostAngle);
  if (body) {
    audio.pop();
    if (toolId === 'bomb') showToast('Bomb armed — 1.5 seconds!');
  }
}

/** Handle one click while playing. */
function handlePlayClick(click) {
  const { x, y } = click;
  // Result overlay buttons first.
  if (world.status === 'won' || world.status === 'failed') {
    const overlay = overlayButtonAt(x, y);
    if (overlay === 'retry') {
      startMode(world.mode);
      return;
    }
    if (overlay === 'menu') {
      backToTitle();
      return;
    }
  }
  // HUD buttons.
  const hud = hudButtonAt(x, y, world);
  if (hud) {
    if (hud === 'menu') backToTitle();
    else if (hud === 'restart') startMode(world.mode);
    else if (hud === 'pause') state.paused = !state.paused;
    else if (hud === 'sound') {
      state.audioMuted = audio.toggleMute();
      showToast(state.audioMuted ? 'Sound off' : 'Sound on');
    } else if (hud === 'quake') {
      if (startQuake(world)) {
        showToast('⚡ QUAKE!');
        audio.boom();
      }
    }
    return;
  }
  // Toolbar.
  const tool = toolAt(x, y);
  if (tool) {
    selectTool(tool);
    return;
  }
  if (!inYard(x, y) || state.paused) return;

  const toolId = state.tool;
  if (toolId === 'grab') {
    const body = pickBody(x, y);
    if (body && !body.static) {
      const local = localPoint(body, x, y);
      world.mouseJoint = { body, lx: local.x, ly: local.y, x, y };
      state.grabbedBody = body;
    }
    return;
  }
  if (toolId === 'erase') {
    const body = pickBody(x, y);
    if (body && removeBody(world, body)) audio.pop();
    return;
  }
  if (toolId === 'rope' || toolId === 'bolt') {
    const body = pickBody(x, y);
    if (!body) {
      state.linkStart = null;
      return;
    }
    if (!state.linkStart) {
      state.linkStart = { body, x, y };
      audio.click();
      return;
    }
    const first = state.linkStart;
    if (first.body === body) {
      state.linkStart = null;
      return;
    }
    if (toolId === 'rope') {
      if (!chargeFor(world, 'rope')) {
        showToast('Not enough money for a rope!');
        state.linkStart = null;
        return;
      }
      tieRope(world, first.body, body, first.x, first.y, x, y);
    } else {
      if (!chargeFor(world, 'bolt')) {
        showToast('Not enough money for a bolt!');
        state.linkStart = null;
        return;
      }
      boltBodies(world, first.body, body, (first.x + x) / 2, (first.y + y) / 2);
    }
    audio.pop();
    state.linkStart = null;
    return;
  }
  if (toolId === 'cannon') {
    if (world.mode === 'demolition' && world.cannonballs <= 0) {
      showToast('Out of cannonballs!');
      return;
    }
    if (world.mode !== 'demolition' && !chargeFor(world, 'cannon')) {
      showToast('Not enough money for a cannonball!');
      return;
    }
    fireCannon(world, x, y);
    audio.boom();
    return;
  }
  placePart(x, y);
}

function handleTitleClick(click) {
  const modeId = titleCardAt(click.x, click.y);
  if (modeId) startMode(modeId);
}

function handleKeys(keys) {
  for (const key of keys) {
    audio.unlock();
    if (key === ' ') {
      if (state.screen === 'title') startMode('free');
      else if (state.screen === 'play') state.paused = !state.paused;
      continue;
    }
    if (key === 'Escape') {
      if (state.screen === 'play') backToTitle();
      continue;
    }
    if (key === 'm') {
      state.audioMuted = audio.toggleMute();
      continue;
    }
    if (state.screen !== 'play') {
      const index = ['1', '2', '3', '4', '5'].indexOf(key);
      if (index >= 0 && CHALLENGES[index]) startMode(CHALLENGES[index].id);
      continue;
    }
    if (key === 'r') {
      state.ghostAngle += Math.PI / 12;
      continue;
    }
    if (key === 'c') {
      clearPlayerParts();
      continue;
    }
    if (key === 'q') {
      if (world.mode === 'collapse') startQuake(world);
      continue;
    }
    const tool = TOOLS.find((candidate) => candidate.key === key);
    if (tool) selectTool(tool.id);
  }
}

function clearPlayerParts() {
  for (const body of [...world.bodies]) {
    if (!body.static && body.label !== 'target' && body.label !== 'cargo') removeBody(world, body);
  }
  world.links = [];
  showToast('Yard cleared');
}

function updateGhost(input) {
  const ghost = state.ghost;
  ghost.x = input.mouseX;
  ghost.y = input.mouseY;
  ghost.angle = state.ghostAngle;
  ghost.toolId = state.tool;
  const toolId = state.tool;
  const cost = toolCost(toolId);
  ghost.ok = inYard(input.mouseX, input.mouseY) && (cost === 0 || moneyLeft(world) >= cost);
  ghost.visible = state.screen === 'play' && !state.paused
    && (world.status === 'playing')
    && (toolId === 'rope' || toolId === 'bolt' || toolId === 'cannon' || PARTS[toolId] !== undefined || toolId === 'grab' || toolId === 'erase');
  if (toolId === 'grab' || toolId === 'erase') ghost.visible = false;
  state.titleHover = state.screen === 'title' ? titleCardAt(input.mouseX, input.mouseY) : null;
}

// ---- screenshot mode ----------------------------------------------------------

function runShot(name) {
  state.best = readBest();
  stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(state);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

// ---- the live game ------------------------------------------------------------

function runGame() {
  const input = createInput(canvas);
  state.best = readBest();
  startChallenge(world, 'free');
  let accumulator = 0;
  let last = performance.now();
  let frameCount = 0;
  let fpsTime = 0;

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.screen === 'play') state.paused = true;
  });

  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    frameCount += 1;
    fpsTime += frameDt;
    if (fpsTime >= 0.5) {
      state.fps = Math.round(frameCount / fpsTime);
      frameCount = 0;
      fpsTime = 0;
    }

    handleKeys(input.takeKeys());
    const wheel = input.takeWheel();
    if (wheel !== 0) state.ghostAngle += wheel * (Math.PI / 12);

    const clicks = input.takeClicks();
    for (const click of clicks) {
      audio.unlock();
      if (state.screen === 'title') handleTitleClick(click);
      else handlePlayClick(click);
    }

    // Grabbed bodies follow the cursor while the button is held.
    if (world.mouseJoint) {
      world.mouseJoint.x = input.mouseX;
      world.mouseJoint.y = input.mouseY;
      if (!input.mouseDown) {
        world.mouseJoint = null;
        state.grabbedBody = null;
      }
    }

    updateGhost(input);

    if (state.screen === 'play' && !state.paused && world.status === 'playing') {
      accumulator += frameDt;
      while (accumulator >= STEP) {
        updateWorld(world, STEP, audio);
        accumulator -= STEP;
      }
    } else if (state.screen === 'title') {
      accumulator += frameDt;
      while (accumulator >= STEP) {
        updateWorld(world, STEP, null);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }

    if (world.status === 'won' && world.score > state.best) {
      state.best = world.score;
      saveBest(state.best);
    }

    renderer.draw(state);
  }

  announce('Tumbleworks. Pick a mode to play.');
  window.__game = state;
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
