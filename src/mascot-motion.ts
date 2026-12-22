import { LOGO_YAW } from "./mascot-body.ts";

// One unit is the width of the logo. The mascot stands on y = 0 and y points up.

const rest = {
  x: 0,
  y: 0,
  rot: 0,
  // Turns the head: yaw to the right, pitch down. At 0 it faces as in the logo.
  yaw: 0,
  pitch: 0,
  squash: 0,
  thin: 1,
  tail: 0,
  swing: 0,
  lean: 0,
  gazeX: 0,
  gazeY: 0,
  open: 1,
  happy: 0,
  fierce: 0,
  star: 0,
  shine: 0,
  mouth: 0,
  blush: 0,
  aura: 0,
  charge: 0,
  beam: 0,
  aim: 0,
  shake: 0,
  fade: 1,
};
export type Pose = typeof rest;
type Channel = keyof Pose;
const channels = Object.keys(rest) as Channel[];

type Ease = "in" | "out" | "both";
type Key = [time: number, value: number, ease?: Ease];

export type Effect =
  | "ring"
  | "airRing"
  | "dust"
  | "glints"
  | "stars"
  | "hearts"
  | "drops"
  | "burst"
  | "gather"
  | "rise"
  | "sparks"
  | "slit";

type Move = {
  length: number;
  tracks: Partial<Record<Channel, Key[]>>;
  effects?: [time: number, effect: Effect][];
  impacts?: [time: number, strength: number][];
  trail?: [from: number, to: number];
};

const TURN = Math.PI * 2;
const TO_VIEWER = -LOGO_YAW;

export const moves = {
  enter: {
    length: 0.8,
    tracks: {
      fade: [
        [0, 0],
        [0.05, 1],
      ],
      thin: [
        [0, 0.03],
        [0.12, 0.05],
        [0.24, 1.2, "out"],
        [0.42, 1],
      ],
      squash: [
        [0, 0.9],
        [0.12, 0.7],
        [0.26, -0.24, "out"],
        [0.42, 0.1],
        [0.56, 0],
      ],
      open: [
        [0, 0],
        [0.4, 0],
        [0.5, 1],
      ],
      tail: [
        [0, 0],
        [0.24, 0.5],
        [0.6, 0],
      ],
    },
    effects: [
      [0, "slit"],
      [0.22, "burst"],
      [0.24, "ring"],
      [0.24, "dust"],
    ],
    impacts: [[0.26, 2.4]],
  },
  wave: {
    length: 2.5,
    tracks: {
      yaw: [
        [0, 0],
        [0.3, TO_VIEWER],
        [2, TO_VIEWER],
        [2.45, 0],
      ],
      pitch: [
        [0, 0],
        [0.3, -0.12],
        [2, -0.12],
        [2.45, 0],
      ],
      rot: [
        [0, 0],
        [0.3, 0.1],
        [1.9, 0.1],
        [2.3, 0],
      ],
      y: [
        [0, 0],
        [0.12, 0],
        [0.26, 0.12, "out"],
        [0.4, 0, "in"],
      ],
      squash: [
        [0, 0],
        [0.12, -0.14],
        [0.26, 0.1],
        [0.4, -0.1],
        [0.55, 0],
      ],
      tail: [
        [0, 0],
        [0.3, 1.15],
        [0.52, 0.1],
        [0.74, 1.25],
        [0.96, 0.1],
        [1.18, 1.25],
        [1.4, 0.1],
        [1.62, 1.1],
        [2.1, 0],
      ],
      happy: [
        [0, 0],
        [0.12, 0],
        [0.24, 1],
        [1.9, 1],
        [2.1, 0],
      ],
      mouth: [
        [0, 0],
        [0.16, 0],
        [0.28, 1],
        [1.8, 1],
        [2, 0],
      ],
      blush: [
        [0, 0],
        [0.3, 1],
        [2, 1],
        [2.4, 0],
      ],
    },
    effects: [
      [0.3, "glints"],
      [1.1, "glints"],
    ],
    impacts: [[0.4, 1]],
  },
  jump: {
    length: 1.9,
    tracks: {
      yaw: [
        [0, 0],
        [0.22, 0],
        [0.62, TURN],
      ],
      y: [
        [0, 0],
        [0.24, 0],
        [0.5, 0.42, "out"],
        [0.62, 0.36, "in"],
        [0.9, 0.82, "out"],
        [1.26, 0, "in"],
      ],
      squash: [
        [0, 0],
        [0.22, -0.26],
        [0.32, 0.22, "out"],
        [0.5, 0],
        [0.6, -0.12],
        [0.68, 0.16],
        [0.9, 0],
        [1.24, 0.18],
        [1.32, -0.3, "out"],
        [1.52, 0.06],
        [1.7, 0],
      ],
      rot: [
        [0, 0],
        [0.6, 0],
        [1.16, -TURN],
      ],
      tail: [
        [0, 0],
        [0.22, -0.4],
        [0.45, 0.4],
        [1.2, 0.6],
        [1.6, 0],
      ],
      happy: [
        [0, 0],
        [1.32, 0],
        [1.4, 1],
        [1.75, 1],
        [1.88, 0],
      ],
      open: [
        [0, 1],
        [0.22, 0.6],
        [0.32, 1],
      ],
    },
    effects: [
      [0.24, "dust"],
      [0.24, "ring"],
      [0.62, "airRing"],
      [1.26, "ring"],
      [1.26, "dust"],
      [1.4, "glints"],
    ],
    impacts: [[1.27, 2.6]],
    trail: [0.62, 1.2],
  },
  laser: {
    length: 2.6,
    tracks: {
      pitch: [
        [0, 0],
        [0.8, -0.15],
        [0.94, 0.12],
        [1.8, 0.05],
        [2.1, 0],
      ],
      fierce: [
        [0, 0],
        [0.2, 1],
        [1.9, 1],
        [2.1, 0],
      ],
      charge: [
        [0, 0],
        [0.2, 0.2],
        [0.85, 1, "in"],
        [1.8, 1],
        [2.05, 0],
      ],
      beam: [
        [0, 0],
        [0.88, 0],
        [0.94, 1, "out"],
        [1.75, 1],
        [1.86, 0],
      ],
      aim: [
        [0, 0],
        [0.9, 0],
        [1.75, 1],
      ],
      shake: [
        [0, 0],
        [0.4, 0.3],
        [0.85, 0.8],
        [0.95, 1],
        [1.7, 0.8],
        [1.9, 0],
      ],
      rot: [
        [0, 0],
        [0.8, -0.1],
        [0.94, 0.16, "out"],
        [1.75, 0.08],
        [2.1, 0],
      ],
      x: [
        [0, 0],
        [0.8, 0],
        [0.96, -0.12, "out"],
        [1.75, -0.1],
        [2.1, 0],
      ],
      squash: [
        [0, 0],
        [0.8, -0.12],
        [0.96, 0.05],
        [2, 0],
      ],
      tail: [
        [0, 0],
        [0.8, 0.5],
        [1, -0.3],
        [1.8, -0.2],
        [2.2, 0],
      ],
      open: [
        [0, 1],
        [2, 1],
        [2.08, 0.05],
        [2.2, 1],
        [2.28, 0.05],
        [2.4, 1],
      ],
    },
    effects: [
      [0.1, "gather"],
      [0.3, "gather"],
      [0.5, "gather"],
      [0.94, "burst"],
      [1, "sparks"],
      [1.12, "sparks"],
      [1.24, "sparks"],
      [1.36, "sparks"],
      [1.48, "sparks"],
      [1.6, "sparks"],
    ],
    impacts: [[0.94, 1.4]],
  },
  power: {
    length: 3,
    tracks: {
      pitch: [
        [0, 0],
        [0.3, 0.25],
        [0.82, 0.25],
        [0.95, -0.2],
        [2.2, -0.15],
        [2.5, 0],
      ],
      squash: [
        [0, 0],
        [0.3, -0.2],
        [0.8, -0.2],
        [0.95, 0.14, "out"],
        [1.15, 0.04],
        [2.3, 0.04],
        [2.6, 0],
      ],
      y: [
        [0, 0],
        [0.85, 0],
        [1.1, 0.2, "out"],
        [2.2, 0.24],
        [2.5, 0, "in"],
      ],
      shake: [
        [0, 0],
        [0.3, 0.4],
        [0.85, 1],
        [1.05, 0.35],
        [2.2, 0.25],
        [2.4, 0],
      ],
      aura: [
        [0, 0],
        [0.25, 0],
        [0.8, 0.45],
        [0.95, 1, "out"],
        [2.2, 1],
        [2.55, 0],
      ],
      fierce: [
        [0, 0],
        [0.25, 1],
        [2.1, 1],
        [2.3, 0],
      ],
      open: [
        [0, 1],
        [0.3, 0.12],
        [0.82, 0.12],
        [0.9, 1],
      ],
      charge: [
        [0, 0],
        [0.8, 0],
        [0.95, 0.8],
        [2.2, 0.6],
        [2.4, 0],
      ],
      tail: [
        [0, 0],
        [0.8, -0.3],
        [1, 0.55],
        [2.2, 0.45],
        [2.7, 0],
      ],
    },
    effects: [
      [0.3, "rise"],
      [0.55, "rise"],
      [0.92, "burst"],
      [0.92, "ring"],
      [0.92, "dust"],
      [1.2, "rise"],
      [1.5, "rise"],
      [1.8, "rise"],
      [2.5, "ring"],
    ],
    impacts: [
      [0.92, 1.6],
      [2.5, 2],
    ],
  },
  dash: {
    length: 1.9,
    tracks: {
      x: [
        [0, 0],
        [0.3, -0.12],
        [0.42, 0.95, "in"],
        [0.6, 0.95],
        [0.601, -0.95],
        [0.72, -0.95],
        [0.84, 0.95, "both"],
        [0.96, 0.95],
        [1.1, 0, "out"],
      ],
      y: [
        [0, 0],
        [0.6, 0],
        [0.601, 0.35],
        [0.84, 0.35],
        [0.96, 0.7],
        [1.1, 0.12, "out"],
        [1.22, 0, "in"],
      ],
      fade: [
        [0, 1],
        [0.36, 1],
        [0.42, 0],
        [0.72, 0],
        [0.74, 1],
        [0.81, 1],
        [0.84, 0],
        [0.98, 0],
        [1.02, 1],
      ],
      thin: [
        [0, 1],
        [0.3, 0.92],
        [0.4, 1.3],
        [0.98, 1.3],
        [1.1, 1],
      ],
      squash: [
        [0, 0],
        [0.3, -0.18],
        [0.42, -0.1],
        [1.1, 0.1],
        [1.24, -0.24, "out"],
        [1.44, 0.06],
        [1.6, 0],
      ],
      fierce: [
        [0, 0],
        [0.2, 1],
        [1.2, 1],
        [1.4, 0],
      ],
      star: [[0, 0]],
      shine: [
        [0, 0],
        [1.3, 0],
        [1.4, 1],
        [1.75, 0],
      ],
    },
    effects: [
      [0.32, "dust"],
      [0.34, "burst"],
      [1.22, "ring"],
      [1.22, "dust"],
      [1.4, "glints"],
    ],
    impacts: [[1.23, 2.2]],
    trail: [0.3, 1.2],
  },
  melt: {
    length: 2.8,
    tracks: {
      yaw: [
        [0, 0],
        [0.7, 0],
        [0.85, -1.1],
        [1.1, -1.1],
        [1.25, 0.2],
        [1.45, 0.2],
        [1.55, 0],
      ],
      squash: [
        [0, 0],
        [0.55, -0.7],
        [1.55, -0.74],
        [1.72, 0.42, "out"],
        [2.05, 0],
        [2.16, -0.24, "out"],
        [2.4, 0.05],
        [2.6, 0],
      ],
      y: [
        [0, 0],
        [1.62, 0],
        [1.88, 0.42, "out"],
        [2.12, 0, "in"],
      ],
      tail: [
        [0, 0],
        [0.55, -0.6],
        [1.55, -0.6],
        [1.85, 0.5],
        [2.4, 0],
      ],
      open: [
        [0, 1],
        [0.45, 0.5],
        [0.7, 1.1],
        [1.5, 1.1],
        [1.7, 1],
      ],
      happy: [
        [0, 0],
        [1.75, 0],
        [1.85, 1],
        [2.45, 1],
        [2.6, 0],
      ],
    },
    effects: [
      [0.4, "drops"],
      [1.64, "drops"],
      [1.66, "ring"],
      [2.12, "ring"],
      [2.12, "dust"],
    ],
    impacts: [
      [0.5, 0.8],
      [2.13, 2.4],
    ],
  },
  adore: {
    length: 2.6,
    tracks: {
      yaw: [
        [0, 0],
        [0.25, TO_VIEWER],
        [2.1, TO_VIEWER],
        [2.55, 0],
      ],
      pitch: [
        [0, 0],
        [0.25, -0.2],
        [2.1, -0.2],
        [2.55, 0],
      ],
      star: [
        [0, 0],
        [0.12, 0],
        [0.24, 1, "out"],
        [2.1, 1],
        [2.3, 0],
      ],
      shine: [
        [0, 0],
        [0.3, 1],
        [2.1, 1],
        [2.4, 0],
      ],
      blush: [
        [0, 0],
        [0.3, 1],
        [2.2, 1],
        [2.5, 0],
      ],
      mouth: [
        [0, 0],
        [0.2, 0],
        [0.32, 0.9],
        [2, 0.9],
        [2.2, 0],
      ],
      open: [
        [0, 1],
        [0.1, 0.05],
        [0.2, 1.12],
        [2.1, 1.12],
        [2.3, 1],
      ],
      y: [
        [0, 0],
        [0.2, 0],
        [0.38, 0.14, "out"],
        [0.56, 0, "in"],
        [0.74, 0.14, "out"],
        [0.92, 0, "in"],
        [1.1, 0.14, "out"],
        [1.28, 0, "in"],
        [1.46, 0.14, "out"],
        [1.64, 0, "in"],
      ],
      squash: [
        [0, 0],
        [0.18, -0.14],
        [0.38, 0.06],
        [0.58, -0.12],
        [0.74, 0.06],
        [0.94, -0.12],
        [1.1, 0.06],
        [1.3, -0.12],
        [1.46, 0.06],
        [1.66, -0.14],
        [1.9, 0],
      ],
      rot: [
        [0, 0],
        [0.38, 0.09],
        [0.74, -0.09],
        [1.1, 0.09],
        [1.46, -0.09],
        [1.8, 0],
      ],
    },
    effects: [
      [0.22, "stars"],
      [0.6, "hearts"],
      [1, "stars"],
      [1.4, "hearts"],
    ],
    impacts: [[1.65, 1.2]],
  },
} satisfies Record<string, Move>;
export type MoveName = keyof typeof moves;

const tricks: MoveName[] = ["jump", "laser", "power", "dash", "melt", "adore"];

const eases = {
  in: (t: number) => t * t,
  out: (t: number) => 1 - (1 - t) ** 2,
  both: (t: number) => t * t * (3 - 2 * t),
};

function sample(keys: Key[], time: number) {
  const next = keys.findIndex((key) => key[0] > time);
  if (next < 0) {
    return keys[keys.length - 1][1];
  }
  if (!next) {
    return keys[0][1];
  }
  const [from, start] = keys[next - 1];
  const [to, end, ease = "both"] = keys[next];
  return start + (end - start) * eases[ease]((time - from) / (to - from));
}

export function samplePose(name: MoveName, time: number): Pose {
  const pose = { ...rest };
  const tracks: Move["tracks"] = moves[name].tracks;
  for (const channel of channels) {
    const keys = tracks[channel];
    if (keys) {
      pose[channel] = sample(keys, time);
    }
  }
  return pose;
}

class Spring {
  value = 0;
  speed = 0;
  stiffness: number;
  damping: number;
  constructor(stiffness: number, damping: number) {
    this.stiffness = stiffness;
    this.damping = damping;
  }
  step(target: number, dt: number) {
    this.speed +=
      ((target - this.value) * this.stiffness - this.speed * this.damping) * dt;
    this.value += this.speed * dt;
  }
}

const clamp = (value: number, limit: number) =>
  Math.max(-limit, Math.min(limit, value));
const STEP = 1 / 120;

export function createMotion(
  emit: (effect: Effect, pose: Pose) => void,
  random = Math.random,
) {
  let name: MoveName | undefined;
  let time = 0;
  let clock = 0;
  let pause = 0;
  let next: MoveName[] = [];
  let last: MoveName | undefined;
  let pose: Pose = { ...rest };
  let body: Pose = { ...rest };
  // What is left of the pose that a new move interrupted. It fades out, so no
  // move ever starts with a jump.
  let leftover: Pose | undefined;
  let blink = 1.5;
  let talk = { from: 0, to: 0 };
  let glance = 0;
  // Where the head wants to turn while no move decides it.
  let look = { yaw: 0, pitch: 0, until: 0 };
  const tail = new Spring(130, 9);
  const jelly = new Spring(420, 13);
  const lean = new Spring(160, 14);
  const yaw = new Spring(75, 13);
  const pitch = new Spring(75, 13);

  function start(move: MoveName) {
    const first = samplePose(move, 0);
    leftover = { ...rest };
    for (const channel of channels) {
      leftover[channel] = body[channel] - first[channel];
    }
    for (const angle of ["rot", "yaw"] as const) {
      leftover[angle] = Math.atan2(
        Math.sin(leftover[angle]),
        Math.cos(leftover[angle]),
      );
    }
    if (move === "enter") {
      leftover = undefined;
    }
    name = move;
    time = 0;
  }

  function trick() {
    const pool = tricks.filter((item) => item !== name && item !== last);
    last = pool[Math.floor(random() * pool.length)];
    return last;
  }

  function step(dt: number) {
    clock += dt;
    const before = time;
    time += dt;
    const move: Move | undefined = name && moves[name];
    if (move) {
      for (const [at, effect] of move.effects ?? []) {
        if (at >= before && at < time) {
          emit(effect, pose);
        }
      }
      for (const [at, strength] of move.impacts ?? []) {
        if (at >= before && at < time) {
          jelly.speed -= strength;
        }
      }
      if (time >= move.length) {
        name = undefined;
        pause = clock + 2.4 + random() * 2.2;
        body = { ...rest };
        leftover = undefined;
      }
    } else if (next.length) {
      start(next.shift()!);
    } else if (clock > pause) {
      start(trick());
    }

    const old = body;
    body = name ? samplePose(name, time) : { ...rest };
    if (leftover) {
      const left = Math.exp(-time * 14);
      for (const channel of channels) {
        body[channel] += leftover[channel] * left;
      }
    }
    // A hidden mascot may move anywhere without its tail being flung around.
    const seen = body.fade > 0.5 && old.fade > 0.5;
    const speedX = seen ? clamp((body.x - old.x) / dt, 6) : 0;
    const speedY = seen ? clamp((body.y - old.y) / dt, 6) : 0;
    tail.step(
      body.tail + 0.09 * Math.sin(clock * 1.9) - speedY * 0.14 - speedX * 0.05,
      dt,
    );
    jelly.step(0, dt);
    lean.step(-speedX * 0.06, dt);

    if (clock > look.until && clock > glance) {
      glance = clock + 1.4 + random() * 2.4;
      look =
        random() < 0.35
          ? { yaw: 0, pitch: 0, until: 0 }
          : {
              yaw: TO_VIEWER - 0.6 + random() * 1.3,
              pitch: random() * 0.7 - 0.38,
              until: 0,
            };
    }
    const goal = name ? { yaw: 0, pitch: 0 } : look;
    yaw.step(goal.yaw, dt);
    pitch.step(goal.pitch, dt);

    if (clock > blink + 0.2) {
      blink = clock + (random() < 0.2 ? 0.12 : 2 + random() * 3);
    }
    const closing = clamp((clock - blink) / 0.09 - 1, 1);
    const lids = clock > blink ? Math.min(1, Math.abs(closing)) : 1;

    pose = {
      ...body,
      tail: tail.value,
      squash:
        body.squash + jelly.value + 0.014 * Math.sin(clock * 2.6) * body.fade,
      lean: lean.value,
      yaw: body.yaw + yaw.value,
      pitch: body.pitch + pitch.value,
      swing: clamp(-yaw.speed * 0.16, 0.7),
      // The eyes arrive before the head does.
      gazeX: clamp((goal.yaw - yaw.value) * 1.6, 1),
      gazeY: clamp((goal.pitch - pitch.value) * 2, 1),
      open: Math.max(0.06, body.open * lids),
      mouth:
        clock > talk.from && clock < talk.to
          ? Math.max(0.25, Math.abs(Math.sin(clock * 13)))
          : body.mouth,
    };
  }

  return {
    get pose() {
      return pose;
    },
    get trailing() {
      const trail = name && (moves[name] as Move).trail;
      return !!trail && time > trail[0] && time < trail[1];
    },
    advance(seconds: number) {
      const steps = Math.max(1, Math.ceil(seconds / STEP));
      for (let index = 0; index < steps; index++) {
        step(seconds / steps);
      }
    },
    play(...names: MoveName[]) {
      next = names.slice(1);
      start(names[0]);
    },
    trick() {
      next = [];
      start(trick());
    },
    rest() {
      name = undefined;
      next = [];
      leftover = undefined;
      body = { ...rest };
      pose = { ...rest };
    },
    say(seconds: number, delay: number) {
      talk = { from: clock + delay, to: clock + delay + seconds };
    },
    lookAt(x: number, y: number) {
      look = {
        yaw: TO_VIEWER + (x < 0 ? 0.6 : 0.8) * clamp(x, 1),
        pitch: clamp(y, 1) * 0.42,
        until: clock + 2,
      };
    },
  };
}
export type Motion = ReturnType<typeof createMotion>;
