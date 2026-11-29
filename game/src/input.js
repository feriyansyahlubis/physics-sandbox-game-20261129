// Raw pointer and keyboard state, translated into the game's 1280x720 logical
// coordinates. This module only tracks input; main.js decides what a click
// or a keypress means for the selected tool.

import { FIELD } from './config.js';
import { viewTransform } from './render.js';

/** Attach listeners to the canvas and return the live input state. */
export function createInput(canvas) {
  const input = {
    mouseX: FIELD.width / 2,
    mouseY: FIELD.height / 2,
    mouseDown: false,
    mouseButton: 0,
    /** Clicks since the last `takeClicks()` call: {x, y, button}. */
    clicks: [],
    /** Keys pressed since the last `takeKeys()` call, as `event.key` strings. */
    keys: [],
    /** Keys currently held down. */
    held: new Set(),
    /** Wheel steps since the last `takeWheel()` call (positive = down). */
    wheel: 0,
  };

  /** Convert a client position to logical field coordinates. */
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const transform = viewTransform(canvas);
    const cssScale = rect.width / canvas.width;
    const pixelX = (clientX - rect.left) / cssScale;
    const pixelY = (clientY - rect.top) / cssScale;
    return {
      x: (pixelX - transform.offsetX) / transform.scale,
      y: (pixelY - transform.offsetY) / transform.scale,
    };
  }

  canvas.addEventListener('pointermove', (event) => {
    const point = toLogical(event.clientX, event.clientY);
    input.mouseX = point.x;
    input.mouseY = point.y;
  });

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    const point = toLogical(event.clientX, event.clientY);
    input.mouseX = point.x;
    input.mouseY = point.y;
    input.mouseDown = true;
    input.mouseButton = event.button;
    input.clicks.push({ x: point.x, y: point.y, button: event.button });
    try { canvas.setPointerCapture(event.pointerId); } catch { /* older browsers */ }
  });

  function releasePointer(event) {
    input.mouseDown = false;
    if (event) {
      const point = toLogical(event.clientX, event.clientY);
      input.mouseX = point.x;
      input.mouseY = point.y;
    }
  }

  canvas.addEventListener('pointerup', releasePointer);
  canvas.addEventListener('pointercancel', () => releasePointer(null));
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    input.wheel += event.deltaY > 0 ? 1 : -1;
  }, { passive: false });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    input.keys.push(key);
    input.held.add(key);
    if (key === ' ' || key.startsWith('Arrow')) event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    input.held.delete(key);
  });

  window.addEventListener('blur', () => {
    input.held.clear();
    input.mouseDown = false;
  });

  /** Drain the click queue. */
  input.takeClicks = () => {
    const taken = input.clicks;
    input.clicks = [];
    return taken;
  };

  /** Drain the key queue. */
  input.takeKeys = () => {
    const taken = input.keys;
    input.keys = [];
    return taken;
  };

  /** Drain the wheel queue. */
  input.takeWheel = () => {
    const taken = input.wheel;
    input.wheel = 0;
    return taken;
  };

  return input;
}
