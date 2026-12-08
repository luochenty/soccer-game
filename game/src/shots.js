// Pocket Pitch Clash — screenshot scenes for ?shot=play|menu|goal|penalty. Each scene plays
// the real match forward with an autopilot steering BLUE, so every frame is the game's own
// simulation at a moment worth showing, and the same seed always gives the same frame.

import { MATCH, PITCH } from './config.js';
import { idleInput } from './input.js';
import { PHASE_GOAL, PHASE_PENALTIES, PHASE_PLAY, startMatch, startPenalties, stepWorld } from './world.js';
import { angleTo, clamp, distance } from './random.js';

function autopilotInput(state) {
  const input = idleInput();
  const player = state.controlledPlayer;
  const ball = state.ball;
  if (state.phase !== PHASE_PLAY) return input;

  if (ball.owner === player) {
    const goalX = PITCH.right;
    const distToGoal = distance(player.x, player.y, goalX, PITCH.centreY);
    const angle = angleTo(player.x, player.y, goalX - 90, PITCH.centreY + (player.y < PITCH.centreY ? 40 : -40));
    input.moveX = Math.cos(angle);
    input.moveY = Math.sin(angle);
    input.sprint = distToGoal > 300;
    const pressured = state.players.some((p) => p.team === 1 && !p.keeper && distance(p.x, p.y, player.x, player.y) < 58);
    if (distToGoal < 270) {
      const cycle = distToGoal < 215 ? 0.45 : 0.9;
      input.shootHeld = state.time % cycle < cycle * 0.55;
      input.moveY = 0;
    } else if (pressured && state.time % 1.3 < 0.1) {
      input.passPressed = true;
    }
    return input;
  }

  const targetX = ball.owner && ball.owner.team === 1 ? ball.owner.x : ball.x;
  const targetY = ball.owner && ball.owner.team === 1 ? ball.owner.y : ball.y;
  const angle = angleTo(player.x, player.y, targetX, targetY);
  input.moveX = Math.cos(angle);
  input.moveY = Math.sin(angle);
  input.sprint = distance(player.x, player.y, targetX, targetY) > 160;
  if (ball.owner && ball.owner.team === 1 && distance(player.x, player.y, ball.owner.x, ball.owner.y) < 34) {
    input.passPressed = state.time % 0.8 < 0.2;
  }
  return input;
}

function runSteps(state, seconds, stopWhen = null) {
  const steps = Math.floor(seconds / MATCH.stepSeconds);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(state, autopilotInput(state), MATCH.stepSeconds);
    if (stopWhen && stopWhen(state)) return true;
  }
  return false;
}

function stagePlay(state) {
  startMatch(state);
  const attacking = (s) => s.phase === PHASE_PLAY
    && s.ball.owner && s.ball.owner.team === 0
    && s.ball.x > 730
    && s.clock > 16;
  runSteps(state, 80, attacking);
  if (!attacking(state)) {
    runSteps(state, 30, (s) => s.phase === PHASE_PLAY && s.ball.owner && s.ball.owner.team === 0 && s.ball.x > 620);
  }
  runSteps(state, 0.25);
  state.banner = '';
  state.bannerTimer = 0;
  return 'match';
}

function setUpAttack(state) {
  const shooter = state.players.find((p) => p.team === 0 && p.role === 'FW');
  const keeper = state.players.find((p) => p.team === 1 && p.keeper);
  shooter.x = 1012;
  shooter.y = 330;
  shooter.vx = 160;
  shooter.vy = 10;
  shooter.dirX = 1;
  shooter.dirY = 0;
  keeper.x = PITCH.right - 20;
  keeper.y = PITCH.goalTop + 18;
  const support = state.players.find((p) => p.team === 0 && p.role === 'MF');
  support.x = 900;
  support.y = 452;
  const defender = state.players.find((p) => p.team === 1 && p.role === 'DF');
  defender.x = 1064;
  defender.y = 462;
  const redMid = state.players.find((p) => p.team === 1 && p.role === 'MF');
  redMid.x = 830;
  redMid.y = 248;
  const redForward = state.players.find((p) => p.team === 1 && p.role === 'FW');
  redForward.x = 770;
  redForward.y = 478;
  state.time = Math.ceil(state.time / 0.9) * 0.9;
  state.ball.owner = shooter;
  state.ball.x = shooter.x + 20;
  state.ball.y = shooter.y;
  state.ball.shot = false;
  state.controlledPlayer = shooter;
  state.phase = PHASE_PLAY;
  state.clock = 52;
  state.score = [1, 1];
}

function stageGoal(state) {
  startMatch(state);
  runSteps(state, 10);
  let scored = false;
  for (let attempt = 0; attempt < 5 && !scored; attempt += 1) {
    setUpAttack(state);
    scored = runSteps(state, 12, (s) => s.phase === PHASE_GOAL);
  }
  if (scored) runSteps(state, 0.55);
  return 'match';
}

function stagePenalty(state) {
  startMatch(state);
  state.score = [2, 2];
  state.clock = MATCH.durationSeconds;
  startPenalties(state);
  const pen = state.penalties;
  pen.round = 3;
  pen.playerKicks = [true, true];
  pen.aiKicks = [true, false];
  pen.stage = 'aim';
  pen.aimZone = 0.72;
  pen.aimHeight = 0.62;
  pen.power = 0.58;
  pen.charging = true;
  state.banner = '';
  state.bannerTimer = 0;
  return 'match';
}

function stageEnd(state) {
  startMatch(state);
  runSteps(state, 200, (s) => s.phase === 'end');
  return 'match';
}

export function stageShot(name, state) {
  if (name === 'play') return stagePlay(state);
  if (name === 'goal') return stageGoal(state);
  if (name === 'penalty') return stagePenalty(state);
  if (name === 'end') return stageEnd(state);
  startMatch(state);
  runSteps(state, 1.2);
  state.banner = '';
  state.bannerTimer = 0;
  return 'menu';
}

export function shotSeed(name) {
  if (name === 'goal') return 41;
  if (name === 'play') return 7;
  if (name === 'penalty') return 3;
  return 1;
}

export { PHASE_PENALTIES };
export function clampShotTime(seconds) {
  return clamp(seconds, 0, 180);
}
