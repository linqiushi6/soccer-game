// Synthesised sound effects with WebAudio: no audio files, nothing fetched. The context
// is created on the first user gesture; every call before that is a silent no-op.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(frequency, seconds, type, volume, when = 0, slideTo = null) {
    if (!ensure() || muted) return;
    const start = context.currentTime + when;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo !== null) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.05);
  }

  function noise(seconds, volume, when = 0) {
    if (!ensure() || muted) return;
    const start = context.currentTime + when;
    const length = Math.floor(context.sampleRate * seconds);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
  }

  return {
    unlock() {
      ensure();
      if (context && context.state === 'suspended') context.resume().catch(() => {});
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    isMuted() {
      return muted;
    },
    click() {
      tone(660, 0.07, 'triangle', 0.25);
    },
    kick() {
      tone(150, 0.12, 'sine', 0.6, 0, 55);
      noise(0.05, 0.12);
    },
    whistle(times = 1) {
      for (let index = 0; index < times; index += 1) {
        tone(2350, 0.28, 'square', 0.12, index * 0.38);
        tone(2350, 0.28, 'square', 0.12, index * 0.38 + 0.05);
      }
    },
    goal() {
      noise(0.9, 0.3);
      tone(523, 0.16, 'triangle', 0.3, 0);
      tone(659, 0.16, 'triangle', 0.3, 0.12);
      tone(784, 0.3, 'triangle', 0.35, 0.24);
      tone(1047, 0.34, 'triangle', 0.3, 0.36);
    },
    save() {
      tone(880, 0.1, 'triangle', 0.25);
      tone(1175, 0.14, 'triangle', 0.25, 0.09);
    },
  };
}
