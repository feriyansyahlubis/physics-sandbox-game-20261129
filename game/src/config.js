// TUMBLEWORKS — every tuning number, colour and tool definition in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 660 };

/** Fixed simulation step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** Gravity, in pixels per second squared. */
export const GRAVITY = 1500;

/** How many solver passes run per substep; more passes = stiffer stacks. */
export const SOLVER_ITERATIONS = 20;

/** Substeps per fixed step. */
export const SUBSTEPS = 2;

/** Largest body count the world allows at once (keeps the solver fast). */
export const MAX_BODIES = 220;

/** A body slower than this, for this long, is put to sleep by the damping below. */
export const SLEEP_SPEED = 6;
export const SLEEP_ANGULAR = 0.08;

/** Toolbar tools, in the order they appear. `key` is the keyboard shortcut. */
export const TOOLS = [
  { id: 'plank', name: 'Plank', cost: 10, key: '1', blurb: 'Wood beam' },
  { id: 'beam', name: 'Steel Beam', cost: 25, key: '2', blurb: 'Heavy, strong' },
  { id: 'ball', name: 'Ball', cost: 15, key: '3', blurb: 'Bouncy rubber' },
  { id: 'wheel', name: 'Wheel', cost: 20, key: '4', blurb: 'Rolls freely' },
  { id: 'rope', name: 'Rope', cost: 5, key: '5', blurb: 'Tie two parts' },
  { id: 'bolt', name: 'Bolt', cost: 5, key: '6', blurb: 'Weld two parts' },
  { id: 'bomb', name: 'Bomb', cost: 30, key: '7', blurb: 'Boom in 1.5s' },
  { id: 'fan', name: 'Fan', cost: 40, key: '8', blurb: 'Blows wind' },
  { id: 'magnet', name: 'Magnet', cost: 40, key: '9', blurb: 'Pulls metal' },
  { id: 'tramp', name: 'Trampoline', cost: 35, key: '0', blurb: 'Super bounce' },
  { id: 'cannon', name: 'Cannon', cost: 20, key: 'q', blurb: 'Fire a ball' },
  { id: 'grab', name: 'Grab', cost: 0, key: 'g', blurb: 'Drag parts' },
  { id: 'erase', name: 'Erase', cost: 0, key: 'e', blurb: 'Remove part' },
];

/** Size and material of every spawnable part, keyed by tool id. */
export const PARTS = {
  plank: { kind: 'box', w: 132, h: 16, material: 'wood', density: 1.0, restitution: 0.05, friction: 0.7 },
  beam: { kind: 'box', w: 148, h: 13, material: 'steel', density: 2.6, restitution: 0.05, friction: 0.45 },
  ball: { kind: 'circle', r: 19, material: 'rubber', density: 1.1, restitution: 0.72, friction: 0.5 },
  wheel: { kind: 'circle', r: 27, material: 'wheel', density: 1.4, restitution: 0.25, friction: 0.12 },
  bomb: { kind: 'circle', r: 15, material: 'bomb', density: 1.2, restitution: 0.3, friction: 0.5 },
  fan: { kind: 'box', w: 64, h: 64, material: 'device', density: 0, restitution: 0.1, friction: 0.5, device: 'fan' },
  magnet: { kind: 'box', w: 54, h: 54, material: 'device', density: 0, restitution: 0.1, friction: 0.5, device: 'magnet' },
  tramp: { kind: 'box', w: 118, h: 14, material: 'trampoline', density: 0, restitution: 1.32, friction: 0.4, device: 'trampoline' },
};

/** Rope and bolt link behaviour. */
export const LINK = {
  ropeBreak: 9000,
  boltBreak: 26000,
  ropeSlack: 6,
};

/** Explosion tuning. */
export const BLAST = { radius: 190, impulse: 950, damageRadius: 150 };

/** Fan wind: force applied to bodies inside the fan's reach, along its aim. */
export const FAN = { reach: 260, force: 620, width: 130 };

/** Magnet pull: force on metal bodies inside the radius, stronger up close. */
export const MAGNET = { radius: 240, force: 1500 };

/** Challenge budgets, in dollars. */
export const BUDGETS = { free: 5000, tower: 400, bridge: 350, demolition: 0, collapse: 300 };

export const PALETTE = {
  skyTop: '#3d7ab8',
  skyMid: '#8ec6e8',
  skyLow: '#f6d9a0',
  sun: '#ffd94d',
  cloud: '#ffffff',
  hillFar: '#7fae7a',
  hillNear: '#5d9159',
  groundTop: '#69a84f',
  groundDirt: '#8a5a33',
  groundDark: '#6e4525',
  panel: '#20242e',
  panelEdge: '#3a4152',
  text: '#f2f4f7',
  muted: '#aab2c0',
  gold: '#ffc93c',
  red: '#e5534b',
  green: '#58c472',
  blue: '#4fc3f7',
  wood: '#c98f4e',
  woodDark: '#a06a32',
  woodLight: '#e0aa6a',
  steel: '#9aa7b5',
  steelDark: '#6e7b8a',
  steelLight: '#c3cedb',
  rubber: '#e5534b',
  wheel: '#333a45',
  bomb: '#22262e',
  ghostOk: 'rgba(88, 196, 114, 0.55)',
  ghostBad: 'rgba(229, 83, 75, 0.55)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Best score / stars kept between visits (this browser only). */
export const BEST_KEY = 'tumbleworks.best';
