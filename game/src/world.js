// Pocket Pitch Clash — the match engine: ball physics with rising shots, dribbling, passing,
// tackling, goals, kickoffs, goal kicks, keeper saves and the penalty shootout state machine.

import { BALL, DIFFICULTY, MATCH, PITCH, PLAYER, ROLES, TEAMS, goalCentreX, pitchPoint } from './config.js';
import { choosePassTarget, decideKeeper, decideOutfield, keeperOf, nearestPlayer, outfielders, penaltyKeeperDive, penaltyShooterAim, shotAimPoint } from './ai.js';
import { angleTo, clamp, createRng, distance, lerp } from './random.js';

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_PENALTIES = 'penalties';
export const PHASE_END = 'end';

const CONFETTI_COLORS = ['#facc15', '#38bdf8', '#f472b6', '#4ade80', '#ffffff', '#fb923c'];

function makePlayer(team, roleSpec, id) {
  const home = pitchPoint(roleSpec.homeX, roleSpec.homeY, TEAMS[team].attacksRight);
  return {
    id,
    team,
    role: roleSpec.role,
    number: roleSpec.number,
    keeper: roleSpec.keeper,
    homeX: roleSpec.homeX,
    homeY: roleSpec.homeY,
    x: home.x,
    y: home.y,
    vx: 0,
    vy: 0,
    dirX: TEAMS[team].attacksRight ? 1 : -1,
    dirY: 0,
    targetX: home.x,
    targetY: home.y,
    intent: 'home',
    aiAction: { pass: false, shoot: false, tackle: false, sprint: false },
    stamina: 1,
    tackleCd: 0,
    decisionTimer: 0,
    stumbleTimer: 0,
    celebrateTimer: 0,
    runPhase: 0,
    diving: false,
    reactionTimer: DIFFICULTY.keeperReactionSeconds,
    keeperHold: 0,
  };
}

export function createState(seed = 1) {
  const players = [];
  let id = 0;
  for (const team of TEAMS) {
    for (const roleSpec of ROLES) players.push(makePlayer(team.id, roleSpec, id++));
  }
  const state = {
    rng: createRng(seed),
    players,
    ball: {
      x: PITCH.centreX, y: PITCH.centreY, vx: 0, vy: 0, z: 0, vz: 0,
      owner: null, passTarget: null, passFrom: null, shot: false, shotBy: null,
      lastTouchTeam: 0, noTouchId: -1, noTouchTimer: 0, spin: 0,
    },
    controlledPlayer: players.find((p) => p.team === 0 && p.role === 'MF'),
    score: [0, 0],
    clock: 0,
    phase: PHASE_KICKOFF,
    phaseTimer: MATCH.kickoffPauseSeconds,
    banner: '',
    bannerTimer: 0,
    charge: 0,
    charging: false,
    switchCd: 0,
    crowdExcitement: 0,
    particles: [],
    events: [],
    stats: [
      { shots: 0, onTarget: 0, passes: 0, tackles: 0, possession: 0 },
      { shots: 0, onTarget: 0, passes: 0, tackles: 0, possession: 0 },
    ],
    lastScorer: null,
    winner: null,
    penalties: null,
    time: 0,
  };
  resetKickoff(state, 0);
  return state;
}

export function emit(state, type, data = {}) {
  state.events.push({ type, ...data });
}

export function drainEvents(state) {
  const events = state.events;
  state.events = [];
  return events;
}

function setBanner(state, text, seconds = 1.6) {
  state.banner = text;
  state.bannerTimer = seconds;
}

export function resetKickoff(state, kickoffTeam) {
  for (const player of state.players) {
    const home = pitchPoint(player.homeX, player.homeY, TEAMS[player.team].attacksRight);
    player.x = home.x;
    player.y = home.y;
    player.vx = 0;
    player.vy = 0;
    player.targetX = home.x;
    player.targetY = home.y;
    player.stumbleTimer = 0;
    player.diving = false;
  }
  const carrier = state.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  carrier.x = PITCH.centreX + (TEAMS[kickoffTeam].attacksRight ? -14 : 14);
  carrier.y = PITCH.centreY;
  const ball = state.ball;
  ball.x = PITCH.centreX;
  ball.y = PITCH.centreY;
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  ball.owner = carrier;
  ball.passTarget = null;
  ball.shot = false;
  ball.lastTouchTeam = kickoffTeam;
  ball.noTouchId = -1;
  ball.noTouchTimer = 0;
  state.controlledPlayer = kickoffTeam === 0
    ? carrier
    : state.players.find((p) => p.team === 0 && p.role === 'MF');
  state.charge = 0;
  state.charging = false;
  state.phase = PHASE_KICKOFF;
  state.phaseTimer = MATCH.kickoffPauseSeconds;
}

export function startMatch(state) {
  state.score = [0, 0];
  state.clock = 0;
  state.winner = null;
  state.penalties = null;
  state.lastScorer = null;
  state.stats = [
    { shots: 0, onTarget: 0, passes: 0, tackles: 0, possession: 0 },
    { shots: 0, onTarget: 0, passes: 0, tackles: 0, possession: 0 },
  ];
  for (const p of state.players) p.stamina = 1;
  resetKickoff(state, 0);
  setBanner(state, 'KICK OFF!', 1.2);
}

function spawnParticles(state, x, y, count, colors, speed, life, gravity = 300, size = 4) {
  for (let i = 0; i < count; i += 1) {
    const angle = state.rng.range(0, Math.PI * 2);
    const velocity = state.rng.range(speed * 0.3, speed);
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - speed * 0.35,
      life: state.rng.range(life * 0.5, life),
      maxLife: life,
      color: state.rng.pick(colors),
      size: state.rng.range(size * 0.6, size * 1.4),
      gravity,
    });
  }
  if (state.particles.length > 420) state.particles.splice(0, state.particles.length - 420);
}

function updateParticles(state, dt) {
  for (const particle of state.particles) {
    particle.life -= dt;
    particle.vy += particle.gravity * dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function giveBall(state, player) {
  const ball = state.ball;
  ball.owner = player;
  ball.passTarget = null;
  ball.passFrom = null;
  ball.shot = false;
  ball.shotBy = null;
  ball.vx = player.vx;
  ball.vy = player.vy;
  ball.z = 0;
  ball.vz = 0;
  ball.lastTouchTeam = player.team;
  if (player.team === 0 && !player.keeper) state.controlledPlayer = player;
  if (player.keeper) player.keeperHold = 0.9;
}

function executePass(state, carrier, target) {
  if (!target) return;
  const ball = state.ball;
  const lead = 0.32;
  const aimX = target.x + target.vx * lead;
  const aimY = target.y + target.vy * lead;
  const angle = angleTo(ball.x, ball.y, aimX, aimY);
  const dist = distance(ball.x, ball.y, aimX, aimY);
  const speed = clamp(dist * 1.9, 300, BALL.passSpeed + 140);
  ball.owner = null;
  ball.passTarget = target;
  ball.passFrom = carrier;
  ball.shot = false;
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.z = 0;
  ball.vz = carrier.keeper ? 150 : 0;
  ball.noTouchId = carrier.id;
  ball.noTouchTimer = 0.28;
  ball.lastTouchTeam = carrier.team;
  state.stats[carrier.team].passes += 1;
  if (target.team === 0 && !target.keeper) state.controlledPlayer = target;
  emit(state, 'pass');
}

function executeShoot(state, shooter, aim, power) {
  const ball = state.ball;
  const placedAim = { x: aim.x, y: aim.y + state.rng.range(-1, 1) * power * 9 };
  const angle = angleTo(ball.x, ball.y, placedAim.x, placedAim.y);
  const speed = lerp(BALL.shotSpeedMin, BALL.shotSpeedMax, power);
  ball.owner = null;
  ball.passTarget = null;
  ball.passFrom = shooter;
  ball.shot = true;
  ball.shotBy = shooter;
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = 40 + power * 240;
  ball.z = 0.1;
  ball.noTouchId = shooter.id;
  ball.noTouchTimer = 0.3;
  ball.lastTouchTeam = shooter.team;
  state.stats[shooter.team].shots += 1;
  emit(state, 'kick', { power });
  spawnParticles(state, ball.x, ball.y, 6, ['#ffffff', '#d9f99d'], 90, 0.35, 60, 3);
}

function attemptTackle(state, tackler) {
  const ball = state.ball;
  const carrier = ball.owner;
  if (!carrier || carrier.team === tackler.team || tackler.tackleCd > 0) return;
  if (distance(tackler.x, tackler.y, carrier.x, carrier.y) > PLAYER.tackleRange + 8) return;
  tackler.tackleCd = PLAYER.tackleCooldown;
  const facing = carrier.dirX * (tackler.x - carrier.x) + carrier.dirY * (tackler.y - carrier.y);
  let chance = facing > 0 ? 0.55 : 0.3;
  if (carrier.stumbleTimer > 0) chance += 0.2;
  emit(state, 'tackle');
  if (state.rng.chance(chance)) {
    state.stats[tackler.team].tackles += 1;
    carrier.stumbleTimer = 0.55;
    ball.owner = null;
    ball.passTarget = null;
    ball.shot = false;
    const angle = angleTo(carrier.x, carrier.y, tackler.x, tackler.y);
    ball.vx = Math.cos(angle) * 120 + tackler.vx * 0.4;
    ball.vy = Math.sin(angle) * 120 + tackler.vy * 0.4;
    ball.noTouchId = carrier.id;
    ball.noTouchTimer = 0.35;
    ball.lastTouchTeam = tackler.team;
    spawnParticles(state, ball.x, ball.y, 8, ['#d9f99d', '#ffffff'], 120, 0.4, 120, 3);
  } else {
    tackler.stumbleTimer = 0.5;
  }
}

function controlledPassTarget(state, input) {
  const carrier = state.controlledPlayer;
  const mates = outfielders(state, 0).filter((p) => p !== carrier);
  if (Math.hypot(input.moveX, input.moveY) > 0.3) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of mates) {
      const angle = angleTo(carrier.x, carrier.y, mate.x, mate.y);
      const alignment = Math.cos(angle) * input.moveX + Math.sin(angle) * input.moveY;
      const score = alignment * 2 - distance(carrier.x, carrier.y, mate.x, mate.y) / 900;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    return best;
  }
  return choosePassTarget(state, carrier);
}

function handleControlledInput(state, input, dt) {
  const player = state.controlledPlayer;
  const ball = state.ball;
  state.switchCd = Math.max(0, state.switchCd - dt);

  if (input.switchPressed && state.switchCd <= 0 && ball.owner !== player) {
    const mates = outfielders(state, 0);
    const nearest = nearestPlayer(mates, ball.x, ball.y);
    if (nearest && nearest !== player) {
      state.controlledPlayer = nearest;
      state.switchCd = PLAYER.controlSwitchCooldown;
      emit(state, 'switch');
    }
  }

  const active = state.controlledPlayer;
  if (ball.owner === active) {
    if (input.passPressed) {
      executePass(state, active, controlledPassTarget(state, input));
      state.charge = 0;
      state.charging = false;
      return;
    }
    if (input.shootHeld) {
      state.charging = true;
      state.charge = clamp(state.charge + dt / 0.75, 0, 1);
    } else if (state.charging) {
      const power = Math.max(0.25, state.charge);
      const keeper = keeperOf(state, 1);
      const farCorner = keeper && keeper.y > PITCH.centreY ? PITCH.goalTop + 9 : PITCH.goalBottom - 9;
      const aimY = Math.abs(input.moveY) > 0.25
        ? PITCH.centreY + clamp(input.moveY, -1, 1) * 40
        : farCorner;
      executeShoot(state, active, { x: PITCH.right + 18, y: clamp(aimY, PITCH.goalTop + 7, PITCH.goalBottom - 7) }, power);
      state.charge = 0;
      state.charging = false;
    }
  } else {
    state.charge = 0;
    state.charging = false;
    if (input.passPressed || input.shootPressed) attemptTackle(state, active);
  }
}

function movePlayers(state, input, dt) {
  const ball = state.ball;
  for (const player of state.players) {
    player.tackleCd = Math.max(0, player.tackleCd - dt);
    player.decisionTimer = Math.max(0, player.decisionTimer - dt);
    player.stumbleTimer = Math.max(0, player.stumbleTimer - dt);
    player.celebrateTimer = Math.max(0, player.celebrateTimer - dt);

    let desiredX = 0;
    let desiredY = 0;
    let sprinting = false;

    if (player === state.controlledPlayer && state.phase === PHASE_PLAY) {
      desiredX = input.moveX;
      desiredY = input.moveY;
      sprinting = input.sprint && player.stamina > 0.04;
    } else if (state.phase === PHASE_PLAY) {
      if (player.keeper) decideKeeper(state, player, dt);
      else decideOutfield(state, player);
      const dx = player.targetX - player.x;
      const dy = player.targetY - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) { desiredX = dx / dist; desiredY = dy / dist; }
      sprinting = player.aiAction.sprint && player.stamina > 0.05;
      if (ball.owner === player && player.aiAction.pass) {
        executePass(state, player, choosePassTarget(state, player));
        player.aiAction.pass = false;
      } else if (ball.owner === player && player.aiAction.shoot) {
        executeShoot(state, player, shotAimPoint(state, player), state.rng.range(0.55, 0.95));
        player.aiAction.shoot = false;
      } else if (player.aiAction.tackle) {
        attemptTackle(state, player);
        player.aiAction.tackle = false;
      }
      if (player.keeper && ball.owner === player) {
        player.keeperHold -= dt;
        if (player.keeperHold <= 0) executePass(state, player, choosePassTarget(state, player));
      }
    } else if (state.phase === PHASE_GOAL && player.celebrateTimer > 0) {
      desiredX = Math.sin(state.time * 6 + player.id) * 0.4;
      desiredY = -0.3;
    }

    let speed = player.keeper ? PLAYER.keeperSpeed : PLAYER.walkSpeed;
    if (sprinting) speed = PLAYER.sprintSpeed;
    if (ball.owner === player) speed *= 0.93;
    if (player.stumbleTimer > 0) speed *= 0.38;
    if (player.diving) speed *= 1.62;
    if (player.team === 1 && !player.keeper) speed *= 1.0 + (state.clock / MATCH.durationSeconds) * 0.06;

    if (sprinting && Math.hypot(desiredX, desiredY) > 0.1) {
      player.stamina = clamp(player.stamina - PLAYER.staminaDrain * dt * (player === state.controlledPlayer ? 1 : 0.55), 0, 1);
    } else {
      player.stamina = clamp(player.stamina + PLAYER.staminaRegen * dt, 0, 1);
    }

    const accel = player.diving ? 14 : 9;
    player.vx = lerp(player.vx, desiredX * speed, clamp(accel * dt, 0, 1));
    player.vy = lerp(player.vy, desiredY * speed, clamp(accel * dt, 0, 1));
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.x = clamp(player.x, PITCH.left - 18, PITCH.right + 18);
    player.y = clamp(player.y, PITCH.top + 10, PITCH.bottom - 10);
    const moving = Math.hypot(player.vx, player.vy);
    if (moving > 12) {
      player.dirX = player.vx / moving;
      player.dirY = player.vy / moving;
      player.runPhase += moving * dt * 0.055;
    }
  }

  for (let i = 0; i < state.players.length; i += 1) {
    for (let j = i + 1; j < state.players.length; j += 1) {
      const a = state.players[i];
      const b = state.players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = PLAYER.radius * 1.7;
      if (dist > 0.01 && dist < minDist) {
        const push = (minDist - dist) / 2;
        a.x -= (dx / dist) * push;
        a.y -= (dy / dist) * push;
        b.x += (dx / dist) * push;
        b.y += (dy / dist) * push;
      }
    }
  }
}

function scoreGoal(state, scoringTeam) {
  state.score[scoringTeam] += 1;
  state.stats[scoringTeam].onTarget += 1;
  state.lastScorer = state.ball.shotBy;
  state.phase = PHASE_GOAL;
  state.phaseTimer = MATCH.goalCelebrationSeconds;
  state.crowdExcitement = 1;
  setBanner(state, scoringTeam === 0 ? 'GOAL! BLUE SCORE!' : 'GOAL! RED SCORE!', 2.2);
  for (const p of state.players) {
    if (p.team === scoringTeam) p.celebrateTimer = MATCH.goalCelebrationSeconds;
  }
  const goalX = goalCentreX(TEAMS[scoringTeam].attacksRight);
  spawnParticles(state, goalX, PITCH.centreY, 70, CONFETTI_COLORS, 260, 1.6, 260, 5);
  spawnParticles(state, state.ball.x, state.ball.y, 26, ['#ffffff', '#facc15'], 170, 0.9, 160, 4);
  emit(state, 'goal', { team: scoringTeam });
  emit(state, 'cheer', { big: true });
  emit(state, 'horn');
  state.ball.vx *= 0.25;
  state.ball.vy *= 0.25;
  state.ball.shot = false;
}

function goalKick(state, defendingTeam) {
  const keeper = keeperOf(state, defendingTeam);
  setBanner(state, 'GOAL KICK', 1.1);
  emit(state, 'whistle', { blasts: 1 });
  giveBall(state, keeper);
  state.ball.x = keeper.x + (TEAMS[defendingTeam].attacksRight ? 18 : -18);
  state.ball.y = keeper.y;
  state.crowdExcitement = Math.max(state.crowdExcitement, 0.35);
}

function updateBall(state, dt) {
  const ball = state.ball;
  ball.noTouchTimer = Math.max(0, ball.noTouchTimer - dt);
  if (ball.noTouchTimer <= 0) ball.noTouchId = -1;

  if (ball.owner) {
    const owner = ball.owner;
    const bob = Math.hypot(owner.vx, owner.vy) > 200 ? Math.sin(owner.runPhase * 2) * 4 : 0;
    ball.x = owner.x + owner.dirX * (BALL.dribbleOffset + bob);
    ball.y = owner.y + owner.dirY * (BALL.dribbleOffset + bob);
    ball.vx = owner.vx;
    ball.vy = owner.vy;
    ball.z = 0;
    ball.spin += Math.hypot(owner.vx, owner.vy) * dt * 0.05;
    state.stats[owner.team].possession += dt;
    return;
  }

  const speedBefore = Math.hypot(ball.vx, ball.vy);
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.spin += speedBefore * dt * 0.06;
  const decay = Math.exp(-BALL.friction * dt);
  ball.vx *= decay;
  ball.vy *= decay;
  ball.vz -= 880 * dt;
  ball.z += ball.vz * dt;
  if (ball.z <= 0) {
    if (ball.vz < -160) emit(state, 'bounce');
    ball.z = 0;
    ball.vz = ball.vz < -120 ? -ball.vz * 0.32 : 0;
  }
  if (speedBefore > 330) {
    spawnParticles(state, ball.x, ball.y, 1, ['rgba(255,255,255,0.8)'], 12, 0.28, 0, 3);
  }

  for (const goalX of [PITCH.left, PITCH.right]) {
    for (const postY of [PITCH.goalTop, PITCH.goalBottom]) {
      if (distance(ball.x, ball.y, goalX, postY) < BALL.radius + 5 && ball.z < 48) {
        ball.vx = -ball.vx * 0.72;
        ball.vy += (ball.y < postY ? -1 : 1) * 60;
        ball.x += ball.vx * dt * 2;
        emit(state, 'post');
        state.crowdExcitement = Math.max(state.crowdExcitement, 0.6);
      }
    }
  }

  if (ball.y < PITCH.top + BALL.radius) { ball.y = PITCH.top + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.72; }
  if (ball.y > PITCH.bottom - BALL.radius) { ball.y = PITCH.bottom - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.72; }

  const inMouth = ball.y > PITCH.goalTop + 4 && ball.y < PITCH.goalBottom - 4;
  if (state.phase !== PHASE_PLAY) {
    ball.x = clamp(ball.x, PITCH.left - 22, PITCH.right + 22);
    return;
  }
  if (ball.x < PITCH.left - 6) {
    if (inMouth && ball.z < 46) { scoreGoal(state, 1); return; }
    if (ball.shot) state.stats[ball.shotBy.team].onTarget += inMouth ? 0 : 0;
    goalKick(state, 0);
    return;
  }
  if (ball.x > PITCH.right + 6) {
    if (inMouth && ball.z < 46) { scoreGoal(state, 0); return; }
    goalKick(state, 1);
    return;
  }

  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  for (const player of state.players) {
    if (player.id === ball.noTouchId) continue;
    const dist = distance(player.x, player.y, ball.x, ball.y);
    if (player.keeper) {
      const reach = 15 + (player.diving ? DIFFICULTY.keeperDiveReach * 0.36 : 0);
      if ((ball.shot || ballSpeed > 250) && dist < reach + BALL.radius && ball.z < 54) {
        const away = player.team === 0 ? 1 : -1;
        ball.vx = away * state.rng.range(180, 300);
        ball.vy = (ball.y < PITCH.centreY ? -1 : 1) * state.rng.range(120, 260);
        ball.vz = 120;
        ball.shot = false;
        ball.passTarget = null;
        if (ball.shotBy) state.stats[ball.shotBy.team].onTarget += 1;
        ball.shotBy = null;
        ball.noTouchId = player.id;
        ball.noTouchTimer = 0.4;
        state.crowdExcitement = Math.max(state.crowdExcitement, 0.75);
        setBanner(state, 'SAVED!', 1.1);
        emit(state, 'save');
        spawnParticles(state, ball.x, ball.y, 14, ['#ffffff', '#facc15'], 150, 0.5, 100, 3);
        return;
      }
      if (dist < 20 && ballSpeed < 240 && ball.z < 20) { giveBall(state, player); return; }
      continue;
    }
    if (dist < 19) {
      if (ball.shot && ballSpeed > 420 && ball.z < 30 && ball.shotBy && ball.shotBy.team !== player.team) {
        ball.vx = -ball.vx * 0.35 + state.rng.range(-80, 80);
        ball.vy = -ball.vy * 0.35 + state.rng.range(-120, 120);
        ball.shot = false;
        ball.shotBy = null;
        ball.noTouchId = player.id;
        ball.noTouchTimer = 0.3;
        setBanner(state, 'BLOCKED!', 0.9);
        emit(state, 'tackle');
        return;
      }
      const isTarget = ball.passTarget === player;
      const intercept = ball.passTarget && ball.passTarget.team !== player.team && ballSpeed < 540;
      if (isTarget || intercept || ballSpeed < BALL.loosePickupSpeed || dist < 13) {
        if (intercept) setBanner(state, 'INTERCEPTED!', 0.9);
        giveBall(state, player);
        emit(state, 'touch');
        return;
      }
    }
  }
}

export function startPenalties(state) {
  state.phase = PHASE_PENALTIES;
  state.penalties = {
    round: 1,
    turn: 'shoot',
    stage: 'aim',
    timer: 0,
    aimZone: 0,
    aimHeight: 0.45,
    power: 0,
    charging: false,
    keeperZone: 0,
    shooterZone: 0,
    shooterHeight: 0.5,
    playerDive: 0,
    diveChosen: false,
    playerKicks: [],
    aiKicks: [],
    flightT: 0,
    result: '',
    scored: false,
    suddenDeath: false,
  };
  setBanner(state, 'PENALTY SHOOTOUT!', 2);
  emit(state, 'whistle', { blasts: 2 });
}

function penaltiesDecided(pen) {
  const playerTaken = pen.playerKicks.length;
  const aiTaken = pen.aiKicks.length;
  const playerGoals = pen.playerKicks.filter(Boolean).length;
  const aiGoals = pen.aiKicks.filter(Boolean).length;
  if (!pen.suddenDeath) {
    const playerLeft = MATCH.penaltyRounds - playerTaken;
    const aiLeft = MATCH.penaltyRounds - aiTaken;
    if (playerGoals > aiGoals + aiLeft) return 0;
    if (aiGoals > playerGoals + playerLeft) return 1;
    if (playerTaken === MATCH.penaltyRounds && aiTaken === MATCH.penaltyRounds) {
      if (playerGoals !== aiGoals) return playerGoals > aiGoals ? 0 : 1;
      pen.suddenDeath = true;
    }
    return null;
  }
  if (playerTaken === aiTaken && playerTaken > MATCH.penaltyRounds) {
    if (playerGoals !== aiGoals) return playerGoals > aiGoals ? 0 : 1;
  }
  return null;
}

function finishMatch(state, winner) {
  state.winner = winner;
  state.phase = PHASE_END;
  setBanner(state, winner === 0 ? 'BLUE WIN!' : 'RED WIN!', 3);
  emit(state, 'whistle', { blasts: 3 });
  emit(state, 'cheer', { big: winner === 0 });
  if (winner === 0) spawnParticles(state, PITCH.centreX, PITCH.centreY, 90, CONFETTI_COLORS, 320, 2, 240, 5);
}

function updatePenalties(state, input, dt) {
  const pen = state.penalties;
  pen.timer += dt;
  if (pen.stage === 'aim') {
    pen.aimZone = clamp(pen.aimZone + input.moveX * dt * 1.7, -1, 1);
    pen.aimHeight = clamp(pen.aimHeight - input.moveY * dt * 1.2, 0.08, 0.96);
    if (input.shootHeld) {
      pen.charging = true;
      pen.power = clamp(pen.power + dt / 0.8, 0, 1);
    } else if (pen.charging) {
      pen.charging = false;
      pen.keeperZone = penaltyKeeperDive(state);
      pen.stage = 'flight';
      pen.flightT = 0;
      emit(state, 'kick', { power: pen.power });
      const sameZone = Math.abs(pen.aimZone - pen.keeperZone) < 0.52;
      const overBar = pen.power > 0.95 && pen.aimHeight > 0.78;
      const wide = Math.abs(pen.aimZone) > 0.94 && state.rng.chance(0.45);
      const saved = sameZone && state.rng.chance(0.82 - pen.power * 0.3) && pen.aimHeight < 0.82;
      pen.scored = !overBar && !wide && !saved;
      pen.result = overBar ? 'OVER THE BAR!' : wide ? 'WIDE!' : saved ? 'SAVED!' : 'GOAL!';
    }
    return;
  }
  if (pen.stage === 'runup') {
    if (input.leftPressed) { pen.playerDive = -1; pen.diveChosen = true; }
    if (input.rightPressed) { pen.playerDive = 1; pen.diveChosen = true; }
    if (input.downPressed) { pen.playerDive = 0; pen.diveChosen = true; }
    if (pen.timer >= 1.15) {
      const aim = penaltyShooterAim(state);
      pen.shooterZone = aim.zone;
      pen.shooterHeight = aim.height;
      pen.stage = 'flight';
      pen.flightT = 0;
      emit(state, 'kick', { power: 0.7 });
      const saved = pen.playerDive === aim.zone && state.rng.chance(aim.height > 0.7 ? 0.45 : 0.85);
      const missed = Math.abs(aim.zone) === 1 && state.rng.chance(0.12);
      pen.scored = !saved && !missed;
      pen.result = missed ? 'MISSED!' : saved ? 'YOU SAVED IT!' : 'RED SCORE';
    }
    return;
  }
  if (pen.stage === 'flight') {
    pen.flightT += dt / 0.42;
    if (pen.flightT >= 1) {
      pen.stage = 'result';
      pen.timer = 0;
      if (pen.turn === 'shoot') pen.playerKicks.push(pen.scored);
      else pen.aiKicks.push(pen.scored);
      setBanner(state, pen.result, 1.4);
      emit(state, pen.scored ? 'cheer' : 'groan', { big: pen.scored && pen.turn === 'shoot' });
      if (pen.scored) spawnParticles(state, PITCH.centreX, 300, 36, CONFETTI_COLORS, 220, 1.2, 220, 4);
    }
    return;
  }
  if (pen.stage === 'result' && pen.timer >= 1.35) {
    const decided = penaltiesDecided(pen);
    if (decided !== null) { finishMatch(state, decided); return; }
    if (pen.turn === 'shoot') {
      pen.turn = 'save';
      pen.stage = 'runup';
    } else {
      pen.turn = 'shoot';
      pen.round += 1;
      pen.stage = 'aim';
    }
    pen.timer = 0;
    pen.power = 0;
    pen.aimZone = 0;
    pen.aimHeight = 0.45;
    pen.playerDive = 0;
    pen.diveChosen = false;
    pen.result = '';
    emit(state, 'whistle', { blasts: 1 });
  }
}

export function stepWorld(state, input, dt = MATCH.stepSeconds) {
  state.time += dt;
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  state.crowdExcitement = Math.max(0, state.crowdExcitement - dt * 0.32);
  updateParticles(state, dt);

  if (state.phase === PHASE_KICKOFF) {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.phase = PHASE_PLAY;
      emit(state, 'whistle', { blasts: 1 });
    }
    return;
  }
  if (state.phase === PHASE_GOAL) {
    state.phaseTimer -= dt;
    movePlayers(state, input, dt);
    updateBall(state, dt);
    if (state.phaseTimer <= 0) {
      if (state.clock >= MATCH.durationSeconds) {
        if (state.score[0] === state.score[1]) startPenalties(state);
        else finishMatch(state, state.score[0] > state.score[1] ? 0 : 1);
      } else {
        resetKickoff(state, state.lastScorer ? 1 - state.lastScorer.team : 0);
      }
    }
    return;
  }
  if (state.phase === PHASE_PENALTIES) {
    updatePenalties(state, input, dt);
    return;
  }
  if (state.phase === PHASE_END) return;

  state.clock += dt;
  if (state.clock >= MATCH.durationSeconds) {
    state.clock = MATCH.durationSeconds;
    if (state.score[0] === state.score[1]) startPenalties(state);
    else finishMatch(state, state.score[0] > state.score[1] ? 0 : 1);
    return;
  }

  handleControlledInput(state, input, dt);
  movePlayers(state, input, dt);
  updateBall(state, dt);
}

export function possessionShare(state) {
  const total = state.stats[0].possession + state.stats[1].possession;
  if (total <= 0) return 50;
  return Math.round((state.stats[0].possession / total) * 100);
}
