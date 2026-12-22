type Ease = "in" | "out" | "both";
export type Key = [time: number, value: number, ease?: Ease];

const eases = {
  in: (t: number) => t * t,
  out: (t: number) => 1 - (1 - t) ** 2,
  both: (t: number) => t * t * (3 - 2 * t),
};

export function sample(keys: Key[], time: number) {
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

export class Spring {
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

export const clamp = (value: number, limit: number) =>
  Math.max(-limit, Math.min(limit, value));
