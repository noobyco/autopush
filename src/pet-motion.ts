import { clamp, sample, Spring, type Key } from "./keyframes.ts";
import type { Pet } from "./pet-bodies";

// Everything that moves. Distances use the pet's own unit, angles are radians.
const rest = {
  // Along the ground, in the direction the pet faces.
  travel: 0,
  y: 0,
  // Rolls the whole pet forward. A full turn is a flip.
  spin: 0,
  // Turns the pet around itself, on top of the way it faces.
  turn: 0,
  // 1 turns the pet towards the viewer.
  face: 0,
  squash: 0,
  // Height of the hips and chest: 1 is standing, 0 is on the ground.
  hip: 1,
  chest: 1,
  rise: 0,
  tuck: 0,
  reach: 0,
  spread: 0,
  // Front paws, near and far from the viewer, and both back paws.
  nearX: 0,
  nearY: 0,
  farX: 0,
  farY: 0,
  // Moves the front paws apart.
  nearOut: 0,
  farOut: 0,
  backX: 0,
  backY: 0,
  headX: 0,
  headY: 0,
  // The head turns to the viewer, up and to the side.
  look: 0.62,
  nod: 0,
  tilt: 0,
  tail: 0,
  curl: 0,
  sway: 0,
  ears: 0,
  gazeX: 0,
  gazeY: 0,
  open: 1,
  happy: 0,
  mouth: 0,
  blush: 0,
  hide: 0,
  cheeks: 0,
  prop: 0,
};
type Channel = keyof typeof rest;
export type PetPose = typeof rest & {
  // Offsets of the paws while walking: near front, far front, near back, far back.
  steps: [x: number, y: number][];
};
const channels = Object.keys(rest) as Channel[];

export type PetEffect =
  | "hearts"
  | "dust"
  | "glints"
  | "sleep"
  | "lines"
  | "notes"
  | "bang"
  | "crumbs"
  | "ring";

type Tracks = Partial<Record<Channel, Key[]>>;
type Move = {
  length: number;
  tracks: Tracks;
  effects?: [time: number, effect: PetEffect][];
  trail?: [from: number, to: number];
};

const TURN = Math.PI * 2;

// Goes to a value, holds it, and returns to rest.
const hold = (
  channel: Channel,
  value: number,
  start: number,
  end: number,
  ease = 0.35,
): Tracks => ({
  [channel]: [
    [start, rest[channel]],
    [start + ease, value],
    [end - ease, value],
    [end, rest[channel]],
  ],
});
// Repeats between two values, then returns to rest.
const beat = (
  channel: Channel,
  low: number,
  high: number,
  start: number,
  end: number,
  count: number,
): Tracks => {
  const keys: Key[] = [
    [start, rest[channel]],
    [start + 0.25, low],
  ];
  const length = (end - start - 0.5) / count;
  for (let index = 0; index < count; index++) {
    const from = start + 0.25 + index * length;
    keys.push([from + length / 2, high], [from + length, low]);
  }
  keys.push([end, rest[channel]]);
  return { [channel]: keys };
};
const sitting = (start: number, end: number): Tracks => ({
  ...hold("hip", 0, start, end, 0.4),
  ...hold("chest", 1.12, start, end, 0.4),
  ...hold("tuck", 0.09, start, end, 0.4),
  ...hold("backX", 0.13, start, end, 0.4),
  ...hold("spread", 0.02, start, end, 0.4),
  ...hold("face", 0.3, start, end, 0.45),
  ...hold("tail", 0.35, start, end, 0.5),
});

export const moves = {
  sit: {
    length: 4.6,
    tracks: {
      ...sitting(0, 4.6),
      tilt: [
        [0.8, 0],
        [1.2, 0.24],
        [2.1, 0.24],
        [2.5, -0.2],
        [3.4, -0.2],
        [3.9, 0],
      ],
      ears: [
        [1.5, 0],
        [1.58, 0.16],
        [1.7, 0],
        [1.78, 0.14],
        [1.9, 0],
      ],
      happy: [
        [2.5, 0],
        [2.62, 1],
        [3.3, 1],
        [3.42, 0],
      ],
    },
    effects: [[2.6, "notes"]],
  },
  groom: {
    length: 4.8,
    tracks: {
      ...sitting(0, 4.8),
      ...beat("nearY", 0.3, 0.42, 0.6, 3.9, 5),
      ...hold("nearX", 0.26, 0.6, 3.9, 0.3),
      ...hold("nearOut", 0.03, 0.6, 3.9, 0.3),
      ...beat("nod", -0.26, -0.05, 0.7, 3.8, 5),
      ...beat("mouth", 0.05, 0.4, 0.8, 3.7, 5),
      ...hold("happy", 1, 0.9, 3.7, 0.12),
      ...hold("tilt", 0.18, 0.7, 3.8, 0.3),
      ...hold("blush", 0.6, 0.6, 3.9),
    },
    effects: [[3.8, "glints"]],
  },
  chase: {
    length: 3.7,
    tracks: {
      look: [
        [0, 0.62],
        [0.3, 1.5],
        [0.7, 1.5],
        [0.9, 1.1],
        [2.6, 1.1],
        [2.9, 0.62],
      ],
      gazeX: [
        [0, 0],
        [0.25, 1],
        [2.6, 1],
        [2.8, 0],
      ],
      turn: [
        [0.75, 0],
        [2.6, TURN * 3],
      ],
      hip: [
        [0.4, 1],
        [0.7, 0.75],
        [2.6, 0.8],
        [3, 1],
      ],
      sway: [
        [0, 0],
        [0.5, 0.9],
        [2.5, 1.3],
        [3, 0],
      ],
      ...beat("nearY", 0, 0.08, 0.7, 2.8, 8),
      ...beat("farY", 0.08, 0, 0.7, 2.8, 8),
      ...beat("tilt", -0.35, 0.35, 2.55, 3.6, 2),
      ...hold("mouth", 0.5, 0.7, 2.7, 0.2),
      squash: [
        [0.5, 0],
        [0.72, -0.12],
        [0.9, 0],
        [2.55, 0],
        [2.7, -0.14],
        [2.95, 0],
      ],
    },
    effects: [
      [0.2, "bang"],
      [0.8, "dust"],
      [1.4, "dust"],
      [2, "dust"],
      [2.7, "glints"],
    ],
  },
  leap: {
    length: 1.7,
    tracks: {
      travel: [
        [0.42, 0],
        [1.12, 2.3],
        [1.3, 2.4, "out"],
      ],
      y: [
        [0.42, 0],
        [0.76, 0.78, "out"],
        [1.12, 0, "in"],
      ],
      spin: [
        [0.5, 0],
        [1.06, -TURN],
      ],
      hip: [
        [0, 1],
        [0.36, 0.35],
        [0.48, 1.1, "out"],
        [1.12, 0.9],
        [1.24, 0.5],
        [1.6, 1],
      ],
      chest: [
        [0, 1],
        [0.36, 0.45],
        [0.48, 1.15, "out"],
        [1.12, 0.8],
        [1.24, 0.4],
        [1.6, 1],
      ],
      ...hold("nearX", 0.16, 0.42, 1.2, 0.12),
      ...hold("farX", 0.2, 0.42, 1.2, 0.12),
      ...hold("nearY", 0.12, 0.42, 1.14, 0.12),
      ...hold("farY", 0.14, 0.42, 1.14, 0.12),
      ...hold("backX", -0.16, 0.42, 1.2, 0.12),
      ...hold("backY", 0.09, 0.42, 1.14, 0.12),
      ...hold("mouth", 0.8, 0.45, 1.25, 0.1),
      squash: [
        [0, 0],
        [0.36, -0.2],
        [0.5, 0.18],
        [0.8, 0.04],
        [1.1, 0.1],
        [1.2, -0.24],
        [1.4, 0.06],
        [1.6, 0],
      ],
      ears: [
        [0.42, 0],
        [0.6, 0.5],
        [1.05, 0.3],
        [1.3, -0.15],
        [1.55, 0],
      ],
    },
    effects: [
      [0.44, "dust"],
      [0.5, "lines"],
      [1.13, "dust"],
      [1.13, "ring"],
      [1.2, "glints"],
    ],
    trail: [0.46, 1.1],
  },
  pounce: {
    length: 3,
    tracks: {
      ...hold("face", 0.3, 0, 2.9, 0.4),
      hip: [
        [0, 1],
        [0.4, 0.9],
        [1.1, 0.9],
        [1.3, 0.1],
        [2.5, 0.1],
        [2.9, 1],
      ],
      chest: [
        [0, 1],
        [0.4, 0.25],
        [1.1, 0.25],
        [1.3, 1.3, "out"],
        [2.5, 1.2],
        [2.9, 1],
      ],
      headY: [
        [0, 0],
        [0.4, -0.05],
        [1.1, -0.05],
        [1.3, 0],
      ],
      rise: [
        [1.1, 0],
        [1.3, 0.12, "out"],
        [2.4, 0.1],
        [2.7, 0],
      ],
      tuck: [
        [1.1, 0],
        [1.3, 0.12],
        [2.5, 0.12],
        [2.9, 0],
      ],
      backX: [
        [1.1, 0],
        [1.3, 0.12],
        [2.5, 0.12],
        [2.9, 0],
      ],
      y: [
        [1.1, 0],
        [1.28, 0.16, "out"],
        [1.44, 0, "in"],
      ],
      ...beat("nearY", 0.26, 0.5, 1.15, 2.6, 4),
      ...beat("farY", 0.5, 0.26, 1.15, 2.6, 4),
      ...hold("nearX", 0.2, 1.15, 2.6, 0.2),
      ...hold("farX", 0.24, 1.15, 2.6, 0.2),
      ...hold("nearOut", 0.16, 1.15, 2.6, 0.2),
      ...hold("farOut", 0.12, 1.15, 2.6, 0.2),
      ...hold("spread", 0.05, 1.1, 2.8, 0.2),
      // The wiggle before the jump.
      sway: [
        [0.3, 0],
        [0.45, 0.6],
        [0.6, -0.6],
        [0.75, 0.6],
        [0.9, -0.6],
        [1.05, 0.5],
        [1.3, 0],
      ],
      ...hold("mouth", 0.8, 1.15, 2.6, 0.15),
      gazeY: [
        [1.1, 0],
        [1.3, 0.8],
        [2.4, 0.8],
        [2.6, 0],
      ],
      squash: [
        [1, 0],
        [1.12, -0.12],
        [1.28, 0.12],
        [1.46, -0.14],
        [1.7, 0],
      ],
    },
    effects: [
      [1.14, "dust"],
      [1.3, "glints"],
      [2.1, "notes"],
    ],
  },
  stretch: {
    length: 3.4,
    tracks: {
      ...hold("chest", 0.05, 0.1, 2.4, 0.5),
      ...hold("hip", 1.12, 0.1, 2.4, 0.5),
      ...hold("nearX", 0.26, 0.1, 2.4, 0.5),
      ...hold("farX", 0.3, 0.1, 2.4, 0.5),
      ...hold("headX", 0.06, 0.1, 2.4, 0.5),
      ...hold("headY", -0.06, 0.1, 2.4, 0.5),
      ...hold("happy", 1, 0.7, 2.2, 0.12),
      ...hold("mouth", 0.9, 0.9, 2, 0.25),
      ...hold("tail", -0.7, 0.1, 2.4, 0.5),
      ...hold("ears", 0.25, 0.4, 2.3, 0.3),
      nod: [
        [0.3, 0],
        [0.9, 0.2],
        [2, 0.2],
        [2.5, 0],
      ],
      squash: [
        [2.3, 0],
        [2.5, 0.12],
        [2.7, -0.06],
        [2.9, 0],
      ],
    },
    effects: [[2.5, "glints"]],
  },
  sleep: {
    length: 10,
    tracks: {
      ...hold("hip", 0, 0, 9.6, 0.7),
      ...hold("chest", 0, 0, 9.6, 0.8),
      ...hold("face", 0.35, 0, 9.6, 0.8),
      ...hold("headY", -0.09, 0, 9.6, 0.9),
      ...hold("headX", 0.03, 0, 9.6, 0.9),
      ...hold("nearX", 0.11, 0, 9.6, 0.7),
      ...hold("farX", 0.11, 0, 9.6, 0.7),
      ...hold("backX", 0.07, 0, 9.6, 0.7),
      ...hold("tail", 0.8, 0, 9.6, 0.8),
      ...hold("sway", 0.5, 0, 9.6, 0.8),
      ...hold("ears", 0.16, 0.3, 9.4, 0.8),
      ...hold("tilt", 0.14, 0.3, 9.4, 0.8),
      ...hold("blush", 0.7, 0.5, 9),
      open: [
        [0, 1],
        [0.5, 0.5],
        [0.8, 0.7],
        [1.2, 0],
        [8.8, 0],
        [9, 1.1],
        [9.6, 1],
      ],
      ...beat("squash", -0.02, 0.05, 1, 9, 4),
    },
    effects: [
      [1.6, "sleep"],
      [3.4, "sleep"],
      [5.2, "sleep"],
      [7, "sleep"],
      [9, "bang"],
    ],
  },
  wave: {
    length: 2.9,
    tracks: {
      ...sitting(0, 2.9),
      ...hold("face", 0.4, 0, 2.9, 0.4),
      ...beat("nearY", 0.4, 0.5, 0.35, 2.4, 4),
      ...beat("nearOut", 0.2, 0.32, 0.35, 2.4, 4),
      ...hold("nearX", 0.12, 0.35, 2.4, 0.25),
      ...hold("mouth", 0.85, 0.4, 2.3, 0.2),
      ...hold("tilt", -0.2, 0.3, 2.4),
      ...hold("happy", 1, 0.9, 1.9, 0.12),
      ...hold("blush", 1, 0.3, 2.6),
    },
    effects: [
      [0.7, "hearts"],
      [1.5, "hearts"],
    ],
  },
  love: {
    length: 2.4,
    tracks: {
      ...hold("face", 0.45, 0, 2.4, 0.3),
      ...hold("happy", 1, 0.15, 2.1, 0.1),
      ...hold("mouth", 0.7, 0.2, 2.1, 0.15),
      ...hold("blush", 1, 0.1, 2.3, 0.2),
      y: [
        [0.2, 0],
        [0.36, 0.13, "out"],
        [0.52, 0, "in"],
        [0.68, 0.13, "out"],
        [0.84, 0, "in"],
        [1, 0.13, "out"],
        [1.16, 0, "in"],
      ],
      squash: [
        [0, 0],
        [0.18, -0.14],
        [0.36, 0.08],
        [0.54, -0.13],
        [0.68, 0.08],
        [0.86, -0.13],
        [1, 0.08],
        [1.18, -0.13],
        [1.45, 0],
      ],
      tilt: [
        [0.1, 0],
        [0.4, 0.25],
        [0.8, -0.25],
        [1.2, 0.25],
        [1.8, 0.2],
        [2.2, 0],
      ],
    },
    effects: [
      [0.3, "hearts"],
      [0.9, "hearts"],
      [1.5, "hearts"],
    ],
  },
  // Pulls head and legs into the shell, waits, and has a careful look.
  hide: {
    length: 5,
    tracks: {
      hide: [
        [0.2, 0],
        [0.42, 1, "in"],
        [2.6, 1],
        [2.9, 0.45],
        [3.5, 0.45],
        [3.62, 0.9],
        [4.1, 0.9],
        [4.4, 0, "out"],
      ],
      hip: [
        [0.2, 1],
        [0.45, 0.1, "in"],
        [4.1, 0.1],
        [4.6, 1],
      ],
      chest: [
        [0.2, 1],
        [0.45, 0.1, "in"],
        [4.1, 0.1],
        [4.6, 1],
      ],
      squash: [
        [0.4, 0],
        [0.48, -0.16],
        [0.7, 0],
        [1.4, 0],
        [1.5, 0.05],
        [1.6, -0.04],
        [1.7, 0.05],
        [1.8, 0],
      ],
      gazeX: [
        [2.9, 0],
        [3, 1],
        [3.2, 1],
        [3.3, -1],
        [3.5, -1],
        [3.6, 0],
      ],
    },
    effects: [
      [0.1, "bang"],
      [0.44, "dust"],
      [4.4, "glints"],
    ],
  },
  shellSpin: {
    length: 3.9,
    tracks: {
      hide: [
        [0, 0],
        [0.25, 1, "in"],
        [2.9, 1],
        [3.2, 0, "out"],
      ],
      hip: [
        [0, 1],
        [0.28, 0.1, "in"],
        [2.9, 0.1],
        [3.3, 1],
      ],
      chest: [
        [0, 1],
        [0.28, 0.1, "in"],
        [2.9, 0.1],
        [3.3, 1],
      ],
      turn: [
        [0.4, 0],
        [0.9, TURN, "in"],
        [1.9, TURN * 5],
        [2.8, TURN * 6, "out"],
      ],
      travel: [
        [0.7, 0],
        [1.2, 0.9, "in"],
        [1.9, 3.4],
        [2.8, 4.6, "out"],
      ],
      ...beat("tilt", -0.3, 0.3, 3.1, 3.9, 2),
      squash: [
        [0.25, 0],
        [0.32, -0.16],
        [0.5, 0],
        [3, 0],
        [3.2, 0.12],
        [3.4, 0],
      ],
    },
    effects: [
      [0.3, "dust"],
      [0.8, "lines"],
      [1.1, "dust"],
      [1.5, "lines"],
      [1.7, "dust"],
      [3.2, "glints"],
    ],
    trail: [0.9, 2.2],
  },
  peek: {
    length: 3.6,
    tracks: {
      headX: [
        [0.1, 0],
        [0.7, 0.09],
        [2.8, 0.09],
        [3.3, 0],
      ],
      headY: [
        [0.1, 0],
        [0.7, 0.09],
        [2.8, 0.09],
        [3.3, 0],
      ],
      look: [
        [0.7, 0.62],
        [1.1, 1.2],
        [1.7, 1.2],
        [2.1, -0.1],
        [2.7, -0.1],
        [3.2, 0.62],
      ],
      ...hold("open", 1.15, 0.6, 2.9, 0.15),
    },
    effects: [[0.6, "bang"]],
  },
  nibble: {
    length: 5,
    tracks: {
      ...sitting(0, 5),
      rise: [
        [0, 0],
        [0.4, 0.03],
        [4.6, 0.03],
        [5, 0],
      ],
      ...hold("face", 0.4, 0, 5, 0.4),
      ...hold("prop", 1, 0.5, 4.1, 0.2),
      ...beat("nearY", 0.2, 0.235, 0.35, 4.2, 9),
      ...beat("farY", 0.2, 0.235, 0.35, 4.2, 9),
      ...hold("nearX", 0.16, 0.35, 4.2),
      ...hold("farX", 0.16, 0.35, 4.2),
      ...beat("mouth", 0, 0.35, 0.8, 4.1, 11),
      ...hold("cheeks", 1, 1, 4.7, 0.9),
      ...hold("happy", 1, 2.2, 3.2, 0.12),
      ...hold("blush", 0.9, 0.8, 4.6),
      nod: [
        [0.5, 0],
        [0.8, -0.12],
        [4, -0.12],
        [4.4, 0],
      ],
    },
    effects: [
      [1.2, "crumbs"],
      [2, "crumbs"],
      [2.5, "notes"],
      [2.8, "crumbs"],
      [3.6, "crumbs"],
      [4.4, "hearts"],
    ],
  },
  tumble: {
    length: 2.9,
    tracks: {
      spin: [
        [0.35, 0],
        [1.5, -TURN],
      ],
      travel: [
        [0.35, 0],
        [1.5, 1.7],
      ],
      hip: [
        [0, 1],
        [0.35, 0.2],
        [2.3, 0],
        [2.8, 1],
      ],
      chest: [
        [0, 1],
        [0.35, 0.1],
        [1.4, 0.1],
        [1.7, 1.1],
        [2.4, 1.1],
        [2.8, 1],
      ],
      headY: [
        [0, 0],
        [0.35, -0.1],
        [1.4, -0.1],
        [1.7, 0],
      ],
      headX: [
        [0, 0],
        [0.35, -0.05],
        [1.4, -0.05],
        [1.7, 0],
      ],
      ...hold("happy", 1, 0.3, 1.6, 0.12),
      ...hold("nearX", 0.12, 0.3, 1.6, 0.2),
      ...hold("farX", 0.12, 0.3, 1.6, 0.2),
      ...hold("backX", 0.12, 0.3, 2.6, 0.2),
      ...beat("tilt", -0.3, 0.3, 1.6, 2.6, 2),
      ...hold("mouth", 0.6, 1.6, 2.5, 0.15),
      squash: [
        [0.2, 0],
        [0.35, -0.1],
        [0.6, 0],
        [1.45, 0],
        [1.55, -0.16],
        [1.75, 0.05],
        [1.9, 0],
      ],
    },
    effects: [
      [0.4, "dust"],
      [0.9, "dust"],
      [1.5, "dust"],
      [1.7, "glints"],
    ],
  },
  zoom: {
    length: 2.6,
    tracks: {
      travel: [
        [0.4, 0],
        [0.7, 0.6, "in"],
        [1.9, 5],
        [2.2, 5.4, "out"],
      ],
      ...beat("nearX", -0.09, 0.09, 0.2, 2.1, 14),
      ...beat("farX", 0.09, -0.09, 0.2, 2.1, 14),
      ...beat("backX", 0.09, -0.09, 0.2, 2.1, 14),
      ...beat("y", 0, 0.03, 0.4, 2.1, 14),
      ...hold("ears", 0.5, 0.4, 2.2, 0.2),
      ...hold("mouth", 0.6, 0.4, 2.2, 0.2),
      squash: [
        [0, 0],
        [0.35, -0.12],
        [0.6, 0],
        [2.1, 0],
        [2.25, -0.15],
        [2.5, 0],
      ],
    },
    effects: [
      [0.3, "dust"],
      [0.5, "lines"],
      [0.8, "dust"],
      [1.1, "lines"],
      [1.4, "dust"],
      [1.7, "lines"],
      [2.15, "dust"],
      [2.3, "glints"],
    ],
    trail: [0.55, 2],
  },
  chomp: {
    length: 3.2,
    tracks: {
      ...hold("face", 0.15, 0, 3.1, 0.3),
      mouth: [
        [0.2, 0],
        [0.7, 1],
        [0.9, 1],
        [0.96, 0, "in"],
        [1.2, 0.9],
        [1.26, 0, "in"],
        [1.5, 0.9],
        [1.56, 0, "in"],
        [2, 0],
        [2.2, 0.5],
        [2.7, 0.5],
        [2.9, 0],
      ],
      nod: [
        [0.2, 0],
        [0.7, 0.32],
        [0.9, 0.32],
        [0.96, 0, "in"],
        [1.2, 0.25],
        [1.26, 0, "in"],
        [1.5, 0.25],
        [1.56, 0, "in"],
      ],
      chest: [
        [0.2, 1],
        [0.7, 1.5],
        [0.96, 0.8, "in"],
        [1.2, 1.3],
        [1.26, 0.8, "in"],
        [1.5, 1.3],
        [1.56, 0.8, "in"],
        [2, 1],
      ],
      travel: [
        [0.9, 0],
        [0.98, 0.16, "in"],
        [1.2, 0.16],
        [1.28, 0.32, "in"],
        [1.5, 0.32],
        [1.58, 0.48, "in"],
      ],
      squash: [
        [0.9, 0],
        [1, -0.12],
        [1.2, 0.04],
        [1.3, -0.12],
        [1.5, 0.04],
        [1.6, -0.12],
        [1.9, 0],
      ],
      ...hold("happy", 1, 2, 2.8, 0.12),
      ...hold("blush", 1, 1.9, 3, 0.2),
    },
    effects: [
      [0.97, "lines"],
      [1.27, "lines"],
      [1.57, "lines"],
      [2.1, "notes"],
    ],
  },
  binky: {
    length: 1.9,
    tracks: {
      y: [
        [0.36, 0],
        [0.74, 0.95, "out"],
        [1.14, 0, "in"],
      ],
      turn: [
        [0.4, 0],
        [1.08, TURN],
      ],
      travel: [
        [0.36, 0],
        [1.14, 1.2],
      ],
      ...hold("backX", -0.13, 0.36, 1.16, 0.14),
      ...hold("backY", 0.07, 0.36, 1.14, 0.12),
      ...hold("nearY", 0.12, 0.36, 1.14, 0.12),
      ...hold("farY", 0.12, 0.36, 1.14, 0.12),
      ...hold("nearX", 0.09, 0.36, 1.16, 0.12),
      ...hold("farX", 0.09, 0.36, 1.16, 0.12),
      ears: [
        [0.3, 0],
        [0.5, 0.45],
        [0.8, -0.25],
        [1.12, -0.35],
        [1.26, 0.4],
        [1.6, 0],
      ],
      ...hold("happy", 1, 0.4, 1.3, 0.1),
      ...hold("mouth", 0.7, 0.4, 1.5, 0.12),
      squash: [
        [0, 0],
        [0.32, -0.26],
        [0.46, 0.2],
        [0.8, 0],
        [1.1, 0.1],
        [1.2, -0.26],
        [1.42, 0.08],
        [1.7, 0],
      ],
    },
    effects: [
      [0.38, "dust"],
      [0.4, "ring"],
      [0.74, "glints"],
      [1.15, "dust"],
      [1.2, "hearts"],
    ],
    trail: [0.4, 1.1],
  },
} satisfies Record<string, Move>;
export type MoveName = keyof typeof moves;

export function samplePet(name: MoveName, time: number) {
  const pose = { ...rest };
  const tracks: Tracks = moves[name].tracks;
  for (const channel of channels) {
    const keys = tracks[channel];
    if (keys) {
      pose[channel] = sample(keys, time);
    }
  }
  return pose;
}

const wave = (value: number) => Math.sin(value * TURN);
const ON_GROUND = 0.6;
const HOP_ON_GROUND = 0.38;

// How far a pet gets in one second, so that its paws never slide.
export function speedOf({ gait }: Pet) {
  return gait.kind === "hop"
    ? (gait.stride * gait.rate) / (1 - HOP_ON_GROUND)
    : (gait.stride / ON_GROUND) * gait.rate;
}

function stride(phase: number): [number, number] {
  const at = phase - Math.floor(phase);
  if (at < ON_GROUND) {
    return [0.5 - at / ON_GROUND, 0];
  }
  const air = (at - ON_GROUND) / (1 - ON_GROUND);
  return [-0.5 + air * air * (3 - 2 * air), Math.sin(air * Math.PI)];
}

// Adds a step to the pose. `amount` fades between standing and walking.
function walk(pose: PetPose, pet: Pet, phase: number, amount: number) {
  const { gait } = pet;
  if (gait.kind === "hop") {
    const at = phase - Math.floor(phase);
    const air = Math.max(0, (at - HOP_ON_GROUND) / (1 - HOP_ON_GROUND));
    const ground = at < HOP_ON_GROUND ? at / HOP_ON_GROUND : 0;
    const height = 4 * air * (1 - air);
    const crouch = Math.sin(ground * Math.PI);
    const push = air > 0 ? Math.cos(air * Math.PI) : 0;
    pose.y += gait.lift * height * amount;
    pose.squash += (0.08 * height - 0.13 * crouch) * amount;
    pose.hip -= 0.3 * crouch * amount;
    pose.chest -= 0.25 * crouch * amount;
    pose.backX -= 0.13 * push * amount;
    pose.backY += 0.05 * height * amount;
    pose.nearX += 0.07 * height * amount;
    pose.farX += 0.09 * height * amount;
    pose.nearY += 0.07 * height * amount;
    pose.farY += 0.07 * height * amount;
    pose.ears += (0.24 * push + 0.12 * crouch) * amount;
    return;
  }
  // The order in which a cat puts down its paws.
  pose.steps = [0.25, 0.75, 0, 0.5].map((offset) => {
    const [x, y] = stride(phase + offset);
    return [x * gait.stride * amount, y * gait.lift * amount];
  });
  pose.y += gait.bob * Math.abs(wave(phase)) * amount;
  pose.headY -= gait.bob * 0.6 * Math.abs(wave(phase + 0.1)) * amount;
  pose.tilt += gait.waddle * wave(phase) * amount;
  pose.spin += gait.waddle * 0.25 * wave(phase + 0.2) * amount;
  pose.turn += gait.waddle * 1.4 * wave(phase + 0.1) * amount;
  pose.sway += (0.12 + gait.waddle * 3) * wave(phase + 0.35) * amount;
}

const STEP = 1 / 120;
// The way a pet faces: a little towards the viewer instead of a flat side view.
const RIGHT = 0.5;
const LEFT = Math.PI - RIGHT;

// Decides what the pet does. `width` is the length of its path in units.
export function createPet(
  pet: Pet,
  emit: (effect: PetEffect) => void,
  random = Math.random,
) {
  let x = 0;
  let width = 0;
  let direction: 1 | -1 = 1;
  let phase = 0;
  let clock = random() * 10;
  let name: MoveName | undefined;
  let last: MoveName | undefined;
  let time = 0;
  let still = false;
  let walkUntil = clock + 2;
  let body = { ...rest };
  let leftover: typeof rest | undefined;
  let traveled = 0;
  let blink = clock + 2;
  let glance: { x: number; y: number; until: number } | undefined;
  let pose: PetPose = { ...rest, steps: [] };
  const pace = new Spring(60, 14);
  const heading = new Spring(70, 14);
  heading.value = RIGHT;
  const look = new Spring(80, 14);
  const nod = new Spring(80, 14);
  const flow = new Spring(120, 9);
  const speed = speedOf(pet);
  const { frontal = 1 } = pet;

  const reach = (move: MoveName) => samplePet(move, moves[move].length).travel;
  const ahead = () => (direction > 0 ? width - x : x);

  function start(move: MoveName) {
    const first = samplePet(move, 0);
    leftover = { ...rest };
    for (const channel of channels) {
      leftover[channel] = body[channel] - first[channel];
    }
    // A full turn looks the same as no turn.
    for (const angle of ["spin", "turn"] as const) {
      leftover[angle] = Math.atan2(
        Math.sin(leftover[angle]),
        Math.cos(leftover[angle]),
      );
    }
    leftover.travel = 0;
    traveled = 0;
    name = move;
    time = 0;
  }

  function stroll() {
    if (random() < 0.3 || ahead() < width * 0.2) {
      direction = direction > 0 ? -1 : 1;
    }
    walkUntil = clock + 3 + random() * 5;
  }

  function choose() {
    const pool = pet.moves.filter(
      (move) =>
        move !== last &&
        reach(move) < ahead() &&
        // Sleeping takes long, so it happens less often.
        (move !== "sleep" || random() < 0.5),
    );
    if (!pool.length) {
      stroll();
      return;
    }
    last = pool[Math.floor(random() * pool.length)];
    start(last);
  }

  function step(dt: number) {
    clock += dt;
    if (name) {
      const move: Move = moves[name];
      const before = time;
      time += dt;
      for (const [at, effect] of move.effects ?? []) {
        if (at >= before && at < time) {
          emit(effect);
        }
      }
      if (time >= move.length) {
        name = undefined;
        body = { ...rest };
        leftover = undefined;
        // Often one move follows another, but in the end it walks on.
        if (random() < 0.3 && !still) {
          choose();
        } else {
          stroll();
        }
      }
    } else if (!still) {
      if (ahead() <= 0.02) {
        direction = direction > 0 ? -1 : 1;
      }
      if (clock > walkUntil) {
        choose();
      }
    }

    body = name ? samplePet(name, time) : { ...rest };
    if (name) {
      x += (body.travel - traveled) * direction;
      traveled = body.travel;
    }
    if (leftover) {
      const left = Math.exp(-time * 13);
      for (const channel of channels) {
        body[channel] += leftover[channel] * left;
      }
    }

    const wanted = direction > 0 ? RIGHT : LEFT;
    heading.step(wanted, dt);
    // It turns on the spot before it walks the other way.
    const turned = Math.abs(heading.value - wanted) < 0.5;
    pace.step(name || still || !turned ? 0 : 1, dt);
    const amount = Math.max(0, Math.min(1, pace.value));
    phase += pet.gait.rate * dt * (0.35 + 0.65 * amount);
    const at = phase - Math.floor(phase);
    const flying =
      pet.gait.kind === "walk" || at > HOP_ON_GROUND ? speed * amount : 0;
    x = Math.max(0, Math.min(width, x + direction * flying * dt));
    flow.step(amount, dt);

    const watching = glance && clock < glance.until && !name;
    const goal = watching ? glance! : { x: 0, y: 0 };
    look.step(watching ? 0.75 - goal.x * direction * 0.75 : 0, dt);
    nod.step(watching ? goal.y * 0.35 : 0, dt);

    if (clock > blink + 0.18) {
      blink = clock + (random() < 0.2 ? 0.1 : 1.8 + random() * 3);
    }
    const lids =
      clock > blink
        ? Math.min(1, Math.abs(clamp((clock - blink) / 0.08 - 1, 1)))
        : 1;

    const breath = 0.012 * Math.sin(clock * 3);
    const front =
      heading.value + (Math.PI / 2 - heading.value) * body.face * frontal;
    pose = {
      ...body,
      steps: [],
      turn: front + body.turn * direction,
      squash: body.squash + breath,
      look: body.look * frontal + look.value,
      nod: body.nod + nod.value,
      gazeX: body.gazeX + (watching ? goal.x * direction : 0),
      gazeY: body.gazeY + (watching ? goal.y : 0),
      open: body.open * lids,
      sway: body.sway + 0.22 * Math.sin(clock * 1.7),
      tail: body.tail + 0.08 * Math.sin(clock * 2.3) - flow.speed * 0.03,
      ears: body.ears + flow.speed * 0.02,
    };
    if (amount > 0.001) {
      walk(pose, pet, phase, amount);
    }
  }

  return {
    get pose() {
      return pose;
    },
    get x() {
      return x;
    },
    get direction() {
      return direction;
    },
    get move() {
      return name;
    },
    get trailing() {
      const trail = name && (moves[name] as Move).trail;
      return !!trail && time > trail[0] && time < trail[1];
    },
    set width(value: number) {
      x = width ? Math.min(value, (x / width) * value) : value * 0.3;
      width = value;
    },
    // A still pet does not walk around. It is used for previews.
    set still(value: boolean) {
      still = value;
    },
    advance(seconds: number) {
      const steps = Math.max(1, Math.ceil(seconds / STEP));
      for (let index = 0; index < steps; index++) {
        step(seconds / steps);
      }
    },
    play(move: MoveName) {
      start(move);
    },
    // Where to look, from -1 to 1 in both directions.
    lookAt(toX: number, toY: number) {
      glance = { x: clamp(toX, 1), y: clamp(toY, 1), until: clock + 1.5 };
    },
  };
}
export type PetLife = ReturnType<typeof createPet>;
