// The world: bodies, links, budget, score and the rules that sit above the
// physics — spawning parts, bombs and cannonballs, the quake, and turning
// physics events into dust, sound and points.

import { BUDGETS, FIELD, MAX_BODIES, PARTS } from './config.js';
import { explode, makeBox, makeCircle, makeLink, stepPhysics, wakeBody } from './physics.js';
import { spawnChips, spawnDust, spawnExplosion, stepParticles } from './particles.js';

/** The ground line and the two side walls, as static boxes. */
function groundBodies() {
  const ground = makeBox(FIELD.width / 2, FIELD.groundY + 30, FIELD.width + 80, 60, {
    static: true, material: 'ground', friction: 0.9, restitution: 0.05, label: 'ground',
  });
  const leftWall = makeBox(-30, FIELD.height / 2, 60, FIELD.height * 2, {
    static: true, material: 'ground', friction: 0.5, label: 'wall',
  });
  const rightWall = makeBox(FIELD.width + 30, FIELD.height / 2, 60, FIELD.height * 2, {
    static: true, material: 'ground', friction: 0.5, label: 'wall',
  });
  return [ground, leftWall, rightWall];
}

/** A fresh world for the given mode ('free', 'tower', 'bridge', 'demolition', 'collapse'). */
export function createWorld(random) {
  const world = {
    random,
    bodies: [],
    links: [],
    particles: [],
    events: [],
    mode: 'free',
    budget: BUDGETS.free,
    spent: 0,
    score: 0,
    stars: 0,
    status: 'playing',
    statusMessage: '',
    statusTimer: 0,
    time: 0,
    quake: 0,
    quakeDone: false,
    cannonballs: 0,
    cargoDelivered: false,
    holdTimer: 0,
    mouseJoint: null,
    fanSpin: 0,
    challenge: null,
  };
  resetWorld(world, 'free');
  return world;
}

/** Clear dynamic bodies and links, rebuild the static ground for a mode. */
export function resetWorld(world, mode) {
  world.bodies = [];
  world.links = [];
  world.particles = [];
  world.events = [];
  world.mode = mode;
  world.budget = BUDGETS[mode] ?? BUDGETS.free;
  world.spent = 0;
  world.score = 0;
  world.stars = 0;
  world.status = 'playing';
  world.statusMessage = '';
  world.statusTimer = 0;
  world.time = 0;
  world.quake = 0;
  world.quakeDone = false;
  world.cannonballs = mode === 'demolition' ? 3 : 0;
  world.cargoDelivered = false;
  world.holdTimer = 0;
  world.mouseJoint = null;
  world.bodies.push(...groundBodies());
}

/** Money left to spend. */
export function moneyLeft(world) {
  return world.budget - world.spent;
}

/** Number of player-placed dynamic parts (not ground, not challenge scenery). */
export function partCount(world) {
  return world.bodies.filter((body) => !body.static && body.label !== 'target' && body.label !== 'cargo').length;
}

/** Spawn a part at (x, y) with the given rotation; returns the body or null. */
export function spawnPart(world, toolId, x, y, angle) {
  if (world.bodies.length >= MAX_BODIES) return null;
  const spec = PARTS[toolId];
  if (!spec) return null;
  let body = null;
  if (spec.kind === 'circle') {
    body = makeCircle(x, y, spec.r, {
      angle, density: spec.density, restitution: spec.restitution, friction: spec.friction,
      material: spec.material, device: spec.device ?? null, static: spec.device != null,
      fuse: toolId === 'bomb' ? 1.5 : 0, label: toolId,
    });
  } else {
    body = makeBox(x, y, spec.w, spec.h, {
      angle, density: spec.density, restitution: spec.restitution, friction: spec.friction,
      material: spec.material, device: spec.device ?? null, static: spec.device != null, label: toolId,
    });
  }
  world.bodies.push(body);
  return body;
}

/** Charge the budget for a part; returns false when the player cannot afford it. */
export function chargeFor(world, toolId) {
  const cost = toolCost(toolId);
  if (cost === 0) return true;
  if (moneyLeft(world) < cost) return false;
  world.spent += cost;
  return true;
}

/** Price of one part, by tool id. */
export function toolCost(toolId) {
  const costs = { plank: 10, beam: 25, ball: 15, wheel: 20, rope: 5, bolt: 5, bomb: 30, fan: 40, magnet: 40, tramp: 35, cannon: 20 };
  return costs[toolId] ?? 0;
}

/** Remove a body (and any links attached to it) from the world. */
export function removeBody(world, body) {
  if (!body || body.static) return false;
  body.dead = true;
  world.links = world.links.filter((link) => link.a !== body && link.b !== body);
  if (world.mouseJoint && world.mouseJoint.body === body) world.mouseJoint = null;
  world.bodies = world.bodies.filter((candidate) => candidate !== body);
  // Anything resting on the removed part must wake up, or it would float.
  for (const other of world.bodies) {
    if (other.sleeping) wakeBody(other);
  }
  spawnChips(world.particles, body.x, body.y, body.material === 'steel' ? '#9aa7b5' : '#c98f4e');
  return true;
}

/** Tie two bodies together with a rope between the two clicked points. */
export function tieRope(world, a, b, ax, ay, bx, by) {
  if (!a || !b || a === b || (a.static && b.static)) return null;
  const link = makeLink(a, b, ax, ay, bx, by, 'rope');
  world.links.push(link);
  return link;
}

/**
 * Weld two bodies together rigidly at the world point (x, y): one link holds
 * the anchor point together and keeps the bodies' relative angle fixed, so
 * the joint is a weld, not a hinge. Returns the link, or null.
 */
export function boltBodies(world, a, b, x, y) {
  if (!a || !b || a === b || (a.static && b.static)) return null;
  const link = makeLink(a, b, x, y, x, y, 'bolt');
  world.links.push(link);
  return link;
}

/** Fire a cannonball from the left edge toward (tx, ty). */
export function fireCannon(world, tx, ty) {
  if (world.mode === 'demolition' && world.cannonballs <= 0) return null;
  const originX = 60;
  const originY = 600;
  const dx = tx - originX;
  const dy = ty - originY;
  const dist = Math.hypot(dx, dy) || 1;
  const speed = 1700;
  // Heavy iron ball: light balls wedge into a pyramid instead of smashing it.
  const ball = makeCircle(originX, originY, 20, {
    density: 6, restitution: 0.25, friction: 0.4, material: 'bomb', label: 'cannonball',
  });
  ball.vx = (dx / dist) * speed;
  ball.vy = (dy / dist) * speed;
  ball.color = '#2b2f38';
  world.bodies.push(ball);
  if (world.mode === 'demolition') world.cannonballs -= 1;
  return ball;
}

/** Start the ground shaking (Collapse Test). */
export function startQuake(world) {
  if (world.quake > 0 || world.quakeDone) return false;
  world.quake = 3;
  world.quakeDone = true;
  for (const body of world.bodies) {
    if (body.sleeping) wakeBody(body);
  }
  return true;
}

/**
 * One world update: physics, bomb fuses, quake timing, events into dust/sound/
 * score, and the active challenge's win check. `audio` may be null in shot mode.
 */
export function updateWorld(world, dt, audio) {
  world.time += dt;
  world.fanSpin += dt * 9;

  if (world.quake > 0) {
    world.quake -= dt;
    if (world.quake <= 0) world.quake = 0;
  }

  // Bomb fuses tick down, then blow.
  for (const body of [...world.bodies]) {
    if (body.material === 'bomb' && body.label === 'bomb' && !body.static && !body.dead) {
      body.fuse -= dt;
      if (body.fuse <= 0) {
        body.dead = true;
        explode(world, body.x, body.y);
        if (audio) audio.boom();
        spawnExplosion(world.particles, body.x, body.y);
      }
    }
  }

  stepPhysics(world, dt);

  // Turn physics events into dust, chips, sound and points.
  for (const event of world.events) {
    if (event.type === 'impact') {
      spawnDust(world.particles, event.x, event.y, event.strength);
      if (event.strength > 0.45) {
        world.score += Math.round(event.strength * 4);
        if (audio) audio.thud(event.strength);
      }
    } else if (event.type === 'snap') {
      spawnChips(world.particles, event.x, event.y, '#c98f4e');
      if (audio) audio.thud(0.5);
    } else if (event.type === 'explosion') {
      world.score += 25;
    }
  }
  world.events.length = 0;

  stepParticles(world.particles, dt);

  // Challenge win/fail checks run from the challenge module when one is active.
  if (world.challenge) world.challenge.check(world, dt, audio);

  // Clean up anything that fell out of the world (into the gap, off the
  // sides): it would otherwise fall forever and waste solver time. Challenge
  // pieces (cargo, targets) are never cleaned up — the checks count them.
  for (const body of [...world.bodies]) {
    if (!body.static && body.label !== 'cargo' && body.label !== 'target'
      && (body.y > 1500 || body.x < -300 || body.x > 1600)) {
      body.dead = true;
    }
  }
  world.bodies = world.bodies.filter((body) => !body.dead);
  world.links = world.links.filter((link) => !link.a.dead && !link.b.dead);

  if (world.statusTimer > 0) world.statusTimer -= dt;
}
