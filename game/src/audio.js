// Pocket Pitch Clash — all sound is synthesised live with WebAudio: kicks, whistles, crowd
// swells and goal celebrations. No audio files, so the game stays a handful of text files.

let context = null;
let master = null;
let crowdGain = null;
let crowdSource = null;
let muted = false;

function ensureContext() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return context;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  context = new AudioCtor();
  master = context.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(context.destination);
  startCrowdBed();
  return context;
}

function noiseBuffer(seconds) {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function startCrowdBed() {
  const source = context.createBufferSource();
  source.buffer = noiseBuffer(2);
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  filter.Q.value = 0.6;
  crowdGain = context.createGain();
  crowdGain.gain.value = 0.018;
  source.connect(filter);
  filter.connect(crowdGain);
  crowdGain.connect(master);
  source.start();
  crowdSource = source;
}

function tone({ type = 'sine', from = 440, to = null, seconds = 0.15, gain = 0.2, delay = 0 }) {
  if (!ensureContext()) return;
  const start = context.currentTime + delay;
  const osc = context.createOscillator();
  const amp = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + seconds);
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(gain, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.001, start + seconds);
  osc.connect(amp);
  amp.connect(master);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

function noiseBurst({ seconds = 0.2, gain = 0.25, frequency = 1200, delay = 0, type = 'bandpass' }) {
  if (!ensureContext()) return;
  const start = context.currentTime + delay;
  const source = context.createBufferSource();
  source.buffer = noiseBuffer(Math.max(0.05, seconds));
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  const amp = context.createGain();
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(gain, start + 0.02);
  amp.gain.exponentialRampToValueAtTime(0.001, start + seconds);
  source.connect(filter);
  filter.connect(amp);
  amp.connect(master);
  source.start(start);
  source.stop(start + seconds + 0.05);
}

export function unlockAudio() {
  ensureContext();
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
}

export function isMuted() {
  return muted;
}

export function playKick(power = 0.5) {
  tone({ type: 'sine', from: 150 + power * 60, to: 55, seconds: 0.12, gain: 0.32 });
  noiseBurst({ seconds: 0.06, gain: 0.1 + power * 0.12, frequency: 700 });
}

export function playPass() {
  tone({ type: 'triangle', from: 240, to: 140, seconds: 0.08, gain: 0.16 });
}

export function playTackle() {
  noiseBurst({ seconds: 0.12, gain: 0.2, frequency: 500, type: 'lowpass' });
  tone({ type: 'square', from: 110, to: 70, seconds: 0.09, gain: 0.08 });
}

export function playPost() {
  tone({ type: 'square', from: 880, to: 860, seconds: 0.35, gain: 0.12 });
  tone({ type: 'sine', from: 1320, to: 1300, seconds: 0.3, gain: 0.07 });
}

export function playWhistle(blasts = 1) {
  for (let i = 0; i < blasts; i += 1) {
    tone({ type: 'square', from: 2350, to: 2280, seconds: blasts > 1 ? 0.16 : 0.32, gain: 0.05, delay: i * 0.22 });
  }
}

export function playCrowdCheer(big = false) {
  noiseBurst({ seconds: big ? 2.2 : 1.1, gain: big ? 0.5 : 0.28, frequency: 1100 });
  noiseBurst({ seconds: big ? 1.8 : 0.9, gain: 0.2, frequency: 1700, delay: 0.08 });
  if (crowdGain && context) {
    const now = context.currentTime;
    crowdGain.gain.cancelScheduledValues(now);
    crowdGain.gain.setValueAtTime(crowdGain.gain.value, now);
    crowdGain.gain.linearRampToValueAtTime(big ? 0.14 : 0.08, now + 0.15);
    crowdGain.gain.exponentialRampToValueAtTime(0.018, now + (big ? 3 : 1.6));
  }
}

export function playCrowdGroan() {
  tone({ type: 'sawtooth', from: 220, to: 150, seconds: 0.5, gain: 0.05 });
  noiseBurst({ seconds: 0.7, gain: 0.16, frequency: 600 });
}

export function playGoalHorn() {
  tone({ type: 'sawtooth', from: 392, seconds: 0.5, gain: 0.12 });
  tone({ type: 'sawtooth', from: 523, seconds: 0.5, gain: 0.1, delay: 0.05 });
  tone({ type: 'sawtooth', from: 659, seconds: 0.7, gain: 0.1, delay: 0.1 });
}

export function playUiClick() {
  tone({ type: 'triangle', from: 620, to: 480, seconds: 0.07, gain: 0.12 });
}

export function playSave() {
  noiseBurst({ seconds: 0.16, gain: 0.3, frequency: 900 });
  playCrowdCheer(false);
}

export function playBounce() {
  tone({ type: 'sine', from: 180, to: 90, seconds: 0.07, gain: 0.1 });
}

export function stopCrowdBed() {
  if (crowdSource) {
    try { crowdSource.stop(); } catch { /* already stopped */ }
    crowdSource = null;
  }
}
