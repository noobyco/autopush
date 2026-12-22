import assert from "node:assert/strict";
import test from "node:test";
import { createMotion, moves, samplePose } from "../src/mascot-motion.ts";

const FRAME = 1 / 60;
const names = Object.keys(moves);

function record(motion, seconds) {
  const poses = [];
  for (let time = 0; time < seconds; time += FRAME) {
    motion.advance(FRAME);
    poses.push(motion.pose);
  }
  return poses;
}

test("every move ends in the resting pose", () => {
  const rest = samplePose("wave", 0);
  for (const name of names) {
    const end = samplePose(name, moves[name].length);
    // A full turn looks the same as no turn.
    for (const angle of ["rot", "yaw"]) {
      end[angle] = Math.round((end[angle] % (Math.PI * 2)) * 1e6) / 1e6 || 0;
    }
    // Where the beam points does not matter while it is off.
    end.aim = 0;
    assert.deepEqual(end, rest, name);
  }
});

test("a move can interrupt any other without a jump", () => {
  for (const from of names) {
    for (const to of names.filter((name) => name !== "enter")) {
      const motion = createMotion(
        () => {},
        () => 0.5,
      );
      motion.play(from);
      record(motion, moves[from].length / 2);
      const before = motion.pose;
      motion.play(to);
      motion.advance(1 / 240);
      const after = motion.pose;
      const turn = Math.abs(after.rot - before.rot) % (Math.PI * 2);
      assert.ok(Math.min(turn, Math.PI * 2 - turn) < 0.2, from + " " + to);
      for (const channel of ["x", "y", "squash", "thin", "tail"]) {
        const change = Math.abs(after[channel] - before[channel]);
        assert.ok(change < 0.15, `${from} to ${to}: ${channel} ${change}`);
      }
    }
  }
});

test("left alone, it keeps moving and never breaks", () => {
  const effects = new Set();
  const motion = createMotion((effect) => effects.add(effect));
  motion.play("enter", "wave");
  for (const pose of record(motion, 120)) {
    for (const [channel, value] of Object.entries(pose)) {
      assert.ok(Number.isFinite(value) && Math.abs(value) < 10, channel);
    }
    assert.ok(pose.squash > -0.95);
  }
  assert.ok(effects.size > 6);
});

test("a slow frame does not skip effects", () => {
  const seen = [];
  const motion = createMotion((effect) => seen.push(effect));
  motion.play("power");
  motion.advance(2);
  assert.equal(seen.filter((effect) => effect === "burst").length, 1);
});
