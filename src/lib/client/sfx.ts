"use client";
/**
 * Chiptune sound effects and music, synthesized with WebAudio (no audio files to license).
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

// ── Background music: a tiny looping chiptune sequencer ──
let musicTimer: ReturnType<typeof setInterval> | null = null;
let musicStep = 0;
const TRACKS = {
  hub: { bpm: 96, lead: [72, 0, 76, 79, 77, 0, 76, 74, 72, 0, 74, 76, 74, 0, 0, 0, 69, 0, 72, 76, 74, 0, 72, 71, 72, 0, 0, 0, 0, 0, 0, 0], bass: [48, 48, 55, 55, 53, 53, 50, 50] },
  battle: { bpm: 140, lead: [69, 72, 76, 72, 69, 72, 77, 76, 74, 71, 67, 71, 74, 76, 74, 71, 69, 72, 76, 81, 79, 76, 72, 69, 71, 74, 76, 74, 72, 71, 69, 0], bass: [45, 45, 52, 52, 43, 43, 50, 50] },
} as const;

export function startMusic(track: keyof typeof TRACKS) {
  stopMusic();
  if (getPrefs().musicMuted || typeof window === "undefined") return;
  const t = TRACKS[track];
  const stepDur = 60 / t.bpm / 2;
  musicStep = 0;
  musicTimer = setInterval(() => {
    if (getPrefs().musicMuted) return stopMusic();
    const n = t.lead[musicStep % t.lead.length];
    if (n) tone(NOTE(n), 0, stepDur * 0.9, "square", 0.08);
    if (musicStep % 4 === 0) tone(NOTE(t.bass[(musicStep / 4) % t.bass.length]), 0, stepDur * 3.5, "triangle", 0.14);
    musicStep++;
  }, stepDur * 1000);
}

export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
}

/** Recorded sound clips in /public/sounds (ogg + mp3 so every browser can play one). */
const clipCache = new Map<string, HTMLAudioElement>();
export function playClip(name: "epic-answer" | "ph-burger", volume = 0.5) {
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
