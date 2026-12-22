import type { MoveName } from "./pet-motion";

// Pets are described as data. One unit is about the height of a pet. In its own
// space a pet looks along x, y points up and z points to its side.

export type Vec = [x: number, y: number, z: number];
type Bone = "body" | "head" | "jaw" | "prop";

// With `mirror`, the same part also appears on the other side.
export type Ball = {
  bone: Bone;
  at: Vec;
  size: Vec;
  color: string;
  blend?: number;
  mirror?: boolean;
  // Leans the part, in radians.
  lean?: number;
  // Grows when the pet stuffs its cheeks.
  stuffed?: boolean;
  // Spots of the bone do not color it.
  plain?: boolean;
};
export type Cone = {
  bone: Bone;
  from: Vec;
  to: Vec;
  radius: [from: number, to: number];
  color: string;
  blend?: number;
  mirror?: boolean;
};
// Colors the surface inside an ellipsoid, without changing the shape.
export type Spot = {
  bone: "body" | "head";
  at: Vec;
  size: Vec;
  color: string;
  mirror?: boolean;
  lean?: number;
  soft?: boolean;
};
type Eye = {
  at: Vec;
  facing: Vec;
  size: [width: number, height: number];
  top: string;
  bottom: string;
  closed?: string;
};
export type Pet = {
  name: string;
  about: string;
  hip: [x: number, y: number, radius: number];
  chest: [x: number, y: number, radius: number];
  color: string;
  legs: {
    front: [x: number, side: number];
    back: [x: number, side: number];
    radius: [top: number, foot: number];
    color: string;
    backColor?: string;
  };
  neck: [x: number, y: number];
  head: Vec;
  headColor?: string;
  tail: {
    at: [x: number, y: number];
    angle: number;
    curl: number;
    length: number;
    radius: [base: number, tip: number];
    colors: string[];
  };
  ears?: {
    path: [x: number, y: number, z: number, radius: number][];
    color: string;
    inner?: string;
  };
  balls: Ball[];
  cones: Cone[];
  spots: Spot[];
  eye: Eye;
  // Center of the mouth on the face, and its width.
  mouth?: { at: Vec; facing: Vec; width: number; cat?: boolean };
  hinge?: [x: number, y: number];
  gait: {
    kind: "walk" | "hop";
    stride: number;
    lift: number;
    // Steps per second.
    rate: number;
    bob: number;
    waddle: number;
  };
  // How far it turns to the viewer. A long snout looks best from the side.
  frontal?: number;
  moves: MoveName[];
};

const NOSE = "#e8808a";
const BLUSH = "#ff8f9c";
const WHITE = "#fffaf4";

const blush = (at: Vec, size: Vec = [0.07, 0.045, 0.06]): Spot => ({
  bone: "head",
  at,
  size,
  color: BLUSH,
  mirror: true,
  soft: true,
});

const cat: Pet = {
  name: "Cat",
  about: "Chases its tail and leaps with a flip",
  hip: [-0.15, 0.27, 0.15],
  chest: [0.11, 0.285, 0.135],
  color: "#ffeeda",
  legs: {
    front: [0.03, 0.085],
    back: [-0.03, 0.09],
    radius: [0.056, 0.052],
    color: "#ffeeda",
  },
  neck: [0.09, 0.3],
  head: [0.25, 0.23, 0.285],
  tail: {
    at: [-0.12, 0.06],
    angle: 2.35,
    curl: -0.26,
    length: 0.44,
    radius: [0.045, 0.05],
    colors: ["#ffeeda", "#f6b271"],
  },
  ears: {
    path: [
      [-0.02, 0.1, 0.15, 0.115],
      [-0.03, 0.22, 0.195, 0.066],
      [-0.04, 0.32, 0.225, 0.02],
    ],
    color: "#ffeeda",
    inner: "#f79aa2",
  },
  balls: [
    {
      bone: "head",
      at: [0.2, -0.085, 0],
      size: [0.07, 0.06, 0.1],
      color: "#fff7ec",
      blend: 0.06,
    },
    {
      bone: "head",
      at: [0.268, -0.055, 0],
      size: [0.014, 0.014, 0.021],
      color: NOSE,
      blend: 0.004,
      plain: true,
    },
    {
      bone: "prop",
      at: [0, 0.06, 0],
      size: [0.1, 0.1, 0.1],
      color: "#f27aa0",
    },
  ],
  cones: [],
  spots: [
    {
      bone: "head",
      at: [0.1, 0.21, 0],
      size: [0.12, 0.09, 0.017],
      color: "#f6b271",
    },
    {
      bone: "head",
      at: [0.08, 0.21, 0.075],
      size: [0.1, 0.08, 0.016],
      color: "#f6b271",
      mirror: true,
    },
    {
      bone: "body",
      at: [-0.16, 0.14, 0],
      size: [0.028, 0.09, 0.13],
      color: "#f6b271",
    },
    {
      bone: "body",
      at: [-0.05, 0.14, 0],
      size: [0.028, 0.09, 0.12],
      color: "#f6b271",
    },
    blush([0.16, -0.075, 0.2]),
  ],
  eye: {
    at: [0.215, -0.005, 0.125],
    facing: [0.85, 0, 0.5],
    size: [0.072, 0.086],
    top: "#3b1d24",
    bottom: "#b0674a",
  },
  mouth: {
    at: [0.27, -0.09, 0],
    facing: [1, -0.1, 0],
    width: 0.04,
    cat: true,
  },
  gait: {
    kind: "walk",
    stride: 0.24,
    lift: 0.07,
    rate: 1.7,
    bob: 0.014,
    waddle: 0.02,
  },
  moves: [
    "sit",
    "groom",
    "chase",
    "leap",
    "pounce",
    "stretch",
    "sleep",
    "wave",
  ],
};

const SKIN = "#a5dd8c";
const turtle: Pet = {
  name: "Turtle",
  about: "Hides in its shell and spins",
  hip: [-0.17, 0.2, 0.13],
  chest: [0.15, 0.2, 0.13],
  color: "#f6e6a8",
  legs: {
    front: [0.07, 0.17],
    back: [-0.05, 0.17],
    radius: [0.066, 0.072],
    color: SKIN,
  },
  neck: [0.24, 0.17],
  head: [0.2, 0.19, 0.205],
  headColor: SKIN,
  tail: {
    at: [-0.13, -0.05],
    angle: 3,
    curl: -0.1,
    length: 0.14,
    radius: [0.045, 0.014],
    colors: [SKIN],
  },
  balls: [
    {
      bone: "body",
      at: [-0.02, 0.1, 0],
      size: [0.34, 0.27, 0.29],
      color: "#3fa58c",
      blend: 0.01,
    },
    {
      bone: "body",
      at: [-0.02, 0.03, 0],
      size: [0.37, 0.065, 0.32],
      color: "#f3cf7a",
      blend: 0.01,
    },
  ],
  cones: [],
  spots: [
    {
      bone: "body",
      at: [-0.02, -0.15, 0],
      size: [0.4, 0.15, 0.4],
      color: "#f6e6a8",
    },
    {
      bone: "body",
      at: [-0.02, 0.37, 0],
      size: [0.12, 0.1, 0.12],
      color: "#7fd3b0",
    },
    {
      bone: "body",
      at: [0.17, 0.25, 0],
      size: [0.09, 0.1, 0.1],
      color: "#7fd3b0",
    },
    {
      bone: "body",
      at: [-0.21, 0.25, 0],
      size: [0.09, 0.1, 0.1],
      color: "#7fd3b0",
    },
    {
      bone: "body",
      at: [0.09, 0.23, 0.2],
      size: [0.085, 0.085, 0.09],
      color: "#7fd3b0",
      mirror: true,
    },
    {
      bone: "body",
      at: [-0.13, 0.23, 0.2],
      size: [0.085, 0.085, 0.09],
      color: "#7fd3b0",
      mirror: true,
    },
    blush([0.12, -0.065, 0.15]),
  ],
  eye: {
    at: [0.165, 0.025, 0.1],
    facing: [0.82, 0.05, 0.56],
    size: [0.062, 0.076],
    top: "#1d2f3c",
    bottom: "#3f9fa3",
  },
  mouth: { at: [0.2, -0.055, 0], facing: [1, -0.15, 0], width: 0.05 },
  gait: {
    kind: "walk",
    stride: 0.13,
    lift: 0.045,
    rate: 1.05,
    bob: 0.008,
    waddle: 0.045,
  },
  moves: ["hide", "shellSpin", "sleep", "wave", "nibble", "peek"],
};

const SCALE = "#86cf7a";
const RIDGE = "#4ca36b";
const crocodile: Pet = {
  name: "Crocodile",
  about: "Snaps its jaws and flips through the air",
  hip: [-0.2, 0.19, 0.135],
  chest: [0.13, 0.2, 0.135],
  color: SCALE,
  legs: {
    front: [0.04, 0.13],
    back: [-0.02, 0.135],
    radius: [0.062, 0.062],
    color: SCALE,
  },
  neck: [0.13, 0.2],
  head: [0.18, 0.15, 0.185],
  tail: {
    at: [-0.09, 0],
    angle: 3.0,
    curl: -0.13,
    length: 0.5,
    radius: [0.105, 0.02],
    colors: [SCALE],
  },
  balls: [
    // Bumps that carry the eyes.
    {
      bone: "head",
      at: [0.02, 0.125, 0.095],
      size: [0.085, 0.085, 0.08],
      color: SCALE,
      blend: 0.03,
      mirror: true,
    },
    {
      bone: "head",
      at: [0.375, 0.035, 0.045],
      size: [0.026, 0.024, 0.024],
      color: SCALE,
      blend: 0.015,
      mirror: true,
    },
    {
      bone: "head",
      at: [0.34, -0.065, 0.068],
      size: [0.016, 0.03, 0.015],
      color: WHITE,
      blend: 0.002,
      plain: true,
      mirror: true,
    },
    {
      bone: "head",
      at: [0.25, -0.068, 0.092],
      size: [0.016, 0.03, 0.015],
      color: WHITE,
      blend: 0.002,
      plain: true,
      mirror: true,
    },
    {
      bone: "body",
      at: [0.12, 0.15, 0],
      size: [0.05, 0.055, 0.03],
      color: RIDGE,
      blend: 0.012,
    },
    {
      bone: "body",
      at: [0, 0.155, 0],
      size: [0.055, 0.065, 0.03],
      color: RIDGE,
      blend: 0.012,
    },
    {
      bone: "body",
      at: [-0.13, 0.15, 0],
      size: [0.055, 0.06, 0.03],
      color: RIDGE,
      blend: 0.012,
    },
    {
      bone: "body",
      at: [-0.25, 0.115, 0],
      size: [0.05, 0.05, 0.028],
      color: RIDGE,
      blend: 0.012,
    },
  ],
  cones: [
    {
      bone: "head",
      from: [0.08, -0.01, 0],
      to: [0.33, -0.015, 0],
      radius: [0.125, 0.075],
      color: SCALE,
      blend: 0.05,
    },
    {
      bone: "jaw",
      from: [0, 0, 0],
      to: [0.27, 0.005, 0],
      radius: [0.09, 0.058],
      color: "#f8edb6",
      blend: 0.006,
    },
  ],
  spots: [
    {
      bone: "body",
      at: [0, -0.13, 0],
      size: [0.42, 0.1, 0.12],
      color: "#f8edb6",
    },
    blush([0.09, -0.03, 0.17], [0.06, 0.04, 0.06]),
  ],
  eye: {
    at: [0.085, 0.14, 0.12],
    facing: [0.8, 0.1, 0.6],
    size: [0.055, 0.067],
    top: "#2a2433",
    bottom: "#d98b2b",
  },
  hinge: [0.07, -0.085],
  gait: {
    kind: "walk",
    stride: 0.18,
    lift: 0.05,
    rate: 1.45,
    bob: 0.008,
    waddle: 0.05,
  },
  frontal: 0.45,
  moves: ["chomp", "leap", "sleep", "wave", "stretch", "chase"],
};

const GOLD = "#f7bd74";
const hamster: Pet = {
  name: "Hamster",
  about: "Stuffs its cheeks and zooms around",
  hip: [-0.09, 0.215, 0.195],
  chest: [0.07, 0.215, 0.18],
  color: GOLD,
  legs: {
    front: [0.06, 0.09],
    back: [-0.03, 0.12],
    radius: [0.045, 0.046],
    color: "#ffc7b0",
  },
  neck: [0.09, 0.19],
  head: [0.22, 0.2, 0.245],
  tail: {
    at: [-0.17, -0.06],
    angle: 2.9,
    curl: 0,
    length: 0.05,
    radius: [0.032, 0.024],
    colors: ["#ffc7b0"],
  },
  ears: {
    path: [
      [-0.03, 0.17, 0.155, 0.055],
      [-0.035, 0.205, 0.18, 0.062],
    ],
    color: GOLD,
    inner: "#f8a0a4",
  },
  balls: [
    {
      bone: "head",
      at: [0.13, -0.08, 0.115],
      size: [0.095, 0.085, 0.095],
      color: WHITE,
      blend: 0.05,
      mirror: true,
      stuffed: true,
    },
    {
      bone: "head",
      at: [0.222, -0.025, 0],
      size: [0.014, 0.013, 0.018],
      color: NOSE,
      blend: 0.004,
      plain: true,
    },
    {
      bone: "prop",
      at: [0.01, 0.03, 0],
      size: [0.03, 0.062, 0.042],
      color: "#6b5a55",
    },
  ],
  cones: [],
  spots: [
    {
      bone: "body",
      at: [0.08, -0.16, 0],
      size: [0.26, 0.16, 0.16],
      color: WHITE,
    },
    {
      bone: "head",
      at: [0.2, -0.1, 0],
      size: [0.14, 0.11, 0.19],
      color: WHITE,
    },
    {
      bone: "head",
      at: [0.13, 0.19, 0],
      size: [0.16, 0.13, 0.03],
      color: WHITE,
    },
    {
      bone: "body",
      at: [-0.1, 0.2, 0],
      size: [0.24, 0.06, 0.035],
      color: "#d98e4c",
    },
    blush([0.15, -0.06, 0.19], [0.06, 0.04, 0.06]),
  ],
  eye: {
    at: [0.18, 0.02, 0.115],
    facing: [0.83, 0.05, 0.55],
    size: [0.057, 0.067],
    top: "#231b22",
    bottom: "#7a4a4a",
  },
  mouth: {
    at: [0.215, -0.06, 0],
    facing: [1, -0.15, 0],
    width: 0.03,
    cat: true,
  },
  gait: {
    kind: "walk",
    stride: 0.13,
    lift: 0.04,
    rate: 3.4,
    bob: 0.01,
    waddle: 0.025,
  },
  moves: ["nibble", "zoom", "tumble", "groom", "sleep", "wave", "sit"],
};

const INK = "#45405a";
const panda: Pet = {
  name: "Baby panda",
  about: "Munches bamboo and tumbles over",
  hip: [-0.13, 0.27, 0.2],
  chest: [0.1, 0.285, 0.175],
  color: WHITE,
  legs: {
    front: [0.03, 0.1],
    back: [-0.02, 0.115],
    radius: [0.085, 0.078],
    color: INK,
  },
  neck: [0.1, 0.27],
  head: [0.245, 0.225, 0.275],
  tail: {
    at: [-0.18, 0],
    angle: 2.7,
    curl: 0,
    length: 0.04,
    radius: [0.05, 0.05],
    colors: [WHITE],
  },
  ears: {
    path: [
      [-0.04, 0.17, 0.175, 0.068],
      [-0.045, 0.205, 0.2, 0.074],
    ],
    color: INK,
    inner: "#6c6485",
  },
  balls: [
    {
      bone: "head",
      at: [0.19, -0.08, 0],
      size: [0.075, 0.06, 0.09],
      color: WHITE,
      blend: 0.05,
    },
    {
      bone: "head",
      at: [0.262, -0.05, 0],
      size: [0.017, 0.016, 0.026],
      color: INK,
      blend: 0.004,
      plain: true,
    },
  ],
  cones: [
    {
      bone: "prop",
      from: [0.02, -0.15, 0.02],
      to: [0.05, 0.1, 0.02],
      radius: [0.024, 0.024],
      color: "#7cc65a",
      blend: 0.01,
    },
    {
      bone: "prop",
      from: [0.04, 0, 0.02],
      to: [0.15, 0.06, 0.06],
      radius: [0.024, 0.006],
      color: "#a4e07a",
      blend: 0.01,
    },
  ],
  spots: [
    {
      bone: "body",
      at: [0.17, 0, 0],
      size: [0.1, 0.4, 0.4],
      color: INK,
    },
    {
      bone: "head",
      at: [0.19, -0.02, 0.125],
      size: [0.12, 0.092, 0.075],
      color: INK,
      mirror: true,
      lean: 0.35,
    },
    blush([0.15, -0.115, 0.195], [0.06, 0.04, 0.06]),
  ],
  eye: {
    at: [0.21, -0.005, 0.115],
    facing: [0.86, 0, 0.5],
    size: [0.056, 0.066],
    top: "#17131f",
    bottom: "#7a5a8c",
    closed: WHITE,
  },
  mouth: {
    at: [0.262, -0.09, 0],
    facing: [1, -0.1, 0],
    width: 0.032,
    cat: true,
  },
  gait: {
    kind: "walk",
    stride: 0.17,
    lift: 0.05,
    rate: 1.35,
    bob: 0.016,
    waddle: 0.075,
  },
  moves: ["nibble", "tumble", "sit", "sleep", "wave", "stretch"],
};

const FUR = "#fbf3f6";
const rabbit: Pet = {
  name: "Rabbit",
  about: "Hops along and twists in the air",
  hip: [-0.12, 0.235, 0.18],
  chest: [0.09, 0.25, 0.145],
  color: FUR,
  legs: {
    front: [0.04, 0.075],
    back: [0.02, 0.11],
    radius: [0.062, 0.055],
    color: FUR,
  },
  neck: [0.09, 0.25],
  head: [0.225, 0.205, 0.235],
  tail: {
    at: [-0.18, 0.02],
    angle: 2.5,
    curl: 0,
    length: 0.03,
    radius: [0.07, 0.066],
    colors: ["#ffffff"],
  },
  ears: {
    path: [
      [-0.05, 0.14, 0.085, 0.052],
      [-0.075, 0.25, 0.105, 0.064],
      [-0.1, 0.36, 0.12, 0.066],
      [-0.12, 0.46, 0.13, 0.054],
      [-0.13, 0.52, 0.133, 0.032],
    ],
    color: FUR,
    inner: "#f9a9b8",
  },
  balls: [
    {
      bone: "head",
      at: [0.17, -0.075, 0.03],
      size: [0.065, 0.05, 0.055],
      color: FUR,
      blend: 0.05,
      mirror: true,
    },
    {
      bone: "head",
      at: [0.232, -0.04, 0],
      size: [0.013, 0.012, 0.018],
      color: NOSE,
      blend: 0.004,
      plain: true,
    },
    {
      bone: "body",
      at: [0.2, 0.05, 0],
      size: [0.075, 0.075, 0.1],
      color: "#ffffff",
      blend: 0.05,
    },
  ],
  cones: [
    {
      bone: "prop",
      from: [-0.06, 0, 0],
      to: [0.07, 0.03, 0],
      radius: [0.016, 0.042],
      color: "#ff9a4d",
      blend: 0.004,
    },
    {
      bone: "prop",
      from: [0.1, 0.04, 0],
      to: [0.17, 0.09, 0.01],
      radius: [0.016, 0.022],
      color: "#7cc65a",
      blend: 0.01,
    },
  ],
  spots: [blush([0.14, -0.065, 0.17])],
  eye: {
    at: [0.185, 0.005, 0.12],
    facing: [0.8, 0, 0.6],
    size: [0.063, 0.081],
    top: "#5a1f3d",
    bottom: "#f0698f",
  },
  mouth: {
    at: [0.232, -0.075, 0],
    facing: [1, -0.15, 0],
    width: 0.03,
    cat: true,
  },
  gait: {
    kind: "hop",
    stride: 0.5,
    lift: 0.17,
    rate: 1.75,
    bob: 0,
    waddle: 0,
  },
  moves: ["binky", "nibble", "groom", "sit", "stretch", "sleep", "wave"],
};

export const pets = { cat, turtle, crocodile, hamster, panda, rabbit };
export type PetName = keyof typeof pets;
export const petNames = Object.keys(pets) as PetName[];
