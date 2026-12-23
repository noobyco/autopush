import { modelInfo, providers } from "./models.mjs";

// Checks a library read from the cloud vault or from studio.json. Fields that
// are unknown or badly typed are left out, so the rest of the app and the
// interface can trust what they get.

const MAX_VAULT_ITEMS = 10000;
const MAX_CHATS = 1000;
const MAX_SAVED = 100;
const MAX_PROMPT = 100000;
const MAX_DATE = 8.64e15;
const JOB_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTIVE_STATES = ["Queued", "Generating", "Uploading"];

// The error of a job that was running or waiting when its library was saved.
export const UNFINISHED =
  "This job was not finished when your library was saved. Check your other computers before you start it again here.";

export const validJobId = (id) => typeof id === "string" && JOB_ID.test(id);
export const isActive = (job) => ACTIVE_STATES.includes(job.state);

// A rule returns the checked value, or undefined to leave the field out.
const passing = (check) => (value) => (check(value) ? value : undefined);
const isText = (value) => typeof value === "string";
const text = (max) => (value) =>
  isText(value) ? value.slice(0, max) : undefined;
const matching = (pattern) =>
  passing((value) => isText(value) && pattern.test(value));
const oneOf = (...values) => passing((value) => values.includes(value));
const between = (min, max) =>
  passing((value) => Number.isFinite(value) && value >= min && value <= max);
const flag = passing((value) => typeof value === "boolean");
const id = (max = 128) =>
  passing((value) => isText(value) && value !== "" && value.length <= max);
const jobId = (value) => (validJobId(value) ? value.toLowerCase() : undefined);

// The values a video can have. Extend them here when a model offers more. The
// ratio and resolution are checked by their form, because a video made by a
// newer version on another computer must keep a value unknown to this one.
const VIDEO_VALUES = {
  model: passing((value) => isText(value) && !!modelInfo(value)),
  duration: between(0, 3600),
  aspect_ratio: matching(/^\d{1,5}:\d{1,5}$/),
  resolution: matching(/^\d{1,5}(p|k|x\d{1,5})$/i),
};

const VIDEO_FIELDS = {
  ...VIDEO_VALUES,
  prompt: text(MAX_PROMPT),
  title: text(1000),
  description: text(5000),
  visibility: oneOf("private", "unlisted", "public", "scheduled"),
  when: passing(
    (value) =>
      value === "" ||
      (isText(value) && value.length <= 64 && !Number.isNaN(Date.parse(value))),
  ),
};

// A job field that is not listed here is lost on the next start or restore.
const JOB_FIELDS = {
  ...VIDEO_FIELDS,
  id: jobId,
  created: between(0, MAX_DATE),
  state: oneOf(...ACTIVE_STATES, "Ready", "Uploaded", "Failed", "Cancelled"),
  provider: oneOf(...Object.keys(providers)),
  providerId: id(),
  grokId: id(),
  grokName: text(200),
  sourceId: jobId,
  chatId: id(64),
  image: oneOf("image/jpeg", "image/png"),
  local: flag,
  channel: id(),
  channelName: text(200),
  kids: flag,
  video: matching(/^[\w-]{1,64}$/),
  error: text(1000),
  cost: between(0, 1e6),
  costSource: oneOf(...Object.keys(providers)),
};

// These resume work that was paid for or started, so only this computer's own
// file can provide them.
const LOCAL_JOB_FIELDS = {
  ...JOB_FIELDS,
  request: passing((value) => isText(value) || Number.isFinite(value)),
  session: passing(isText),
};

const DRAFT_FIELDS = {
  ...VIDEO_FIELDS,
  plan: text(64),
  auto: flag,
  several: flag,
  kids: oneOf("", "yes", "no"),
  interval: between(0, 1e6),
};

const CHAT_FIELDS = {
  id: id(64),
  title: text(200),
  archived: flag,
  updated: between(0, MAX_DATE),
  draft: (value) =>
    value && typeof value === "object"
      ? { prompt: "", ...pick(value, DRAFT_FIELDS) }
      : undefined,
};

function pick(value, fields) {
  const checked = {};
  for (const [name, rule] of Object.entries(fields)) {
    const result = rule(value?.[name]);
    if (result !== undefined) {
      checked[name] = result;
    }
  }
  return checked;
}

const list = (value) => (Array.isArray(value) ? value : []);

function cleanJob(value, fields) {
  const job = pick(value, fields);
  if (!job.id) {
    return null;
  }
  // Publishing needs both. Without them YouTube would apply its own defaults.
  if (!job.visibility || job.kids === undefined) {
    delete job.channel;
    delete job.channelName;
  }
  const state = job.state || (job.local ? "Ready" : "Failed");
  return { created: 0, prompt: "", title: "", ...job, state };
}

function jobsById(values, clean) {
  const jobs = new Map();
  for (const value of values) {
    const job = clean(value);
    if (job && !jobs.has(job.id)) {
      jobs.set(job.id, job);
    }
  }
  return [...jobs.values()];
}

// A job from the cloud never starts by itself: it may have been added by
// someone else, or still be running on the computer it came from.
function vaultJob(value) {
  const job = cleanJob(value, JOB_FIELDS);
  if (!job || !(job.video || isActive(job))) {
    return job;
  }
  return job.video
    ? { ...job, state: "Uploaded" }
    : { ...job, state: "Failed", error: UNFINISHED };
}

export function cleanChats(value, max = MAX_CHATS) {
  return list(value)
    .slice(0, max)
    .map((chat) => ({ updated: 0, ...pick(chat, CHAT_FIELDS) }))
    .filter((chat) => chat.id);
}

function cleanSaved(value) {
  return list(value).filter(isText).map(text(MAX_PROMPT)).slice(0, MAX_SAVED);
}

export function profilePhoto(data) {
  const photo = data?.photo;
  return typeof photo === "string" &&
    photo.length <= 128000 &&
    /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(photo)
    ? photo
    : null;
}

export function vaultLibrary(data) {
  return {
    ...pick(data, {
      name: text(200),
      activeChat: id(64),
      clipSecret: matching(/^[A-Za-z0-9+/]{43}=$/),
    }),
    photo: profilePhoto(data),
    jobs: jobsById(list(data?.jobs).slice(0, MAX_VAULT_ITEMS), vaultJob),
    chats: cleanChats(data?.chats),
    saved: cleanSaved(data?.saved),
    encryptedClips: list(data?.encryptedClips)
      .slice(0, MAX_VAULT_ITEMS)
      .map(jobId)
      .filter(Boolean),
  };
}

function cleanDeletions(value) {
  const deletions = {};
  for (const [owner, ids] of Object.entries(value ?? {})) {
    if (/^[0-9a-f]{32}$/.test(owner)) {
      deletions[owner] = list(ids).map(jobId).filter(Boolean);
    }
  }
  return deletions;
}

export function storedLibrary(data) {
  return {
    activeChat: "legacy",
    ...pick(data, { activeChat: id(64), owner: id() }),
    paused: data?.paused === true,
    jobs: jobsById(list(data?.jobs), (job) => cleanJob(job, LOCAL_JOB_FIELDS)),
    chats: cleanChats(data?.chats, Infinity),
    saved: cleanSaved(data?.saved),
    // Jobs deleted here whose cloud copy may still exist, by account.
    deletions: cleanDeletions(data?.deletions),
  };
}
