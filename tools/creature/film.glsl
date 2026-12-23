#version 300 es
// Turns the averaged light into a picture: glow, film curve, grain, dark corners.
precision highp float;
out vec4 outColor;
uniform sampler2D uSum;
uniform vec2 uRes;
uniform float uCount, uSeed, uExposure, uSplit;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 tap(vec2 u) { return texture(uSum, u).rgb / uCount; }
void main() {
  vec2 u = gl_FragCoord.xy / uRes, c = u - .5, s = c * dot(c, c) * uSplit;
  vec3 col = vec3(tap(u + s).r, tap(u).g, tap(u - s).b);
  vec3 glow = vec3(0.); float w = 0.;
  for (int i = 0; i < 48; i++) {
    float a = float(i) * 2.39996, r = sqrt(float(i) + .5) * .0062;
    vec2 o = vec2(cos(a), sin(a) * uRes.x / uRes.y) * r; float k = exp(-r * r * 700.);
    glow += max(tap(u + o) - 1.0, 0.) * k; w += k;
  }
  col += glow / w * .30;
  col *= uExposure * (1. - .95 * dot(c, c) * vec3(1., 1.03, 1.05));
  col = mix(vec3(dot(col, vec3(.3, .59, .11))), col, .86);
  col = (col * (2.51 * col + .03)) / (col * (2.43 * col + .59) + .14);
  col = pow(clamp(col, 0., 1.), vec3(1. / 2.2));
  float g = h(gl_FragCoord.xy + uSeed * 61.7) + h(gl_FragCoord.yx * 1.3 + uSeed * 17.3) - 1.;
  col += g * .045 * (1. - .6 * col);
  outColor = vec4(col, 1.);
}
