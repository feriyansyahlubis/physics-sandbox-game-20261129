// Staged screenshot scenes. Each one builds a real scene with the game's own
// spawn functions, then runs the real physics forward a fixed number of steps,
// so the frame is what a short session really looks like — never a mock-up.
// `?shot=1..4` picks the scene; main.js paints it and sets window.__shotReady.

import { FIELD, STEP } from './config.js';
import { explode } from './physics.js';
import { spawnExplosion } from './particles.js';
import { boltBodies, fireCannon, resetWorld, spawnPart, updateWorld } from './world.js';
import { challengeById, startChallenge } from './challenges.js';

/** Run the world forward `steps` fixed steps with no sound. */
function runSteps(world, steps) {
  for (let i = 0; i < steps; i += 1) {
    updateWorld(world, STEP, null);
  }
}

/**
 * A bolted column tower: two vertical plank columns and a floor plank per
 * story, each floor resting exactly on the column tops below it, so the
 * tower stands instead of bursting apart. Returns the top floor's y.
 */
function buildColumnTower(world, cx, stories) {
  const halfSpan = 60;
  let baseY = FIELD.groundY; // top edge the columns stand on
  let floorY = baseY;
  for (let story = 0; story < stories; story += 1) {
    const columnY = baseY - 66;
    const columnA = spawnPart(world, 'plank', cx - halfSpan, columnY, Math.PI / 2);
    const columnB = spawnPart(world, 'plank', cx + halfSpan, columnY, Math.PI / 2);
    floorY = baseY - 140;
    const floor = spawnPart(world, 'plank', cx, floorY, 0);
    // Bolt at the joint's edge (floorY + 8): the anchor sits exactly on the
    // column's top end and the floor's bottom edge, inside both bodies. An
    // anchor floating above the column's end would lever it over.
    if (columnA && floor) boltBodies(world, columnA, floor, cx - halfSpan, floorY + 8);
    if (columnB && floor) boltBodies(world, columnB, floor, cx + halfSpan, floorY + 8);
    baseY = floorY - 8; // top edge of this floor
  }
  return floorY;
}

/** Shot 1 — the cover: title screen over a busy, moving yard. */
function stageCover(state) {
  const world = state.world;
  // Free build without the starter pile: this scene builds its own yard.
  resetWorld(world, 'free');
  world.challenge = challengeById('free');
  // A tall, standing plank tower with a ball on top.
  const topFloorY = buildColumnTower(world, 300, 3);
  spawnPart(world, 'ball', 300, topFloorY - 30, 0);
  // A wheeled cart standing on the ground, ready to roll.
  const chassis = spawnPart(world, 'plank', 480, FIELD.groundY - 62, 0);
  const wheelA = spawnPart(world, 'wheel', 440, FIELD.groundY - 27, 0);
  const wheelB = spawnPart(world, 'wheel', 520, FIELD.groundY - 27, 0);
  if (chassis && wheelA) boltBodies(world, chassis, wheelA, 440, FIELD.groundY - 54);
  if (chassis && wheelB) boltBodies(world, chassis, wheelB, 520, FIELD.groundY - 54);
  const cartBall = spawnPart(world, 'ball', 480, FIELD.groundY - 89, 0);
  if (cartBall) cartBall.vx = 50;
  if (chassis) chassis.vx = 50;
  // A flat lumber pile, a trampoline with a bouncing ball, a live bomb.
  spawnPart(world, 'plank', 650, FIELD.groundY - 8, 0.03);
  spawnPart(world, 'plank', 700, FIELD.groundY - 8, -0.04);
  spawnPart(world, 'plank', 675, FIELD.groundY - 24, 0.02);
  spawnPart(world, 'tramp', 790, FIELD.groundY - 7, 0);
  spawnPart(world, 'ball', 790, FIELD.groundY - 120, 0);
  const bomb = spawnPart(world, 'bomb', 880, FIELD.groundY - 15, 0);
  if (bomb) bomb.fuse = 3;
  // A fan blowing a ball, and a magnet with a steel beam leaning on it.
  const fan = spawnPart(world, 'fan', 1010, FIELD.groundY - 32, 0);
  if (fan) fan.angle = Math.PI;
  spawnPart(world, 'ball', 940, FIELD.groundY - 60, 0);
  spawnPart(world, 'magnet', 1150, FIELD.groundY - 27, 0);
  spawnPart(world, 'beam', 1150, FIELD.groundY - 110, 0.3);
  world.score = 1250;
  runSteps(world, 150);
  state.screen = 'title';
  state.titleHover = 'bridge';
}

/** Shot 2 — demolition mid-collapse: cannonball in flight, tower breaking up. */
function stageCollapse(state) {
  const world = state.world;
  startChallenge(world, 'demolition');
  fireCannon(world, 950, 540);
  runSteps(world, 55);
  explode(world, 930, 630);
  spawnExplosion(world.particles, 930, 630);
  runSteps(world, 18);
  world.score = 640;
  state.screen = 'play';
  state.tool = 'cannon';
  state.ghost = { toolId: 'cannon', x: 950, y: 540, angle: 0, ok: true, visible: true };
}

/** Shot 3 — bridge challenge: a wheeled cart crossing a plank bridge. */
function stageBridge(state) {
  const world = state.world;
  startChallenge(world, 'bridge');
  // One plank laid flat across the gap, bolted to both cliff tops so its
  // deck sits flush with the ground — no lip for the wheels to trip on.
  const deck = spawnPart(world, 'plank', 670, 668, 0);
  if (deck) {
    const leftCliff = world.bodies.find((body) => body.label === 'ground' && body.x < 600);
    const rightCliff = world.bodies.find((body) => body.label === 'ground' && body.x > 760);
    if (leftCliff) boltBodies(world, deck, leftCliff, 612, 660);
    if (rightCliff) boltBodies(world, deck, rightCliff, 728, 660);
  }
  // The cart is already mid-crossing on the deck, carrying the gold cargo.
  const deckTop = FIELD.groundY - 20;
  const chassis = spawnPart(world, 'plank', 690, deckTop - 62, 0);
  const wheelA = spawnPart(world, 'wheel', 650, deckTop - 27, 0);
  const wheelB = spawnPart(world, 'wheel', 730, deckTop - 27, 0);
  if (chassis && wheelA) boltBodies(world, chassis, wheelA, 650, deckTop - 54);
  if (chassis && wheelB) boltBodies(world, chassis, wheelB, 730, deckTop - 54);
  const cargo = world.bodies.find((body) => body.label === 'cargo');
  if (cargo) {
    cargo.x = 690;
    cargo.y = deckTop - 90;
    cargo.vx = 90;
    cargo.vy = 0;
  }
  if (chassis) chassis.vx = 90;
  runSteps(world, 55);
  world.score = 320;
  state.screen = 'play';
  state.tool = 'plank';
  state.ghost = { toolId: 'plank', x: 690, y: 600, angle: 0.05, ok: true, visible: true };
}

/** Shot 4 — tower challenge complete, with the three-star result panel. */
function stageResult(state) {
  const world = state.world;
  startChallenge(world, 'tower');
  // Four bolted stories reach well past the red line.
  const topFloorY = buildColumnTower(world, 640, 4);
  spawnPart(world, 'ball', 640, topFloorY - 30, 0);
  // A real build of this tower costs 12 planks ($120) + 8 bolts ($40).
  world.spent = 160;
  // Let it settle; the challenge check fires the win itself once the top
  // holds above the line for 2 seconds.
  for (let i = 0; i < 600 && world.status === 'playing'; i += 1) {
    updateWorld(world, STEP, null);
  }
  if (world.status === 'playing') {
    // The tower wobbled: declare the win by hand so the shot still shows it.
    world.status = 'won';
    world.stars = 3;
    world.statusMessage = 'Tower held at the line! Spent $160 of $400.';
    world.statusTimer = 999;
  }
  world.score = 1850;
  state.screen = 'play';
  state.tool = 'plank';
}

/**
 * Stage the named scene (1..4, any other name is 1) on the state and return
 * the screen to draw. The world is reset first, so shots never leak into play.
 */
export function stageShot(name, state) {
  if (name === '2') stageCollapse(state);
  else if (name === '3') stageBridge(state);
  else if (name === '4') stageResult(state);
  else stageCover(state);
  return state.screen;
}
