import { test } from "node:test";
import assert from "node:assert/strict";
import { createEdit } from "../desktop/jobs.mjs";

const source = {
  id: "original",
  title: "Original",
  local: true,
  duration: 8,
  aspect_ratio: "9:16",
  resolution: "1080p",
  channel: "private-channel",
};
const form = {
  model: "grok-imagine-video",
  prompt: "Sunset\n\nKeep the subject",
  auto: true,
};
test("edits are separate, unpublished copies with one instruction", () => {
  const edit = createEdit(form, source);
  assert.notEqual(edit.id, source.id);
  assert.equal(edit.sourceId, source.id);
  assert.equal(edit.prompt, form.prompt);
  assert.equal(edit.resolution, "720p");
  assert.equal(edit.channel, undefined);
  assert.equal(source.resolution, "1080p");
});
test("editing requires a saved short clip, an edit model and a prompt", () => {
  for (const invalid of [
    undefined,
    { ...source, duration: 9 },
    { ...source, local: false },
  ])
    assert.throws(() => createEdit(form, invalid));
  assert.throws(() =>
    createEdit({ ...form, model: "grok-imagine-video-1.5" }, source),
  );
  assert.throws(() => createEdit({ ...form, prompt: "  " }, source));
});
