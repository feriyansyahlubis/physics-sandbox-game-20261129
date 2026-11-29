// The four challenges and free build: what each one sets up, what counts as a
// win, and how many stars it earns. A challenge is plain data plus a `check`
// that runs every frame while the world is playing.

import { FIELD } from './config.js';
import { bodyTop, displacement, makeBox, makeCircle } from './physics.js';
import { spawnCelebration } from './particles.js';
import { resetWorld, spawnPart } from './world.js';

/** Stars from money left: the cheaper the build, the more stars. */
function starsByBudget(spent, threeStar, twoStar) {
  if (spent <= threeStar) return 3;
  if (spent <= twoStar) return 2;
  return 1;
}

/** Mark the world won (or failed), with a message, stars and a celebration. */
function finishChallenge(world, won, stars, message, audio) {
  if (world.status !== 'playing') return;
  world.status = won ? 'won' : 'failed';
  world.stars = stars;
  world.statusMessage = message;
  world.statusTimer = 999;
  if (won) {
    world.score += stars * 500;
    spawnCelebration(world.particles, FIELD.width / 2, 260);
    if (audio) audio.win();
  } else if (audio) {
    audio.fail();
  }
}

// ---- challenge definitions --------------------------------------------------

/** Free Build: no goal, no fail — just build, break things and have fun. */
const FREE_BUILD = {
  id: 'free',
  name: 'Free Build',
  tagline: 'Build anything. Break everything.',
  objective: 'No goal — build, launch balls, blow things up.',
  setup(world) {
    // A starter pile so the yard never opens empty. Every part rests flat on
    // the ground (or on the part below it) with no overlap, so nothing pops
    // on load: two stacked planks, a ball, a wheel and a second ball.
    const pile = [
      ['plank', 280, 652, 0], ['plank', 280, 636, 0], ['ball', 380, 641, 0],
      ['wheel', 940, 633, 0], ['ball', 1000, 641, 0],
    ];
    for (const [tool, x, y, angle] of pile) {
      spawnPart(world, tool, x, y, angle);
    }
  },
  check() {},
};

/** Tower: build up to the red height line and hold it for 2 seconds. */
const TOWER = {
  id: 'tower',
  name: 'Tower Up',
  tagline: 'Reach the red line — and hold it.',
  objective: 'Reach the red line and hold 2s. Budget $400.',
  lineY: 170,
  setup(world) {
    world.budget = 400;
  },
  check(world, dt, audio) {
    let top = FIELD.groundY;
    for (const body of world.bodies) {
      if (body.static || body.dead) continue;
      top = Math.min(top, bodyTop(body));
    }
    if (top <= TOWER.lineY) {
      world.holdTimer += dt;
      if (world.holdTimer >= 2) {
        finishChallenge(world, true, starsByBudget(world.spent, 200, 300),
          `Tower held at the line! Spent $${world.spent} of $400.`, audio);
      }
    } else {
      world.holdTimer = 0;
    }
  },
};

/** Bridge: span the gap so the gold cargo ball rolls into the green zone. */
const BRIDGE = {
  id: 'bridge',
  name: 'Bridge the Gap',
  tagline: 'Get the gold ball across — no swimming.',
  objective: 'Roll the gold ball into the green zone. Budget $350.',
  setup(world) {
    // Cut the ground: replace the full-width ground with two cliffs.
    world.bodies = world.bodies.filter((body) => body.label !== 'ground');
    const leftCliff = makeBox(300, FIELD.groundY + 30, 640, 60, {
      static: true, material: 'ground', friction: 0.9, label: 'ground',
    });
    const rightCliff = makeBox(1010, FIELD.groundY + 30, 500, 60, {
      static: true, material: 'ground', friction: 0.9, label: 'ground',
    });
    world.bodies.push(leftCliff, rightCliff);
    const cargo = makeCircle(120, FIELD.groundY - 20, 20, {
      density: 1.2, restitution: 0.4, friction: 0.5, material: 'rubber',
      label: 'cargo', color: '#ffc93c',
    });
    world.bodies.push(cargo);
  },
  check(world, dt, audio) {
    const cargo = world.bodies.find((body) => body.label === 'cargo');
    if (!cargo) return;
    const inZone = cargo.x > 900 && cargo.x < 1230 && cargo.y > FIELD.groundY - 120 && cargo.y < FIELD.groundY + 10;
    if (inZone) {
      world.holdTimer += dt;
      if (world.holdTimer >= 1.5) {
        finishChallenge(world, true, starsByBudget(world.spent, 150, 250),
          `Cargo delivered! Spent $${world.spent} of $350.`, audio);
      }
    } else {
      world.holdTimer = 0;
    }
    if (cargo.y > FIELD.height + 80) {
      finishChallenge(world, false, 0, 'The gold ball fell into the gap. Try again!', audio);
    }
  },
};

/** Demolition: knock the target tower down with 3 cannonballs. */
const DEMOLITION = {
  id: 'demolition',
  name: 'Demolition',
  tagline: 'Three balls. One tower. No mercy.',
  objective: 'Knock down 80% of the tower. 3 cannonballs.',
  setup(world) {
    // A tall, narrow tower: six blocks stacked on one another, crowned with
    // a ball. One good hit at the base brings the whole thing down.
    const baseX = 950;
    const baseY = FIELD.groundY;
    for (let i = 0; i < 6; i += 1) {
      const block = makeBox(baseX, baseY - 18 - i * 36, 58, 36, {
        density: 1, restitution: 0.05, friction: 0.7, material: 'target',
        label: 'target', color: '#e5534b',
      });
      world.bodies.push(block);
    }
    const crown = makeCircle(baseX, baseY - 18 - 6 * 36, 20, {
      density: 1, restitution: 0.4, friction: 0.5, material: 'target',
      label: 'target', color: '#ffc93c',
    });
    world.bodies.push(crown);
  },
  check(world, dt, audio) {
    const targets = world.bodies.filter((body) => body.label === 'target');
    if (targets.length === 0) return;
    // A target counts as down when it has moved far, fallen to the ground,
    // or tipped over on its side.
    const fallen = targets.filter((body) =>
      displacement(body) > 70 || body.y > FIELD.groundY - 4 || Math.abs(Math.sin(body.angle)) > 0.5).length;
    const ratio = fallen / targets.length;
    if (ratio >= 0.8) {
      const stars = world.cannonballs >= 2 ? 3 : world.cannonballs === 1 ? 2 : 1;
      finishChallenge(world, true, stars,
        `Tower down! ${Math.round(ratio * 100)}% demolished, ${world.cannonballs} ball${world.cannonballs === 1 ? '' : 's'} left.`, audio);
    } else if (world.cannonballs <= 0) {
      // Wait for the last ball to settle before calling it.
      const stillMoving = world.bodies.some((body) => !body.static && Math.hypot(body.vx, body.vy) > 60);
      if (!stillMoving) {
        finishChallenge(world, false, 0,
          `Out of cannonballs — only ${Math.round(ratio * 100)}% down. Try again!`, audio);
      }
    }
  },
};

/** Collapse Test: build anything on the platform, then shake it apart. */
const COLLAPSE = {
  id: 'collapse',
  name: 'Collapse Test',
  tagline: 'Build it tall. Then break it.',
  objective: 'Build, press QUAKE, destroy as much as you can.',
  setup(world) {
    world.budget = 300;
    // A raised platform to build on.
    const platform = makeBox(640, FIELD.groundY - 60, 460, 20, {
      static: true, material: 'steel', friction: 0.6, label: 'platform',
    });
    const legA = makeBox(440, FIELD.groundY - 25, 20, 50, {
      static: true, material: 'steel', friction: 0.6, label: 'platform',
    });
    const legB = makeBox(840, FIELD.groundY - 25, 20, 50, {
      static: true, material: 'steel', friction: 0.6, label: 'platform',
    });
    world.bodies.push(platform, legA, legB);
    spawnPart(world, 'plank', 560, FIELD.groundY - 100, 0);
    spawnPart(world, 'plank', 640, FIELD.groundY - 100, 0);
    spawnPart(world, 'plank', 720, FIELD.groundY - 100, 0);
    spawnPart(world, 'plank', 600, FIELD.groundY - 140, 0);
    spawnPart(world, 'plank', 680, FIELD.groundY - 140, 0);
    spawnPart(world, 'ball', 640, FIELD.groundY - 180, 0);
  },
  check(world, dt, audio) {
    if (!world.quakeDone || world.quake > 0) return;
    // The quake is over: score what fell off the platform.
    const built = world.bodies.filter((body) => !body.static && body.label !== 'target');
    if (built.length === 0) return;
    const destroyed = built.filter((body) =>
      body.y > FIELD.groundY - 20 || Math.abs(body.x - 640) > 320 || displacement(body) > 120).length;
    const ratio = destroyed / built.length;
    const stars = ratio >= 0.7 ? 3 : ratio >= 0.4 ? 2 : 1;
    finishChallenge(world, ratio >= 0.25, stars,
      ratio >= 0.25
        ? `Collapse complete — ${Math.round(ratio * 100)}% destroyed!`
        : `Only ${Math.round(ratio * 100)}% destroyed. Build taller, then quake again!`, audio);
  },
};

export const CHALLENGES = [FREE_BUILD, TOWER, BRIDGE, DEMOLITION, COLLAPSE];

/** Find a challenge by id. */
export function challengeById(id) {
  return CHALLENGES.find((challenge) => challenge.id === id) ?? FREE_BUILD;
}

/** Set a world up for a challenge: reset, then run its setup. */
export function startChallenge(world, id) {
  const challenge = challengeById(id);
  resetWorld(world, id);
  world.challenge = challenge;
  challenge.setup(world);
  return challenge;
}
