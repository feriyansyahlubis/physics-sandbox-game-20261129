// All sound is synthesised with WebAudio — no audio files, no network. The context
// is created lazily on the first user gesture (browsers block audio before that),
// and every effect is a short oscillator/noise burst through a master gain.

/** Build the sound board. Call `unlock()` from a user gesture before playing. */
export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let noiseBuffer = null;

  function ensureContext() {
    if (context) return true;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return false;
      context = new AudioContextClass();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      const length = Math.floor(context.sampleRate * 0.5);
      noiseBuffer = context.createBuffer(1, length, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    } catch {
      return false;
    }
    return true;
  }

  /** Create the context (call from a click/keypress); safe to call repeatedly. */
  function unlock() {
    if (ensureContext() && context.state === 'suspended') context.resume();
  }

  function tone(frequency, duration, type, volume, slideTo) {
    if (!context || muted) return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  function noise(duration, volume, filterFrequency) {
    if (!context || muted) return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFrequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  return {
    unlock,
    get isMuted() { return muted; },
    toggleMute() { muted = !muted; return muted; },

    /** Short wooden knock; strength 0..1 scales the volume. */
    thud(strength) {
      const s = Math.min(1, Math.max(0.05, strength));
      tone(140 + s * 60, 0.09, 'triangle', 0.25 * s, 70);
      noise(0.06, 0.12 * s, 900);
    },

    /** Soft pop when a part is placed or a link is made. */
    pop() { tone(520, 0.08, 'sine', 0.18, 880); },

    /** Click for buttons and tool switches. */
    click() { tone(700, 0.05, 'square', 0.08, 500); },

    /** Deep boom with a noise burst for explosions. */
    boom() {
      tone(90, 0.5, 'sine', 0.5, 32);
      noise(0.45, 0.5, 700);
      noise(0.25, 0.3, 2400);
    },

    /** Springy boing for trampolines. */
    boing() { tone(180, 0.22, 'sine', 0.22, 620); },

    /** Rising arpeggio when a challenge is completed. */
    win() {
      [523, 659, 784, 1047].forEach((frequency, index) => {
        if (!context || muted) return;
        const now = context.currentTime + index * 0.11;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = 'triangle';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        oscillator.connect(gain);
        gain.connect(master);
        oscillator.start(now);
        oscillator.stop(now + 0.32);
      });
    },

    /** Low buzz when a challenge fails. */
    fail() { tone(220, 0.4, 'sawtooth', 0.14, 110); },
  };
}
