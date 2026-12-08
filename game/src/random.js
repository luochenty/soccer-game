// Pocket Pitch Clash — tiny seeded random source so screenshot scenes and tests replay exactly,
// plus the small numeric helpers the simulation shares.

export function createRng(seed) {
  let state = (seed >>> 0) || 1;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(min, max) {
      return min + this.next() * (max - min);
    },
    pick(items) {
      return items[Math.floor(this.next() * items.length) % items.length];
    },
    chance(probability) {
      return this.next() < probability;
    },
  };
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

export function moveToward(current, target, maxStep) {
  if (current < target) return Math.min(target, current + maxStep);
  return Math.max(target, current - maxStep);
}
