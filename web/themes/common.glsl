#version 330
// for every scene: uv = 0..1 from the top left (as in the pictures), p = centre at 0, height 1, y up
in vec2 v;
out vec3 o;
uniform float t, T;        // time, length (seconds)
uniform vec2 R;            // size in pixels
uniform sampler2D bg;      // the theme's background at time t: scene() must end on pic(uv)
uniform sampler2D title_img, extra;  // extra: a picture of the theme, "extra" under "intro" in theme.json
uniform vec3 c_bg, c_bg_center, c_accent, c_accent2, c_gold;  // from theme.json

float seg(float a, float b) { return smoothstep(a, b, t); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 17.3)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p) {
  float a = .5, s = 0.;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5; }
  return s;
}
mat2 rot(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
float px(float d) { return smoothstep(1., -1., d * R.y); }                    // 1 inside a shape (d < 0), smooth edge
vec3 pic(vec2 uv) { return texture(bg, clamp(uv, .001, .999)).rgb; }
float word(vec2 p, vec2 at, float size) {                                     // the title, centred on `at`
  vec2 q = (p - at) / size;
  vec2 uv = vec2(q.x * R.y / R.x, -q.y) + .5;
  return any(lessThan(uv, vec2(0))) || any(greaterThan(uv, vec2(1))) ? 0. : texture(title_img, uv).r;
}
vec2 to_p(vec2 uv) { return (uv - .5) * vec2(R.x / R.y, -1); }
vec2 to_uv(vec2 p) { return p * vec2(R.y / R.x, -1) + .5; }
float stars(vec2 p, float size) {
  vec2 i = floor(p * size), f = fract(p * size) - .5, h = hash2(i);
  float b = pow(hash(i + 5.), 12.);
  return b * smoothstep(.12, .0, length(f - (h - .5) * .7)) * (.6 + .4 * sin(t * 3. + h.x * 40.));
}
