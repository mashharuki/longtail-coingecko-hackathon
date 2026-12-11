// WebGL 1 と 2 のどちらでも動く GLSL ES 1.00。画面全体に1枚の四角を描き、色はすべてここで作る。

export const VERTEX = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

export const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2  u_res;
uniform float u_time;
uniform float u_hue;      // 銘柄の色相
uniform float u_energy;   // 動きの速さ
uniform float u_density;  // きらめきの量
uniform float u_calm;     // くすみ
uniform float u_dim;      // 暗さ
uniform float u_pulse;    // 縁の鼓動（critical）
uniform float u_burst;    // スカウトの光の輪（1 から 0）
uniform vec2  u_center;   // キャラの位置（画面の 0..1、下が 0）。光と光の輪の中心

vec3 hsl2rgb(float h, float s, float l) {
  vec3 rgb = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return l + s * (rgb - 0.5) * (1.0 - abs(2.0 * l - 1.0));
}

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p *= 2.0;
    a *= 0.5;
  }
  return v;
}

// 4 方向にのびる小さな星
float sparkle(vec2 p, float size) {
  float d = length(p);
  float glow = exp(-d * d / (size * size));
  float cross = exp(-abs(p.x) / (size * 0.25)) * exp(-abs(p.y) / (size * 2.2))
              + exp(-abs(p.y) / (size * 0.25)) * exp(-abs(p.x) / (size * 2.2));
  return glow * 0.7 + cross * 0.45;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  float aspect = u_res.x / u_res.y;
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y;
  vec2 pc = (gl_FragCoord.xy - u_center * u_res) / u_res.y;

  // ゆっくり流れる色のうねり（速さは情緒不安定の強さ）
  float t = u_time * (0.03 + 0.09 * u_energy);
  vec2 q = vec2(uv.x * aspect, uv.y);
  vec2 warp = vec2(fbm(q * 1.5 + vec2(t, 0.0)), fbm(q * 1.5 + vec2(0.0, -t) + 4.0));
  float n = fbm(q * 1.2 + warp * 1.3 + t);

  vec3 top = hsl2rgb(0.7278, 0.60, 0.90);   // ラベンダー（styles.css の --lavender）
  vec3 bottom = hsl2rgb(0.9306, 1.00, 0.99); // 下の淡いピンク（--base）
  vec3 tint = hsl2rgb(u_hue, 0.68, 0.78);    // 銘柄の色
  vec3 col = mix(bottom, top, smoothstep(0.0, 1.0, uv.y));
  col = mix(col, tint, smoothstep(0.18, 0.72, n) * 0.72);

  // キャラの後ろのやわらかい光
  // 足すのではなく白に向けて混ぜる（淡い色に足すと白飛びする）
  col = mix(col, vec3(1.0), exp(-dot(pc, pc) * 4.0) * 0.3);

  // きらめき。量は人気者の強さ。スカウトの瞬間は一時的に増え、不調のときは減っていく
  float density = clamp(u_density * (1.0 - u_calm * 0.7) + u_burst * 0.5, 0.0, 1.0);
  float s = 0.0;
  for (int l = 0; l < 3; l++) {
    float fl = float(l);
    float scale = 5.0 + fl * 3.5;
    float rise = u_time * (0.05 + 0.16 * u_energy) * (1.0 + fl * 0.5);
    vec2 g = vec2(p.x * scale, p.y * scale - rise);
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float r = hash(id + fl * 17.0);
    float present = step(1.0 - density * (0.26 - fl * 0.055), r);
    vec2 off = (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.55;
    float twinkle = 0.5 + 0.5 * sin(u_time * (1.2 + r * 3.0) + r * 6.2831);
    s += present * twinkle * sparkle(f - off, 0.05 + 0.04 * r);
  }
  col += mix(vec3(1.0), hsl2rgb(u_hue, 0.9, 0.78), 0.45) * s * 0.85;

  // スカウトの光の輪
  // 二乗は pow ではなく掛け算で（GLSL の pow は負の底が未定義で、GPU によって NaN になる）
  float rr = (length(pc) - (1.0 - u_burst) * 1.1) * 9.0;
  float ring = exp(-rr * rr) * u_burst;
  col += vec3(1.0, 0.97, 0.99) * ring * 0.7;

  // 不調のくすみと暗さ。critical は縁がゆっくり脈打つ
  float gray = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(gray), u_calm * 0.75);
  col *= 1.0 - u_dim * 0.32;
  float beat = 0.5 + 0.5 * sin(u_time * 3.6);
  float edge = smoothstep(0.25, 0.85, length(p * vec2(1.0, 1.1)));
  col *= 1.0 - edge * (0.08 + 0.28 * u_pulse * beat);

  gl_FragColor = vec4(col, 1.0);
}
`;
