// Web Audio sound effects + speech, all synthesized (no audio files). Every call respects the mute toggle.
import { isMuted } from "./golf";

let ctx: AudioContext | null = null;

/** Call synchronously inside a tap handler so iOS/Android allow audio later in the same flow. */
export function primeAudio() {
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null;
  }
}

function ac(): AudioContext | null {
  if (isMuted()) return null;
  primeAudio();
  return ctx;
}

export function beep(times = 3) {
  const c = ac();
  if (!c) return;
  for (let i = 0; i < times; i++) {
    const t = c.currentTime + i * 0.35;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "square";
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + 0.3);
  }
}

export function airHorn() {
  const c = ac();
  if (!c) return;
  const blasts = [0, 0.55, 1.1];
  blasts.forEach((start, bi) => {
    const t = c.currentTime + start;
    const dur = bi === 2 ? 0.9 : 0.42;
    const g = c.createGain();
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 2400;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.03);
    g.gain.setValueAtTime(0.35, t + dur - 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g).connect(c.destination);
    [233, 311, 370, 466].forEach((freq) => {
      const o = c.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(freq * 0.94, t);
      o.frequency.linearRampToValueAtTime(freq, t + 0.06);
      o.connect(f);
      o.start(t);
      o.stop(t + dur + 0.02);
    });
  });
}

export function cheer(seconds = 3.2) {
  const c = ac();
  if (!c) return;
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const tt = i / c.sampleRate;
      // crowd "roar": noise with slow random swells
      const swell = 0.55 + 0.45 * Math.sin(tt * 7.3 + ch) * Math.sin(tt * 2.1 + 1.3);
      data[i] = (Math.random() * 2 - 1) * swell;
    }
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1100;
  bp.Q.value = 0.7;
  const g = c.createGain();
  const t = c.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.5, t + 0.4);
  g.gain.setValueAtTime(0.5, t + seconds - 1);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  src.connect(bp).connect(g).connect(c.destination);
  src.start(t);
}

export function speak(text: string) {
  if (isMuted() || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 1;
  window.speechSynthesis.speak(u);
}
