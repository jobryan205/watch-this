#version 300 es
// The creature: a head sculpted from signed distance fields, then ray marched.
// Head space: +y up, +z out of the face, about 2 units tall.
precision highp float;
precision highp int;
out vec4 outColor;

uniform vec2 uRes;
uniform vec2 uJitter;    // sub-pixel offset, for smooth edges
uniform float uSeed;
uniform vec3 uCam;
uniform float uFov;      // half height at distance 1
uniform float uRoll;
uniform vec3 uPos;       // head position
uniform vec3 uRot;       // pitch, yaw, roll
uniform float uOpen;     // how far the jaw has dropped
uniform float uWide;     // how wide the eyes are
uniform vec2 uGaze;
uniform vec3 uLight;     // position
uniform float uPower;
uniform float uRim;
uniform float uTime;

const float YM = -0.44;  // where the lips meet
const vec3 EYE = vec3(0.262, 0.115, 0.485);
const float EYER = 0.142;

// ---------- noise ----------
float hash1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
float ridge(vec3 p) { return 1. - abs(2. * noise(p) - 1.); }

// ---------- shapes ----------
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float ell(vec3 p, vec3 r) { float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.) / max(b, 1e-4); }
float ell2(vec2 p, vec2 r) { float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.) / max(b, 1e-4); }
float cap(vec3 p, vec3 a, vec3 b, float r1, float r2) { vec3 q = p - a, d = b - a; float h = clamp(dot(q, d) / dot(d, d), 0., 1.); return length(q - d * h) - mix(r1, r2, h); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

float jawDrop(float z) { return uOpen * smoothstep(-.45, .55, z); }

// Undo the jaw's movement, so the skin between the lips stretches like rubber.
vec3 unjaw(vec3 p) {
  float D = jawDrop(p.z), b = YM - p.y, k = .07;
  float f = k * (log(1. + exp(clamp((b - D) / k, -40., 40.))) - log(1. + exp(-D / k)));
  float below = mix(b, f, smoothstep(0., .12, D));
  return vec3(p.x, b > 0. ? YM - below : p.y, p.z);
}

float mouth(vec2 p) {
  float D = jawDrop(.6);
  vec2 r = vec2(mix(.27, .262, smoothstep(0., .7, D)), D * .5 + .012);
  vec2 q = p - vec2(0., YM - D * .5);
  q.x *= 1. + .28 * smoothstep(-.1, .5, q.y / max(r.y, .05) * .5); // narrower at the top
  return ell2(q, r);
}

float skin(vec3 p, bool fine) {
  vec3 q = unjaw(p);
  vec3 s = vec3(sqrt(q.x * q.x + .0003), q.yz);
  float d = ell(q - vec3(0, .42, -.12), vec3(.63, .74, .80));
  d = smin(d, ell(q - vec3(0, -.08, .10), vec3(.47, .66, .56)), .22);
  d = smin(d, ell(q - vec3(0, -.60, .22), vec3(.33, .30, .40)), .20);
  d = smin(d, ell(q - vec3(0, -.84, .50), vec3(.13, .10, .11)), .16);
  d = smin(d, cap(s, vec3(.42, -.30, -.05), vec3(.20, -.80, .38), .07, .06), .12);
  // brow, cheekbones, hollows
  d = smin(d, cap(s, vec3(.07, .285, .665), vec3(.40, .27, .47), .055, .05), .09);
  d = smin(d, cap(s, vec3(.27, -.13, .56), vec3(.50, -.03, .28), .075, .06), .10);
  d = smax(d, -ell(s - vec3(.47, -.42, .44), vec3(.15, .24, .19)), .16);
  d = smax(d, -ell(s - vec3(.70, .30, .30), vec3(.13, .20, .22)), .16);
  // nose
  d = smin(d, cap(q, vec3(0, .17, .635), vec3(0, -.13, .790), .030, .034), .07);
  d = smin(d, length(q - vec3(.008, -.160, .800)) - .044, .04);
  d = smin(d, ell(s - vec3(.060, -.172, .745), vec3(.030, .036, .055)), .035);
  d = smax(d, -ell(s - vec3(.034, -.205, .785), vec3(.020, .034, .045)), .018);
  // sockets, then lids stretched over the eyeball
  d = smax(d, -ell(s - vec3(EYE.x - .005, EYE.y - .005, .70), vec3(.165, .135, .17)), .10);
  vec3 e = s - EYE;
  float lid = length(e) - (EYER + .022);
  d = smin(d, lid, .035);
  float bag = ell(e - vec3(0., -.155, .07), vec3(.12, .026, .05)); // bags under the eyes
  d = smin(d, bag, .05);
  // philtrum and lips
  float m = mouth(p.xy), front = smoothstep(.3, .55, p.z);
  d -= .020 * exp(-pow((m - .022) / .026, 2.)) * front;
  d += .010 * exp(-pow((m - .085) / .03, 2.)) * front;
  // neck and its cords
  float neck = cap(p, vec3(0, -.55, -.22), vec3(0, -2.2, -.45), .30, .36);
  neck = smin(neck, cap(vec3(abs(p.x), p.yz), vec3(.36, -.45, -.12), vec3(.07, -1.75, .02), .05, .06), .08);
  neck = smin(neck, ell(p - vec3(0, -2.35, -.5), vec3(1.1, .38, .45)), .3);
  d = smin(d, neck, .12);

  if (fine) {
    // folds dragged around the open mouth, crow's feet, brow furrows
    float strain = smoothstep(.1, .6, uOpen);
    float fold = sin(m * 74. + 5. * noise(p * 5.)) * exp(-m * 6.) * smoothstep(.05, .11, m) * front;
    d += fold * .0075 * strain * smoothstep(.12, .30, abs(p.x));
    float furrow = sin(q.y * 62. + 4. * noise(q * vec3(4, 3, 4)) + 9. * q.x * q.x) * smoothstep(.34, .44, q.y) * smoothstep(.80, .60, q.y) * smoothstep(.45, .1, s.x);
    d += furrow * .0065;
    float glare = sin(s.x * 95. + 3. * noise(q * 6.)) * exp(-pow(s.x / .055, 2.)) * exp(-pow((q.y - .27) / .09, 2.));
    d += glare * .010;
    float ed = length(e.xy * vec2(1., 1.15));
    d += sin(ed * 150. + 4. * noise(q * 9.)) * .0032 * smoothstep(.13, .17, ed) * smoothstep(.27, .19, ed);
    // rotting, uneven skin
    d += (fbm(q * 4.5 + 3.) - .47) * .042;
    d += (noise(q * 17.) - .5) * .013 + (noise(q * 46.) - .5) * .0045 + (noise(q * 105.) - .5) * .0022;
    float pit = smoothstep(.66, .80, noise(q * 11. + 40.));
    d += pit * .012 * smoothstep(-.1, .3, fbm(q * 2.2) - .3);
    // raised veins at the temples and neck
    float vein = pow(ridge(q * vec3(2.6, 1.7, 2.6) + fbm(q * 3.) * 1.9), 26.) * smoothstep(.42, .62, noise(q * 2.6 + 31.));
    d -= vein * .013 * smoothstep(.22, .42, s.x + .3 * smoothstep(.3, .8, q.y));
  }
  // the opening for the eye, and the opening for the mouth
  float open = uWide * .092;
  vec2 lens = e.xy - vec2(0., .004);
  lens.y += lens.x * .16; // outer corners droop
  float slit = ell2(lens, vec2(.128, open));
  d = smax(d, -max(slit, .02 - e.z), .014);
  float hole = max(m, -.18 - p.z);
  d = smax(d, -hole, .028);
  return d;
}

// One row of long, uneven teeth on an arch. up = 1 hangs from the top, -1 grows from the bottom.
float teeth(vec3 p, float up, float seed) {
  p.y *= up;
  float R = .205, a = atan(p.x, p.z * .92), step_ = .172, best = 1e3;
  float base = floor(a / step_);
  for (float o = -1.; o <= 1.; o++) {
    float id = base + o;
    if (abs(id + .5) > 7.) continue;
    float h = hash1(id * 3.7 + seed), h2 = hash1(id * 9.1 + seed * 2.);
    if (h2 < .05) continue; // missing
    float ac = (id + .5) * step_ + (h - .5) * .05;
    vec2 dir = vec2(sin(ac), cos(ac));
    vec3 c = vec3(dir.x * R, 0., dir.y * R / .92);
    vec3 l = p - c;
    l = vec3(dot(l.xz, vec2(dir.y, -dir.x)), l.y, dot(l.xz, dir));
    float len = .095 + .130 * h * h + .045 * step(abs(abs(id + .5) - 2.5), .1);
    l.xy = rot((h2 - .5) * .42) * l.xy;
    l.z += (h - .5) * .03 + l.y * .12;
    float t = clamp(-l.y / len, 0., 1.);
    vec2 w = vec2(.0195, .015) * mix(1., .10 + .30 * h2, t * sqrt(t));
    vec3 b = vec3(abs(l.x) - w.x, abs(l.y + len * .5) - len * .5, abs(l.z) - w.y);
    float d = length(max(b + .009, 0.)) + min(max(b.x, max(b.y, b.z)) + .009, 0.) - .009;
    best = min(best, d);
  }
  return best * .8;
}

vec2 U(vec2 a, vec2 b) { return a.x < b.x ? a : b; }

// Wet black hair: thin over the scalp, a heavy mass behind, and matted ropes over the face.
float hair(vec3 p) {
  float ang = atan(p.x, p.z + .15);
  vec3 g = vec3(p.x * 1. + .06 * sin(p.y * 4. + p.x * 9.), p.y, p.z);
  float strands = noise(vec3(g.x * 34., g.y * 1.6, g.z * 30.)) * .55 + noise(vec3(g.x * 95., g.y * 2.6, g.z * 80.)) * .45;
  float part = noise(vec3(ang * 26., length(p.xz) * 3., 2.)) * .5 + noise(vec3(ang * 80., length(p.xz) * 5., 7.)) * .5;
  float scalp = ell(p - vec3(0, .43, -.14), vec3(.655, .765, .82));
  float edge = p.z - .27 + .30 * noise(vec3(p.x * 9., p.y * 3., 1.)) + .35 * smoothstep(.62, 1.0, p.y) * -1.;
  scalp = max(scalp + (part - .5) * .045, edge * .6);
  float low = -1.75 + 1.1 * noise(vec3(p.x * 13., 3., p.z * 9.));
  float back = ell(p - vec3(0, -.30, -.42), vec3(.80 + .06 * sin(p.y * 5.), 1.42, .52));
  back = max(back + (strands - .5) * .13, (low - p.y) * .6);
  back = max(back, -ell(p - vec3(0, -.45, 0), vec3(.46, 1.15 + uOpen * .4, .75)));               // none inside the head
  return min(scalp, back);
}
float wisps(vec3 p) {
  float best = 1e3;
  for (float i = 0.; i < 30.; i++) {
    float h = hash1(i + 3.), h2 = hash1(i * 5.3 + 1.), h3 = hash1(i * 2.9 + 6.), side = mod(i, 2.) < 1. ? -1. : 1.;
    float lock_ = floor(i / 5.), hl = hash1(lock_ * 4.1 + side);              // strands stick together in ropes
    float y0 = 1.06 - .10 * h, y1 = mix(-.1, -1.75, h2 * h2 * .5 + hl * .5);
    float t = clamp((y0 - p.y) / (y0 - y1), 0., 1.);
    float x0 = .03 + .20 * hl, x1 = mix(.20, .66, hl) + (h - .5) * .10;
    float x = side * (mix(x0, x1, pow(t, .62)) + (h3 - .5) * .10 * sin(t * 3.14)) + .022 * sin(t * (6. + 4. * hl) + lock_ * 2.) * t + .012 * (noise(vec3(p.y * 9., i, 1.)) - .5);
    float ax = abs(x), eyeRow = exp(-pow((p.y - .10) / .30, 2.)) * (side < 0. ? 1. : .62 + .38 * step(.3, h));
    float parted = ax < .22 ? min(ax, .085) : max(ax, .40 + .06 * h);         // part around the eyes, so they can see you
    x = side * mix(ax, parted, eyeRow); ax = abs(x);
    float zf = mix(.34, .73 - ax * ax * 1.15, smoothstep(0., .30, t));        // lie on the face, then fall free
    float z = zf + .03 * h + .06 * smoothstep(.4, 1., t) * h3 + .012 * sin(t * 15. + i);
    float w = mix(.0105, .0022, t) * (.45 + .9 * h);
    float slope = .55;                                                        // correct for leaning strands
    best = min(best, (length(vec2(p.x - x, p.z - z)) - w) * slope + max(0., max(p.y - y0, y1 - p.y)));
  }
  return best;
}

vec2 map(vec3 p, bool fine) {
  float bound = ell(p - vec3(0, -.35, 0), vec3(1.0, 1.75 + uOpen * .5, 1.12));
  if (bound > .35 && p.y > -1.6) return vec2(bound - .1, 0.);
  vec2 r = vec2(skin(p, fine), 1.);
  vec3 e = vec3(abs(p.x), p.yz) - EYE;
  r = U(r, vec2(length(e) - EYER, 2.));
  float D = jawDrop(.6);
  if (mouth(p.xy) < .14 && p.z > -.3) {
    vec3 up = p - vec3(0, YM + .012, .400), lo = p - vec3(0, YM - D + .008, .375);
    r = U(r, vec2(teeth(up, 1., 3.), 3.));
    r = U(r, vec2(teeth(lo, -1., 8.), 3.));
    // a second, inner set
    r = U(r, vec2(teeth((up + vec3(.01, -.01, .10)) * 1.18, 1., 14.) / 1.18, 3.));
    r = U(r, vec2(teeth((lo + vec3(-.01, .01, .10)) * 1.18, -1., 23.) / 1.18, 3.));
    float lump = (noise(p * 26.) - .5) * .014;
    float gumU = max(abs(length(up.xz * vec2(1., .92)) - .205) - .030, abs(up.y - .012) - .034) - .014 + lump;
    float gumL = max(abs(length(lo.xz * vec2(1., .92)) - .205) - .030, abs(lo.y + .012) - .034) - .014 + lump;
    gumU = smax(gumU, mouth(p.xy) - .006, .02); gumL = smax(gumL, mouth(p.xy) - .006, .02);
    float tongue = ell(p - vec3(.02, YM - D * .90 + .05, .30), vec3(.125, .055 + .03 * D, .25)) + (noise(p * 40.) - .5) * .008;
    tongue = smax(tongue, -(abs(p.x - .02) * .6 + .0) + .004, .03);
    r = U(r, vec2(min(min(gumU, gumL), tongue), 4.));
    // strings of spit
    for (float i = 0.; i < 6.; i++) {
      float x = (hash1(i + 11.) - .5) * .30, w = .0022 + .0035 * abs(p.y - (YM - D * .5)) / max(D, .1);
      float sag = .02 * sin(p.y * 8. + i);
      if (D > .15 && D < .30 + hash1(i + 20.) * .7) r = U(r, vec2((length(p.xz - vec2(x + sag * .4, .60 + sag - abs(x) * .25)) - w) * .7, 6.));
    }
  }
  r = U(r, vec2(hair(p) * .5, 5.));
  r = U(r, vec2(wisps(p), 5.));
  return r;
}

vec3 normal(vec3 p, float e) {
  vec2 k = vec2(1, -1);
  return normalize(k.xyy * map(p + k.xyy * e, true).x + k.yyx * map(p + k.yyx * e, true).x + k.yxy * map(p + k.yxy * e, true).x + k.xxx * map(p + k.xxx * e, true).x);
}

float shadow(vec3 p, vec3 l, float far, float j) {
  float t = .02 + .015 * j, s = 1.;
  for (int i = 0; i < 40; i++) {
    float d = map(p + l * t, false).x;
    s = min(s, 14. * d / t);
    t += clamp(d * .7, .012, .14);
    if (s < .004 || t > far) break;
  }
  s = clamp(s, 0., 1.); return s * s * (3. - 2. * s);
}
float occlusion(vec3 p, vec3 n) {
  float o = 0., w = 1.;
  for (int i = 1; i < 7; i++) { float h = .022 * float(i * i) * .55 + .01; o += w * max(0., h - map(p + n * h, false).x); w *= .62; }
  return exp(-3.4 * o);
}
float ggx(vec3 n, vec3 v, vec3 l, float rough, float f0) {
  vec3 h = normalize(v + l); float a = rough * rough, nh = max(dot(n, h), 0.), nl = max(dot(n, l), 0.), nv = max(dot(n, v), .02);
  float q = nh * nh * (a * a - 1.) + 1., D = a * a / (3.1416 * q * q), k = a * .5;
  float G = nl / (nl * (1. - k) + k) / (nv * (1. - k) + k) * .25;
  return D * G * (f0 + (1. - f0) * pow(1. - max(dot(v, h), 0.), 5.));
}

// Black, wet fluid leaking from the eyes and mouth.
float ooze(vec3 p) {
  vec3 q = unjaw(p); float sx = abs(p.x);
  float run = noise(vec3(p.x * 30., p.y * 2., 5.)) * .65 + noise(vec3(p.x * 70., p.y * 3.5, 8.)) * .35;
  float under = smoothstep(.05, -.05, q.y - .06) * smoothstep(-.75 + .5 * noise(vec3(p.x * 24., 0., 1.)), -.05, q.y);
  float tears = smoothstep(.50, .66, run + .26 * under - .1) * under * smoothstep(.15, .06, abs(sx - .245 - .02 * sin(q.y * 9.)));
  float m = mouth(p.xy);
  float lips = smoothstep(.075, .0, m + .06 * noise(p * 14.)) * smoothstep(.3, .5, p.z);
  float chin = smoothstep(.48, .62, run) * smoothstep(YM - jawDrop(.6) * .8, YM - jawDrop(.6) - .05, p.y) * smoothstep(.27, .10, sx) * smoothstep(-1.4 - uOpen, -.8 - uOpen, p.y) * smoothstep(.1, .3, p.z);
  return clamp(max(tears, max(lips, chin)), 0., 1.);
}

vec3 shade(vec3 p, vec3 rd, float mat, vec3 lpos, vec3 rimDir, float jit) {
  vec3 v = -rd, n = normal(p, mat == 1. ? .0016 : .0012);
  vec3 L = lpos - p; float ld = length(L); L /= ld;
  float atten = uPower / (ld * ld) * smoothstep(-2.3, -.9, p.y);
  float sh = shadow(p + n * .006, L, ld, jit), ao = occlusion(p, n);
  float nl = dot(n, L);
  vec3 q = unjaw(p); float sx = abs(q.x);
  vec3 col;

  if (mat == 1.) {
    float m = mouth(p.xy);
    float mott = fbm(q * 3.4), fine = fbm(q * 13.);
    vec3 a = mix(vec3(.20, .188, .155), vec3(.38, .362, .31), smoothstep(.3, .65, mott));
    a = mix(a, vec3(.15, .17, .135), smoothstep(.48, .72, fbm(q * 2.3 + 9.)) * .75);        // bruised green-grey
    a = mix(a, vec3(.20, .070, .065), smoothstep(.50, .74, fbm(q * 5.1 + 21.)) * .55);        // raw patches
    a *= .55 + .85 * fine;
    a *= mix(.28, 1., smoothstep(.38, .58, fbm(q * vec3(6., 2.2, 6.) + 50.)));               // grime
    a = mix(a, vec3(.012), smoothstep(-1.25, -1.75, p.y));                                   // the body is lost in the dark
    float veins = pow(ridge(q * vec3(2.6, 1.7, 2.6) + fbm(q * 3.) * 1.9), 12.) * smoothstep(.40, .64, noise(q * 2.6 + 31.));
    veins += .75 * pow(ridge(q * 8. + fbm(q * 5.) * 2.4), 12.) * smoothstep(.46, .66, noise(q * 3.7 + 12.));
    a = mix(a, vec3(.085, .075, .115), clamp(veins, 0., 1.) * .62);
    vec3 e = vec3(sx, q.yz) - EYE; float ed = length(e.xy * vec2(.9, 1.));
    a = mix(a, vec3(.040, .016, .020), smoothstep(.30, .13, ed + .07 * fine) * .93);        // sunken, bruised sockets
    a = mix(a, vec3(.085, .012, .012), smoothstep(.016, .0, abs(ell2(e.xy + vec2(0., e.x * .16 - .004), vec2(.128, uWide * .092)))) * .9); // raw lid rims
    a = mix(a, vec3(.070, .020, .022), smoothstep(.10, .0, m) * smoothstep(.3, .5, p.z));
    float inside = smoothstep(.05, .02, m) * smoothstep(.60, .50, p.z);
    a = mix(a, vec3(.10, .010, .012) * (.35 + .65 * smoothstep(-.1, .55, p.z)), inside);
    float oz = ooze(p); a = mix(a, vec3(.010, .003, .003), oz);
    float rough = mix(.50, .30, smoothstep(.4, .7, fine)); rough = mix(rough, .24, max(oz, inside));
    // light bleeds red through the skin where it turns away from the lamp
    vec3 wrap = clamp((nl + vec3(.24, .12, .09)) / (1. + vec3(.24, .12, .09)), 0., 1.);
    vec3 soft = mix(vec3(sh), vec3(sqrt(sh), sh, sh), .35);
    col = a * wrap * soft * atten * .95;
    col += vec3(1., .96, .92) * ggx(n, v, L, rough, .035) * sh * atten * 1.5;
    col *= mix(vec3(1.), vec3(.015), inside * smoothstep(.50, .02, p.z));
    col += a * vec3(.020, .026, .034) * ao;
  } else if (mat == 2.) {
    float side = sign(p.x); vec3 e = p - vec3(side * EYE.x, EYE.yz);
    vec3 look = normalize(vec3(uGaze.x - side * .05, uGaze.y, 1.));
    vec3 en = normalize(e); float c = acos(clamp(dot(en, look), -1., 1.));
    vec3 a = mix(vec3(.30, .285, .235), vec3(.21, .165, .12), smoothstep(.35, .65, fbm(en * 5.)));
    float th = atan(en.y - look.y, en.x - look.x);
    float bl = pow(ridge(vec3(th * 3.4, c * 3.2, side * 4.) + fbm(en * 9.) * .9), 9.) + .7 * pow(ridge(en * 13. + fbm(en * 7.) * 2.), 13.);
    a = mix(a, vec3(.24, .012, .010), clamp(bl, 0., 1.) * smoothstep(.22, .75, c) * .95);
    a = mix(a, vec3(.085, .018, .016), smoothstep(.45, .95, c) * .9);
    float ir = .215;
    vec3 iris = mix(vec3(.40, .43, .40), vec3(.20, .23, .22), noise(vec3(cos(th) * 7., sin(th) * 7., c * 16.)));
    iris *= mix(.55, 1.25, smoothstep(.05, .17, c));
    a = mix(a, iris, smoothstep(ir + .035, ir - .03, c));
    a = mix(a, vec3(.03, .03, .03), smoothstep(.075, .0, abs(c - ir)) * .55);
    a = mix(a, vec3(.002), smoothstep(.075, .050, c));                                      // pinprick pupil
    float lidShade = smoothstep(uWide * .098, uWide * .035, abs(e.y + abs(e.x) * .0));
    col = a * (max(nl, 0.) * .85 + .15) * sh * atten * mix(.35, 1., lidShade);
    vec3 wet = normalize(en + .03 * (vec3(noise(en * 30.), noise(en * 30. + 5.), 0.) - .5));
    col += ggx(wet, v, L, .085, .045) * atten * smoothstep(0., .3, sh + .3) * .7;
    col += a * vec3(.02, .024, .03) * ao;
  } else if (mat == 3.) {
    float k = noise(p * vec3(30., 11., 30.)), rot_ = fbm(p * vec3(9., 14., 9.));
    float D = jawDrop(.6);
    float root = smoothstep(.07, .0, min(abs(p.y - YM + .0), abs(p.y - YM + D)));
    vec3 a = mix(vec3(.62, .52, .32), vec3(.36, .24, .10), k * .8);
    a = mix(a, vec3(.08, .035, .02), smoothstep(.46, .66, rot_));
    a = mix(a, vec3(.17, .03, .02), root * .85);
    col = a * clamp((nl + .3) / 1.3, 0., 1.) * mix(.12, 1., sh) * atten * mix(.4, 1., ao);
    col += ggx(n, v, L, .17, .05) * sh * atten * 1.2;
  } else if (mat == 4.) {
    vec3 a = mix(vec3(.105, .014, .018), vec3(.018, .006, .010), smoothstep(.32, .56, fbm(p * 11.)));
    col = a * clamp((nl + .3) / 1.3, 0., 1.) * mix(.08, 1., sh) * atten * mix(.3, 1., ao);
    col += ggx(n, v, L, .19, .05) * sh * atten * 1.6;
  } else if (mat == 5.) {
    vec3 T = normalize(vec3(n.y * .2, -1., .1)); T = normalize(T - n * dot(T, n));
    vec3 h = normalize(v + L); float th = dot(T, h);
    float ks = pow(max(0., sqrt(1. - th * th)), 90.);
    col = vec3(.010, .009, .009) * max(nl + .3, 0.) * sh * atten + vec3(.55, .58, .62) * ks * .085 * sh * atten * smoothstep(-.1, .4, nl);
  } else {
    col = vec3(.35, .30, .27) * .12 * atten * sh + ggx(n, v, L, .12, .08) * atten * sh * 1.5;
  }

  // a cold light from behind picks out the outline
  float rl = max(dot(n, rimDir), 0.) * pow(1. - max(dot(n, v), 0.), 2.) ;
  col += vec3(.35, .50, .68) * rl * uRim * ao * (mat == 5. ? .35 : 1.) * smoothstep(-2.2, -.6, p.y) * (mat == 3. || mat == 4. ? .05 : 1.) * (1. - smoothstep(.06, .02, mouth(p.xy)) * smoothstep(.66, .52, p.z));
  return col;
}

void main() {
  vec2 uv = (gl_FragCoord.xy + uJitter - .5 * uRes) / (.5 * uRes.y);
  uv = rot(uRoll) * uv;
  uv *= 1. + .05 * dot(uv, uv); // cheap lens
  vec3 rdw = normalize(vec3(uv * uFov, -1.));
  mat3 R = mat3(1.);
  { float c = cos(uRot.x), s = sin(uRot.x); R = mat3(1,0,0, 0,c,s, 0,-s,c) * R;
    c = cos(uRot.z); s = sin(uRot.z); R = mat3(c,s,0, -s,c,0, 0,0,1) * R;
    c = cos(uRot.y); s = sin(uRot.y); R = mat3(c,0,-s, 0,1,0, s,0,c) * R; }
  mat3 Ri = transpose(R);
  vec3 ro = Ri * (uCam - uPos), rd = Ri * rdw, lp = Ri * (uLight - uPos), rim = Ri * normalize(vec3(.75, .55, -.65));
  float jit = hash3(vec3(gl_FragCoord.xy, uSeed));
  float t = max(0., length(ro) - 2.6); vec2 h = vec2(1., 0.); bool hit = false;
  for (int i = 0; i < 170; i++) {
    vec3 p = ro + rd * t; h = map(p, t < 6.);
    if (h.x < .0007 * t) { hit = h.y > 0.; if (hit) break; }
    t += h.x * .62; if (t > 12.) break;
  }
  vec3 col = vec3(0.);
  if (hit) { col = shade(ro + rd * t, rd, h.y, lp, rim, jit); col *= exp(-.05 * t); }
  outColor = vec4(min(col, vec3(12.)), 1.);
}
