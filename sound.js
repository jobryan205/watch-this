// Builds the scream from scratch, so there is no sound file to download.
// Returns the raw samples (-1 to 1) for one mono scream.
function makeScream(rate) {
  const seconds = 2.2;
  const n = Math.floor(rate * seconds);
  const voice = new Float32Array(n);
  let phase = 0, rough = 0, wobble = 0;

  // The throat: a buzzing tone that leaps up, then breaks and falls.
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    wobble += ((Math.random() * 2 - 1) - wobble) * 0.004;
    const pitch = 520 + 620 * Math.min(1, t / 0.12) - 260 * Math.max(0, t - 0.7)
      + 45 * Math.sin(2 * Math.PI * 11 * t) + 1400 * wobble;
    phase = (phase + pitch / rate) % 1;
    rough = (rough + pitch / 2.98 / rate) % 1;
    const breath = Math.random() * 2 - 1;
    voice[i] = (phase * 2 - 1) * (0.65 + 0.35 * Math.sin(2 * Math.PI * rough)) + (rough * 2 - 1) * 0.4 + breath * 0.45;
  }

  // The mouth: peaks at the pitches an open, screaming mouth makes louder.
  const out = new Float32Array(n);
  for (const [freq, q, gain] of [[1050, 3, 1.1], [1750, 4, 1], [2900, 5, 0.95], [4100, 5, 0.6]]) {
    const w = 2 * Math.PI * freq / rate, a = Math.sin(w) / (2 * q), c = Math.cos(w);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) {
      const x = voice[i];
      const y = (a * x - a * x2 + 2 * c * y1 - (1 - a) * y2) / (1 + a);
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      out[i] += y * gain;
    }
  }

  // A low thump on the first instant, then distortion and a fade out.
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const thump = Math.sin(2 * Math.PI * (45 * t + 6 * (1 - Math.exp(-t * 18)))) * Math.exp(-t * 6);
    const fade = Math.min(1, t / 0.004) * Math.min(1, (seconds - t) / 0.6);
    out[i] = Math.tanh(out[i] * 3.2 + thump * 1.3) * 0.97 * fade;
  }
  return out;
}
