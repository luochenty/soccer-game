// Pocket Pitch Clash — team intelligence: supporting runs, pressing shape, pass choices,
// dribble evasion, shot selection and goalkeeper positioning with reaction dives.

import { DIFFICULTY, PITCH, TEAMS, goalCentreX, ownGoalCentreX, pitchPoint } from './config.js';
import { angleTo, clamp, distance } from './random.js';

export function teamPlayers(state, team) {
  return state.players.filter((p) => p.team === team);
}

export function outfielders(state, team) {
  return teamPlayers(state, team).filter((p) => !p.keeper);
}

export function keeperOf(state, team) {
  return teamPlayers(state, team).find((p) => p.keeper);
}

export function nearestPlayer(players, x, y, exclude = null) {
  let best = null;
  let bestDistance = Infinity;
  for (const p of players) {
    if (p === exclude) continue;
    const d = distance(p.x, p.y, x, y);
    if (d < bestDistance) { bestDistance = d; best = p; }
  }
  return best;
}

export function pressIntensity(state, team) {
  const late = state.clock / 90;
  const losing = state.score[team] < state.score[1 - team] ? DIFFICULTY.losingPressBoost : 0;
  return clamp(DIFFICULTY.basePress + late * DIFFICULTY.latePressBoost + losing, 0, 1);
}

export function shiftedHome(state, player) {
  const team = TEAMS[player.team];
  const home = pitchPoint(player.homeX, player.homeY, team.attacksRight);
  const ballPull = 0.22;
  let x = home.x + (state.ball.x - home.x) * ballPull;
  let y = home.y + (state.ball.y - home.y) * 0.16;
  const hasBall = state.ball.owner && state.ball.owner.team === player.team;
  const push = team.attacksRight ? 1 : -1;
  x += hasBall ? push * 46 : -push * 26;
  return {
    x: clamp(x, PITCH.left + 24, PITCH.right - 24),
    y: clamp(y, PITCH.top + 24, PITCH.bottom - 24),
  };
}

export function choosePassTarget(state, carrier) {
  const mates = outfielders(state, carrier.team).filter((p) => p !== carrier);
  const opponents = outfielders(state, 1 - carrier.team);
  const goalX = goalCentreX(TEAMS[carrier.team].attacksRight);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const openness = Math.min(...opponents.map((o) => distance(o.x, o.y, mate.x, mate.y)));
    const advance = TEAMS[carrier.team].attacksRight ? mate.x - carrier.x : carrier.x - mate.x;
    const laneRisk = opponents.some((o) => {
      const d = pointToSegment(o.x, o.y, carrier.x, carrier.y, mate.x, mate.y);
      return d < 26;
    }) ? 90 : 0;
    const score = openness * 1.1 + advance * 0.55 - laneRisk - distance(carrier.x, carrier.y, mate.x, mate.y) * 0.12;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

function pointToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lengthSq, 0, 1);
  return distance(px, py, ax + dx * t, ay + dy * t);
}

export function shotAimPoint(state, shooter) {
  const attacksRight = TEAMS[shooter.team].attacksRight;
  const goalX = goalCentreX(attacksRight);
  const keeper = keeperOf(state, 1 - shooter.team);
  const topCorner = PITCH.goalTop + 14;
  const bottomCorner = PITCH.goalBottom - 14;
  const aimY = keeper && keeper.y > PITCH.centreY ? topCorner : bottomCorner;
  return { x: goalX + (attacksRight ? 16 : -16), y: aimY };
}

export function shouldShoot(state, carrier) {
  const attacksRight = TEAMS[carrier.team].attacksRight;
  const goalX = goalCentreX(attacksRight);
  const dist = distance(carrier.x, carrier.y, goalX, PITCH.centreY);
  if (dist > 380) return false;
  const attackAngle = attacksRight ? 0 : Math.PI;
  let diff = angleTo(carrier.x, carrier.y, goalX, PITCH.centreY) - attackAngle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const wide = Math.abs(carrier.y - PITCH.centreY) > 220;
  if (wide && dist > 210) return false;
  const chance = dist < 190 ? 0.88 : dist < 270 ? 0.6 : 0.34;
  return state.rng.chance(chance) && Math.abs(diff) < 1.05;
}

function decideCarrier(state, player) {
  const attacksRight = TEAMS[player.team].attacksRight;
  const goalX = goalCentreX(attacksRight);
  const opponents = outfielders(state, 1 - player.team);
  const nearestOpp = nearestPlayer(opponents, player.x, player.y);
  const oppDistance = nearestOpp ? distance(nearestOpp.x, nearestOpp.y, player.x, player.y) : 999;
  player.aiAction = { pass: false, shoot: false, tackle: false, sprint: false };

  if (player.decisionTimer <= 0) {
    player.decisionTimer = state.rng.range(0.35, 0.7);
    if (shouldShoot(state, player)) player.aiAction.shoot = true;
    else if (oppDistance < 68 && state.rng.chance(0.75)) player.aiAction.pass = true;
    else if (state.rng.chance(0.16)) player.aiAction.pass = true;
  }

  let targetX = goalX + (attacksRight ? -70 : 70);
  let targetY = PITCH.centreY + clamp((player.y - PITCH.centreY) * 0.4, -90, 90);
  if (nearestOpp && oppDistance < 92) {
    const away = angleTo(nearestOpp.x, nearestOpp.y, player.x, player.y);
    targetX = player.x + Math.cos(away) * 52 + (attacksRight ? 78 : -78);
    targetY = player.y + Math.sin(away) * 64;
  }
  player.aiAction.sprint = oppDistance > 82 && distance(player.x, player.y, goalX, PITCH.centreY) > 210;
  player.targetX = clamp(targetX, PITCH.left + 20, PITCH.right - 20);
  player.targetY = clamp(targetY, PITCH.top + 20, PITCH.bottom - 20);
  player.intent = 'dribble';
}

function decideSupport(state, player) {
  const home = shiftedHome(state, player);
  const carrier = state.ball.owner;
  let { x, y } = home;
  if (player.role === 'FW' && carrier) {
    const attacksRight = TEAMS[player.team].attacksRight;
    const inFinalThird = attacksRight ? carrier.x > 820 : carrier.x < 460;
    if (inFinalThird) {
      x = goalCentreX(attacksRight) + (attacksRight ? -150 : 150);
      y = PITCH.centreY + (player.y < PITCH.centreY ? -86 : 86);
    }
  }
  if (player.role === 'MF' && carrier) {
    x = (home.x + carrier.x) / 2 + (TEAMS[player.team].attacksRight ? 40 : -40);
    y = home.y + (carrier.y < PITCH.centreY ? 70 : -70);
  }
  player.targetX = clamp(x, PITCH.left + 20, PITCH.right - 20);
  player.targetY = clamp(y, PITCH.top + 20, PITCH.bottom - 20);
  player.intent = 'support';
  player.aiAction = { pass: false, shoot: false, tackle: false, sprint: false };
}

function decideDefending(state, player) {
  const carrier = state.ball.owner;
  if (carrier.keeper) {
    const home = shiftedHome(state, player);
    player.targetX = home.x;
    player.targetY = home.y;
    player.intent = 'retreat';
    player.aiAction = { pass: false, shoot: false, tackle: false, sprint: false };
    return;
  }
  const mates = outfielders(state, player.team).filter((p) => p !== state.controlledPlayer);
  const sorted = [...mates].sort((a, b) => distance(a.x, a.y, carrier.x, carrier.y) - distance(b.x, b.y, carrier.x, carrier.y));
  const rank = sorted.indexOf(player);
  const ownGoalX = ownGoalCentreX(TEAMS[player.team].attacksRight);
  player.aiAction = { pass: false, shoot: false, tackle: false, sprint: false };

  if (rank === 0) {
    const lead = 0.12;
    player.targetX = carrier.x + carrier.vx * lead;
    player.targetY = carrier.y + carrier.vy * lead;
    player.intent = 'press';
    player.aiAction.sprint = pressIntensity(state, player.team) > 0.62;
    if (distance(player.x, player.y, carrier.x, carrier.y) < 34) player.aiAction.tackle = true;
    return;
  }
  if (rank === 1) {
    player.targetX = (carrier.x + ownGoalX) / 2;
    player.targetY = (carrier.y + PITCH.centreY) / 2;
    player.intent = 'contain';
    return;
  }
  const home = shiftedHome(state, player);
  const mark = nearestPlayer(outfielders(state, 1 - player.team), home.x, home.y);
  if (mark) {
    player.targetX = home.x + (mark.x - home.x) * 0.35;
    player.targetY = home.y + (mark.y - home.y) * 0.35;
  } else {
    player.targetX = home.x;
    player.targetY = home.y;
  }
  player.intent = 'mark';
}

function decideLooseBall(state, player) {
  const mates = outfielders(state, player.team).filter((p) => p !== state.controlledPlayer);
  const ball = state.ball;
  const predictedX = ball.x + ball.vx * 0.25;
  const predictedY = ball.y + ball.vy * 0.25;
  const nearest = nearestPlayer(mates, predictedX, predictedY);
  player.aiAction = { pass: false, shoot: false, tackle: false, sprint: false };
  if (nearest === player || (ball.passTarget === player)) {
    player.targetX = predictedX;
    player.targetY = predictedY;
    player.intent = 'chase';
    player.aiAction.sprint = true;
    return;
  }
  const home = shiftedHome(state, player);
  player.targetX = home.x;
  player.targetY = home.y;
  player.intent = 'support';
}

export function decideOutfield(state, player) {
  if (player === state.controlledPlayer) return;
  const ball = state.ball;
  if (ball.owner === player) { decideCarrier(state, player); return; }
  if (ball.owner && ball.owner.team === player.team) { decideSupport(state, player); return; }
  if (ball.owner && ball.owner.team !== player.team) { decideDefending(state, player); return; }
  decideLooseBall(state, player);
}

export function predictBallYAtX(ball, x) {
  if (Math.abs(ball.vx) < 1) return ball.y;
  const t = (x - ball.x) / ball.vx;
  if (t < 0) return ball.y;
  return ball.y + ball.vy * t;
}

export function decideKeeper(state, player, dt) {
  const attacksRight = TEAMS[player.team].attacksRight;
  const goalX = ownGoalCentreX(attacksRight);
  const ball = state.ball;
  const inward = attacksRight ? 1 : -1;
  player.aiAction = { pass: false, shoot: false, tackle: false, sprint: false };

  const shotComing = ball.shot && !ball.owner && ((attacksRight && ball.vx < -80) || (!attacksRight && ball.vx > 80));
  if (shotComing) {
    player.reactionTimer = Math.max(0, (player.reactionTimer ?? DIFFICULTY.keeperReactionSeconds) - dt);
    const predictedY = clamp(predictBallYAtX(ball, goalX), PITCH.goalTop - 30, PITCH.goalBottom + 30);
    if (player.reactionTimer <= 0) {
      player.targetX = goalX + inward * 18;
      player.targetY = predictedY;
      player.diving = Math.abs(predictedY - player.y) > 26;
      player.intent = 'dive';
    }
    return;
  }
  player.reactionTimer = DIFFICULTY.keeperReactionSeconds;
  player.diving = false;

  const ballDistance = distance(player.x, player.y, ball.x, ball.y);
  const looseClose = !ball.owner && ballDistance < 150 && Math.hypot(ball.vx, ball.vy) < 260;
  if (looseClose) {
    player.targetX = ball.x;
    player.targetY = ball.y;
    player.intent = 'smother';
    return;
  }

  const comeOut = clamp(ballDistance * 0.15, 14, 50);
  player.targetX = goalX + inward * comeOut;
  player.targetY = clamp(
    PITCH.centreY + (ball.y - PITCH.centreY) * 0.52,
    PITCH.goalTop - 18,
    PITCH.goalBottom + 18,
  );
  player.intent = 'guard';
}

export function penaltyKeeperDive(state) {
  const zones = [-1, 0, 1];
  const weights = [0.42, 0.16, 0.42];
  let roll = state.rng.next();
  for (let i = 0; i < zones.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return zones[i];
  }
  return 1;
}

export function penaltyShooterAim(state) {
  const zone = state.rng.pick([-1, -1, 0, 1, 1]);
  const height = state.rng.pick([0.25, 0.5, 0.8]);
  return { zone, height };
}
