// Everything on screen: the yard, the parts, the toolbar, the HUD, the title
// screen and the result panels. The renderer only reads state — it never
// changes the world — and it also owns the layout the input code hit-tests.

import { FIELD, FONT, PALETTE, PARTS, TOOLS } from './config.js';
import { drawParticles } from './particles.js';
import { CHALLENGES } from './challenges.js';

// ---- layout (logical 1280x720 coordinates) ---------------------------------

export const HUD = { x: 0, y: 0, w: FIELD.width, h: 46 };
export const TOOLBAR = { x: 8, y: 652, w: FIELD.width - 16, h: 60 };
const CELL_GAP = 4;
export const CELL_WIDTH = (TOOLBAR.w - CELL_GAP * (TOOLS.length - 1)) / TOOLS.length;

const HUD_BUTTONS = [
  { id: 'menu', label: '☰ Menu' },
  { id: 'restart', label: '↻ Restart' },
  { id: 'pause', label: '❚❚ Pause' },
  { id: 'sound', label: '♪ Sound' },
  { id: 'quake', label: '⚡ Quake' },
];

/** Rectangle of toolbar cell `index`. */
export function toolCellRect(index) {
  return {
    x: TOOLBAR.x + index * (CELL_WIDTH + CELL_GAP),
    y: TOOLBAR.y,
    w: CELL_WIDTH,
    h: TOOLBAR.h,
  };
}

/** Which tool cell (if any) contains the point. */
export function toolAt(x, y) {
  if (y < TOOLBAR.y || y > TOOLBAR.y + TOOLBAR.h) return null;
  for (let index = 0; index < TOOLS.length; index += 1) {
    const rect = toolCellRect(index);
    if (x >= rect.x && x <= rect.x + rect.w) return TOOLS[index].id;
  }
  return null;
}

/** Rectangle of a HUD button by index (right-aligned row). */
export function hudButtonRect(index) {
  const width = 92;
  const gap = 8;
  const total = HUD_BUTTONS.length * width + (HUD_BUTTONS.length - 1) * gap;
  return {
    x: FIELD.width - 12 - total + index * (width + gap),
    y: 6,
    w: width,
    h: 34,
  };
}

/** Which HUD button (if any) contains the point. */
export function hudButtonAt(x, y, world) {
  for (let index = 0; index < HUD_BUTTONS.length; index += 1) {
    const button = HUD_BUTTONS[index];
    if (button.id === 'quake' && world.mode !== 'collapse') continue;
    if (button.id === 'pause' && world.mode === 'free') continue;
    const rect = hudButtonRect(index);
    if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) return button.id;
  }
  return null;
}

/** Title-screen mode card rectangles, one per challenge. */
export function titleCardRect(index) {
  const cardWidth = 224;
  const cardHeight = 150;
  const gap = 16;
  const total = CHALLENGES.length * cardWidth + (CHALLENGES.length - 1) * gap;
  return {
    x: (FIELD.width - total) / 2 + index * (cardWidth + gap),
    y: 330,
    w: cardWidth,
    h: cardHeight,
  };
}

/** Which title card (if any) contains the point. */
export function titleCardAt(x, y) {
  for (let index = 0; index < CHALLENGES.length; index += 1) {
    const rect = titleCardRect(index);
    if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) {
      return CHALLENGES[index].id;
    }
  }
  return null;
}

/** Result overlay buttons: Retry / Menu, centred in the panel. */
export function overlayButtonAt(x, y) {
  const panel = { x: FIELD.width / 2 - 260, y: 190, w: 520, h: 300 };
  const buttons = [
    { id: 'retry', x: panel.x + 40, y: panel.y + 220, w: 200, h: 48 },
    { id: 'menu', x: panel.x + 280, y: panel.y + 220, w: 200, h: 48 },
  ];
  for (const button of buttons) {
    if (x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h) return button.id;
  }
  return null;
}

/** Letterbox transform from logical field coordinates to canvas pixels. */
export function viewTransform(canvas) {
  const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
  return {
    scale,
    offsetX: (canvas.width - FIELD.width * scale) / 2,
    offsetY: (canvas.height - FIELD.height * scale) / 2,
  };
}

// ---- the renderer -----------------------------------------------------------

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.floor(window.innerWidth * ratio);
    canvas.height = Math.floor(window.innerHeight * ratio);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
  }
  resize();
  window.addEventListener('resize', resize);

  // -- background ------------------------------------------------------------

  function drawSky(time) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(0.55, PALETTE.skyMid);
    gradient.addColorStop(1, PALETTE.skyLow);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);

    // Sun.
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(1120, 90, 42, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255, 217, 77, 0.25)';
    context.beginPath();
    context.arc(1120, 90, 62, 0, Math.PI * 2);
    context.fill();

    // Drifting clouds.
    context.fillStyle = 'rgba(255, 255, 255, 0.9)';
    const clouds = [
      { x: 120, y: 90, s: 1 }, { x: 480, y: 150, s: 0.7 }, { x: 820, y: 70, s: 0.85 },
      { x: 240, y: 210, s: 0.6 }, { x: 1020, y: 190, s: 0.75 },
    ];
    for (const cloud of clouds) {
      const cx = (((cloud.x + time * 6) % (FIELD.width + 240)) - 120);
      const cy = cloud.y;
      const s = cloud.s;
      context.beginPath();
      context.arc(cx, cy, 26 * s, 0, Math.PI * 2);
      context.arc(cx + 28 * s, cy + 6 * s, 20 * s, 0, Math.PI * 2);
      context.arc(cx - 28 * s, cy + 8 * s, 18 * s, 0, Math.PI * 2);
      context.fill();
    }

    // Rolling hills.
    context.fillStyle = PALETTE.hillFar;
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    context.quadraticCurveTo(320, 520, 640, FIELD.groundY);
    context.quadraticCurveTo(960, 540, FIELD.width, FIELD.groundY);
    context.lineTo(FIELD.width, FIELD.groundY + 60);
    context.lineTo(0, FIELD.groundY + 60);
    context.fill();
    context.fillStyle = PALETTE.hillNear;
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    context.quadraticCurveTo(420, 580, 900, FIELD.groundY);
    context.quadraticCurveTo(1120, 590, FIELD.width, FIELD.groundY);
    context.lineTo(FIELD.width, FIELD.groundY + 60);
    context.lineTo(0, FIELD.groundY + 60);
    context.fill();
  }

  function drawGround(world) {
    // Dirt below the grass line.
    context.fillStyle = PALETTE.groundDirt;
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = PALETTE.groundDark;
    for (let x = 20; x < FIELD.width; x += 90) {
      context.fillRect(x, FIELD.groundY + 34, 26, 8);
      context.fillRect(x + 40, FIELD.groundY + 52, 18, 6);
    }
    // Grass strip.
    context.fillStyle = PALETTE.groundTop;
    context.fillRect(0, FIELD.groundY - 4, FIELD.width, 12);
    // Faint build grid above the ground.
    context.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    context.lineWidth = 1;
    context.beginPath();
    for (let x = 40; x < FIELD.width; x += 40) {
      context.moveTo(x, 60);
      context.lineTo(x, FIELD.groundY);
    }
    for (let y = 100; y < FIELD.groundY; y += 40) {
      context.moveTo(0, y);
      context.lineTo(FIELD.width, y);
    }
    context.stroke();
  }

  // -- bodies ----------------------------------------------------------------

  function drawWoodPlank(body) {
    context.save();
    context.translate(body.x, body.y);
    context.rotate(body.angle);
    context.fillStyle = PALETTE.wood;
    roundRect(-body.w / 2, -body.h / 2, body.w, body.h, 4);
    context.fill();
    context.fillStyle = PALETTE.woodLight;
    context.fillRect(-body.w / 2 + 3, -body.h / 2 + 2, body.w - 6, 3);
    context.strokeStyle = PALETTE.woodDark;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(-body.w / 2 + 8, 0);
    context.lineTo(body.w / 2 - 8, 0);
    context.stroke();
    context.fillStyle = PALETTE.woodDark;
    context.beginPath();
    context.arc(-body.w / 2 + 8, 0, 2.5, 0, Math.PI * 2);
    context.arc(body.w / 2 - 8, 0, 2.5, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawSteelBeam(body) {
    context.save();
    context.translate(body.x, body.y);
    context.rotate(body.angle);
    const gradient = context.createLinearGradient(0, -body.h / 2, 0, body.h / 2);
    gradient.addColorStop(0, PALETTE.steelLight);
    gradient.addColorStop(0.5, PALETTE.steel);
    gradient.addColorStop(1, PALETTE.steelDark);
    context.fillStyle = gradient;
    roundRect(-body.w / 2, -body.h / 2, body.w, body.h, 3);
    context.fill();
    context.fillStyle = PALETTE.steelDark;
    for (const offset of [-body.w / 2 + 12, 0, body.w / 2 - 12]) {
      context.beginPath();
      context.arc(offset, 0, 2.5, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawBall(body) {
    const gradient = context.createRadialGradient(
      body.x - body.r * 0.35, body.y - body.r * 0.4, body.r * 0.1,
      body.x, body.y, body.r,
    );
    const base = body.color || PALETTE.rubber;
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.25, base);
    gradient.addColorStop(1, shade(base, -40));
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(body.x, body.y, body.r, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(body.x, body.y, body.r - 1, 0, Math.PI * 2);
    context.stroke();
    // Seam that shows the spin.
    context.save();
    context.translate(body.x, body.y);
    context.rotate(body.angle);
    context.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(-body.r + 3, 0);
    context.lineTo(body.r - 3, 0);
    context.stroke();
    context.restore();
  }

  function drawWheel(body) {
    context.fillStyle = PALETTE.wheel;
    context.beginPath();
    context.arc(body.x, body.y, body.r, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#4a545f';
    context.beginPath();
    context.arc(body.x, body.y, body.r - 6, 0, Math.PI * 2);
    context.fill();
    context.save();
    context.translate(body.x, body.y);
    context.rotate(body.angle);
    context.strokeStyle = '#c3cedb';
    context.lineWidth = 4;
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(Math.cos(a) * (body.r - 7), Math.sin(a) * (body.r - 7));
      context.stroke();
    }
    context.restore();
    context.fillStyle = PALETTE.steelLight;
    context.beginPath();
    context.arc(body.x, body.y, 6, 0, Math.PI * 2);
    context.fill();
  }

  function drawBomb(body) {
    context.fillStyle = PALETTE.bomb;
    context.beginPath();
    context.arc(body.x, body.y, body.r, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255, 255, 255, 0.25)';
    context.beginPath();
    context.arc(body.x - 4, body.y - 5, 4, 0, Math.PI * 2);
    context.fill();
    // Sparking fuse.
    const spark = 0.6 + 0.4 * Math.sin(body.fuse * 40);
    context.strokeStyle = '#8a5a33';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(body.x, body.y - body.r);
    context.quadraticCurveTo(body.x + 6, body.y - body.r - 8, body.x + 10, body.y - body.r - 6);
    context.stroke();
    context.fillStyle = `rgba(255, 200, 60, ${spark})`;
    context.beginPath();
    context.arc(body.x + 10, body.y - body.r - 6, 3.5, 0, Math.PI * 2);
    context.fill();
  }

  function drawFan(body, spin) {
    context.save();
    context.translate(body.x, body.y);
    context.rotate(body.angle);
    context.fillStyle = '#3a4152';
    roundRect(-32, -32, 64, 64, 10);
    context.fill();
    context.fillStyle = '#565f73';
    context.beginPath();
    context.arc(0, 0, 24, 0, Math.PI * 2);
    context.fill();
    context.save();
    context.rotate(spin);
    context.fillStyle = '#dfe6ef';
    for (let i = 0; i < 3; i += 1) {
      context.rotate((Math.PI * 2) / 3);
      context.beginPath();
      context.ellipse(12, 0, 13, 7, 0, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
    context.fillStyle = '#20242e';
    context.beginPath();
    context.arc(0, 0, 6, 0, Math.PI * 2);
    context.fill();
    // Aim arrow.
    context.fillStyle = PALETTE.blue;
    context.beginPath();
    context.moveTo(38, -6);
    context.lineTo(52, 0);
    context.lineTo(38, 6);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawMagnet(body) {
    context.save();
    context.translate(body.x, body.y);
    context.rotate(body.angle);
    context.fillStyle = '#c0392b';
    roundRect(-27, -27, 54, 54, 10);
    context.fill();
    context.fillStyle = '#e8ecf1';
    context.fillRect(-27, -27, 54, 12);
    context.fillRect(-27, 15, 54, 12);
    context.fillStyle = '#20242e';
    context.font = 'bold 26px ' + FONT;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('N', 0, 2);
    context.restore();
  }

  function drawTrampoline(body) {
    context.save();
    context.translate(body.x, body.y);
    context.rotate(body.angle);
    context.fillStyle = '#2b6cb0';
    roundRect(-body.w / 2, -body.h / 2, body.w, body.h, 6);
    context.fill();
    context.fillStyle = '#63b3ed';
    context.fillRect(-body.w / 2 + 6, -body.h / 2 + 2, body.w - 12, 4);
    context.fillStyle = '#1a365d';
    context.fillRect(-body.w / 2, body.h / 2 - 2, 8, 10);
    context.fillRect(body.w / 2 - 8, body.h / 2 - 2, 8, 10);
    context.restore();
  }

  function drawTargetBlock(body) {
    context.save();
    context.translate(body.x, body.y);
    context.rotate(body.angle);
    const gradient = context.createLinearGradient(0, -body.h / 2, 0, body.h / 2);
    gradient.addColorStop(0, '#f08078');
    gradient.addColorStop(1, '#c0392b');
    context.fillStyle = gradient;
    roundRect(-body.w / 2, -body.h / 2, body.w, body.h, 4);
    context.fill();
    context.strokeStyle = 'rgba(0, 0, 0, 0.3)';
    context.lineWidth = 2;
    roundRect(-body.w / 2, -body.h / 2, body.w, body.h, 4);
    context.stroke();
    context.fillStyle = 'rgba(255, 255, 255, 0.85)';
    context.font = 'bold 15px ' + FONT;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('✖', 0, 1);
    context.restore();
  }

  function drawBody(world, body) {
    if (body.label === 'ground' || body.label === 'wall' || body.label === 'platform') return;
    if (body.material === 'target') {
      if (body.kind === 'circle') drawBall(body);
      else drawTargetBlock(body);
      return;
    }
    if (body.device === 'fan') { drawFan(body, world.fanSpin); return; }
    if (body.device === 'magnet') { drawMagnet(body); return; }
    if (body.device === 'trampoline') { drawTrampoline(body); return; }
    if (body.material === 'wood') { drawWoodPlank(body); return; }
    if (body.material === 'steel') { drawSteelBeam(body); return; }
    if (body.material === 'bomb') {
      if (body.label === 'bomb') drawBomb(body);
      else drawBall(body);
      return;
    }
    if (body.material === 'wheel') { drawWheel(body); return; }
    drawBall(body);
  }

  function drawLinks(world) {
    for (const link of world.links) {
      const a = worldPointOf(world, link.a, link.ax, link.ay);
      const b = worldPointOf(world, link.b, link.bx, link.by);
      if (link.type === 'rope') {
        const sag = Math.min(26, Math.hypot(b.x - a.x, b.y - a.y) * 0.18);
        context.strokeStyle = '#7a5a2e';
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.quadraticCurveTo((a.x + b.x) / 2, Math.max(a.y, b.y) + sag, b.x, b.y);
        context.stroke();
      } else {
        context.strokeStyle = '#d7dee8';
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.lineTo(b.x, b.y);
        context.stroke();
        context.fillStyle = '#39415a';
        context.beginPath();
        context.arc(a.x, a.y, 4, 0, Math.PI * 2);
        context.arc(b.x, b.y, 4, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  // -- challenge markers -------------------------------------------------------

  function drawChallengeMarkers(world) {
    if (world.mode === 'tower') {
      context.strokeStyle = PALETTE.red;
      context.lineWidth = 3;
      context.setLineDash([12, 8]);
      context.beginPath();
      context.moveTo(60, 170);
      context.lineTo(FIELD.width - 60, 170);
      context.stroke();
      context.setLineDash([]);
      context.fillStyle = PALETTE.red;
      context.font = 'bold 18px ' + FONT;
      context.textAlign = 'left';
      context.textBaseline = 'bottom';
      context.fillText('▲ REACH THIS LINE', 70, 164);
    }
    if (world.mode === 'bridge') {
      context.fillStyle = 'rgba(88, 196, 114, 0.25)';
      context.fillRect(900, FIELD.groundY - 120, 330, 120);
      context.strokeStyle = PALETTE.green;
      context.lineWidth = 3;
      context.setLineDash([10, 6]);
      context.strokeRect(900, FIELD.groundY - 120, 330, 120);
      context.setLineDash([]);
      context.fillStyle = PALETTE.green;
      context.font = 'bold 18px ' + FONT;
      context.textAlign = 'center';
      context.textBaseline = 'bottom';
      context.fillText('★ DELIVERY ZONE ★', 1065, FIELD.groundY - 126);
      // The gap itself.
      context.fillStyle = '#2b4a6b';
      context.fillRect(620, FIELD.groundY, 270, 60);
      context.fillStyle = 'rgba(255, 255, 255, 0.5)';
      context.font = 'bold 15px ' + FONT;
      context.textAlign = 'center';
      context.fillText('~ the gap ~', 755, FIELD.groundY + 34);
    }
    if (world.mode === 'demolition') {
      context.fillStyle = 'rgba(229, 83, 75, 0.9)';
      context.font = 'bold 17px ' + FONT;
      context.textAlign = 'center';
      context.textBaseline = 'bottom';
      context.fillText('TARGET — knock it down!', 950, FIELD.groundY - 260);
    }
    if (world.mode === 'collapse') {
      context.fillStyle = 'rgba(255, 255, 255, 0.85)';
      context.font = 'bold 16px ' + FONT;
      context.textAlign = 'center';
      context.fillText(world.quakeDone ? 'Quake done — see the damage!' : 'Build on the platform, then press ⚡ QUAKE', 640, 76);
    }
  }

  // -- ghost preview -----------------------------------------------------------

  function drawGhost(state) {
    const ghost = state.ghost;
    if (!ghost || !ghost.visible) return;
    const { toolId, x, y, angle, ok } = ghost;
    context.save();
    context.globalAlpha = 0.75;
    if (toolId === 'rope' || toolId === 'bolt') {
      if (state.linkStart) {
        context.strokeStyle = ok ? PALETTE.green : PALETTE.red;
        context.lineWidth = 3;
        context.setLineDash([8, 6]);
        context.beginPath();
        context.moveTo(state.linkStart.x, state.linkStart.y);
        context.lineTo(x, y);
        context.stroke();
        context.setLineDash([]);
      }
      context.fillStyle = ok ? PALETTE.green : PALETTE.red;
      context.beginPath();
      context.arc(x, y, 8, 0, Math.PI * 2);
      context.fill();
      context.restore();
      return;
    }
    if (toolId === 'cannon') {
      context.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      context.lineWidth = 2;
      context.setLineDash([6, 6]);
      context.beginPath();
      context.moveTo(60, 600);
      context.lineTo(x, y);
      context.stroke();
      context.setLineDash([]);
      context.fillStyle = '#2b2f38';
      context.beginPath();
      context.arc(x, y, 17, 0, Math.PI * 2);
      context.fill();
      context.restore();
      return;
    }
    const spec = PARTS[toolId];
    if (!spec) { context.restore(); return; }
    context.translate(x, y);
    context.rotate(angle);
    context.fillStyle = ok ? PALETTE.ghostOk : PALETTE.ghostBad;
    if (spec.kind === 'circle') {
      context.beginPath();
      context.arc(0, 0, spec.r, 0, Math.PI * 2);
      context.fill();
    } else {
      roundRect(-spec.w / 2, -spec.h / 2, spec.w, spec.h, 4);
      context.fill();
    }
    context.restore();
  }

  // -- HUD and toolbar -----------------------------------------------------------

  function drawHud(state) {
    const world = state.world;
    context.fillStyle = 'rgba(32, 36, 46, 0.92)';
    context.fillRect(HUD.x, HUD.y, HUD.w, HUD.h);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, HUD.h - 1, FIELD.width, 1);

    // Row 1: logo, mode name, and the right-hand stats.
    context.textBaseline = 'middle';
    context.textAlign = 'left';
    context.fillStyle = PALETTE.gold;
    context.font = 'bold 19px ' + FONT;
    context.fillText('TUMBLEWORKS', 14, 16);
    context.fillStyle = PALETTE.text;
    context.font = '15px ' + FONT;
    const challenge = world.challenge;
    context.fillText(challenge ? challenge.name : 'Free Build', 205, 16);

    const stats = [
      `★ ${world.score}`,
      `▣ ${world.bodies.filter((b) => !b.static).length} parts`,
      `${state.fps} FPS`,
    ];
    // Demolition has no build budget — showing "$0" there reads like the
    // player is broke, so the money stat only appears when a budget exists.
    if (world.budget > 0) stats.unshift(`💰 $${world.budget - world.spent}`);
    if (world.mode === 'demolition') stats.push(`💣 ${world.cannonballs} balls`);
    context.textAlign = 'right';
    context.fillStyle = PALETTE.text;
    context.font = '15px ' + FONT;
    let rightX = FIELD.width - 12 - (HUD_BUTTONS.length * 92 + (HUD_BUTTONS.length - 1) * 8) - 16;
    for (const stat of stats) {
      context.fillText(stat, rightX, 16);
      rightX -= context.measureText(stat).width + 22;
    }

    // Row 2: the objective, truncated to the space left of the buttons.
    context.textAlign = 'left';
    context.fillStyle = PALETTE.muted;
    context.font = '12px ' + FONT;
    const maxObjective = FIELD.width - 12 - (HUD_BUTTONS.length * 92 + (HUD_BUTTONS.length - 1) * 8) - 28;
    let objective = challenge ? challenge.objective : '';
    while (objective.length > 4 && context.measureText(objective).width > maxObjective) {
      objective = objective.slice(0, -1);
    }
    if (objective.length < (challenge ? challenge.objective.length : 0)) objective += '…';
    context.fillText(objective, 14, 37);

    // Buttons.
    for (let index = 0; index < HUD_BUTTONS.length; index += 1) {
      const button = HUD_BUTTONS[index];
      if (button.id === 'quake' && world.mode !== 'collapse') continue;
      if (button.id === 'pause' && world.mode === 'free') continue;
      const rect = hudButtonRect(index);
      const label = button.id === 'pause' ? (state.paused ? '▶ Play' : '❚❚ Pause')
        : button.id === 'sound' ? (state.audioMuted ? '♪ Muted' : '♪ Sound')
        : button.label;
      context.fillStyle = button.id === 'quake' && !world.quakeDone ? PALETTE.gold : '#2c3242';
      roundRect(rect.x, rect.y, rect.w, rect.h, 7);
      context.fill();
      context.strokeStyle = PALETTE.panelEdge;
      context.lineWidth = 1;
      roundRect(rect.x, rect.y, rect.w, rect.h, 7);
      context.stroke();
      context.fillStyle = button.id === 'quake' && !world.quakeDone ? '#20242e' : PALETTE.text;
      context.font = '13px ' + FONT;
      context.textAlign = 'center';
      context.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
    }
  }

  function drawToolIcon(tool, cx, cy) {
    context.save();
    context.translate(cx, cy);
    if (tool.id === 'plank' || tool.id === 'beam') {
      context.rotate(-0.35);
      context.fillStyle = tool.id === 'plank' ? PALETTE.wood : PALETTE.steel;
      roundRect(-22, -5, 44, 10, 3);
      context.fill();
    } else if (tool.id === 'ball') {
      context.fillStyle = PALETTE.rubber;
      context.beginPath();
      context.arc(0, 0, 11, 0, Math.PI * 2);
      context.fill();
    } else if (tool.id === 'wheel') {
      context.fillStyle = PALETTE.wheel;
      context.beginPath();
      context.arc(0, 0, 12, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.steelLight;
      context.beginPath();
      context.arc(0, 0, 4, 0, Math.PI * 2);
      context.fill();
    } else if (tool.id === 'rope') {
      context.strokeStyle = '#d9b06a';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(-16, -8);
      context.quadraticCurveTo(0, 14, 16, -8);
      context.stroke();
    } else if (tool.id === 'bolt') {
      context.fillStyle = '#d7dee8';
      context.beginPath();
      context.arc(-8, 0, 5, 0, Math.PI * 2);
      context.arc(8, 0, 5, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#d7dee8';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(-8, 0);
      context.lineTo(8, 0);
      context.stroke();
    } else if (tool.id === 'bomb') {
      context.fillStyle = PALETTE.bomb;
      context.beginPath();
      context.arc(0, 2, 10, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ffd94d';
      context.beginPath();
      context.arc(6, -10, 3, 0, Math.PI * 2);
      context.fill();
    } else if (tool.id === 'fan') {
      context.fillStyle = '#565f73';
      context.beginPath();
      context.arc(0, 0, 12, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#dfe6ef';
      for (let i = 0; i < 3; i += 1) {
        context.save();
        context.rotate((i / 3) * Math.PI * 2);
        context.beginPath();
        context.ellipse(7, 0, 7, 3.5, 0, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }
    } else if (tool.id === 'magnet') {
      context.fillStyle = '#c0392b';
      roundRect(-11, -11, 22, 22, 5);
      context.fill();
      context.fillStyle = '#fff';
      context.font = 'bold 14px ' + FONT;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText('N', 0, 1);
    } else if (tool.id === 'tramp') {
      context.fillStyle = '#2b6cb0';
      roundRect(-20, -4, 40, 8, 4);
      context.fill();
      context.fillStyle = '#63b3ed';
      context.fillRect(-20, -4, 40, 3);
    } else if (tool.id === 'cannon') {
      context.fillStyle = '#39415a';
      context.beginPath();
      context.arc(-4, 4, 11, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#2b2f38';
      context.beginPath();
      context.arc(10, -4, 7, 0, Math.PI * 2);
      context.fill();
    } else if (tool.id === 'grab') {
      context.strokeStyle = '#fff';
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(0, -12);
      context.lineTo(0, 12);
      context.moveTo(-8, -4);
      context.lineTo(0, -12);
      context.lineTo(8, -4);
      context.stroke();
    } else if (tool.id === 'erase') {
      context.strokeStyle = '#ff8f8a';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(-10, -10);
      context.lineTo(10, 10);
      context.moveTo(10, -10);
      context.lineTo(-10, 10);
      context.stroke();
    }
    context.restore();
  }

  function drawToolbar(state) {
    const world = state.world;
    context.fillStyle = 'rgba(32, 36, 46, 0.94)';
    roundRect(TOOLBAR.x, TOOLBAR.y, TOOLBAR.w, TOOLBAR.h, 10);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    roundRect(TOOLBAR.x, TOOLBAR.y, TOOLBAR.w, TOOLBAR.h, 10);
    context.stroke();
    for (let index = 0; index < TOOLS.length; index += 1) {
      const tool = TOOLS[index];
      const rect = toolCellRect(index);
      const selected = state.tool === tool.id;
      const affordable = tool.cost === 0 || world.budget - world.spent >= tool.cost;
      context.fillStyle = selected ? 'rgba(79, 195, 247, 0.35)' : 'rgba(255, 255, 255, 0.05)';
      roundRect(rect.x + 1, rect.y + 2, rect.w - 2, rect.h - 4, 8);
      context.fill();
      if (selected) {
        context.strokeStyle = PALETTE.blue;
        context.lineWidth = 2;
        roundRect(rect.x + 1, rect.y + 2, rect.w - 2, rect.h - 4, 8);
        context.stroke();
      }
      context.globalAlpha = affordable ? 1 : 0.4;
      drawToolIcon(tool, rect.x + rect.w / 2, rect.y + 20);
      context.fillStyle = PALETTE.text;
      context.font = 'bold 11px ' + FONT;
      context.textAlign = 'center';
      context.textBaseline = 'alphabetic';
      context.fillText(tool.name, rect.x + rect.w / 2, rect.y + 42);
      context.fillStyle = tool.cost === 0 ? PALETTE.muted : PALETTE.gold;
      context.font = '10px ' + FONT;
      context.fillText(tool.cost === 0 ? tool.blurb : `$${tool.cost}`, rect.x + rect.w / 2, rect.y + 55);
      context.globalAlpha = 1;
    }
  }

  // -- screens -----------------------------------------------------------------

  function drawTitle(state) {
    context.fillStyle = 'rgba(16, 20, 30, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.textAlign = 'center';
    context.fillStyle = '#fff';
    context.font = 'bold 84px ' + FONT;
    context.shadowColor = 'rgba(0, 0, 0, 0.45)';
    context.shadowBlur = 18;
    context.fillText('TUMBLEWORKS', FIELD.width / 2, 150);
    context.shadowBlur = 0;
    context.fillStyle = PALETTE.gold;
    context.font = 'bold 26px ' + FONT;
    context.fillText('A physics sandbox — build it, break it, launch it', FIELD.width / 2, 196);
    context.fillStyle = 'rgba(255, 255, 255, 0.9)';
    context.font = '16px ' + FONT;
    context.fillText('Planks, steel, wheels, ropes, bombs, fans and magnets. Five ways to play.', FIELD.width / 2, 228);
    context.fillStyle = PALETTE.muted;
    context.font = '14px ' + FONT;
    context.fillText('Click a mode card to start — or press 1–5', FIELD.width / 2, 254);

    for (let index = 0; index < CHALLENGES.length; index += 1) {
      const challenge = CHALLENGES[index];
      const rect = titleCardRect(index);
      const hovered = state.titleHover === challenge.id;
      context.fillStyle = hovered ? 'rgba(79, 195, 247, 0.28)' : 'rgba(32, 36, 46, 0.92)';
      roundRect(rect.x, rect.y, rect.w, rect.h, 12);
      context.fill();
      context.strokeStyle = hovered ? PALETTE.blue : PALETTE.panelEdge;
      context.lineWidth = hovered ? 2.5 : 1.5;
      roundRect(rect.x, rect.y, rect.w, rect.h, 12);
      context.stroke();
      context.fillStyle = PALETTE.gold;
      context.font = 'bold 22px ' + FONT;
      context.fillText(challenge.name, rect.x + rect.w / 2, rect.y + 38);
      context.fillStyle = PALETTE.text;
      context.font = '14px ' + FONT;
      wrapText(challenge.tagline, rect.x + 14, rect.y + 66, rect.w - 28, 18);
      context.fillStyle = PALETTE.muted;
      context.font = '12px ' + FONT;
      wrapText(challenge.objective, rect.x + 14, rect.y + 96, rect.w - 28, 16);
    }

    context.fillStyle = 'rgba(255, 255, 255, 0.75)';
    context.font = '14px ' + FONT;
    context.fillText('Mouse: place & drag  •  R / wheel: rotate  •  Space: pause  •  C: clear  •  Esc: menu', FIELD.width / 2, 520);
    if (state.best > 0) {
      context.fillStyle = PALETTE.gold;
      context.font = 'bold 16px ' + FONT;
      context.fillText(`Best score so far: ${state.best}`, FIELD.width / 2, 548);
    }
  }

  function drawPaused() {
    context.fillStyle = 'rgba(16, 20, 30, 0.6)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.textAlign = 'center';
    context.fillStyle = '#fff';
    context.font = 'bold 56px ' + FONT;
    context.fillText('PAUSED', FIELD.width / 2, 330);
    context.fillStyle = PALETTE.muted;
    context.font = '18px ' + FONT;
    context.fillText('Press Space or click ▶ Play to continue', FIELD.width / 2, 372);
  }

  function drawResult(state) {
    const world = state.world;
    const won = world.status === 'won';
    const panel = { x: FIELD.width / 2 - 260, y: 190, w: 520, h: 300 };
    context.fillStyle = 'rgba(16, 20, 30, 0.65)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = '#262b38';
    roundRect(panel.x, panel.y, panel.w, panel.h, 16);
    context.fill();
    context.strokeStyle = won ? PALETTE.gold : PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(panel.x, panel.y, panel.w, panel.h, 16);
    context.stroke();
    context.textAlign = 'center';
    context.fillStyle = won ? PALETTE.gold : PALETTE.red;
    context.font = 'bold 40px ' + FONT;
    context.fillText(won ? 'CHALLENGE COMPLETE!' : 'NOT QUITE…', FIELD.width / 2, panel.y + 62);
    // Stars.
    context.font = '44px ' + FONT;
    for (let i = 0; i < 3; i += 1) {
      const starX = FIELD.width / 2 + (i - 1) * 64;
      context.fillStyle = i < world.stars ? PALETTE.gold : 'rgba(255, 255, 255, 0.18)';
      context.fillText('★', starX, panel.y + 128);
    }
    context.fillStyle = PALETTE.text;
    context.font = '17px ' + FONT;
    wrapText(world.statusMessage, panel.x + 30, panel.y + 160, panel.w - 60, 22);
    context.fillStyle = PALETTE.muted;
    context.font = '15px ' + FONT;
    // Modes without a build budget (Demolition) show just the score — there
    // is no "Spent $0 of $0" to report.
    const scoreLine = world.budget > 0
      ? `Score: ${world.score}   •   Spent: $${world.spent} of $${world.budget}`
      : `Score: ${world.score}`;
    context.fillText(scoreLine, FIELD.width / 2, panel.y + 200);
    // Buttons.
    const buttons = [
      { id: 'retry', label: '↻ Play Again', x: panel.x + 40 },
      { id: 'menu', label: '☰ Choose Mode', x: panel.x + 280 },
    ];
    for (const button of buttons) {
      context.fillStyle = '#2c3242';
      roundRect(button.x, panel.y + 220, 200, 48, 10);
      context.fill();
      context.strokeStyle = PALETTE.panelEdge;
      context.lineWidth = 1;
      roundRect(button.x, panel.y + 220, 200, 48, 10);
      context.stroke();
      context.fillStyle = PALETTE.text;
      context.font = 'bold 16px ' + FONT;
      context.fillText(button.label, button.x + 100, panel.y + 250);
    }
  }

  function drawToast(state) {
    if (!state.toast || state.toast.until < state.world.time) return;
    context.font = 'bold 17px ' + FONT;
    const width = context.measureText(state.toast.text).width + 36;
    context.fillStyle = 'rgba(32, 36, 46, 0.92)';
    roundRect((FIELD.width - width) / 2, 58, width, 38, 10);
    context.fill();
    context.fillStyle = PALETTE.text;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(state.toast.text, FIELD.width / 2, 78);
    context.textBaseline = 'alphabetic';
  }

  // -- helpers -------------------------------------------------------------------

  function roundRect(x, y, w, h, radius) {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + w, y, x + w, y + h, radius);
    context.arcTo(x + w, y + h, x, y + h, radius);
    context.arcTo(x, y + h, x, y, radius);
    context.arcTo(x, y, x + w, y, radius);
    context.closePath();
  }

  function wrapText(text, x, y, maxWidth, lineHeight) {
    const words = text.split(' ');
    let line = '';
    let lineY = y;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (context.measureText(test).width > maxWidth && line) {
        context.fillText(line, x + maxWidth / 2, lineY);
        line = word;
        lineY += lineHeight;
      } else {
        line = test;
      }
    }
    if (line) context.fillText(line, x + maxWidth / 2, lineY);
  }

  /** Darken a #rrggbb colour by `amount` (negative) or lighten (positive). */
  function shade(hex, amount) {
    const value = parseInt(hex.slice(1), 16);
    const r = Math.max(0, Math.min(255, (value >> 16) + amount));
    const g = Math.max(0, Math.min(255, ((value >> 8) & 0xff) + amount));
    const b = Math.max(0, Math.min(255, (value & 0xff) + amount));
    return `rgb(${r}, ${g}, ${b})`;
  }

  function worldPointOf(world, body, lx, ly) {
    const cos = Math.cos(body.angle);
    const sin = Math.sin(body.angle);
    return { x: body.x + lx * cos - ly * sin, y: body.y + lx * sin + ly * cos };
  }

  // -- the frame -------------------------------------------------------------------

  function draw(state) {
    const world = state.world;
    const transform = viewTransform(canvas);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#10141e';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(transform.scale, 0, 0, transform.scale, transform.offsetX, transform.offsetY);

    const quakeShake = world.quake > 0 ? (Math.random() - 0.5) * 10 : 0;
    context.save();
    context.translate(quakeShake, quakeShake * 0.6);
    drawSky(world.time);
    drawGround(world);
    drawChallengeMarkers(world);
    drawLinks(world);
    for (const body of world.bodies) drawBody(world, body);
    drawParticles(context, world.particles);
    context.restore();

    drawGhost(state);
    if (state.screen !== 'title') {
      drawHud(state);
      drawToolbar(state);
      drawToast(state);
    }
    if (state.screen === 'title') drawTitle(state);
    if (state.paused && state.screen === 'play') drawPaused();
    if ((world.status === 'won' || world.status === 'failed') && state.screen === 'play') drawResult(state);
  }

  return { draw, resize };
}
