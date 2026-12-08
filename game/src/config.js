// Pocket Pitch Clash — shared tuning: pitch geometry, team kits, player roles and match rules.
// Every other module reads its numbers from here so the whole game stays in balance.

export const VIEW = { width: 1280, height: 720 };

export const PITCH = {
  left: 96,
  right: 1184,
  top: 118,
  bottom: 602,
  goalTop: 312,
  goalBottom: 408,
  goalDepth: 30,
  boxWidth: 168,
  boxTop: 222,
  boxBottom: 498,
  sixWidth: 64,
  sixTop: 282,
  sixBottom: 438,
  centreX: 640,
  centreY: 360,
  centreRadius: 74,
  penaltySpotX: 118,
};

export const MATCH = {
  durationSeconds: 90,
  goalCelebrationSeconds: 2.4,
  kickoffPauseSeconds: 1.0,
  penaltyRounds: 5,
  stepSeconds: 1 / 60,
};

export const BALL = {
  radius: 9,
  friction: 0.55,
  passSpeed: 470,
  shotSpeedMin: 520,
  shotSpeedMax: 980,
  dribbleOffset: 20,
  loosePickupSpeed: 340,
};

export const PLAYER = {
  radius: 14,
  walkSpeed: 188,
  sprintSpeed: 272,
  keeperSpeed: 215,
  tackleRange: 30,
  tackleCooldown: 0.85,
  staminaDrain: 0.34,
  staminaRegen: 0.16,
  controlSwitchCooldown: 0.25,
};

export const TEAMS = [
  {
    id: 0,
    name: 'BLUE',
    short: 'BLU',
    kit: '#2563eb',
    kitDark: '#1e40af',
    trim: '#f8fafc',
    skin: '#f2c79b',
    hair: '#3b2a20',
    attacksRight: true,
  },
  {
    id: 1,
    name: 'RED',
    short: 'RED',
    kit: '#dc2626',
    kitDark: '#991b1b',
    trim: '#fef3c7',
    skin: '#c98d5f',
    hair: '#171310',
    attacksRight: false,
  },
];

// Home spots are fractions of the pitch for the team attacking right; the other team mirrors x.
export const ROLES = [
  { role: 'GK', number: 1, homeX: 0.035, homeY: 0.5, keeper: true },
  { role: 'DF', number: 4, homeX: 0.22, homeY: 0.5, keeper: false },
  { role: 'MF', number: 8, homeX: 0.4, homeY: 0.32, keeper: false },
  { role: 'FW', number: 9, homeX: 0.44, homeY: 0.66, keeper: false },
];

export const DIFFICULTY = {
  basePress: 0.55,
  latePressBoost: 0.3,
  losingPressBoost: 0.18,
  keeperReactionSeconds: 0.23,
  keeperDiveReach: 44,
};

export function pitchPoint(fractionX, fractionY, attacksRight) {
  const x = attacksRight
    ? PITCH.left + fractionX * (PITCH.right - PITCH.left)
    : PITCH.right - fractionX * (PITCH.right - PITCH.left);
  const y = PITCH.top + fractionY * (PITCH.bottom - PITCH.top);
  return { x, y };
}

export function goalCentreX(attacksRight) {
  return attacksRight ? PITCH.right : PITCH.left;
}

export function ownGoalCentreX(attacksRight) {
  return attacksRight ? PITCH.left : PITCH.right;
}

export function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}
