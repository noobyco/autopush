// What each provider and model offers, copied from the official docs linked
// here. The interface, jobs.mjs and providers.mjs all read this file.

const range = (from, to) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

// `facts` are the account details the provider's API returns. `hidden` says why
// a useful one is missing. Anything else must not be shown.
export const providers = {
  // docs.x.ai/developers/rest-api-reference/inference/other
  // docs.x.ai/console/billing
  grok: {
    title: "Grok",
    billing: "https://console.x.ai/team/default/billing",
    facts: {
      name: "Key name",
      key: "Key",
      team: "Team ID",
      created: "Created",
      access: "Permissions",
    },
    hidden: {
      credits:
        "An xAI API key cannot read your balance. Click to see it in the xAI console.",
    },
  },
  // developers.synthesia.io/docs/api-reference/billing/get-billing-credits
  // docs.synthesia.io/docs/billing-settings
  synthesia: {
    title: "Synthesia",
    billing: "https://app.synthesia.io/",
    facts: { credits: "Credits", period: "Period ends" },
    hidden: {
      credits:
        "Synthesia returned no balance for this key. Click to open Synthesia, then go to Settings and Billing.",
      cost: "Synthesia counts credits and does not report a price per video. Click to open Synthesia, then go to Settings and Billing.",
    },
  },
  // docs.ltx.io/llms.txt lists no account, balance or usage endpoint.
  // docs.ltx.io/auto-top-up
  ltx: {
    title: "LTX",
    billing: "https://console.ltx.io/usage/",
    facts: {},
    hidden: {
      credits:
        "The LTX API has no account information. Click to see your balance in the LTX console.",
      cost: "The LTX API does not report what a video cost. Click to see your usage in the LTX console.",
    },
  },
};

// docs.x.ai/developers/model-capabilities/video/generation
const GROK_SECONDS = range(1, 15);
const GROK_RATIOS = [
  "9:16",
  "16:9",
  "1:1",
  "4:3",
  "3:4",
  "3:2",
  "2:3",
  "21:9",
  "5:2",
];

// docs.ltx.io/models/ltx-2-5, at the default 24 frames per second
const LTX_SECONDS = [6, 8, 10];
const LTX_FAST_SECONDS = [...LTX_SECONDS, 12, 14, 16, 18, 20];
const LTX_RATIOS = ["9:16", "16:9", "1:1", "3:2", "2:3"];

// `price` is the list price in USD per second. The first model of a provider is
// its default. `startImage` says whether AutoPush can send a first frame.
/**
 * @type {Record<string, {
 *   provider: string,
 *   name: string,
 *   startImage: boolean,
 *   editSeconds?: number,
 *   ratios: string[],
 *   resolutions: Record<string, {
 *     seconds: number[],
 *     price: number,
 *     upscaled?: boolean,
 *   }>,
 * }>}
 */
export const models = {
  // docs.x.ai/developers/models/grok-imagine-video-1.5
  "grok-imagine-video-1.5": {
    provider: "grok",
    name: "Grok Imagine Video 1.5",
    startImage: true,
    ratios: GROK_RATIOS,
    resolutions: {
      "480p": { seconds: GROK_SECONDS, price: 0.08 },
      "720p": { seconds: GROK_SECONDS, price: 0.14 },
      "1080p": { seconds: GROK_SECONDS, price: 0.25 },
    },
  },
  // docs.x.ai/developers/models/grok-imagine-video-1.5-lite
  "grok-imagine-video-1.5-lite": {
    provider: "grok",
    name: "Grok Imagine Video 1.5 Lite",
    startImage: true,
    ratios: GROK_RATIOS,
    resolutions: {
      "480p": { seconds: GROK_SECONDS, price: 0.02 },
      "720p": { seconds: GROK_SECONDS, price: 0.03 },
      "1080p": { seconds: GROK_SECONDS, price: 0.14, upscaled: true },
    },
  },
  // docs.x.ai/developers/models/grok-imagine-video
  // docs.x.ai/developers/model-capabilities/video/editing
  "grok-imagine-video": {
    provider: "grok",
    name: "Grok Imagine Video",
    startImage: true,
    editSeconds: 8.7,
    ratios: GROK_RATIOS,
    resolutions: {
      "480p": { seconds: GROK_SECONDS, price: 0.05 },
      "720p": { seconds: GROK_SECONDS, price: 0.07 },
    },
  },
  // docs.synthesia.io/reference/create-video has no length or resolution: the
  // script sets the length.
  "synthesia-video": {
    provider: "synthesia",
    name: "Synthesia",
    startImage: false,
    ratios: ["9:16", "16:9", "1:1", "4:5", "5:4"],
    resolutions: {},
  },
  // docs.ltx.io/models/ltx-2-5 and docs.ltx.io/pricing
  "ltx-2-5-fast": {
    provider: "ltx",
    name: "LTX 2.5 Fast",
    startImage: false,
    ratios: LTX_RATIOS,
    resolutions: {
      "720p": { seconds: LTX_FAST_SECONDS, price: 0.09 },
      "1080p": { seconds: LTX_FAST_SECONDS, price: 0.13 },
      "1440p": { seconds: LTX_SECONDS, price: 0.19 },
      "4K": { seconds: LTX_SECONDS, price: 0.3 },
    },
  },
  "ltx-2-5-pro": {
    provider: "ltx",
    name: "LTX 2.5 Pro",
    startImage: false,
    ratios: LTX_RATIOS,
    resolutions: {
      "720p": { seconds: LTX_SECONDS, price: 0.12 },
      "1080p": { seconds: LTX_SECONDS, price: 0.17 },
      "1440p": { seconds: LTX_SECONDS, price: 0.25 },
      "4K": { seconds: LTX_SECONDS, price: 0.39 },
    },
  },
};

const LINES = { "480p": 480, "720p": 720, "1080p": 1080, "1440p": 1440, "4K": 2160 };

// Drafts and jobs from older versions still use this name.
const OLD_LTX = "ltx-video";
const modelId = (id) => (id === OLD_LTX ? "ltx-2-5-fast" : id);

export function modelInfo(id) {
  return Object.hasOwn(models, modelId(id)) ? models[modelId(id)] : undefined;
}

export const providerModels = (provider) =>
  Object.keys(models).filter((id) => models[id].provider === provider);

export function secondsFor(id, resolution) {
  return modelInfo(id)?.resolutions[resolution]?.seconds ?? [];
}

// On a tie the first one wins, which is the shorter or smaller video.
function nearest(options, value, measure) {
  if (options.includes(value)) {
    return value;
  }
  const distance = (option) => Math.abs(measure(option) - measure(value));
  return options.reduce((best, option) =>
    distance(option) < distance(best) ? option : best,
  );
}

function shape(ratio) {
  const [width, height] = String(ratio).split(":");
  return Math.log(width / height);
}

export function nearestResolution(id, resolution) {
  const options = Object.keys(modelInfo(id).resolutions);
  return options.length
    ? nearest(options, resolution, (name) => Math.log(LINES[name]))
    : undefined;
}

// Moves every value the model does not support to the nearest one it does. A
// model without lengths or resolutions leaves those values alone, so they are
// still there when the user switches back.
export function fitSettings(settings) {
  const info = modelInfo(settings.model);
  const fitted = {
    ...settings,
    model: modelId(settings.model),
    aspect_ratio: nearest(info.ratios, settings.aspect_ratio, shape),
  };
  const resolution = nearestResolution(settings.model, settings.resolution);
  return resolution
    ? {
        ...fitted,
        resolution,
        duration: nearest(
          info.resolutions[resolution].seconds,
          settings.duration,
          Number,
        ),
      }
    : fitted;
}

export function supports(settings) {
  if (!modelInfo(settings.model)) {
    return false;
  }
  const fitted = fitSettings(settings);
  return ["model", "duration", "aspect_ratio", "resolution"].every(
    (name) => fitted[name] === settings[name],
  );
}

/**
 * Null when the provider publishes no price for these settings.
 * @param {{ model: string, resolution?: string, duration?: number }} settings
 */
export function listPrice({ model, resolution, duration }) {
  const price = modelInfo(model)?.resolutions[resolution]?.price;
  return price && duration ? price * duration : null;
}

// Older versions saved choices on a job that they never sent to the provider.
// This leaves only what is true for the video.
export function withoutGuesses(job) {
  const sent = !!(job.local || job.request);
  if (job.model === OLD_LTX && sent) {
    return { ...job, aspect_ratio: "16:9" };
  }
  if (modelInfo(job.model)?.provider === "synthesia" && job.resolution) {
    const { duration, resolution, ...known } = job;
    return sent && job.aspect_ratio !== "9:16"
      ? { ...known, aspect_ratio: "16:9" }
      : known;
  }
  return job;
}
