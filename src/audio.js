// Journey Through Hollow Log - procedural music and sound effects (Web Audio, no files).
window.HL = window.HL || {};
(() => {
  const HL = window.HL;
  let ac = null, master, musicGain, sfxGain, noiseBuf;
  let muted = localStorage.getItem('hl_muted') === '1';
  let mood = 'calm';
  let nextTime = 0, step = 0, melodyIdx = 3;

  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // Calm: C - Am - F - G in a major pentatonic. Tense: A minor with a pulsing low bass.
  const calmChords = [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]];
  const calmScale = [60, 62, 64, 67, 69, 72, 74, 76];
  const tenseChords = [[45, 48, 52], [45, 48, 52], [41, 44, 48], [40, 44, 47]];
  const tenseScale = [57, 59, 60, 64, 65, 69, 71, 72];

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    ac = new Ctx();
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ac.destination);
    musicGain = ac.createGain(); musicGain.gain.value = 0.35; musicGain.connect(master);
    sfxGain = ac.createGain(); sfxGain.gain.value = 0.6; sfxGain.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    nextTime = ac.currentTime + 0.1;
    setInterval(schedule, 40);
  }

  function note(freq, t, dur, type, vol, dest, o = {}) {
    const osc = ac.createOscillator(), g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + (o.attack || 0.012));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    if (o.lp) {
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp;
      g.connect(f); f.connect(dest);
    } else g.connect(dest);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  function noise(t, dur, vol, lp) {
    const src = ac.createBufferSource(); src.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(sfxGain);
    src.start(t); src.stop(t + dur + 0.02);
  }

  function schedule() {
    if (!ac || ac.state !== 'running') return;
    if (nextTime < ac.currentTime) nextTime = ac.currentTime + 0.05;
    while (nextTime < ac.currentTime + 0.25) {
      const tense = mood === 'tense';
      const spb = 60 / (tense ? 116 : 84) / 2; // length of an eighth note
      const bar = Math.floor(step / 8) % 4, beat = step % 8;
      const t = nextTime;
      if (!tense) {
        const ch = calmChords[bar];
        if (beat === 0) note(mtof(ch[0]), t, spb * 7.5, 'sine', 0.22, musicGain, { attack: 0.05 });
        if (beat % 2 === 0) note(mtof(ch[(beat / 2) % 3] + 12), t, spb * 1.8, 'triangle', 0.06, musicGain);
        if (Math.random() < (beat % 2 === 0 ? 0.6 : 0.2)) {
          melodyIdx = clamp(melodyIdx + Math.floor(Math.random() * 5) - 2, 0, calmScale.length - 1);
          note(mtof(calmScale[melodyIdx] + 12), t, spb * 2.5, 'triangle', 0.085, musicGain);
        }
      } else {
        const ch = tenseChords[bar];
        note(mtof(ch[0] - 12), t, spb * 0.9, 'sawtooth', 0.13, musicGain, { lp: 480 });
        if (beat === 0 || beat === 3 || beat === 6) note(mtof(ch[1] + 12), t, spb * 0.8, 'square', 0.03, musicGain, { lp: 1600 });
        if (beat % 4 === 0) note(90, t, 0.16, 'sine', 0.3, musicGain, { slideTo: 40 });
        if (Math.random() < 0.3) {
          melodyIdx = clamp(melodyIdx + Math.floor(Math.random() * 5) - 2, 0, tenseScale.length - 1);
          note(mtof(tenseScale[melodyIdx] + 12), t, spb * 1.5, 'triangle', 0.06, musicGain);
        }
      }
      nextTime += spb; step++;
    }
  }

  const SFX = {
    jump: t => note(300, t, 0.13, 'square', 0.05, sfxGain, { slideTo: 640, lp: 2200 }),
    berry: t => { note(880, t, 0.08, 'sine', 0.14, sfxGain); note(1320, t + 0.06, 0.12, 'sine', 0.12, sfxGain); },
    hurt: t => note(420, t, 0.45, 'sawtooth', 0.12, sfxGain, { slideTo: 70, lp: 1400 }),
    crumble: t => { noise(t, 0.35, 0.5, 900); note(120, t, 0.2, 'sine', 0.3, sfxGain, { slideTo: 50 }); },
    splash: t => noise(t, 0.3, 0.3, 1800),
    stomp: t => note(240, t, 0.15, 'square', 0.08, sfxGain, { slideTo: 90, lp: 1500 }),
    checkpoint: t => [523, 659, 784, 1047].forEach((f, i) => note(f, t + i * 0.07, 0.25, 'triangle', 0.1, sfxGain)),
    key: t => [784, 988, 1175, 1568].forEach((f, i) => note(f, t + i * 0.06, 0.22, 'sine', 0.12, sfxGain)),
    door: t => { note(110, t, 0.7, 'triangle', 0.25, sfxGain, { slideTo: 220 }); noise(t, 0.5, 0.15, 500); },
    tick: t => note(1046, t, 0.07, 'sine', 0.1, sfxGain),
    snap: t => { note(500, t, 0.25, 'square', 0.06, sfxGain, { slideTo: 120, lp: 1800 }); noise(t, 0.12, 0.2, 3000); },
    solve: t => [523, 659, 784, 1047, 1319].forEach((f, i) => note(f, t + i * 0.09, 0.35, 'triangle', 0.11, sfxGain)),
    talk: t => note(520 + Math.random() * 120, t, 0.04, 'square', 0.025, sfxGain, { lp: 1800 }),
    life: t => [659, 784, 1047, 1319, 1568].forEach((f, i) => note(f, t + i * 0.08, 0.3, 'sine', 0.12, sfxGain)),
    win: t => [523, 659, 784, 659, 784, 1047].forEach((f, i) => note(f, t + i * 0.14, 0.4, 'triangle', 0.12, sfxGain)),
    locked: t => { note(180, t, 0.1, 'square', 0.06, sfxGain, { lp: 900 }); note(150, t + 0.1, 0.12, 'square', 0.06, sfxGain, { lp: 900 }); },
  };

  HL.audio = {
    init,
    sfx(name) { if (ac && ac.state === 'running' && SFX[name]) SFX[name](ac.currentTime + 0.005); },
    setMood(m) { mood = m; },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      localStorage.setItem('hl_muted', muted ? '1' : '0');
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.8, ac.currentTime, 0.05);
    },
  };
})();
