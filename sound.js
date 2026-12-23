// Builds the scream from scratch, timed to the film:
//   0.00s  the hit, and a shriek of clashing strings
//   0.10s  the scream, three throats at once, as the creature lunges
//   1.65s  the sound is swallowed as its mouth closes over you, then cut dead
// Returns two channels of raw samples (-1 to 1): [left, right].
function makeScream(rate) {
  const seconds = 2.1, n = Math.floor(rate * seconds), TAU = Math.PI * 2;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const track = () => new Float32Array(n);

  // Lets one band of pitches through, like the shape of a mouth. Pitch can glide from f0 to f1.
  function band(input, f0, f1, q, gain, out) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, a = 0, c = 0;
    for (let i = 0; i < n; i++) {
      if (i % 32 === 0) { const w = TAU * (f0 + (f1 - f0) * (i / n)) / rate; a = Math.sin(w) / (2 * q); c = Math.cos(w); }
      const x = input[i], y = (a * x - a * x2 + 2 * c * y1 - (1 - a) * y2) / (1 + a);
      x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] += y * gain;
    }
  }

  // One screaming throat. The pitch leaps and tears, and the voice shudders 40 to 90
  // times a second. That harsh shudder is what makes a real scream alarming.
  function throat(start, low, high, tear, formants) {
    const raw = track(), out = track();
    let phase = (rnd() + 1) / 2, sub = 0, drift = 0, jump = 0, shudder = 0, breath = 0;
    for (let i = Math.floor(start * rate); i < n; i++) {
      const t = i / rate - start;
      drift += (rnd() - drift) * 0.006;
      if (i % Math.floor(rate / 23) === 0) jump = rnd() * tear;
      const rise = 1 - Math.exp(-t * 16);
      const pitch = (low + (high - low) * rise) * (1 + 0.03 * Math.sin(TAU * 7.3 * t) + drift * 0.9 + jump * 0.035) * (1 - 0.10 * clamp01((t - 0.9) / 0.6));
      phase = (phase + pitch / rate) % 1;
      sub = (sub + pitch * 0.5 / rate) % 1;                       // the voice cracking into two
      shudder += (62 + 26 * Math.sin(TAU * 2.7 * t) + 120 * drift) / rate;
      const rough = 0.55 + 0.45 * Math.abs(Math.sin(Math.PI * shudder));
      breath = rnd();
      raw[i] = ((phase * 2 - 1) + (sub < 0.5 ? 0.32 : -0.32) * tear + breath * 0.16) * rough * Math.min(1, t / 0.012);
    }
    for (const [f0, f1, q, g] of formants) band(raw, f0, f1, q, g, out);
    return out;
  }

  const girl = throat(0.10, 620, 1480, 0.9, [[1250, 1500, 3, 1], [2350, 2700, 4, 1.1], [3500, 3700, 5, 1], [5200, 5200, 4, 0.5]]);
  const woman = throat(0.12, 380, 930, 1, [[950, 1200, 3, 1.1], [1700, 1950, 4, 1], [3000, 3100, 5, 0.9]]);
  const beast = throat(0.06, 74, 128, 1, [[420, 640, 2, 1.3], [980, 1100, 3, 1.1], [2100, 1900, 3, 0.7]]);

  // Violins all wrong at once: neighbouring notes, sliding upward.
  const strings = track();
  for (let v = 0; v < 11; v++) {
    const base = 1174 * Math.pow(2, (v * 1.03 - 4 + rnd() * 0.25) / 12);
    let ph = (rnd() + 1) / 2;
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      ph = (ph + base * (1 + 0.045 * t + 0.006 * Math.sin(TAU * (5 + v * 0.4) * t + v)) / rate) % 1;
      strings[i] += (ph * 2 - 1) * (0.62 + 0.38 * Math.sin(TAU * (13 + v * 0.7) * t)) * Math.exp(-t * 1.3) * (1 + 3.5 * Math.exp(-t * 14)) * 0.16;
    }
  }

  // The hit: a crack, and a drop felt more than heard.
  const hit = track(); let fall = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    fall += (38 + 130 * Math.exp(-t * 14)) / rate;
    hit[i] = Math.sin(TAU * fall) * Math.exp(-t * 3.2) * 1.3 + rnd() * Math.exp(-t * 26) * 2.6
      + Math.sin(TAU * fall * 5.1) * Math.exp(-t * 7) * 0.5;
  }

  // Mix to two sides, with a few hard echoes so it sounds like it's in the room.
  const sides = [[1, 0.62, 0.0113, 0.0271, 0.0437], [0.62, 1, 0.0149, 0.0233, 0.0491]].map(([g, w, ...echoes]) => {
    const dry = track(), out = track();
    for (let i = 0; i < n; i++) dry[i] = girl[i] * 2.4 * g + woman[i] * 1.2 * w + beast[i] * 0.55 + strings[i] * 0.42 + hit[i] * 0.75;
    const taps = echoes.map((s) => Math.floor(s * rate));
    let level = 0; for (const v of dry) level += v * v;
    const drive = 0.62 / Math.sqrt(level / n);                     // loud, but not mush
    let lp = 0, lp2 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      let x = dry[i];
      taps.forEach((d, k) => { if (i > d) x += dry[i - d] * (0.22 - k * 0.05); });
      x = Math.tanh(x * drive * 1.45);
      // swallowed: the highs close off, and it drops to a wet rumble
      const gone = clamp01((t - 1.68) / 0.26);
      const k = 1 - Math.exp(-TAU * (18000 * Math.pow(0.012, gone)) / rate);
      lp += (x - lp) * k; lp2 += (lp - lp2) * k;
      out[i] = (gone > 0 ? lp2 : x) * 0.98 * Math.min(1, i / (rate * 0.0015)) * clamp01((seconds - 0.03 - t) / 0.02);
    }
    return out;
  });
  return sides;
}
