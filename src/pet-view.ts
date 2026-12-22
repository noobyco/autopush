import { pets, type PetName } from "./pet-bodies";
import { createPet, type PetEffect, type PetPose } from "./pet-motion";
import { createStage, FRAME, middleOf, type Stage } from "./pet-scene";

// Room around the pet for jumps and effects, in the pet's unit.
export const VIEW = { width: 3.6, height: 2.3, floor: 0.16 };
// The pet is drawn larger and scaled down, which makes its edges smooth.
const SMOOTHING = 2;
const GHOST_LIFE = 0.26;

const INK = "#5b3a48";
const PINK = "#ff7fa3";
const GOLD = "#ffd166";
const PALE = "#fff6e6";

type Kind =
  "heart" | "puff" | "star" | "line" | "note" | "letter" | "ring" | "dot";
type Particle = {
  kind: Kind;
  x: number;
  y: number;
  speedX: number;
  speedY: number;
  gravity: number;
  size: number;
  color: string;
  age: number;
  life: number;
  text?: string;
  turn: number;
};

let stage: Stage | undefined;
let users = 0;

// The walking pet and all previews share one graphics context.
function sharedStage() {
  if (!stage || stage.lost) {
    stage = createStage();
  }
  return stage;
}

const spread = (from: number, to: number) => from + Math.random() * (to - from);

function trace(context: CanvasRenderingContext2D, item: Particle, at: number) {
  const { size } = item;
  context.beginPath();
  if (item.kind === "heart") {
    context.moveTo(0, size * 0.9);
    context.bezierCurveTo(
      -size * 1.5,
      -size * 0.1,
      -size * 0.7,
      -size * 1.2,
      0,
      -size * 0.35,
    );
    context.bezierCurveTo(
      size * 0.7,
      -size * 1.2,
      size * 1.5,
      -size * 0.1,
      0,
      size * 0.9,
    );
  } else if (item.kind === "star") {
    for (let index = 0; index < 8; index++) {
      const reach = index % 2 ? size * 0.28 : size;
      const angle = (index * Math.PI) / 4;
      context.lineTo(Math.sin(angle) * reach, -Math.cos(angle) * reach);
    }
    context.closePath();
  } else if (item.kind === "line") {
    context.ellipse(0, 0, size, size * 0.07, 0, 0, Math.PI * 2);
  } else if (item.kind === "ring") {
    const wide = size * (0.4 + 1.4 * at);
    context.ellipse(0, 0, wide, wide * 0.2, 0, 0, Math.PI * 2);
  } else if (item.kind === "note") {
    context.ellipse(
      -size * 0.4,
      size * 0.6,
      size * 0.42,
      size * 0.3,
      -0.4,
      0,
      Math.PI * 2,
    );
    context.rect(-size * 0.08, -size * 0.8, size * 0.16, size * 1.4);
    context.rect(-size * 0.08, -size * 0.8, size * 0.6, size * 0.26);
  } else {
    const puff = item.kind === "puff" ? size * (0.7 + 0.6 * at) : size;
    context.arc(0, 0, puff, 0, Math.PI * 2);
  }
}

export function createPetView(name: PetName, still = false) {
  let particles: Particle[] = [];
  let ghosts: { pose: PetPose; x: number; direction: number; age: number }[] =
    [];
  let sinceGhost = 0;
  users++;

  function add(kind: Kind, x: number, y: number, more: Partial<Particle> = {}) {
    particles.push({
      kind,
      x: life.x + x * life.direction,
      y: y + life.pose.y,
      speedX: 0,
      speedY: 0,
      gravity: 0,
      size: 0.06,
      color: PALE,
      age: 0,
      life: 0.7,
      turn: 0,
      ...more,
    });
  }

  const effects: Record<PetEffect, () => void> = {
    hearts() {
      for (let index = 0; index < 3; index++) {
        add("heart", spread(-0.35, 0.45), spread(0.65, 0.85), {
          speedX: spread(-0.12, 0.12),
          speedY: spread(0.35, 0.6),
          size: spread(0.045, 0.08),
          color: PINK,
          age: -index * 0.12,
          life: spread(0.9, 1.3),
          turn: spread(-0.3, 0.3),
        });
      }
    },
    dust() {
      for (let index = 0; index < 5; index++) {
        add("puff", spread(-0.4, 0.1), 0.05, {
          speedX: -life.direction * spread(0.1, 0.8),
          speedY: spread(0.1, 0.35),
          size: spread(0.035, 0.07),
          life: spread(0.35, 0.6),
        });
      }
    },
    glints() {
      for (let index = 0; index < 4; index++) {
        const angle = spread(0.2, Math.PI - 0.2);
        add("star", Math.cos(angle) * 0.6, 0.45 + Math.sin(angle) * 0.45, {
          size: spread(0.05, 0.1),
          color: GOLD,
          age: -index * 0.08,
          life: spread(0.45, 0.75),
        });
      }
    },
    sleep() {
      for (let index = 0; index < 3; index++) {
        add("letter", 0.4 + index * 0.02, 0.6, {
          text: index ? "z" : "Z",
          speedX: life.direction * 0.14,
          speedY: 0.28,
          size: 0.1 + index * 0.035,
          color: "#a9b8ff",
          age: -index * 0.45,
          life: 1.5,
        });
      }
    },
    lines() {
      for (let index = 0; index < 5; index++) {
        add("line", spread(-0.9, -0.4), spread(0.1, 0.7), {
          speedX: -life.direction * spread(0.6, 1.4),
          size: spread(0.12, 0.26),
          life: spread(0.2, 0.35),
        });
      }
    },
    notes() {
      for (let index = 0; index < 2; index++) {
        add("note", 0.35 + index * 0.16, 0.75, {
          speedX: life.direction * spread(0.05, 0.2),
          speedY: spread(0.25, 0.4),
          size: 0.075,
          color: "#8fd3ff",
          age: -index * 0.25,
          life: 1.1,
          turn: spread(-0.2, 0.2),
        });
      }
    },
    bang() {
      add("letter", 0.32, 0.98, {
        text: "!",
        size: 0.26,
        color: GOLD,
        life: 0.55,
      });
    },
    crumbs() {
      for (let index = 0; index < 5; index++) {
        add("dot", 0.25, 0.32, {
          speedX: spread(-0.4, 0.6),
          speedY: spread(0.2, 0.7),
          gravity: -3,
          size: spread(0.012, 0.022),
          color: "#e8b36c",
          life: 0.45,
        });
      }
    },
    ring() {
      add("ring", 0, 0.02, { size: 0.45, life: 0.4 });
    },
  };

  const life = createPet(pets[name], (effect) => effects[effect]());
  life.still = still;
  if (still) {
    // Previews stay in the middle, whatever the pet does.
    life.width = 1000;
  }

  return {
    life,
    advance(dt: number) {
      life.advance(dt);
      for (const item of particles) {
        item.age += dt;
        if (item.age > 0) {
          item.speedY += item.gravity * dt;
          item.x += item.speedX * dt;
          item.y = Math.max(0.01, item.y + item.speedY * dt);
        }
      }
      particles = particles.filter((item) => item.age < item.life);
      sinceGhost += dt;
      if (life.trailing && sinceGhost > 0.05) {
        sinceGhost = 0;
        const { pose, x, direction } = life;
        ghosts.push({ pose, x, direction, age: 0 });
      }
      for (const ghost of ghosts) {
        ghost.age += dt;
      }
      ghosts = ghosts.filter((ghost) => ghost.age < GHOST_LIFE);
    },
    // Returns false when this computer cannot draw pets.
    paint(canvas: HTMLCanvasElement, unit: number) {
      const context = canvas.getContext("2d")!;
      const shared = sharedStage();
      if (!shared) {
        return false;
      }
      const width = Math.round(VIEW.width * unit);
      const height = Math.round(VIEW.height * unit);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, width, height);
      context.imageSmoothingQuality = "high";
      const ground = height - VIEW.floor * unit;
      const place = (x: number, y: number) =>
        context.setTransform(
          unit,
          0,
          0,
          unit,
          width / 2 + (x - life.x) * unit,
          ground - y * unit,
        );

      const draw = (pose: PetPose, x: number, direction: number) => {
        place(x, pose.y);
        const tall = 1 + pose.squash;
        context.scale(1 / Math.sqrt(tall), tall);
        if (pose.spin) {
          const middle = middleOf(name, pose);
          context.translate(0, -middle);
          context.rotate(-pose.spin * direction);
          context.translate(0, middle);
        }
        context.drawImage(
          shared.draw(name, pose, unit * SMOOTHING),
          -FRAME.width / 2,
          FRAME.floor - FRAME.height,
          FRAME.width,
          FRAME.height,
        );
      };

      const { pose } = life;
      const lift = 1 / (1 + Math.max(0, pose.y) * 1.6);
      place(life.x, 0);
      context.fillStyle = `rgb(20 10 20 / ${0.26 * lift})`;
      context.beginPath();
      context.ellipse(0, 0.01, 0.38 * lift, 0.05 * lift, 0, 0, Math.PI * 2);
      context.fill();
      for (const ghost of ghosts) {
        context.globalAlpha = 0.3 * (1 - ghost.age / GHOST_LIFE);
        draw(ghost.pose, ghost.x, ghost.direction);
      }
      context.globalAlpha = 1;
      draw(pose, life.x, life.direction);

      for (const item of particles) {
        if (item.age < 0) {
          continue;
        }
        const at = item.age / item.life;
        const pop = Math.min(1, at * 6);
        place(item.x, item.y);
        context.rotate(item.turn);
        context.scale(pop, pop);
        context.globalAlpha = Math.min(1, (1 - at) * 2.5);
        context.fillStyle = item.color;
        context.strokeStyle = INK;
        context.lineJoin = "round";
        if (item.kind === "letter") {
          context.font = `800 ${item.size}px system-ui, sans-serif`;
          context.textAlign = "center";
          context.lineWidth = 0.035;
          context.strokeText(item.text!, 0, 0);
          context.fillText(item.text!, 0, 0);
          continue;
        }
        trace(context, item, at);
        if (item.kind === "ring") {
          context.lineWidth = 0.03 * (1 - at);
          context.strokeStyle = item.color;
          context.stroke();
          continue;
        }
        if (item.kind !== "line" && item.kind !== "dot") {
          context.lineWidth = 0.028;
          context.stroke();
        }
        context.fill();
      }
      context.globalAlpha = 1;
      return true;
    },
    destroy() {
      users--;
      if (!users) {
        stage?.destroy();
        stage = undefined;
      }
    },
  };
}
export type PetView = ReturnType<typeof createPetView>;
