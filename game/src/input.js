// Keyboard and mouse, read once a frame. Movement is held state; everything else is an
// edge: `takeActions` returns what was pressed since the last call and clears it, so a tap
// never fires twice and a held key never repeats.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SHOOT = 4;
export const ACTION_PASS = 8;
export const ACTION_MUTE = 16;
export const ACTION_RESTART = 32;
export const ACTION_DIFF_PREV = 64;
export const ACTION_DIFF_NEXT = 128;

const MOVE_KEYS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false, sprint: false };
  let queued = 0;
  let mouseX = 0;
  let mouseY = 0;
  let clickQueued = null;
  let shootQueued = null;

  function canvasPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = 1280 / rect.width;
    const scaleY = 720 / rect.height;
    return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY };
  }

  function onKeyDown(event) {
    const move = MOVE_KEYS[event.code];
    if (move) {
      held[move] = true;
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case 'ShiftLeft':
      case 'ShiftRight':
        held.sprint = true;
        break;
      case 'Space':
      case 'Enter':
        queued |= ACTION_CONFIRM;
        event.preventDefault();
        break;
      case 'KeyX':
        queued |= ACTION_PASS;
        break;
      case 'KeyP':
      case 'Escape':
        queued |= ACTION_PAUSE;
        break;
      case 'KeyM':
        queued |= ACTION_MUTE;
        break;
      case 'KeyR':
        queued |= ACTION_RESTART;
        break;
      default:
        break;
    }
    // Number keys pick a difficulty on the title screen (see takeDigit below).
    if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3') {
      digitQueued = Number(event.code.slice(-1));
    }
  }

  let digitQueued = 0;

  function onKeyUp(event) {
    const move = MOVE_KEYS[event.code];
    if (move) held[move] = false;
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') held.sprint = false;
  }

  function onMouseMove(event) {
    const point = canvasPoint(event.clientX, event.clientY);
    mouseX = point.x;
    mouseY = point.y;
  }

  function onMouseDown(event) {
    const point = canvasPoint(event.clientX, event.clientY);
    mouseX = point.x;
    mouseY = point.y;
    if (event.button === 0) clickQueued = point;
    if (event.button === 2) shootQueued = point;
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('contextmenu', onContextMenu);

  return {
    /** Normalised movement direction from the held keys, { x, y } in [-1, 1]. */
    direction() {
      const x = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
    },
    sprint() {
      return held.sprint;
    },
    mouse() {
      return { x: mouseX, y: mouseY };
    },
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
    /** A left click since the last call, in logical pitch coordinates, or null. */
    takeClick() {
      const click = clickQueued;
      clickQueued = null;
      return click;
    },
    /** A right click since the last call, in logical pitch coordinates, or null. */
    takeShootClick() {
      const click = shootQueued;
      shootQueued = null;
      return click;
    },
    /** A difficulty digit (1, 2 or 3) pressed since the last call, or 0. */
    takeDigit() {
      const digit = digitQueued;
      digitQueued = 0;
      return digit;
    },
    /** Space held down: used to charge nothing, only to confirm; kept for the loop. */
    confirmHeld: false,
  };
}
