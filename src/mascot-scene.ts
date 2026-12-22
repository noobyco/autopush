import type { Effect, Pose } from "./mascot-motion";

// The canvas shows this many logo widths, so the effects have room.
export const VIEW = 3.2;
export const GROUND = 0.7;
// The point of the logo image that stands on the ground.
export const FOOT = { x: 0.55, y: 0.9 };
const EYES = [
  { x: 0.61, y: 0.527 },
  { x: 0.861, y: 0.548 },
];

type Color = [number, number, number];
// Sampled from the logo. The face uses only these. Effects may add pale, pink
// and white.
const blue: Color = [0.02, 0.25, 0.98];
const sky: Color = [0.01, 0.6, 1];
const cyan: Color = [0.01, 0.94, 0.99];
const glow: Color = [0.68, 0.98, 0.99];
const black: Color = [0, 0, 0];
const pale: Color = [0.62, 0.86, 1];
const pink: Color = [1, 0.4, 0.66];

const palette = Object.entries({ blue, sky, cyan, glow })
  .map(([name, color]) => `const vec3 ${name.toUpperCase()} = vec3(${color});`)
  .join("\n");

// Empty space around the silhouette that the aura burns from.
const PADDING = 0.25;

const project = `
vec4 project(vec2 world) {
  return vec4(world.x / ${VIEW / 2}, (world.y + ${GROUND}) / ${VIEW / 2} - 1.0, 0, 1);
}`;

const bodyVertex = `#version 300 es
in vec2 uv;
out vec2 at;
uniform vec4 place; // x, y, rotation, tail
uniform vec4 shape; // width, height, lean
${project}
mat2 turn(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
void main() {
  at = uv;
  vec2 p = uv;
  // The curl at the top left bends like a tail. Only what lies above this line
  // belongs to it, so the back of the body stays still.
  float above = smoothstep(0.0, 0.04, 0.47 - 0.46 * (uv.x - 0.12) - uv.y);
  float bend = smoothstep(0.4, 0.06, uv.x) * above;
  vec2 joint = vec2(0.34, 0.24);
  p = joint + turn(place.w * bend) * (p - joint);
  p = vec2(p.x - ${FOOT.x}, ${FOOT.y} - p.y);
  p.x += shape.z * p.y * p.y;
  p *= shape.xy;
  // A flattened mascot spreads at the bottom, like a drop.
  p.x *= 1.0 + max(0.0, 0.7 - shape.y) * (1.0 - uv.y * -0.3) * 0.5;
  vec2 middle = vec2(0.0, 0.42 * shape.y);
  p = middle + turn(place.z) * (p - middle);
  gl_Position = project(p + place.xy);
}`;

const bodyFragment = `#version 300 es
precision highp float;
${palette}
in vec2 at;
out vec4 color;
uniform sampler2D body;
uniform vec4 eyes; // gaze x, gaze y, open, happy
uniform vec4 mood; // fierce, star, shine, charge
uniform vec4 face; // mouth, blush, ghost, fade
float cover(float d) { return smoothstep(0.7, -0.7, d / fwidth(d)); }
float star(vec2 p, float r) {
  float a = atan(p.x, -p.y), n = 6.2831853 / 5.0;
  a = mod(a + n / 2.0, n) - n / 2.0;
  vec2 q = length(p) * vec2(cos(a), abs(sin(a)));
  return dot(q - vec2(r, 0), normalize(vec2(0.62, 1.0)));
}
void eye(inout vec3 c, vec2 center, vec2 radius, vec2 axis, float inner) {
  vec2 d = at - center - eyes.xy * vec2(0.022, 0.018);
  // The round eye closes before the happy one opens, so they never overlap.
  float lid = max(0.02, eyes.z * smoothstep(0.55, 0.0, eyes.w));
  // The eyes are tilted, but the lids close level.
  axis = normalize(mix(vec2(1, 0), axis, min(lid, 1.0)));
  vec2 e = vec2(dot(d, axis), dot(d, vec2(-axis.y, axis.x))) / radius;
  float ball = (length(vec2(e.x, e.y / lid)) - 1.0) * lid;
  float brow = -1.0 + mood.x * (0.62 + 0.5 * e.x * inner);
  ball = max(ball, brow - e.y);
  float smile = max(abs(length(e - vec2(0, 0.42)) - 0.92) - 0.17, e.y - 0.28);
  vec3 paint = mix(BLUE, CYAN,
    smoothstep(-1.0, 0.75, e.y + 0.18 * e.x));
  paint = mix(paint, GLOW, mood.w * smoothstep(1.3, 0.1, length(e)));
  float shine = max(cover(length(e - vec2(-0.34, -0.42)) - 0.27),
    cover(length(e - vec2(0.36, 0.4)) - 0.13));
  paint = mix(paint, BLUE, mood.y * 0.85);
  paint = mix(paint, vec3(1), shine * mood.z * (1.0 - mood.y));
  paint = mix(paint, vec3(1), cover(star(e * vec2(1, 1.1), 0.76)) * mood.y);
  c = mix(c, paint, eyes.w < 0.5 ? cover(ball) : cover(smile + 0.17 * smoothstep(1.0, 0.5, eyes.w)));
  for (float i = -1.0; i < 2.0; i++) {
    vec2 b = d - vec2(i * 0.026 - inner * 0.02, radius.y * 1.2);
    b.x += b.y * 0.5;
    c = mix(c, SKY, cover(max(abs(b.x) - 0.006, abs(b.y) - 0.017)) * face.y);
  }
}
void main() {
  vec4 skin = texture(body, at);
  if (face.z > 0.0) {
    color = vec4(SKY, 1) * skin.a * face.z;
    return;
  }
  vec3 c = skin.rgb / max(skin.a, 0.001);
  eye(c, vec2(0.6098, 0.5268), vec2(0.1182, 0.1352), vec2(0.917, 0.399), 1.0);
  eye(c, vec2(0.8609, 0.5482), vec2(0.0689, 0.0935), vec2(0.969, 0.247), -1.0);
  vec2 m = (at - vec2(0.752, 0.655) - eyes.xy * 0.012) / vec2(0.044, 0.078 * max(face.x, 0.01));
  float lips = max(length(m) - 1.0, -m.y);
  c = mix(c, mix(GLOW, BLUE, cover(length(m - vec2(0, 1.0)) - 0.62)),
    cover(lips) * smoothstep(0.05, 0.2, face.x));
  color = vec4(c, 1) * skin.a * face.w;
}`;

const auraVertex = `#version 300 es
in vec2 uv;
out vec2 at;
uniform vec4 place;
uniform vec4 shape;
${project}
void main() {
  at = vec2(mix(-0.35, 1.35, uv.x), mix(-0.9, 1.1, uv.y));
  vec2 p = vec2(at.x - ${FOOT.x}, ${FOOT.y} - at.y) * shape.xy;
  gl_Position = project(p + place.xy);
}`;

const auraFragment = `#version 300 es
precision highp float;
${palette}
in vec2 at;
out vec4 color;
uniform sampler2D halo;
uniform vec2 flame; // strength, time
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f *= f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
    mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float glow(vec2 p) { return texture(halo, ${PADDING.toFixed(2)} + p * ${(1 - 2 * PADDING).toFixed(2)}).a; }
void main() {
  float t = flame.y;
  float heat = 0.0;
  // Each step looks further down for a part of the body that burns up to here.
  for (float i = 0.0; i < 12.0; i++) {
    float up = i * 0.06;
    float sway = noise(vec2(at.x * 5.0, at.y * 5.0 + t * 6.0)) - 0.5;
    vec2 p = at + vec2(sway * up * 0.7, up);
    p.x = 0.55 + (p.x - 0.55) * (1.0 + up * 0.8);
    float tongue = noise(vec2(p.x * 9.0, p.y * 1.5 + t * 4.5));
    heat = max(heat, glow(p) * (1.0 - up / (0.1 + 0.85 * tongue * tongue)));
  }
  heat *= flame.x;
  float w = fwidth(heat) + 0.004;
  float outer = smoothstep(0.12 - w, 0.12 + w, heat);
  vec3 c = mix(BLUE, SKY, smoothstep(0.34 - w, 0.34 + w, heat));
  c = mix(c, GLOW, smoothstep(0.6 - w, 0.6 + w, heat));
  color = vec4(c, 1) * outer * 0.92;
}`;

const spriteVertex = `#version 300 es
in vec2 world;
in vec2 corner;
in vec2 kind; // shape, progress
in vec4 tint;
out vec2 q;
out vec4 paint;
flat out vec2 what;
${project}
void main() {
  q = corner;
  what = kind;
  paint = tint;
  gl_Position = project(world);
}`;

const spriteFragment = `#version 300 es
precision highp float;
${palette}
in vec2 q;
in vec4 paint;
flat in vec2 what;
out vec4 color;
float cover(float d) { return smoothstep(0.7, -0.7, d / fwidth(d)); }
void main() {
  int kind = int(what.x + 0.5);
  float r = length(q), a = 0.0;
  vec3 c = paint.rgb;
  if (kind == 0) { // glint
    float d = sqrt(abs(q.x)) + sqrt(abs(q.y)) - 1.0;
    a = cover(d);
    c = mix(c, vec3(1), cover(d + 0.3));
  } else if (kind == 1) { // speed line
    a = cover(abs(q.y) - (1.0 - q.x * q.x) * 0.9);
  } else if (kind == 2) { // ring
    float width = 0.11 * (1.0 - what.y);
    a = cover(abs(r - 0.95 + width) - width);
    c = mix(c, vec3(1), cover(abs(r - 0.95 + width) - width * 0.4));
  } else if (kind == 3) { // drop
    a = cover(r - 0.95);
    c = mix(c, vec3(1), cover(length(q - vec2(-0.3, 0.35)) - 0.25));
  } else if (kind == 4) { // shadow
    a = smoothstep(1.0, 0.25, r);
  } else if (kind == 5) { // beam
    a = cover(abs(q.y) - 0.95);
    c = mix(c, CYAN, cover(abs(q.y) - 0.68));
    c = mix(c, vec3(1), cover(abs(q.y) - 0.36));
  } else if (kind == 6) { // heart
    vec2 h = vec2(abs(q.x) * 0.64, q.y * 0.6 + 0.55);
    vec2 side = h - 0.5 * max(h.x + h.y, 0.0);
    float d = h.x + h.y > 1.0
      ? length(h - vec2(0.25, 0.75)) - 0.35355
      : sqrt(min(dot(h - vec2(0, 1), h - vec2(0, 1)), dot(side, side))) * sign(h.x - h.y);
    a = cover(d);
  } else { // star
    float n = 1.2566371, g = mod(atan(q.x, q.y) + n / 2.0, n) - n / 2.0;
    vec2 p = r * vec2(cos(g), abs(sin(g)));
    a = cover(dot(p - vec2(0.95, 0), normalize(vec2(0.62, 1.0))));
  }
  color = vec4(c, 1) * a * paint.a;
}`;

type Sprite = {
  kind: number;
  x: number;
  y: number;
  width: number;
  height: number;
  color: Color;
  rot?: number;
  alpha?: number;
  progress?: number;
};
type Particle = Sprite & {
  age: number;
  life: number;
  speedX: number;
  speedY: number;
  gravity: number;
  drag: number;
  spin: number;
  grow: number;
  behind?: boolean;
  // Points along its own speed.
  aligned?: boolean;
};

const spread = (from: number, to: number) => from + Math.random() * (to - from);

function compile(
  gl: WebGL2RenderingContext,
  vertex: string,
  fragment: string,
  inputs: string[],
) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) || "Shader failed");
    }
    gl.attachShader(program, shader);
  }
  inputs.forEach((name, index) => gl.bindAttribLocation(program, index, name));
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

const CELLS = 56;
const SPRITE_SIZE = 10;

export function createScene(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
) {
  const context = canvas.getContext("webgl2", { antialias: true });
  if (!context) {
    return;
  }
  const gl = context;
  const body = compile(gl, bodyVertex, bodyFragment, ["uv"]);
  const aura = compile(gl, auraVertex, auraFragment, ["uv"]);
  const sprites = compile(gl, spriteVertex, spriteFragment, [
    "world",
    "corner",
    "kind",
    "tint",
  ]);

  const grid: number[] = [];
  for (let row = 0; row < CELLS; row++) {
    for (let column = 0; column < CELLS; column++) {
      for (const [x, y] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [0, 1],
        [1, 0],
        [1, 1],
      ]) {
        grid.push((column + x) / CELLS, (row + y) / CELLS);
      }
    }
  }
  function shape(data: number[]) {
    const vertices = gl.createVertexArray();
    gl.bindVertexArray(vertices);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    return vertices;
  }
  const mesh = shape(grid);
  const quad = shape([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]);
  const spriteMesh = gl.createVertexArray();
  const spriteBuffer = gl.createBuffer();
  gl.bindVertexArray(spriteMesh);
  gl.bindBuffer(gl.ARRAY_BUFFER, spriteBuffer);
  let offset = 0;
  [2, 2, 2, 4].forEach((size, index) => {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(
      index,
      size,
      gl.FLOAT,
      false,
      SPRITE_SIZE * 4,
      offset * 4,
    );
    offset += size;
  });

  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  function texture(unit: number, source: TexImageSource) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  texture(0, image);
  const silhouette = document.createElement("canvas");
  silhouette.width = silhouette.height = 128;
  const brush = silhouette.getContext("2d")!;
  brush.filter = "blur(4px)";
  const inset = 128 * PADDING;
  brush.drawImage(image, inset, inset, 128 - 2 * inset, 128 - 2 * inset);
  texture(1, silhouette);
  gl.useProgram(aura.program);
  gl.uniform1i(aura.at("halo"), 1);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  let particles: Particle[] = [];
  let ghosts: { pose: Pose; age: number }[] = [];
  let sinceGhost = 0;
  let clock = 0;

  function add(
    particle: Partial<Particle> & Pick<Particle, "kind" | "x" | "y">,
  ) {
    particles.push({
      width: 0.05,
      height: 0.05,
      color: cyan,
      age: 0,
      life: 0.6,
      speedX: 0,
      speedY: 0,
      gravity: 0,
      drag: 0,
      spin: 0,
      grow: 0,
      ...particle,
    });
  }

  const effects: Record<Effect, (pose: Pose) => void> = {
    ring({ x }) {
      for (const [size, color] of [
        [0.62, cyan],
        [0.4, blue],
      ] as const) {
        add({
          kind: 2,
          x,
          y: 0.02,
          width: 0.3,
          height: 0.07,
          grow: size / 0.3,
          color,
          life: 0.5,
          behind: true,
        });
      }
    },
    airRing({ x, y }) {
      add({
        kind: 2,
        x,
        y: y + 0.02,
        width: 0.22,
        height: 0.06,
        grow: 2.4,
        life: 0.42,
        behind: true,
      });
      for (let index = 0; index < 6; index++) {
        add({
          kind: 1,
          x: x + spread(-0.3, 0.3),
          y: y - 0.02,
          width: spread(0.08, 0.16),
          height: 0.01,
          speedY: -spread(1, 2),
          aligned: true,
          drag: 3,
          life: 0.3,
          color: pale,
        });
      }
    },
    dust({ x }) {
      for (let index = 0; index < 10; index++) {
        const side = index % 2 ? 1 : -1;
        const size = spread(0.03, 0.075);
        add({
          kind: 3,
          x: x + side * spread(0.2, 0.36),
          y: 0.03,
          width: size,
          height: size,
          speedX: side * spread(0.5, 1.6),
          speedY: spread(0.1, 0.7),
          gravity: -1.2,
          drag: 4,
          grow: -0.7,
          life: spread(0.35, 0.6),
          color: pale,
          behind: index % 3 > 0,
        });
      }
    },
    glints({ x, y }) {
      for (let index = 0; index < 5; index++) {
        const angle = spread(0, Math.PI);
        const size = spread(0.05, 0.12);
        add({
          kind: 0,
          x: x + Math.cos(angle) * spread(0.55, 0.85),
          y: y + 0.4 + Math.sin(angle) * spread(0.3, 0.6),
          width: size,
          height: size * 1.3,
          speedY: 0.08,
          spin: spread(-0.6, 0.6),
          life: spread(0.5, 0.9),
          age: -index * 0.07,
        });
      }
    },
    stars({ x, y }) {
      for (let index = 0; index < 9; index++) {
        const angle = spread(0.1, Math.PI - 0.1);
        const size = spread(0.04, 0.085);
        add({
          kind: 7,
          x: x + Math.cos(angle) * 0.4,
          y: y + 0.45 + Math.sin(angle) * 0.3,
          width: size,
          height: size,
          speedX: Math.cos(angle) * spread(0.7, 1.4),
          speedY: Math.sin(angle) * spread(0.7, 1.4),
          drag: 2.4,
          spin: spread(-4, 4),
          life: spread(0.6, 1),
          color: index % 3 ? cyan : pink,
        });
      }
    },
    hearts({ x, y }) {
      for (let index = 0; index < 4; index++) {
        const size = spread(0.05, 0.09);
        add({
          kind: 6,
          x: x + spread(-0.5, 0.55),
          y: y + spread(0.6, 0.9),
          width: size,
          height: size,
          speedX: spread(-0.15, 0.15),
          speedY: spread(0.35, 0.6),
          life: spread(0.8, 1.2),
          age: -index * 0.08,
          color: pink,
        });
      }
    },
    drops({ x }) {
      for (let index = 0; index < 12; index++) {
        const size = spread(0.018, 0.05);
        add({
          kind: 3,
          x: x + spread(-0.35, 0.35),
          y: 0.1,
          width: size,
          height: size,
          speedX: spread(-1.1, 1.1),
          speedY: spread(0.8, 2),
          gravity: -6,
          life: 0.7,
          color: index % 2 ? blue : cyan,
        });
      }
    },
    burst({ x, y }) {
      const lines = 18;
      for (let index = 0; index < lines; index++) {
        const angle = ((index + Math.random() * 0.7) / lines) * Math.PI * 2;
        const speed = spread(2.2, 4);
        add({
          kind: 1,
          x: x + Math.cos(angle) * 0.55,
          y: y + 0.42 + Math.sin(angle) * 0.45,
          width: spread(0.1, 0.26),
          height: spread(0.008, 0.02),
          speedX: Math.cos(angle) * speed,
          speedY: Math.sin(angle) * speed,
          drag: 5,
          aligned: true,
          life: spread(0.22, 0.4),
          color: index % 3 ? cyan : blue,
          behind: true,
        });
      }
    },
    gather({ x, y }) {
      for (let index = 0; index < 9; index++) {
        const eye = EYES[index % 2];
        const angle = spread(0, Math.PI * 2);
        const life = spread(0.28, 0.42);
        const reach = spread(0.4, 0.75);
        const targetX = x + eye.x - FOOT.x;
        const targetY = y + FOOT.y - eye.y;
        add({
          kind: 1,
          x: targetX + Math.cos(angle) * reach,
          y: targetY + Math.sin(angle) * reach,
          width: 0.07,
          height: 0.01,
          speedX: (-Math.cos(angle) * reach) / life,
          speedY: (-Math.sin(angle) * reach) / life,
          aligned: true,
          life,
          color: index % 3 ? cyan : pale,
        });
      }
    },
    rise({ x }) {
      for (let index = 0; index < 8; index++) {
        const line = index % 2 > 0;
        const size = spread(0.012, 0.032);
        add({
          kind: line ? 1 : 3,
          x: x + spread(-0.65, 0.65),
          y: spread(0, 0.15),
          width: line ? spread(0.08, 0.2) : size,
          height: line ? 0.009 : size,
          speedY: spread(1, 2.4),
          aligned: line,
          life: spread(0.4, 0.75),
          color: index % 3 ? cyan : blue,
          behind: index % 3 > 0,
        });
      }
    },
    sparks(pose) {
      const x = beamTarget(pose);
      add({ kind: 2, x, y: 0, width: 0.1, height: 0.03, grow: 2, life: 0.3 });
      for (let index = 0; index < 8; index++) {
        add({
          kind: index % 3 ? 1 : 0,
          x,
          y: 0.02,
          width: index % 3 ? 0.06 : 0.05,
          height: index % 3 ? 0.01 : 0.06,
          speedX: spread(-1.4, 1.4),
          speedY: spread(0.8, 2.4),
          gravity: -6,
          aligned: true,
          life: spread(0.25, 0.5),
          color: index % 2 ? cyan : pale,
        });
      }
    },
    slit({ x }) {
      add({
        kind: 1,
        x,
        y: 0.6,
        width: 1.1,
        height: 0.035,
        rot: Math.PI / 2,
        life: 0.28,
        color: cyan,
      });
    },
  };

  function beamTarget(pose: Pose) {
    return pose.x + 0.72 + pose.aim * 0.5;
  }

  function move(dt: number) {
    clock += dt;
    for (const particle of particles) {
      particle.age += dt;
      if (particle.age < 0) {
        continue;
      }
      const drag = Math.exp(-particle.drag * dt);
      particle.speedX *= drag;
      particle.speedY = particle.speedY * drag + particle.gravity * dt;
      particle.x += particle.speedX * dt;
      particle.y += particle.speedY * dt;
      particle.rot = particle.aligned
        ? Math.atan2(particle.speedY, particle.speedX)
        : (particle.rot ?? 0) + particle.spin * dt;
      if (particle.y < 0 && particle.gravity) {
        particle.y = 0;
        particle.speedY *= -0.35;
      }
    }
    particles = particles.filter((particle) => particle.age < particle.life);
    for (const ghost of ghosts) {
      ghost.age += dt;
    }
    ghosts = ghosts.filter((ghost) => ghost.age < 0.24);
  }

  function living(behind: boolean): Sprite[] {
    return particles
      .filter((item) => item.age >= 0 && !!item.behind === behind)
      .map((item) => {
        const progress = item.age / item.life;
        const eased = 1 - (1 - progress) ** 3;
        const pop = item.kind === 0 ? Math.sin(progress * Math.PI) : 1;
        const size = (1 + item.grow * eased) * pop;
        return {
          ...item,
          width: item.width * size,
          height: item.height * size,
          progress,
          alpha: Math.min(1, (1 - progress) * 2.5),
        };
      });
  }

  function drawSprites(list: Sprite[]) {
    if (!list.length) {
      return;
    }
    const data = new Float32Array(list.length * 6 * SPRITE_SIZE);
    let index = 0;
    for (const item of list) {
      const cos = Math.cos(item.rot ?? 0);
      const sin = Math.sin(item.rot ?? 0);
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ]) {
        const dx = x * item.width;
        const dy = y * item.height;
        data.set(
          [
            item.x + dx * cos - dy * sin,
            item.y + dx * sin + dy * cos,
            x,
            y,
            item.kind,
            item.progress ?? 0,
            ...item.color,
            item.alpha ?? 1,
          ],
          index,
        );
        index += SPRITE_SIZE;
      }
    }
    gl.useProgram(sprites.program);
    gl.bindVertexArray(spriteMesh);
    gl.bindBuffer(gl.ARRAY_BUFFER, spriteBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, list.length * 6);
  }

  function size(pose: Pose): [number, number] {
    const height = Math.max(0.12, 1 + pose.squash);
    // The volume stays about the same.
    return [pose.thin / Math.sqrt(height), height];
  }

  function drawBody(pose: Pose, ghost: number) {
    const [width, height] = size(pose);
    const tremble = pose.shake * 0.014;
    gl.useProgram(body.program);
    gl.uniform4f(
      body.at("place"),
      pose.x + tremble * Math.sin(clock * 97),
      pose.y + tremble * Math.sin(clock * 83 + 1),
      pose.rot,
      pose.tail,
    );
    gl.uniform4f(body.at("shape"), width, height, pose.lean, 0);
    gl.uniform4f(
      body.at("eyes"),
      pose.gazeX,
      pose.gazeY,
      pose.open,
      pose.happy,
    );
    gl.uniform4f(
      body.at("mood"),
      pose.fierce,
      pose.star,
      pose.shine,
      pose.charge,
    );
    gl.uniform4f(body.at("face"), pose.mouth, pose.blush, ghost, pose.fade);
    gl.bindVertexArray(mesh);
    gl.drawArrays(gl.TRIANGLES, 0, CELLS * CELLS * 6);
  }

  return {
    emit(effect: Effect, pose: Pose) {
      effects[effect](pose);
    },
    draw(pose: Pose, dt: number, trailing: boolean) {
      move(dt);
      sinceGhost += dt;
      if (trailing && sinceGhost > 0.028 && pose.fade > 0.5) {
        sinceGhost = 0;
        ghosts.push({ pose, age: 0 });
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const lift = 1 / (1 + Math.max(0, pose.y) * 2.2);
      const [width] = size(pose);
      drawSprites([
        {
          kind: 4,
          x: pose.x,
          y: 0,
          width: 0.4 * width * lift,
          height: 0.055 * lift,
          color: black,
          alpha: 0.34 * lift * pose.fade,
        },
        ...living(true),
      ]);
      if (pose.aura > 0.01) {
        gl.useProgram(aura.program);
        gl.uniform4f(aura.at("place"), pose.x, pose.y, 0, 0);
        gl.uniform4f(aura.at("shape"), ...size(pose), 0, 0);
        gl.uniform2f(aura.at("flame"), pose.aura, clock);
        gl.bindVertexArray(quad);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      for (const ghost of ghosts) {
        drawBody(ghost.pose, 0.42 * (1 - ghost.age / 0.24));
      }
      drawBody(pose, 0);
      const front: Sprite[] = [];
      if (pose.beam > 0.01) {
        const target = beamTarget(pose);
        for (const [index, eye] of EYES.entries()) {
          const x = pose.x + eye.x - FOOT.x;
          const y = pose.y + FOOT.y - eye.y;
          const endX = target + index * 0.05;
          const length = Math.hypot(endX - x, y);
          const flicker = 0.82 + 0.18 * Math.sin(clock * 70 + index);
          const beam = {
            kind: 5,
            x: (x + endX) / 2,
            y: y / 2,
            rot: Math.atan2(-y, endX - x),
            color: blue,
          };
          front.push({
            ...beam,
            width: length / 2,
            height: (0.055 - index * 0.015) * pose.beam * flicker,
          });
          const flare = 0.17 * pose.beam * flicker;
          front.push({
            kind: 0,
            x,
            y,
            width: flare,
            height: flare,
            color: cyan,
          });
        }
        front.push({
          kind: 0,
          x: target,
          y: 0.02,
          width: 0.2,
          height: 0.2,
          color: cyan,
          rot: clock * 9,
        });
      }
      drawSprites([...front, ...living(false)]);
    },
    destroy() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
export type Scene = NonNullable<ReturnType<typeof createScene>>;
