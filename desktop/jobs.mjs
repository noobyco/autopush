import { randomUUID } from "node:crypto";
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
  const flow = model === "google-flow";
  if (
    (!flow &&
      !["grok-imagine-video-1.5", "grok-imagine-video-1.5-lite"].includes(
        model,
      )) ||
    !["9:16", "16:9", "1:1"].includes(aspect_ratio) ||
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 15 ||
    !["480p", "720p", "1080p"].includes(resolution)
  )
    throw Error("Invalid video settings.");
  const ideas = form.prompt
    .split(/\n\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!ideas.length || ideas.length > 20) throw Error("Enter 1–20 prompts.");
  return ideas.map((prompt, i) => {
    const title = form.title.trim()
      ? form.title.replaceAll("{n}", String(i + 1))
      : prompt.replace(/[<>]/g, "").slice(0, 90);
    const when =
      form.visibility === "scheduled" && form.auto
        ? new Date(
            Date.parse(form.when) + i * form.interval * 60000,
          ).toISOString()
        : "";
    return {
      id: randomUUID(),
      created: Date.now(),
      state: flow ? "Flow" : "Queued",
      prompt,
      model,
      duration,
      aspect_ratio,
      resolution,
      title,
      ...(form.auto ? publishing({ ...form, title, when }, account) : {}),
    };
  });
}

export function createEdit(form, source) {
  if (!source?.local || !(source.duration > 0 && source.duration <= 8.7))
    throw Error("Choose a saved video up to 8.7 seconds long.");
  if (form.model !== "grok-imagine-video" || !form.prompt?.trim())
    throw Error("Select an editing model and describe your changes.");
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
    resolution: source.resolution === "1080p" ? "720p" : source.resolution,
  };
}
