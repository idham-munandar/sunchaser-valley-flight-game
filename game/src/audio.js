// Sunchaser Valley — sound from oscillators only: a puttering engine
// whose note follows the throttle, a chime for a ring flown through, a
// thud for a crash and a small fanfare for a landing. No audio files;
// everything is synthesised, and everything is wrapped so a browser
// that refuses audio simply plays the game in silence.

export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, muted = false;
  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      return true;
    } catch {
      return false;
    }
  }
  function blip(freq, at, dur, type = 'sine', vol = 0.16) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime + at);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + dur);
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + at);
    o.stop(ctx.currentTime + at + dur + 0.02);
  }
  return {
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume(); },
    setMuted(m) { muted = m; if (engineGain) engineGain.gain.value = 0; },
    isMuted() { return muted; },
    update(plane) {
      if (!ctx || !engineOsc) return;
      const target = muted ? 0 : 0.015 + plane.throttle * 0.05;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.1);
      engineOsc.frequency.setTargetAtTime(48 + plane.throttle * 66 + plane.speed * 0.24, ctx.currentTime, 0.1);
    },
    ring(centred) {
      blip(880, 0, 0.22); blip(1318, 0.07, 0.3);
      if (centred) blip(1760, 0.14, 0.34);
    },
    crash() { blip(70, 0, 0.7, 'square', 0.22); blip(46, 0.05, 0.9, 'sawtooth', 0.18); },
    landed() { blip(523, 0, 0.2); blip(659, 0.12, 0.2); blip(784, 0.24, 0.42); },
    click() { blip(660, 0, 0.08, 'triangle', 0.1); },
  };
}
