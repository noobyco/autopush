import { pets, type Pet, type PetName, type Vec } from "./pet-bodies.ts";
import type { PetPose } from "./pet-motion";

// The part of a pet's space that a frame shows. The pet stands on y = 0.
export const FRAME = { width: 2, height: 1.56, floor: 0.14 };
const TAIL_BONES = 6;
// The camera looks down a little.
const TILT = 0.13;

type Matrix = [Vec, Vec, Vec];
type Node = [x: number, y: number, z: number, radius: number];

const turnY = (angle: number): Matrix => [
  [Math.cos(angle), 0, Math.sin(angle)],
  [0, 1, 0],
  [-Math.sin(angle), 0, Math.cos(angle)],
];
const turnZ = (angle: number): Matrix => [
  [Math.cos(angle), Math.sin(angle), 0],
  [-Math.sin(angle), Math.cos(angle), 0],
  [0, 0, 1],
];
const turnX = (angle: number): Matrix => [
  [1, 0, 0],
  [0, Math.cos(angle), Math.sin(angle)],
  [0, -Math.sin(angle), Math.cos(angle)],
];
const apply = (m: Matrix, v: Vec): Vec => [
  m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2],
  m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2],
  m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2],
];
const times = (a: Matrix, b: Matrix): Matrix => [
  apply(a, b[0]),
  apply(a, b[1]),
  apply(a, b[2]),
];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Turns a pose into the places of all moving parts.
function rig(pet: Pet, pose: PetPose) {
  const [hipX, hipY, hipR] = pet.hip;
  const [chestX, chestY, chestR] = pet.chest;
  // 1 when the pet faces right and -1 when it faces left.
  const side = Math.max(-1, Math.min(1, Math.cos(pose.turn) * 2));
  const hip = {
    x: hipX + pose.tuck,
    y: mix(hipR * 0.92, hipY, pose.hip),
  };
  const chest = {
    x: chestX + pose.reach,
    y: mix(chestR * 0.92, chestY, pose.chest) + pose.rise,
  };
  const pitch =
    Math.atan2(chest.y - hip.y, chest.x - hip.x) -
    Math.atan2(chestY - hipY, chestX - hipX);
  const bodyAt: Vec = [(hip.x + chest.x) / 2, (hip.y + chest.y) / 2, 0];

  const hidden = (at: Vec): Vec => [
    mix(at[0], bodyAt[0], pose.hide),
    mix(at[1], bodyAt[1], pose.hide * 0.8),
    mix(at[2], bodyAt[2], pose.hide * 0.6),
  ];
  const headAt = hidden([
    chest.x + pet.neck[0] + pose.headX,
    chest.y + pet.neck[1] + pose.headY,
    0,
  ]);
  const headTurn = times(
    times(turnY(pose.look * side), turnZ(pose.nod)),
    turnX(pose.tilt * side),
  );

  const legs: Node[] = [];
  const feet: Vec[] = [];
  const [top, foot] = pet.legs.radius;
  for (const front of [true, false]) {
    const [offset, z] = front ? pet.legs.front : pet.legs.back;
    const joint = front ? chest : hip;
    const rest = (front ? chestX : hipX) + offset;
    for (const sign of [1, -1]) {
      const near = sign * side > 0;
      const [x, y] = front
        ? near
          ? [pose.nearX, pose.nearY]
          : [pose.farX, pose.farY]
        : [pose.backX, pose.backY];
      const step =
        pose.steps[(front ? 0 : 2) + (near ? 0 : 1)] ?? ([0, 0] as const);
      const root: Vec = [
        joint.x + offset * 0.6,
        joint.y - (front ? chestR : hipR) * 0.3,
        sign * z * 0.85,
      ];
      const out = front ? (near ? pose.nearOut : pose.farOut) : pose.spread;
      let at: Vec = [rest + x + step[0], foot + y + step[1], sign * (z + out)];
      if (y > 0) {
        // A raised paw gets no further than the leg is long.
        const reach = [at[0] - root[0], at[1] - root[1], at[2] - root[2]];
        const most = Math.max(
          (front ? chestY : hipY) * 0.95 + 0.03,
          (front ? chestR : hipR) + 0.12,
        );
        const keep = Math.min(1, most / Math.hypot(...reach));
        at = root.map((value, axis) => value + reach[axis] * keep) as Vec;
      }
      at = hidden(at);
      legs.push([...hidden(root), top], [...at, foot]);
      if (front) {
        feet.push(at);
      }
    }
  }

  const tail: Node[] = [];
  let angle = pet.tail.angle + pose.tail + pitch * 0.6;
  let [x, y] = apply(turnZ(pitch), [pet.tail.at[0], pet.tail.at[1], 0]);
  x += hip.x;
  y += hip.y;
  let z = 0;
  let sway = 0;
  for (let index = 0; index <= TAIL_BONES; index++) {
    const radius = mix(...pet.tail.radius, index / TAIL_BONES);
    tail.push([...hidden([x, Math.max(radius, y), z]), radius]);
    const length = pet.tail.length / TAIL_BONES;
    x += Math.cos(angle) * Math.cos(sway) * length;
    y += Math.sin(angle) * length;
    z += Math.cos(angle) * Math.sin(sway) * length;
    angle += pet.tail.curl + pose.curl;
    sway += pose.sway * 0.4;
  }

  const ears: Node[] = [];
  let bend = 0;
  let place: Vec = [0, 0, 0];
  pet.ears?.path.forEach(([x, y, z, radius], index, path) => {
    const before = path[index - 1];
    if (before) {
      const out = apply(turnZ(bend), [
        x - before[0],
        y - before[1],
        z - before[2],
      ]);
      place = [place[0] + out[0], place[1] + out[1], place[2] + out[2]];
    } else {
      place = [x, y, z];
    }
    bend += pose.ears;
    ears.push([...place, radius]);
  });

  return {
    view: times(turnX(TILT), turnY(pose.turn)),
    bodyAt,
    bodyTurn: turnZ(pitch),
    headAt,
    headTurn,
    headSize: 1 - pose.hide * 0.5,
    legSize: 1 - pose.hide * 0.6,
    propAt: [
      (feet[0][0] + feet[1][0]) / 2 + 0.05,
      (feet[0][1] + feet[1][1]) / 2 + 0.02,
      0,
    ] as Vec,
    hip: [hip.x, hip.y, 0, hipR] as Node,
    chest: [chest.x, chest.y, 0, chestR] as Node,
    legs,
    tail,
    ears,
  };
}

const number = (value: number) => {
  const text = String(Math.round(value * 1e5) / 1e5);
  return /[.e]/.test(text) ? text : text + ".0";
};
const vec = (values: readonly number[]) =>
  `vec${values.length}(${values.map(number).join(",")})`;
function rgb(hex: string): Vec {
  const value = parseInt(hex.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255].map(
    (part) => part / 255,
  ) as Vec;
}

// Writes the shader for one pet, so that the graphics card only does the work
// this pet needs.
export function petFragment(pet: Pet) {
  const parts: {
    distance: string;
    color: string;
    blend: number;
    plain?: boolean;
  }[] = [];
  const part = (
    distance: string,
    color: string,
    blend: number,
    plain?: boolean,
  ) => parts.push({ distance, color: vec(rgb(color)), blend, plain });
  const spotColors = { body: "", head: "" };

  part("tube(p, hip, chest)", pet.color, 0.02);
  part(
    "egg(h, vec3(0), " + vec(pet.head) + ") * headSize",
    pet.headColor ?? pet.color,
    0.025,
  );
  for (let leg = 0; leg < 4; leg++) {
    const color = (leg > 1 && pet.legs.backColor) || pet.legs.color;
    part(`tube(p, legs[${leg * 2}], legs[${leg * 2 + 1}])`, color, 0.03);
  }
  for (let bone = 0; bone < TAIL_BONES; bone++) {
    const { colors } = pet.tail;
    part(
      `tube(p, tail[${bone}], tail[${bone + 1}])`,
      colors[(bone + 1) % colors.length],
      0.012,
    );
  }
  const earBones = (pet.ears?.path.length ?? 1) - 1;
  for (let bone = 0; bone < earBones; bone++) {
    const ears = pet.ears!;
    part(
      `tube(hm, ears[${bone}], ears[${bone + 1}]) * headSize`,
      ears.color,
      0.04,
    );
    if (ears.inner) {
      const inner = (index: number) =>
        `inner(ears[${index}], ${number(ears.path[index][3])})`;
      part(
        `tube(hm, ${inner(bone)}, ${inner(bone + 1)}) * headSize`,
        ears.inner,
        0.002,
      );
    }
  }

  const space = { body: "b", head: "h", jaw: "j", prop: "o" };
  const scale = { body: "", head: "headSize", jaw: "headSize", prop: "props" };
  const place = (bone: keyof typeof space, mirror?: boolean) =>
    mirror ? space[bone] + "m" : space[bone];
  const scaled = (distance: string, bone: keyof typeof space) =>
    scale[bone] ? `${distance} * ${scale[bone]}` : distance;
  for (const ball of pet.balls) {
    const size = vec(ball.size) + (ball.stuffed ? " * cheeks" : "");
    const at = place(ball.bone, ball.mirror);
    part(
      scaled(`egg(${at}, ${vec(ball.at)}, ${size})`, ball.bone),
      ball.color,
      ball.blend ?? 0.01,
      ball.plain,
    );
  }
  for (const cone of pet.cones) {
    const at = place(cone.bone, cone.mirror);
    const [from, to] = cone.radius;
    part(
      scaled(
        `tube(${at}, ${vec([...cone.from, from])}, ${vec([...cone.to, to])})`,
        cone.bone,
      ),
      cone.color,
      cone.blend ?? 0.01,
    );
  }

  for (const spot of pet.spots) {
    const local = `(${place(spot.bone, spot.mirror)} - ${vec(spot.at)})`;
    const lean = spot.lean ?? 0;
    const turned = lean ? `leaned(${local}, ${number(lean)})` : local;
    const amount = spot.soft
      ? `smoothstep(1.0, 0.2, length(${turned} / ${vec(spot.size)})) * (0.55 + 0.45 * blush)`
      : `cover((length(${turned} / ${vec(spot.size)}) - 1.0) * ${number(Math.min(...spot.size))})`;
    spotColors[spot.bone] +=
      `  c = mix(c, ${vec(rgb(spot.color))}, ${amount});\n`;
  }

  const isHead = (distance: string) =>
    /\((h|hm|j|jm),/.test(distance) && !distance.includes("ears[");
  const { eye, mouth } = pet;
  const unit = (v: Vec) => {
    const length = Math.hypot(...v);
    return vec(v.map((value) => value / length));
  };
  return `#version 300 es
precision highp float;
in vec2 at;
out vec4 color;
uniform mat3 view;
uniform mat3 bodyTurn;
uniform vec3 bodyAt;
uniform mat3 headTurn;
uniform vec3 headAt;
uniform vec3 propAt;
uniform vec4 hip;
uniform vec4 chest;
uniform vec4 legs[8];
uniform vec4 tail[${TAIL_BONES + 1}];
uniform vec4 ears[${Math.max(1, earBones + 1)}];
uniform vec4 eyes; // gaze x, gaze y, open, happy
uniform float headSize;
uniform float props;
uniform float cheeks;
uniform float open;
uniform float blush;
uniform float pixel;

float cover(float d) { return smoothstep(0.7, -0.7, d / pixel); }
float join(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float egg(vec3 p, vec3 middle, vec3 r) {
  p -= middle;
  float a = length(p / r), b = length(p / (r * r));
  return a * (a - 1.0) / max(b, 1e-3);
}
float tube(vec3 p, vec4 a, vec4 b) {
  vec3 ba = b.xyz - a.xyz, pa = p - a.xyz;
  float l2 = max(dot(ba, ba), 1e-6), rr = a.w - b.w, a2 = l2 - rr * rr, il2 = 1.0 / l2;
  float y = dot(pa, ba), z = y - l2;
  vec3 q = pa * l2 - ba * y;
  float x2 = dot(q, q), y2 = y * y * l2, z2 = z * z * l2;
  float k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - b.w;
  if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - a.w;
  return (sqrt(x2 * max(a2, 0.0) * il2) + y * rr) * il2 - a.w;
}
vec4 inner(vec4 node, float radius) { return vec4(node.xyz + vec3(radius * 0.5, 0, 0), radius * 0.62); }
vec3 leaned(vec3 p, float a) { return vec3(p.x, p.y * cos(a) + p.z * sin(a), p.z * cos(a) - p.y * sin(a)); }
#define LOCALS \\
  vec3 b = (p - bodyAt) * bodyTurn, bm = vec3(b.xy, abs(b.z)); \\
  vec3 h = (p - headAt) * headTurn / headSize, hm = vec3(h.xy, abs(h.z)); \\
  vec3 j = h - ${vec([...(pet.hinge ?? [0, 0]), 0])}; \\
  j.xy = mat2(cos(open), sin(open), -sin(open), cos(open)) * j.xy; \\
  vec3 jm = vec3(j.xy, abs(j.z)), o = (p - propAt) / max(props, 0.01), om = vec3(o.xy, abs(o.z));
float map(vec3 p) {
  LOCALS
  float d = ${parts[0].distance};
${parts
  .slice(1)
  .map(({ distance, blend }) => `  d = join(d, ${distance}, ${number(blend)});`)
  .join("\n")}
  return d;
}
void eye(inout vec3 c, vec3 p, vec3 n, float inner) {
  vec3 middle = ${vec(eye.at)}, normal = ${unit(eye.facing)};
  float front = smoothstep(0.1, 0.3, dot(n, normal));
  vec3 right = normalize(cross(vec3(0, 1, 0), normal));
  vec2 size = ${vec(eye.size)};
  vec2 e = vec2(dot(p - middle, right), dot(p - middle, cross(normal, right))) / size;
  // The highlights stay on the same side in both eyes.
  vec2 lit = vec2(e.x * inner, e.y);
  vec2 iris = lit - eyes.xy * vec2(0.16, 0.12);
  float line = pixel / size.y;
  float lid = clamp(eyes.z * (1.0 - eyes.w), 0.0, 1.3);
  if (lid > 0.2) {
    float r = length(vec2(e.x, e.y / lid));
    float w = max(0.7 * line, 0.05);
    vec3 paint = mix(${vec(rgb(eye.top))}, ${vec(rgb(eye.bottom))}, smoothstep(0.35, -0.85, iris.y));
    paint = mix(paint, ${vec(rgb(eye.top))} * 0.55, smoothstep(0.5 + w, 0.5 - w, length(iris * vec2(1, 0.85))));
    paint = mix(paint, vec3(1), smoothstep(w, -w, length((iris - vec2(-0.32, 0.4)) * vec2(1, 0.9)) - 0.34));
    paint = mix(paint, vec3(1), 0.9 * smoothstep(w, -w, length(iris - vec2(0.38, -0.42)) - 0.17));
    // The upper lash is a thick line that ends in a small wing.
    float lash = smoothstep(1.0 - w, 1.0 + w, r * (1.0 + 0.16 * smoothstep(-0.2, 0.7, e.y / lid)));
    paint = mix(paint, ${vec(rgb(eye.top))} * 0.5, lash);
    c = mix(c, paint, front * smoothstep(1.04 + w, 1.04 - w, r));
  } else {
    // Closed: an arc that points up when happy and down when asleep.
    float up = eyes.w > 0.5 ? 1.0 : -1.0;
    vec2 a = vec2(e.x, (e.y + 0.1) * up + 0.42);
    float arc = max(abs(length(a) - 0.92) - max(0.12, 0.9 * line), 0.1 - a.y);
    c = mix(c, ${vec(rgb(eye.closed ?? eye.top))} * 0.9, front * smoothstep(line, -line, arc));
  }
}
${
  mouth
    ? `void lips(inout vec3 c, vec3 p, vec3 n) {
  vec3 middle = ${vec(mouth.at)}, normal = ${unit(mouth.facing)};
  float front = smoothstep(0.15, 0.35, dot(n, normal));
  vec2 m = vec2(p.z - middle.z, dot(p - middle, vec3(-normal.y, normal.x, 0))) / ${number(mouth.width)};
  float line = max(0.17, 0.75 * pixel / ${number(mouth.width)});
  float soft = pixel / ${number(mouth.width)} * 0.7;
  vec3 dark = vec3(0.42, 0.18, 0.22);
  if (open > 0.05) {
    vec2 o = vec2(m.x / 0.85, m.y / (1.9 * open));
    float hole = max(length(o) - 1.0, m.y - 0.02);
    vec3 paint = mix(vec3(0.62, 0.16, 0.24), vec3(1, 0.56, 0.6), smoothstep(-0.35, -0.6, o.y));
    c = mix(c, dark, front * smoothstep(soft, -soft, hole - line * 0.7));
    c = mix(c, paint, front * smoothstep(soft, -soft, hole));
  }
  ${
    mouth.cat
      ? `vec2 w = vec2(abs(m.x) - 0.62, m.y);
  float d = max(abs(length(w) - 0.62) - line, m.y);
  d = min(d, max(abs(m.x) - line * 0.8, max(-m.y - 0.05, m.y - 0.45)));`
      : `float d = max(abs(length(m - vec2(0, 1.1)) - 1.4) - line, m.y - 0.35);`
  }
  c = mix(c, dark, front * smoothstep(soft, -soft, d));
}`
    : ""
}
vec3 paint(vec3 p, vec3 n) {
  LOCALS
  float near = 1e3, d;
  vec3 c = vec3(1);
  int group = 0;
${parts
  .map(
    ({ distance, color, plain }, index) =>
      `  d = ${distance}; if (d < near) { near = d; c = ${color}; group = ${
        plain
          ? 0
          : index === 0 || /\((b|bm),/.test(distance)
            ? 1
            : isHead(distance)
              ? 2
              : 0
      }; }`,
  )
  .join("\n")}
  if (group == 1) {
${spotColors.body}  } else if (group == 2) {
${spotColors.head}    vec3 local = n * headTurn;
    float side = h.z < 0.0 ? -1.0 : 1.0;
    eye(c, hm, vec3(local.xy, local.z * side), side);
    ${mouth ? "lips(c, h, local);" : ""}
  }
  return c;
}
void main() {
  // The view stays fixed and the pet turns, so the ray is turned back.
  vec3 from = vec3(at, 1.6) * view;
  vec3 ray = vec3(0, 0, -1) * view;
  float width = max(0.0125, pixel * 1.1);
  float far = 0.0, before = 1e3, near = 1e3, nearAt = 0.0, line = 0.0;
  bool hit = false;
  for (int i = 0; i < 72; i++) {
    float d = map(from + ray * far);
    if (d < 0.0012) { hit = true; break; }
    // The ray passed close to an edge and moves on, so the edge gets a line.
    if (d > before && before < near && before < width + pixel) {
      near = before;
      nearAt = far - before * 0.9;
      line = smoothstep(width + pixel * 0.7, width - pixel * 0.7, near);
      if (line > 0.99) { break; }
    }
    before = d;
    far += max(d * 0.9, 0.0025);
    if (far > 3.2) { break; }
  }
  if (!hit && line <= 0.0) { color = vec4(0); return; }
  vec3 inkAt = from + ray * nearAt;
  vec3 c = vec3(0);
  if (hit) {
    vec3 p = from + ray * far;
    vec2 e = vec2(0.003, -0.003);
    vec3 n = normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx)
      + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
    vec3 seen = view * n;
    c = paint(p, n);
    // Two flat tones with a crisp border, like a painted cel.
    float light = dot(seen, normalize(vec3(-0.42, 0.72, 0.6)));
    float crease = smoothstep(0.3, 0.5, map(p + n * 0.07) / 0.07);
    float lit = smoothstep(-0.02, 0.05, light) * crease;
    vec3 shade = c * mix(vec3(0.8, 0.66, 0.78), vec3(0.86, 0.78, 0.88), smoothstep(-0.7, 0.1, light));
    c = mix(shade, c, lit);
    c = mix(c, vec3(1), 0.22 * smoothstep(0.86, 0.9, light) * lit);
    c += 0.16 * smoothstep(0.62, 0.72, 1.0 - seen.z) * smoothstep(0.1, 0.4, seen.x) * vec3(1, 0.92, 1);
  }
  if (line > 0.0) {
    vec3 ink = paint(inkAt, ray) * vec3(0.46, 0.3, 0.38);
    c = hit ? mix(c, ink, line) : ink;
  }
  color = vec4(min(c, 1.0), 1) * (hit ? 1.0 : line);
}`;
}

const VERTEX = `#version 300 es
in vec2 uv;
out vec2 at;
void main() {
  at = vec2((uv.x - 0.5) * ${number(FRAME.width)}, uv.y * ${number(FRAME.height)} - ${number(FRAME.floor)});
  gl_Position = vec4(uv * 2.0 - 1.0, 0, 1);
}`;

function compile(gl: WebGL2RenderingContext, pet: Pet) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, petFragment(pet)],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) || "Shader failed");
    }
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, "uv");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || "Program failed");
  }
  const places = new Map<string, WebGLUniformLocation | null>();
  return {
    program,
    at(name: string) {
      if (!places.has(name)) {
        places.set(name, gl.getUniformLocation(program, name));
      }
      return places.get(name)!;
    },
  };
}

// The point a flip turns around.
export function middleOf(name: PetName, pose: PetPose) {
  const { hip, chest } = pets[name];
  return (hip[1] * pose.hip + chest[1] * pose.chest) / 2 + 0.1;
}

// Draws one pet at a time. Callers copy the result to their own canvas, so all
// previews and the walking pet share a single graphics context.
export function createStage() {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2");
  if (!context) {
    return;
  }
  const gl = context;
  const programs = new Map<PetName, ReturnType<typeof compile>>();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  return {
    get lost() {
      return gl.isContextLost();
    },
    // `unit` is the number of pixels for one unit of the pet's space.
    draw(name: PetName, pose: PetPose, unit: number) {
      const pet = pets[name];
      let shader = programs.get(name);
      if (!shader) {
        shader = compile(gl, pet);
        programs.set(name, shader);
      }
      const width = Math.round(FRAME.width * unit);
      const height = Math.round(FRAME.height * unit);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const { at } = shader;
      const body = rig(pet, pose);
      gl.viewport(0, 0, width, height);
      gl.useProgram(shader.program);
      gl.uniformMatrix3fv(at("view"), false, body.view.flat());
      gl.uniformMatrix3fv(at("bodyTurn"), false, body.bodyTurn.flat());
      gl.uniform3fv(at("bodyAt"), body.bodyAt);
      gl.uniformMatrix3fv(at("headTurn"), false, body.headTurn.flat());
      gl.uniform3fv(at("headAt"), body.headAt);
      gl.uniform3fv(at("propAt"), pose.prop > 0.02 ? body.propAt : [0, -9, 0]);
      gl.uniform4fv(at("hip"), body.hip);
      gl.uniform4fv(at("chest"), body.chest);
      gl.uniform4fv(
        at("legs"),
        body.legs.flatMap(([x, y, z, r]) => [x, y, z, r * body.legSize]),
      );
      gl.uniform4fv(at("tail"), body.tail.flat());
      if (body.ears.length) {
        gl.uniform4fv(at("ears"), body.ears.flat());
      }
      gl.uniform4f(at("eyes"), pose.gazeX, pose.gazeY, pose.open, pose.happy);
      gl.uniform1f(at("headSize"), body.headSize);
      gl.uniform1f(at("props"), Math.max(0.02, pose.prop));
      gl.uniform1f(at("cheeks"), 1 + pose.cheeks * 0.45);
      gl.uniform1f(at("open"), pet.hinge ? pose.mouth * 0.75 : pose.mouth);
      gl.uniform1f(at("blush"), pose.blush);
      gl.uniform1f(at("pixel"), 1 / unit);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return canvas;
    },
    destroy() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
export type Stage = NonNullable<ReturnType<typeof createStage>>;
