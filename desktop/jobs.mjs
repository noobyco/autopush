import { randomUUID } from "node:crypto";
import {
  modelInfo,
  nearestResolution,
  supports,
  withoutGuesses,
} from "./models.mjs";
import { MAX_VIDEOS, promptsOf } from "./prompts.mjs";
import { metadata } from "./providers.mjs";
export function publishing(form, account) {
  const { visibility, kids, when, description } = form,
    title = form.title.trim();
  if (!account || form.channel !== account.id)
    throw Error("Connect your YouTube channel first.");
  if (
    !title ||
    title.length > 100 ||
    /[<>]/.test(title + description) ||
    Buffer.byteLength(description) > 5000
  )
    throw Error(
      "Check title and description length and remove angle brackets.",
    );
  if (
    !["private", "unlisted", "public", "scheduled"].includes(visibility) ||
    typeof kids !== "boolean"
  )
    throw Error("Select visibility and audience.");
  const fields = {
    channel: account.id,
    channelName: account.name,
    title,
    description,
    visibility,
    kids,
    when,
  };
  metadata(fields);
  return fields;
}
export function createJobs(form, account) {
  const { model, duration, aspect_ratio, resolution } = form;
  if (!supports(form)) throw Error("Invalid video settings.");
  const hasLength = !!nearestResolution(model, resolution);
  const prompts = promptsOf(form);
  if (!prompts.length) {
    throw Error("Enter a prompt.");
  }
  if (prompts.length > MAX_VIDEOS) {
    throw Error(`Make at most ${MAX_VIDEOS} videos at a time.`);
  }
  return prompts.map((prompt, i) => {
    const title = form.title.trim()
      ? form.title.replaceAll("{n}", String(i + 1))
      : prompt.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 90);
    const when =
      form.visibility === "scheduled" && form.auto
        ? new Date(
            Date.parse(form.when) + i * form.interval * 60000,
          ).toISOString()
        : "";
    return {
      id: randomUUID(),
      created: Date.now(),
      state: "Queued",
      prompt,
      model,
      ...(hasLength ? { duration, resolution } : {}),
      aspect_ratio,
      title,
      ...(form.auto ? publishing({ ...form, title, when }, account) : {}),
    };
  });
}

export function createEdit(form, original) {
  const maxSeconds = modelInfo(form.model)?.editSeconds;
  if (!maxSeconds || !form.prompt?.trim())
    throw Error("Select an editing model and describe your changes.");
  const source = original && withoutGuesses(original);
  if (!source?.local || !(source.duration > 0 && source.duration <= maxSeconds))
    throw Error(`Choose a saved video up to ${maxSeconds} seconds long.`);
  return {
    id: randomUUID(),
    sourceId: source.id,
    created: Date.now(),
    state: "Queued",
    title: ("Edit · " + source.title).slice(0, 100),
    prompt: form.prompt.trim(),
    model: form.model,
    duration: source.duration,
    aspect_ratio: source.aspect_ratio,
    resolution: nearestResolution(form.model, source.resolution),
  };
}
