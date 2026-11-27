// Sound, synthesized live with WebAudio: no audio files, no network, nothing to load.
// Short blips for jumps and corn, a thud for stumbles, a descending wail when the farmer
// grabs the turkey, fanfares for a cleared stage and for the escape, and a small bass
// loop that trots along while the turkey runs. Everything waits for the first gesture:
// the context is created unlocked only when the player first presses a key or taps.

const MELODY = [523, 659, 784, 1047, 784, 659, 523, 587];
const BASS = [131, 165, 196, 165];

export function createAudio() {
  let context = null;
  let muted = false;
  let musicTimer = null;
  let musicStep = 0;

  function ensure() {
    if (context === null) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    }
    if (context.state === 'suspended') void context.resume();
    return context;
  }

  /** A single note: a triangle wave that slides from `from` to `to` over `seconds`. */
  function note(from, to, seconds, when, volume) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const start = ctx.currentTime + when;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  /** A short noise burst through a low pass, for thuds and flaps. */
  function thud(when, volume, cutoff) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const start = ctx.currentTime + when;
    const length = Math.floor(ctx.sampleRate * 0.12);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(start);
  }

  function startMusic() {
    if (musicTimer !== null || muted) return;
    ensure();
    musicTimer = window.setInterval(() => {
      if (muted) return;
      const step = musicStep % 8;
      note(BASS[Math.floor(step / 2) % 4], BASS[Math.floor(step / 2) % 4], 0.16, 0, 0.05);
      if (step % 2 === 0) note(MELODY[step], MELODY[step], 0.14, 0, 0.035);
      musicStep += 1;
    }, 190);
  }

  function stopMusic() {
    if (musicTimer !== null) {
      window.clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  return {
    /** Call on the first gesture so later sounds are allowed to play. */
    unlock() {
      ensure();
    },
    setMuted(next) {
      muted = next;
      if (muted) stopMusic();
    },
    isMuted() {
      return muted;
    },
    startMusic,
    stopMusic,
    click() {
      note(660, 660, 0.06, 0, 0.08);
    },
    jump() {
      note(300, 640, 0.14, 0, 0.1);
      thud(0, 0.05, 900);
    },
    corn() {
      note(880, 1320, 0.09, 0, 0.09);
    },
    gold() {
      note(784, 784, 0.08, 0, 0.1);
      note(988, 988, 0.08, 0.07, 0.1);
      note(1319, 1319, 0.14, 0.14, 0.1);
    },
    feather() {
      note(1047, 1568, 0.16, 0, 0.09);
    },
    stumble() {
      thud(0, 0.22, 500);
      note(220, 110, 0.16, 0, 0.12);
    },
    hit() {
      note(440, 110, 0.3, 0, 0.16);
      thud(0, 0.2, 700);
    },
    caught() {
      note(392, 98, 0.7, 0, 0.16);
      note(311, 78, 0.7, 0.12, 0.12);
    },
    clear() {
      [523, 659, 784, 1047].forEach((pitch, i) => note(pitch, pitch, 0.16, i * 0.09, 0.11));
    },
    escape() {
      [523, 659, 784, 1047, 784, 1047, 1319].forEach((pitch, i) => note(pitch, pitch, 0.2, i * 0.11, 0.12));
    },
  };
}
