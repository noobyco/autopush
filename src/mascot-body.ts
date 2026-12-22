import type { Pose } from "./mascot-motion";

// The logo as a solid shape. The numbers were fitted to the artwork, so the
// front view has the same outline and colors. Coordinates are those of the logo
// image: x points right, y down, and z towards the viewer.

const CENTER = { x: 0.6, y: 0.53, z: 0 };
// The curl on its back, from the tip to the body: x, y and radius.
const CURL = [
  [0.1163, 0.3102, 0.1042],
  [0.1824, 0.3304, 0.0562],
  [0.2133, 0.3109, 0.0367],
  [0.3417, 0.2055, 0.08],
  [0.4123, 0.2104, 0.0952],
  [0.5617, 0.3962, 0.1473],
];
const JOINT = { x: 0.4123, y: 0.2104 };
export const EYES = [
  { x: 0.6098, y: 0.5268, z: 0.2669 },
  { x: 0.8609, y: 0.5482, z: 0.1956 },
];
// In the logo, the face looks this far to the right of the viewer.
export const LOGO_YAW = 0.55;

type Point = { x: number; y: number; z: number };

function turned(point: Point, pose: Pose): Point {
  const sinY = Math.sin(pose.yaw);
  const cosY = Math.cos(pose.yaw);
  const sinP = Math.sin(pose.pitch);
  const cosP = Math.cos(pose.pitch);
  const x = point.x * cosY + point.z * sinY;
  const depth = point.z * cosY - point.x * sinY;
  return {
    x,
    y: point.y * cosP + depth * sinP,
    z: depth * cosP - point.y * sinP,
  };
}

// Where a point of the logo is once the mascot has turned.
export function locate(point: Point, pose: Pose): Point {
  const at = turned(
    { x: point.x - CENTER.x, y: point.y - CENTER.y, z: point.z },
    pose,
  );
  return { x: at.x + CENTER.x, y: at.y + CENTER.y, z: at.z };
}

export function spinMatrix(pose: Pose) {
  return [
    turned({ x: 1, y: 0, z: 0 }, pose),
    turned({ x: 0, y: 1, z: 0 }, pose),
    turned({ x: 0, y: 0, z: 1 }, pose),
  ].flatMap(({ x, y, z }) => [x, y, z]);
}

export function curlNodes(pose: Pose) {
  return CURL.flatMap(([x, y, radius]) => {
    const t = Math.max(0, Math.min(1, (0.4 - x) / 0.34));
    const bend = pose.tail * t * t * (3 - 2 * t);
    const swing = pose.swing * t;
    const dx = x - JOINT.x;
    const dy = y - JOINT.y;
    const flat = dx * Math.cos(bend) - dy * Math.sin(bend);
    return [
      JOINT.x + flat * Math.cos(swing),
      JOINT.y + dx * Math.sin(bend) + dy * Math.cos(bend),
      flat * Math.sin(swing),
      radius,
    ];
  });
}

export const bodyFragment = (palette: string) => `#version 300 es
precision highp float;
${palette}
in vec2 at;
out vec4 color;
uniform sampler2D body;
uniform mat3 spin;
uniform vec4 nodes[6];
uniform float bend;
uniform vec4 eyes; // gaze x, gaze y, open, happy
uniform vec4 mood; // fierce, star, shine, charge
uniform vec4 face; // mouth, blush, ghost, fade
const vec3 CENTER = vec3(${CENTER.x}, ${CENTER.y}, 0);

float cover(float d) { return smoothstep(0.7, -0.7, d / max(fwidth(d), 1e-4)); }
mat2 turn(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
float join(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float egg(vec3 p, vec2 middle, float angle, vec3 r) {
  p.xy = turn(-angle) * (p.xy - middle);
  float a = length(p / r), b = length(p / (r * r));
  return a * (a - 1.0) / max(b, 1e-3);
}
float tube(vec3 p, vec4 a, vec4 b) {
  vec3 ba = b.xyz - a.xyz, pa = p - a.xyz;
  float l2 = dot(ba, ba), rr = a.w - b.w, a2 = l2 - rr * rr, il2 = 1.0 / l2;
  float y = dot(pa, ba), z = y - l2;
  vec3 q = pa * l2 - ba * y;
  float x2 = dot(q, q), y2 = y * y * l2, z2 = z * z * l2;
  float k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - b.w;
  if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - a.w;
  return (sqrt(x2 * a2 * il2) + y * rr) * il2 - a.w;
}
// Distance to the round body and to the curl.
vec2 parts(vec3 p) {
  float round = join(
    join(egg(p, vec2(0.5512, 0.6315), 0.1348, vec3(0.349, 0.2653, 0.2786)),
      egg(p, vec2(0.7097, 0.4803), 0.6688, vec3(0.2926, 0.1877, 0.1971)), 0.1788),
    egg(p, vec2(0.8103, 0.471), -0.5674, vec3(0.1428, 0.1827, 0.15)), 0.0703);
  float curl = tube(p, nodes[0], nodes[1]);
  for (int i = 1; i < 5; i++) {
    curl = join(curl, tube(p, nodes[i], nodes[i + 1]), 0.0494);
  }
  return vec2(round, curl);
}
float solid(vec3 p) {
  vec2 d = parts(p);
  return join(d.x, d.y, 0.033);
}
vec3 ramp(float u) {
  vec3 c = mix(vec3(0), BLUE, clamp(u / 0.5, 0.0, 1.0));
  c = mix(c, SKY, clamp((u - 0.5) / 0.2, 0.0, 1.0));
  c = mix(c, CYAN, clamp((u - 0.7) / 0.2, 0.0, 1.0));
  return mix(c, GLOW, clamp((u - 0.9) / 0.1, 0.0, 1.0) * 0.7);
}
float star(vec2 p, float r) {
  float a = atan(p.x, -p.y), n = 6.2831853 / 5.0;
  a = mod(a + n / 2.0, n) - n / 2.0;
  vec2 q = length(p) * vec2(cos(a), abs(sin(a)));
  return dot(q - vec2(r, 0), normalize(vec2(0.62, 1.0)));
}
// Position on the surface around a point of the face, as if the surface was flat.
vec2 flatten(vec3 p, vec3 middle, vec3 normal) {
  vec3 right = normalize(cross(vec3(0, 1, 0), normal));
  return vec2(dot(p - middle, right), dot(p - middle, cross(normal, right)));
}
void eye(inout vec3 c, vec3 p, vec3 n, vec3 middle, vec3 normal, vec2 radius, vec2 axis, float inner) {
  float front = smoothstep(0.0, 0.2, dot(n, normal));
  vec2 d = flatten(p, middle, normal) - eyes.xy * vec2(0.014, 0.012);
  // The round eye closes before the happy one opens, so they never overlap.
  float lid = max(0.02, eyes.z * smoothstep(0.55, 0.0, eyes.w));
  // The eyes are tilted, but the lids close level.
  axis = normalize(mix(vec2(1, 0), axis, min(lid, 1.0)));
  vec2 e = vec2(dot(d, axis), dot(d, vec2(-axis.y, axis.x))) / radius;
  float ball = (length(vec2(e.x, e.y / lid)) - 1.0) * lid;
  float brow = -1.0 + mood.x * (0.62 + 0.5 * e.x * inner);
  ball = max(ball, brow - e.y);
  float smile = max(abs(length(e - vec2(0, 0.42)) - 0.92) - 0.17, e.y - 0.28);
  vec3 paint = mix(BLUE, CYAN, smoothstep(-1.0, 0.75, e.y + 0.18 * e.x));
  paint = mix(paint, GLOW, mood.w * smoothstep(1.3, 0.1, length(e)));
  float shine = max(cover(length(e - vec2(-0.34, -0.42)) - 0.27),
    cover(length(e - vec2(0.36, 0.4)) - 0.13));
  paint = mix(paint, BLUE, mood.y * 0.85);
  paint = mix(paint, vec3(1), shine * mood.z * (1.0 - mood.y));
  paint = mix(paint, vec3(1), cover(star(e * vec2(1, 1.1), 0.76)) * mood.y);
  c = mix(c, paint, front * (eyes.w < 0.5 ? cover(ball) : cover(smile + 0.17 * smoothstep(1.0, 0.5, eyes.w))));
  for (float i = -1.0; i < 2.0; i++) {
    vec2 b = d - vec2(i * 0.026 - inner * 0.02, radius.y * 1.2);
    b.x += b.y * 0.5;
    c = mix(c, SKY, front * cover(max(abs(b.x) - 0.006, abs(b.y) - 0.017)) * face.y);
  }
}
void main() {
  // The view stays fixed and the mascot turns, so the ray is turned back.
  vec3 from = CENTER + vec3(at - CENTER.xy, 0.8) * spin;
  vec3 ray = vec3(0, 0, -1) * spin;
  float pixel = max(fwidth(at.x), fwidth(at.y));
  float far = 0.0, near = 1.0;
  for (int i = 0; i < 64; i++) {
    float d = solid(from + ray * far);
    near = min(near, d);
    far += d * 0.94;
    if (d < 0.0002 || far > 1.6) break;
  }
  float edge = smoothstep(pixel, 0.0, near);
  vec3 p = from + ray * far;
  vec2 h = vec2(0.004, -0.004);
  vec3 n = normalize(h.xyy * solid(p + h.xyy) + h.yyx * solid(p + h.yyx)
    + h.yxy * solid(p + h.yxy) + h.xxx * solid(p + h.xxx));
  vec3 seen = spin * n;
  vec2 d = parts(p);
  float curl = 1.0 / (1.0 + exp((d.y - d.x) * 60.0));
  float rim = max(0.0, 1.0 - seen.z);
  float away = max(0.0, 1.0 - dot(n, vec3(0.018, 0.101, 0.9947)));
  // Dark where the face is, in layers towards the back, with a glowing rim that
  // is widest at the lower left, like in the logo.
  float light = dot(seen.xy, vec2(-0.75, 0.45));
  float layer = 0.1 * smoothstep(0.0, 0.35, away)
    + 0.13 * smoothstep(0.42, 0.46, away - 0.25 * light)
    + 0.12 * smoothstep(0.95, 1.0, away - 0.25 * light);
  float round = layer + (0.95 + 0.5 * light) * pow(rim, 1.7);
  float tail = 0.3 + 0.5 * pow(rim, 1.5) - dot(seen.xy, vec2(0.2, 0.27))
    + 0.13 * smoothstep(0.0, 0.05, dot(seen.xy, vec2(-0.5, -0.6)) - 0.28);
  vec3 c = ramp(mix(round, tail, curl));
  // Facing the way it does in the logo, it is painted with the artwork itself.
  vec2 paper = p.xy;
  vec2 joint = vec2(${JOINT.x}, ${JOINT.y});
  paper = mix(paper, joint + turn(-bend * smoothstep(0.4, 0.06, paper.x)) * (paper - joint), curl);
  // The shape is a hair larger than the artwork, so the edge samples further in.
  vec4 art = texture(body, paper - n.xy * 0.014 * smoothstep(0.55, 1.0, length(n.xy)));
  float same = smoothstep(0.93, 0.995, spin[2][2]) * smoothstep(0.08, 0.3, n.z);
  same *= mix(1.0, smoothstep(0.7, 0.2, abs(bend)), curl);
  c = mix(c, art.rgb / max(art.a, 0.001), same * smoothstep(0.9, 1.0, art.a));
  if (face.z > 0.0) {
    color = vec4(SKY, 1) * edge * face.z;
    return;
  }
  eye(c, p, n, vec3(0.6098, 0.5268, 0.2669), vec3(0.0239, -0.2324, 0.9723),
    vec2(0.1182, 0.139), vec2(0.917, 0.399), 1.0);
  eye(c, p, n, vec3(0.8609, 0.5482, 0.1956), vec3(0.5372, -0.0827, 0.8394),
    vec2(0.081, 0.0935), vec2(0.969, 0.247), -1.0);
  vec3 lipNormal = vec3(0.3409, 0.1851, 0.9217);
  vec2 m = flatten(p, vec3(0.752, 0.655, 0.2437), lipNormal)
    / vec2(0.046, 0.08 * max(face.x, 0.01));
  float lips = max(length(m) - 1.0, -m.y);
  c = mix(c, mix(GLOW, BLUE, cover(length(m - vec2(0, 1.0)) - 0.62)),
    cover(lips) * smoothstep(0.05, 0.2, face.x) * smoothstep(0.0, 0.2, dot(n, lipNormal)));
  color = vec4(c, 1) * edge * face.w;
}`;
