export type SoundType =
  | 'clack'
  | 'launch'
  | 'explosion'
  | 'freeze'
  | 'fall'
  | 'shield'
  | 'win';

let audioCtx: AudioContext | null = null;
let bgmGainNode: GainNode | null = null;
let bgmTimer: number | null = null;
let bgmEnabled = true;
let bgmStep = 0;

// Gentle pentatonic ambient progression (frequencies in Hz)
const CHORDS: number[][] = [
  [261.63, 329.63, 392.0], // C major
  [220.0, 261.63, 329.63], // A minor
  [174.61, 220.0, 261.63], // F major
  [196.0, 246.94, 293.66], // G major
];

const MELODY: (number | null)[] = [
  523.25,
  null,
  659.25,
  587.33,
  523.25,
  null,
  440.0,
  392.0,
  349.23,
  null,
  440.0,
  523.25,
  392.0,
  null,
  493.88,
  587.33,
];

function ensureAudio(): AudioContext | null {
  if (!audioCtx) {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (AC) {
      audioCtx = new AC();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function scheduleBgmTick(): void {
  if (!bgmEnabled || !audioCtx || !bgmGainNode) return;
  if (audioCtx.state === 'suspended') return;

  const now = audioCtx.currentTime;
  const stepInBar = bgmStep % 4;
  const chordIdx = Math.floor(bgmStep / 4) % CHORDS.length;

  // Soft pad chord on beat 0 of each 4-step bar
  if (stepInBar === 0) {
    const chord = CHORDS[chordIdx];
    chord.forEach((freq) => {
      if (!audioCtx || !bgmGainNode) return;
      const osc = audioCtx.createOscillator();
      const noteGain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      noteGain.gain.setValueAtTime(0.0001, now);
      noteGain.gain.linearRampToValueAtTime(0.18, now + 0.35);
      noteGain.gain.exponentialRampToValueAtTime(0.001, now + 2.35);

      osc.connect(noteGain);
      noteGain.connect(bgmGainNode);
      osc.start(now);
      osc.stop(now + 2.4);
    });
  }

  // Soft gentle pentatonic chime
  const melodyNote = MELODY[bgmStep % MELODY.length];
  if (melodyNote) {
    const osc = audioCtx.createOscillator();
    const noteGain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(melodyNote, now);

    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.linearRampToValueAtTime(0.12, now + 0.04);
    noteGain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);

    osc.connect(noteGain);
    noteGain.connect(bgmGainNode);
    osc.start(now);
    osc.stop(now + 0.8);
  }

  bgmStep = (bgmStep + 1) % 16;
}

export function startBgm(enabled: boolean): void {
  bgmEnabled = enabled;
  try {
    const ctx = ensureAudio();
    if (!ctx) return;

    if (!bgmGainNode) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(640, ctx.currentTime);

      bgmGainNode = ctx.createGain();
      bgmGainNode.gain.setValueAtTime(enabled ? 0.035 : 0.0, ctx.currentTime);
      bgmGainNode.connect(filter);
      filter.connect(ctx.destination);
    } else {
      bgmGainNode.gain.setTargetAtTime(
        enabled ? 0.035 : 0.0,
        ctx.currentTime,
        0.1
      );
    }

    if (enabled && bgmTimer === null) {
      scheduleBgmTick();
      bgmTimer = window.setInterval(scheduleBgmTick, 620);
    }
  } catch {
    // Ignore audio context errors on restricted browsers
  }
}

export function setBgmEnabled(enabled: boolean): void {
  bgmEnabled = enabled;
  if (enabled) {
    startBgm(true);
  } else {
    if (bgmTimer !== null) {
      window.clearInterval(bgmTimer);
      bgmTimer = null;
    }
    if (audioCtx && bgmGainNode) {
      bgmGainNode.gain.setTargetAtTime(0.0, audioCtx.currentTime, 0.08);
    }
  }
}

export function playSound(
  type: SoundType,
  soundOn: boolean,
  intensity = 1.0
): void {
  if (!soundOn) return;
  try {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (type === 'clack') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const baseFreq = 750 + Math.min(500, intensity * 350);
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.055);

      const vol = Math.min(0.45, 0.1 + intensity * 0.25);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    } else if (type === 'launch') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.12);

      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === 'explosion') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.35);

      gain.gain.setValueAtTime(0.38, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    } else if (type === 'freeze') {
      [1200, 1650].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.05);
        gain.gain.setValueAtTime(0.15, now + idx * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.05);
        osc.stop(now + idx * 0.05 + 0.26);
      });
    } else if (type === 'fall') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.32);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (type === 'shield') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.22);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (type === 'win') {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.2, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.42);
      });
    }
  } catch {
    // Ignore audio context errors on restricted browsers
  }
}
