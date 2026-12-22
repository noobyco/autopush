import assert from "node:assert/strict";
import test from "node:test";
import { petNames, pets } from "../src/pet-bodies.ts";
import { createPet, moves, samplePet, speedOf } from "../src/pet-motion.ts";
import { petFragment } from "../src/pet-scene.ts";

const FRAME = 1 / 60;
const TURN = Math.PI * 2;

// Repeatable random numbers.
function dice(seed) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

test("every move starts and ends in the resting pose", () => {
  const rest = samplePet("sit", 0);
  for (const name of Object.keys(moves)) {
    assert.deepEqual(samplePet(name, 0), rest, name);
    const end = samplePet(name, moves[name].length);
    end.travel = 0;
    // A full turn looks the same as no turn.
    for (const angle of ["spin", "turn"]) {
      end[angle] = Math.round((end[angle] % TURN) * 1e6) / 1e6 || 0;
    }
    assert.deepEqual(end, rest, name);
  }
});

test("each pet stays on its path, uses all its moves and moves smoothly", () => {
  for (const name of petNames) {
    const seen = new Set();
    const pet = createPet(pets[name], () => {}, dice(7));
    pet.width = 14;
    pet.advance(FRAME);
    let { x, pose } = pet;
    let turned = false;
    for (let time = 0; time < 900; time += FRAME) {
      pet.advance(FRAME);
      seen.add(pet.move);
      turned ||= pet.direction < 0;
      assert.ok(pet.x >= 0 && pet.x <= 14, `${name} left its path`);
      assert.ok(
        Math.abs(pet.x - x) < 0.12,
        `${name} skipped ahead during ${pet.move}`,
      );
      for (const channel of ["y", "hip", "chest", "headY", "hide", "look"]) {
        assert.ok(
          Math.abs(pet.pose[channel] - pose[channel]) < 0.25,
          `${name} ${channel} jumped during ${pet.move}`,
        );
      }
      for (const [channel, value] of Object.entries(pet.pose)) {
        assert.ok(channel === "steps" || Number.isFinite(value), channel);
      }
      ({ x, pose } = pet);
    }
    assert.ok(turned, `${name} never turned around`);
    for (const move of pets[name].moves) {
      assert.ok(seen.has(move), `${name} never did ${move}`);
    }
  }
});

test("paws on the ground do not slide while walking", () => {
  for (const name of petNames.filter((it) => pets[it].gait.kind === "walk")) {
    const pet = createPet(pets[name], () => {}, dice(3));
    pet.width = 1e5;
    for (let time = 0; time < 1.2; time += FRAME) {
      pet.advance(FRAME);
    }
    assert.equal(pet.move, undefined);
    let { x, pose } = pet;
    pet.advance(FRAME);
    pose.steps.forEach(([offset, height], paw) => {
      const [next, nextHeight] = pet.pose.steps[paw];
      if (!height && !nextHeight) {
        const slide = pet.x + next - (x + offset);
        assert.ok(Math.abs(slide) < 0.004, `${name} slides by ${slide}`);
      }
    });
    assert.ok(speedOf(pets[name]) > 0);
  }
});

test("a pet that is interrupted mid-move does not snap", () => {
  const pet = createPet(pets.cat, () => {}, dice(1));
  pet.width = 40;
  pet.play("leap");
  for (let time = 0; time < 0.7; time += FRAME) {
    pet.advance(FRAME);
  }
  const before = pet.pose.y;
  assert.ok(before > 0.4);
  pet.play("love");
  pet.advance(FRAME);
  assert.ok(Math.abs(pet.pose.y - before) < 0.25);
});

test("each pet has its own shader without broken numbers", () => {
  const shaders = petNames.map((name) => petFragment(pets[name]));
  assert.equal(new Set(shaders).size, petNames.length);
  for (const shader of shaders) {
    assert.doesNotMatch(shader, /NaN|undefined|Infinity/);
  }
});
