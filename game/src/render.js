// Pocket Pitch Clash — everything the player sees: striped pitch and markings, animated
// players with shadows, a rising ball with trail, reacting crowd stands, scoreboard and clock,
// menu and trophy screens, and the front-view penalty shootout.

import { MATCH, PITCH, TEAMS, VIEW, formatClock } from './config.js';
import { TOUCH_LAYOUT } from './input.js';
import { PHASE_END, PHASE_PENALTIES, possessionShare } from './world.js';
import { clamp, createRng } from './random.js';

export const MENU_PLAY_BUTTON = { x: 490, y: 470, width: 300, height: 64 };
export const END_AGAIN_BUTTON = { x: 490, y: 560, width: 300, height: 60 };

const KEEPER_KITS = ['#f59e0b', '#22c55e'];
const CROWD_COLORS = ['#f8fafc', '#fca5a5', '#93c5fd', '#fde68a', '#86efac', '#f9a8d4', '#c4b5fd', '#fdba74'];

function buildCrowd() {
  const rng = createRng(20261208);
  const dots = [];
  for (const band of [{ top: 8, bottom: 92 }, { top: 632, bottom: 712 }]) {
    for (let y = band.top; y < band.bottom; y += 13) {
      for (let x = 14; x < VIEW.width - 10; x += 15) {
        dots.push({ x: x + rng.range(-3, 3), y: y + rng.range(-2, 2), color: rng.pick(CROWD_COLORS), phase: rng.range(0, Math.PI * 2) });
      }
    }
  }
  return dots;
}

function buildGrassSpeckles() {
  const rng = createRng(777);
  const speckles = [];
  for (let i = 0; i < 380; i += 1) {
    speckles.push({
      x: rng.range(PITCH.left, PITCH.right),
      y: rng.range(PITCH.top, PITCH.bottom),
      light: rng.chance(0.5),
    });
  }
  return speckles;
}

const CROWD = buildCrowd();
const SPECKLES = buildGrassSpeckles();

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function drawCrowd(ctx, state) {
  ctx.fillStyle = '#172554';
  ctx.fillRect(0, 0, VIEW.width, 100);
  ctx.fillRect(0, 624, VIEW.width, 96);
  const excitement = state.crowdExcitement;
  for (const dot of CROWD) {
    const bounce = Math.sin(state.time * (2.2 + excitement * 9) + dot.phase) * (0.8 + excitement * 4.2);
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y + bounce, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 100, VIEW.width, 18);
  ctx.fillRect(0, 602, VIEW.width, 22);
  ctx.fillStyle = '#facc15';
  ctx.font = '700 13px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('POCKET PITCH CLASH   •   90-SECOND MATCHES   •   PENALTY SHOOTOUTS   •   POCKET PITCH CLASH', VIEW.width / 2, 114);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('PASS  •  PRESS  •  SHOOT  •  SPRINT', VIEW.width / 2, 618);
}

function drawPitch(ctx) {
  const width = PITCH.right - PITCH.left;
  const bands = 12;
  for (let i = 0; i < bands; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#3d9b4f' : '#358a45';
    ctx.fillRect(PITCH.left + (width / bands) * i, PITCH.top, width / bands + 1, PITCH.bottom - PITCH.top);
  }
  for (const speckle of SPECKLES) {
    ctx.fillStyle = speckle.light ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(speckle.x, speckle.y, 3, 2);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.left, PITCH.top, width, PITCH.bottom - PITCH.top);
  ctx.beginPath();
  ctx.moveTo(PITCH.centreX, PITCH.top);
  ctx.lineTo(PITCH.centreX, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.centreX, PITCH.centreY, PITCH.centreRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(PITCH.centreX, PITCH.centreY, 4, 0, Math.PI * 2);
  ctx.fill();

  for (const side of [0, 1]) {
    const edgeX = side === 0 ? PITCH.left : PITCH.right;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(
      side === 0 ? edgeX : edgeX - PITCH.boxWidth,
      PITCH.boxTop,
      PITCH.boxWidth,
      PITCH.boxBottom - PITCH.boxTop,
    );
    ctx.strokeRect(
      side === 0 ? edgeX : edgeX - PITCH.sixWidth,
      PITCH.sixTop,
      PITCH.sixWidth,
      PITCH.sixBottom - PITCH.sixTop,
    );
    ctx.beginPath();
    ctx.arc(edgeX + dir * PITCH.penaltySpotX, PITCH.centreY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(edgeX + dir * PITCH.penaltySpotX, PITCH.centreY, 58, side === 0 ? -0.95 : Math.PI - 0.95, side === 0 ? 0.95 : Math.PI + 0.95);
    ctx.stroke();
  }
  for (const [cx, cy, start] of [
    [PITCH.left, PITCH.top, 0], [PITCH.right, PITCH.top, Math.PI / 2],
    [PITCH.right, PITCH.bottom, Math.PI], [PITCH.left, PITCH.bottom, Math.PI * 1.5],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 16, start, start + Math.PI / 2);
    ctx.stroke();
  }
  drawGoal(ctx, PITCH.left, -1);
  drawGoal(ctx, PITCH.right, 1);
}

function drawGoal(ctx, lineX, outward) {
  const depth = PITCH.goalDepth;
  const x = outward < 0 ? lineX - depth : lineX;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x, PITCH.goalTop, depth, PITCH.goalBottom - PITCH.goalTop);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  for (let gx = x; gx <= x + depth; gx += 6) {
    ctx.beginPath(); ctx.moveTo(gx, PITCH.goalTop); ctx.lineTo(gx, PITCH.goalBottom); ctx.stroke();
  }
  for (let gy = PITCH.goalTop; gy <= PITCH.goalBottom; gy += 6) {
    ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + depth, gy); ctx.stroke();
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(lineX, PITCH.goalTop);
  ctx.lineTo(lineX, PITCH.goalBottom);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  for (const postY of [PITCH.goalTop, PITCH.goalBottom]) {
    ctx.beginPath(); ctx.arc(lineX, postY, 5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPlayerShadow(ctx, player) {
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(player.x + 3, player.y + 12, 15, 6, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(ctx, state, player) {
  const team = TEAMS[player.team];
  const kit = player.keeper ? KEEPER_KITS[player.team] : team.kit;
  const speed = Math.hypot(player.vx, player.vy);
  const stride = speed > 20 ? Math.sin(player.runPhase * 2) * 6 : 0;
  const perpX = -player.dirY;
  const perpY = player.dirX;
  const celebrateJump = player.celebrateTimer > 0 ? Math.abs(Math.sin(state.time * 7 + player.id)) * 7 : 0;
  const drawY = player.y - celebrateJump;

  ctx.fillStyle = '#1f2937';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(
      player.x + perpX * side * 7 + player.dirX * stride * side,
      drawY + 11 + perpY * side * 7 + player.dirY * stride * side,
      5, 3.4, 0, 0, Math.PI * 2,
    );
    ctx.fill();
  }

  ctx.save();
  ctx.translate(player.x, drawY);
  if (player.diving) ctx.rotate(player.dirY > 0 ? 0.7 : -0.7);
  const body = ctx.createRadialGradient(-4, -5, 3, 0, 0, 17);
  body.addColorStop(0, kit);
  body.addColorStop(1, player.keeper ? '#92400e' : team.kitDark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, player.diving ? 16 : 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = team.trim;
  ctx.fillRect(-14, -3.2, 28, 6.4);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(-14, 8, 28, 6);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = team.skin;
  ctx.beginPath();
  ctx.arc(player.x + player.dirX * 4, drawY - 3 + player.dirY * 4, 5.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.hair;
  ctx.beginPath();
  ctx.arc(player.x + player.dirX * 3, drawY - 5 + player.dirY * 3, 5.4, Math.PI * 0.9, Math.PI * 2.1);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 12px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(player.number), player.x, drawY + 4.5);

  if (player === state.controlledPlayer && state.phase !== PHASE_END) {
    const pulse = 19 + Math.sin(state.time * 6) * 2;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(player.x - 7, player.y - 30);
    ctx.lineTo(player.x + 7, player.y - 30);
    ctx.lineTo(player.x, player.y - 21);
    ctx.closePath();
    ctx.fill();
  }
  if (state.ball.owner === player) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 17.5, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawBall(ctx, state) {
  const ball = state.ball;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x + ball.z * 0.35, ball.y + 7 + ball.z * 0.12, 9 + ball.z * 0.04, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const radius = 9 * (1 + ball.z / 110);
  const drawY = ball.y - ball.z * 0.55;
  const gradient = ctx.createRadialGradient(ball.x - 3, drawY - 3, 2, ball.x, drawY, radius);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(ball.x, drawY, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#1e293b';
  for (let i = 0; i < 5; i += 1) {
    const angle = ball.spin + (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(angle) * radius * 0.55, drawY + Math.sin(angle) * radius * 0.55, radius * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(ball.x, drawY, radius * 0.24, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(ctx, state) {
  for (const particle of state.particles) {
    const alpha = clamp(particle.life / particle.maxLife, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = particle.color;
    ctx.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size * 0.7);
  }
  ctx.globalAlpha = 1;
}

function drawScoreboard(ctx, state) {
  const width = 430;
  const x = (VIEW.width - width) / 2;
  const y = 14;
  ctx.fillStyle = 'rgba(2,6,23,0.88)';
  roundRect(ctx, x, y, width, 66, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(250,204,21,0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = TEAMS[0].kit;
  roundRect(ctx, x + 12, y + 12, 92, 34, 8);
  ctx.fill();
  ctx.fillStyle = TEAMS[1].kit;
  roundRect(ctx, x + width - 104, y + 12, 92, 34, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 19px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BLUE', x + 58, y + 36);
  ctx.fillText('RED', x + width - 58, y + 36);
  ctx.font = '900 30px Arial, sans-serif';
  ctx.fillText(`${state.score[0]} — ${state.score[1]}`, VIEW.width / 2, y + 38);
  ctx.fillStyle = '#facc15';
  ctx.font = '800 17px Arial, sans-serif';
  ctx.fillText(`${formatClock(state.clock)} / ${formatClock(MATCH.durationSeconds)}`, VIEW.width / 2, y + 58);
  const progress = clamp(state.clock / MATCH.durationSeconds, 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(x + 14, y + 70, width - 28, 5);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(x + 14, y + 70, (width - 28) * progress, 5);
}

function drawStaminaAndPower(ctx, state) {
  const player = state.controlledPlayer;
  ctx.fillStyle = 'rgba(2,6,23,0.78)';
  roundRect(ctx, 22, 556, 210, 46, 10);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '800 12px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('STAMINA  (SHIFT = SPRINT)', 34, 574);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(34, 582, 186, 10);
  ctx.fillStyle = player.stamina > 0.25 ? '#4ade80' : '#f87171';
  ctx.fillRect(34, 582, 186 * player.stamina, 10);

  if (state.charging) {
    const x = player.x - 34;
    const y = player.y - 48;
    ctx.fillStyle = 'rgba(2,6,23,0.8)';
    roundRect(ctx, x - 4, y - 16, 76, 26, 7);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '800 10px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHOT POWER', player.x, y - 4);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x, y, 68, 7);
    ctx.fillStyle = state.charge > 0.8 ? '#f87171' : '#facc15';
    ctx.fillRect(x, y, 68 * state.charge, 7);
  }
}

function drawBanner(ctx, state) {
  if (!state.banner || state.bannerTimer <= 0 || state.phase === PHASE_END) return;
  const pop = clamp((1.6 - state.bannerTimer) * 5, 0, 1);
  const scale = 0.6 + pop * 0.4;
  ctx.save();
  ctx.translate(VIEW.width / 2, 300);
  ctx.scale(scale, scale);
  ctx.globalAlpha = clamp(state.bannerTimer, 0, 1);
  ctx.font = '900 58px "Arial Black", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(2,6,23,0.85)';
  ctx.strokeText(state.banner, 0, 0);
  ctx.fillStyle = '#facc15';
  ctx.fillText(state.banner, 0, 0);
  ctx.restore();
}

function drawTouchControls(ctx, state) {
  ctx.globalAlpha = 0.5;
  const stick = TOUCH_LAYOUT.joystick;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(stick.x, stick.y, stick.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(stick.x, stick.y, 16, 0, Math.PI * 2);
  ctx.fill();
  for (const pad of [TOUCH_LAYOUT.pass, TOUCH_LAYOUT.shoot, TOUCH_LAYOUT.sprint]) {
    ctx.fillStyle = 'rgba(2,6,23,0.55)';
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, pad.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 13px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(pad.label, pad.x, pad.y + 5);
  }
  ctx.globalAlpha = 1;
  void state;
}

function drawButton(ctx, button, label, hovered) {
  ctx.fillStyle = hovered ? '#f59e0b' : '#facc15';
  roundRect(ctx, button.x, button.y, button.width, button.height, 16);
  ctx.fill();
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#1c1917';
  ctx.font = '900 27px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, button.x + button.width / 2, button.y + button.height / 2 + 10);
}

function drawMenu(ctx, state, pointer) {
  ctx.fillStyle = 'rgba(2,6,23,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.font = '900 72px "Arial Black", Arial, sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(2,6,23,0.9)';
  ctx.strokeText('POCKET PITCH', VIEW.width / 2, 196);
  ctx.fillStyle = '#facc15';
  ctx.fillText('POCKET PITCH', VIEW.width / 2, 196);
  ctx.font = '900 72px "Arial Black", Arial, sans-serif';
  ctx.strokeText('CLASH', VIEW.width / 2, 268);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('CLASH', VIEW.width / 2, 268);
  ctx.font = '700 21px Arial, sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('3v3 + keepers  •  90-second matches  •  tied games go to penalties', VIEW.width / 2, 312);

  ctx.fillStyle = 'rgba(15,23,42,0.88)';
  roundRect(ctx, 330, 336, 620, 116, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(250,204,21,0.6)';
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 17px Arial, sans-serif';
  const lines = [
    'Move  WASD / Arrows        Pass  X        Shoot  hold SPACE',
    'Sprint  SHIFT (stamina)    Switch player  C    Tackle  X / SPACE',
    'Aim shots with ↑ ↓ while charging  •  Pause P  •  Sound M',
  ];
  lines.forEach((line, index) => ctx.fillText(line, VIEW.width / 2, 370 + index * 28));

  const hovered = pointer && pointer.x >= MENU_PLAY_BUTTON.x && pointer.x <= MENU_PLAY_BUTTON.x + MENU_PLAY_BUTTON.width
    && pointer.y >= MENU_PLAY_BUTTON.y && pointer.y <= MENU_PLAY_BUTTON.y + MENU_PLAY_BUTTON.height;
  drawButton(ctx, MENU_PLAY_BUTTON, '▶  PLAY MATCH', hovered);
  ctx.font = '700 15px Arial, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('You are BLUE. Shape the move: pass, press, sprint — then let it fly.', VIEW.width / 2, 566);
  void state;
}

function drawTrophy(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(-34, -44);
  ctx.lineTo(34, -44);
  ctx.lineTo(26, 2);
  ctx.quadraticCurveTo(0, 20, -26, 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(-38, -26, 14, Math.PI * 0.4, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(38, -26, 14, Math.PI * 1.5, Math.PI * 0.6); ctx.stroke();
  ctx.fillRect(-6, 12, 12, 20);
  ctx.fillRect(-22, 32, 44, 9);
  ctx.fillStyle = '#fef08a';
  ctx.font = '900 26px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★', 0, -12);
  ctx.restore();
}

function drawEnd(ctx, state, pointer) {
  ctx.fillStyle = 'rgba(2,6,23,0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawTrophy(ctx, VIEW.width / 2, 178, 1.35);
  ctx.textAlign = 'center';
  ctx.font = '900 56px "Arial Black", Arial, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(2,6,23,0.9)';
  const title = state.winner === 0 ? 'BLUE WIN!' : 'RED WIN!';
  ctx.strokeText(title, VIEW.width / 2, 286);
  ctx.fillStyle = state.winner === 0 ? '#60a5fa' : '#f87171';
  ctx.fillText(title, VIEW.width / 2, 286);
  const pen = state.penalties;
  const penText = pen ? `  •  penalties ${pen.playerKicks.filter(Boolean).length}–${pen.aiKicks.filter(Boolean).length}` : '';
  ctx.font = '800 26px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`Final score  BLUE ${state.score[0]} — ${state.score[1]} RED${penText}`, VIEW.width / 2, 330);

  ctx.fillStyle = 'rgba(15,23,42,0.9)';
  roundRect(ctx, 370, 356, 540, 176, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(250,204,21,0.6)';
  ctx.stroke();
  const rows = [
    ['Shots', state.stats[0].shots, state.stats[1].shots],
    ['On target', state.stats[0].onTarget, state.stats[1].onTarget],
    ['Passes', state.stats[0].passes, state.stats[1].passes],
    ['Tackles won', state.stats[0].tackles, state.stats[1].tackles],
    ['Possession', `${possessionShare(state)}%`, `${100 - possessionShare(state)}%`],
  ];
  ctx.font = '700 17px Arial, sans-serif';
  rows.forEach(([label, blue, red], index) => {
    const y = 390 + index * 30;
    ctx.fillStyle = '#93c5fd';
    ctx.textAlign = 'right';
    ctx.fillText(String(blue), 560, y);
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'center';
    ctx.fillText(label, 640, y);
    ctx.fillStyle = '#fca5a5';
    ctx.textAlign = 'left';
    ctx.fillText(String(red), 720, y);
  });
  const hovered = pointer && pointer.x >= END_AGAIN_BUTTON.x && pointer.x <= END_AGAIN_BUTTON.x + END_AGAIN_BUTTON.width
    && pointer.y >= END_AGAIN_BUTTON.y && pointer.y <= END_AGAIN_BUTTON.y + END_AGAIN_BUTTON.height;
  drawButton(ctx, END_AGAIN_BUTTON, 'PLAY AGAIN', hovered);
}

function drawPenaltyScene(ctx, state) {
  const pen = state.penalties;
  drawCrowd(ctx, state);
  const gradient = ctx.createLinearGradient(0, 100, 0, 720);
  gradient.addColorStop(0, '#358a45');
  gradient.addColorStop(1, '#2c7439');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 100, VIEW.width, 524);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 600, VIEW.width, 24);

  const goal = { x: 340, y: 150, width: 600, height: 320 };
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(goal.x, goal.y, goal.width, goal.height);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let gx = goal.x; gx <= goal.x + goal.width; gx += 24) {
    ctx.beginPath(); ctx.moveTo(gx, goal.y); ctx.lineTo(gx, goal.y + goal.height); ctx.stroke();
  }
  for (let gy = goal.y; gy <= goal.y + goal.height; gy += 24) {
    ctx.beginPath(); ctx.moveTo(goal.x, gy); ctx.lineTo(goal.x + goal.width, gy); ctx.stroke();
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 9;
  ctx.strokeRect(goal.x, goal.y, goal.width, goal.height);

  const shooting = pen.turn === 'shoot';
  const keeperTeam = shooting ? 1 : 0;
  let keeperOffset = 0;
  if (pen.stage === 'flight' || pen.stage === 'result') {
    keeperOffset = (shooting ? pen.keeperZone : pen.playerDive) * 190;
  } else if (!shooting && pen.diveChosen) {
    keeperOffset = pen.playerDive * 60;
  }
  const keeperX = VIEW.width / 2 + keeperOffset;
  const keeperY = 410;
  const diving = pen.stage === 'flight' || pen.stage === 'result';
  ctx.save();
  ctx.translate(keeperX, keeperY);
  if (diving) ctx.rotate(keeperOffset > 30 ? 0.5 : keeperOffset < -30 ? -0.5 : 0);
  ctx.strokeStyle = KEEPER_KITS[keeperTeam];
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-24, -18);
  ctx.lineTo(diving && keeperOffset < -30 ? -88 : -72, diving && keeperOffset < -30 ? -44 : -30);
  ctx.moveTo(24, -18);
  ctx.lineTo(diving && keeperOffset > 30 ? 88 : 72, diving && keeperOffset > 30 ? -44 : -30);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  for (const gloveX of [diving && keeperOffset < -30 ? -92 : -76, diving && keeperOffset > 30 ? 92 : 76]) {
    ctx.beginPath();
    ctx.arc(gloveX, diving ? -46 : -32, 10, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = KEEPER_KITS[keeperTeam];
  roundRect(ctx, -30, -34, 60, 62, 14);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(-30, 8, 60, 20);
  ctx.fillStyle = TEAMS[keeperTeam].skin;
  ctx.beginPath();
  ctx.arc(0, -50, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = TEAMS[keeperTeam].hair;
  ctx.beginPath();
  ctx.arc(0, -56, 16, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(-14, 28); ctx.lineTo(-20, 58);
  ctx.moveTo(14, 28); ctx.lineTo(20, 58);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 16px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(shooting ? 'RED KEEPER' : 'YOUR KEEPER', keeperX, keeperY + 86);

  const shooterTeam = shooting ? 0 : 1;
  const runup = pen.stage === 'runup' ? clamp(pen.timer / 1.15, 0, 1) : 1;
  const shooterX = 560 + runup * 30;
  const shooterY = 596 - runup * 12;
  ctx.save();
  ctx.translate(shooterX, shooterY);
  ctx.fillStyle = TEAMS[shooterTeam].kit;
  roundRect(ctx, -24, -30, 48, 52, 12);
  ctx.fill();
  ctx.fillStyle = TEAMS[shooterTeam].trim;
  ctx.fillRect(-24, -8, 48, 8);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('9', 0, 16);
  ctx.fillStyle = TEAMS[shooterTeam].skin;
  ctx.beginPath();
  ctx.arc(0, -44, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = TEAMS[shooterTeam].hair;
  ctx.beginPath();
  ctx.arc(0, -49, 13, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(-10, 22); ctx.lineTo(-16, 48);
  ctx.moveTo(10, 22); ctx.lineTo(24, 40);
  ctx.stroke();
  ctx.restore();

  let ballX = 640;
  let ballY = 590;
  let ballRadius = 17;
  if (pen.stage === 'flight' || pen.stage === 'result') {
    const t = pen.stage === 'result' ? 1 : clamp(pen.flightT, 0, 1);
    const targetZone = shooting ? pen.aimZone : pen.shooterZone;
    const targetHeight = shooting ? pen.aimHeight : pen.shooterHeight;
    const targetX = VIEW.width / 2 + targetZone * 250;
    const targetY = goal.y + goal.height - targetHeight * goal.height;
    ballX = 640 + (targetX - 640) * t;
    ballY = 590 + (targetY - 590) * t;
    ballRadius = 17 - t * 8;
    if (pen.stage === 'result' && !pen.scored) {
      ballX += (targetZone >= 0 ? 70 : -70);
      ballY += 26;
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ballX, ballY + ballRadius + 4, ballRadius * 0.9, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const ballGradient = ctx.createRadialGradient(ballX - 4, ballY - 4, 2, ballX, ballY, ballRadius);
  ballGradient.addColorStop(0, '#ffffff');
  ballGradient.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = ballGradient;
  ctx.beginPath();
  ctx.arc(ballX, ballY, ballRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#1e293b';
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2 + 0.5;
    ctx.beginPath();
    ctx.arc(ballX + Math.cos(angle) * ballRadius * 0.58, ballY + Math.sin(angle) * ballRadius * 0.58, ballRadius * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(ballX, ballY, ballRadius * 0.22, 0, Math.PI * 2);
  ctx.fill();

  if (pen.stage === 'aim') {
    const aimX = VIEW.width / 2 + pen.aimZone * 250;
    const aimY = goal.y + goal.height - pen.aimHeight * goal.height;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(aimX, aimY, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(aimX - 32, aimY); ctx.lineTo(aimX + 32, aimY);
    ctx.moveTo(aimX, aimY - 32); ctx.lineTo(aimX, aimY + 32);
    ctx.stroke();
    if (pen.charging || pen.power > 0) {
      ctx.fillStyle = 'rgba(2,6,23,0.8)';
      roundRect(ctx, 520, 640, 240, 34, 10);
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '800 12px Arial, sans-serif';
      ctx.fillText('POWER', 640, 654);
      ctx.fillStyle = pen.power > 0.9 ? '#f87171' : '#facc15';
      ctx.fillRect(540, 660, 200 * pen.power, 8);
    }
  }

  ctx.fillStyle = 'rgba(2,6,23,0.88)';
  roundRect(ctx, 330, 12, 620, 96, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(250,204,21,0.7)';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`PENALTIES  •  ROUND ${pen.round}${pen.suddenDeath ? '  •  SUDDEN DEATH' : ''}`, VIEW.width / 2, 40);
  const drawDots = (kicks, y, color) => {
    for (let i = 0; i < Math.max(MATCH.penaltyRounds, kicks.length); i += 1) {
      ctx.beginPath();
      ctx.arc(560 + i * 32, y, 9, 0, Math.PI * 2);
      if (i < kicks.length) {
        ctx.fillStyle = kicks[i] ? '#4ade80' : '#f87171';
        ctx.fill();
      } else {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  };
  ctx.font = '800 14px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#93c5fd';
  ctx.fillText('BLUE', 544, 66);
  drawDots(pen.playerKicks, 60, '#93c5fd');
  ctx.fillStyle = '#fca5a5';
  ctx.fillText('RED', 544, 94);
  drawDots(pen.aiKicks, 88, '#fca5a5');
  ctx.fillStyle = '#e2e8f0';
  ctx.textAlign = 'center';
  ctx.font = '800 19px Arial, sans-serif';
  const instruction = pen.stage === 'aim'
    ? '← → aim  •  ↑ ↓ height  •  hold SPACE for power, release to shoot'
    : pen.stage === 'runup'
      ? 'RED shoot next — press ←  ↓  → to dive!'
      : pen.result;
  ctx.fillText(instruction, VIEW.width / 2, 132);
  drawParticles(ctx, state);
  drawBanner(ctx, state);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  return {
    draw(state, view) {
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      if (state.phase === PHASE_PENALTIES) {
        drawPenaltyScene(ctx, state);
        return;
      }
      drawCrowd(ctx, state);
      drawPitch(ctx);
      for (const player of state.players) drawPlayerShadow(ctx, player);
      const sorted = [...state.players].sort((a, b) => a.y - b.y);
      for (const player of sorted) drawPlayer(ctx, state, player);
      drawBall(ctx, state);
      drawParticles(ctx, state);
      drawScoreboard(ctx, state);
      drawStaminaAndPower(ctx, state);
      drawTouchControls(ctx, state);
      drawBanner(ctx, state);
      if (view.screen === 'menu') drawMenu(ctx, state, view.pointer);
      if (view.screen === 'paused') {
        ctx.fillStyle = 'rgba(2,6,23,0.6)';
        ctx.fillRect(0, 0, VIEW.width, VIEW.height);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 52px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('PAUSED', VIEW.width / 2, 340);
        ctx.font = '700 20px Arial, sans-serif';
        ctx.fillText('Press P to resume', VIEW.width / 2, 384);
      }
      if (state.phase === PHASE_END) drawEnd(ctx, state, view.pointer);
    },
  };
}

export function pointInButton(point, button) {
  return point.x >= button.x && point.x <= button.x + button.width
    && point.y >= button.y && point.y <= button.y + button.height;
}
