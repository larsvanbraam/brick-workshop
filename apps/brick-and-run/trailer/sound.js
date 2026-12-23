/*
 * The soundtrack, on the instruments of the game's radio (`packages/brick-audio`): nine bars and a half in A minor
 * at 108 beats a minute, and the sound of everything that is seen. Runs in a page of the game's server; gives a WAV
 * file in base64. `T(bar, beat, sixteenth)` is when something is.
 */
window.sound = async (folder) => {
  const { makeDesk, strike } = await import(folder + '/radio.ts');
  const BAR = 20 / 9,
    B = BAR / 4,
    S = B / 4,
    LEN = 9.5 * BAR + 0.1,
    R = 48000,
    ctx = new OfflineAudioContext(2, Math.ceil(LEN * R), R);
  const noise = ctx.createBuffer(1, R * 3, R);
  {
    const a = noise.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
  }
  const master = ctx.createDynamicsCompressor();
  Object.assign(master.threshold, { value: -11 });
  master.ratio.value = 4;
  master.attack.value = 0.004;
  master.release.value = 0.16;
  master.connect(ctx.destination);
  const mus = ctx.createGain(),
    fx = ctx.createGain();
  mus.gain.value = 1.5;
  fx.gain.value = 0.95;
  mus.connect(master);
  fx.connect(master);
  const desk = makeDesk(ctx, mus, noise),
    room = makeDesk(ctx, fx, noise);
  const n = (at, patch, midi, len, level = 1, loud = 1) =>
    strike(desk, { part: 'lead', patch, midi, length: len, level }, at, loud);
  const dr = (at, drum, level = 1, loud = 1.25) => strike(desk, { drum, level }, at, loud);
  // ---- effects
  const env = (at, peak, len, att = 0.003, to = fx, pan = 0) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(peak, at + att);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    if (pan) {
      const q = ctx.createStereoPanner();
      q.pan.value = pan;
      g.connect(q).connect(to);
    } else g.connect(to);
    return g;
  };
  const hiss = (at, len, peak, type, f0, f1, { q = 0.8, att = 0.003, wet = 0, pan = 0 } = {}) => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, at);
    f.frequency.exponentialRampToValueAtTime(f1, at + len);
    const g = env(at, peak, len, att, fx, pan);
    s.connect(f).connect(g);
    if (wet) {
      const w = ctx.createGain();
      w.gain.value = wet;
      g.connect(w).connect(room.wet);
    }
    s.start(at, Math.random());
    s.stop(at + len + 0.05);
  };
  const swell = (at, len, peak, f0, f1) => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.1;
    f.frequency.setValueAtTime(f0, at);
    f.frequency.exponentialRampToValueAtTime(f1, at + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + len - 0.01);
    g.gain.linearRampToValueAtTime(0, at + len);
    s.connect(f).connect(g).connect(fx);
    s.start(at);
    s.stop(at + len);
  };
  const osc = (
    at,
    len,
    peak,
    wave,
    f0,
    f1,
    { slide = len, att = 0.003, wet = 0, pan = 0 } = {},
  ) => {
    const o = ctx.createOscillator();
    o.type = wave;
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(f1, at + slide);
    const g = env(at, peak, len, att, fx, pan);
    o.connect(g);
    if (wet) {
      const w = ctx.createGain();
      w.gain.value = wet;
      g.connect(w).connect(room.wet);
    }
    o.start(at);
    o.stop(at + len + 0.05);
  };
  const impact = (at, k = 1) => {
    osc(at, 0.9 * k + 0.3, 0.95 * k, 'sine', 120, 30, { slide: 0.35, wet: 0.3 });
    hiss(at, 0.5 * k, 0.5 * k, 'lowpass', 5000, 150, { wet: 0.5 });
  };
  const clatter = (at, count, level, spread = 0.5) => {
    for (let i = 0; i < count; i++) {
      const f = 1500 + Math.random() * 2800;
      osc(
        at + Math.random() ** 1.4 * spread,
        0.045,
        level * (0.35 + Math.random() * 0.65),
        'triangle',
        f,
        f * 0.6,
        { pan: Math.random() * 1.4 - 0.7 },
      );
    }
  };
  const crunch = (at, k = 1) => {
    osc(at, 0.3, 0.7 * k, 'sine', 130, 38);
    hiss(at, 0.3, 0.5 * k, 'lowpass', 3200, 260);
    hiss(at + 0.04, 0.12, 0.22 * k, 'bandpass', 1800, 900);
    clatter(at, Math.round(14 * k), 0.13 * k, 0.45);
  };
  const boom = (at, k = 1) => {
    hiss(at, 1.3, 0.85 * k, 'lowpass', 2600, 90, { wet: 0.4 });
    osc(at, 1.2, 0.8 * k, 'sine', 110, 30, { slide: 0.5 });
  };
  const engine = (at, len, f0, f1, peak, pan = 0) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(peak, at + 0.05);
    g.gain.setValueAtTime(peak, at + len - 0.06);
    g.gain.linearRampToValueAtTime(0, at + len);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(700, at);
    f.frequency.linearRampToValueAtTime(1800, at + len);
    const sh = ctx.createWaveShaper();
    sh.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh(((i - 128) / 128) * 4));
    const pn = ctx.createStereoPanner();
    pn.pan.value = pan;
    for (const [w, r] of [
      ['sawtooth', 1],
      ['square', 0.5],
      ['sawtooth', 1.51],
    ]) {
      const o = ctx.createOscillator();
      o.type = w;
      o.frequency.setValueAtTime(f0 * r, at);
      o.frequency.linearRampToValueAtTime(f1 * r, at + len);
      const s = ctx.createGain();
      s.gain.value = 0.3;
      o.connect(s).connect(sh);
      o.start(at);
      o.stop(at + len);
    }
    sh.connect(f).connect(g).connect(pn).connect(fx);
  };
  // ---- music, in A minor
  const T = (bar, beat = 0, six = 0) => bar * BAR + beat * B + six * S;
  const chord = (at, ms, len, l = 1, patch = 'strings') =>
    ms.forEach((m) => n(at, patch, m, len, l, 1.25));
  const Am = [57, 60, 64, 69],
    F = [53, 57, 60, 65],
    C = [55, 60, 64, 67],
    G = [55, 59, 62, 67],
    Dm = [57, 62, 65, 69],
    E = [56, 59, 64, 68];
  // 1: surf, a wireless being found, and one long chord
  for (const [a, l, k] of [
    [0, 2.4, 0.13],
    [1.5, 2.6, 0.11],
  ]) {
    hiss(a, l, k, 'bandpass', 500, 900, { q: 0.5, att: l * 0.45 });
  }
  hiss(0.02, 0.55, 0.14, 'highpass', 3000, 5200, { att: 0.02 });
  for (let i = 0; i < 9; i++) hiss(0.05 + Math.random() * 0.7, 0.02, 0.4, 'highpass', 4000, 3000);
  osc(0.08, 0.4, 0.022, 'sine', 1900, 620);
  chord(T(0, 1), [45, ...Am], BAR * 1.7, 0.8);
  [69, 76, 81, 84].forEach((m, i) => n(T(0, 2) + i * S * 2, 'neon', m, 0.3, 0.45));
  // 2: a pulse
  for (let i = 0; i < 16; i++)
    n(T(1) + (i * S * 2) / 1, 'synthBass', 33, S * 1.4, 0.35 + 0.03 * i, i < 8 ? 1.2 : 0);
  for (let i = 0; i < 8; i++) dr(T(1, 0, i * 2), 'hat', 0.4 + i * 0.05);
  chord(T(1), [41, ...F], BAR * 0.98, 0.75);
  dr(T(1), 'kick', 0.9);
  dr(T(1, 2), 'kick', 0.9);
  [72, 76, 79, 76].forEach((m, i) => n(T(1, 2) + i * S * 2, 'neon', m, 0.28, 0.45));
  // 3: two beats more, then nothing but a click
  chord(T(2), [40, ...E], B * 1.9, 0.8);
  for (let i = 0; i < 4; i++) {
    n(T(2, 0, i * 2), 'synthBass', 28, S * 1.4, 0.75, 1.2);
    dr(T(2, 0, i * 2), 'hat', 0.7);
  }
  dr(T(2), 'kick', 1);
  dr(T(2, 1), 'kick', 1);
  [0, 1, 2, 3].forEach((i) => dr(T(2, 1, i), 'snare', 0.3 + i * 0.17));
  {
    const at = T(2, 2.35);
    osc(at, 0.06, 1.5, 'triangle', 2300, 1500, { wet: 0.5 });
    hiss(at, 0.03, 1, 'highpass', 4200, 3000, { wet: 0.5 });
  }
  swell(T(2, 3.1), B * 0.9, 0.35, 300, 6000);
  // 4 to 6: everything
  const prog = [
      [33, Am],
      [29, F],
      [36, C],
    ],
    tune = [
      [76, 0, 3],
      [74, 3, 3],
      [72, 6, 2],
      [69, 8, 4],
      [72, 12, 2],
      [74, 14, 2],
    ],
    tune2 = [
      [72, 0, 3],
      [74, 3, 3],
      [76, 6, 4],
      [81, 10, 3],
      [79, 13, 3],
    ],
    tune3 = [
      [79, 0, 3],
      [76, 3, 3],
      [79, 6, 2],
      [84, 8, 6],
      [83, 14, 2],
    ];
  prog.forEach(([root, ch], k) => {
    const b = 3 + k;
    for (let i = 0; i < 16; i++)
      if (i % 2 === 0 || i === 13)
        n(T(b, 0, i), 'synthBass', root + (i === 6 || i === 13 ? 12 : 0), S * 1.3, 0.95, 1.35);
    chord(T(b), ch, BAR * 0.97, 0.95);
    for (let i = 0; i < 16; i++) {
      dr(T(b, 0, i), 'hat', i % 4 === 2 ? 1 : i % 2 ? 0.35 : 0.6);
    }
    for (let q = 0; q < 4; q++) dr(T(b, q), 'kick', 1, 1.5);
    for (const q of [1, 3]) {
      dr(T(b, q), 'snare', 1, 1.45);
      dr(T(b, q), 'clap', 0.9);
    }
    [0, 3, 6, 10, 12, 14].forEach((i) =>
      n(T(b, 0, i), 'neon', ch[1 + (i % 3)] + 12, S * 1.2, 0.28),
    );
    [tune, tune2, tune3][k].forEach(([m, a, l]) =>
      n(T(b, 0, a), 'neon', m, l * S * 0.92, 0.95, 1.2),
    );
  });
  dr(T(3), 'open', 1, 2);
  dr(T(5), 'open', 1, 2);
  [12, 13, 14, 15].forEach((i) => dr(T(5, 0, i), i % 2 ? 'low' : 'snare', 0.9));
  // 7: the air goes out of it
  chord(T(6), [38, ...Dm], BAR * 0.55, 1);
  chord(T(6, 2), [40, ...E], BAR * 0.5, 1.05);
  n(T(6), 'neon', 81, B * 1.8, 0.6);
  n(T(6, 2), 'neon', 80, B * 1.9, 0.65);
  dr(T(6), 'kick', 1, 1.5);
  for (let i = 0; i < 8; i++) dr(T(6, 2, i), 'low', 0.15 + i * 0.08);
  hiss(T(6), BAR, 0.16, 'bandpass', 500, 1300, { q: 0.7, att: BAR * 0.6 });
  swell(T(6, 2), B * 2 + 0.3, 0.3, 250, 5000);
  // 8: four slams
  const land = T(7) + 0.32;
  for (const [q, r, ch] of [
    [1.5, 29, F],
    [2.5, 31, G],
    [3, 31, G],
  ]) {
    dr(T(7, q) + 0.03, 'kick', 1, 1.7);
    dr(T(7, q) + 0.03, 'snare', 1, 1.5);
    n(T(7, q) + 0.03, 'synthBass', r, B * 0.7, 1, 1.5);
    chord(T(7, q) + 0.03, ch, B * 0.55, 1.15);
    impact(T(7, q) + 0.03, 0.55);
    hiss(T(7, q) - 0.13, 0.17, 0.2, 'bandpass', 500, 2600, { att: 0.12 });
  }
  [2, 3].forEach((i) => dr(T(7, 3, i), 'low', 1));
  // 9: the name, and home
  impact(T(8) + 0.12, 1.1);
  dr(T(8) + 0.12, 'open', 1, 3);
  dr(T(8) + 0.12, 'kick', 1, 2);
  hiss(T(8) + 0.12, 2.6, 0.16, 'highpass', 6500, 3500, { wet: 0.3 });
  chord(T(8) + 0.12, [33, 45, ...Am, 76], B * 3.1, 1.2);
  n(T(8) + 0.12, 'synthBass', 33, B * 2.6, 1, 1.4);
  [76, 81, 84, 88].forEach((m, i) => n(T(8, 1.5) + i * S, 'neon', m, i === 3 ? 0.7 : 0.16, 0.6));
  // ---- what is seen
  {
    const at = T(3) + 0.07;
    hiss(at, 0.7, 0.55, 'highpass', 2600, 5200, { wet: 0.6 });
    impact(at, 0.8);
    for (let i = 0; i < 46; i++) {
      const f = 2600 + Math.random() * 4600;
      osc(
        at + Math.random() ** 1.7 * 0.95,
        0.09,
        0.1 * Math.random() + 0.02,
        'triangle',
        f,
        f * 0.93,
        { pan: Math.random() * 1.6 - 0.8, wet: 0.3 },
      );
    }
    crunch(at, 0.6);
  }
  engine(T(3), B * 2, 70, 150, 0.17);
  engine(T(3, 2), B * 2, 150, 95, 0.15, -0.1);
  hiss(T(3, 2) + 0.05, B * 1.8, 0.17, 'bandpass', 1500, 1050, { q: 6, att: 0.08 });
  hiss(T(3, 2) + 0.05, B * 1.8, 0.09, 'bandpass', 2300, 1700, { q: 9, att: 0.1 });
  engine(T(4), B * 2, 105, 140, 0.12);
  engine(T(4, 2), B * 2, 120, 165, 0.12);
  for (let i = 0; i < 8; i++) {
    const at = T(4, 0, i * 2);
    osc(at, S * 2.1, 0.075, 'square', i % 2 ? 587 : 440, i % 2 ? 587 : 440, {
      att: 0.02,
      pan: -0.35,
      wet: 0.3,
    });
    if (i > 3)
      for (const k of [0, 1]) hiss(at + k * S, 0.07, 0.34, 'lowpass', 420, 120, { pan: 0.2 });
  }
  for (let i = 0; i < 4; i++) {
    const at = T(5) + 0.05 + i * 0.45 + 0.01;
    osc(at, 0.16, 0.5 - 0.08 * i, 'sine', 220, 55);
    hiss(at, 0.15, 0.42 - 0.07 * i, 'lowpass', 7000, 700, { wet: 0.4, pan: -0.6 });
  }
  crunch(T(5, 1) + 0.08, 1.05);
  clatter(T(5, 1) + 0.25, 20, 0.1, 0.9);
  // it does, of course, say so
  for (const [k, l] of [
    [0, 0.16],
    [0.2, 0.2],
  ]) {
    const at = T(5, 2) + 0.1 + k,
      o = ctx.createOscillator(),
      f = ctx.createBiquadFilter(),
      g = env(at, 0.5, l, 0.012, fx, 0.2);
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(235, at);
    o.frequency.linearRampToValueAtTime(165, at + l);
    f.type = 'bandpass';
    f.Q.value = 3.2;
    f.frequency.setValueAtTime(1350, at);
    f.frequency.linearRampToValueAtTime(900, at + l);
    o.connect(f).connect(g);
    o.start(at);
    o.stop(at + l + 0.02);
  }
  hiss(T(5, 2), B * 1.9, 0.1, 'bandpass', 900, 1500, { att: 0.1, pan: 0.25 });
  boom(T(5, 3) + 0.08, 1);
  clatter(T(5, 3) + 0.2, 16, 0.1, 0.5);
  crunch(T(6) + 0.81, 0.5);
  crunch(T(6) + 1.29, 0.55);
  clatter(T(6) + 0.9, 18, 0.08, 1.1);
  crunch(land, 1.1);
  impact(land, 0.8);
  hiss(land, 0.5, 0.2, 'bandpass', 900, 500, { att: 0.05 });
  {
    const at = T(8, 3.5);
    osc(at, 0.06, 0.3, 'sine', 420, 820);
    for (const [q, k] of [
      [0.42, 1.4],
      [0.68, 0.8],
      [0.83, 0.5],
    ]) {
      osc(at + q, 0.05, k, 'triangle', 2700, 1900, { wet: 0.5 });
      hiss(at + q, 0.02, k * 0.5, 'highpass', 4500, 3500, { wet: 0.4 });
    }
  }
  const o = await ctx.startRendering();
  const ch = [o.getChannelData(0), o.getChannelData(1)];
  let pk = 0;
  for (const c of ch) for (const v of c) pk = Math.max(pk, Math.abs(v));
  const k = 0.89 / pk,
    N = o.length,
    u = new DataView(new ArrayBuffer(44 + N * 4));
  const w = (i, s) => [...s].forEach((c, j) => u.setUint8(i + j, c.charCodeAt(0)));
  w(0, 'RIFF');
  u.setUint32(4, 36 + N * 4, true);
  w(8, 'WAVEfmt ');
  u.setUint32(16, 16, true);
  u.setUint16(20, 1, true);
  u.setUint16(22, 2, true);
  u.setUint32(24, R, true);
  u.setUint32(28, R * 4, true);
  u.setUint16(32, 4, true);
  u.setUint16(34, 16, true);
  w(36, 'data');
  u.setUint32(40, N * 4, true);
  for (let i = 0; i < N; i++)
    for (const c of [0, 1])
      u.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, ch[c][i] * k)) * 32767, true);
  const a = new Uint8Array(u.buffer);
  let s = '';
  for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768));
  return btoa(s);
};
