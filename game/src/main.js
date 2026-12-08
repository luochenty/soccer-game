// Pocket Pitch Clash — boot and game loop: fixed-step simulation, event-to-sound wiring,
// menu / pause / match screens, and the ?shot= scenes used for the entry screenshots.

import { MATCH } from './config.js';
import { createInput } from './input.js';
import { END_AGAIN_BUTTON, MENU_PLAY_BUTTON, createRenderer, pointInButton } from './render.js';
import { shotSeed, stageShot } from './shots.js';
import { PHASE_END, createState, drainEvents, startMatch, stepWorld } from './world.js';
import {
  isMuted, playBounce, playCrowdCheer, playCrowdGroan, playGoalHorn, playKick, playPass,
  playPost, playSave, playTackle, playUiClick, playWhistle, setMuted, unlockAudio,
} from './audio.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed')) || shotSeed(shotName);

const state = createState(seed);
const renderer = createRenderer(canvas);
const input = createInput(canvas);

let screen = 'menu';
const frozenShot = Boolean(shotName);
if (shotName) {
  screen = stageShot(shotName, state);
  drainEvents(state);
}

function playEvent(event) {
  switch (event.type) {
    case 'kick': playKick(event.power ?? 0.5); break;
    case 'pass': playPass(); break;
    case 'touch': playPass(); break;
    case 'tackle': playTackle(); break;
    case 'post': playPost(); break;
    case 'bounce': playBounce(); break;
    case 'whistle': playWhistle(event.blasts ?? 1); break;
    case 'goal': break;
    case 'cheer': playCrowdCheer(Boolean(event.big)); break;
    case 'groan': playCrowdGroan(); break;
    case 'horn': playGoalHorn(); break;
    case 'save': playSave(); break;
    case 'switch': playUiClick(); break;
    default: break;
  }
}

function beginMatch() {
  unlockAudio();
  playUiClick();
  startMatch(state);
  screen = 'match';
}

let lastTimestamp = performance.now();
let accumulator = 0;

function frame(timestamp) {
  requestAnimationFrame(frame);
  if (frozenShot) {
    renderer.draw(state, { screen, pointer: input.pointer });
    return;
  }
  const elapsed = Math.min(0.1, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  const snapshot = input.snapshot();

  if (snapshot.mutePressed) setMuted(!isMuted());

  if (screen === 'menu') {
    if (snapshot.confirmPressed || (snapshot.clicked && pointInButton({ x: snapshot.pointerX, y: snapshot.pointerY }, MENU_PLAY_BUTTON))) {
      beginMatch();
    }
    renderer.draw(state, { screen, pointer: input.pointer });
    return;
  }

  if (snapshot.pausePressed && state.phase !== PHASE_END) {
    screen = screen === 'paused' ? 'match' : 'paused';
    playUiClick();
  }
  if (screen === 'paused') {
    renderer.draw(state, { screen, pointer: input.pointer });
    return;
  }

  if (state.phase === PHASE_END) {
    if (snapshot.confirmPressed || (snapshot.clicked && pointInButton({ x: snapshot.pointerX, y: snapshot.pointerY }, END_AGAIN_BUTTON))) {
      beginMatch();
    }
    accumulator += elapsed;
    while (accumulator >= MATCH.stepSeconds) {
      stepWorld(state, snapshot, MATCH.stepSeconds);
      accumulator -= MATCH.stepSeconds;
    }
    for (const event of drainEvents(state)) playEvent(event);
    renderer.draw(state, { screen, pointer: input.pointer });
    return;
  }

  accumulator += elapsed;
  let firstStep = true;
  while (accumulator >= MATCH.stepSeconds) {
    stepWorld(state, firstStep ? snapshot : { ...snapshot, passPressed: false, shootPressed: false, switchPressed: false, leftPressed: false, rightPressed: false, downPressed: false }, MATCH.stepSeconds);
    firstStep = false;
    accumulator -= MATCH.stepSeconds;
  }
  for (const event of drainEvents(state)) playEvent(event);
  renderer.draw(state, { screen, pointer: input.pointer });
}

window.addEventListener('pointerdown', unlockAudio, { once: true });
window.addEventListener('keydown', unlockAudio, { once: true });
requestAnimationFrame(frame);
