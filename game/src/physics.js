// TUMBLEWORKS physics: a small 2D rigid-body engine written for this game.
// Circles and oriented boxes, gravity, sequential-impulse collisions with
// friction and restitution, breakable rope and bolt links, fans, magnets and
// a mouse grab joint. Fixed-step, deterministic for a given seed.

import { BLAST, FAN, FIELD, GRAVITY, LINK, MAGNET, SLEEP_ANGULAR, SLEEP_SPEED, SOLVER_ITERATIONS, SUBSTEPS } from './config.js';

let nextBodyId = 1;

/** Mass (and inertia) from density and shape; areas are divided by 1000 to keep numbers handy. */
function bodyMass(kind, w, h, r, density) {
  const area = kind === 'circle' ? Math.PI * r * r : w * h;
  return Math.max(0.001, (density * area) / 1000);
}

function bodyInertia(kind, mass, w, h, r) {
  if (kind === 'circle') return 0.5 * mass * r * r;
  return (mass * (w * w + h * h)) / 12;
}

/** Make a circle body. `options` carries material, restitution, friction, static, label. */
export function makeCircle(x, y, r, options = {}) {
  const mass = options.static ? 0 : bodyMass('circle', 0, 0, r, options.density ?? 1);
  const inertia = options.static ? 0 : bodyInertia('circle', mass, 0, 0, r);
  return {
    id: nextBodyId++,
    kind: 'circle',
    x, y, r,
    vx: 0, vy: 0,
    angle: options.angle ?? 0, angVel: 0,
    mass, invMass: mass === 0 ? 0 : 1 / mass,
    inertia, invInertia: inertia === 0 ? 0 : 1 / inertia,
    restitution: options.restitution ?? 0.2,
    friction: options.friction ?? 0.5,
    material: options.material ?? 'rubber',
    device: options.device ?? null,
    static: Boolean(options.static),
    label: options.label ?? '',
    metal: options.material === 'steel' || options.material === 'bomb',
    homeX: x, homeY: y,
    fuse: options.fuse ?? 0,
    dead: false,
    sleepTimer: 0,
    sleeping: false,
    color: options.color ?? '',
  };
}

/** Make an oriented-box body. */
export function makeBox(x, y, w, h, options = {}) {
  const mass = options.static ? 0 : bodyMass('box', w, h, 0, options.density ?? 1);
  const inertia = options.static ? 0 : bodyInertia('box', mass, w, h, 0);
  return {
    id: nextBodyId++,
    kind: 'box',
    x, y, w, h,
    vx: 0, vy: 0,
    angle: options.angle ?? 0, angVel: 0,
    mass, invMass: mass === 0 ? 0 : 1 / mass,
    inertia, invInertia: inertia === 0 ? 0 : 1 / inertia,
    restitution: options.restitution ?? 0.2,
    friction: options.friction ?? 0.5,
    material: options.material ?? 'wood',
    device: options.device ?? null,
    static: Boolean(options.static),
    label: options.label ?? '',
    metal: options.material === 'steel' || options.material === 'bomb',
    homeX: x, homeY: y,
    fuse: options.fuse ?? 0,
    dead: false,
    sleepTimer: 0,
    sleeping: false,
    color: options.color ?? '',
  };
}

/** Wake a sleeping body: it takes part in the simulation again. */
export function wakeBody(body) {
  body.sleeping = false;
  body.sleepTimer = 0;
}

/** World position of a point given in a body's local frame. */
export function worldPoint(body, lx, ly) {
  const cos = Math.cos(body.angle);
  const sin = Math.sin(body.angle);
  return { x: body.x + lx * cos - ly * sin, y: body.y + lx * sin + ly * cos };
}

/** Local coordinates of a world point in a body's frame. */
export function localPoint(body, wx, wy) {
  const cos = Math.cos(-body.angle);
  const sin = Math.sin(-body.angle);
  const dx = wx - body.x;
  const dy = wy - body.y;
  return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
}

/** Bounding radius, used for the broadphase reject. */
function boundRadius(body) {
  if (body.kind === 'circle') return body.r;
  return Math.hypot(body.w, body.h) / 2;
}

/** The four corners of a box, in world space. */
function boxCorners(body) {
  const cos = Math.cos(body.angle);
  const sin = Math.sin(body.angle);
  const hw = body.w / 2;
  const hh = body.h / 2;
  const offsets = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return offsets.map(([lx, ly]) => ({
    x: body.x + lx * cos - ly * sin,
    y: body.y + lx * sin + ly * cos,
  }));
}

/** Project a set of points onto an axis; returns [min, max]. */
function project(points, ax, ay) {
  let min = Infinity;
  let max = -Infinity;
  for (const point of points) {
    const value = point.x * ax + point.y * ay;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return [min, max];
}

// ---- collision detection: each returns a contact or null --------------------

/** Circle against circle. Normal points from a to b. */
function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const radii = a.r + b.r;
  const distSq = dx * dx + dy * dy;
  if (distSq >= radii * radii || distSq === 0) return null;
  const dist = Math.sqrt(distSq);
  return {
    a, b,
    nx: dx / dist, ny: dy / dist,
    px: a.x + (dx / dist) * a.r, py: a.y + (dy / dist) * a.r,
    penetration: radii - dist,
  };
}

/** Circle against box. Normal points from the box to the circle. */
function collideCircleBox(circle, box) {
  const local = localPoint(box, circle.x, circle.y);
  const hw = box.w / 2;
  const hh = box.h / 2;
  const clampedX = Math.max(-hw, Math.min(hw, local.x));
  const clampedY = Math.max(-hh, Math.min(hh, local.y));
  let dx = local.x - clampedX;
  let dy = local.y - clampedY;
  const distSq = dx * dx + dy * dy;
  if (distSq >= circle.r * circle.r) return null;
  const cos = Math.cos(box.angle);
  const sin = Math.sin(box.angle);
  if (distSq === 0) {
    // Circle centre is inside the box: push out along the shallowest axis.
    const pushX = hw - Math.abs(local.x);
    const pushY = hh - Math.abs(local.y);
    if (pushX < pushY) {
      dx = local.x >= 0 ? 1 : -1;
      dy = 0;
      const nx = dx * cos;
      const ny = dx * sin;
      return { a: box, b: circle, nx, ny, px: circle.x, py: circle.y, penetration: pushX + circle.r };
    }
    dx = 0;
    dy = local.y >= 0 ? 1 : -1;
    const nx = -dy * sin;
    const ny = dy * cos;
    return { a: box, b: circle, nx, ny, px: circle.x, py: circle.y, penetration: pushY + circle.r };
  }
  const dist = Math.sqrt(distSq);
  const nx = (dx * cos - dy * sin) / dist;
  const ny = (dx * sin + dy * cos) / dist;
  const closest = worldPoint(box, clampedX, clampedY);
  return { a: box, b: circle, nx, ny, px: closest.x, py: closest.y, penetration: circle.r - dist };
}

/**
 * Clip a 2-point segment against the half-plane dot(p, n) <= offset.
 * Returns the kept endpoints (0, 1 or 2 points).
 */
function clipSegment(points, nx, ny, offset) {
  if (points.length === 0) return [];
  const [p1, p2] = points;
  const d1 = p1.x * nx + p1.y * ny - offset;
  const d2 = p2.x * nx + p2.y * ny - offset;
  const out = [];
  if (d1 <= 0) out.push(p1);
  if (d1 * d2 < 0) {
    const t = d1 / (d1 - d2);
    out.push({ x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t });
  }
  if (d2 <= 0) out.push(p2);
  return out;
}

/**
 * Box against box with the separating-axis test. Returns 0, 1 or 2 contacts
 * (two when a face rests on a face — one corner point alone would torque the
 * box and walk it sideways). Normal points from a to b.
 */
function collideBoxBox(a, b) {
  const axes = [];
  for (const body of [a, b]) {
    const cos = Math.cos(body.angle);
    const sin = Math.sin(body.angle);
    axes.push({ x: cos, y: sin, owner: body });
    axes.push({ x: -sin, y: cos, owner: body });
  }
  const cornersA = boxCorners(a);
  const cornersB = boxCorners(b);
  let bestOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const [minA, maxA] = project(cornersA, axis.x, axis.y);
    const [minB, maxB] = project(cornersB, axis.x, axis.y);
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return [];
    if (overlap < bestOverlap) {
      bestOverlap = overlap;
      bestAxis = axis;
    }
  }
  // Face the normal from a toward b.
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  // Reference face: the box that owns the least-penetration axis. The other
  // box contributes its incident face, clipped to the reference face's sides.
  const refIsA = bestAxis.owner === a;
  const ref = refIsA ? a : b;
  const inc = refIsA ? b : a;
  const refNormalX = refIsA ? nx : -nx;
  const refNormalY = refIsA ? ny : -ny;

  // The incident face: the face of `inc` whose outward normal best faces
  // -refNormal. Its two vertices are the corners at that face's edge.
  const cosI = Math.cos(inc.angle);
  const sinI = Math.sin(inc.angle);
  const incAxes = [
    { x: cosI, y: sinI, local: 'x', sign: 1 },
    { x: -cosI, y: -sinI, local: 'x', sign: -1 },
    { x: -sinI, y: cosI, local: 'y', sign: 1 },
    { x: sinI, y: -cosI, local: 'y', sign: -1 },
  ];
  let bestFace = incAxes[0];
  let bestDot = -Infinity;
  for (const face of incAxes) {
    const dot = face.x * -refNormalX + face.y * -refNormalY;
    if (dot > bestDot) {
      bestDot = dot;
      bestFace = face;
    }
  }
  const incCorners = boxCorners(inc);
  const facePoints = [];
  for (const corner of incCorners) {
    const local = localPoint(inc, corner.x, corner.y);
    const value = bestFace.local === 'x' ? local.x : local.y;
    const edge = (bestFace.local === 'x' ? inc.w / 2 : inc.h / 2) * bestFace.sign;
    if (Math.abs(value - edge) < 0.01) facePoints.push(corner);
  }
  if (facePoints.length !== 2) return [{ a, b, nx, ny, px: (a.x + b.x) / 2, py: (a.y + b.y) / 2, penetration: bestOverlap }];

  // Clip the incident face against the reference face's side planes.
  const tx = -refNormalY;
  const ty = refNormalX;
  const refCos = Math.cos(ref.angle);
  const refSin = Math.sin(ref.angle);
  const halfAlongTangent = (ref.w / 2) * Math.abs(tx * refCos + ty * refSin)
    + (ref.h / 2) * Math.abs(tx * -refSin + ty * refCos);
  const refCenterAlongTangent = ref.x * tx + ref.y * ty;
  let clipped = clipSegment(facePoints, tx, ty, refCenterAlongTangent + halfAlongTangent);
  clipped = clipSegment(clipped, -tx, -ty, -refCenterAlongTangent + halfAlongTangent);
  if (clipped.length === 0) {
    return [{ a, b, nx, ny, px: (a.x + b.x) / 2, py: (a.y + b.y) / 2, penetration: bestOverlap }];
  }

  // Keep only points that actually penetrate the reference face.
  const halfAlongNormal = (ref.w / 2) * Math.abs(refNormalX * refCos + refNormalY * refSin)
    + (ref.h / 2) * Math.abs(refNormalX * -refSin + refNormalY * refCos);
  const faceCenterX = ref.x + refNormalX * halfAlongNormal;
  const faceCenterY = ref.y + refNormalY * halfAlongNormal;
  const contacts = [];
  for (const point of clipped) {
    const separation = (point.x - faceCenterX) * refNormalX + (point.y - faceCenterY) * refNormalY;
    if (separation > 0.5) continue;
    contacts.push({
      a, b, nx, ny,
      px: point.x, py: point.y,
      penetration: Math.max(0.5, bestOverlap),
    });
  }
  if (contacts.length === 0) {
    return [{ a, b, nx, ny, px: (a.x + b.x) / 2, py: (a.y + b.y) / 2, penetration: bestOverlap }];
  }
  return contacts;
}

function collidePair(a, b) {
  if (a.kind === 'circle' && b.kind === 'circle') {
    const contact = collideCircleCircle(a, b);
    return contact ? [contact] : [];
  }
  if (a.kind === 'circle' && b.kind === 'box') {
    const contact = collideCircleBox(a, b);
    return contact ? [contact] : [];
  }
  if (a.kind === 'box' && b.kind === 'circle') {
    const contact = collideCircleBox(b, a);
    return contact ? [contact] : [];
  }
  return collideBoxBox(a, b);
}

// ---- impulse solver ---------------------------------------------------------

function cross(ax, ay, bx, by) { return ax * by - ay * bx; }

/** Velocity of a body at a world point. */
function pointVelocity(body, px, py) {
  const rx = px - body.x;
  const ry = py - body.y;
  return { x: body.vx - body.angVel * ry, y: body.vy + body.angVel * rx };
}

/** Apply an impulse at a world point, changing linear and angular velocity. */
function applyImpulse(body, jx, jy, px, py) {
  if (body.invMass === 0) return;
  body.vx += jx * body.invMass;
  body.vy += jy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.angVel += cross(rx, ry, jx, jy) * body.invInertia;
}

/** Resolve one contact with a normal + friction impulse. `dt` is the substep,
 * used for the Baumgarte bias that pushes penetrating contacts apart. */
function solveContact(contact, restitutionThreshold, dt) {
  const { a, b, nx, ny, px, py } = contact;
  const raX = px - a.x;
  const raY = py - a.y;
  const rbX = px - b.x;
  const rbY = py - b.y;
  const va = pointVelocity(a, px, py);
  const vb = pointVelocity(b, px, py);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const velAlongNormal = rvx * nx + rvy * ny;
  if (velAlongNormal > 0) return 0;

  const raCrossN = cross(raX, raY, nx, ny);
  const rbCrossN = cross(rbX, rbY, nx, ny);
  const invMassSum = a.invMass + b.invMass
    + raCrossN * raCrossN * a.invInertia
    + rbCrossN * rbCrossN * b.invInertia;
  if (invMassSum === 0) return 0;

  const restitution = Math.max(a.restitution, b.restitution);
  const bounce = velAlongNormal < -restitutionThreshold ? -restitution * velAlongNormal : 0;
  // Baumgarte bias: a penetrating contact should separate fast enough to undo
  // the penetration, so resting stacks stop sinking instead of creeping.
  // Kept gentle: a stronger bias makes resting stacks jitter and topple.
  const separationSpeed = Math.max(0, contact.penetration - 0.5) * 0.2 / dt;
  const targetVel = bounce > 0 ? Math.max(bounce, separationSpeed) : separationSpeed;
  let normalImpulse = (-(velAlongNormal - targetVel)) / invMassSum;
  if (normalImpulse > 40) {
    // A real hit wakes both bodies up again; the small impulses that just
    // hold a resting body up must not.
    if (a.sleeping) wakeBody(a);
    if (b.sleeping) wakeBody(b);
  }
  if (normalImpulse < 0) normalImpulse = 0;
  applyImpulse(a, -nx * normalImpulse, -ny * normalImpulse, px, py);
  applyImpulse(b, nx * normalImpulse, ny * normalImpulse, px, py);

  // Friction, clamped by Coulomb's law.
  const va2 = pointVelocity(a, px, py);
  const vb2 = pointVelocity(b, px, py);
  const rvx2 = vb2.x - va2.x;
  const rvy2 = vb2.y - va2.y;
  let tx = -ny;
  let ty = nx;
  const velAlongTangent = rvx2 * tx + rvy2 * ty;
  const raCrossT = cross(raX, raY, tx, ty);
  const rbCrossT = cross(rbX, rbY, tx, ty);
  const invMassTangent = a.invMass + b.invMass
    + raCrossT * raCrossT * a.invInertia
    + rbCrossT * rbCrossT * b.invInertia;
  if (invMassTangent > 0) {
    const friction = Math.sqrt(a.friction * b.friction);
    let tangentImpulse = -velAlongTangent / invMassTangent;
    const maxFriction = friction * normalImpulse;
    tangentImpulse = Math.max(-maxFriction, Math.min(maxFriction, tangentImpulse));
    applyImpulse(a, -tx * tangentImpulse, -ty * tangentImpulse, px, py);
    applyImpulse(b, tx * tangentImpulse, ty * tangentImpulse, px, py);
  }
  return normalImpulse;
}

/** Push overlapping bodies apart along the contact normal. Kept at half the
 * penetration: weaker cleanup lets resting stacks sink and collapse. A body
 * touching two supports at once still gets one push per pair (see the
 * once-per-pair pass in stepPhysics); the velocity solver's Baumgarte bias
 * does the rest of the de-penetration work. */
function correctPosition(contact) {
  const { a, b, nx, ny, penetration } = contact;
  const percent = 0.5;
  const slop = 0.5;
  const correction = Math.max(penetration - slop, 0) * percent;
  const invMassSum = a.invMass + b.invMass;
  if (invMassSum === 0 || correction <= 0) return;
  const pushA = (correction * a.invMass) / invMassSum;
  const pushB = (correction * b.invMass) / invMassSum;
  a.x -= nx * pushA;
  a.y -= ny * pushA;
  b.x += nx * pushB;
  b.y += ny * pushB;
}

// ---- links (rope / bolt / mouse grab) ---------------------------------------

/**
 * Make a distance link between two bodies: (ax, ay) is the anchor's world point
 * on `a`, (bx, by) the anchor's world point on `b`. A rope's rest length is the
 * distance between the anchors plus a little slack; a bolt's is exact, and a
 * bolt also remembers the bodies' relative angle, so it welds them rigidly
 * instead of hinging them.
 */
export function makeLink(a, b, ax, ay, bx, by, type) {
  const localA = localPoint(a, ax, ay);
  const localB = localPoint(b, bx, by);
  const rest = Math.hypot(bx - ax, by - ay);
  return {
    a, b,
    ax: localA.x, ay: localA.y,
    bx: localB.x, by: localB.y,
    rest: type === 'rope' ? rest + LINK.ropeSlack : rest,
    restAngle: type === 'bolt' ? b.angle - a.angle : 0,
    type,
    breakForce: type === 'rope' ? LINK.ropeBreak : LINK.boltBreak,
    broken: false,
    strain: 0,
  };
}

/** Solve the angular part of a bolt: keep the bodies' relative angle fixed. */
function solveWeldAngle(link, dt) {
  const angleError = Math.atan2(
    Math.sin((link.b.angle - link.a.angle) - link.restAngle),
    Math.cos((link.b.angle - link.a.angle) - link.restAngle),
  );
  const relAngVel = link.b.angVel - link.a.angVel;
  const invSum = link.a.invInertia + link.b.invInertia;
  if (invSum === 0) return;
  const bias = (0.2 * angleError) / dt;
  let lambda = (-(relAngVel + bias)) / invSum;
  lambda = Math.max(-20000, Math.min(20000, lambda));
  link.a.angVel -= lambda * link.a.invInertia;
  link.b.angVel += lambda * link.b.invInertia;
}

/** Solve one link as a distance constraint; returns true when it snapped. */
function solveLink(link, dt) {
  if (link.broken) return false;
  const pa = worldPoint(link.a, link.ax, link.ay);
  const pb = worldPoint(link.b, link.bx, link.by);
  let dx = pb.x - pa.x;
  let dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return false;
  // A rope only pulls when stretched past its rest length.
  if (link.type === 'rope' && dist <= link.rest) {
    link.strain = 0;
    return false;
  }
  const error = dist - link.rest;
  link.strain = Math.abs(error);
  // Snap when stretched far past its rest length. The limit is generous on
  // purpose: a bolted bridge deck whose ends are sunk flush into a cliff
  // gets shoved ~16 px upward by the contact solver every substep, and the
  // bolt has to ride that out — real overloads and blasts still stretch a
  // joint far past 30 px, so they still snap.
  const stretchLimit = link.type === 'rope' ? link.rest * 0.4 + 30 : link.rest * 0.15 + 30;
  if (Math.abs(error) > stretchLimit) {
    link.broken = true;
    return true;
  }
  dx /= dist;
  dy /= dist;
  const raX = pa.x - link.a.x;
  const raY = pa.y - link.a.y;
  const rbX = pb.x - link.b.x;
  const rbY = pb.y - link.b.y;
  const va = pointVelocity(link.a, pa.x, pa.y);
  const vb = pointVelocity(link.b, pb.x, pb.y);
  const relVel = (vb.x - va.x) * dx + (vb.y - va.y) * dy;
  const raCross = cross(raX, raY, dx, dy);
  const rbCross = cross(rbX, rbY, dx, dy);
  const invMassSum = link.a.invMass + link.b.invMass
    + raCross * raCross * link.a.invInertia
    + rbCross * rbCross * link.b.invInertia;
  if (invMassSum === 0) return false;
  const bias = (0.25 * error) / dt;
  const lambda = (-(relVel + bias)) / invMassSum;
  if (Math.abs(lambda) > 60) {
    if (link.a.sleeping) wakeBody(link.a);
    if (link.b.sleeping) wakeBody(link.b);
  }
  applyImpulse(link.a, -dx * lambda, -dy * lambda, pa.x, pa.y);
  applyImpulse(link.b, dx * lambda, dy * lambda, pb.x, pb.y);
  if (link.type === 'bolt') solveWeldAngle(link, dt);
  return false;
}

/** Solve the mouse grab: pull a body's anchor point toward the cursor. */
function solveMouseJoint(world, dt) {
  const grab = world.mouseJoint;
  if (!grab || !grab.body || grab.body.dead) return;
  if (grab.body.sleeping) wakeBody(grab.body);
  const anchor = worldPoint(grab.body, grab.lx, grab.ly);
  const dx = grab.x - anchor.x;
  const dy = grab.y - anchor.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return;
  const nx = dx / dist;
  const ny = dy / dist;
  const rx = anchor.x - grab.body.x;
  const ry = anchor.y - grab.body.y;
  const velocity = pointVelocity(grab.body, anchor.x, anchor.y);
  const relVel = velocity.x * nx + velocity.y * ny;
  const rCross = cross(rx, ry, nx, ny);
  const invMassSum = grab.body.invMass + rCross * rCross * grab.body.invInertia;
  if (invMassSum === 0) return;
  const targetSpeed = Math.min(dist * 14, 900);
  const lambda = ((targetSpeed - relVel) / invMassSum) * 0.6;
  applyImpulse(grab.body, nx * lambda, ny * lambda, anchor.x, anchor.y);
}

// ---- device forces ----------------------------------------------------------

function applyDeviceForces(world, dt) {
  const bodies = world.bodies;
  for (const device of bodies) {
    if (!device.device || device.dead) continue;
    if (device.device === 'fan') {
      const fx = Math.cos(device.angle);
      const fy = Math.sin(device.angle);
      for (const body of bodies) {
        if (body.static || body.dead) continue;
        const dx = body.x - device.x;
        const dy = body.y - device.y;
        const along = dx * fx + dy * fy;
        if (along < 0 || along > FAN.reach) continue;
        const across = Math.abs(-dx * fy + dy * fx);
        if (across > FAN.width / 2) continue;
        const falloff = 1 - along / FAN.reach;
        body.vx += fx * FAN.force * falloff * dt;
        body.vy += fy * FAN.force * falloff * dt;
      }
    } else if (device.device === 'magnet') {
      for (const body of bodies) {
        if (body.static || body.dead || !body.metal) continue;
        const dx = device.x - body.x;
        const dy = device.y - body.y;
        const dist = Math.hypot(dx, dy);
        if (dist >= MAGNET.radius || dist < 1) continue;
        const pull = MAGNET.force * (1 - dist / MAGNET.radius);
        body.vx += (dx / dist) * pull * dt;
        body.vy += (dy / dist) * pull * dt;
      }
    }
  }
}

// ---- the step ---------------------------------------------------------------

/**
 * Advance the world's physics by `dt` seconds. Impacts harder than the
 * threshold are reported in `world.events` for sound, dust and score.
 */
export function stepPhysics(world, dt) {
  const subDt = dt / SUBSTEPS;
  // Quake: the ground itself shakes side to side. Static ground and platform
  // bodies are moved kinematically (position + velocity), so friction drags
  // everything standing on them and throws it off — a symmetric acceleration
  // on the bodies alone would just vibrate them in place.
  if (world.quake > 0) {
    const shake = Math.sin(world.time * 9) * 30;
    const shakeVel = Math.cos(world.time * 9) * 30 * 9;
    for (const body of world.bodies) {
      if (body.static && (body.label === 'ground' || body.label === 'platform')) {
        body.x = body.homeX + shake;
        body.vx = shakeVel;
      }
    }
  } else {
    for (const body of world.bodies) {
      if (body.static && (body.label === 'ground' || body.label === 'platform') && body.x !== body.homeX) {
        body.x = body.homeX;
        body.vx = 0;
      }
    }
  }
  for (let sub = 0; sub < SUBSTEPS; sub += 1) {
    // Forces. Sleep is checked on the velocity left over from the last
    // substep, BEFORE gravity runs: a body that has sat still for half a
    // second freezes, so tall stacks stop creeping. A hard hit wakes it.
    for (const body of world.bodies) {
      if (body.static || body.dead) continue;
      if (body.sleeping) continue;
      const speed = Math.hypot(body.vx, body.vy);
      if (speed < SLEEP_SPEED && Math.abs(body.angVel) < SLEEP_ANGULAR) {
        body.sleepTimer += subDt;
        if (body.sleepTimer > 0.5) {
          body.sleeping = true;
          body.vx = 0;
          body.vy = 0;
          body.angVel = 0;
          continue;
        }
      } else {
        body.sleepTimer = 0;
      }
      body.vy += GRAVITY * subDt;
      if (world.quake > 0) {
        // The shake must beat static friction (μ·g ≈ 1050) or nothing slides.
        body.vx += (Math.sin(world.time * 47 + body.id * 3.1) * 1400) * subDt;
        body.vy += (Math.cos(world.time * 39 + body.id * 2.7) * 500) * subDt;
      }
      body.vx *= 0.999;
      body.vy *= 0.999;
      body.angVel *= 0.995;
      const maxSpeed = 2200;
      if (body.vx > maxSpeed) body.vx = maxSpeed;
      if (body.vx < -maxSpeed) body.vx = -maxSpeed;
      if (body.vy > maxSpeed) body.vy = maxSpeed;
      if (body.vy < -maxSpeed) body.vy = -maxSpeed;
    }
    applyDeviceForces(world, subDt);
    solveMouseJoint(world, subDt);

    // Integrate.
    for (const body of world.bodies) {
      if (body.static || body.dead) continue;
      body.x += body.vx * subDt;
      body.y += body.vy * subDt;
      body.angle += body.angVel * subDt;
    }

    // Links and contact impulses, several passes each; positional correction
    // runs ONCE per substep afterwards — correcting inside the iteration loop
    // pumps energy into stacks and blows them apart.
    const contacts = collectContacts(world);
    for (let iteration = 0; iteration < SOLVER_ITERATIONS; iteration += 1) {
      for (const link of world.links) {
        if (solveLink(link, subDt)) {
          world.events.push({ type: 'snap', x: link.a.x, y: link.a.y, strength: 0.6 });
        }
      }
      for (const contact of contacts) {
        const impulse = solveContact(contact, 60, subDt);
        if (impulse > 26 && world.events.length < 40) {
          world.events.push({
            type: 'impact',
            x: contact.px,
            y: contact.py,
            strength: Math.min(1, impulse / 90),
          });
        }
      }
    }
    for (const contact of contacts) correctPosition(contact);
  }
  // Drop dead bodies and broken links.
  world.bodies = world.bodies.filter((body) => !body.dead);
  world.links = world.links.filter((link) => !link.broken);
}

/** Find every overlapping pair (broadphase by bounding radius, then narrow). */
function collectContacts(world) {
  const contacts = [];
  const bodies = world.bodies;
  for (let i = 0; i < bodies.length; i += 1) {
    const a = bodies[i];
    if (a.dead) continue;
    for (let j = i + 1; j < bodies.length; j += 1) {
      const b = bodies[j];
      if (b.dead) continue;
      if (a.static && b.static) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const reach = boundRadius(a) + boundRadius(b);
      if (dx * dx + dy * dy > reach * reach) continue;
      let found = collidePair(a, b);
      if (found.length === 0) continue;
      // collideCircleBox returns the normal from the box to the circle; flip it
      // when the circle was passed as `a` so the normal always runs a -> b.
      if (a.kind === 'circle' && b.kind === 'box') {
        found = found.map((contact) => ({ ...contact, a, b, nx: -contact.nx, ny: -contact.ny }));
      }
      contacts.push(...found);
    }
  }
  return contacts;
}

/** Radial blast: push bodies away, snap nearby links, report the event. */
export function explode(world, x, y) {
  for (const body of world.bodies) {
    if (body.static || body.dead) continue;
    const dx = body.x - x;
    const dy = body.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > BLAST.radius || dist < 1) continue;
    if (body.sleeping) wakeBody(body);
    const falloff = 1 - dist / BLAST.radius;
    const push = BLAST.impulse * falloff * Math.max(0.4, Math.min(2, 1500 / Math.max(1, body.mass)));
    body.vx += (dx / dist) * push;
    body.vy += (dy / dist) * push - 120 * falloff;
    body.angVel += (Math.random() - 0.5) * 6 * falloff;
    body.sleepTimer = 0;
  }
  for (const link of world.links) {
    const midX = (link.a.x + link.b.x) / 2;
    const midY = (link.a.y + link.b.y) / 2;
    if (Math.hypot(midX - x, midY - y) < BLAST.damageRadius) link.broken = true;
  }
  world.events.push({ type: 'explosion', x, y, strength: 1 });
}

/** The topmost point of a body, used by the tower challenge. */
export function bodyTop(body) {
  if (body.kind === 'circle') return body.y - body.r;
  return body.y - boundRadius(body);
}

/** How far a body has moved from where it was placed. */
export function displacement(body) {
  return Math.hypot(body.x - body.homeX, body.y - body.homeY);
}
