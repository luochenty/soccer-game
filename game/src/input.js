// Pocket Pitch Clash — one input state fed by keyboard (WASD/arrows, X pass, Space shoot,
// Shift sprint, C switch), mouse and touch (virtual joystick plus PASS / SHOOT / SPRINT pads).

import { clamp } from './random.js';

export const TOUCH_LAYOUT = {
  joystick: { x: 112, y: 646, radius: 44 },
  pass: { x: 1006, y: 648, radius: 33, label: 'PASS' },
  shoot: { x: 1148, y: 598, radius: 41, label: 'SHOOT' },
  sprint: { x: 1148, y: 684, radius: 29, label: 'RUN' },
};

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  KeyX: 'pass', KeyJ: 'pass',
  Space: 'shoot', KeyK: 'shoot',
  ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyL: 'sprint',
  KeyC: 'switch', Tab: 'switch',
  Enter: 'confirm',
  KeyP: 'pause', Escape: 'pause',
  KeyM: 'mute',
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const pointer = { x: 0, y: 0, down: false, clicked: false };
  const stick = { active: false, id: null, dx: 0, dy: 0 };
  const pads = { pass: false, shoot: false, sprint: false };
  const padPressed = { pass: false, shoot: false };

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    return { x, y };
  }

  function inside(point, circle) {
    return Math.hypot(point.x - circle.x, point.y - circle.y) <= circle.radius + 10;
  }

  window.addEventListener('keydown', (event) => {
    const action = KEYMAP[event.code];
    if (!action) return;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Tab'].includes(event.code)) event.preventDefault();
    if (!held.has(action)) pressed.add(action);
    held.add(action);
  });
  window.addEventListener('keyup', (event) => {
    const action = KEYMAP[event.code];
    if (action) held.delete(action);
  });
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (event) => {
    const point = toCanvas(event);
    pointer.x = point.x;
    pointer.y = point.y;
    pointer.down = true;
    pointer.clicked = true;
    canvas.setPointerCapture?.(event.pointerId);
    if (inside(point, TOUCH_LAYOUT.joystick)) {
      stick.active = true;
      stick.id = event.pointerId;
      stick.dx = clamp((point.x - TOUCH_LAYOUT.joystick.x) / TOUCH_LAYOUT.joystick.radius, -1, 1);
      stick.dy = clamp((point.y - TOUCH_LAYOUT.joystick.y) / TOUCH_LAYOUT.joystick.radius, -1, 1);
    }
    if (inside(point, TOUCH_LAYOUT.pass)) { pads.pass = true; padPressed.pass = true; }
    if (inside(point, TOUCH_LAYOUT.shoot)) { pads.shoot = true; padPressed.shoot = true; }
    if (inside(point, TOUCH_LAYOUT.sprint)) pads.sprint = true;
  });
  canvas.addEventListener('pointermove', (event) => {
    const point = toCanvas(event);
    pointer.x = point.x;
    pointer.y = point.y;
    if (stick.active && stick.id === event.pointerId) {
      stick.dx = clamp((point.x - TOUCH_LAYOUT.joystick.x) / TOUCH_LAYOUT.joystick.radius, -1, 1);
      stick.dy = clamp((point.y - TOUCH_LAYOUT.joystick.y) / TOUCH_LAYOUT.joystick.radius, -1, 1);
    }
  });
  function releasePointer(event) {
    pointer.down = false;
    if (stick.id === event.pointerId) { stick.active = false; stick.id = null; stick.dx = 0; stick.dy = 0; }
    pads.pass = false;
    pads.shoot = false;
    pads.sprint = false;
  }
  canvas.addEventListener('pointerup', releasePointer);
  canvas.addEventListener('pointercancel', releasePointer);

  return {
    pointer,
    stick,
    snapshot() {
      let moveX = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
      let moveY = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
      if (stick.active) { moveX = stick.dx; moveY = stick.dy; }
      const length = Math.hypot(moveX, moveY);
      if (length > 1) { moveX /= length; moveY /= length; }
      const state = {
        moveX,
        moveY,
        passPressed: pressed.has('pass') || padPressed.pass,
        shootHeld: held.has('shoot') || pads.shoot,
        shootPressed: pressed.has('shoot') || padPressed.shoot,
        sprint: held.has('sprint') || pads.sprint,
        switchPressed: pressed.has('switch'),
        confirmPressed: pressed.has('confirm') || pressed.has('shoot') || padPressed.shoot,
        pausePressed: pressed.has('pause'),
        mutePressed: pressed.has('mute'),
        leftPressed: pressed.has('left'),
        rightPressed: pressed.has('right'),
        downPressed: pressed.has('down'),
        clicked: pointer.clicked,
        pointerX: pointer.x,
        pointerY: pointer.y,
      };
      pressed.clear();
      padPressed.pass = false;
      padPressed.shoot = false;
      pointer.clicked = false;
      return state;
    },
  };
}

export function idleInput() {
  return {
    moveX: 0, moveY: 0, passPressed: false, shootHeld: false, shootPressed: false,
    sprint: false, switchPressed: false, confirmPressed: false, pausePressed: false,
    mutePressed: false, leftPressed: false, rightPressed: false, downPressed: false,
    clicked: false, pointerX: 0, pointerY: 0,
  };
}
