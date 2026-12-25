// How the creature moves. creatureAt(t) gives every setting at t seconds.
// The film starts at 0.2667s, with the lunge already landed: the first frame must be the
// full-size face, because anything dark or distant before it reads as a delay.
const MOVIE = { width: 720, height: 1440, fps: 30, start: 8 / 30, seconds: 1.8 };

function creatureAt(t) {
  const mix = (a, b, k) => a + (b - a) * k;
  const ramp = (a, b) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  const snap = (a, b) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return 1 - Math.pow(1 - k, 3); };
  const rand = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
  // Jumps to a new random value `rate` times a second, sliding only for an instant.
  const twitch = (rate, s) => { const i = Math.floor(t * rate), k = Math.min(1, (t * rate - i) * 2.5); return mix(rand(i - 1, s), rand(i, s), k * k * (3 - 2 * k)); };

  const lunge = snap(0.13, 0.27);        // from a stare to right in your face
  const rage = lunge * (1 - ramp(1.75, 2.0));
  const eat = ramp(1.62, 2.12);          // the mouth closes over the camera
  const push = ramp(0.3, 1.6);           // creeping closer all the while

  const quake = 0.35 + 0.65 * Math.abs(Math.sin(t * 5.3));
  return {
    uCam: [twitch(24, 1) * 0.018 * rage, twitch(24, 2) * 0.018 * rage, 3.2],
    uFov: mix(0.66, 0.74, lunge),
    uRoll: twitch(13, 3) * 0.025 * rage,
    uPos: [
      mix(0.05, 0, lunge) + twitch(17, 4) * 0.035 * rage * quake,
      mix(mix(-0.05, 0.36, lunge), 1.12, eat) + twitch(17, 5) * 0.03 * rage * quake,
      mix(mix(-0.35, 1.18, lunge) + 0.22 * push, 2.95, eat),
    ],
    uRot: [
      mix(mix(0.24, -0.02, lunge), -0.05, eat) + twitch(15, 6) * 0.05 * rage * quake,
      mix(-0.12, 0.05, lunge) + twitch(15, 7) * 0.10 * rage * quake,
      mix(mix(0.34, -0.10, lunge), 0, eat) + twitch(11, 8) * 0.10 * rage * quake + 0.16 * (ramp(0.8, 0.88) - ramp(1.25, 1.33)),
    ],
    uOpen: mix(0.13, 0.92, snap(0.12, 0.30)) + twitch(19, 9) * 0.045 * rage + 0.22 * eat,
    uWide: mix(0.92, 1.12, lunge) + twitch(9, 10) * 0.05 * rage,
    uGaze: [mix(0.03, 0, lunge) + twitch(8, 11) * 0.035 * rage, mix(0.16, -0.06, lunge) + twitch(8, 12) * 0.03 * rage],
    uLight: [mix(-0.6, 0.62, lunge) + twitch(10, 13) * 0.10 * rage, mix(1.15, 0.72, lunge) - 1.5 * ramp(0.7, 1.4) * (1 - eat), 3.35],
    uPower: mix(13, 3.9, lunge) * (1 + twitch(7, 14) * 0.10 * rage) * (1 - 0.35 * eat),
    uRim: 1.3,
    uExposure: 1.12 * (1 - ramp(2.02, 2.2)),
    uSplit: mix(0.012, 0.02, rage),
  };
}
