"use client";
/**
 * Sound effects (chiptune) and background music (original moody synth tracks), synthesized with WebAudio —
 * no audio files to license.
 * Respects the mute preferences in prefs.ts.
 */
import type { Tier } from "@/lib/game/config";
import { getPrefs } from "./prefs";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.25;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

type Wave = OscillatorType;
function tone(freq: number, start: number, dur: number, wave: Wave = "square", vol = 0.5, slideTo?: number) {
  const a = audio();
  if (!a || !master) return;
  const t0 = a.currentTime + start;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(start: number, dur: number, vol = 0.3, highpass = 800) {
  const a = audio();
  if (!a || !master) return;
  const t0 = a.currentTime + start;
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = "highpass";
  f.frequency.value = highpass;
  const g = a.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0);
}

const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

const SOUNDS = {
  click: () => tone(880, 0, 0.05, "square", 0.2),
  select: () => { tone(660, 0, 0.06, "square", 0.25); tone(990, 0.05, 0.08, "square", 0.25); },
  dice: () => { for (let i = 0; i < 6; i++) { noise(i * 0.06, 0.04, 0.25, 2000); tone(300 + Math.random() * 500, i * 0.06, 0.04, "square", 0.15); } },
  correct: () => { tone(NOTE(72), 0, 0.08); tone(NOTE(76), 0.08, 0.08); tone(NOTE(79), 0.16, 0.18); },
  wrong: () => { tone(220, 0, 0.18, "sawtooth", 0.3, 110); tone(160, 0.15, 0.25, "sawtooth", 0.3, 80); },
  tick: () => tone(1200, 0, 0.03, "square", 0.12),
  levelUp: () => [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => tone(NOTE(n), i * 0.07, 0.14, "square", 0.35)),
  hit: () => { noise(0, 0.08, 0.35, 600); tone(140, 0, 0.08, "square", 0.25, 70); },
  crit: () => { noise(0, 0.14, 0.5, 300); tone(300, 0, 0.12, "sawtooth", 0.35, 60); },
  heal: () => { tone(NOTE(76), 0, 0.1, "triangle", 0.4); tone(NOTE(83), 0.08, 0.16, "triangle", 0.4); },
  spell: () => tone(400, 0, 0.25, "triangle", 0.35, 1400),
  victory: () => [67, 67, 67, 72, 0, 76, 72, 79].forEach((n, i) => n && tone(NOTE(n), i * 0.11, 0.16, "square", 0.35)),
  defeat: () => [67, 63, 60, 55].forEach((n, i) => tone(NOTE(n), i * 0.22, 0.28, "triangle", 0.4)),
  flash: () => { tone(200, 0, 0.4, "sawtooth", 0.3, 1600); noise(0.1, 0.4, 0.2, 3000); },
  equip: () => { noise(0, 0.05, 0.3, 1500); tone(520, 0.03, 0.08, "square", 0.25); },
  salvage: () => { noise(0, 0.2, 0.3, 400); tone(300, 0, 0.2, "triangle", 0.3, 120); },
  upgrade: () => { tone(NOTE(72), 0, 0.08); tone(NOTE(79), 0.07, 0.08); tone(NOTE(84), 0.14, 0.2); },
};

export type SoundName = keyof typeof SOUNDS;

export function play(name: SoundName) {
  if (getPrefs().muted) return;
  try {
    SOUNDS[name]();
  } catch {}
}

/** Loot reveal fanfare that gets more dramatic with rarity. */
export function playLoot(tier: Tier) {
  if (getPrefs().muted) return;
  const seqs: Record<Tier, number[]> = {
    common: [72, 76],
    uncommon: [72, 76, 79],
    rare: [72, 76, 79, 84],
    epic: [67, 72, 76, 79, 84, 88],
    legendary: [60, 64, 67, 72, 76, 79, 84, 88, 91],
    mythic: [60, 63, 67, 72, 75, 79, 84, 87, 91, 96],
    lasauge: [48, 55, 60, 64, 67, 72, 76, 79, 84, 88, 91, 96, 100, 103, 108],
  };
  const seq = seqs[tier];
  seq.forEach((n, i) => tone(NOTE(n), i * 0.06, 0.14, i % 2 ? "triangle" : "square", 0.35));
  if (tier === "legendary" || tier === "mythic" || tier === "lasauge") {
    noise(seq.length * 0.06, 0.5, 0.25, 4000);
    tone(NOTE(seq[seq.length - 1]), seq.length * 0.06, 0.6, "triangle", 0.4);
  }
}

// ── Background music: original moody synth tracks (tactical "menu" vibe), scheduled on the audio clock ──
interface Track {
  bpm: number;
  /** one chord (MIDI notes) per bar */
  chords: number[][];
  /** bass root per bar */
  bass: number[];
  /** 16 steps per bar: 1 = kick, 2 = snare, 3 = kick+snare; hats on every `hat` steps */
  drums: number[];
  hat: number;
  /** bass rhythm: 16 steps (1 = note) */
  bassRhythm: number[];
  /** arpeggio pattern over the chord tones (indexes, -1 = rest), 16 steps */
  arp: number[];
  padVol: number;
  cutoff: number;
  /** arpeggio every bar (otherwise every other 4 bars) */
  arpAlways?: boolean;
  /** short brass-like chord stabs, 16 steps (1 = stab) */
  stabs?: number[];
  /** deep war-drum toms, 16 steps (1 = hit) */
  toms?: number[];
}
export type MusicTrack = "hub" | "battle" | "live";
const TRACKS: Record<MusicTrack, Track> = {
  // D minor: Dm – Bb – F – C, slow and tense
  // C minor, slow and tactical: Cm – Ab – Eb – Bb – Cm – Ab – Fm – G — dark pads, brass stabs, war drums
  hub: {
    bpm: 92,
    chords: [[60, 63, 67], [56, 60, 63], [55, 58, 63], [58, 62, 65], [60, 63, 67], [56, 60, 63], [53, 56, 60], [55, 59, 62]],
    bass: [36, 32, 39, 34, 36, 32, 29, 31],
    drums: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
    hat: 8,
    bassRhythm: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0],
    arp: [2, -1, -1, -1, 1, -1, -1, -1, 0, -1, -1, -1, 1, -1, -1, -1],
    padVol: 0.05,
    cutoff: 800,
    stabs: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    toms: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1],
  },
  // A minor: Am – F – G – Em, driving
  battle: {
    bpm: 132,
    chords: [[69, 72, 76], [65, 69, 72], [67, 71, 74], [64, 67, 71]],
    bass: [33, 29, 31, 28],
    drums: [1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 1, 0, 2, 0, 0, 1],
    hat: 2,
    bassRhythm: [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1],
    arp: [0, 1, 2, 1, 0, 1, 2, 1, 0, 2, 1, 2, 0, -1, 2, -1],
    padVol: 0.035,
    cutoff: 1400,
    arpAlways: true,
  },
  // E Phrygian-ish: Em – F – Em – D, relentless — for live fights with friends
  live: {
    bpm: 150,
    chords: [[64, 67, 71], [65, 69, 72], [64, 67, 71], [62, 66, 69]],
    bass: [28, 29, 28, 26],
    drums: [1, 0, 1, 0, 2, 0, 1, 0, 1, 0, 1, 0, 2, 0, 2, 2],
    hat: 1,
    bassRhythm: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    arp: [0, 2, 1, 2, 0, 2, 1, 2, 0, 2, 1, 2, 0, 1, 2, 1],
    padVol: 0.04,
    cutoff: 1900,
    arpAlways: true,
  },
};

let musicTimer: ReturnType<typeof setInterval> | null = null;
let musicBus: GainNode | null = null;

function synth(a: AudioContext, out: AudioNode, freq: number, t: number, dur: number, opts: { wave: OscillatorType; vol: number; attack?: number; detune?: number; cutoff?: number }) {
  const g = a.createGain();
  const f = a.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = opts.cutoff ?? 2000;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(opts.vol, t + (opts.attack ?? 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  f.connect(g).connect(out);
  for (const d of opts.detune ? [-opts.detune, opts.detune] : [0]) {
    const o = a.createOscillator();
    o.type = opts.wave;
    o.frequency.value = freq;
    o.detune.value = d;
    o.connect(f);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}

function drum(a: AudioContext, out: AudioNode, kind: "kick" | "snare" | "hat" | "tom", t: number) {
  if (kind === "tom") {
    // deep war drum: a low pitched thump with a short noise skin
    const o = a.createOscillator();
    const g = a.createGain();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(55, t + 0.35);
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.55);
    return;
  }
  if (kind === "kick") {
    const o = a.createOscillator();
    const g = a.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.3);
    return;
  }
  const dur = kind === "hat" ? 0.04 : 0.15;
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = kind === "hat" ? "highpass" : "bandpass";
  f.frequency.value = kind === "hat" ? 7000 : 1800;
  const g = a.createGain();
  g.gain.setValueAtTime(kind === "hat" ? 0.06 : 0.22, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t);
}

let playing: MusicTrack | null = null;
let routeTrack: MusicTrack = "hub";
let overrideTrack: MusicTrack | null = null;
let unlocked = false;

/** Which track the current page wants (set by the music director in the game layout). */
export function setRouteMusic(track: MusicTrack) {
  routeTrack = track;
  applyMusic();
}
/** A screen inside a page (e.g. a duel fight overlay) can override the page's track; null to release. */
export function setMusicOverride(track: MusicTrack | null) {
  overrideTrack = track;
  applyMusic();
}
/** Browsers only allow sound after a tap/keypress: start the wanted track on the first one. */
export function unlockMusic() {
  if (unlocked || typeof window === "undefined") return;
  const go = () => {
    unlocked = true;
    window.removeEventListener("pointerdown", go);
    window.removeEventListener("keydown", go);
    applyMusic();
  };
  window.addEventListener("pointerdown", go);
  window.addEventListener("keydown", go);
}
export function applyMusic() {
  if (!unlocked) return;
  const want = overrideTrack ?? routeTrack;
  if (getPrefs().musicMuted) return stopMusic();
  if (playing === want && musicTimer) return;
  startMusic(want);
}

export function startMusic(track: MusicTrack) {
  stopMusic();
  if (getPrefs().musicMuted || typeof window === "undefined") return;
  playing = track;
  const a = audio();
  if (!a || !master) return;
  const t = TRACKS[track];
  musicBus = a.createGain();
  musicBus.gain.value = 0.9;
  musicBus.connect(master);
  const bus = musicBus;
  const step = 60 / t.bpm / 4; // 16th notes
  let next = a.currentTime + 0.1;
  let n = 0;
  // schedule ~150 ms ahead on the audio clock so timing never drifts
  musicTimer = setInterval(() => {
    if (getPrefs().musicMuted) return stopMusic();
    while (next < a.currentTime + 0.15) {
      const bar = Math.floor(n / 16) % t.chords.length;
      const s16 = n % 16;
      const chord = t.chords[bar];
      if (s16 === 0) for (const note of chord) synth(a, bus, NOTE(note - 12), next, step * 16, { wave: "sawtooth", vol: t.padVol, attack: 0.4, detune: 9, cutoff: t.cutoff });
      if (t.bassRhythm[s16]) synth(a, bus, NOTE(t.bass[bar]), next, step * 0.9, { wave: "sawtooth", vol: 0.12, cutoff: 420 });
      const ai = t.arp[s16];
      if (ai >= 0 && (t.arpAlways || (n >> 6) % 2 === 1)) synth(a, bus, NOTE(chord[ai] + 12), next, step * 1.6, { wave: "triangle", vol: 0.05, cutoff: 3000 });
      if (t.stabs?.[s16]) for (const note of chord) synth(a, bus, NOTE(note), next, step * 1.5, { wave: "sawtooth", vol: 0.035, attack: 0.01, detune: 6, cutoff: 1300 });
      if (t.toms?.[s16] && (n >> 4) % 2 === 1) drum(a, bus, "tom", next);
      const dr = t.drums[s16];
      if (dr & 1) drum(a, bus, "kick", next);
      if (dr & 2) drum(a, bus, "snare", next);
      if (s16 % t.hat === 0) drum(a, bus, "hat", next);
      next += step;
      n++;
    }
  }, 25);
}

export function stopMusic() {
  playing = null;
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
  if (musicBus && ctx) {
    const g = musicBus;
    g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15);
    setTimeout(() => g.disconnect(), 800);
  }
  musicBus = null;
}

/** Recorded sound clips in /public/sounds (ogg + mp3 so every browser can play one). */
const clipCache = new Map<string, HTMLAudioElement>();
export function playClip(name: "epic-answer" | "ph-burger" | "golf-club" | "ring" | "sauce" | "flag", volume = 0.5) {
  if (getPrefs().muted || typeof Audio === "undefined") return;
  try {
    let a = clipCache.get(name);
    if (!a) {
      a = new Audio();
      a.src = a.canPlayType('audio/ogg; codecs="opus"') ? `/sounds/${name}.ogg` : `/sounds/${name}.mp3`;
      a.preload = "auto";
      clipCache.set(name, a);
    }
    a.volume = volume;
    a.currentTime = 0;
    void a.play().catch(() => {});
  } catch {}
}
