/*
 * The edit: `draw(frame)` puts one frame of the trailer on the canvas, from what was filmed, the poster's pictures
 * and the words over them. It runs in cut.html. Everything is timed in bars of the music (`BAR`), which `sound.js`
 * keeps to as well; `COUNT` is how many frames each shot has.
 */
const W = 1920,
  H = 1080,
  FPS = 60,
  BAR = 20 / 9,
  BEAT = BAR / 4,
  INK = '#0b0514',
  CREAM = '#fff3d8';
const c = document.getElementById('c'),
  x = c.getContext('2d', { willReadFrequently: true });
x.imageSmoothingQuality = 'high';
const cl = (t) => Math.max(0, Math.min(1, t)),
  ease = (t) => {
    t = cl(t);
    return t * t * (3 - 2 * t);
  },
  out = (t) => 1 - (1 - cl(t)) ** 4,
  back = (t) => {
    t = cl(t);
    const s = 1.9;
    return 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;
  },
  inn = (t) => cl(t) ** 3;
const cache = new Map();
const load = (src) => {
  if (!cache.has(src)) {
    if (cache.size > 90) cache.delete(cache.keys().next().value);
    cache.set(
      src,
      new Promise((r, e) => {
        const i = new Image();
        i.onload = () => r(i);
        i.onerror = () => e(new Error('load ' + src));
        i.src = src;
      }),
    );
  }
  return cache.get(src);
};
const art = {};
for (const n of ['p-heli1.jpg', 'c-cop.jpg', 'p-duck1.jpg', 'c-shark.jpg'])
  art[n] = await new Promise((r, e) => {
    const i = new Image();
    i.onload = () => r(i);
    i.onerror = e;
    i.src = 'art/' + n;
  });
for (const n of ['hero.webp', 'logo.webp', 'sunset.webp'])
  art[n] = await new Promise((r, e) => {
    const i = new Image();
    i.onload = () => r(i);
    i.onerror = e;
    i.src = 'look/' + n;
  });
await Promise.all([
  document.fonts.load('italic 800 90px BC'),
  document.fonts.load('italic 700 40px BC'),
]);
const COUNT = {
  s1: 133,
  s2: 134,
  s3a: 67,
  s3b: 66,
  s4a: 90,
  s4b: 66,
  s5a: 67,
  s5b: 67,
  s6a: 133,
  s6b: 100,
  s6c: 67,
  s6d: 40,
  s7: 134,
  s8: 34,
};
const fr = (n, i) =>
  load(
    `frames/${n}/${String(Math.max(0, Math.min(COUNT[n] - 1, Math.round(i)))).padStart(4, '0')}.jpg`,
  );
const path = (p) => {
  x.beginPath();
  p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
  x.closePath();
};
// halftone and ink, as on the poster
const treat = (src, k = 1) => {
  const o = new OffscreenCanvas(W, H),
    q = o.getContext('2d', { willReadFrequently: true });
  q.drawImage(src, 0, 0, W, H);
  const d = q.getImageData(0, 0, W, H),
    z = d.data,
    s = Math.SQRT1_2,
    step = 9;
  const L = new Float32Array(W * H);
  for (let i = 0; i < L.length; i++)
    L[i] = (0.3 * z[i * 4] + 0.59 * z[i * 4 + 1] + 0.11 * z[i * 4 + 2]) / 255;
  for (let j = 0, i = 0; j < H; j++)
    for (let n = 0; n < W; n++, i++) {
      const l = L[i];
      let e = 0;
      if (j > 1 && j < H - 2 && n > 1 && n < W - 2) {
        const gx = L[i + 2] - L[i - 2],
          gy = L[i + 2 * W] - L[i - 2 * W];
        e = cl((Math.hypot(gx, gy) - 0.16) * 5);
      }
      const u = ((j + n) * s) / step,
        v = ((j - n) * s) / step,
        r = Math.hypot(u - Math.floor(u) - 0.5, v - Math.floor(v) - 0.5),
        t = cl((Math.max(0, 0.66 - l) * 0.8 - r) * step * 0.8) * 0.42 * k;
      for (let ch = 0; ch < 3; ch++) {
        let a = z[i * 4 + ch] / 255;
        a = l + (a - l) * (1 + 0.22 * k);
        const P = 6,
          po = Math.round(a * P) / P;
        a += (po - a) * 0.55 * k;
        a *= 1 - t * (ch === 2 ? 0.7 : 1);
        a *= 1 - e * 0.85 * k;
        z[i * 4 + ch] = a * 255;
      }
    }
  q.putImageData(d, 0, 0);
  return o;
};
const text = (
  s,
  px,
  py,
  size,
  {
    fill = '#ffd23f',
    align = 'left',
    weight = 800,
    shadow = '#ff2f8e',
    off = 0.055,
    track = 0,
  } = {},
) => {
  x.save();
  x.font = `italic ${weight} ${size}px BC`;
  x.textAlign = align;
  x.letterSpacing = track + 'px';
  x.lineJoin = 'round';
  x.strokeStyle = INK;
  x.lineWidth = size * 0.16;
  x.strokeText(s, px + size * off, py + size * off);
  if (shadow) {
    x.fillStyle = shadow;
    x.fillText(s, px + size * off, py + size * off);
  }
  x.strokeText(s, px, py);
  x.fillStyle = fill;
  x.fillText(s, px, py);
  x.restore();
};
// a caption that slides in along its own slant, and leaves the same way
const caption = (s, t, from, to, { size = 104, y = H - 70, xx = 110 } = {}) => {
  if (t < from || t >= to) return;
  const a = out((t - from) / 0.32),
    b = inn((t - (to - 0.16)) / 0.16);
  x.save();
  x.globalAlpha = cl((t - from) / 0.1) * (1 - b);
  x.translate((a - 1) * 180 + b * 240 + (t - from) * 7, 0);
  text(s.toUpperCase(), xx, y, size, { track: 1 });
  x.restore();
};
const put = (i, k = 1, dx = 0, dy = 0) =>
  x.drawImage(i, W / 2 - (W * k) / 2 + dx, H / 2 - (H * k) / 2 + dy, W * k, H * k);
const flash = (t, at, len, col = '#fff3d8', most = 0.85) => {
  const k = 1 - (t - at) / len;
  if (t >= at && k > 0) {
    x.globalAlpha = most * k * k;
    x.fillStyle = col;
    x.fillRect(0, 0, W, H);
    x.globalAlpha = 1;
  }
};
const LEAN = 150;
const strip = (a, b) => {
  const l = (y) => -LEAN * (y / H - 0.5);
  return [
    [a + l(0), 0],
    [b + l(0), 0],
    [b + l(H), H],
    [a + l(H), H],
  ];
};
// draws a picture filling a box round a panel, its middle at cx of the picture
const into = (i, p, cx, cy, zoom = 1) => {
  const X = p.map((q) => q[0]),
    Y = p.map((q) => q[1]),
    a = Math.min(...X),
    b = Math.min(...Y),
    w = Math.max(...X) - a,
    h = Math.max(...Y) - b;
  const k = Math.max(w / i.width, h / i.height) * zoom,
    iw = i.width * k,
    ih = i.height * k;
  const px = Math.min(a, Math.max(a + w - iw, a + w / 2 - cx * iw)),
    py = Math.min(b, Math.max(b + h - ih, b + h / 2 - cy * ih));
  x.save();
  path(p);
  x.clip();
  x.drawImage(i, px, py, iw, ih);
  x.restore();
};
const edge = (p, w = 16) => {
  x.save();
  path(p);
  x.strokeStyle = INK;
  x.lineWidth = w;
  x.lineJoin = 'miter';
  x.stroke();
  x.restore();
};
// the poster, wide
const cut = (a, b, y0, y1, s0 = 0, s1 = 0) => {
  const l = (y) => -LEAN * (y / H - 0.5);
  return [
    [a + l(y0 + s0), y0 + s0],
    [b + l(y0), y0 - s0],
    [b + l(y1), y1 - s1],
    [a + l(y1 + s1), y1 + s1],
  ];
};
const PANELS = [
  { p: cut(-120, 600, -10, 560, 0, 34), a: 'p-heli1.jpg', at: [0.5, 0.36, 1], from: [-1, 0], n: 0 },
  {
    p: cut(-120, 600, 560, 1100, 34, 0),
    a: 'c-cop.jpg',
    at: [0.42, 0.36, 1.08],
    from: [-1, 0],
    n: 1,
  },
  {
    p: cut(1320, 2060, -10, 500, 0, 34),
    a: 'p-duck1.jpg',
    at: [0.49, 0.66, 1.25],
    from: [1, 0],
    n: 2,
  },
  {
    p: cut(1320, 2060, 500, 1100, 34, 0),
    a: 'c-shark.jpg',
    at: [0.4, 0.38, 1.1],
    from: [1, 0],
    n: 3,
  },
];
const C = cut(600, 1320, -10, 1100);
const cool = (i) => {
  const o = new OffscreenCanvas(i.width, i.height),
    q = o.getContext('2d', { willReadFrequently: true });
  q.drawImage(i, 0, 0);
  const d = q.getImageData(0, 0, i.width, i.height),
    z = d.data;
  for (let n = 0; n < z.length; n += 4) {
    const R = z[n],
      G = z[n + 1],
      B = z[n + 2],
      M = Math.max(R, G, B),
      s = M ? (M - Math.min(R, G, B)) / M : 0,
      m = cl((0.5 - s) * 7) * cl((165 - M) / 25);
    if (m) {
      const l = 0.3 * R + 0.59 * G + 0.11 * B;
      z[n] += (l * 0.72 - R) * m;
      z[n + 1] += (l * 1.08 - G) * m;
      z[n + 2] += (l * 1.55 - B) * m;
    }
  }
  q.putImageData(d, 0, 0);
  return o;
};
art['c-shark.jpg'] = cool(art['c-shark.jpg']);
const hero = art['hero.webp'],
  HK = 1170 / hero.height,
  hw = hero.width * HK,
  hh = hero.height * HK;
const heroCut = (() => {
  const pad = 30,
    o = new OffscreenCanvas(hw + pad * 2, hh + pad * 2),
    q = o.getContext('2d');
  const sil = (col) => {
    const t = new OffscreenCanvas(hw, hh),
      z = t.getContext('2d');
    z.drawImage(hero, 0, 0, hw, hh);
    z.globalCompositeOperation = 'source-in';
    z.fillStyle = col;
    z.fillRect(0, 0, hw, hh);
    return t;
  };
  const ring = (col, r) => {
    const s = sil(col);
    for (let a = 0; a < 40; a++)
      q.drawImage(
        s,
        pad + r * Math.cos((a * Math.PI) / 20),
        pad + r * Math.sin((a * Math.PI) / 20),
      );
  };
  ring(CREAM, 11);
  ring(INK, 5);
  q.filter = 'contrast(1.12) saturate(1.22)';
  q.drawImage(hero, pad, pad, hw, hh);
  return o;
})();
let frozen = null;
const poster = (t) => {
  // t: seconds since the freeze; slams on each beat
  for (const q of PANELS) {
    const at = [0.5, 0.5, 1.5, 1.5][q.n] * BEAT * 1 + (q.n % 2) * 0.07;
    const k = out((t - at) / 0.2);
    if (t < at) continue;
    const drift = 1.02 + (t - at) * 0.012;
    x.save();
    x.translate(q.from[0] * (1 - k) * 900, 0);
    into(art[q.a], q.p, q.at[0], q.at[1], q.at[2] * drift);
    edge(q.p, 18);
    x.restore();
  }
  const tc = 2 * BEAT;
  if (t >= tc) {
    const k = out((t - tc) / 0.2);
    x.save();
    x.translate(0, -(1 - k) * 1150);
    into(art['sunset.webp'], C, 0.5, 0.42, 1.04 + (t - tc) * 0.012);
    edge(C, 18);
    x.restore();
    const th = tc + 0.1,
      b = back((t - th) / 0.34);
    if (t >= th) {
      x.save();
      x.shadowColor = 'rgba(20,0,50,.7)';
      x.shadowBlur = 40;
      x.shadowOffsetX = 16;
      x.shadowOffsetY = 16;
      const s = 1 + (t - th) * 0.014;
      x.translate(925, 1130);
      x.scale(s, s);
      x.drawImage(heroCut, -heroCut.width / 2, -heroCut.height * 0.93 + (1 - b) * 1100);
      x.restore();
    }
  }
};
const shake = (t, at, amp, len = 0.35) => {
  const k = 1 - (t - at) / len;
  return t >= at && k > 0
    ? [Math.sin(t * 97) * amp * k * k, Math.cos(t * 83) * amp * k * k]
    : [0, 0];
};
window.END = 9 * BAR + 2 * BEAT;
window.draw = async (f) => {
  const t = f / FPS,
    b = t / BAR,
    B = (n) => n * BAR,
    i = (n) => f - Math.round(n * BAR * FPS);
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalAlpha = 1;
  x.fillStyle = '#000';
  x.fillRect(0, 0, W, H);
  if (b < 1) {
    put(await fr('s1', i(0)));
  } else if (b < 2) put(await fr('s2', i(1)));
  else if (b < 2.5) put(await fr('s3a', i(2)));
  else if (b < 3) put(await fr('s3b', i(2.5)));
  else if (b < 3.5) {
    const s = shake(t, B(3), 26, 0.5);
    put(await fr('s4a', i(3) + 22), 1.03, ...s);
  } else if (b < 4) put(await fr('s4b', i(3.5)));
  else if (b < 4.5) put(await fr('s5a', i(4)));
  else if (b < 5) put(await fr('s5b', i(4.5)));
  else if (b < 6) {
    x.fillStyle = INK;
    x.fillRect(0, 0, W, H);
    const S = [
        ['s6a', 0.393, 0],
        ['s6b', 0.5, 0.25],
        ['s6c', 0.53, 0.5],
        ['s6d', 0.5, 0.75],
      ],
      w = (W + LEAN + 20) / 4,
      x0 = -LEAN / 2 - 10;
    for (const [k, [n, cx, at]] of S.entries()) {
      const s0 = B(5 + at);
      if (t < s0) continue;
      const q = out((t - s0) / 0.16),
        p = strip(x0 + k * w, x0 + (k + 1) * w);
      const s = shake(t, s0, 12, 0.25);
      x.save();
      x.translate(s[0], (k % 2 ? 1 : -1) * (1 - q) * 1100 + s[1]);
      into(await fr(n, i(5 + at)), p, cx, 0.5, 1.0);
      edge(p, 18);
      const fk = 1 - (t - s0) / 0.18;
      if (fk > 0) {
        x.globalAlpha = fk * 0.8;
        path(p);
        x.fillStyle = CREAM;
        x.fill();
      }
      x.restore();
    }
  } else if (b < 7) put(await fr('s7', i(6)));
  else {
    // landing, freeze, poster
    const t7 = t - B(7),
      T1 = BEAT;
    if (t7 < T1) {
      put(await fr('s8', i(7)), 1.02, ...shake(t, B(7) + 0.32, 16));
    } else {
      frozen ??= treat(await fr('s8', 33));
      const s = t7 - T1;
      let sx = 0,
        sy = 0;
      for (const [k, h] of [
        [1, 0.5 * BEAT + 0.06],
        [1, 1.5 * BEAT + 0.06],
        [1.2, 2 * BEAT + 0.1],
        [2.6, 3 * BEAT + 0.12],
      ]) {
        const q = shake(s, h, 9 * k, 0.3);
        sx += q[0];
        sy += q[1];
      }
      x.save();
      x.translate(sx, sy);
      put(frozen, 1.03 + s * 0.02);
      flash(s, 0, 0.16);
      poster(s);
      x.restore();
      const tl = 3 * BEAT;
      if (s >= tl) {
        const k = cl((s - tl) / 0.17),
          z = 2.6 - 1.6 * (k * k),
          a = s - tl;
        x.save();
        const g = x.createLinearGradient(0, 480, 0, H);
        g.addColorStop(0, 'rgba(11,5,20,0)');
        g.addColorStop(0.62, 'rgba(11,5,20,.78)');
        g.addColorStop(1, 'rgba(11,5,20,.97)');
        x.globalAlpha = cl(a / 0.2);
        x.fillStyle = g;
        x.fillRect(0, 0, W, H);
        x.restore();
        const L = art['logo.webp'],
          lw = 1400 * (1 + a * 0.012),
          lh = (lw * L.height) / L.width;
        x.save();
        x.globalAlpha = cl(k * 2);
        x.translate(W / 2 + sx * 1.3, 745 + sy * 1.3);
        x.scale(z, z);
        x.rotate((1 - k) * -0.12);
        x.drawImage(L, -lw / 2, -lh / 2, lw, lh);
        x.restore();
        flash(a, 0.15, 0.22, CREAM, 0.7);
        const ts = BEAT * 1.5;
        if (a > ts) {
          const k2 = out((a - ts) / 0.3);
          x.save();
          x.globalAlpha = cl((a - ts) / 0.12);
          x.translate((1 - k2) * -160, 0);
          text('SOME DISASSEMBLY REQUIRED.', W / 2, 1022, 84, {
            align: 'center',
            track: 4,
            shadow: null,
            off: 0,
          });
          x.restore();
        }
        // one stud lets go
        const q = a - BEAT * 3.5;
        if (q > -0.2) {
          const bx = 1492,
            by = 622;
          let X = bx,
            Y = by,
            r = 0;
          if (q > 0) {
            const fall = 0.42,
              y1 = 1040;
            X = bx + q * 170;
            if (q < fall) Y = by - 90 * q + (y1 - by + 90 * fall) * (q / fall) ** 2;
            else {
              const e = q - fall,
                d = 0.26;
              Y =
                y1 -
                (e < d
                  ? 4 * 70 * (e / d) * (1 - e / d)
                  : e < d + 0.15
                    ? 4 * 18 * ((e - d) / 0.15) * (1 - (e - d) / 0.15)
                    : 0);
            }
            r = q * 7;
          }
          if (q > 0) {
            x.save();
            x.translate(X, Y);
            x.rotate(r);
            x.scale(1.7, 1.7);
            x.fillStyle = '#0f5a9c';
            x.strokeStyle = INK;
            x.lineWidth = 7;
            x.beginPath();
            x.roundRect(-17, -13, 34, 26, 5);
            x.stroke();
            const g2 = x.createLinearGradient(0, -13, 0, 13);
            g2.addColorStop(0, '#d9fff6');
            g2.addColorStop(1, '#14cfd6');
            x.fillStyle = g2;
            x.fill();
            x.restore();
          }
        }
      }
    }
  }
  flash(t, B(3), 0.14, '#fff', 0.7);
  flash(t, B(6), 0.2, '#ffd9b0', 0.5);
  // the bars, gone at the drop
  const bar = 138 * (b < 3 ? 1 : 1 - out((t - B(3)) / 0.25));
  if (bar > 0.5) {
    x.fillStyle = '#000';
    x.fillRect(0, 0, W, bar);
    x.fillRect(0, H - bar, W, bar);
  }
  if (t < 0.7) {
    x.globalAlpha = 1 - ease(t / 0.7);
    x.fillStyle = '#000';
    x.fillRect(0, 0, W, H);
    x.globalAlpha = 1;
  }
  const cy = H - 175;
  caption('Welcome to Brickami.', t, 0.6, B(1) - 0.02, { y: cy });
  caption('Nobody locks their car.', t, B(1) + 0.25, B(2) - 0.02, { y: cy });
  caption('Nobody has hands for keys.', t, B(2.5) + 0.12, B(3) - 0.02, { y: cy });
  caption('They only want to take you apart.', t, B(4) + 0.1, B(5) - 0.02, { y: H - 80 });
  const fin = END - 0.35;
  if (t > fin) {
    x.globalAlpha = ease((t - fin) / 0.33);
    x.fillStyle = '#000';
    x.fillRect(0, 0, W, H);
    x.globalAlpha = 1;
  }
};
window.save = async () => {
  const b = await (await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95))).arrayBuffer();
  const a = new Uint8Array(b);
  let o = '';
  for (let i = 0; i < a.length; i += 32768) o += String.fromCharCode(...a.subarray(i, i + 32768));
  return btoa(o);
};
window.ready = 1;
